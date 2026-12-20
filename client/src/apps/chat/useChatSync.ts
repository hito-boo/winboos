import { useCallback, useEffect, useMemo, useRef, useState } from 'react';
import type * as Y from 'yjs';
import {
  CHAT_NUDGE_COOLDOWN_MS,
  CHAT_SEND_BURST_LIMIT,
  CHAT_SEND_BURST_WINDOW_MS,
  MAX_CHAT_MESSAGES,
  MAX_CHAT_MESSAGE_CHARS,
  YDOC_KEYS,
  sanitizeChatMessage,
  sanitizeNickname,
  type ChatMessageKind,
  type ChatMessageRecord,
} from '@winboos/shared';
import { emitWinboosToast } from '../../os/RoomNotifications';
import { useOS } from '../../os/store';

const CHAT_MUTE_NUDGE_KEY = 'winboos:v1:chat-mute-nudge';
const AWARENESS_TYPING_FIELD = 'chatTyping';
const TYPING_TTL_MS = 3200;

interface AwarenessTypingState {
  nickname: string;
  userId: string;
  targetUserId?: string;
  until: number;
}

export interface TypingUserEntry {
  userId: string;
  nickname: string;
  targetUserId?: string;
}

export interface ChatDmTarget {
  userId: string;
  nickname: string;
}

function generateMsgId(): string {
  if (typeof crypto !== 'undefined' && typeof crypto.randomUUID === 'function') {
    return `msg-${crypto.randomUUID().slice(0, 12)}`;
  }
  return `msg-${Date.now().toString(36)}-${Math.random().toString(36).slice(2, 6)}`;
}

function pickReadableNickColor(hex: string): string {
  const clean = hex.replace('#', '');
  if (clean.length !== 6) return '#000080';
  const r = parseInt(clean.slice(0, 2), 16);
  const g = parseInt(clean.slice(2, 4), 16);
  const b = parseInt(clean.slice(4, 6), 16);
  if (Number.isNaN(r) || Number.isNaN(g) || Number.isNaN(b)) return '#000080';
  const luminance = (0.299 * r + 0.587 * g + 0.114 * b) / 255;
  if (luminance > 0.72) {
    return '#000080';
  }
  return `#${clean.toLowerCase()}`;
}

export function getChatNudgeMuted(): boolean {
  try {
    return localStorage.getItem(CHAT_MUTE_NUDGE_KEY) === '1';
  } catch {
    return false;
  }
}

export function setChatNudgeMuted(muted: boolean): void {
  try {
    localStorage.setItem(CHAT_MUTE_NUDGE_KEY, muted ? '1' : '0');
  } catch {
    // Ignore storage quota errors
  }
}

export function triggerNudgeShake(): void {
  if (typeof document === 'undefined' || getChatNudgeMuted()) return;
  const chatWindow = document.querySelector<HTMLElement>('[data-app-id="chat"]');
  const target = chatWindow ?? document.querySelector<HTMLElement>('.winboos-os');
  if (!target) return;

  target.classList.remove('w98-nudge-shake');
  void target.offsetWidth;
  target.classList.add('w98-nudge-shake');
  window.setTimeout(() => {
    target.classList.remove('w98-nudge-shake');
  }, 660);
}

function readChatMessages(arr: Y.Array<ChatMessageRecord>): ChatMessageRecord[] {
  const out: ChatMessageRecord[] = [];
  arr.forEach((raw) => {
    const clean = sanitizeChatMessage(raw);
    if (clean) out.push(clean);
  });
  return out.slice(-MAX_CHAT_MESSAGES);
}

