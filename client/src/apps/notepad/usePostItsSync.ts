import { useCallback, useEffect, useRef, useState } from 'react';
import type * as Y from 'yjs';
import {
  DEFAULT_POSTIT_HEIGHT,
  DEFAULT_POSTIT_WIDTH,
  MAX_POSTITS,
  MAX_POSTIT_CHARS,
  MAX_POSTIT_HEIGHT,
  MAX_POSTIT_WIDTH,
  MIN_POSTIT_HEIGHT,
  MIN_POSTIT_WIDTH,
  POSTIT_COLOR_ORDER,
  YDOC_KEYS,
  clampNumber,
  sanitizeNickname,
  sanitizePostIt,
  sanitizePostItColor,
  type PostItColor,
  type PostItRecord,
} from '@winboos/shared';
import { useOS } from '../../os/store';

const LOCAL_POSTIT_MOVE_ORIGIN = 'local-postit-move';
const LOCAL_POSTIT_TEXT_ORIGIN = 'local-postit-text';
const POSTIT_MOVE_THROTTLE_MS = 32;
const POSTIT_TEXT_THROTTLE_MS = 60;

function generatePostItId(): string {
  if (typeof crypto !== 'undefined' && typeof crypto.randomUUID === 'function') {
    return `postit-${crypto.randomUUID().slice(0, 10)}`;
  }
  return `postit-${Date.now().toString(36)}-${Math.random().toString(36).slice(2, 6)}`;
}

function readPostItsFromMap(map: Y.Map<PostItRecord>): PostItRecord[] {
  const items: PostItRecord[] = [];
  map.forEach((raw) => {
    const clean = sanitizePostIt(raw);
    if (clean) items.push(clean);
  });
  items.sort((a, b) => a.id.localeCompare(b.id));
  return items.slice(0, MAX_POSTITS);
}

export const POSTIT_CREATED_EVENT = 'winboos:postit-created';

export interface CreatePostItOptions {
  text?: string;
  color?: PostItColor;
  author?: string;
  x?: number;
  y?: number;
}

export function createPostIt(
  ydoc: Y.Doc | null,
  options: CreatePostItOptions = {},
): PostItRecord | null {
  if (!ydoc) return null;
  const map = ydoc.getMap<PostItRecord>(YDOC_KEYS.POSTITS);
  if (map.size >= MAX_POSTITS) {
    return null;
  }

  const vw =
    typeof window !== 'undefined' ? (window.visualViewport?.width ?? window.innerWidth) : 1280;
  const isCompact = vw <= 640;
  const taskbarH = isCompact ? 36 : 30;
  const vh =
    typeof window !== 'undefined'
      ? Math.max(240, (window.visualViewport?.height ?? window.innerHeight) - taskbarH)
      : 700;

  const noteW = isCompact ? 168 : DEFAULT_POSTIT_WIDTH;
  const noteH = isCompact ? 142 : DEFAULT_POSTIT_HEIGHT;
  const idx = map.size;

  const defaultX = isCompact
    ? Math.max(12, Math.min(vw - noteW - 10, 28 + (idx % 3) * 26))
    : Math.max(118, Math.min(vw - noteW - 20, vw - noteW - 44 - (idx % 4) * 34));
  const defaultY = isCompact
    ? Math.max(12, Math.min(vh - noteH - 12, 24 + (idx % 4) * 28))
    : Math.max(20, Math.min(vh - noteH - 20, 28 + (idx % 5) * 32));

  const x =
    typeof options.x === 'number' && Number.isFinite(options.x)
      ? Math.round(clampNumber(options.x, 8, Math.max(8, vw - noteW - 8), defaultX))
      : Math.round(defaultX);
  const y =
    typeof options.y === 'number' && Number.isFinite(options.y)
      ? Math.round(clampNumber(options.y, 8, Math.max(8, vh - noteH - 8), defaultY))
      : Math.round(defaultY);

  const color: PostItColor =
    options.color !== undefined
      ? sanitizePostItColor(options.color)
      : POSTIT_COLOR_ORDER[idx % POSTIT_COLOR_ORDER.length];

  const clean = sanitizePostIt({
    id: generatePostItId(),
    text: (options.text ?? '').slice(0, MAX_POSTIT_CHARS),
    color,
    x,
    y,
    width: DEFAULT_POSTIT_WIDTH,
    height: DEFAULT_POSTIT_HEIGHT,
    author: sanitizeNickname(options.author),
    updatedAt: Date.now(),
  });
  if (!clean) return null;

  ydoc.transact(() => {
    map.set(clean.id, clean);
  });

  if (typeof window !== 'undefined') {
    window.dispatchEvent(new CustomEvent(POSTIT_CREATED_EVENT, { detail: { id: clean.id } }));
  }

  return clean;
}

