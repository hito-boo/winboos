import * as Y from 'yjs';
import { WebsocketProvider } from 'y-websocket';
import {
  DEFAULT_WALLPAPER_CONFIG,
  MAX_DESKTOP_FILES,
  MAX_DESKTOP_ICONS,
  MAX_SHARED_WINDOWS,
  MAX_SHARED_ZINDEX,
  YDOC_KEYS,
  clampNumber,
  getFileTextDocKey,
  getNotepadDraftDocKey,
  sanitizeCursorConfig,
  sanitizeDesktopFile,
  sanitizeEntityId,
  sanitizeFileName,
  sanitizeMarqueeBox,
  sanitizeNickname,
  sanitizeSelectedIconIds,
  sanitizeWallpaperConfig,
  type ConnectionStatus,
  type CursorConfig,
  type DesktopFileRecord,
  type DesktopIconConfig,
  type MarqueeBox,
  type RemotePresence,
  type WallpaperConfig,
  type WindowConfig,
} from '@winboos/shared';
import { getAppDefinition, normalizeAppId } from '../apps/registry';

interface AwarenessUserState {
  userId: string;
  nickname: string;
  cursor: CursorConfig;
  x: number;
  y: number;
  visible: boolean;
  marquee: MarqueeBox | null;
  selectedIconIds: string[];
  updatedAt: number;
}

export interface RoomSyncCallbacks {
  onStatusChange: (status: ConnectionStatus) => void;
  onSynced: (synced: boolean) => void;
  onWallpaperChange: (wallpaper: WallpaperConfig) => void;
  onWindowsChange: (windows: WindowConfig[], isLocalMoveOrigin: boolean) => void;
  onIconsChange: (icons: DesktopIconConfig[], isLocalMoveOrigin: boolean) => void;
  onFilesChange: (files: DesktopFileRecord[]) => void;
  onRemoteUsersChange: (users: RemotePresence[]) => void;
}

export const LOCAL_WINDOW_MOVE_ORIGIN = 'local-window-move';
export const LOCAL_ICON_MOVE_ORIGIN = 'local-icon-move';

const SYNC_THROTTLE_MS = 28;
const POINTER_THROTTLE_MS = 36;
const VALID_FILE_ICONS: ReadonlySet<string> = new Set(['file-txt', 'file-png', 'file-gif']);

export function resolveWsUrl(): string {
  const envUrl = import.meta.env.VITE_WS_URL;
  if (typeof envUrl === 'string' && envUrl.trim().length > 0) {
    return envUrl.trim().replace(/\/+$/, '');
  }
  if (typeof window === 'undefined') {
    return 'ws://localhost:3001';
  }
  const protocol = window.location.protocol === 'https:' ? 'wss:' : 'ws:';
  return `${protocol}//${window.location.hostname}:3001`;
}

function readWallpaperFromMap(map: Y.Map<unknown>): WallpaperConfig {
  if (map.size === 0) {
    return { ...DEFAULT_WALLPAPER_CONFIG };
  }
  return sanitizeWallpaperConfig({
    type: map.get('type'),
    backgroundColor: map.get('backgroundColor'),
    presetId: map.get('presetId'),
    imageUrl: map.get('imageUrl'),
    fitMode: map.get('fitMode'),
  });
}

function sanitizeWindowTitle(raw: unknown, fallback: string): string {
  if (typeof raw !== 'string') return fallback;
  const clean = raw.replace(/[\u0000-\u001f\u007f]/g, '').trim().slice(0, 80);
  return clean || fallback;
}

