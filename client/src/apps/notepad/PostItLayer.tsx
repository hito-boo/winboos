import React, { useCallback, useEffect, useRef, useState } from 'react';
import {
  DEFAULT_POSTIT_HEIGHT,
  DEFAULT_POSTIT_WIDTH,
  MAX_POSTIT_CHARS,
  MAX_POSTIT_HEIGHT,
  MAX_POSTIT_WIDTH,
  MIN_POSTIT_HEIGHT,
  MIN_POSTIT_WIDTH,
  POSTIT_COLOR_ORDER,
  POSTIT_COLOR_STYLES,
  resolvePostItTheme,
  type PostItColor,
  type PostItRecord,
} from '@winboos/shared';
import type { ResizeCursorMode } from '../../os/cursors';
import { WinColorPicker } from '../../os/WinColorPicker';
import { POSTIT_CREATED_EVENT, usePostItsSync } from './usePostItsSync';
import './notepad.css';

interface PostItLayerProps {
  desktopRef: React.RefObject<HTMLElement | null>;
  onInteract?: () => void;
}

type PostItResizeDir = 'e' | 's' | 'se';

function readViewportSize(): { width: number; height: number } {
  if (typeof window === 'undefined') {
    return { width: 1280, height: 720 };
  }
  const vv = window.visualViewport;
  return {
    width: Math.round(vv?.width ?? window.innerWidth),
    height: Math.round(vv?.height ?? window.innerHeight),
  };
}

interface PostItCardProps {
  note: PostItRecord;
  desktopW: number;
  desktopH: number;
  taskbarH: number;
  showPalette: boolean;
  desktopRef: React.RefObject<HTMLElement | null>;
  onInteract?: () => void;
  onTogglePalette: (id: string) => void;
  onClosePalette: () => void;
  onMove: (id: string, x: number, y: number) => void;
  onResize: (id: string, width: number, height: number) => void;
  onChangeText: (id: string, text: string) => void;
  onBlurText: (id: string) => void;
  onSetColor: (id: string, color: PostItColor) => void;
  onDelete: (id: string) => void;
  onRegisterTextarea: (id: string, el: HTMLTextAreaElement | null) => void;
}

