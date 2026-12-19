import React, { useEffect, useMemo, useRef, useState } from 'react';
import type { DesktopIconConfig, MarqueeBox, RemotePresence } from '@winboos/shared';
import type { AppId } from '../apps/registry';
import { WinIcon } from '../assets/icons';
import { useOS } from './store';
import { getWallpaperStyle } from './wallpapers';
import { WindowManager } from './WindowManager';

interface ContextMenuState {
  x: number;
  y: number;
}

interface DesktopProps {
  onDesktopInteract: () => void;
}

const ICON_HIT_W = 74;
const ICON_HIT_H = 68;
const TOUCH_LONG_PRESS_MS = 500;
const TOUCH_DOUBLE_TAP_MS = 450;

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

function getRemoteAccentColor(hex: string): string {
  const lower = hex.toLowerCase();
  // Pure white/black cursor colors are hard to distinguish as translucent fills, so fall back to retro cyan/navy
  if (lower === '#ffffff' || lower === '#000000') {
    return '#1084d0';
  }
  return hex;
}

function hexToRgba(hex: string, alpha: number): string {
  const clean = hex.replace('#', '');
  if (clean.length !== 6) return `rgba(16, 132, 208, ${alpha})`;
  const r = parseInt(clean.slice(0, 2), 16);
  const g = parseInt(clean.slice(2, 4), 16);
  const b = parseInt(clean.slice(4, 6), 16);
  if (Number.isNaN(r) || Number.isNaN(g) || Number.isNaN(b)) {
    return `rgba(16, 132, 208, ${alpha})`;
  }
  return `rgba(${r}, ${g}, ${b}, ${alpha})`;
}