function readWindowsFromMap(map: Y.Map<WindowConfig>): WindowConfig[] {
  const result: WindowConfig[] = [];
  map.forEach((rawWin) => {
    if (!rawWin || typeof rawWin !== 'object') return;
    if (typeof rawWin.id !== 'string' || !rawWin.id.trim() || rawWin.id.length > 64) return;
    if (typeof rawWin.appId !== 'string') return;

    const normalizedAppId = normalizeAppId(rawWin.appId);
    if (!normalizedAppId) return;
    const def = getAppDefinition(normalizedAppId);
    if (!def || def.scope !== 'shared' || def.actionOnly) return;

    const fileId = sanitizeEntityId(rawWin.fileId) ?? undefined;
    const title = sanitizeWindowTitle(rawWin.title, def.title);

    const minW = def.minWidth;
    const minH = def.minHeight;
    result.push({
      id: rawWin.id,
      appId: def.id,
      title,
      icon: def.icon,
      scope: 'shared',
      ...(fileId ? { fileId } : undefined),
      x: Math.round(clampNumber(rawWin.x, -2000, 8000, 120)),
      y: Math.round(clampNumber(rawWin.y, 0, 4000, 48)),
      width: Math.round(clampNumber(rawWin.width, minW, 3840, def.defaultWidth)),
      height: Math.round(clampNumber(rawWin.height, minH, 2160, def.defaultHeight)),
      minWidth: minW,
      minHeight: minH,
      zIndex: Math.round(clampNumber(rawWin.zIndex, 1, MAX_SHARED_ZINDEX, 11)),
      minimized: Boolean(rawWin.minimized),
      maximized: def.resizable ? Boolean(rawWin.maximized) : false,
      resizable: def.resizable,
    });
  });
  result.sort((a, b) => a.id.localeCompare(b.id));
  return result.slice(0, MAX_SHARED_WINDOWS);
}

function readIconsFromMap(
  map: Y.Map<DesktopIconConfig>,
  defaultOrder: readonly string[],
): DesktopIconConfig[] {
  const result: DesktopIconConfig[] = [];
  map.forEach((rawIcon) => {
    if (!rawIcon || typeof rawIcon !== 'object') return;
    if (typeof rawIcon.id !== 'string' || !rawIcon.id.trim() || rawIcon.id.length > 64) return;
    if (typeof rawIcon.appId !== 'string') return;

    const normalizedAppId = normalizeAppId(rawIcon.appId);
    if (!normalizedAppId) return;
    const def = getAppDefinition(normalizedAppId);
    if (!def) return;

    const fileId = sanitizeEntityId(rawIcon.fileId) ?? undefined;

    const maxLabelLen = fileId ? 48 : 40;
    const safeLabel =
      typeof rawIcon.label === 'string'
        ? rawIcon.label.replace(/[\u0000-\u001f\u007f]/g, '').trim().slice(0, maxLabelLen)
        : '';

    const resolvedIcon =
      fileId && typeof rawIcon.icon === 'string' && VALID_FILE_ICONS.has(rawIcon.icon)
        ? rawIcon.icon
        : fileId
          ? 'file-txt'
          : def.icon;

    result.push({
      id: rawIcon.id,
      appId: def.id,
      label: safeLabel || def.title,
      icon: resolvedIcon,
      scope: def.scope,
      ...(fileId ? { fileId } : undefined),
      x: Math.round(clampNumber(rawIcon.x, 0, 4000, 14)),
      y: Math.round(clampNumber(rawIcon.y, 0, 4000, 14)),
    });
  });

  const orderIndex = new Map<string, number>();
  defaultOrder.forEach((id, idx) => orderIndex.set(id, idx));

  result.sort((a, b) => {
    const ia = orderIndex.get(a.id) ?? 999;
    const ib = orderIndex.get(b.id) ?? 999;
    if (ia !== ib) return ia - ib;
    return a.id.localeCompare(b.id);
  });

  return result.slice(0, MAX_DESKTOP_ICONS);
}

function readFilesFromMap(map: Y.Map<DesktopFileRecord>): DesktopFileRecord[] {
  const result: DesktopFileRecord[] = [];
  map.forEach((rawFile) => {
    const clean = sanitizeDesktopFile(rawFile);
    if (clean) {
      result.push(clean);
    }
  });
  result.sort((a, b) => {
    if (a.createdAt !== b.createdAt) return a.createdAt - b.createdAt;
    return a.id.localeCompare(b.id);
  });
  return result.slice(0, MAX_DESKTOP_FILES);
}

export class RoomSyncSession {
  public readonly roomCode: string;
  public readonly doc: Y.Doc;
  public readonly provider: WebsocketProvider;
  public readonly wallpaperMap: Y.Map<unknown>;
  public readonly windowsMap: Y.Map<WindowConfig>;
  public readonly iconsMap: Y.Map<DesktopIconConfig>;
  public readonly filesMap: Y.Map<DesktopFileRecord>;

