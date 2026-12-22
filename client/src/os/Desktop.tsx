import React, { useEffect, useMemo, useRef, useState } from 'react';
import {
  MAX_DESKTOP_FILES,
  MAX_FILE_NAME_LENGTH,
  sanitizeFileName,
  type DesktopFileKind,
  type DesktopIconConfig,
  type MarqueeBox,
  type RemotePresence,
} from '@winboos/shared';
import type { AppId } from '../apps/registry';
import { PostItLayer } from '../apps/notepad/PostItLayer';
import { createPostIt } from '../apps/notepad/usePostItsSync';
import { WinIcon } from '../assets/icons';
import { importDesktopFileFromPC } from './fileImport';
import { useOS } from './store';
import { getWallpaperStyle } from './wallpapers';
import { WindowManager } from './WindowManager';

type ContextMenuState =
  | { kind: 'desktop'; x: number; y: number; desktopX: number; desktopY: number }
  | { kind: 'file'; x: number; y: number; fileId: string; iconId: string };

interface RenameDialogState {
  fileId: string;
  value: string;
  error: string | null;
}

interface ImportConflictState {
  existingId: string;
  kind: DesktopFileKind;
  content: string;
  nameInput: string;
  error: string | null;
}

interface DesktopProps {
  onDesktopInteract: () => void;
}

const ICON_HIT_W = 74;
const ICON_HIT_H = 68;
const GRID_PAD = 14;
const CELL_W = 86;
const CELL_H = 82;
const ICON_W = 74;
const ICON_H = 74;
const TOUCH_LONG_PRESS_MS = 500;
const TOUCH_DOUBLE_TAP_MS = 450;

