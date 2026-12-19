import React, { useEffect, useRef, useState } from 'react';
import type { WindowConfig } from '@winboos/shared';
import { WinIcon } from '../assets/icons';
import type { ResizeCursorMode } from './cursors';
import { useOS } from './store';

interface WindowFrameProps {
  win: WindowConfig;
  isActive: boolean;
  children: React.ReactNode;
}

type ResizeDir = 'n' | 's' | 'e' | 'w' | 'ne' | 'nw' | 'se' | 'sw';

const RESIZE_DIRS: { dir: ResizeDir; cursorMode: ResizeCursorMode }[] = [
  { dir: 'n', cursorMode: 'ns-resize' },
  { dir: 's', cursorMode: 'ns-resize' },
  { dir: 'e', cursorMode: 'ew-resize' },
  { dir: 'w', cursorMode: 'ew-resize' },
  { dir: 'ne', cursorMode: 'nesw-resize' },
  { dir: 'sw', cursorMode: 'nesw-resize' },
  { dir: 'nw', cursorMode: 'nwse-resize' },
  { dir: 'se', cursorMode: 'nwse-resize' },
];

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

export const WindowFrame: React.FC<WindowFrameProps> = ({ win, isActive, children }) => {
  const {
    focusWindow,
    closeWindow,
    minimizeWindow,
    toggleMaximizeWindow,
    moveWindow,
    resizeWindow,
  } = useOS();

  const draggingRef = useRef(false);
  const [viewport, setViewport] = useState(readViewportSize);

  useEffect(() => {
    const update = () => setViewport(readViewportSize());
    window.addEventListener('resize', update);
    window.visualViewport?.addEventListener('resize', update);
    return () => {
      window.removeEventListener('resize', update);
      window.visualViewport?.removeEventListener('resize', update);
    };
  }, []);

  const isCompact = viewport.width <= 640;
  const taskbarH = isCompact ? 36 : 30;
  const desktopH = Math.max(200, viewport.height - taskbarH);

  // Visually adapt window bounds to smaller screens (mobile) without breaking desktop peers
  const maxVisualW = Math.max(240, viewport.width - (isCompact ? 8 : 16));
  const maxVisualH = Math.max(180, desktopH - (isCompact ? 8 : 16));
  const displayWidth = isCompact ? Math.min(win.width, maxVisualW) : win.width;
  const displayHeight = isCompact ? Math.min(win.height, maxVisualH) : win.height;
  const displayX = isCompact
    ? Math.max(4, Math.min(Math.max(4, viewport.width - displayWidth - 4), win.x))
    : win.x;
  const displayY = isCompact
    ? Math.max(4, Math.min(Math.max(4, desktopH - displayHeight - 4), win.y))
    : Math.max(0, Math.min(Math.max(0, desktopH - 32), win.y));

  const handleTitlePointerDown = (e: React.PointerEvent<HTMLDivElement>) => {
    const isTouch = e.pointerType === 'touch';
    if (!isTouch && e.button !== 0) return;
    if ((e.target as HTMLElement).closest('button')) return;

    e.stopPropagation();
    focusWindow(win.id);
    if (win.maximized) return;

    draggingRef.current = true;
    const pointerId = e.pointerId;
    const startPointerX = e.clientX;
    const startPointerY = e.clientY;
    const startX = displayX;
    const startY = displayY;

    const handleMove = (moveEvent: PointerEvent) => {
      if (!draggingRef.current || moveEvent.pointerId !== pointerId) return;
      const dx = moveEvent.clientX - startPointerX;
      const dy = moveEvent.clientY - startPointerY;
      const vw = window.visualViewport?.width ?? window.innerWidth;
      const vh = window.visualViewport?.height ?? window.innerHeight;
      const compactNow = vw <= 640;
      const tbH = compactNow ? 36 : 30;
      const availH = Math.max(200, vh - tbH);

      const minX = compactNow ? 4 : -displayWidth + 100;
      const maxX = compactNow
        ? Math.max(4, vw - displayWidth - 4)
        : Math.max(0, vw - 100);
      const maxY = compactNow
        ? Math.max(4, availH - Math.min(displayHeight, 64))
        : Math.max(0, availH - 32);

      const nextX = Math.round(Math.max(minX, Math.min(maxX, startX + dx)));
      const nextY = Math.round(Math.max(0, Math.min(maxY, startY + dy)));
      moveWindow(win.id, nextX, nextY);
    };

    const handleEnd = (endEvent: PointerEvent) => {
      if (endEvent.pointerId !== pointerId) return;
      draggingRef.current = false;
      window.removeEventListener('pointermove', handleMove);
      window.removeEventListener('pointerup', handleEnd);
      window.removeEventListener('pointercancel', handleEnd);
    };

    window.addEventListener('pointermove', handleMove);
    window.addEventListener('pointerup', handleEnd);
    window.addEventListener('pointercancel', handleEnd);
  };

  const handleResizePointerDown =
    (dir: ResizeDir, cursorMode: ResizeCursorMode) => (e: React.PointerEvent<HTMLDivElement>) => {
      const isTouch = e.pointerType === 'touch';
      if ((!isTouch && e.button !== 0) || !win.resizable || win.maximized) return;
      e.stopPropagation();
      e.preventDefault();
      focusWindow(win.id);

      if (!isTouch) {
        document.body.dataset.activeResizeCursor = cursorMode;
      }

      const pointerId = e.pointerId;
      const startPointerX = e.clientX;
      const startPointerY = e.clientY;
      const startX = displayX;
      const startY = displayY;
      const startW = displayWidth;
      const startH = displayHeight;
      const vw = window.visualViewport?.width ?? window.innerWidth;
      const vh = window.visualViewport?.height ?? window.innerHeight;
      const maxDesktopH = Math.max(200, vh - (vw <= 640 ? 36 : 30));
      const minW = Math.min(win.minWidth, Math.max(240, vw - 12));
      const minH = Math.min(win.minHeight, Math.max(180, maxDesktopH - 12));

      const handleMove = (moveEvent: PointerEvent) => {
        if (moveEvent.pointerId !== pointerId) return;
        const dx = moveEvent.clientX - startPointerX;
        const dy = moveEvent.clientY - startPointerY;

        let nextX = startX;
        let nextY = startY;
        let nextW = startW;
        let nextH = startH;

        if (dir.includes('e')) {
          nextW = Math.max(minW, Math.min(vw - startX, startW + dx));
        }
        if (dir.includes('s')) {
          nextH = Math.max(minH, Math.min(maxDesktopH - startY, startH + dy));
        }
        if (dir.includes('w')) {
          const clampedDx = Math.min(dx, startW - minW);
          nextX = Math.max(0, startX + clampedDx);
          nextW = startW - (nextX - startX);
        }
        if (dir.includes('n')) {
          const clampedDy = Math.min(dy, startH - minH);
          nextY = Math.max(0, startY + clampedDy);
          nextH = startH - (nextY - startY);
        }

        resizeWindow(
          win.id,
          Math.round(nextX),
          Math.round(nextY),
          Math.round(nextW),
          Math.round(nextH),
        );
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

  const frameStyle: React.CSSProperties = win.maximized
    ? {
        left: 0,
        top: 0,
        width: '100%',
        height: '100%',
        zIndex: win.zIndex,
      }
    : {
        left: displayX,
        top: displayY,
        width: displayWidth,
        height: displayHeight,
        zIndex: win.zIndex,
      };

  return (
    <section
      className={`w98-window ${isActive ? 'is-active' : ''} ${win.maximized ? 'is-maximized' : ''}`}
      style={frameStyle}
      onPointerDown={() => focusWindow(win.id)}
      aria-label={win.title}
      data-window-id={win.id}
      data-app-id={win.appId}
      data-scope={win.scope}
    >
      <div
        className="w98-titlebar"
        onPointerDown={handleTitlePointerDown}
        onDoubleClick={() => win.resizable && toggleMaximizeWindow(win.id)}
      >
        <div className="w98-titlebar-left">
          <WinIcon name={win.icon} size={14} />
          <span className="w98-titlebar-title">{win.title}</span>
          <span
            className="w98-scope-badge"
            title={
              win.scope === 'shared'
                ? 'Janela compartilhada com todos na sala'
                : 'Janela local (apenas para você)'
            }
          >
            {win.scope === 'shared' ? 'Sala' : 'Local'}
          </span>
        </div>

        <div className="w98-titlebar-controls">
          <button
            type="button"
            className="w98-win-btn"
            title="Minimizar"
            aria-label="Minimizar"
            onPointerDown={(e) => e.stopPropagation()}
            onClick={(e) => {
              e.stopPropagation();
              minimizeWindow(win.id);
            }}
          >
            <WinIcon name="minimize" size={10} />
          </button>

          {win.resizable && (
            <button
              type="button"
              className="w98-win-btn"
              title={win.maximized ? 'Restaurar' : 'Maximizar'}
              aria-label={win.maximized ? 'Restaurar' : 'Maximizar'}
              onPointerDown={(e) => e.stopPropagation()}
              onClick={(e) => {
                e.stopPropagation();
                toggleMaximizeWindow(win.id);
              }}
            >
              <WinIcon name={win.maximized ? 'restore' : 'maximize'} size={10} />
            </button>
          )}

          <button
            type="button"
            className="w98-win-btn"
            title="Fechar"
            aria-label="Fechar"
            onPointerDown={(e) => e.stopPropagation()}
            onClick={(e) => {
              e.stopPropagation();
              closeWindow(win.id);
            }}
          >
            <WinIcon name="close" size={10} />
          </button>
        </div>
      </div>

      <div className="w98-window-body">{children}</div>

      {win.resizable &&
        !win.maximized &&
        RESIZE_DIRS.map(({ dir, cursorMode }) => (
          <div
            key={dir}
            className={`w98-resize-handle w98-resize-${dir}`}
            data-resize-cursor={cursorMode}
            onPointerDown={handleResizePointerDown(dir, cursorMode)}
          />
        ))}
    </section>
  );
};
