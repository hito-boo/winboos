import React, {
  createContext,
  useCallback,
  useContext,
  useEffect,
  useMemo,
  useRef,
  useState,
} from 'react';
import type * as Y from 'yjs';
import type { WebsocketProvider } from 'y-websocket';
import {
  DEFAULT_CURSOR_CONFIG,
  DEFAULT_WALLPAPER_CONFIG,
  MAX_DESKTOP_FILES,
  MAX_SHARED_WINDOWS,
  MAX_SHARED_ZINDEX,
  MAX_TEXT_FILE_CHARS,
  generateRoomCode,
  getFileTextDocKey,
  sanitizeCursorConfig,
  sanitizeDesktopFile,
  sanitizeFileName,
  sanitizeImageUrl,
  sanitizeNickname,
  sanitizeRoomCode,
  sanitizeWallpaperConfig,
  type ConnectionStatus,
  type CursorConfig,
  type DesktopFileKind,
  type DesktopFileRecord,
  type DesktopIconConfig,
  type MarqueeBox,
  type RemotePresence,
  type UserProfile,
  type WallpaperConfig,
  type WindowConfig,
} from '@winboos/shared';
import { getAppDefinition, type AppId } from '../apps/registry';
import { createPostIt } from '../apps/notepad/usePostItsSync';
import { emitWinboosToast } from './RoomNotifications';
import { RoomSyncSession } from './sync';

const SHARED_WINDOW_BURST_LIMIT = 6;
const SHARED_WINDOW_BURST_WINDOW_MS = 8000;

const LOCAL_PROFILE_KEY = 'winboos:v1:local-profile';
const SESSION_ACTIVE_KEY = 'winboos:v1:session-active';
const SESSION_PROFILE_KEY = 'winboos:v1:session-profile';

interface SharedRoomState {
  wallpaper: WallpaperConfig;
  windows: WindowConfig[];
  desktopIcons: DesktopIconConfig[];
  desktopFiles: DesktopFileRecord[];
}

interface StoredLocalProfile {
  profile: UserProfile;
}

export interface OpenAppOptions {
  centered?: boolean;
  fileId?: string;
  initialTitle?: string;
}

export interface SaveDesktopFileParams {
  id?: string;
  name: string;
  kind: DesktopFileKind;
  content: string;
}

const DESKTOP_GRID_PAD = 14;
const DESKTOP_CELL_W = 86;
const DESKTOP_CELL_H = 82;

const BASE_DESKTOP_ICONS: readonly Omit<DesktopIconConfig, 'x' | 'y'>[] = [
  { id: 'icon-about', appId: 'about', label: 'Meu Winboos', icon: 'computer', scope: 'local' },
  { id: 'icon-display', appId: 'display-properties', label: 'Vídeo', icon: 'display', scope: 'local' },
  { id: 'icon-cursor', appId: 'cursor-settings', label: 'Cursor', icon: 'mouse', scope: 'local' },
  { id: 'icon-logon', appId: 'logon', label: 'Sala / Logon', icon: 'logon', scope: 'local' },
  { id: 'icon-project-info', appId: 'project-info', label: 'Sobre', icon: 'info', scope: 'local' },
  { id: 'icon-chat', appId: 'chat', label: 'Messenger', icon: 'chat', scope: 'shared' },
  { id: 'icon-room-board', appId: 'room-board', label: 'Mural da Sala', icon: 'board', scope: 'shared' },
  { id: 'icon-notepad', appId: 'notepad', label: 'Bloco de Notas', icon: 'notepad', scope: 'shared' },
  { id: 'icon-postit', appId: 'postit', label: 'Post-it', icon: 'postit', scope: 'shared' },
  { id: 'icon-paint', appId: 'paint', label: 'Paint', icon: 'paint', scope: 'shared' },
];

export const SYSTEM_DESKTOP_ICON_IDS: ReadonlySet<string> = new Set(
  BASE_DESKTOP_ICONS.map((icon) => icon.id),
);

function getDesktopGridMetrics(): { vw: number; vh: number; maxRows: number } {
  const vw =
    typeof window !== 'undefined' ? (window.visualViewport?.width ?? window.innerWidth) : 1280;
  const taskbarH = vw <= 640 ? 42 : 36;
  const vh =
    typeof window !== 'undefined'
      ? Math.max(240, (window.visualViewport?.height ?? window.innerHeight) - taskbarH)
      : 720;
  const maxRows = Math.max(1, Math.floor((vh - DESKTOP_GRID_PAD - 4) / DESKTOP_CELL_H));
  return { vw, vh, maxRows };
}

function buildDefaultDesktopIcons(): DesktopIconConfig[] {
  const { maxRows } = getDesktopGridMetrics();
  return BASE_DESKTOP_ICONS.map((icon, index) => {
    const col = Math.floor(index / maxRows);
    const row = index % maxRows;
    return {
      ...icon,
      x: DESKTOP_GRID_PAD + col * DESKTOP_CELL_W,
      y: DESKTOP_GRID_PAD + row * DESKTOP_CELL_H,
    };
  });
}

function createDefaultSharedState(): SharedRoomState {
  return {
    wallpaper: { ...DEFAULT_WALLPAPER_CONFIG },
    windows: [],
    desktopIcons: buildDefaultDesktopIcons(),
    desktopFiles: [],
  };
}

function getRoomFromUrl(): string | null {
  try {
    const params = new URLSearchParams(window.location.search);
    const raw = params.get('room');
    if (!raw) return null;
    const clean = sanitizeRoomCode(raw);
    return clean || null;
  } catch {
    return null;
  }
}