export function useChatSync() {
  const { ydoc, awareness, userProfile } = useOS();

  const [rawMessages, setRawMessages] = useState<ChatMessageRecord[]>([]);
  const [localSystemMessages, setLocalSystemMessages] = useState<ChatMessageRecord[]>([]);
  const [typingUsers, setTypingUsers] = useState<TypingUserEntry[]>([]);
  const [nudgeMuted, setNudgeMutedState] = useState<boolean>(() => getChatNudgeMuted());
  const [nudgeCooldownSec, setNudgeCooldownSec] = useState<number>(0);

  const lastNudgeSentAtRef = useRef<number>(0);
  const sendTimestampsRef = useRef<number[]>([]);
  const typingExpireTimerRef = useRef<number | null>(null);
  const lastTypingPushRef = useRef<number>(0);
  const lastTypingTargetRef = useRef<string>('');

  // Sync Y.Array chat messages
  useEffect(() => {
    setLocalSystemMessages([]);
    if (!ydoc) {
      setRawMessages([]);
      return;
    }

    const arr = ydoc.getArray<ChatMessageRecord>(YDOC_KEYS.CHAT_MESSAGES);
    setRawMessages(readChatMessages(arr));

    const handleObserve = () => {
      setRawMessages(readChatMessages(arr));
    };

    arr.observe(handleObserve);
    return () => {
      arr.unobserve(handleObserve);
    };
  }, [ydoc]);

  // Sync typing indicators via Awareness (scoped by optional targetUserId)
  useEffect(() => {
    if (!awareness || !ydoc) {
      setTypingUsers([]);
      return;
    }

    const localClientId = ydoc.clientID;

    const refreshTyping = () => {
      const now = Date.now();
      const states = awareness.getStates();
      const active: TypingUserEntry[] = [];
      const seen = new Set<string>();

      states.forEach((rawState, clientId) => {
        if (clientId === localClientId || !rawState || typeof rawState !== 'object') return;
        const field = (rawState as Record<string, unknown>)[AWARENESS_TYPING_FIELD] as
          | Partial<AwarenessTypingState>
          | null
          | undefined;
        if (!field || typeof field !== 'object') return;
        if (typeof field.until !== 'number' || field.until <= now) return;

        const targetUserId =
          typeof field.targetUserId === 'string' && field.targetUserId.trim()
            ? field.targetUserId.trim().slice(0, 64)
            : undefined;

        const nick = sanitizeNickname(field.nickname);
        const uid =
          typeof field.userId === 'string' && field.userId ? field.userId : String(clientId);
        const key = `${uid}::${targetUserId ?? 'room'}`;
        if (seen.has(key)) return;
        seen.add(key);
        active.push({ userId: uid, nickname: nick, ...(targetUserId ? { targetUserId } : undefined) });
      });

      setTypingUsers(active);
    };

    refreshTyping();
    awareness.on('change', refreshTyping);
    const interval = window.setInterval(refreshTyping, 1000);

    return () => {
      awareness.off('change', refreshTyping);
      window.clearInterval(interval);
      if (typingExpireTimerRef.current !== null) {
        window.clearTimeout(typingExpireTimerRef.current);
        typingExpireTimerRef.current = null;
      }
      try {
        awareness.setLocalStateField(AWARENESS_TYPING_FIELD, null);
      } catch {
        // Ignore cleanup errors
      }
    };
  }, [awareness, ydoc]);

  // Update nudge cooldown countdown while active
  useEffect(() => {
    if (nudgeCooldownSec <= 0) return;
    const timer = window.setInterval(() => {
      const remaining = Math.ceil(
        (CHAT_NUDGE_COOLDOWN_MS - (Date.now() - lastNudgeSentAtRef.current)) / 1000,
      );
      setNudgeCooldownSec(remaining > 0 ? remaining : 0);
    }, 500);
    return () => window.clearInterval(timer);
  }, [nudgeCooldownSec]);

  const setTyping = useCallback(
    (active: boolean, targetUserId?: string | null) => {
      if (!awareness) return;

      if (typingExpireTimerRef.current !== null) {
        window.clearTimeout(typingExpireTimerRef.current);
        typingExpireTimerRef.current = null;
      }

      if (!active) {
        lastTypingPushRef.current = 0;
        lastTypingTargetRef.current = '';
        awareness.setLocalStateField(AWARENESS_TYPING_FIELD, null);
        return;
      }

      const normalizedTarget = targetUserId ? targetUserId.trim().slice(0, 64) : '';
      const now = Date.now();
      if (
        now - lastTypingPushRef.current >= 900 ||
        lastTypingTargetRef.current !== normalizedTarget
      ) {
        lastTypingPushRef.current = now;
        lastTypingTargetRef.current = normalizedTarget;
        const payload: AwarenessTypingState = {
          userId: userProfile.id,
          nickname: sanitizeNickname(userProfile.nickname),
          ...(normalizedTarget ? { targetUserId: normalizedTarget } : undefined),
          until: now + TYPING_TTL_MS,
        };
        awareness.setLocalStateField(AWARENESS_TYPING_FIELD, payload);
      }

      typingExpireTimerRef.current = window.setTimeout(() => {
        typingExpireTimerRef.current = null;
        lastTypingPushRef.current = 0;
        lastTypingTargetRef.current = '';
        try {
          awareness.setLocalStateField(AWARENESS_TYPING_FIELD, null);
        } catch {
          // Ignore
        }
      }, TYPING_TTL_MS);
    },
    [awareness, userProfile.id, userProfile.nickname],
  );

  const appendSharedMessage = useCallback(
    (kind: ChatMessageKind, text: string, target?: ChatDmTarget | null): boolean => {
      if (!ydoc) return false;
      const author = sanitizeNickname(userProfile.nickname);
      const authorColor = pickReadableNickColor(userProfile.cursor.fillColor);
      const clean = sanitizeChatMessage({
        id: generateMsgId(),
        userId: userProfile.id,
        author,
        authorColor,
        kind,
        text,
        ...(target
          ? {
              targetUserId: target.userId,
              targetAuthor: sanitizeNickname(target.nickname),
            }
          : undefined),
        createdAt: Date.now(),
      });
      if (!clean) return false;

      const arr = ydoc.getArray<ChatMessageRecord>(YDOC_KEYS.CHAT_MESSAGES);
      ydoc.transact(() => {
        if (arr.length >= MAX_CHAT_MESSAGES) {
          const overflow = arr.length - MAX_CHAT_MESSAGES + 1;
          arr.delete(0, overflow);
        }
        arr.push([clean]);
      });
      return true;
    },
    [ydoc, userProfile.id, userProfile.nickname, userProfile.cursor.fillColor],
  );

  const sendMessage = useCallback(
    (rawInput: string, target?: ChatDmTarget | null): { ok: boolean; error?: string } => {
      const trimmed = rawInput.trim().slice(0, MAX_CHAT_MESSAGE_CHARS);
      if (!trimmed) return { ok: false };

      setTyping(false);

      // Local-only help command scoped to the active conversation
      if (trimmed.toLowerCase() === '/ajuda' || trimmed.toLowerCase() === '/help') {
        const helpMsg: ChatMessageRecord = {
          id: generateMsgId(),
          userId: userProfile.id,
          author: 'Sistema',
          authorColor: '#555555',
          kind: 'system',
          text: "Comandos: /me <ação> (mensagem de ação), /ajuda (esta lista). Emoticons: :) :D ;) :P <3 :O B) :S :( :'(",
          ...(target
            ? {
                targetUserId: target.userId,
                targetAuthor: sanitizeNickname(target.nickname),
              }
            : undefined),
          createdAt: Date.now(),
        };
        setLocalSystemMessages((prev) => [...prev, helpMsg].slice(-10));
        return { ok: true };
      }

      // Soft client anti-flood rate limit
      const now = Date.now();
      const recent = sendTimestampsRef.current.filter(
        (ts) => now - ts < CHAT_SEND_BURST_WINDOW_MS,
      );
      if (recent.length >= CHAT_SEND_BURST_LIMIT) {
        sendTimestampsRef.current = recent;
        return {
          ok: false,
          error: 'Mensagens rápidas demais! Aguarde um instante antes de enviar novamente.',
        };
      }
      recent.push(now);
      sendTimestampsRef.current = recent;

      if (/^\/me\s+/i.test(trimmed)) {
        const actionText = trimmed.replace(/^\/me\s+/i, '').trim();
        if (!actionText) return { ok: false };
        const sent = appendSharedMessage('action', actionText, target);
        return { ok: sent };
      }

      const sent = appendSharedMessage('message', trimmed, target);
      return { ok: sent };
    },
    [appendSharedMessage, setTyping, userProfile.id],
  );

  const sendNudge = useCallback(
    (target?: ChatDmTarget | null): { ok: boolean; error?: string } => {
      const now = Date.now();
      const elapsed = now - lastNudgeSentAtRef.current;
      if (elapsed < CHAT_NUDGE_COOLDOWN_MS) {
        const waitSec = Math.ceil((CHAT_NUDGE_COOLDOWN_MS - elapsed) / 1000);
        setNudgeCooldownSec(waitSec);
        return {
          ok: false,
          error: `Aguarde ${waitSec}s para chamar atenção novamente.`,
        };
      }

      const author = sanitizeNickname(userProfile.nickname);
      const nudgeText = target
        ? `${author} chamou a atenção de ${sanitizeNickname(target.nickname)}!`
        : `${author} chamou a atenção da sala!`;
      const ok = appendSharedMessage('nudge', nudgeText, target);
      if (ok) {
        lastNudgeSentAtRef.current = now;
        setNudgeCooldownSec(Math.ceil(CHAT_NUDGE_COOLDOWN_MS / 1000));
        triggerNudgeShake();
      }
      return { ok };
    },
    [appendSharedMessage, userProfile.nickname],
  );

  const toggleNudgeMuted = useCallback(() => {
    setNudgeMutedState((prev) => {
      const next = !prev;
      setChatNudgeMuted(next);
      return next;
    });
  }, []);

  // Strictly filter out DMs exchanged between two OTHER participants
  const messages = useMemo(() => {
    const localId = userProfile.id;
    const visibleShared = rawMessages.filter(
      (msg) => !msg.targetUserId || msg.userId === localId || msg.targetUserId === localId,
    );
    if (localSystemMessages.length === 0) return visibleShared;
    return [...visibleShared, ...localSystemMessages].sort((a, b) => a.createdAt - b.createdAt);
  }, [rawMessages, localSystemMessages, userProfile.id]);

  return {
    messages,
    typingUsers,
    nudgeMuted,
    nudgeCooldownSec,
    sendMessage,
    sendNudge,
    setTyping,
    toggleNudgeMuted,
  };
}