const PostItCard: React.FC<PostItCardProps> = React.memo(
  ({
    note,
    desktopW,
    desktopH,
    taskbarH,
    showPalette,
    desktopRef,
    onInteract,
    onTogglePalette,
    onClosePalette,
    onMove,
    onResize,
    onChangeText,
    onBlurText,
    onSetColor,
    onDelete,
    onRegisterTextarea,
  }) => {
    const theme = resolvePostItTheme(note.color);
    const rawW = note.width || DEFAULT_POSTIT_WIDTH;
    const rawH = note.height || DEFAULT_POSTIT_HEIGHT;
    const maxVisualW = Math.max(MIN_POSTIT_WIDTH, desktopW - 12);
    const maxVisualH = Math.max(MIN_POSTIT_HEIGHT, desktopH - 12);
    const displayW = Math.min(rawW, maxVisualW);
    const displayH = Math.min(rawH, maxVisualH);
    const displayX = Math.max(6, Math.min(Math.max(6, desktopW - displayW - 6), note.x));
    const displayY = Math.max(6, Math.min(Math.max(6, desktopH - displayH - 6), note.y));
    const isDarkBg = theme.text === '#ffffff';

    const handleHeaderPointerDown = (e: React.PointerEvent<HTMLDivElement>) => {
      const isTouch = e.pointerType === 'touch';
      if (!isTouch && e.button !== 0) return;
      if ((e.target as HTMLElement).closest('button')) return;

      e.stopPropagation();
      onInteract?.();
      onClosePalette();

      const pointerId = e.pointerId;
      const startPointerX = e.clientX;
      const startPointerY = e.clientY;
      const startX = displayX;
      const startY = displayY;

      const handleMove = (moveEvent: PointerEvent) => {
        if (moveEvent.pointerId !== pointerId) return;
        const rect = desktopRef.current?.getBoundingClientRect();
        const maxX = Math.max(6, (rect?.width ?? window.innerWidth) - displayW - 6);
        const maxY = Math.max(6, (rect?.height ?? window.innerHeight - taskbarH) - displayH - 6);
        const nextX = Math.max(
          6,
          Math.min(maxX, Math.round(startX + (moveEvent.clientX - startPointerX))),
        );
        const nextY = Math.max(
          6,
          Math.min(maxY, Math.round(startY + (moveEvent.clientY - startPointerY))),
        );
        onMove(note.id, nextX, nextY);
      };

      const handleEnd = (endEvent: PointerEvent) => {
        if (endEvent.pointerId !== pointerId) return;
        window.removeEventListener('pointermove', handleMove);
        window.removeEventListener('pointerup', handleEnd);
        window.removeEventListener('pointercancel', handleEnd);
      };

      window.addEventListener('pointermove', handleMove);
      window.addEventListener('pointerup', handleEnd);
      window.addEventListener('pointercancel', handleEnd);
    };

    const handleResizePointerDown =
      (dir: PostItResizeDir, cursorMode: ResizeCursorMode) =>
      (e: React.PointerEvent<HTMLDivElement>) => {
        const isTouch = e.pointerType === 'touch';
        if (!isTouch && e.button !== 0) return;
        e.stopPropagation();
        e.preventDefault();
        onInteract?.();

        if (!isTouch) {
          document.body.dataset.activeResizeCursor = cursorMode;
        }

        const pointerId = e.pointerId;
        const startPointerX = e.clientX;
        const startPointerY = e.clientY;
        const startW = displayW;
        const startH = displayH;

        const handleMove = (moveEvent: PointerEvent) => {
          if (moveEvent.pointerId !== pointerId) return;
          const rect = desktopRef.current?.getBoundingClientRect();
          const availW = Math.max(
            MIN_POSTIT_WIDTH,
            (rect?.width ?? window.innerWidth) - displayX - 6,
          );
          const availH = Math.max(
            MIN_POSTIT_HEIGHT,
            (rect?.height ?? window.innerHeight - taskbarH) - displayY - 6,
          );
          const maxW = Math.min(MAX_POSTIT_WIDTH, availW);
          const maxH = Math.min(MAX_POSTIT_HEIGHT, availH);

          const nextW = dir.includes('e')
            ? Math.max(
                MIN_POSTIT_WIDTH,
                Math.min(maxW, Math.round(startW + (moveEvent.clientX - startPointerX))),
              )
            : startW;
          const nextH = dir.includes('s')
            ? Math.max(
                MIN_POSTIT_HEIGHT,
                Math.min(maxH, Math.round(startH + (moveEvent.clientY - startPointerY))),
              )
            : startH;

          onResize(note.id, nextW, nextH);
        };

        const handleEnd = (endEvent: PointerEvent) => {
          if (endEvent.pointerId !== pointerId) return;
          delete document.body.dataset.activeResizeCursor;
          window.removeEventListener('pointermove', handleMove);
          window.removeEventListener('pointerup', handleEnd);
          window.removeEventListener('pointercancel', handleEnd);
        };

        window.addEventListener('pointermove', handleMove);
        window.addEventListener('pointerup', handleEnd);
        window.addEventListener('pointercancel', handleEnd);
      };

    return (
      <article
        className={`postit-note ${isDarkBg ? 'is-dark-bg' : ''}`}
        data-postit-id={note.id}
        style={{
          left: displayX,
          top: displayY,
          width: displayW,
          height: displayH,
          backgroundColor: theme.bg,
          borderColor: theme.border,
          color: theme.text,
        }}
        onPointerDown={(e) => {
          e.stopPropagation();
          onInteract?.();
        }}
        onContextMenu={(e) => e.stopPropagation()}
      >
        <div
          className="postit-header"
          style={{ backgroundColor: theme.header, color: theme.text }}
          onPointerDown={handleHeaderPointerDown}
          title="Arraste para mover o Post-it"
        >
          <span className="postit-header-grip" style={{ color: theme.text }}>
            Post-it
          </span>

          <div className="postit-header-actions">
            <button
              type="button"
              className="postit-tool-btn postit-color-btn"
              title="Escolher cor do Post-it"
              aria-label="Escolher cor do Post-it"
              aria-expanded={showPalette}
              onPointerDown={(e) => e.stopPropagation()}
              onClick={(e) => {
                e.stopPropagation();
                onTogglePalette(note.id);
              }}
            >
              <span className="postit-color-dot" style={{ backgroundColor: theme.bg }} />
              <span className="postit-color-btn-label">Cor</span>
            </button>
            <button
              type="button"
              className="postit-tool-btn"
              title="Excluir Post-it"
              aria-label="Excluir Post-it"
              onPointerDown={(e) => e.stopPropagation()}
              onClick={(e) => {
                e.stopPropagation();
                onDelete(note.id);
              }}
            >
              ×
            </button>
          </div>
        </div>

        {showPalette && (
          <div
            className="postit-palette-bar"
            role="group"
            aria-label="Cores do Post-it"
            onPointerDown={(e) => e.stopPropagation()}
          >
            <div className="postit-palette-presets">
              {POSTIT_COLOR_ORDER.map((colorKey) => {
                const swatch = POSTIT_COLOR_STYLES[colorKey];
                return (
                  <button
                    key={colorKey}
                    type="button"
                    className={`postit-palette-swatch ${note.color === colorKey ? 'is-active' : ''}`}
                    style={{ backgroundColor: swatch.bg }}
                    title={swatch.label}
                    aria-label={`Cor ${swatch.label}`}
                    onClick={(e) => {
                      e.stopPropagation();
                      onSetColor(note.id, colorKey);
                      onClosePalette();
                    }}
                  />
                );
              })}
            </div>
            <div className="postit-palette-custom">
              <span className="postit-palette-custom-label">Livre:</span>
              <WinColorPicker
                value={theme.bg}
                ariaLabel="Escolher cor personalizada do Post-it"
                onChange={(hex) => onSetColor(note.id, hex as PostItColor)}
              />
            </div>
          </div>
        )}

        <textarea
          ref={(el) => onRegisterTextarea(note.id, el)}
          className="postit-textarea"
          style={{ color: theme.text }}
          value={note.text}
          onChange={(e) => onChangeText(note.id, e.target.value)}
          onBlur={() => onBlurText(note.id)}
          maxLength={MAX_POSTIT_CHARS}
          spellCheck={false}
          aria-label={`Texto do Post-it de ${note.author}`}
          placeholder="Escreva um lembrete..."
          onPointerDown={(e) => e.stopPropagation()}
        />

        <div
          className="postit-footer"
          style={{ color: isDarkBg ? 'rgba(255,255,255,0.82)' : 'rgba(0,0,0,0.68)' }}
        >
          <span className="postit-author" title={`Autor: ${note.author}`}>
            por {note.author}
          </span>
          <span className="postit-count">
            {note.text.length}/{MAX_POSTIT_CHARS}
          </span>
        </div>

        <div
          className="postit-resize-handle postit-resize-e"
          data-resize-cursor="ew-resize"
          title="Redimensionar largura"
          onPointerDown={handleResizePointerDown('e', 'ew-resize')}
        />
        <div
          className="postit-resize-handle postit-resize-s"
          data-resize-cursor="ns-resize"
          title="Redimensionar altura"
          onPointerDown={handleResizePointerDown('s', 'ns-resize')}
        />
        <div
          className="postit-resize-handle postit-resize-se"
          data-resize-cursor="nwse-resize"
          title="Arraste para redimensionar o Post-it"
          aria-label="Redimensionar Post-it"
          onPointerDown={handleResizePointerDown('se', 'nwse-resize')}
        />
      </article>
    );
  },
);