function syncRoomToUrl(roomCode: string): void {
  try {
    const url = new URL(window.location.href);
    url.searchParams.set('room', roomCode);
    window.history.replaceState({}, '', url.toString());
  } catch {
    // Ignore history API errors
  }
}

function generateId(prefix: string): string {
  if (typeof crypto !== 'undefined' && typeof crypto.randomUUID === 'function') {
    return `${prefix}-${crypto.randomUUID().slice(0, 12)}`;
  }
  return `${prefix}-${Date.now().toString(36)}-${Math.random().toString(36).slice(2, 8)}`;
}

function findFreeDesktopCell(existingIcons: readonly DesktopIconConfig[]): { x: number; y: number } {
  const { vw, vh, maxRows } = getDesktopGridMetrics();
  const maxCols = Math.max(2, Math.floor((vw - 20) / DESKTOP_CELL_W));

  for (let col = 0; col < maxCols + 4; col += 1) {
    for (let row = 0; row < maxRows; row += 1) {
      const cx = DESKTOP_GRID_PAD + col * DESKTOP_CELL_W;
      const cy = DESKTOP_GRID_PAD + row * DESKTOP_CELL_H;
      const occupied = existingIcons.some(
        (icon) => Math.abs(icon.x - cx) < 56 && Math.abs(icon.y - cy) < 56,
      );
      if (!occupied) {
        return {
          x: Math.min(Math.max(8, cx), Math.max(8, vw - 82)),
          y: Math.min(Math.max(8, cy), Math.max(8, vh - 82)),
        };
      }
    }
  }

  return { x: DESKTOP_GRID_PAD + DESKTOP_CELL_W, y: DESKTOP_GRID_PAD };
}

function triggerBrowserDownload(filename: string, content: string, mimeType: string): void {
  if (typeof document === 'undefined') return;
  const blob = new Blob([content], { type: mimeType });
  const url = URL.createObjectURL(blob);
  const link = document.createElement('a');
  link.href = url;
  link.download = filename;
  document.body.appendChild(link);
  link.click();
  document.body.removeChild(link);
  window.setTimeout(() => URL.revokeObjectURL(url), 1000);
}

function loadInitialLocalState(): {
  profile: UserProfile;
  hasLoggedIn: boolean;
  invitedRoom: string | null;
} {
  const urlRoom = getRoomFromUrl();
  let sessionActive = false;
  try {
    sessionActive = sessionStorage.getItem(SESSION_ACTIVE_KEY) === '1';
  } catch {
    sessionActive = false;
  }

  if (sessionActive) {
    try {
      const rawSession = sessionStorage.getItem(SESSION_PROFILE_KEY);
      if (rawSession) {
        const parsedSession = JSON.parse(rawSession) as Partial<StoredLocalProfile>;
        const tabProfile = parsedSession.profile;
        if (tabProfile?.nickname?.trim()) {
          const roomCode =
            urlRoom || sanitizeRoomCode(tabProfile.roomCode || '') || generateRoomCode();
          return {
            invitedRoom: urlRoom,
            hasLoggedIn: true,
            profile: {
              id: tabProfile.id || generateId('user'),
              nickname: sanitizeNickname(tabProfile.nickname),
              roomCode,
              cursor: sanitizeCursorConfig(tabProfile.cursor),
            },
          };
        }
      }
    } catch {
      // Fall back to localStorage below
    }
  }

  try {
    const raw = localStorage.getItem(LOCAL_PROFILE_KEY);
    if (raw) {
      const parsed = JSON.parse(raw) as Partial<StoredLocalProfile>;
      const savedProfile = parsed.profile;
      const roomCode = urlRoom || sanitizeRoomCode(savedProfile?.roomCode || '') || generateRoomCode();
      return {
        invitedRoom: urlRoom,
        hasLoggedIn: Boolean(sessionActive && savedProfile?.nickname?.trim()),
        profile: {
          id: generateId('user'),
          nickname: savedProfile?.nickname ? sanitizeNickname(savedProfile.nickname, '') : '',
          roomCode,
          cursor: sanitizeCursorConfig(savedProfile?.cursor),
        },
      };
    }
  } catch {
    // Fall back to fresh profile
  }

  return {
    invitedRoom: urlRoom,
    hasLoggedIn: false,
    profile: {
      id: generateId('user'),
      nickname: '',
      roomCode: urlRoom || generateRoomCode(),
      cursor: { ...DEFAULT_CURSOR_CONFIG },
    },
  };
}

function computeNextZIndex(shared: WindowConfig[], local: WindowConfig[]): number {
  let maxZ = 10;
  for (const w of shared) {
    if (w.zIndex > maxZ) maxZ = w.zIndex;
  }
  for (const w of local) {
    if (w.zIndex > maxZ) maxZ = w.zIndex;
  }
  return Math.min(MAX_SHARED_ZINDEX, maxZ + 1);
}