  private readonly callbacks: RoomSyncCallbacks;
  private readonly defaultIconOrder: readonly string[];
  private destroyed = false;
  private hasEverConnected = false;

  private localProfile: { userId: string; nickname: string; cursor: CursorConfig };
  private pointerState = { x: 0, y: 0, visible: false };
  private selectionState: { marquee: MarqueeBox | null; selectedIconIds: string[] } = {
    marquee: null,
    selectedIconIds: [],
  };
  private lastPointerFlushAt = 0;
  private pointerTimer: number | null = null;
  private lastSelectionFlushAt = 0;
  private selectionTimer: number | null = null;

  private pendingWindowWrites = new Map<string, WindowConfig>();
  private lastWindowFlushAt = 0;
  private windowFlushTimer: number | null = null;

  private pendingIconUpdates: Record<string, { x: number; y: number }> = {};
  private lastIconFlushAt = 0;
  private iconFlushTimer: number | null = null;

  constructor(
    roomCode: string,
    initialProfile: { userId: string; nickname: string; cursor: CursorConfig },
    defaultIcons: readonly DesktopIconConfig[],
    callbacks: RoomSyncCallbacks,
  ) {
    this.roomCode = roomCode;
    this.localProfile = {
      userId: initialProfile.userId,
      nickname: initialProfile.nickname,
      cursor: { ...initialProfile.cursor },
    };
    this.defaultIconOrder = defaultIcons.map((i) => i.id);
    this.callbacks = callbacks;

    this.doc = new Y.Doc();
    this.wallpaperMap = this.doc.getMap(YDOC_KEYS.WALLPAPER);
    this.windowsMap = this.doc.getMap<WindowConfig>(YDOC_KEYS.WINDOWS);
    this.iconsMap = this.doc.getMap<DesktopIconConfig>(YDOC_KEYS.ICONS);
    this.filesMap = this.doc.getMap<DesktopFileRecord>(YDOC_KEYS.FILES);

    const wsUrl = resolveWsUrl();
    this.provider = new WebsocketProvider(wsUrl, roomCode, this.doc, {
      connect: true,
      disableBc: true,
    });

    this.callbacks.onStatusChange(navigator.onLine ? 'connecting' : 'offline');

    this.wallpaperMap.observe(this.handleWallpaperObserve);
    this.windowsMap.observe(this.handleWindowsObserve);
    this.iconsMap.observe(this.handleIconsObserve);
    this.filesMap.observe(this.handleFilesObserve);
    this.provider.awareness.on('change', this.handleAwarenessChange);
    this.provider.on('status', this.handleProviderStatus);
    this.provider.on('sync', this.handleProviderSync);

    window.addEventListener('online', this.handleNetworkChange);
    window.addEventListener('offline', this.handleNetworkChange);
    window.addEventListener('beforeunload', this.handleBeforeUnload);

    this.pushLocalAwarenessNow();
  }

  private handleWallpaperObserve = (): void => {
    if (this.destroyed) return;
    this.callbacks.onWallpaperChange(readWallpaperFromMap(this.wallpaperMap));
  };

  private handleWindowsObserve = (event: Y.YMapEvent<WindowConfig>): void => {
    if (this.destroyed) return;
    const isLocalMoveOrigin = event.transaction.origin === LOCAL_WINDOW_MOVE_ORIGIN;
    this.callbacks.onWindowsChange(readWindowsFromMap(this.windowsMap), isLocalMoveOrigin);
  };

  private handleIconsObserve = (event: Y.YMapEvent<DesktopIconConfig>): void => {
    if (this.destroyed) return;
    const isLocalMoveOrigin = event.transaction.origin === LOCAL_ICON_MOVE_ORIGIN;
    this.callbacks.onIconsChange(
      readIconsFromMap(this.iconsMap, this.defaultIconOrder),
      isLocalMoveOrigin,
    );
  };

  private handleFilesObserve = (): void => {
    if (this.destroyed) return;
    this.callbacks.onFilesChange(readFilesFromMap(this.filesMap));
  };

