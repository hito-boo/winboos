import React, { useEffect, useMemo, useRef, useState } from 'react';
import type * as Y from 'yjs';
import { MAX_SCRATCHPAD_CHARS, YDOC_KEYS } from '@winboos/shared';
import { WinIcon } from '../../assets/icons';
import { useOS } from '../../os/store';
import type { AppComponentProps } from '../registry';
import './room-board.css';

const LOCAL_BOARD_ORIGIN = 'local-room-board-edit';

function applyTextDiffToYText(yText: Y.Text, nextValue: string): void {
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
  }, LOCAL_BOARD_ORIGIN);
}

export const RoomBoardApp: React.FC<AppComponentProps> = () => {
  const { ydoc, connectionStatus, remoteUsers, userProfile } = useOS();
  const scratchpadText = useMemo(
    () => (ydoc ? ydoc.getText(YDOC_KEYS.SCRATCHPAD) : null),
    [ydoc],
  );
  const [content, setContent] = useState<string>(
    () => scratchpadText?.toString().slice(0, MAX_SCRATCHPAD_CHARS) ?? '',
  );
  const textareaRef = useRef<HTMLTextAreaElement | null>(null);

  useEffect(() => {
    if (!scratchpadText) {
      setContent('');
      return;
    }

    setContent(scratchpadText.toString().slice(0, MAX_SCRATCHPAD_CHARS));

    const handleObserve = (event: {
      transaction: { origin: unknown };
      delta: Array<{ retain?: number; insert?: string | object; delete?: number }>;
    }) => {
      const nextText = scratchpadText.toString().slice(0, MAX_SCRATCHPAD_CHARS);
      if (event.transaction.origin === LOCAL_BOARD_ORIGIN) {
        setContent(nextText);
        return;
      }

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

    scratchpadText.observe(handleObserve);
    return () => {
      scratchpadText.unobserve(handleObserve);
    };
  }, [scratchpadText]);

  const handleChange = (e: React.ChangeEvent<HTMLTextAreaElement>) => {
    const nextValue = e.target.value.slice(0, MAX_SCRATCHPAD_CHARS);
    setContent(nextValue);
    if (scratchpadText) {
      applyTextDiffToYText(scratchpadText, nextValue);
    }
  };

  const handleClear = () => {
    if (!scratchpadText || scratchpadText.length === 0) return;
    scratchpadText.doc?.transact(() => {
      scratchpadText.delete(0, scratchpadText.length);
    }, LOCAL_BOARD_ORIGIN);
    setContent('');
    textareaRef.current?.focus();
  };

  const onlineCount = remoteUsers.length + 1;
  const statusLabel =
    connectionStatus === 'connected'
      ? 'Conectado'
      : connectionStatus === 'reconnecting'
        ? 'Reconectando...'
        : connectionStatus === 'connecting'
          ? 'Conectando...'
          : 'Modo offline';

  return (
    <div className="w98-col" style={{ height: '100%', gap: 6 }}>
      <div
        className="w98-row w98-raised-thin"
        style={{
          padding: '4px 7px',
          justifyContent: 'space-between',
          flexWrap: 'wrap',
          gap: 6,
        }}
      >
        <div className="w98-row" style={{ gap: 6 }}>
          <WinIcon name="board" size={16} />
          <span>
            <strong>Sala #{userProfile.roomCode}</strong> - janela e texto compartilhados ao vivo
          </span>
        </div>

        <button
          type="button"
          className="w98-btn w98-btn-sm"
          onClick={handleClear}
          disabled={content.length === 0}
        >
          Limpar Mural
        </button>
      </div>

      <textarea
        ref={textareaRef}
        className="w98-board-textarea"
        value={content}
        onChange={handleChange}
        maxLength={MAX_SCRATCHPAD_CHARS}
        spellCheck={false}
        aria-label="Texto colaborativo do Mural da Sala"
        placeholder="Digite aqui qualquer recado, lista ou rascunho - todos na sala veem e editam junto em tempo real..."
      />

      <div className="w98-statusbar" aria-live="polite">
        <span className="w98-status-cell" style={{ flex: 1 }}>
          {statusLabel}
        </span>
        <span className="w98-status-cell">
          {content.length}/{MAX_SCRATCHPAD_CHARS} caracteres
        </span>
        <span className="w98-status-cell">{onlineCount} online</span>
      </div>
    </div>
  );
};