export const Desktop: React.FC<DesktopProps> = ({ onDesktopInteract }) => {
  const {
    wallpaper,
    desktopIcons,
    remoteUsers,
    openApp,
    arrangeDesktopIcons,
    moveDesktopIcons,
    updateLocalSelection,
  } = useOS();

  const [selectedIconIds, setSelectedIconIds] = useState<string[]>([]);
  const [marquee, setMarquee] = useState<MarqueeBox | null>(null);
  const [contextMenu, setContextMenu] = useState<ContextMenuState | null>(null);
  const [refreshing, setRefreshing] = useState(false);

  const desktopRef = useRef<HTMLElement | null>(null);
  const iconsRef = useRef(desktopIcons);
  iconsRef.current = desktopIcons;
  const lastTouchTapRef = useRef<{ iconId: string; time: number } | null>(null);

  // Sync local marquee box and icon selection in real time via Awareness
  useEffect(() => {
    updateLocalSelection(marquee, selectedIconIds);
  }, [marquee, selectedIconIds, updateLocalSelection]);

  useEffect(() => {
    return () => {
      updateLocalSelection(null, []);
    };
  }, [updateLocalSelection]);

  const remoteSelectionsByIcon = useMemo(() => {
    const map = new Map<string, RemotePresence[]>();
    for (const remote of remoteUsers) {
      if (!remote.selectedIconIds || remote.selectedIconIds.length === 0) continue;
      for (const iconId of remote.selectedIconIds) {
        const list = map.get(iconId);
        if (list) {
          list.push(remote);
        } else {
          map.set(iconId, [remote]);
        }
      }
    }
    return map;
  }, [remoteUsers]);

  const remoteMarquees = useMemo(
    () => remoteUsers.filter((remote) => remote.marquee !== null),
    [remoteUsers],
  );

  useEffect(() => {
    const closeMenu = (e: Event) => {
      if (e.target instanceof Element && e.target.closest('.w98-context-menu')) return;
      setContextMenu(null);
    };
    window.addEventListener('pointerdown', closeMenu);
    window.addEventListener('blur', closeMenu);
    return () => {
      window.removeEventListener('pointerdown', closeMenu);
      window.removeEventListener('blur', closeMenu);
    };
  }, []);

  const openContextMenuAt = (clientX: number, clientY: number) => {
    const menuW = 176;
    const menuH = 182;
    const taskbarH = window.innerWidth <= 640 ? 36 : 30;
    const x = Math.min(clientX, window.innerWidth - menuW - 6);
    const y = Math.min(clientY, window.innerHeight - taskbarH - menuH - 6);
    setContextMenu({ x: Math.max(4, x), y: Math.max(4, y) });
  };

  const handleDesktopPointerDown = (e: React.PointerEvent<HTMLElement>) => {
    onDesktopInteract();
    if (e.target !== e.currentTarget) return;

    setContextMenu(null);

    const isTouch = e.pointerType === 'touch';
    if (!isTouch && e.button !== 0) return;

    const container = desktopRef.current;
    if (!container) return;
    const rect = container.getBoundingClientRect();

    const pointerId = e.pointerId;
    const startClientX = e.clientX;
    const startClientY = e.clientY;
    const startX = e.clientX - rect.left;
    const startY = e.clientY - rect.top;
    const additive = e.ctrlKey || e.metaKey;
    const baseSelection = additive ? selectedIconIds : [];
    const dragThreshold = isTouch ? 8 : 4;

    if (!additive) {
      setSelectedIconIds([]);
    }

    let draggingMarquee = false;
    let longPressTriggered = false;
    let longPressTimer: number | null = null;

    if (isTouch) {
      longPressTimer = window.setTimeout(() => {
        longPressTimer = null;
        if (!draggingMarquee) {
          longPressTriggered = true;
          openContextMenuAt(startClientX, startClientY);
        }
      }, TOUCH_LONG_PRESS_MS);
    }

    const clearLongPress = () => {
      if (longPressTimer !== null) {
        window.clearTimeout(longPressTimer);
        longPressTimer = null;
      }
    };

    const handleMove = (moveEvent: PointerEvent) => {
      if (moveEvent.pointerId !== pointerId || longPressTriggered) return;

      const curX = Math.max(0, Math.min(rect.width, moveEvent.clientX - rect.left));
      const curY = Math.max(0, Math.min(rect.height, moveEvent.clientY - rect.top));
      const dx = curX - startX;
      const dy = curY - startY;

      if (!draggingMarquee && Math.hypot(dx, dy) < dragThreshold) return;
      draggingMarquee = true;
      clearLongPress();

      const nextBox: MarqueeBox = {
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

    const cleanup = (endEvent: PointerEvent) => {
      if (endEvent.pointerId !== pointerId) return;
      clearLongPress();
      setMarquee(null);
      window.removeEventListener('pointermove', handleMove);
      window.removeEventListener('pointerup', cleanup);
      window.removeEventListener('pointercancel', cleanup);
    };

    window.addEventListener('pointermove', handleMove);
    window.addEventListener('pointerup', cleanup);
    window.addEventListener('pointercancel', cleanup);
  };

  const handleContextMenu = (e: React.MouseEvent<HTMLElement>) => {
    if ((e.target as HTMLElement).closest('.w98-window')) {
      return;
    }
    e.preventDefault();
    onDesktopInteract();
    openContextMenuAt(e.clientX, e.clientY);
  };

  const triggerRefresh = () => {
    setContextMenu(null);
    setRefreshing(true);
    window.setTimeout(() => setRefreshing(false), 160);
  };

  const handleIconPointerDown = (icon: DesktopIconConfig) => (e: React.PointerEvent) => {
    const isTouch = e.pointerType === 'touch';
    if (!isTouch && e.button !== 0) return;
    e.stopPropagation();
    onDesktopInteract();
    setContextMenu(null);

    const toggleKey = e.ctrlKey || e.metaKey;
    const wasSelectedBefore = selectedIconIds.includes(icon.id);
    let activeIds: string[];

    if (toggleKey) {
      if (wasSelectedBefore) {
        activeIds = selectedIconIds.filter((id) => id !== icon.id);
      } else {
        activeIds = [...selectedIconIds, icon.id];
      }
      setSelectedIconIds(activeIds);
    } else if (wasSelectedBefore) {
      activeIds = selectedIconIds;
    } else {
      activeIds = [icon.id];
      setSelectedIconIds(activeIds);
    }

    const pointerId = e.pointerId;
    const startX = e.clientX;
    const startY = e.clientY;
    const dragThreshold = isTouch ? 8 : 5;
    const initialPositions = new Map<string, { x: number; y: number }>();
    for (const item of iconsRef.current) {
      if (activeIds.includes(item.id)) {
        initialPositions.set(item.id, { x: item.x, y: item.y });
      }
    }

    let moved = false;

    const handleMove = (moveEvent: PointerEvent) => {
      if (moveEvent.pointerId !== pointerId) return;
      const dx = moveEvent.clientX - startX;
      const dy = moveEvent.clientY - startY;
      if (!moved && Math.hypot(dx, dy) < dragThreshold) return;
      moved = true;

      const containerRect = desktopRef.current?.getBoundingClientRect();
      const maxX = Math.max(8, (containerRect?.width ?? window.innerWidth) - 78);
      const maxY = Math.max(8, (containerRect?.height ?? window.innerHeight - 36) - 76);
      const updates: Record<string, { x: number; y: number }> = {};

      initialPositions.forEach((origin, id) => {
        updates[id] = {
          x: Math.max(4, Math.min(maxX, Math.round(origin.x + dx))),
          y: Math.max(4, Math.min(maxY, Math.round(origin.y + dy))),
        };
      });

      moveDesktopIcons(updates);
    };

    const handleEnd = (endEvent: PointerEvent) => {
      if (endEvent.pointerId !== pointerId) return;
      window.removeEventListener('pointermove', handleMove);
      window.removeEventListener('pointerup', handleEnd);
      window.removeEventListener('pointercancel', handleEnd);

      if (moved || endEvent.type === 'pointercancel') {
        lastTouchTapRef.current = null;
        return;
      }

      if (isTouch) {
        const now = Date.now();
        const prevTap = lastTouchTapRef.current;
        const isQuickSecondTap =
          prevTap !== null &&
          prevTap.iconId === icon.id &&
          now - prevTap.time <= TOUCH_DOUBLE_TAP_MS;

        if (wasSelectedBefore || isQuickSecondTap) {
          lastTouchTapRef.current = null;
          openApp(icon.appId as AppId);
        } else {
          lastTouchTapRef.current = { iconId: icon.id, time: now };
        }
        return;
      }

      if (!toggleKey && selectedIconIds.length > 1 && wasSelectedBefore) {
        setSelectedIconIds([icon.id]);
      }
    };

    window.addEventListener('pointermove', handleMove);
    window.addEventListener('pointerup', handleEnd);
    window.addEventListener('pointercancel', handleEnd);
  };

  return (
    <main
      ref={desktopRef}
      className={`winboos-desktop ${refreshing ? 'is-refreshing' : ''}`}
      style={getWallpaperStyle(wallpaper)}
      onPointerDown={handleDesktopPointerDown}
      onContextMenu={handleContextMenu}
      aria-label="Área de Trabalho Winboos 98"
    >
      {desktopIcons.map((icon) => {
        const isSelected = selectedIconIds.includes(icon.id);
        const remoteSelectors = remoteSelectionsByIcon.get(icon.id) ?? [];
        const isRemoteSelected = remoteSelectors.length > 0;
        const primaryRemote = remoteSelectors[0];
        const remoteAccent = primaryRemote
          ? getRemoteAccentColor(primaryRemote.cursor.fillColor)
          : undefined;
        const remoteBadgeText =
          remoteSelectors.length === 1
            ? primaryRemote.nickname
            : remoteSelectors.length > 1
              ? `${primaryRemote.nickname} +${remoteSelectors.length - 1}`
              : null;

        return (
          <button
            key={icon.id}
            type="button"
            className={`desktop-icon ${isSelected ? 'is-selected' : ''} ${
              isRemoteSelected ? 'is-remote-selected' : ''
            }`}
            style={{
              left: icon.x,
              top: icon.y,
              ...(isRemoteSelected && remoteAccent
                ? {
                    borderColor: remoteAccent,
                    backgroundColor: hexToRgba(remoteAccent, 0.22),
                  }
                : undefined),
            }}
            data-remote-selected={isRemoteSelected ? 'true' : undefined}
            title={
              isRemoteSelected
                ? `${icon.label} (selecionado por ${remoteSelectors.map((r) => r.nickname).join(', ')})`
                : icon.label
            }
            onPointerDown={handleIconPointerDown(icon)}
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
            {remoteBadgeText && (
              <span className="desktop-icon-remote-tag" aria-hidden="true">
                {remoteBadgeText}
              </span>
            )}
            <span className="desktop-icon-art">
              <WinIcon name={icon.icon} size={32} />
            </span>
            <span className="desktop-icon-label">{icon.label}</span>
          </button>
        );
      })}

      {remoteMarquees.map((remote) => {
        const box = remote.marquee!;
        const accent = getRemoteAccentColor(remote.cursor.fillColor);
        return (
          <div
            key={`remote-marquee-${remote.clientId}`}
            className="desktop-marquee is-remote"
            data-remote-marquee-owner={remote.nickname}
            aria-hidden="true"
            style={{
              left: box.left,
              top: box.top,
              width: box.width,
              height: box.height,
              borderColor: accent,
              backgroundColor: hexToRgba(accent, 0.2),
            }}
          >
            <span className="desktop-marquee-label">{remote.nickname}</span>
          </div>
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
          onPointerDown={(e) => e.stopPropagation()}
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