export function usePostItsSync() {
  const { ydoc, userProfile } = useOS();
  const [postits, setPostits] = useState<PostItRecord[]>([]);

  const pendingGeometryRef = useRef<
    Map<string, { x?: number; y?: number; width?: number; height?: number }>
  >(new Map());
  const geometryTimerRef = useRef<number | null>(null);
  const lastGeometryFlushRef = useRef<number>(0);

  const pendingTextsRef = useRef<Map<string, string>>(new Map());
  const textTimerRef = useRef<number | null>(null);
  const lastTextFlushRef = useRef<number>(0);

  const flushPendingTexts = useCallback(
    (onlyId?: string) => {
      if (!ydoc || pendingTextsRef.current.size === 0) return;

      let batch: Array<[string, string]>;
      if (onlyId) {
        const val = pendingTextsRef.current.get(onlyId);
        if (val === undefined) return;
        pendingTextsRef.current.delete(onlyId);
        batch = [[onlyId, val]];
      } else {
        batch = Array.from(pendingTextsRef.current.entries());
        pendingTextsRef.current.clear();
        if (textTimerRef.current !== null) {
          window.clearTimeout(textTimerRef.current);
          textTimerRef.current = null;
        }
      }

      lastTextFlushRef.current = performance.now();
      const map = ydoc.getMap<PostItRecord>(YDOC_KEYS.POSTITS);
      ydoc.transact(() => {
        for (const [noteId, nextText] of batch) {
          const existing = map.get(noteId);
          if (existing && existing.text !== nextText) {
            const clean = sanitizePostIt({
              ...existing,
              text: nextText,
              updatedAt: Date.now(),
            });
            if (clean) {
              map.set(noteId, clean);
            }
          }
        }
      }, LOCAL_POSTIT_TEXT_ORIGIN);
    },
    [ydoc],
  );

  useEffect(() => {
    if (!ydoc) {
      setPostits([]);
      return;
    }

    const map = ydoc.getMap<PostItRecord>(YDOC_KEYS.POSTITS);
    setPostits(readPostItsFromMap(map));

    const handleObserve = (event: Y.YMapEvent<PostItRecord>) => {
      if (
        event.transaction.origin === LOCAL_POSTIT_MOVE_ORIGIN ||
        event.transaction.origin === LOCAL_POSTIT_TEXT_ORIGIN
      ) {
        return;
      }

      const changedKeys = event.changes.keys;

      // Remove pending buffers for notes deleted remotely
      changedKeys.forEach((change, key) => {
        if (change.action === 'delete') {
          pendingTextsRef.current.delete(key);
          pendingGeometryRef.current.delete(key);
        }
      });

      setPostits((prev) => {
        const prevById = new Map<string, PostItRecord>();
        for (const item of prev) {
          prevById.set(item.id, item);
        }

        const nextItems: PostItRecord[] = [];
        map.forEach((raw, key) => {
          // Preserve exact object reference & any local unflushed edits for untouched Post-its
          const existingPrev = prevById.get(key);
          if (existingPrev && !changedKeys.has(key)) {
            nextItems.push(existingPrev);
            return;
          }

          const clean = sanitizePostIt(raw);
          if (!clean) return;

          const pendingText = pendingTextsRef.current.get(clean.id);
          const pendingGeom = pendingGeometryRef.current.get(clean.id);
          if (pendingText !== undefined || pendingGeom !== undefined) {
            nextItems.push({
              ...clean,
              ...(pendingText !== undefined ? { text: pendingText } : undefined),
              ...(pendingGeom?.x !== undefined ? { x: pendingGeom.x } : undefined),
              ...(pendingGeom?.y !== undefined ? { y: pendingGeom.y } : undefined),
              ...(pendingGeom?.width !== undefined ? { width: pendingGeom.width } : undefined),
              ...(pendingGeom?.height !== undefined ? { height: pendingGeom.height } : undefined),
            });
            return;
          }

          nextItems.push(clean);
        });

        nextItems.sort((a, b) => a.id.localeCompare(b.id));
        return nextItems.slice(0, MAX_POSTITS);
      });
    };

    map.observe(handleObserve);
    return () => {
      map.unobserve(handleObserve);
      if (geometryTimerRef.current !== null) {
        window.clearTimeout(geometryTimerRef.current);
        geometryTimerRef.current = null;
      }
      if (textTimerRef.current !== null) {
        window.clearTimeout(textTimerRef.current);
        textTimerRef.current = null;
      }
      flushPendingTexts();
      pendingGeometryRef.current.clear();
      pendingTextsRef.current.clear();
    };
  }, [ydoc, flushPendingTexts]);

  const addPostIt = useCallback(
    (options?: Omit<CreatePostItOptions, 'author'>) => {
      return createPostIt(ydoc, {
        ...options,
        author: userProfile.nickname,
      });
    },
    [ydoc, userProfile.nickname],
  );

  const scheduleGeometrySync = useCallback(
    (id: string, patch: { x?: number; y?: number; width?: number; height?: number }) => {
      if (!ydoc) return;
      const prev = pendingGeometryRef.current.get(id) ?? {};
      pendingGeometryRef.current.set(id, { ...prev, ...patch });

      const flush = () => {
        if (!ydoc || pendingGeometryRef.current.size === 0) return;
        const batch = Array.from(pendingGeometryRef.current.entries());
        pendingGeometryRef.current.clear();
        lastGeometryFlushRef.current = performance.now();
        const map = ydoc.getMap<PostItRecord>(YDOC_KEYS.POSTITS);
        ydoc.transact(() => {
          for (const [noteId, geom] of batch) {
            const existing = map.get(noteId);
            if (existing) {
              map.set(noteId, {
                ...existing,
                ...(geom.x !== undefined ? { x: geom.x } : undefined),
                ...(geom.y !== undefined ? { y: geom.y } : undefined),
                ...(geom.width !== undefined ? { width: geom.width } : undefined),
                ...(geom.height !== undefined ? { height: geom.height } : undefined),
                updatedAt: Date.now(),
              });
            }
          }
        }, LOCAL_POSTIT_MOVE_ORIGIN);
      };

      const elapsed = performance.now() - lastGeometryFlushRef.current;
      if (elapsed >= POSTIT_MOVE_THROTTLE_MS) {
        if (geometryTimerRef.current !== null) {
          window.clearTimeout(geometryTimerRef.current);
          geometryTimerRef.current = null;
        }
        flush();
      } else if (geometryTimerRef.current === null) {
        geometryTimerRef.current = window.setTimeout(() => {
          geometryTimerRef.current = null;
          flush();
        }, POSTIT_MOVE_THROTTLE_MS - elapsed);
      }
    },
    [ydoc],
  );

  const movePostIt = useCallback(
    (id: string, x: number, y: number) => {
      const nextX = Math.round(clampNumber(x, 0, 4000, 0));
      const nextY = Math.round(clampNumber(y, 0, 4000, 0));

      setPostits((prev) =>
        prev.map((note) => (note.id === id ? { ...note, x: nextX, y: nextY } : note)),
      );
      scheduleGeometrySync(id, { x: nextX, y: nextY });
    },
    [scheduleGeometrySync],
  );

  const resizePostIt = useCallback(
    (id: string, width: number, height: number) => {
      const nextW = Math.round(
        clampNumber(width, MIN_POSTIT_WIDTH, MAX_POSTIT_WIDTH, DEFAULT_POSTIT_WIDTH),
      );
      const nextH = Math.round(
        clampNumber(height, MIN_POSTIT_HEIGHT, MAX_POSTIT_HEIGHT, DEFAULT_POSTIT_HEIGHT),
      );

      setPostits((prev) =>
        prev.map((note) => (note.id === id ? { ...note, width: nextW, height: nextH } : note)),
      );
      scheduleGeometrySync(id, { width: nextW, height: nextH });
    },
    [scheduleGeometrySync],
  );

  const updatePostItText = useCallback(
    (id: string, rawText: string) => {
      const text = rawText.slice(0, MAX_POSTIT_CHARS);
      setPostits((prev) =>
        prev.map((note) => (note.id === id ? { ...note, text } : note)),
      );

      if (!ydoc) return;
      pendingTextsRef.current.set(id, text);

      const elapsed = performance.now() - lastTextFlushRef.current;
      if (elapsed >= POSTIT_TEXT_THROTTLE_MS) {
        if (textTimerRef.current !== null) {
          window.clearTimeout(textTimerRef.current);
          textTimerRef.current = null;
        }
        flushPendingTexts();
      } else if (textTimerRef.current === null) {
        textTimerRef.current = window.setTimeout(() => {
          textTimerRef.current = null;
          flushPendingTexts();
        }, POSTIT_TEXT_THROTTLE_MS - elapsed);
      }
    },
    [ydoc, flushPendingTexts],
  );

  const setPostItColor = useCallback(
    (id: string, color: PostItColor) => {
      const safeColor = sanitizePostItColor(color);
      setPostits((prev) =>
        prev.map((note) => (note.id === id ? { ...note, color: safeColor } : note)),
      );
      if (!ydoc) return;
      const map = ydoc.getMap<PostItRecord>(YDOC_KEYS.POSTITS);
      const existing = map.get(id);
      if (!existing) return;
      ydoc.transact(() => {
        map.set(id, { ...existing, color: safeColor, updatedAt: Date.now() });
      });
    },
    [ydoc],
  );

  const deletePostIt = useCallback(
    (id: string) => {
      pendingGeometryRef.current.delete(id);
      pendingTextsRef.current.delete(id);
      setPostits((prev) => prev.filter((note) => note.id !== id));
      if (!ydoc) return;
      const map = ydoc.getMap<PostItRecord>(YDOC_KEYS.POSTITS);
      ydoc.transact(() => {
        map.delete(id);
      });
    },
    [ydoc],
  );

  return {
    postits,
    addPostIt,
    movePostIt,
    resizePostIt,
    updatePostItText,
    flushPostItText: flushPendingTexts,
    setPostItColor,
    deletePostIt,
  };
}
