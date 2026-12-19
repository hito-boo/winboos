import * as Y from 'yjs';
import { WebsocketProvider } from 'y-websocket';
import {
  DEFAULT_WALLPAPER_CONFIG,
  MAX_DESKTOP_ICONS,
  MAX_SHARED_WINDOWS,
  MAX_SHARED_ZINDEX,
  YDOC_KEYS,
  clampNumber,
  sanitizeCursorConfig,
  sanitizeMarqueeBox,
  sanitizeNickname,
  sanitizeSelectedIconIds,
  sanitizeWallpaperConfig,
  type ConnectionStatus,
  type CursorConfig,
  type DesktopIconConfig,
  type MarqueeBox,
  type RemotePresence,
  type WallpaperConfig,
  type WindowConfig,
} from '@winboos/shared';
import { getAppDefinition, type AppId } from '../apps/registry';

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
  onRemoteUsersChange: (users: RemotePresence[]) => void;
}

export const LOCAL_WINDOW_MOVE_ORIGIN = 'local-window-move';
export const LOCAL_ICON_MOVE_ORIGIN = 'local-icon-move';

const SYNC_THROTTLE_MS = 28;
const POINTER_THROTTLE_MS = 28;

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

function readWindowsFromMap(map: Y.Map<WindowConfig>): WindowConfig[] {
  const result: WindowConfig[] = [];
  map.forEach((rawWin) => {
    if (!rawWin || typeof rawWin !== 'object') return;
    if (typeof rawWin.id !== 'string' || !rawWin.id.trim() || rawWin.id.length > 64) return;
    if (typeof rawWin.appId !== 'string') return;

    const def = getAppDefinition(rawWin.appId as AppId);
    if (!def || def.scope !== 'shared') return;

    const minW = def.minWidth;
    const minH = def.minHeight;
    result.push({
      id: rawWin.id,
      appId: def.id,
      title: def.title,
      icon: def.icon,
      scope: 'shared',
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

    const def = getAppDefinition(rawIcon.appId as AppId);
    if (!def) return;

    const safeLabel =
      typeof rawIcon.label === 'string'
        ? rawIcon.label.replace(/[\u0000-\u001f\u007f]/g, '').trim().slice(0, 40)
        : '';

    result.push({
      id: rawIcon.id,
      appId: def.id,
      label: safeLabel || def.title,
      icon: def.icon,
      scope: def.scope,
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

export class RoomSyncSession {
  public readonly roomCode: string;
  public readonly doc: Y.Doc;
  public readonly provider: WebsocketProvider;
  public readonly wallpaperMap: Y.Map<unknown>;
  public readonly windowsMap: Y.Map<WindowConfig>;
  public readonly iconsMap: Y.Map<DesktopIconConfig>;
  public readonly scratchpadText: Y.Text;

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
    this.scratchpadText = this.doc.getText(YDOC_KEYS.SCRATCHPAD);

    const wsUrl = resolveWsUrl();
    this.provider = new WebsocketProvider(wsUrl, roomCode, this.doc, {
      connect: true,
      disableBc: true,
    });

    this.callbacks.onStatusChange(navigator.onLine ? 'connecting' : 'offline');

    this.wallpaperMap.observe(this.handleWallpaperObserve);
    this.windowsMap.observe(this.handleWindowsObserve);
    this.iconsMap.observe(this.handleIconsObserve);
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

    // status === 'disconnected'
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
    this.provider.awareness.setLocalState(payload);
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
        updatedAt: typeof state.updatedAt === 'number' && Number.isFinite(state.updatedAt) ? state.updatedAt : Date.now(),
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

    // Flush immediately when releasing marquee or making discrete icon selections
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
        this.iconsMap.set(icon.id, { ...icon });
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
    if (this.destroyed) return;
    this.pendingWindowWrites.delete(windowId);
    this.doc.transact(() => {
      this.windowsMap.delete(windowId);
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
