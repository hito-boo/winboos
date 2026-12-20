import { useCallback, useEffect, useRef, useState } from 'react';
import type * as Y from 'yjs';
import {
  DEFAULT_PAINT_BG_COLOR,
  MAX_PAINT_OPS,
  YDOC_KEYS,
  sanitizeHexColor,
  sanitizePaintDataUrl,
  sanitizePaintOperation,
  sanitizePaintPreview,
  type PaintOperation,
  type PaintPreview,
} from '@winboos/shared';
import { useOS } from '../../os/store';

const PREVIEW_THROTTLE_MS = 50;
const AWARENESS_PAINT_FIELD = 'paintPreview';

function buildRemotePreviewsSignature(entries: readonly { clientId: number; preview: PaintPreview }[]): string {
  if (entries.length === 0) return '';
  return entries
    .map(({ clientId, preview }) => {
      const pts = preview.points;
      const lastPt = pts && pts.length > 0 ? pts[pts.length - 1] : null;
      return [
        clientId,
        preview.updatedAt,
        preview.tool,
        preview.color,
        preview.size,
        preview.filled ? 1 : 0,
        pts ? `${pts.length}:${lastPt?.x ?? ''},${lastPt?.y ?? ''}` : '',
        preview.from ? `${preview.from.x},${preview.from.y}` : '',
        preview.to ? `${preview.to.x},${preview.to.y}` : '',
      ].join('|');
    })
    .join(';');
}

export interface PaintMetaState {
  bgColor: string;
  bgImage?: string;
}

function readPaintOps(arr: Y.Array<PaintOperation>): PaintOperation[] {
  const result: PaintOperation[] = [];
  arr.forEach((raw) => {
    const clean = sanitizePaintOperation(raw);
    if (clean) result.push(clean);
  });
  return result.slice(-MAX_PAINT_OPS);
}

function readPaintMeta(map: Y.Map<unknown>): PaintMetaState {
  return {
    bgColor: sanitizeHexColor(map.get('bgColor'), DEFAULT_PAINT_BG_COLOR),
    bgImage: sanitizePaintDataUrl(map.get('bgImage')),
  };
}

export function loadImageIntoPaintDoc(ydoc: Y.Doc | null, pngDataUrl: string): boolean {
  if (!ydoc) return false;
  const safeUrl = sanitizePaintDataUrl(pngDataUrl);
  if (!safeUrl) return false;

  const opsArr = ydoc.getArray<PaintOperation>(YDOC_KEYS.PAINT_OPS);
  const metaMap = ydoc.getMap<unknown>(YDOC_KEYS.PAINT_META);

  ydoc.transact(() => {
    if (opsArr.length > 0) {
      opsArr.delete(0, opsArr.length);
    }
    metaMap.set('bgColor', DEFAULT_PAINT_BG_COLOR);
    metaMap.set('bgImage', safeUrl);
  });
  return true;
}