  private handleAwarenessChange = (): void => {
    if (this.destroyed) return;
    this.callbacks.onRemoteUsersChange(this.getRemotePresences());
  };

  private handleProviderStatus = ({
    status,
  }: {
    status: 'connected' | 'disconnected' | 'connecting';
  }): void => {
    if (this.destroyed) return;

    if (status === 'connected') {
      this.hasEverConnected = true;
      this.callbacks.onStatusChange('connected');
      this.pushLocalAwarenessNow();
      return;
    }

    if (!navigator.onLine) {
      this.callbacks.onStatusChange('offline');
      return;
    }

    if (status === 'connecting') {
      this.callbacks.onStatusChange(this.hasEverConnected ? 'reconnecting' : 'connecting');
      return;
    }

    if (this.hasEverConnected && this.provider.wsUnsuccessfulReconnects < 2) {
      this.callbacks.onStatusChange('reconnecting');
    } else {
      this.callbacks.onStatusChange('offline');
    }
  };

  private handleProviderSync = (isSynced: boolean): void => {
    if (this.destroyed) return;
    this.callbacks.onSynced(isSynced);
    if (isSynced) {
      this.callbacks.onWallpaperChange(readWallpaperFromMap(this.wallpaperMap));
      this.callbacks.onWindowsChange(readWindowsFromMap(this.windowsMap), false);
      this.callbacks.onFilesChange(readFilesFromMap(this.filesMap));
      if (this.iconsMap.size > 0) {
        this.callbacks.onIconsChange(
          readIconsFromMap(this.iconsMap, this.defaultIconOrder),
          false,
        );
      }
      this.callbacks.onRemoteUsersChange(this.getRemotePresences());
    }
  };

  private handleNetworkChange = (): void => {
    if (this.destroyed) return;
    if (!navigator.onLine) {
      this.callbacks.onStatusChange('offline');
    } else if (!this.provider.wsconnected) {
      this.callbacks.onStatusChange(this.hasEverConnected ? 'reconnecting' : 'connecting');
    }
  };

  private handleBeforeUnload = (): void => {
    try {
      this.provider.awareness.setLocalState(null);
      this.provider.disconnect();
    } catch {
      // Ignore cleanup errors during page unload
    }
  };

  private pushLocalAwarenessNow(): void {
    if (this.destroyed) return;
    const prevState = (this.provider.awareness.getLocalState() ?? {}) as Record<string, unknown>;
    const payload: AwarenessUserState = {
      userId: this.localProfile.userId,
      nickname: this.localProfile.nickname || 'Visitante98',
      cursor: { ...this.localProfile.cursor },
      x: this.pointerState.x,
      y: this.pointerState.y,
      visible: this.pointerState.visible,
      marquee: this.selectionState.marquee ? { ...this.selectionState.marquee } : null,
      selectedIconIds: [...this.selectionState.selectedIconIds],
      updatedAt: Date.now(),
    };
    this.provider.awareness.setLocalState({
      ...prevState,
      ...payload,
    });
    const now = performance.now();
    this.lastPointerFlushAt = now;
    this.lastSelectionFlushAt = now;
  }

  public getRemotePresences(): RemotePresence[] {
    const localClientId = this.doc.clientID;
    const states = this.provider.awareness.getStates();
    const remotes: RemotePresence[] = [];

    states.forEach((rawState, clientId) => {
      if (clientId === localClientId || !rawState || typeof rawState !== 'object') {
        return;
      }
      const state = rawState as Partial<AwarenessUserState>;
      if (typeof state.nickname !== 'string' || typeof state.userId !== 'string') {
        return;
      }
      remotes.push({
        clientId,
        userId: state.userId.slice(0, 64),
        nickname: sanitizeNickname(state.nickname),
        cursor: sanitizeCursorConfig(state.cursor),
        x: Math.round(clampNumber(state.x, -500, 10_000, 0)),
        y: Math.round(clampNumber(state.y, -500, 10_000, 0)),
        visible: Boolean(state.visible),
        marquee: sanitizeMarqueeBox(state.marquee),
        selectedIconIds: sanitizeSelectedIconIds(state.selectedIconIds),
        updatedAt:
          typeof state.updatedAt === 'number' && Number.isFinite(state.updatedAt)
            ? state.updatedAt
            : Date.now(),
      });
    });

    remotes.sort((a, b) => a.clientId - b.clientId);
    return remotes.slice(0, 40);
  }