export const PostItLayer: React.FC<PostItLayerProps> = ({ desktopRef, onInteract }) => {
  const {
    postits,
    movePostIt,
    resizePostIt,
    updatePostItText,
    flushPostItText,
    setPostItColor,
    deletePostIt,
  } = usePostItsSync();
  const [openPaletteId, setOpenPaletteId] = useState<string | null>(null);
  const [viewport, setViewport] = useState(readViewportSize);

  const pendingFocusIdRef = useRef<string | null>(null);
  const textareaRefs = useRef<Map<string, HTMLTextAreaElement>>(new Map());

  const handleTogglePalette = useCallback((id: string) => {
    setOpenPaletteId((prev) => (prev === id ? null : id));
  }, []);

  const handleClosePalette = useCallback(() => {
    setOpenPaletteId(null);
  }, []);

  const handleRegisterTextarea = useCallback((id: string, el: HTMLTextAreaElement | null) => {
    if (el) {
      textareaRefs.current.set(id, el);
    } else {
      textareaRefs.current.delete(id);
    }
  }, []);

  useEffect(() => {
    const update = () => setViewport(readViewportSize());
    window.addEventListener('resize', update);
    window.visualViewport?.addEventListener('resize', update);
    return () => {
      window.removeEventListener('resize', update);
      window.visualViewport?.removeEventListener('resize', update);
    };
  }, []);

  // Auto-focus newly created local Post-it so the user can type right away
  useEffect(() => {
    const handleCreated = (event: Event) => {
      const id = (event as CustomEvent<{ id?: string }>).detail?.id;
      if (!id) return;
      pendingFocusIdRef.current = id;
      window.requestAnimationFrame(() => {
        const el = textareaRefs.current.get(id);
        if (el) {
          el.focus();
          pendingFocusIdRef.current = null;
        }
      });
    };
    window.addEventListener(POSTIT_CREATED_EVENT, handleCreated);
    return () => window.removeEventListener(POSTIT_CREATED_EVENT, handleCreated);
  }, []);

  useEffect(() => {
    const targetId = pendingFocusIdRef.current;
    if (!targetId) return;
    const el = textareaRefs.current.get(targetId);
    if (el) {
      el.focus();
      pendingFocusIdRef.current = null;
    }
  }, [postits]);

  if (postits.length === 0) {
    return null;
  }

  const isCompact = viewport.width <= 640;
  const taskbarH = isCompact ? 36 : 30;
  const desktopW = viewport.width;
  const desktopH = Math.max(200, viewport.height - taskbarH);

  return (
    <div className="postit-layer" aria-label="Post-its da sala">
      {postits.map((note) => (
        <PostItCard
          key={note.id}
          note={note}
          desktopW={desktopW}
          desktopH={desktopH}
          taskbarH={taskbarH}
          showPalette={openPaletteId === note.id}
          desktopRef={desktopRef}
          onInteract={onInteract}
          onTogglePalette={handleTogglePalette}
          onClosePalette={handleClosePalette}
          onMove={movePostIt}
          onResize={resizePostIt}
          onChangeText={updatePostItText}
          onBlurText={flushPostItText}
          onSetColor={setPostItColor}
          onDelete={deletePostIt}
          onRegisterTextarea={handleRegisterTextarea}
        />
      ))}
    </div>
  );
};