function readInitialDesktopSize(): { width: number; height: number } {
  if (typeof window === 'undefined') {
    return { width: 1280, height: 690 };
  }
  const vw = window.visualViewport?.width ?? window.innerWidth;
  const vh = window.visualViewport?.height ?? window.innerHeight;
  const taskbarH = vw <= 640 ? 36 : 30;
  return {
    width: Math.max(200, Math.round(vw)),
    height: Math.max(160, Math.round(vh - taskbarH)),
  };
}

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
    ydoc,
    userProfile,
    wallpaper,
    windows,
    desktopIcons,
    desktopFiles,
    remoteUsers,
    openApp,
    closeAllWindows,
    openDesktopFile,
    saveDesktopFile,
    renameDesktopFile,
    downloadDesktopFile,
    deleteDesktopFile,
    arrangeDesktopIcons,
    moveDesktopIcons,
    updateLocalSelection,
  } = useOS();

  const [selectedIconIds, setSelectedIconIds] = useState<string[]>([]);
  const [marquee, setMarquee] = useState<MarqueeBox | null>(null);
  const [contextMenu, setContextMenu] = useState<ContextMenuState | null>(null);
  const [renameDialog, setRenameDialog] = useState<RenameDialogState | null>(null);
  const [importConflict, setImportConflict] = useState<ImportConflictState | null>(null);
  const [importError, setImportError] = useState<string | null>(null);
  const [refreshing, setRefreshing] = useState(false);
  const [desktopSize, setDesktopSize] = useState(readInitialDesktopSize);

  const desktopRef = useRef<HTMLElement | null>(null);
  const importInputRef = useRef<HTMLInputElement | null>(null);
  const lastTouchTapRef = useRef<{ iconId: string; time: number } | null>(null);

  // Track usable desktop area on browser zoom / viewport resize
  useEffect(() => {
    const updateSize = () => {
      const el = desktopRef.current;
      if (el) {
        const rect = el.getBoundingClientRect();
        if (rect.width > 0 && rect.height > 0) {
          setDesktopSize({
            width: Math.round(rect.width),
            height: Math.round(rect.height),
          });
          return;
        }
      }
      setDesktopSize(readInitialDesktopSize());
    };

    updateSize();

    let ro: ResizeObserver | null = null;
    if (typeof ResizeObserver !== 'undefined' && desktopRef.current) {
      ro = new ResizeObserver(updateSize);
      ro.observe(desktopRef.current);
    }

    window.addEventListener('resize', updateSize);
    window.visualViewport?.addEventListener('resize', updateSize);
    return () => {
      ro?.disconnect();
      window.removeEventListener('resize', updateSize);
      window.visualViewport?.removeEventListener('resize', updateSize);
    };
  }, []);

  // Purely visual auto-reflow: keeps overflowing icons inside usable desktop area
  // (e.g. during browser zoom) without overwriting Yjs positions for larger screens.
  const visualIcons = useMemo<DesktopIconConfig[]>(() => {
    const { width, height } = desktopSize;
    const maxX = Math.max(4, width - ICON_W - 4);
    const maxY = Math.max(4, height - ICON_H - 4);
    const maxRows = Math.max(1, Math.floor((height - GRID_PAD - 4) / CELL_H));
    const maxCols = Math.max(1, Math.floor((width - GRID_PAD - 4) / CELL_W));

    const placed: { x: number; y: number }[] = [];
    const overflow: DesktopIconConfig[] = [];
    const result = new Map<string, DesktopIconConfig>();

    for (const icon of desktopIcons) {
      const fits =
        icon.x >= 4 &&
        icon.x + ICON_W <= width - 4 &&
        icon.y >= 4 &&
        icon.y + ICON_H <= height - 4;
      if (fits) {
        placed.push({ x: icon.x, y: icon.y });
        result.set(icon.id, icon);
      } else {
        overflow.push(icon);
      }
    }

    for (const icon of overflow) {
      let chosenX = Math.min(maxX, Math.max(4, icon.x));
      let chosenY = Math.min(maxY, Math.max(4, icon.y));
      let found = false;

      for (let col = 0; col < maxCols + 4 && !found; col += 1) {
        for (let row = 0; row < maxRows; row += 1) {
          const cx = GRID_PAD + col * CELL_W;
          const cy = GRID_PAD + row * CELL_H;
          if (cx > maxX || cy > maxY) continue;
          const collides = placed.some(
            (p) => Math.abs(p.x - cx) < 56 && Math.abs(p.y - cy) < 56,
          );
          if (!collides) {
            chosenX = cx;
            chosenY = cy;
            found = true;
            break;
          }
        }
      }

      const clampedX = Math.max(4, Math.min(maxX, chosenX));
      const clampedY = Math.max(4, Math.min(maxY, chosenY));
      placed.push({ x: clampedX, y: clampedY });
      result.set(icon.id, { ...icon, x: clampedX, y: clampedY });
    }

    return desktopIcons.map((icon) => result.get(icon.id) ?? icon);
  }, [desktopIcons, desktopSize]);

  const iconsRef = useRef(visualIcons);
  iconsRef.current = visualIcons;

  // Sync local marquee box and icon selection in real time via Awareness
  useEffect(() => {
    updateLocalSelection(marquee, selectedIconIds);
  }, [marquee, selectedIconIds, updateLocalSelection]);

  useEffect(() => {
    return () => {
      updateLocalSelection(null, []);
    };
  }, [updateLocalSelection]);

  // Drop deleted icons from local selection
  useEffect(() => {
    const validIds = new Set(desktopIcons.map((icon) => icon.id));
    setSelectedIconIds((prev) => {
      const next = prev.filter((id) => validIds.has(id));
      return next.length === prev.length ? prev : next;
    });
  }, [desktopIcons]);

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

  const openDesktopContextMenuAt = (clientX: number, clientY: number) => {
    const menuW = 218;
    const menuH = windows.length > 1 ? 344 : 320;
    const taskbarH = window.innerWidth <= 640 ? 36 : 30;
    const x = Math.min(clientX, window.innerWidth - menuW - 6);
    const y = Math.min(clientY, window.innerHeight - taskbarH - menuH - 6);
    const rect = desktopRef.current?.getBoundingClientRect();
    const desktopX = Math.max(8, Math.round(clientX - (rect?.left ?? 0)));
    const desktopY = Math.max(8, Math.round(clientY - (rect?.top ?? 0)));
    setContextMenu({
      kind: 'desktop',
      x: Math.max(4, x),
      y: Math.max(4, y),
      desktopX,
      desktopY,
    });
  };

  const openFileContextMenuAt = (
    clientX: number,
    clientY: number,
    fileId: string,
    iconId: string,
  ) => {
    const menuW = 176;
    const menuH = 136;
    const taskbarH = window.innerWidth <= 640 ? 36 : 30;
    const x = Math.min(clientX, window.innerWidth - menuW - 6);
    const y = Math.min(clientY, window.innerHeight - taskbarH - menuH - 6);
    setSelectedIconIds([iconId]);
    setContextMenu({
      kind: 'file',
      x: Math.max(4, x),
      y: Math.max(4, y),
      fileId,
      iconId,
    });
  };

  const launchIcon = (icon: DesktopIconConfig) => {
    if (icon.fileId) {
      openDesktopFile(icon.fileId);
      return;
    }
    openApp(icon.appId as AppId);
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
          openDesktopContextMenuAt(startClientX, startClientY);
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
    const target = e.target as HTMLElement;
    if (target.closest('.w98-window') || target.closest('.postit-note')) {
      return;
    }
    e.preventDefault();
    onDesktopInteract();
    openDesktopContextMenuAt(e.clientX, e.clientY);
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
    let longPressTriggered = false;
    let longPressTimer: number | null = null;

    if (isTouch && icon.fileId) {
      const targetFileId = icon.fileId;
      longPressTimer = window.setTimeout(() => {
        longPressTimer = null;
        if (!moved) {
          longPressTriggered = true;
          openFileContextMenuAt(startX, startY, targetFileId, icon.id);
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
      const dx = moveEvent.clientX - startX;
      const dy = moveEvent.clientY - startY;
      if (!moved && Math.hypot(dx, dy) < dragThreshold) return;
      moved = true;
      clearLongPress();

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
      clearLongPress();
      window.removeEventListener('pointermove', handleMove);
      window.removeEventListener('pointerup', handleEnd);
      window.removeEventListener('pointercancel', handleEnd);

      if (moved || longPressTriggered || endEvent.type === 'pointercancel') {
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
          launchIcon(icon);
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

  const handleOpenRenameDialog = (fileId: string) => {
    const file = desktopFiles.find((f) => f.id === fileId);
    setContextMenu(null);
    if (!file) return;
    setRenameDialog({ fileId: file.id, value: file.name, error: null });
  };

  const handleSubmitRename = (e: React.FormEvent) => {
    e.preventDefault();
    if (!renameDialog) return;
    if (!renameDialog.value.trim()) {
      setRenameDialog((prev) => (prev ? { ...prev, error: 'Digite um nome válido.' } : null));
      return;
    }
    const targetFile = desktopFiles.find((f) => f.id === renameDialog.fileId);
    if (!targetFile) {
      setRenameDialog(null);
      return;
    }
    const safeName = sanitizeFileName(renameDialog.value, targetFile.kind);
    const conflict = desktopFiles.find(
      (f) =>
        f.id !== targetFile.id &&
        f.kind === targetFile.kind &&
        f.name.toLowerCase() === safeName.toLowerCase(),
    );
    if (conflict) {
      setRenameDialog((prev) =>
        prev
          ? {
              ...prev,
              error: `Já existe um arquivo chamado ${conflict.name}. Escolha outro nome.`,
            }
          : null,
      );
      return;
    }
    renameDesktopFile(renameDialog.fileId, safeName);
    setRenameDialog(null);
  };

  const handleDesktopImportChange = async (e: React.ChangeEvent<HTMLInputElement>) => {
    const file = e.target.files?.[0];
    e.target.value = '';
    if (!file) return;

    const result = await importDesktopFileFromPC(file);
    if (!result.ok) {
      setImportError(result.error);
      return;
    }

    const existing = desktopFiles.find(
      (f) => f.kind === result.kind && f.name.toLowerCase() === result.name.toLowerCase(),
    );

    if (existing) {
      setImportConflict({
        existingId: existing.id,
        kind: result.kind,
        content: result.content,
        nameInput: result.name,
        error: null,
      });
      return;
    }

    const saved = saveDesktopFile({
      name: result.name,
      kind: result.kind,
      content: result.content,
    });
    if (!saved) {
      setImportError(`Limite atingido: máximo de ${MAX_DESKTOP_FILES} arquivos por sala.`);
    }
  };

  const handleConfirmImportOverwrite = () => {
    if (!importConflict) return;
    const saved = saveDesktopFile({
      id: importConflict.existingId,
      name: importConflict.nameInput,
      kind: importConflict.kind,
      content: importConflict.content,
    });
    if (!saved) {
      setImportConflict((prev) =>
        prev ? { ...prev, error: 'Não foi possível substituir o arquivo.' } : null,
      );
      return;
    }
    setImportConflict(null);
  };

  const handleConfirmImportRenamed = (e: React.FormEvent) => {
    e.preventDefault();
    if (!importConflict) return;
    const trimmed = importConflict.nameInput.trim();
    if (!trimmed) {
      setImportConflict((prev) => (prev ? { ...prev, error: 'Digite um nome válido.' } : null));
      return;
    }
    const safeName = sanitizeFileName(trimmed, importConflict.kind);
    const conflict = desktopFiles.find(
      (f) => f.kind === importConflict.kind && f.name.toLowerCase() === safeName.toLowerCase(),
    );
    if (conflict) {
      setImportConflict((prev) =>
        prev
          ? {
              ...prev,
              existingId: conflict.id,
              error: `Já existe "${conflict.name}". Clique em Substituir ou informe outro nome.`,
            }
          : null,
      );
      return;
    }
    const saved = saveDesktopFile({
      name: safeName,
      kind: importConflict.kind,
      content: importConflict.content,
    });
    if (!saved) {
      setImportConflict((prev) =>
        prev
          ? { ...prev, error: `Limite atingido: máximo de ${MAX_DESKTOP_FILES} arquivos por sala.` }
          : null,
      );
      return;
    }
    setImportConflict(null);
  };

  return (
    <main
      ref={desktopRef}
      className={`winboos-desktop ${refreshing ? 'is-refreshing' : ''}`}
      style={getWallpaperStyle(wallpaper)}
      onPointerDown={handleDesktopPointerDown}
      onContextMenu={handleContextMenu}
      onScroll={(e) => {
        const el = e.currentTarget;
        if (el.scrollTop !== 0) el.scrollTop = 0;
        if (el.scrollLeft !== 0) el.scrollLeft = 0;
      }}
      aria-label="Área de Trabalho Winboos 98"
    >
      <input
        ref={importInputRef}
        type="file"
        accept=".txt,.png,.gif,text/plain,image/png,image/gif"
        style={{ display: 'none' }}
        onChange={handleDesktopImportChange}
      />
      {visualIcons.map((icon) => {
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
            data-icon-id={icon.id}
            data-file-id={icon.fileId}
            data-remote-selected={isRemoteSelected ? 'true' : undefined}
            title={
              isRemoteSelected
                ? `${icon.label} (selecionado por ${remoteSelectors.map((r) => r.nickname).join(', ')})`
                : icon.label
            }
            onPointerDown={handleIconPointerDown(icon)}
            onContextMenu={(e) => {
              if (!icon.fileId) return;
              e.preventDefault();
              e.stopPropagation();
              onDesktopInteract();
              openFileContextMenuAt(e.clientX, e.clientY, icon.fileId, icon.id);
            }}
            onDoubleClick={(e) => {
              e.stopPropagation();
              launchIcon(icon);
            }}
            onKeyDown={(e) => {
              if (e.key === 'Enter') {
                launchIcon(icon);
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

      <PostItLayer desktopRef={desktopRef} onInteract={onDesktopInteract} />

      <WindowManager />

      {contextMenu && contextMenu.kind === 'desktop' && (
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
            onClick={triggerRefresh}
          >
            <span>Atualizar</span>
          </button>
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
          {windows.length > 1 && (
            <button
              type="button"
              className="w98-context-item"
              role="menuitem"
              onClick={() => {
                closeAllWindows();
                setContextMenu(null);
              }}
            >
              <span>Fechar todas as janelas ({windows.length})</span>
            </button>
          )}
          <div className="w98-context-sep" />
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
              openApp('display-properties');
              setContextMenu(null);
            }}
          >
            <span>Personalizar Vídeo...</span>
          </button>
          <div className="w98-context-sep" />
          <button
            type="button"
            className="w98-context-item"
            role="menuitem"
            onClick={() => {
              setContextMenu(null);
              importInputRef.current?.click();
            }}
          >
            <span>Importar arquivo (TXT/PNG/GIF)...</span>
          </button>
          <div className="w98-context-sep" />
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
              openApp('chat');
              setContextMenu(null);
            }}
          >
            <span>Messenger</span>
          </button>
          <button
            type="button"
            className="w98-context-item"
            role="menuitem"
            onClick={() => {
              openApp('room-board');
              setContextMenu(null);
            }}
          >
            <span>Mural da Sala</span>
          </button>
          <button
            type="button"
            className="w98-context-item"
            role="menuitem"
            onClick={() => {
              openApp('notepad');
              setContextMenu(null);
            }}
          >
            <span>Novo Bloco de Notas</span>
          </button>
          <button
            type="button"
            className="w98-context-item"
            role="menuitem"
            onClick={() => {
              createPostIt(ydoc, {
                author: userProfile.nickname,
                x: contextMenu.desktopX,
                y: contextMenu.desktopY,
              });
              setContextMenu(null);
            }}
          >
            <span>Novo Post-it</span>
          </button>
          <button
            type="button"
            className="w98-context-item"
            role="menuitem"
            onClick={() => {
              openApp('paint');
              setContextMenu(null);
            }}
          >
            <span>Paint</span>
          </button>
        </div>
      )}

      {contextMenu && contextMenu.kind === 'file' && (
        <div
          className="w98-context-menu"
          style={{ left: contextMenu.x, top: contextMenu.y }}
          role="menu"
          aria-label="Menu do arquivo"
          onPointerDown={(e) => e.stopPropagation()}
          onClick={(e) => e.stopPropagation()}
        >
          <button
            type="button"
            className="w98-context-item"
            role="menuitem"
            style={{ fontWeight: 'bold' }}
            onClick={() => {
              openDesktopFile(contextMenu.fileId);
              setContextMenu(null);
            }}
          >
            <span>Abrir</span>
          </button>
          <button
            type="button"
            className="w98-context-item"
            role="menuitem"
            onClick={() => handleOpenRenameDialog(contextMenu.fileId)}
          >
            <span>Renomear...</span>
          </button>
          <button
            type="button"
            className="w98-context-item"
            role="menuitem"
            onClick={() => {
              downloadDesktopFile(contextMenu.fileId);
              setContextMenu(null);
            }}
          >
            <span>Baixar no PC</span>
          </button>
          <div className="w98-context-sep" />
          <button
            type="button"
            className="w98-context-item"
            role="menuitem"
            onClick={() => {
              deleteDesktopFile(contextMenu.fileId);
              setContextMenu(null);
            }}
          >
            <span>Excluir</span>
          </button>
        </div>
      )}

      {renameDialog && (
        <div
          className="winboos-modal-backdrop"
          onPointerDown={(e) => e.stopPropagation()}
          onClick={() => setRenameDialog(null)}
        >
          <form
            className="w98-window is-active"
            style={{ position: 'relative', width: '100%', maxWidth: 340 }}
            role="dialog"
            aria-modal="true"
            aria-label="Renomear Arquivo"
            onClick={(e) => e.stopPropagation()}
            onSubmit={handleSubmitRename}
          >
            <div className="w98-titlebar">
              <div className="w98-titlebar-left">
                <WinIcon name="file-txt" size={14} />
                <span className="w98-titlebar-title">Renomear Arquivo</span>
              </div>
              <div className="w98-titlebar-controls">
                <button
                  type="button"
                  className="w98-win-btn"
                  aria-label="Fechar"
                  onClick={() => setRenameDialog(null)}
                >
                  <WinIcon name="close" size={10} />
                </button>
              </div>
            </div>

            <div className="w98-window-body">
              <div className="w98-col" style={{ gap: 8 }}>
                <label className="w98-col" style={{ gap: 4 }}>
                  <span>Novo nome do arquivo:</span>
                  <input
                    type="text"
                    className="w98-input"
                    value={renameDialog.value}
                    maxLength={MAX_FILE_NAME_LENGTH}
                    onChange={(e) =>
                      setRenameDialog((prev) =>
                        prev ? { ...prev, value: e.target.value, error: null } : null,
                      )
                    }
                    onKeyDown={(e) => {
                      if (e.key === 'Escape') {
                        setRenameDialog(null);
                      }
                    }}
                    autoFocus
                  />
                </label>

                {renameDialog.error && (
                  <div
                    style={{
                      padding: '4px 6px',
                      background: '#ffe0e0',
                      border: '1px solid #990000',
                      color: '#660000',
                      fontSize: 10,
                    }}
                  >
                    {renameDialog.error}
                  </div>
                )}

                <div className="w98-dialog-footer" style={{ marginTop: 2 }}>
                  <button type="submit" className="w98-btn is-default">
                    Renomear
                  </button>
                  <button
                    type="button"
                    className="w98-btn"
                    onClick={() => setRenameDialog(null)}
                  >
                    Cancelar
                  </button>
                </div>
              </div>
            </div>
          </form>
        </div>
      )}
      {importConflict && (
        <div
          className="winboos-modal-backdrop"
          onPointerDown={(e) => e.stopPropagation()}
          onClick={() => setImportConflict(null)}
        >
          <form
            className="w98-window is-active"
            style={{ position: 'relative', width: '100%', maxWidth: 360 }}
            role="dialog"
            aria-modal="true"
            aria-label="Confirmar Substituição de Arquivo"
            onClick={(e) => e.stopPropagation()}
            onSubmit={handleConfirmImportRenamed}
          >
            <div className="w98-titlebar">
              <div className="w98-titlebar-left">
                <WinIcon
                  name={
                    importConflict.kind === 'gif'
                      ? 'file-gif'
                      : importConflict.kind === 'image'
                        ? 'file-png'
                        : 'file-txt'
                  }
                  size={14}
                />
                <span className="w98-titlebar-title">Arquivo já existente</span>
              </div>
              <div className="w98-titlebar-controls">
                <button
                  type="button"
                  className="w98-win-btn"
                  aria-label="Fechar"
                  onClick={() => setImportConflict(null)}
                >
                  <WinIcon name="close" size={10} />
                </button>
              </div>
            </div>

            <div className="w98-window-body">
              <div className="w98-col" style={{ gap: 8 }}>
                <div
                  style={{
                    padding: '5px 7px',
                    background: '#ffffe1',
                    border: '1px solid #998714',
                    lineHeight: 1.35,
                  }}
                  role="alert"
                >
                  <strong>Atenção:</strong> já existe um arquivo com este nome na Área de Trabalho.
                  Você pode substituí-lo ou informar um novo nome abaixo:
                </div>

                <label className="w98-col" style={{ gap: 4 }}>
                  <span>Nome do arquivo importado:</span>
                  <input
                    type="text"
                    className="w98-input"
                    value={importConflict.nameInput}
                    maxLength={MAX_FILE_NAME_LENGTH}
                    onChange={(e) =>
                      setImportConflict((prev) =>
                        prev ? { ...prev, nameInput: e.target.value, error: null } : null,
                      )
                    }
                    autoFocus
                  />
                </label>

                {importConflict.error && (
                  <div
                    style={{
                      padding: '4px 6px',
                      background: '#ffe0e0',
                      border: '1px solid #990000',
                      color: '#660000',
                      fontSize: 10,
                    }}
                  >
                    {importConflict.error}
                  </div>
                )}

                <div className="w98-dialog-footer" style={{ marginTop: 2, flexWrap: 'wrap' }}>
                  <button
                    type="button"
                    className="w98-btn is-default"
                    onClick={handleConfirmImportOverwrite}
                  >
                    Substituir
                  </button>
                  <button type="submit" className="w98-btn">
                    Salvar com novo nome
                  </button>
                  <button
                    type="button"
                    className="w98-btn"
                    onClick={() => setImportConflict(null)}
                  >
                    Cancelar
                  </button>
                </div>
              </div>
            </div>
          </form>
        </div>
      )}

      {importError && (
        <div
          className="winboos-modal-backdrop"
          onPointerDown={(e) => e.stopPropagation()}
          onClick={() => setImportError(null)}
        >
          <div
            className="w98-window is-active"
            style={{ position: 'relative', width: '100%', maxWidth: 340 }}
            role="alertdialog"
            aria-modal="true"
            aria-label="Aviso de Importação"
            onClick={(e) => e.stopPropagation()}
          >
            <div className="w98-titlebar">
              <div className="w98-titlebar-left">
                <WinIcon name="info" size={14} />
                <span className="w98-titlebar-title">Importação de Arquivo</span>
              </div>
              <div className="w98-titlebar-controls">
                <button
                  type="button"
                  className="w98-win-btn"
                  aria-label="Fechar"
                  onClick={() => setImportError(null)}
                >
                  <WinIcon name="close" size={10} />
                </button>
              </div>
            </div>

            <div className="w98-window-body">
              <div className="w98-col" style={{ gap: 10 }}>
                <div style={{ lineHeight: 1.4 }}>{importError}</div>
                <div className="w98-dialog-footer" style={{ marginTop: 0 }}>
                  <button
                    type="button"
                    className="w98-btn is-default"
                    onClick={() => setImportError(null)}
                    autoFocus
                  >
                    OK
                  </button>
                </div>
              </div>
            </div>
          </div>
        </div>
      )}
    </main>
  );
};