  public setLocalProfile(profile: {
    userId: string;
    nickname: string;
    cursor: CursorConfig;
  }): void {
    this.localProfile = {
      userId: profile.userId,
      nickname: profile.nickname,
      cursor: { ...profile.cursor },
    };
    this.pushLocalAwarenessNow();
  }

  public updateLocalPointer(x: number, y: number, visible: boolean): void {
    if (this.destroyed) return;
    this.pointerState = { x: Math.round(x), y: Math.round(y), visible };

    if (!visible) {
      if (this.pointerTimer !== null) {
        window.clearTimeout(this.pointerTimer);
        this.pointerTimer = null;
      }
      this.pushLocalAwarenessNow();
      return;
    }

    const now = performance.now();
    const elapsed = now - this.lastPointerFlushAt;
    if (elapsed >= POINTER_THROTTLE_MS) {
      if (this.pointerTimer !== null) {
        window.clearTimeout(this.pointerTimer);
        this.pointerTimer = null;
      }
      this.pushLocalAwarenessNow();
      return;
    }

    if (this.pointerTimer === null) {
      this.pointerTimer = window.setTimeout(() => {
        this.pointerTimer = null;
        this.pushLocalAwarenessNow();
      }, POINTER_THROTTLE_MS - elapsed);
    }
  }

  public updateLocalSelection(marquee: MarqueeBox | null, selectedIconIds: string[]): void {
    if (this.destroyed) return;
    const nextMarquee = sanitizeMarqueeBox(marquee);
    const nextSelected = sanitizeSelectedIconIds(selectedIconIds);
    this.selectionState = { marquee: nextMarquee, selectedIconIds: nextSelected };

    if (!nextMarquee) {
      if (this.selectionTimer !== null) {
        window.clearTimeout(this.selectionTimer);
        this.selectionTimer = null;
      }
      this.pushLocalAwarenessNow();
      return;
    }

    const now = performance.now();
    const elapsed = now - this.lastSelectionFlushAt;
    if (elapsed >= POINTER_THROTTLE_MS) {
      if (this.selectionTimer !== null) {
        window.clearTimeout(this.selectionTimer);
        this.selectionTimer = null;
      }
      this.pushLocalAwarenessNow();
      return;
    }

    if (this.selectionTimer === null) {
      this.selectionTimer = window.setTimeout(() => {
        this.selectionTimer = null;
        this.pushLocalAwarenessNow();
      }, POINTER_THROTTLE_MS - elapsed);
    }
  }

  public ensureDefaultDesktopIcons(defaults: readonly DesktopIconConfig[]): void {
    if (this.destroyed) return;
    const missing = defaults.filter((icon) => !this.iconsMap.has(icon.id));
    if (missing.length === 0) return;

    this.doc.transact(() => {
      for (const icon of missing) {
        if (!this.iconsMap.has(icon.id)) {
          this.iconsMap.set(icon.id, { ...icon });
        }
      }
    });
  }

  public setWallpaper(rawConfig: WallpaperConfig): void {
    if (this.destroyed) return;
    const config = sanitizeWallpaperConfig(rawConfig);
    this.doc.transact(() => {
      this.wallpaperMap.set('type', config.type);
      this.wallpaperMap.set('backgroundColor', config.backgroundColor);
      if (config.presetId) {
        this.wallpaperMap.set('presetId', config.presetId);
      } else {
        this.wallpaperMap.delete('presetId');
      }
      if (config.imageUrl) {
        this.wallpaperMap.set('imageUrl', config.imageUrl);
      } else {
        this.wallpaperMap.delete('imageUrl');
      }
      this.wallpaperMap.set('fitMode', config.fitMode);
    });
  }

  public setSharedWindowImmediate(win: WindowConfig): void {
    if (this.destroyed) return;
    this.pendingWindowWrites.delete(win.id);
    this.doc.transact(() => {
      this.windowsMap.set(win.id, { ...win });
    });
  }

