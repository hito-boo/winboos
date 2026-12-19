import React, { useEffect, useRef, useState } from 'react';
import type { DesktopIconConfig } from '@winboos/shared';
import type { AppId } from '../apps/registry';
import { WinIcon } from '../assets/icons';
import { useOS } from './store';
import { getWallpaperStyle } from './wallpapers';
import { WindowManager } from './WindowManager';

interface ContextMenuState {
  x: number;
  y: number;
}

interface MarqueeRect {
  left: number;
  top: number;
  width: number;
  height: number;
}

interface DesktopProps {
  onDesktopInteract: () => void;
}

const ICON_HIT_W = 74;
const ICON_HIT_H = 68;

function rectsIntersect(
  a: { left: number; top: number; width: number; height: number },
  b: { left: number; top: number; width: number; height: number },
): boolean {
  return (
    a.left < b.left + b.width &&
    a.left + a.width > b.left &&
    a.top < b.top + b.height &&
    a.top + a.height > b.top
  );
}

export const Desktop: React.FC<DesktopProps> = ({ onDesktopInteract }) => {
  const {
    wallpaper,
    desktopIcons,
    openApp,
    arrangeDesktopIcons,
    moveDesktopIcons,
  } = useOS();

  const [selectedIconIds, setSelectedIconIds] = useState<string[]>([]);
  const [marquee, setMarquee] = useState<MarqueeRect | null>(null);
  const [contextMenu, setContextMenu] = useState<ContextMenuState | null>(null);
  const [refreshing, setRefreshing] = useState(false);

  const desktopRef = useRef<HTMLElement | null>(null);
  const iconsRef = useRef(desktopIcons);
  iconsRef.current = desktopIcons;

  useEffect(() => {
    const closeMenu = () => setContextMenu(null);
    window.addEventListener('click', closeMenu);
    window.addEventListener('blur', closeMenu);
    return () => {
      window.removeEventListener('click', closeMenu);
      window.removeEventListener('blur', closeMenu);
    };
  }, []);

  const handleDesktopMouseDown = (e: React.MouseEvent<HTMLElement>) => {
    onDesktopInteract();
    if (e.target !== e.currentTarget) return;

    setContextMenu(null);

    if (e.button !== 0) return;

    const container = desktopRef.current;
    if (!container) return;
    const rect = container.getBoundingClientRect();

    const startX = e.clientX - rect.left;
    const startY = e.clientY - rect.top;
    const additive = e.ctrlKey || e.metaKey;
    const baseSelection = additive ? selectedIconIds : [];

    if (!additive) {
      setSelectedIconIds([]);
    }

    let draggingMarquee = false;

    const handleMove = (moveEvent: MouseEvent) => {
      const curX = Math.max(0, Math.min(rect.width, moveEvent.clientX - rect.left));
      const curY = Math.max(0, Math.min(rect.height, moveEvent.clientY - rect.top));
      const dx = curX - startX;
      const dy = curY - startY;

      if (!draggingMarquee && Math.hypot(dx, dy) < 4) return;
      draggingMarquee = true;

      const nextBox: MarqueeRect = {
        left: Math.min(startX, curX),
        top: Math.min(startY, curY),
        width: Math.abs(dx),
        height: Math.abs(dy),
      };
      setMarquee(nextBox);

      const hitIds = iconsRef.current
        .filter((icon) =>
          rectsIntersect(nextBox, {
            left: icon.x,
            top: icon.y,
            width: ICON_HIT_W,
            height: ICON_HIT_H,
          }),
        )
        .map((icon) => icon.id);

      if (additive) {
        const merged = Array.from(new Set([...baseSelection, ...hitIds]));
        setSelectedIconIds(merged);
      } else {
        setSelectedIconIds(hitIds);
      }
    };

    const handleUp = () => {
      setMarquee(null);
      window.removeEventListener('mousemove', handleMove);
      window.removeEventListener('mouseup', handleUp);
    };

    window.addEventListener('mousemove', handleMove);
    window.addEventListener('mouseup', handleUp);
  };

  const handleContextMenu = (e: React.MouseEvent<HTMLElement>) => {
    if ((e.target as HTMLElement).closest('.w98-window')) {
      return;
    }
    e.preventDefault();
    onDesktopInteract();

    const menuW = 176;
    const menuH = 174;
    const x = Math.min(e.clientX, window.innerWidth - menuW - 6);
    const y = Math.min(e.clientY, window.innerHeight - 30 - menuH - 6);
    setContextMenu({ x: Math.max(4, x), y: Math.max(4, y) });
  };

  const triggerRefresh = () => {
    setContextMenu(null);
    setRefreshing(true);
    window.setTimeout(() => setRefreshing(false), 160);
  };

  const handleIconMouseDown = (icon: DesktopIconConfig) => (e: React.MouseEvent) => {
    if (e.button !== 0) return;
    e.stopPropagation();
    onDesktopInteract();
    setContextMenu(null);

    const toggleKey = e.ctrlKey || e.metaKey;
    let activeIds: string[];

    if (toggleKey) {
      if (selectedIconIds.includes(icon.id)) {
        activeIds = selectedIconIds.filter((id) => id !== icon.id);
      } else {
        activeIds = [...selectedIconIds, icon.id];
      }
      setSelectedIconIds(activeIds);
    } else if (selectedIconIds.includes(icon.id)) {
      activeIds = selectedIconIds;
    } else {
      activeIds = [icon.id];
      setSelectedIconIds(activeIds);
    }

    const startMouseX = e.clientX;
    const startMouseY = e.clientY;
    const initialPositions = new Map<string, { x: number; y: number }>();
    for (const item of iconsRef.current) {
      if (activeIds.includes(item.id)) {
        initialPositions.set(item.id, { x: item.x, y: item.y });
      }
    }

    let moved = false;

    const handleMove = (moveEvent: MouseEvent) => {
      const dx = moveEvent.clientX - startMouseX;
      const dy = moveEvent.clientY - startMouseY;
      if (!moved && Math.hypot(dx, dy) < 5) return;
      moved = true;

      const maxX = Math.max(8, window.innerWidth - 82);
      const maxY = Math.max(8, window.innerHeight - 110);
      const updates: Record<string, { x: number; y: number }> = {};

      initialPositions.forEach((origin, id) => {
        updates[id] = {
          x: Math.max(4, Math.min(maxX, origin.x + dx)),
          y: Math.max(4, Math.min(maxY, origin.y + dy)),
        };
      });

      moveDesktopIcons(updates);
    };

    const handleUp = () => {
      if (!moved && !toggleKey && selectedIconIds.length > 1 && selectedIconIds.includes(icon.id)) {
        setSelectedIconIds([icon.id]);
      }
      window.removeEventListener('mousemove', handleMove);
      window.removeEventListener('mouseup', handleUp);
    };

    window.addEventListener('mousemove', handleMove);
    window.addEventListener('mouseup', handleUp);
  };

  return (
    <main
      ref={desktopRef}
      className={`winboos-desktop ${refreshing ? 'is-refreshing' : ''}`}
      style={getWallpaperStyle(wallpaper)}
      onMouseDown={handleDesktopMouseDown}
      onContextMenu={handleContextMenu}
      aria-label="Área de Trabalho Winboos 98"
    >
      {desktopIcons.map((icon) => {
        const isSelected = selectedIconIds.includes(icon.id);
        return (
          <button
            key={icon.id}
            type="button"
            className={`desktop-icon ${isSelected ? 'is-selected' : ''}`}
            style={{ left: icon.x, top: icon.y }}
            onMouseDown={handleIconMouseDown(icon)}
            onDoubleClick={(e) => {
              e.stopPropagation();
              openApp(icon.appId as AppId);
            }}
            onKeyDown={(e) => {
              if (e.key === 'Enter') {
                openApp(icon.appId as AppId);
              }
            }}
          >
            <span className="desktop-icon-art">
              <WinIcon name={icon.icon} size={32} />
            </span>
            <span className="desktop-icon-label">{icon.label}</span>
          </button>
        );
      })}

      {marquee && (
        <div
          className="desktop-marquee"
          aria-hidden="true"
          style={{
            left: marquee.left,
            top: marquee.top,
            width: marquee.width,
            height: marquee.height,
          }}
        />
      )}

      <WindowManager />

      {contextMenu && (
        <div
          className="w98-context-menu"
          style={{ left: contextMenu.x, top: contextMenu.y }}
          role="menu"
          onClick={(e) => e.stopPropagation()}
        >
          <button
            type="button"
            className="w98-context-item"
            role="menuitem"
            onClick={() => {
              arrangeDesktopIcons();
              setContextMenu(null);
            }}
          >
            <span>Organizar Ícones</span>
          </button>
          <button
            type="button"
            className="w98-context-item"
            role="menuitem"
            onClick={triggerRefresh}
          >
            <span>Atualizar</span>
          </button>
          <div className="w98-context-sep" />
          <button
            type="button"
            className="w98-context-item"
            role="menuitem"
            onClick={() => {
              openApp('cursor-settings');
              setContextMenu(null);
            }}
          >
            <span>Personalizar Cursor...</span>
          </button>
          <button
            type="button"
            className="w98-context-item"
            role="menuitem"
            onClick={() => {
              openApp('logon', { centered: true });
              setContextMenu(null);
            }}
          >
            <span>Sala / Logon...</span>
          </button>
          <button
            type="button"
            className="w98-context-item"
            role="menuitem"
            onClick={() => {
              openApp('project-info');
              setContextMenu(null);
            }}
          >
            <span>Sobre o Winboos...</span>
          </button>
          <div className="w98-context-sep" />
          <button
            type="button"
            className="w98-context-item"
            role="menuitem"
            onClick={() => {
              openApp('display-properties');
              setContextMenu(null);
            }}
          >
            <span>Propriedades...</span>
          </button>
        </div>
      )}
    </main>
  );
};