/**
 * Lightweight hook mounted in Taskbar to track unread room + DM messages
 * addressed to the local user and trigger live MSN nudge shakes.
 */
export function useChatUnread(): { unreadCount: number } {
  const { ydoc, hasLoggedIn, isRoomSynced, userProfile, windows, activeWindowId } = useOS();
  const [unreadCount, setUnreadCount] = useState<number>(0);

  const isChatActive = useMemo(() => {
    const chatWin = windows.find((w) => w.appId === 'chat');
    return Boolean(chatWin && !chatWin.minimized && chatWin.id === activeWindowId);
  }, [windows, activeWindowId]);

  const isChatActiveRef = useRef<boolean>(isChatActive);
  isChatActiveRef.current = isChatActive;
  const userIdRef = useRef<string>(userProfile.id);
  userIdRef.current = userProfile.id;

  const seenIdsRef = useRef<Set<string>>(new Set());
  const armedRef = useRef<boolean>(false);

  // Reset unread immediately when Messenger becomes focused
  useEffect(() => {
    if (isChatActive) {
      setUnreadCount(0);
    }
  }, [isChatActive]);

  // Reset baseline on room/login change
  useEffect(() => {
    seenIdsRef.current = new Set();
    armedRef.current = false;
    setUnreadCount(0);
  }, [hasLoggedIn, userProfile.roomCode]);

  // Observe chat array for new room messages & DMs addressed to local user
  useEffect(() => {
    if (!hasLoggedIn || !ydoc) return;

    const arr = ydoc.getArray<ChatMessageRecord>(YDOC_KEYS.CHAT_MESSAGES);

    const snapshotExisting = () => {
      arr.forEach((raw) => {
        const clean = sanitizeChatMessage(raw);
        if (clean) seenIdsRef.current.add(clean.id);
      });
    };

    snapshotExisting();

    let armTimer: number | null = null;
    if (isRoomSynced) {
      armTimer = window.setTimeout(() => {
        snapshotExisting();
        armedRef.current = true;
      }, 350);
    }

    const handleObserve = () => {
      const current = readChatMessages(arr);
      if (!armedRef.current) {
        for (const msg of current) {
          seenIdsRef.current.add(msg.id);
        }
        return;
      }

      const localId = userIdRef.current;
      let addedUnread = 0;
      let latestRelevantNudge: ChatMessageRecord | null = null;

      for (const msg of current) {
        if (seenIdsRef.current.has(msg.id)) continue;
        seenIdsRef.current.add(msg.id);

        if (msg.userId === localId) continue;

        // Ignore DMs sent between other users
        if (msg.targetUserId && msg.targetUserId !== localId) continue;

        if (!isChatActiveRef.current) {
          addedUnread += 1;
        }

        if (msg.kind === 'nudge') {
          latestRelevantNudge = msg;
        }
      }

      if (addedUnread > 0) {
        setUnreadCount((prev) => Math.min(99, prev + addedUnread));
      }

      if (latestRelevantNudge) {
        triggerNudgeShake();
        if (!isChatActiveRef.current) {
          const isPrivate = Boolean(latestRelevantNudge.targetUserId);
          emitWinboosToast(
            isPrivate
              ? `${latestRelevantNudge.author} chamou sua atenção no privado!`
              : `${latestRelevantNudge.author} chamou a atenção no Messenger!`,
          );
        }
      }
    };

    arr.observe(handleObserve);
    return () => {
      arr.unobserve(handleObserve);
      if (armTimer !== null) {
        window.clearTimeout(armTimer);
      }
    };
  }, [hasLoggedIn, isRoomSynced, ydoc]);

  return { unreadCount };
}