  public setSharedWindowThrottled(win: WindowConfig): void {
    if (this.destroyed) return;
    this.pendingWindowWrites.set(win.id, { ...win });

    const flush = () => {
      if (this.destroyed || this.pendingWindowWrites.size === 0) return;
      const batch = Array.from(this.pendingWindowWrites.values());
      this.pendingWindowWrites.clear();
      this.lastWindowFlushAt = performance.now();
      this.doc.transact(() => {
        for (const item of batch) {
          if (this.windowsMap.has(item.id)) {
            this.windowsMap.set(item.id, item);
          }
        }
      }, LOCAL_WINDOW_MOVE_ORIGIN);
    };

    const elapsed = performance.now() - this.lastWindowFlushAt;
    if (elapsed >= SYNC_THROTTLE_MS) {
      if (this.windowFlushTimer !== null) {
        window.clearTimeout(this.windowFlushTimer);
        this.windowFlushTimer = null;
      }
      flush();
    } else if (this.windowFlushTimer === null) {
      this.windowFlushTimer = window.setTimeout(() => {
        this.windowFlushTimer = null;
        flush();
      }, SYNC_THROTTLE_MS - elapsed);
    }
  }

  public deleteSharedWindow(windowId: string): void {
    this.deleteSharedWindows([windowId]);
  }

  public deleteSharedWindows(windowIds: readonly string[]): void {
    if (this.destroyed || windowIds.length === 0) return;
    for (const id of windowIds) {
      this.pendingWindowWrites.delete(id);
    }
    this.doc.transact(() => {
      for (const windowId of windowIds) {
        const existing = this.windowsMap.get(windowId);
        this.windowsMap.delete(windowId);
        // Release ephemeral Y.Text draft when closing an unsaved Notepad window
        if (existing && existing.appId === 'notepad' && !existing.fileId) {
          const draftText = this.doc.getText(getNotepadDraftDocKey(windowId));
          if (draftText.length > 0) {
            draftText.delete(0, draftText.length);
          }
        }
      }
    });
  }

  public setAllSharedWindowsMinimized(minimized: boolean): void {
    if (this.destroyed) return;
    this.pendingWindowWrites.clear();
    this.doc.transact(() => {
      this.windowsMap.forEach((win, winId) => {
        if (win && win.minimized !== minimized) {
          this.windowsMap.set(winId, { ...win, minimized });
        }
      });
    });
  }

  public replaceDesktopIcons(icons: readonly DesktopIconConfig[]): void {
    if (this.destroyed) return;
    this.pendingIconUpdates = {};
    this.doc.transact(() => {
      for (const icon of icons) {
        this.iconsMap.set(icon.id, { ...icon });
      }
    });
  }

  public moveDesktopIconsThrottled(updates: Record<string, { x: number; y: number }>): void {
    if (this.destroyed) return;
    Object.assign(this.pendingIconUpdates, updates);

    const flush = () => {
      if (this.destroyed) return;
      const entries = Object.entries(this.pendingIconUpdates);
      if (entries.length === 0) return;
      this.pendingIconUpdates = {};
      this.lastIconFlushAt = performance.now();
      this.doc.transact(() => {
        for (const [id, pos] of entries) {
          const current = this.iconsMap.get(id);
          if (current) {
            this.iconsMap.set(id, { ...current, x: pos.x, y: pos.y });
          }
        }
      }, LOCAL_ICON_MOVE_ORIGIN);
    };

    const elapsed = performance.now() - this.lastIconFlushAt;
    if (elapsed >= SYNC_THROTTLE_MS) {
      if (this.iconFlushTimer !== null) {
        window.clearTimeout(this.iconFlushTimer);
        this.iconFlushTimer = null;
      }
      flush();
    } else if (this.iconFlushTimer === null) {
      this.iconFlushTimer = window.setTimeout(() => {
        this.iconFlushTimer = null;
        flush();
      }, SYNC_THROTTLE_MS - elapsed);
    }
  }