interface OSContextValue {
  userProfile: UserProfile;
  hasLoggedIn: boolean;
  invitedRoom: string | null;
  showSharePopup: boolean;
  connectionStatus: ConnectionStatus;
  isRoomSynced: boolean;
  remoteUsers: RemotePresence[];
  ydoc: Y.Doc | null;
  awareness: WebsocketProvider['awareness'] | null;
  localWindows: WindowConfig[];
  wallpaper: WallpaperConfig;
  sharedWindows: WindowConfig[];
  desktopIcons: DesktopIconConfig[];
  desktopFiles: DesktopFileRecord[];
  windows: WindowConfig[];
  activeWindowId: string | null;
  openApp: (appId: AppId, options?: OpenAppOptions) => void;
  updateWindowMeta: (
    windowId: string,
    meta: { title?: string; fileId?: string | null },
  ) => void;
  closeWindow: (windowId: string) => void;
  closeAllWindows: () => void;
  closeWindowsByApp: (appId: AppId) => void;
  minimizeAllWindows: () => void;
  restoreAllWindows: () => void;
  focusWindow: (windowId: string) => void;
  minimizeWindow: (windowId: string) => void;
  toggleMaximizeWindow: (windowId: string) => void;
  toggleTaskbarWindow: (windowId: string) => void;
  moveWindow: (windowId: string, x: number, y: number) => void;
  resizeWindow: (windowId: string, x: number, y: number, width: number, height: number) => void;
  setWallpaper: (config: WallpaperConfig) => void;
  setCursorConfig: (config: CursorConfig) => void;
  updateLocalPointer: (x: number, y: number, visible: boolean) => void;
  updateLocalSelection: (marquee: MarqueeBox | null, selectedIconIds: string[]) => void;
  updateSession: (
    nickname: string,
    roomCode: string,
    options?: { openSharePopup?: boolean },
  ) => void;
  dismissSharePopup: () => void;
  logoutToLoginScreen: () => void;
  arrangeDesktopIcons: () => void;
  moveDesktopIcon: (iconId: string, x: number, y: number) => void;
  moveDesktopIcons: (updates: Record<string, { x: number; y: number }>) => void;
  saveDesktopFile: (params: SaveDesktopFileParams) => DesktopFileRecord | null;
  updateDesktopFileRecordContent: (fileId: string, content: string) => void;
  renameDesktopFile: (fileId: string, newName: string) => DesktopFileRecord | null;
  deleteDesktopFile: (fileId: string) => void;
  openDesktopFile: (fileId: string) => void;
  downloadDesktopFile: (fileId: string) => void;
  resetSession: () => void;
}

function areLowFreqRemoteUsersEqual(
  prev: readonly RemotePresence[],
  next: readonly RemotePresence[],
): boolean {
  if (prev.length !== next.length) return false;
  for (let i = 0; i < prev.length; i += 1) {
    const a = prev[i];
    const b = next[i];
    if (
      a.clientId !== b.clientId ||
      a.userId !== b.userId ||
      a.nickname !== b.nickname ||
      a.cursor.preset !== b.cursor.preset ||
      a.cursor.fillColor !== b.cursor.fillColor ||
      a.cursor.strokeColor !== b.cursor.strokeColor ||
      a.cursor.size !== b.cursor.size ||
      a.cursor.trail !== b.cursor.trail ||
      a.cursor.trailIntensity !== b.cursor.trailIntensity ||
      a.cursor.customImageUrl !== b.cursor.customImageUrl
    ) {
      return false;
    }
    if ((a.marquee === null) !== (b.marquee === null)) return false;
    if (
      a.marquee &&
      b.marquee &&
      (a.marquee.left !== b.marquee.left ||
        a.marquee.top !== b.marquee.top ||
        a.marquee.width !== b.marquee.width ||
        a.marquee.height !== b.marquee.height)
    ) {
      return false;
    }
    if (a.selectedIconIds.length !== b.selectedIconIds.length) return false;
    for (let j = 0; j < a.selectedIconIds.length; j += 1) {
      if (a.selectedIconIds[j] !== b.selectedIconIds[j]) return false;
    }
  }
  return true;
}

const OSContext = createContext<OSContextValue | null>(null);
const RemoteCursorsContext = createContext<RemotePresence[]>([]);

