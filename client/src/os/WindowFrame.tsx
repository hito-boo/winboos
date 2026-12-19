import React, { useRef } from 'react';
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

  const handleTitleMouseDown = (e: React.MouseEvent<HTMLDivElement>) => {
    if (e.button !== 0) return;
    if ((e.target as HTMLElement).closest('button')) return;

    focusWindow(win.id);
    if (win.maximized) return;

    draggingRef.current = true;
    const startMouseX = e.clientX;
    const startMouseY = e.clientY;
    const startX = win.x;
    const startY = win.y;

    const handleMove = (moveEvent: MouseEvent) => {
      if (!draggingRef.current) return;
      const dx = moveEvent.clientX - startMouseX;
      const dy = moveEvent.clientY - startMouseY;
      const maxX = Math.max(0, window.innerWidth - 100);
      const maxY = Math.max(0, window.innerHeight - 62);
      const nextX = Math.max(-win.width + 100, Math.min(maxX, startX + dx));
      const nextY = Math.max(0, Math.min(maxY, startY + dy));
      moveWindow(win.id, nextX, nextY);
    };

    const handleUp = () => {
      draggingRef.current = false;
      window.removeEventListener('mousemove', handleMove);
      window.removeEventListener('mouseup', handleUp);
    };

    window.addEventListener('mousemove', handleMove);
    window.addEventListener('mouseup', handleUp);
  };

  const handleResizeMouseDown =
    (dir: ResizeDir, cursorMode: ResizeCursorMode) => (e: React.MouseEvent<HTMLDivElement>) => {
      if (e.button !== 0 || !win.resizable || win.maximized) return;
      e.stopPropagation();
      e.preventDefault();
      focusWindow(win.id);

      document.body.dataset.activeResizeCursor = cursorMode;

      const startMouseX = e.clientX;
      const startMouseY = e.clientY;
      const startX = win.x;
      const startY = win.y;
      const startW = win.width;
      const startH = win.height;
      const minW = win.minWidth;
      const minH = win.minHeight;
      const maxDesktopH = window.innerHeight - 30;

      const handleMove = (moveEvent: MouseEvent) => {
        const dx = moveEvent.clientX - startMouseX;
        const dy = moveEvent.clientY - startMouseY;

        let nextX = startX;
        let nextY = startY;
        let nextW = startW;
        let nextH = startH;

        if (dir.includes('e')) {
          nextW = Math.max(minW, Math.min(window.innerWidth - startX, startW + dx));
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

        resizeWindow(win.id, nextX, nextY, nextW, nextH);
      };

      const handleUp = () => {
        delete document.body.dataset.activeResizeCursor;
        window.removeEventListener('mousemove', handleMove);
        window.removeEventListener('mouseup', handleUp);
      };

      window.addEventListener('mousemove', handleMove);
      window.addEventListener('mouseup', handleUp);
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
        left: win.x,
        top: win.y,
        width: win.width,
        height: win.height,
        zIndex: win.zIndex,
      };

  return (
    <section
      className={`w98-window ${isActive ? 'is-active' : ''} ${win.maximized ? 'is-maximized' : ''}`}
      style={frameStyle}
      onMouseDown={() => focusWindow(win.id)}
      aria-label={win.title}
      data-window-id={win.id}
      data-app-id={win.appId}
      data-scope={win.scope}
    >
      <div
        className="w98-titlebar"
        onMouseDown={handleTitleMouseDown}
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
            onMouseDown={handleResizeMouseDown(dir, cursorMode)}
          />
        ))}
    </section>
  );
};