  public saveDesktopFile(
    rawFile: DesktopFileRecord,
    newIcon?: DesktopIconConfig,
    options?: { syncTextDoc?: boolean },
  ): DesktopFileRecord | null {
    if (this.destroyed) return null;
    const clean = sanitizeDesktopFile(rawFile);
    if (!clean) return null;
    if (!this.filesMap.has(clean.id) && this.filesMap.size >= MAX_DESKTOP_FILES) {
      return null;
    }

    this.doc.transact(() => {
      this.filesMap.set(clean.id, clean);

      if (clean.kind === 'text' && options?.syncTextDoc !== false) {
        const yText = this.doc.getText(getFileTextDocKey(clean.id));
        if (yText.toString() !== clean.content) {
          if (yText.length > 0) {
            yText.delete(0, yText.length);
          }
          if (clean.content.length > 0) {
            yText.insert(0, clean.content);
          }
        }
      }

      if (newIcon) {
        this.iconsMap.set(newIcon.id, { ...newIcon, label: clean.name, fileId: clean.id });
      } else {
        this.iconsMap.forEach((icon, iconId) => {
          if (icon && icon.fileId === clean.id && icon.label !== clean.name) {
            this.iconsMap.set(iconId, { ...icon, label: clean.name });
          }
        });
      }

      // Keep any open window displaying this file updated with its latest name
      this.windowsMap.forEach((win, winId) => {
        if (win && win.fileId === clean.id) {
          const normalized = normalizeAppId(win.appId);
          const def = normalized ? getAppDefinition(normalized) : undefined;
          const nextTitle = def ? `${clean.name} - ${def.title}` : clean.name;
          if (win.title !== nextTitle) {
            this.windowsMap.set(winId, { ...win, title: nextTitle });
          }
        }
      });
    });

    return clean;
  }

  public updateDesktopFileContent(fileId: string, content: string, updatedBy: string): void {
    if (this.destroyed) return;
    const existing = this.filesMap.get(fileId);
    if (!existing) return;

    const clean = sanitizeDesktopFile({
      ...existing,
      content,
      updatedBy,
      updatedAt: Date.now(),
    });
    if (!clean) return;
    if (existing.content === clean.content) return;

    this.doc.transact(() => {
      this.filesMap.set(fileId, clean);
    });
  }

  public renameDesktopFile(
    fileId: string,
    rawNewName: string,
    updatedBy: string,
  ): DesktopFileRecord | null {
    if (this.destroyed) return null;
    const existing = this.filesMap.get(fileId);
    if (!existing) return null;

    const nextName = sanitizeFileName(rawNewName, existing.kind);
    const updated = sanitizeDesktopFile({
      ...existing,
      name: nextName,
      updatedBy,
      updatedAt: Date.now(),
    });
    if (!updated) return null;

    this.doc.transact(() => {
      this.filesMap.set(fileId, updated);

      this.iconsMap.forEach((icon, iconId) => {
        if (icon && icon.fileId === fileId) {
          this.iconsMap.set(iconId, { ...icon, label: nextName });
        }
      });

      this.windowsMap.forEach((win, winId) => {
        if (win && win.fileId === fileId) {
          const normalized = normalizeAppId(win.appId);
          const def = normalized ? getAppDefinition(normalized) : undefined;
          const nextTitle = def ? `${nextName} - ${def.title}` : nextName;
          this.windowsMap.set(winId, { ...win, title: nextTitle });
        }
      });
    });

    return updated;
  }

  public deleteDesktopFile(fileId: string): void {
    if (this.destroyed) return;
    this.doc.transact(() => {
      this.filesMap.delete(fileId);

      const iconsToRemove: string[] = [];
      this.iconsMap.forEach((icon, iconId) => {
        if (icon && icon.fileId === fileId) {
          iconsToRemove.push(iconId);
        }
      });
      for (const iconId of iconsToRemove) {
        this.iconsMap.delete(iconId);
      }

      // Handle any open shared window that was displaying this deleted file
      this.windowsMap.forEach((win, winId) => {
        if (win && win.fileId === fileId) {
          const normalized = normalizeAppId(win.appId);
          const def = normalized ? getAppDefinition(normalized) : undefined;
          if (def?.id === 'image-viewer') {
            this.windowsMap.delete(winId);
            return;
          }
          const nextWin: WindowConfig = {
            ...win,
            title:
              def?.id === 'notepad'
                ? 'Sem título - Bloco de Notas'
                : (def?.title ?? 'Bloco de Notas'),
          };
          delete nextWin.fileId;
          this.windowsMap.set(winId, nextWin);
        }
      });
    });
  }

