import { useCallback, useEffect, useMemo, useRef, useState } from 'react';
import type * as Y from 'yjs';
import {
  MAX_TEXT_FILE_CHARS,
  getFileTextDocKey,
  getNotepadDraftDocKey,
  type DesktopFileRecord,
} from '@winboos/shared';

const FILE_MIRROR_DEBOUNCE_MS = 900;

function applyTextDiffToYText(yText: Y.Text, nextValue: string, origin: unknown): void {
  const prevValue = yText.toString();
  if (prevValue === nextValue) return;

  let start = 0;
  const minLen = Math.min(prevValue.length, nextValue.length);
  while (start < minLen && prevValue.charCodeAt(start) === nextValue.charCodeAt(start)) {
    start += 1;
  }

  let prevEnd = prevValue.length;
  let nextEnd = nextValue.length;
  while (
    prevEnd > start &&
    nextEnd > start &&
    prevValue.charCodeAt(prevEnd - 1) === nextValue.charCodeAt(nextEnd - 1)
  ) {
    prevEnd -= 1;
    nextEnd -= 1;
  }

  const deleteCount = prevEnd - start;
  const insertText = nextValue.slice(start, nextEnd);

  yText.doc?.transact(() => {
    if (deleteCount > 0) {
      yText.delete(start, deleteCount);
    }
    if (insertText.length > 0) {
      yText.insert(start, insertText);
    }
  }, origin);
}

interface UseNotepadSyncParams {
  ydoc: Y.Doc | null;
  windowId: string;
  fileId?: string;
  desktopFiles: readonly DesktopFileRecord[];
  textareaRef: React.RefObject<HTMLTextAreaElement | null>;
  onMirrorFileContent: (fileId: string, content: string) => void;
}

export function useNotepadSync({
  ydoc,
  windowId,
  fileId,
  desktopFiles,
  textareaRef,
  onMirrorFileContent,
}: UseNotepadSyncParams) {
  const activeFile = useMemo(
    () => (fileId ? desktopFiles.find((f) => f.id === fileId && f.kind === 'text') ?? null : null),
    [fileId, desktopFiles],
  );

  const effectiveFileId = activeFile ? activeFile.id : undefined;
  const maxChars = MAX_TEXT_FILE_CHARS;

  const yText = useMemo(() => {
    if (!ydoc) return null;
    return effectiveFileId
      ? ydoc.getText(getFileTextDocKey(effectiveFileId))
      : ydoc.getText(getNotepadDraftDocKey(windowId));
  }, [ydoc, windowId, effectiveFileId]);

  const [content, setContent] = useState<string>(() =>
    (yText?.toString() ?? activeFile?.content ?? '').slice(0, maxChars),
  );

  const localOriginRef = useRef<{ kind: 'local-notepad'; windowId: string }>({
    kind: 'local-notepad',
    windowId,
  });
  const mirrorTimerRef = useRef<number | null>(null);
  const pendingMirrorRef = useRef<{ fileId: string; content: string } | null>(null);
  const onMirrorRef = useRef(onMirrorFileContent);
  onMirrorRef.current = onMirrorFileContent;

  const flushMirror = useCallback(() => {
    if (mirrorTimerRef.current !== null) {
      window.clearTimeout(mirrorTimerRef.current);
      mirrorTimerRef.current = null;
    }
    const pending = pendingMirrorRef.current;
    if (pending) {
      pendingMirrorRef.current = null;
      onMirrorRef.current(pending.fileId, pending.content);
    }
  }, []);

  const scheduleMirror = useCallback(
    (targetFileId: string, nextValue: string) => {
      pendingMirrorRef.current = { fileId: targetFileId, content: nextValue };
      if (mirrorTimerRef.current !== null) {
        window.clearTimeout(mirrorTimerRef.current);
      }
      mirrorTimerRef.current = window.setTimeout(() => {
        mirrorTimerRef.current = null;
        flushMirror();
      }, FILE_MIRROR_DEBOUNCE_MS);
    },
    [flushMirror],
  );

  useEffect(() => {
    return () => {
      flushMirror();
    };
  }, [effectiveFileId, flushMirror]);

  useEffect(() => {
    if (!yText) {
      setContent((activeFile?.content ?? '').slice(0, maxChars));
      return;
    }

    // Hydrate Y.Text once if a file record already holds content while Y.Text is empty
    if (effectiveFileId && yText.length === 0 && activeFile && activeFile.content.length > 0) {
      yText.doc?.transact(() => {
        if (yText.length === 0) {
          yText.insert(0, activeFile.content.slice(0, maxChars));
        }
      }, localOriginRef.current);
    }

    setContent(yText.toString().slice(0, maxChars));

    const handleObserve = (event: {
      transaction: { origin: unknown };
      delta: Array<{ retain?: number; insert?: string | object; delete?: number }>;
    }) => {
      if (event.transaction.origin === localOriginRef.current) {
        return;
      }

      const nextText = yText.toString().slice(0, maxChars);

      const el = textareaRef.current;
      const hadFocus = el !== null && document.activeElement === el;
      let nextStart = el?.selectionStart ?? 0;
      let nextEnd = el?.selectionEnd ?? 0;

      if (hadFocus && el) {
        let cursor = 0;
        for (const op of event.delta) {
          if (typeof op.retain === 'number') {
            cursor += op.retain;
          } else if (typeof op.insert === 'string') {
            const len = op.insert.length;
            if (cursor <= nextStart) nextStart += len;
            if (cursor <= nextEnd) nextEnd += len;
            cursor += len;
          } else if (typeof op.delete === 'number') {
            const delEnd = cursor + op.delete;
            if (nextStart > cursor) {
              nextStart = nextStart <= delEnd ? cursor : nextStart - op.delete;
            }
            if (nextEnd > cursor) {
              nextEnd = nextEnd <= delEnd ? cursor : nextEnd - op.delete;
            }
          }
        }
      }

      setContent(nextText);

      if (hadFocus && el) {
        window.requestAnimationFrame(() => {
          const clampedStart = Math.max(0, Math.min(nextText.length, nextStart));
          const clampedEnd = Math.max(0, Math.min(nextText.length, nextEnd));
          el.setSelectionRange(clampedStart, clampedEnd);
        });
      }
    };

    yText.observe(handleObserve);
    return () => {
      yText.unobserve(handleObserve);
    };
  }, [yText, effectiveFileId, maxChars, textareaRef]);

  const setTextValue = useCallback(
    (rawNext: string) => {
      const nextValue = rawNext.slice(0, maxChars);
      setContent(nextValue);
      if (yText) {
        applyTextDiffToYText(yText, nextValue, localOriginRef.current);
      }
      if (effectiveFileId) {
        scheduleMirror(effectiveFileId, nextValue);
      }
    },
    [maxChars, yText, effectiveFileId, scheduleMirror],
  );

  const clearText = useCallback(() => {
    setContent('');
    if (yText && yText.length > 0) {
      yText.doc?.transact(() => {
        yText.delete(0, yText.length);
      }, localOriginRef.current);
    }
    if (effectiveFileId) {
      scheduleMirror(effectiveFileId, '');
    }
  }, [yText, effectiveFileId, scheduleMirror]);

  return {
    content,
    maxChars,
    activeFile,
    setTextValue,
    clearText,
    flushMirror,
  };
}