export const OSProvider: React.FC<{ children: React.ReactNode }> = ({ children }) => {
  const initialLocal = useMemo(() => loadInitialLocalState(), []);
  const [userProfile, setUserProfile] = useState<UserProfile>(initialLocal.profile);
  const [hasLoggedIn, setHasLoggedIn] = useState<boolean>(initialLocal.hasLoggedIn);
  const [showSharePopup, setShowSharePopup] = useState<boolean>(false);
  const [localWindows, setLocalWindows] = useState<WindowConfig[]>([]);
  const [sharedState, setSharedState] = useState<SharedRoomState>(() => createDefaultSharedState());

  const [connectionStatus, setConnectionStatus] = useState<ConnectionStatus>('offline');
  const [isRoomSynced, setIsRoomSynced] = useState<boolean>(false);
  const [remoteUsers, setRemoteUsers] = useState<RemotePresence[]>([]);
  const [remoteCursors, setRemoteCursors] = useState<RemotePresence[]>([]);
  const [ydoc, setYdoc] = useState<Y.Doc | null>(null);
  const [awareness, setAwareness] = useState<WebsocketProvider['awareness'] | null>(null);

  const syncRef = useRef<RoomSyncSession | null>(null);
  const userProfileRef = useRef<UserProfile>(userProfile);
  userProfileRef.current = userProfile;
  const sharedStateRef = useRef<SharedRoomState>(sharedState);
  sharedStateRef.current = sharedState;
  const localWindowsRef = useRef<WindowConfig[]>(localWindows);
  localWindowsRef.current = localWindows;
  const cascadeCounterRef = useRef<number>(0);
  const sharedWindowOpenTimesRef = useRef<number[]>([]);

  useEffect(() => {
    if (hasLoggedIn) {
      syncRoomToUrl(userProfile.roomCode);
    }
  }, [hasLoggedIn, userProfile.roomCode]);

  useEffect(() => {
    try {
      const payload: StoredLocalProfile = { profile: userProfile };
      const serialized = JSON.stringify(payload);
      localStorage.setItem(LOCAL_PROFILE_KEY, serialized);
      sessionStorage.setItem(SESSION_PROFILE_KEY, serialized);
    } catch {
      // Ignore storage quota errors
    }
  }, [userProfile]);

  useEffect(() => {
    try {
      if (hasLoggedIn) {
        sessionStorage.setItem(SESSION_ACTIVE_KEY, '1');
      } else {
        sessionStorage.removeItem(SESSION_ACTIVE_KEY);
      }
    } catch {
      // Ignore sessionStorage errors
    }
  }, [hasLoggedIn]);

  // Manage live Yjs + WebSocket connection per room (only when logged in)
  useEffect(() => {
    if (!hasLoggedIn) {
      if (syncRef.current) {
        syncRef.current.destroy();
        syncRef.current = null;
      }
      setConnectionStatus('offline');
      setIsRoomSynced(false);
      setRemoteUsers([]);
      setRemoteCursors([]);
      setYdoc(null);
      setAwareness(null);
      return;
    }

    const roomCode = userProfile.roomCode;
    const currentProfile = userProfileRef.current;

    setSharedState(createDefaultSharedState());
    setRemoteUsers([]);
    setRemoteCursors([]);
    setIsRoomSynced(false);

    const defaultIconsNow = buildDefaultDesktopIcons();

    const session = new RoomSyncSession(
      roomCode,
      {
        userId: currentProfile.id,
        nickname: currentProfile.nickname || 'Visitante98',
        cursor: currentProfile.cursor,
      },
      defaultIconsNow,
      {
        onStatusChange: (status) => {
          setConnectionStatus(status);
        },
        onSynced: (synced) => {
          setIsRoomSynced(synced);
          if (synced) {
            session.ensureDefaultDesktopIcons(defaultIconsNow);
          }
        },
        onWallpaperChange: (nextWallpaper) => {
          setSharedState((prev) => ({
            ...prev,
            wallpaper: nextWallpaper,
          }));
        },
        onWindowsChange: (nextWindows, isLocalMoveOrigin) => {
          if (isLocalMoveOrigin) return;
          setSharedState((prev) => ({
            ...prev,
            windows: nextWindows,
          }));
        },
        onIconsChange: (nextIcons, isLocalMoveOrigin) => {
          if (isLocalMoveOrigin || nextIcons.length === 0) return;
          setSharedState((prev) => ({
            ...prev,
            desktopIcons: nextIcons,
          }));
        },
        onFilesChange: (nextFiles) => {
          setSharedState((prev) => ({
            ...prev,
            desktopFiles: nextFiles,
          }));
        },
        onRemoteUsersChange: (users) => {
          setRemoteCursors(users);
          setRemoteUsers((prev) => (areLowFreqRemoteUsersEqual(prev, users) ? prev : users));
        },
      },
    );

    syncRef.current = session;
    setYdoc(session.doc);
    setAwareness(session.provider.awareness);

    return () => {
      session.destroy();
      if (syncRef.current === session) {
        syncRef.current = null;
      }
      setYdoc(null);
      setAwareness(null);
      setIsRoomSynced(false);
      setRemoteUsers([]);
      setRemoteCursors([]);
    };
  }, [hasLoggedIn, userProfile.roomCode]);

  useEffect(() => {
    if (!hasLoggedIn || !syncRef.current) return;
    syncRef.current.setLocalProfile({
      userId: userProfile.id,
      nickname: userProfile.nickname || 'Visitante98',
      cursor: userProfile.cursor,
    });
  }, [hasLoggedIn, userProfile.id, userProfile.nickname, userProfile.cursor]);

  const windows = useMemo(
    () => [...sharedState.windows, ...localWindows],
    [sharedState.windows, localWindows],
  );

  const activeWindowId = useMemo(() => {
    let top: WindowConfig | null = null;
    for (const w of windows) {
      if (!w.minimized && (!top || w.zIndex > top.zIndex)) {
        top = w;
      }
    }
    return top ? top.id : null;
  }, [windows]);

  const openApp = useCallback((appId: AppId, options?: OpenAppOptions) => {
    const def = getAppDefinition(appId);
    if (!def) return;

    // Action-only apps (e.g., Post-it creates a sticky note directly on the Desktop)
    if (appId === 'postit') {
      createPostIt(syncRef.current?.doc ?? null, {
        author: userProfileRef.current.nickname,
      });
      return;
    }
    if (def.actionOnly) return;

    const currentShared = sharedStateRef.current.windows;
    const currentLocal = localWindowsRef.current;
    const allWindows = [...currentShared, ...currentLocal];
    const nextZ = computeNextZIndex(currentShared, currentLocal);

    const focusExistingWindow = (existing: WindowConfig) => {
      const focused: WindowConfig = {
        ...existing,
        minimized: false,
        zIndex: nextZ,
        ...(options?.initialTitle ? { title: options.initialTitle } : undefined),
      };
      if (existing.scope === 'shared') {
        if (syncRef.current) {
          syncRef.current.setSharedWindowImmediate(focused);
        } else {
          setSharedState((prev) => ({
            ...prev,
            windows: prev.windows.map((w) => (w.id === existing.id ? focused : w)),
          }));
        }
      } else {
        setLocalWindows((prev) => prev.map((w) => (w.id === existing.id ? focused : w)));
      }
    };

    // If opening a specific virtual file, focus its existing window if already open
    if (options?.fileId) {
      const existingForFile = allWindows.find(
        (w) => w.appId === appId && w.fileId === options.fileId,
      );
      if (existingForFile) {
        focusExistingWindow(existingForFile);
        return;
      }
    } else if (def.singleton) {
      const existing = allWindows.find((w) => w.appId === appId);
      if (existing) {
        focusExistingWindow(existing);
        return;
      }
    }

    if (def.scope === 'shared') {
      if (currentShared.length >= MAX_SHARED_WINDOWS) {
        emitWinboosToast(
          `Limite de ${MAX_SHARED_WINDOWS} janelas compartilhadas atingido. Feche algumas janelas.`,
        );
        return;
      }

      const now = Date.now();
      const recentOpens = sharedWindowOpenTimesRef.current.filter(
        (ts) => now - ts < SHARED_WINDOW_BURST_WINDOW_MS,
      );
      if (recentOpens.length >= SHARED_WINDOW_BURST_LIMIT) {
        sharedWindowOpenTimesRef.current = recentOpens;
        emitWinboosToast(
          'Muitas janelas abertas rápido demais! Aguarde alguns segundos antes de abrir mais.',
        );
        return;
      }
      recentOpens.push(now);
      sharedWindowOpenTimesRef.current = recentOpens;
    }

    const vw =
      typeof window !== 'undefined' ? (window.visualViewport?.width ?? window.innerWidth) : 1280;
    const isCompact = vw <= 640;
    const taskbarH = isCompact ? 36 : 30;
    const vh =
      typeof window !== 'undefined'
        ? Math.max(220, (window.visualViewport?.height ?? window.innerHeight) - taskbarH)
        : 720;

    const width = isCompact
      ? Math.max(240, Math.min(def.defaultWidth, Math.round(vw - 12)))
      : Math.min(def.defaultWidth, Math.max(def.minWidth, Math.round(vw - 24)));
    const height = isCompact
      ? Math.max(200, Math.min(def.defaultHeight, Math.round(vh - 12)))
      : Math.min(def.defaultHeight, Math.max(def.minHeight, Math.round(vh - 24)));

    let x: number;
    let y: number;
    if (options?.centered || isCompact) {
      x = Math.max(6, Math.round((vw - width) / 2));
      y = Math.max(6, Math.round((vh - height) / 2));
    } else {
      const step = cascadeCounterRef.current % 7;
      cascadeCounterRef.current += 1;
      x = Math.min(Math.max(16, 110 + step * 28), Math.max(16, vw - width - 16));
      y = Math.min(Math.max(16, 44 + step * 26), Math.max(16, vh - height - 16));
    }

    const defaultTitle =
      def.id === 'notepad' && !options?.fileId ? 'Sem título - Bloco de Notas' : def.title;

    const newWin: WindowConfig = {
      id: `${appId}-${Date.now()}-${Math.random().toString(36).slice(2, 6)}`,
      appId: def.id,
      title: options?.initialTitle || defaultTitle,
      icon: def.icon,
      scope: def.scope,
      ...(options?.fileId ? { fileId: options.fileId } : undefined),
      x,
      y,
      width,
      height,
      minWidth: def.minWidth,
      minHeight: def.minHeight,
      zIndex: nextZ,
      minimized: false,
      maximized: false,
      resizable: def.resizable,
    };

    if (def.scope === 'shared') {
      if (syncRef.current) {
        syncRef.current.setSharedWindowImmediate(newWin);
      } else {
        setSharedState((prev) => ({
          ...prev,
          windows: [...prev.windows, newWin],
        }));
      }
    } else {
      setLocalWindows((prev) => [...prev, newWin]);
    }
  }, []);

  const updateWindow = useCallback(
    (
      windowId: string,
      updater: (win: WindowConfig, nextZ: number) => WindowConfig,
      options?: { throttleShared?: boolean },
    ) => {
      const currentShared = sharedStateRef.current.windows;
      const currentLocal = localWindowsRef.current;
      const nextZ = computeNextZIndex(currentShared, currentLocal);
      const sharedTarget = currentShared.find((w) => w.id === windowId);

      if (sharedTarget) {
        const nextWin = updater(sharedTarget, nextZ);
        if (options?.throttleShared) {
          setSharedState((prev) => ({
            ...prev,
            windows: prev.windows.map((w) => (w.id === windowId ? nextWin : w)),
          }));
          syncRef.current?.setSharedWindowThrottled(nextWin);
        } else if (syncRef.current) {
          syncRef.current.setSharedWindowImmediate(nextWin);
        } else {
          setSharedState((prev) => ({
            ...prev,
            windows: prev.windows.map((w) => (w.id === windowId ? nextWin : w)),
          }));
        }
      } else {
        setLocalWindows((prev) =>
          prev.map((w) => (w.id === windowId ? updater(w, nextZ) : w)),
        );
      }
    },
    [],
  );

  const updateWindowMeta = useCallback(
    (windowId: string, meta: { title?: string; fileId?: string | null }) => {
      updateWindow(windowId, (w) => {
        const next: WindowConfig = {
          ...w,
          ...(meta.title !== undefined ? { title: meta.title } : undefined),
        };
        if (meta.fileId === null) {
          delete next.fileId;
        } else if (meta.fileId !== undefined) {
          next.fileId = meta.fileId;
        }
        return next;
      });
    },
    [updateWindow],
  );

  const closeWindow = useCallback((windowId: string) => {
    const isShared = sharedStateRef.current.windows.some((w) => w.id === windowId);
    if (isShared) {
      if (syncRef.current) {
        syncRef.current.deleteSharedWindow(windowId);
      } else {
        setSharedState((prev) => ({
          ...prev,
          windows: prev.windows.filter((w) => w.id !== windowId),
        }));
      }
      return;
    }
    setLocalWindows((prev) => prev.filter((w) => w.id !== windowId));
  }, []);

  const closeAllWindows = useCallback(() => {
    const sharedIds = sharedStateRef.current.windows.map((w) => w.id);
    if (sharedIds.length > 0) {
      if (syncRef.current) {
        syncRef.current.deleteSharedWindows(sharedIds);
      } else {
        setSharedState((prev) => ({ ...prev, windows: [] }));
      }
    }
    setLocalWindows([]);
  }, []);

  const closeWindowsByApp = useCallback((appId: AppId) => {
    const matchingSharedIds = sharedStateRef.current.windows
      .filter((w) => w.appId === appId)
      .map((w) => w.id);
    if (matchingSharedIds.length > 0) {
      if (syncRef.current) {
        syncRef.current.deleteSharedWindows(matchingSharedIds);
      } else {
        const removeSet = new Set(matchingSharedIds);
        setSharedState((prev) => ({
          ...prev,
          windows: prev.windows.filter((w) => !removeSet.has(w.id)),
        }));
      }
    }
    setLocalWindows((prev) => prev.filter((w) => w.appId !== appId));
  }, []);

  const minimizeAllWindows = useCallback(() => {
    if (syncRef.current) {
      syncRef.current.setAllSharedWindowsMinimized(true);
    } else {
      setSharedState((prev) => ({
        ...prev,
        windows: prev.windows.map((w) => ({ ...w, minimized: true })),
      }));
    }
    setLocalWindows((prev) => prev.map((w) => ({ ...w, minimized: true })));
  }, []);

  const restoreAllWindows = useCallback(() => {
    if (syncRef.current) {
      syncRef.current.setAllSharedWindowsMinimized(false);
    } else {
      setSharedState((prev) => ({
        ...prev,
        windows: prev.windows.map((w) => ({ ...w, minimized: false })),
      }));
    }
    setLocalWindows((prev) => prev.map((w) => ({ ...w, minimized: false })));
  }, []);

  const focusWindow = useCallback(
    (windowId: string) => {
      const currentShared = sharedStateRef.current.windows;
      const currentLocal = localWindowsRef.current;
      const all = [...currentShared, ...currentLocal];
      const target = all.find((w) => w.id === windowId);
      if (!target) return;

      const isAlreadyTop =
        !target.minimized &&
        all.every((w) => w.id === windowId || w.minimized || w.zIndex < target.zIndex);
      if (isAlreadyTop) return;

      updateWindow(windowId, (w, nextZ) => ({ ...w, minimized: false, zIndex: nextZ }));
    },
    [updateWindow],
  );

  const minimizeWindow = useCallback(
    (windowId: string) => {
      updateWindow(windowId, (w) => ({ ...w, minimized: true }));
    },
    [updateWindow],
  );

  const toggleMaximizeWindow = useCallback(
    (windowId: string) => {
      updateWindow(windowId, (w, nextZ) =>
        w.resizable ? { ...w, maximized: !w.maximized, zIndex: nextZ } : w,
      );
    },
    [updateWindow],
  );

  const toggleTaskbarWindow = useCallback(
    (windowId: string) => {
      const target = windows.find((w) => w.id === windowId);
      if (!target) return;
      if (!target.minimized && activeWindowId === windowId) {
        minimizeWindow(windowId);
      } else {
        focusWindow(windowId);
      }
    },
    [windows, activeWindowId, minimizeWindow, focusWindow],
  );

  const moveWindow = useCallback(
    (windowId: string, x: number, y: number) => {
      updateWindow(windowId, (w) => ({ ...w, x, y }), { throttleShared: true });
    },
    [updateWindow],
  );

  const resizeWindow = useCallback(
    (windowId: string, x: number, y: number, width: number, height: number) => {
      updateWindow(windowId, (w) => ({ ...w, x, y, width, height }), {
        throttleShared: true,
      });
    },
    [updateWindow],
  );

  const setWallpaper = useCallback((rawConfig: WallpaperConfig) => {
    const config = sanitizeWallpaperConfig(rawConfig);
    if (syncRef.current) {
      syncRef.current.setWallpaper(config);
    } else {
      setSharedState((prev) => ({
        ...prev,
        wallpaper: { ...config },
      }));
    }
  }, []);

  const setCursorConfig = useCallback((rawConfig: CursorConfig) => {
    const config = sanitizeCursorConfig(rawConfig);
    setUserProfile((prev) => ({
      ...prev,
      cursor: { ...config },
    }));
  }, []);

  const updateLocalPointer = useCallback((x: number, y: number, visible: boolean) => {
    syncRef.current?.updateLocalPointer(x, y, visible);
  }, []);

  const updateLocalSelection = useCallback(
    (marquee: MarqueeBox | null, selectedIconIds: string[]) => {
      syncRef.current?.updateLocalSelection(marquee, selectedIconIds);
    },
    [],
  );

  const updateSession = useCallback(
    (nickname: string, rawRoomCode: string, options?: { openSharePopup?: boolean }) => {
      const cleanRoom = sanitizeRoomCode(rawRoomCode) || generateRoomCode();
      const cleanNick = sanitizeNickname(nickname);

      setUserProfile((prev) => ({
        ...prev,
        nickname: cleanNick,
        roomCode: cleanRoom,
      }));
      setHasLoggedIn(true);

      if (options?.openSharePopup) {
        setShowSharePopup(true);
      }
    },
    [],
  );

  const dismissSharePopup = useCallback(() => {
    setShowSharePopup(false);
  }, []);

  const logoutToLoginScreen = useCallback(() => {
    setShowSharePopup(false);
    setLocalWindows([]);
    setHasLoggedIn(false);
  }, []);

  const arrangeDesktopIcons = useCallback(() => {
    const { maxRows } = getDesktopGridMetrics();

    const arranged = sharedStateRef.current.desktopIcons.map((icon, index) => {
      const col = Math.floor(index / maxRows);
      const row = index % maxRows;
      return {
        ...icon,
        x: DESKTOP_GRID_PAD + col * DESKTOP_CELL_W,
        y: DESKTOP_GRID_PAD + row * DESKTOP_CELL_H,
      };
    });

    if (syncRef.current) {
      syncRef.current.replaceDesktopIcons(arranged);
    } else {
      setSharedState((prev) => ({
        ...prev,
        desktopIcons: arranged,
      }));
    }
  }, []);

  const moveDesktopIcon = useCallback((iconId: string, x: number, y: number) => {
    const updates = { [iconId]: { x, y } };
    setSharedState((prev) => ({
      ...prev,
      desktopIcons: prev.desktopIcons.map((icon) =>
        icon.id === iconId ? { ...icon, x, y } : icon,
      ),
    }));
    syncRef.current?.moveDesktopIconsThrottled(updates);
  }, []);

  const moveDesktopIcons = useCallback((updates: Record<string, { x: number; y: number }>) => {
    setSharedState((prev) => ({
      ...prev,
      desktopIcons: prev.desktopIcons.map((icon) =>
        updates[icon.id] ? { ...icon, x: updates[icon.id].x, y: updates[icon.id].y } : icon,
      ),
    }));
    syncRef.current?.moveDesktopIconsThrottled(updates);
  }, []);

  const saveDesktopFile = useCallback((params: SaveDesktopFileParams): DesktopFileRecord | null => {
    const currentFiles = sharedStateRef.current.desktopFiles;
    const currentIcons = sharedStateRef.current.desktopIcons;
    const author = sanitizeNickname(userProfileRef.current.nickname);
    const safeName = sanitizeFileName(params.name, params.kind);
    const now = Date.now();

    // Update existing file by id, or overwrite if a file with exact same name & kind already exists
    const existing =
      (params.id ? currentFiles.find((f) => f.id === params.id) : undefined) ??
      currentFiles.find(
        (f) => f.kind === params.kind && f.name.toLowerCase() === safeName.toLowerCase(),
      );

    if (!existing && currentFiles.length >= MAX_DESKTOP_FILES) {
      return null;
    }

    const fileId = existing ? existing.id : generateId('file');
    const record = sanitizeDesktopFile({
      id: fileId,
      name: safeName,
      kind: params.kind,
      content: params.content,
      createdBy: existing ? existing.createdBy : author,
      updatedBy: author,
      createdAt: existing ? existing.createdAt : now,
      updatedAt: now,
    });
    if (!record) return null;

    const hasIcon = currentIcons.some((icon) => icon.fileId === fileId);
    let newIcon: DesktopIconConfig | undefined;
    if (!hasIcon) {
      const pos = findFreeDesktopCell(currentIcons);
      newIcon = {
        id: `icon-${fileId}`,
        appId: record.kind === 'text' ? 'notepad' : 'image-viewer',
        label: record.name,
        icon: record.kind === 'gif' ? 'file-gif' : record.kind === 'image' ? 'file-png' : 'file-txt',
        scope: 'shared',
        fileId: record.id,
        x: pos.x,
        y: pos.y,
      };
    }

    if (syncRef.current) {
      return syncRef.current.saveDesktopFile(record, newIcon, { syncTextDoc: true });
    }

    setSharedState((prev) => ({
      ...prev,
      desktopFiles: existing
        ? prev.desktopFiles.map((f) => (f.id === fileId ? record : f))
        : [...prev.desktopFiles, record],
      desktopIcons: newIcon
        ? [...prev.desktopIcons, newIcon]
        : prev.desktopIcons.map((icon) =>
            icon.fileId === fileId ? { ...icon, label: record.name } : icon,
          ),
    }));
    return record;
  }, []);

  const updateDesktopFileRecordContent = useCallback((fileId: string, content: string) => {
    const author = sanitizeNickname(userProfileRef.current.nickname);
    if (syncRef.current) {
      syncRef.current.updateDesktopFileContent(fileId, content, author);
      return;
    }
    setSharedState((prev) => ({
      ...prev,
      desktopFiles: prev.desktopFiles.map((f) =>
        f.id === fileId ? { ...f, content, updatedBy: author, updatedAt: Date.now() } : f,
      ),
    }));
  }, []);

  const renameDesktopFile = useCallback(
    (fileId: string, newName: string): DesktopFileRecord | null => {
      const author = sanitizeNickname(userProfileRef.current.nickname);
      if (syncRef.current) {
        return syncRef.current.renameDesktopFile(fileId, newName, author);
      }
      const existing = sharedStateRef.current.desktopFiles.find((f) => f.id === fileId);
      if (!existing) return null;
      const safeName = sanitizeFileName(newName, existing.kind);
      const updated: DesktopFileRecord = {
        ...existing,
        name: safeName,
        updatedBy: author,
        updatedAt: Date.now(),
      };
      setSharedState((prev) => ({
        ...prev,
        desktopFiles: prev.desktopFiles.map((f) => (f.id === fileId ? updated : f)),
        desktopIcons: prev.desktopIcons.map((icon) =>
          icon.fileId === fileId ? { ...icon, label: safeName } : icon,
        ),
      }));
      return updated;
    },
    [],
  );

  const deleteDesktopFile = useCallback((fileId: string) => {
    if (syncRef.current) {
      syncRef.current.deleteDesktopFile(fileId);
      return;
    }
    setSharedState((prev) => ({
      ...prev,
      desktopFiles: prev.desktopFiles.filter((f) => f.id !== fileId),
      desktopIcons: prev.desktopIcons.filter((icon) => icon.fileId !== fileId),
    }));
  }, []);

  const openDesktopFile = useCallback(
    (fileId: string) => {
      const file = sharedStateRef.current.desktopFiles.find((f) => f.id === fileId);
      if (!file) return;
      if (file.kind === 'text') {
        openApp('notepad', {
          fileId: file.id,
          initialTitle: `${file.name} - Bloco de Notas`,
        });
        return;
      }
      if (file.kind === 'image' || file.kind === 'gif') {
        openApp('image-viewer', {
          fileId: file.id,
          initialTitle: `${file.name} - Visualizador de Imagens`,
        });
      }
    },
    [openApp],
  );

  const downloadDesktopFile = useCallback((fileId: string) => {
    const file = sharedStateRef.current.desktopFiles.find((f) => f.id === fileId);
    if (!file) return;

    const safeFileName = sanitizeFileName(file.name, file.kind);

    if (file.kind === 'text') {
      const doc = syncRef.current?.doc;
      const liveText = doc
        ? doc.getText(getFileTextDocKey(file.id)).toString().slice(0, MAX_TEXT_FILE_CHARS)
        : '';
      const textContent = (
        liveText.length > 0 || file.content.length === 0 ? liveText : file.content
      ).slice(0, MAX_TEXT_FILE_CHARS);
      triggerBrowserDownload(safeFileName, textContent, 'text/plain;charset=utf-8');
      return;
    }

    if (file.kind === 'image' || file.kind === 'gif') {
      const safeImage = sanitizeImageUrl(file.content);
      const expectedPrefix =
        file.kind === 'gif' ? 'data:image/gif;base64,' : 'data:image/png;base64,';
      if (!safeImage || !safeImage.startsWith(expectedPrefix)) return;
      const link = document.createElement('a');
      link.href = safeImage;
      link.download = safeFileName;
      document.body.appendChild(link);
      link.click();
      document.body.removeChild(link);
    }
  }, []);

  const resetSession = useCallback(() => {
    if (syncRef.current) {
      syncRef.current.resetRoom(buildDefaultDesktopIcons());
    } else {
      setSharedState(createDefaultSharedState());
    }
    setLocalWindows([]);
    setUserProfile((prev) => ({
      ...prev,
      cursor: { ...DEFAULT_CURSOR_CONFIG },
    }));
  }, []);

  const value = useMemo<OSContextValue>(
    () => ({
      userProfile,
      hasLoggedIn,
      invitedRoom: initialLocal.invitedRoom,
      showSharePopup,
      connectionStatus,
      isRoomSynced,
      remoteUsers,
      ydoc,
      awareness,
      localWindows,
      wallpaper: sharedState.wallpaper,
      sharedWindows: sharedState.windows,
      desktopIcons: sharedState.desktopIcons,
      desktopFiles: sharedState.desktopFiles,
      windows,
      activeWindowId,
      openApp,
      updateWindowMeta,
      closeWindow,
      closeAllWindows,
      closeWindowsByApp,
      minimizeAllWindows,
      restoreAllWindows,
      focusWindow,
      minimizeWindow,
      toggleMaximizeWindow,
      toggleTaskbarWindow,
      moveWindow,
      resizeWindow,
      setWallpaper,
      setCursorConfig,
      updateLocalPointer,
      updateLocalSelection,
      updateSession,
      dismissSharePopup,
      logoutToLoginScreen,
      arrangeDesktopIcons,
      moveDesktopIcon,
      moveDesktopIcons,
      saveDesktopFile,
      updateDesktopFileRecordContent,
      renameDesktopFile,
      deleteDesktopFile,
      openDesktopFile,
      downloadDesktopFile,
      resetSession,
    }),
    [
      userProfile,
      hasLoggedIn,
      initialLocal.invitedRoom,
      showSharePopup,
      connectionStatus,
      isRoomSynced,
      remoteUsers,
      ydoc,
      awareness,
      localWindows,
      sharedState,
      windows,
      activeWindowId,
      openApp,
      updateWindowMeta,
      closeWindow,
      closeAllWindows,
      closeWindowsByApp,
      minimizeAllWindows,
      restoreAllWindows,
      focusWindow,
      minimizeWindow,
      toggleMaximizeWindow,
      toggleTaskbarWindow,
      moveWindow,
      resizeWindow,
      setWallpaper,
      setCursorConfig,
      updateLocalPointer,
      updateLocalSelection,
      updateSession,
      dismissSharePopup,
      logoutToLoginScreen,
      arrangeDesktopIcons,
      moveDesktopIcon,
      moveDesktopIcons,
      saveDesktopFile,
      updateDesktopFileRecordContent,
      renameDesktopFile,
      deleteDesktopFile,
      openDesktopFile,
      downloadDesktopFile,
      resetSession,
    ],
  );

  return (
    <OSContext.Provider value={value}>
      <RemoteCursorsContext.Provider value={remoteCursors}>
        {children}
      </RemoteCursorsContext.Provider>
    </OSContext.Provider>
  );
};

export function useOS(): OSContextValue {
  const ctx = useContext(OSContext);
  if (!ctx) {
    throw new Error('useOS must be used within OSProvider');
  }
  return ctx;
}

export function useRemoteCursors(): RemotePresence[] {
  return useContext(RemoteCursorsContext);
}