  public resetRoom(defaultIcons: readonly DesktopIconConfig[]): void {
    if (this.destroyed) return;
    this.pendingWindowWrites.clear();
    this.pendingIconUpdates = {};
    this.doc.transact(() => {
      this.wallpaperMap.set('type', DEFAULT_WALLPAPER_CONFIG.type);
      this.wallpaperMap.set('backgroundColor', DEFAULT_WALLPAPER_CONFIG.backgroundColor);
      if (DEFAULT_WALLPAPER_CONFIG.presetId) {
        this.wallpaperMap.set('presetId', DEFAULT_WALLPAPER_CONFIG.presetId);
      } else {
        this.wallpaperMap.delete('presetId');
      }
      this.wallpaperMap.delete('imageUrl');
      this.wallpaperMap.set('fitMode', DEFAULT_WALLPAPER_CONFIG.fitMode);

      for (const key of Array.from(this.windowsMap.keys())) {
        this.windowsMap.delete(key);
      }
      for (const key of Array.from(this.iconsMap.keys())) {
        this.iconsMap.delete(key);
      }
      for (const icon of defaultIcons) {
        this.iconsMap.set(icon.id, { ...icon });
      }
      for (const key of Array.from(this.filesMap.keys())) {
        this.filesMap.delete(key);
      }

      const postitsMap = this.doc.getMap(YDOC_KEYS.POSTITS);
      for (const key of Array.from(postitsMap.keys())) {
        postitsMap.delete(key);
      }

      const scratchpad = this.doc.getText(YDOC_KEYS.SCRATCHPAD);
      if (scratchpad.length > 0) {
        scratchpad.delete(0, scratchpad.length);
      }

      const paintOps = this.doc.getArray(YDOC_KEYS.PAINT_OPS);
      if (paintOps.length > 0) {
        paintOps.delete(0, paintOps.length);
      }
      const paintMeta = this.doc.getMap(YDOC_KEYS.PAINT_META);
      for (const key of Array.from(paintMeta.keys())) {
        paintMeta.delete(key);
      }

      const chatMessages = this.doc.getArray(YDOC_KEYS.CHAT_MESSAGES);
      if (chatMessages.length > 0) {
        chatMessages.delete(0, chatMessages.length);
      }
    });
  }

  public destroy(): void {
    if (this.destroyed) return;
    this.destroyed = true;

    if (this.pointerTimer !== null) {
      window.clearTimeout(this.pointerTimer);
      this.pointerTimer = null;
    }
    if (this.selectionTimer !== null) {
      window.clearTimeout(this.selectionTimer);
      this.selectionTimer = null;
    }
    if (this.windowFlushTimer !== null) {
      window.clearTimeout(this.windowFlushTimer);
      this.windowFlushTimer = null;
    }
    if (this.iconFlushTimer !== null) {
      window.clearTimeout(this.iconFlushTimer);
      this.iconFlushTimer = null;
    }

    window.removeEventListener('online', this.handleNetworkChange);
    window.removeEventListener('offline', this.handleNetworkChange);
    window.removeEventListener('beforeunload', this.handleBeforeUnload);

    this.wallpaperMap.unobserve(this.handleWallpaperObserve);
    this.windowsMap.unobserve(this.handleWindowsObserve);
    this.iconsMap.unobserve(this.handleIconsObserve);
    this.filesMap.unobserve(this.handleFilesObserve);
    this.provider.awareness.off('change', this.handleAwarenessChange);
    this.provider.off('status', this.handleProviderStatus);
    this.provider.off('sync', this.handleProviderSync);

    try {
      this.provider.awareness.setLocalState(null);
    } catch {
      // Ignore awareness clear errors
    }

    this.provider.disconnect();
    this.provider.destroy();
    this.doc.destroy();
  }
}