export function usePaintSync() {
  const { ydoc, awareness, userProfile } = useOS();

  const [ops, setOps] = useState<PaintOperation[]>([]);
  const [meta, setMeta] = useState<PaintMetaState>({ bgColor: DEFAULT_PAINT_BG_COLOR });
  const [remotePreviews, setRemotePreviews] = useState<PaintPreview[]>([]);

  const lastPreviewFlushRef = useRef<number>(0);
  const previewTimerRef = useRef<number | null>(null);
  const pendingPreviewRef = useRef<PaintPreview | null>(null);
  const lastRemoteSigRef = useRef<string>('');

  useEffect(() => {
    if (!ydoc) {
      setOps([]);
      setMeta({ bgColor: DEFAULT_PAINT_BG_COLOR });
      return;
    }

    const opsArr = ydoc.getArray<PaintOperation>(YDOC_KEYS.PAINT_OPS);
    const metaMap = ydoc.getMap<unknown>(YDOC_KEYS.PAINT_META);

    setOps(readPaintOps(opsArr));
    setMeta(readPaintMeta(metaMap));

    const handleOps = () => setOps(readPaintOps(opsArr));
    const handleMeta = () => setMeta(readPaintMeta(metaMap));

    opsArr.observe(handleOps);
    metaMap.observe(handleMeta);

    return () => {
      opsArr.unobserve(handleOps);
      metaMap.unobserve(handleMeta);
    };
  }, [ydoc]);

  useEffect(() => {
    if (!awareness || !ydoc) {
      lastRemoteSigRef.current = '';
      setRemotePreviews([]);
      return;
    }

    lastRemoteSigRef.current = '';
    const localClientId = ydoc.clientID;

    const readRemotes = () => {
      const states = awareness.getStates();
      const entries: { clientId: number; preview: PaintPreview }[] = [];
      states.forEach((rawState, clientId) => {
        if (clientId === localClientId || !rawState || typeof rawState !== 'object') return;
        const field = (rawState as Record<string, unknown>)[AWARENESS_PAINT_FIELD];
        if (!field) return;
        const clean = sanitizePaintPreview(field);
        if (clean) entries.push({ clientId, preview: clean });
      });
      entries.sort((a, b) => a.clientId - b.clientId);
      const nextSig = buildRemotePreviewsSignature(entries);
      if (nextSig === lastRemoteSigRef.current) {
        return;
      }
      lastRemoteSigRef.current = nextSig;
      setRemotePreviews(entries.map((entry) => entry.preview));
    };

    readRemotes();
    awareness.on('change', readRemotes);

    return () => {
      awareness.off('change', readRemotes);
      if (previewTimerRef.current !== null) {
        window.clearTimeout(previewTimerRef.current);
        previewTimerRef.current = null;
      }
      pendingPreviewRef.current = null;
      try {
        awareness.setLocalStateField(AWARENESS_PAINT_FIELD, null);
      } catch {
        // Ignore cleanup errors
      }
    };
  }, [awareness, ydoc]);

  const publishPreview = useCallback(
    (preview: PaintPreview | null) => {
      if (!awareness) return;

      if (!preview) {
        if (previewTimerRef.current !== null) {
          window.clearTimeout(previewTimerRef.current);
          previewTimerRef.current = null;
        }
        pendingPreviewRef.current = null;
        awareness.setLocalStateField(AWARENESS_PAINT_FIELD, null);
        lastPreviewFlushRef.current = performance.now();
        return;
      }

      pendingPreviewRef.current = preview;
      const now = performance.now();
      const elapsed = now - lastPreviewFlushRef.current;

      const flush = () => {
        if (!awareness) return;
        const next = pendingPreviewRef.current;
        pendingPreviewRef.current = null;
        lastPreviewFlushRef.current = performance.now();
        awareness.setLocalStateField(AWARENESS_PAINT_FIELD, next);
      };

      if (elapsed >= PREVIEW_THROTTLE_MS) {
        if (previewTimerRef.current !== null) {
          window.clearTimeout(previewTimerRef.current);
          previewTimerRef.current = null;
        }
        flush();
      } else if (previewTimerRef.current === null) {
        previewTimerRef.current = window.setTimeout(() => {
          previewTimerRef.current = null;
          flush();
        }, PREVIEW_THROTTLE_MS - elapsed);
      }
    },
    [awareness],
  );

  const pushOperation = useCallback(
    (rawOp: PaintOperation) => {
      if (!ydoc) return;
      const clean = sanitizePaintOperation(rawOp);
      if (!clean) return;

      const opsArr = ydoc.getArray<PaintOperation>(YDOC_KEYS.PAINT_OPS);
      ydoc.transact(() => {
        if (opsArr.length >= MAX_PAINT_OPS) {
          const overflow = opsArr.length - MAX_PAINT_OPS + 1;
          opsArr.delete(0, overflow);
        }
        opsArr.push([clean]);
      });
    },
    [ydoc],
  );

  const undoLastOwnOperation = useCallback((): boolean => {
    if (!ydoc) return false;
    const opsArr = ydoc.getArray<PaintOperation>(YDOC_KEYS.PAINT_OPS);
    const currentAuthor = userProfile.nickname || 'Visitante98';
    const items = opsArr.toArray();

    for (let i = items.length - 1; i >= 0; i -= 1) {
      if (items[i]?.author === currentAuthor) {
        ydoc.transact(() => {
          opsArr.delete(i, 1);
        });
        return true;
      }
    }
    return false;
  }, [ydoc, userProfile.nickname]);

  const clearCanvas = useCallback(
    (bgColor = DEFAULT_PAINT_BG_COLOR) => {
      if (!ydoc) return;
      const opsArr = ydoc.getArray<PaintOperation>(YDOC_KEYS.PAINT_OPS);
      const metaMap = ydoc.getMap<unknown>(YDOC_KEYS.PAINT_META);
      const safeBg = sanitizeHexColor(bgColor, DEFAULT_PAINT_BG_COLOR);

      ydoc.transact(() => {
        if (opsArr.length > 0) {
          opsArr.delete(0, opsArr.length);
        }
        metaMap.set('bgColor', safeBg);
        metaMap.delete('bgImage');
      });
    },
    [ydoc],
  );

  const setBackgroundImage = useCallback(
    (pngDataUrl: string): boolean => {
      return loadImageIntoPaintDoc(ydoc, pngDataUrl);
    },
    [ydoc],
  );

  return {
    ops,
    meta,
    remotePreviews,
    publishPreview,
    pushOperation,
    undoLastOwnOperation,
    clearCanvas,
    setBackgroundImage,
  };
}
