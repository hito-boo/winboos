import React, { useEffect, useMemo, useRef, useState } from 'react';
import { DEFAULT_CURSOR_CONFIG, MAX_CHAT_MESSAGE_CHARS } from '@winboos/shared';
import { WinIcon } from '../../assets/icons';
import { CursorGraphic } from '../../os/cursors';
import { useOS } from '../../os/store';
import type { AppComponentProps } from '../registry';
import { EmoticonGlyph, RETRO_EMOTICONS, renderTextWithEmoticons } from './emoticons';
import { useChatSync, type ChatDmTarget } from './useChatSync';
import './chat.css';

const ROOM_CHANNEL_ID = 'room';

function formatMessageTime(ts: number): string {
  try {
    return new Date(ts).toLocaleTimeString('pt-BR', {
      hour: '2-digit',
      minute: '2-digit',
    });
  } catch {
    return '';
  }
}

export const ChatApp: React.FC<AppComponentProps> = () => {
  const { userProfile, remoteUsers } = useOS();
  const {
    messages,
    typingUsers,
    nudgeMuted,
    nudgeCooldownSec,
    sendMessage,
    sendNudge,
    setTyping,
    toggleNudgeMuted,
  } = useChatSync();

  const [activeChannel, setActiveChannel] = useState<string>(ROOM_CHANNEL_ID);
  const [unreadByChannel, setUnreadByChannel] = useState<Record<string, number>>({});
  const [draft, setDraft] = useState<string>('');
  const [errorMsg, setErrorMsg] = useState<string | null>(null);
  const [emoOpen, setEmoOpen] = useState<boolean>(false);
  const [mobileUsersOpen, setMobileUsersOpen] = useState<boolean>(false);

  const feedRef = useRef<HTMLDivElement | null>(null);
  const inputRef = useRef<HTMLInputElement | null>(null);
  const emoWrapRef = useRef<HTMLDivElement | null>(null);
  const stickToBottomRef = useRef<boolean>(true);
  const seenMsgIdsRef = useRef<Set<string>>(new Set());
  const seededRef = useRef<boolean>(false);

  // Track per-channel unread counts for inactive conversations inside Messenger
  useEffect(() => {
    if (!seededRef.current) {
      for (const msg of messages) {
        seenMsgIdsRef.current.add(msg.id);
      }
      seededRef.current = true;
      return;
    }

    const additions: Record<string, number> = {};
    let hasAdditions = false;

    for (const msg of messages) {
      if (seenMsgIdsRef.current.has(msg.id)) continue;
      seenMsgIdsRef.current.add(msg.id);
      if (msg.userId === userProfile.id || msg.kind === 'system') continue;

      const channelKey = msg.targetUserId ? msg.userId : ROOM_CHANNEL_ID;
      if (channelKey === activeChannel) continue;
      additions[channelKey] = (additions[channelKey] ?? 0) + 1;
      hasAdditions = true;
    }

    if (hasAdditions) {
      setUnreadByChannel((prev) => {
        const next = { ...prev };
        for (const [key, count] of Object.entries(additions)) {
          next[key] = Math.min(99, (next[key] ?? 0) + count);
        }
        return next;
      });
    }
  }, [messages, activeChannel, userProfile.id]);

  // Auto-dismiss transient error notice
  useEffect(() => {
    if (!errorMsg) return;
    const timer = window.setTimeout(() => setErrorMsg(null), 3000);
    return () => window.clearTimeout(timer);
  }, [errorMsg]);

  // Close emoticon popup on outside click / Escape
  useEffect(() => {
    if (!emoOpen) return;
    const closeOutside = (e: Event) => {
      if (e.target instanceof Node && emoWrapRef.current?.contains(e.target)) return;
      setEmoOpen(false);
    };
    const closeEsc = (e: KeyboardEvent) => {
      if (e.key === 'Escape') setEmoOpen(false);
    };
    window.addEventListener('pointerdown', closeOutside);
    window.addEventListener('keydown', closeEsc);
    return () => {
      window.removeEventListener('pointerdown', closeOutside);
      window.removeEventListener('keydown', closeEsc);
    };
  }, [emoOpen]);

  // Build peer directory: online remote users + offline peers with existing DM history
  const dmPeers = useMemo(() => {
    const map = new Map<
      string,
      {
        userId: string;
        nickname: string;
        cursor: typeof DEFAULT_CURSOR_CONFIG;
        online: boolean;
      }
    >();

    for (const remote of remoteUsers) {
      map.set(remote.userId, {
        userId: remote.userId,
        nickname: remote.nickname,
        cursor: remote.cursor,
        online: true,
      });
    }

    for (const msg of messages) {
      if (!msg.targetUserId) continue;
      if (msg.userId === userProfile.id) {
        if (!map.has(msg.targetUserId)) {
          map.set(msg.targetUserId, {
            userId: msg.targetUserId,
            nickname: msg.targetAuthor || 'Visitante98',
            cursor: DEFAULT_CURSOR_CONFIG,
            online: false,
          });
        }
      } else if (msg.targetUserId === userProfile.id) {
        if (!map.has(msg.userId)) {
          map.set(msg.userId, {
            userId: msg.userId,
            nickname: msg.author || 'Visitante98',
            cursor: DEFAULT_CURSOR_CONFIG,
            online: false,
          });
        }
      }
    }

    return Array.from(map.values()).sort((a, b) => {
      if (a.online !== b.online) return a.online ? -1 : 1;
      return a.nickname.localeCompare(b.nickname);
    });
  }, [remoteUsers, messages, userProfile.id]);

  const activeDmPeer = useMemo(() => {
    if (activeChannel === ROOM_CHANNEL_ID) return null;
    return dmPeers.find((p) => p.userId === activeChannel) ?? null;
  }, [activeChannel, dmPeers]);

  const activeDmTarget: ChatDmTarget | null = useMemo(() => {
    if (!activeDmPeer) return null;
    return { userId: activeDmPeer.userId, nickname: activeDmPeer.nickname };
  }, [activeDmPeer]);

  // Filter messages for the active channel (# Chat da Sala or specific DM)
  const visibleMessages = useMemo(() => {
    if (activeChannel === ROOM_CHANNEL_ID) {
      return messages.filter((msg) => !msg.targetUserId);
    }
    const localId = userProfile.id;
    return messages.filter(
      (msg) =>
        (msg.userId === localId && msg.targetUserId === activeChannel) ||
        (msg.userId === activeChannel && msg.targetUserId === localId),
    );
  }, [messages, activeChannel, userProfile.id]);

  // Smart auto-scroll when switching channels or receiving messages
  useEffect(() => {
    const el = feedRef.current;
    if (!el || !stickToBottomRef.current) return;
    el.scrollTop = el.scrollHeight;
  }, [visibleMessages, activeChannel]);

  const handleFeedScroll = () => {
    const el = feedRef.current;
    if (!el) return;
    const distanceFromBottom = el.scrollHeight - el.scrollTop - el.clientHeight;
    stickToBottomRef.current = distanceFromBottom <= 36;
  };

  const selectChannel = (channelId: string) => {
    if (channelId !== activeChannel) {
      setTyping(false);
    }
    setActiveChannel(channelId);
    setUnreadByChannel((prev) => {
      if (!prev[channelId]) return prev;
      const next = { ...prev };
      delete next[channelId];
      return next;
    });
    setMobileUsersOpen(false);
    stickToBottomRef.current = true;
    window.requestAnimationFrame(() => inputRef.current?.focus());
  };

  const roomTypingUsers = useMemo(
    () => typingUsers.filter((u) => !u.targetUserId),
    [typingUsers],
  );

  const dmTypingUserIds = useMemo(() => {
    const set = new Set<string>();
    for (const u of typingUsers) {
      if (u.targetUserId === userProfile.id) {
        set.add(u.userId);
      }
    }
    return set;
  }, [typingUsers, userProfile.id]);

  const roomTypingIdSet = useMemo(
    () => new Set(roomTypingUsers.map((u) => u.userId)),
    [roomTypingUsers],
  );

  const typingText = useMemo(() => {
    if (activeChannel !== ROOM_CHANNEL_ID) {
      if (activeDmPeer && dmTypingUserIds.has(activeDmPeer.userId)) {
        return `${activeDmPeer.nickname} está digitando...`;
      }
      return '';
    }
    if (roomTypingUsers.length === 0) return '';
    if (roomTypingUsers.length === 1) return `${roomTypingUsers[0].nickname} está digitando...`;
    if (roomTypingUsers.length === 2) {
      return `${roomTypingUsers[0].nickname} e ${roomTypingUsers[1].nickname} estão digitando...`;
    }
    return `${roomTypingUsers[0].nickname} e mais ${roomTypingUsers.length - 1} estão digitando...`;
  }, [activeChannel, activeDmPeer, dmTypingUserIds, roomTypingUsers]);

  const totalOnline = remoteUsers.length + 1;
  const roomUnread = unreadByChannel[ROOM_CHANNEL_ID] ?? 0;

  const handleSubmit = (e: React.FormEvent) => {
    e.preventDefault();
    if (!draft.trim()) return;
    const res = sendMessage(draft, activeDmTarget);
    if (!res.ok) {
      if (res.error) setErrorMsg(res.error);
      return;
    }
    setDraft('');
    setErrorMsg(null);
    setEmoOpen(false);
    stickToBottomRef.current = true;
    inputRef.current?.focus();
  };

  const handleDraftChange = (value: string) => {
    setDraft(value);
    setTyping(value.trim().length > 0, activeDmTarget?.userId ?? null);
  };

  const handleInsertEmoticon = (code: string) => {
    const next = `${draft}${draft && !draft.endsWith(' ') ? ' ' : ''}${code} `.slice(
      0,
      MAX_CHAT_MESSAGE_CHARS,
    );
    setDraft(next);
    setTyping(true, activeDmTarget?.userId ?? null);
    setEmoOpen(false);
    inputRef.current?.focus();
  };

  const handleNudge = () => {
    const res = sendNudge(activeDmTarget);
    if (!res.ok && res.error) {
      setErrorMsg(res.error);
    } else {
      stickToBottomRef.current = true;
    }
  };

  const headerTitle = activeDmPeer
    ? `DM com ${activeDmPeer.nickname} (Privado${activeDmPeer.online ? '' : ' - offline'})`
    : `#${userProfile.roomCode} - Chat da Sala (${totalOnline} online)`;

  const totalSidebarUnread = Object.values(unreadByChannel).reduce((sum, n) => sum + n, 0);

  return (
    <div className="w98-chat">
      <div className={`w98-chat-header ${activeDmPeer ? 'is-dm' : ''}`}>
        <div className="w98-chat-header-left">
          <WinIcon name={activeDmPeer ? 'users' : 'chat'} size={15} />
          <span className="w98-chat-header-title" title={headerTitle}>
            {headerTitle}
          </span>
        </div>

        <div className="w98-chat-header-actions">
          {activeDmPeer && (
            <button
              type="button"
              className="w98-btn w98-btn-sm"
              onClick={() => selectChannel(ROOM_CHANNEL_ID)}
              title="Voltar para o Chat da Sala"
            >
              Chat da Sala
            </button>
          )}

          <button
            type="button"
            className="w98-btn w98-btn-sm w98-chat-users-toggle"
            onClick={() => setMobileUsersOpen((prev) => !prev)}
            aria-expanded={mobileUsersOpen}
          >
            Conversas ({totalOnline}){totalSidebarUnread > 0 ? ` [${totalSidebarUnread}]` : ''}
          </button>

          <button
            type="button"
            className={`w98-btn w98-btn-sm ${nudgeMuted ? 'is-pressed' : ''}`}
            title={
              nudgeMuted
                ? 'Tremida do Chamar Atenção está silenciada (clique para reativar)'
                : 'Silenciar tremida do Chamar Atenção neste navegador'
            }
            onClick={toggleNudgeMuted}
          >
            {nudgeMuted ? 'Tremida: OFF' : 'Tremida: ON'}
          </button>
        </div>
      </div>

      <div className="w98-chat-body">
        <div
          ref={feedRef}
          className="w98-chat-feed"
          role="log"
          aria-live="polite"
          aria-label={activeDmPeer ? `DM privada com ${activeDmPeer.nickname}` : 'Histórico do Chat da Sala'}
          onScroll={handleFeedScroll}
        >
          {visibleMessages.length === 0 ? (
            <div className="w98-chat-empty">
              {activeDmPeer ? (
                <>
                  <div>
                    <strong>Conversa privada com {activeDmPeer.nickname}</strong>
                  </div>
                  <div>
                    Apenas você e <strong>{activeDmPeer.nickname}</strong> veem estas mensagens.
                  </div>
                </>
              ) : (
                <>
                  <div>
                    <strong>Bem-vindo ao Chat da Sala #{userProfile.roomCode}!</strong>
                  </div>
                  <div>
                    Envie uma mensagem para todos, clique em alguém na lista para iniciar uma{' '}
                    <strong>DM privada</strong>, use emoticons (<code>:)</code> <code>:D</code>{' '}
                    <code>&lt;3</code>) ou <code>/me ação</code>.
                  </div>
                </>
              )}
            </div>
          ) : (
            visibleMessages.map((msg) => {
              const timeStr = formatMessageTime(msg.createdAt);

              if (msg.kind === 'nudge') {
                return (
                  <div key={msg.id} className="w98-chat-msg is-nudge">
                    <WinIcon name="nudge" size={14} />
                    <span>
                      <span className="w98-chat-time">[{timeStr}]</span>
                      {msg.text}
                    </span>
                  </div>
                );
              }

              if (msg.kind === 'action') {
                return (
                  <div key={msg.id} className="w98-chat-msg is-action">
                    <span className="w98-chat-time">[{timeStr}]</span>
                    <span>
                      * <strong>{msg.author}</strong> {renderTextWithEmoticons(msg.text)}
                    </span>
                  </div>
                );
              }

              if (msg.kind === 'system') {
                return (
                  <div key={msg.id} className="w98-chat-msg is-system">
                    <span className="w98-chat-time">[{timeStr}]</span>
                    <span>{renderTextWithEmoticons(msg.text)}</span>
                  </div>
                );
              }

              return (
                <div key={msg.id} className="w98-chat-msg">
                  <span className="w98-chat-time">[{timeStr}]</span>
                  <span className="w98-chat-author" style={{ color: msg.authorColor }}>
                    &lt;{msg.author}&gt;
                  </span>
                  <span>{renderTextWithEmoticons(msg.text)}</span>
                </div>
              );
            })
          )}
        </div>

        <aside
          className={`w98-chat-sidebar ${mobileUsersOpen ? '' : 'is-collapsed-mobile'}`}
          aria-label="Canais e conversas diretas"
        >
          <div className="w98-chat-sidebar-head">Canais</div>
          <div className="w98-chat-channel-list" role="list">
            <button
              type="button"
              role="listitem"
              className={`w98-chat-channel-btn ${activeChannel === ROOM_CHANNEL_ID ? 'is-selected' : ''}`}
              onClick={() => selectChannel(ROOM_CHANNEL_ID)}
            >
              <WinIcon name="chat" size={14} />
              <span className="w98-chat-user-name"># Chat da Sala</span>
              {roomUnread > 0 && (
                <span className="w98-chat-dm-badge" aria-label={`${roomUnread} não lidas`}>
                  {roomUnread > 99 ? '99+' : roomUnread}
                </span>
              )}
            </button>
          </div>

          <div className="w98-chat-sidebar-head">Online / DM ({totalOnline})</div>
          <div className="w98-chat-user-list" role="list">
            <div className="w98-chat-user-item is-local" role="listitem">
              <span
                style={{
                  width: 16,
                  height: 16,
                  display: 'inline-flex',
                  alignItems: 'center',
                  justifyContent: 'center',
                  flexShrink: 0,
                }}
              >
                <CursorGraphic config={userProfile.cursor} sizeOverride={13} />
              </span>
              <span
                className="w98-chat-user-name"
                title={`${userProfile.nickname || 'Visitante98'} (Você)`}
              >
                {userProfile.nickname || 'Visitante98'} (Você)
              </span>
            </div>

            {dmPeers.map((peer) => {
              const isSelected = activeChannel === peer.userId;
              const isTypingToMe = dmTypingUserIds.has(peer.userId);
              const isTypingInRoom = roomTypingIdSet.has(peer.userId);
              const peerUnread = unreadByChannel[peer.userId] ?? 0;
              return (
                <button
                  key={peer.userId}
                  type="button"
                  role="listitem"
                  className={`w98-chat-user-item is-clickable ${isSelected ? 'is-selected' : ''} ${
                    peer.online ? '' : 'is-offline'
                  }`}
                  title={
                    peer.online
                      ? `Abrir DM privada com ${peer.nickname}`
                      : `Ver histórico de DM com ${peer.nickname} (offline)`
                  }
                  onClick={() => selectChannel(peer.userId)}
                >
                  <span
                    style={{
                      width: 16,
                      height: 16,
                      display: 'inline-flex',
                      alignItems: 'center',
                      justifyContent: 'center',
                      flexShrink: 0,
                    }}
                  >
                    <CursorGraphic config={peer.cursor} sizeOverride={13} />
                  </span>
                  <span className="w98-chat-user-name">
                    {peer.nickname}
                    {peer.online ? '' : ' (offline)'}
                  </span>
                  {peerUnread > 0 ? (
                    <span className="w98-chat-dm-badge" aria-label={`${peerUnread} DMs não lidas`}>
                      {peerUnread > 99 ? '99+' : peerUnread}
                    </span>
                  ) : isTypingToMe || (activeChannel === ROOM_CHANNEL_ID && isTypingInRoom) ? (
                    <span className="w98-chat-user-typing" title="Digitando...">
                      ...
                    </span>
                  ) : null}
                </button>
              );
            })}
          </div>
        </aside>
      </div>

      <div className="w98-chat-typing-bar" aria-live="polite">
        <span>{typingText}</span>
        {errorMsg && <span className="w98-chat-error">{errorMsg}</span>}
      </div>

      <div className="w98-chat-composer-wrap" ref={emoWrapRef}>
        {emoOpen && (
          <div
            className="w98-chat-emo-popup"
            role="dialog"
            aria-label="Emoticons retrô"
            onPointerDown={(e) => e.stopPropagation()}
          >
            <div className="w98-chat-emo-title">Emoticons Retrô</div>
            <div className="w98-chat-emo-grid">
              {RETRO_EMOTICONS.map((emo) => (
                <button
                  key={emo.code}
                  type="button"
                  className="w98-chat-emo-btn"
                  title={`${emo.label} (${emo.code})`}
                  aria-label={`Inserir ${emo.label} ${emo.code}`}
                  onClick={() => handleInsertEmoticon(emo.code)}
                >
                  <EmoticonGlyph code={emo.code} size={16} />
                  <span>{emo.code}</span>
                </button>
              ))}
            </div>
          </div>
        )}

        <form className="w98-chat-composer" onSubmit={handleSubmit}>
          <button
            type="button"
            className={`w98-btn w98-btn-sm w98-chat-tool-btn ${emoOpen ? 'is-pressed' : ''}`}
            title="Inserir emoticon retrô"
            aria-label="Inserir emoticon retrô"
            aria-expanded={emoOpen}
            onClick={() => setEmoOpen((prev) => !prev)}
          >
            <EmoticonGlyph code=":)" size={14} />
          </button>

          <button
            type="button"
            className="w98-btn w98-btn-sm w98-chat-tool-btn"
            disabled={nudgeCooldownSec > 0}
            title={
              nudgeCooldownSec > 0
                ? `Aguarde ${nudgeCooldownSec}s para chamar atenção novamente`
                : activeDmPeer
                  ? `Chamar a atenção de ${activeDmPeer.nickname} (tremida MSN)`
                  : 'Chamar Atenção da sala (tremida MSN)'
            }
            aria-label="Chamar Atenção"
            onClick={handleNudge}
          >
            <WinIcon name="nudge" size={13} />
            <span>{nudgeCooldownSec > 0 ? `${nudgeCooldownSec}s` : 'Atenção'}</span>
          </button>

          <input
            ref={inputRef}
            type="text"
            className="w98-input w98-chat-input"
            value={draft}
            maxLength={MAX_CHAT_MESSAGE_CHARS}
            placeholder={
              activeDmPeer
                ? `Mensagem privada para ${activeDmPeer.nickname}...`
                : 'Digite no Chat da Sala, /me ação ou /ajuda...'
            }
            aria-label={
              activeDmPeer
                ? `Mensagem privada para ${activeDmPeer.nickname}`
                : 'Mensagem do Chat da Sala'
            }
            onChange={(e) => handleDraftChange(e.target.value)}
          />

          <button
            type="submit"
            className="w98-btn w98-btn-sm is-default"
            disabled={draft.trim().length === 0}
          >
            Enviar
          </button>
        </form>
      </div>
    </div>
  );
};
