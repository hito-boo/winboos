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
import {
  DEFAULT_CURSOR_CONFIG,
  DEFAULT_WALLPAPER_CONFIG,
  MAX_SHARED_ZINDEX,
  generateRoomCode,
  sanitizeCursorConfig,
  sanitizeNickname,
  sanitizeRoomCode,
  sanitizeWallpaperConfig,
  type ConnectionStatus,
  type CursorConfig,
  type DesktopIconConfig,
  type MarqueeBox,
  type RemotePresence,
  type UserProfile,
  type WallpaperConfig,
  type WindowConfig,
} from '@winboos/shared';
import { getAppDefinition, type AppId } from '../apps/registry';
import { RoomSyncSession } from './sync';

const LOCAL_PROFILE_KEY = 'winboos:v1:local-profile';
const SESSION_ACTIVE_KEY = 'winboos:v1:session-active';
const SESSION_PROFILE_KEY = 'winboos:v1:session-profile';

interface SharedRoomState {
  wallpaper: WallpaperConfig;
  windows: WindowConfig[];
  desktopIcons: DesktopIconConfig[];
}

interface StoredLocalProfile {
  profile: UserProfile;
}

const DEFAULT_DESKTOP_ICONS: DesktopIconConfig[] = [
  { id: 'icon-about', appId: 'about', label: 'Meu Winboos', icon: 'computer', scope: 'local', x: 14, y: 14 },
  { id: 'icon-display', appId: 'display-properties', label: 'Vídeo', icon: 'display', scope: 'local', x: 14, y: 102 },
  { id: 'icon-cursor', appId: 'cursor-settings', label: 'Cursor', icon: 'mouse', scope: 'local', x: 14, y: 190 },
  { id: 'icon-logon', appId: 'logon', label: 'Sala / Logon', icon: 'logon', scope: 'local', x: 14, y: 278 },
  { id: 'icon-project-info', appId: 'project-info', label: 'Sobre', icon: 'info', scope: 'local', x: 14, y: 366 },
  { id: 'icon-room-board', appId: 'room-board', label: 'Mural da Sala', icon: 'board', scope: 'shared', x: 14, y: 454 },
];

function createDefaultSharedState(): SharedRoomState {
  return {
    wallpaper: { ...DEFAULT_WALLPAPER_CONFIG },
    windows: [],
    desktopIcons: DEFAULT_DESKTOP_ICONS.map((icon) => ({ ...icon })),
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

function generateUserId(): string {
  if (typeof crypto !== 'undefined' && typeof crypto.randomUUID === 'function') {
    return crypto.randomUUID();
  }
  return `user-${Math.random().toString(36).slice(2, 10)}`;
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

  // Prefer tab-isolated sessionStorage when reloading an active tab (F5)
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
              id: tabProfile.id || generateUserId(),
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
          id: generateUserId(),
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
      id: generateUserId(),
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
  scratchpadText: Y.Text | null;
  localWindows: WindowConfig[];
  wallpaper: WallpaperConfig;
  sharedWindows: WindowConfig[];
  desktopIcons: DesktopIconConfig[];
  windows: WindowConfig[];
  activeWindowId: string | null;
  openApp: (appId: AppId, options?: { centered?: boolean }) => void;
  closeWindow: (windowId: string) => void;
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
  resetSession: () => void;
}

const OSContext = createContext<OSContextValue | null>(null);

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
  const [scratchpadText, setScratchpadText] = useState<Y.Text | null>(null);

  const syncRef = useRef<RoomSyncSession | null>(null);
  const userProfileRef = useRef<UserProfile>(userProfile);
  userProfileRef.current = userProfile;
  const sharedStateRef = useRef<SharedRoomState>(sharedState);
  sharedStateRef.current = sharedState;
  const localWindowsRef = useRef<WindowConfig[]>(localWindows);
  localWindowsRef.current = localWindows;
  const cascadeCounterRef = useRef<number>(0);

  // Sync URL ?room=... once logged in
  useEffect(() => {
    if (hasLoggedIn) {
      syncRoomToUrl(userProfile.roomCode);
    }
  }, [hasLoggedIn, userProfile.roomCode]);

  // Persist local profile in localStorage (defaults for new tabs) and sessionStorage (per-tab isolation on F5)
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

  // Persist tab login flag in sessionStorage (survives F5, shows black login on new tab)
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
      setScratchpadText(null);
      return;
    }

    const roomCode = userProfile.roomCode;
    const currentProfile = userProfileRef.current;

    setSharedState(createDefaultSharedState());
    setRemoteUsers([]);
    setIsRoomSynced(false);

    const session = new RoomSyncSession(
      roomCode,
      {
        userId: currentProfile.id,
        nickname: currentProfile.nickname || 'Visitante98',
        cursor: currentProfile.cursor,
      },
      DEFAULT_DESKTOP_ICONS,
      {
        onStatusChange: (status) => {
          setConnectionStatus(status);
        },
        onSynced: (synced) => {
          setIsRoomSynced(synced);
          if (synced) {
            session.ensureDefaultDesktopIcons(DEFAULT_DESKTOP_ICONS);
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
        onRemoteUsersChange: (users) => {
          setRemoteUsers(users);
        },
      },
    );

    syncRef.current = session;
    setScratchpadText(session.scratchpadText);

    return () => {
      session.destroy();
      if (syncRef.current === session) {
        syncRef.current = null;
      }
      setScratchpadText(null);
      setIsRoomSynced(false);
      setRemoteUsers([]);
    };
  }, [hasLoggedIn, userProfile.roomCode]);

  // Propagate local nickname / cursor updates to Awareness immediately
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

  const openApp = useCallback((appId: AppId, options?: { centered?: boolean }) => {
    const def = getAppDefinition(appId);
    if (!def) return;

    const currentShared = sharedStateRef.current.windows;
    const currentLocal = localWindowsRef.current;
    const allWindows = [...currentShared, ...currentLocal];
    const nextZ = computeNextZIndex(currentShared, currentLocal);

    if (def.singleton) {
      const existing = allWindows.find((w) => w.appId === appId);
      if (existing) {
        const focused: WindowConfig = { ...existing, minimized: false, zIndex: nextZ };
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
        return;
      }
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

    const newWin: WindowConfig = {
      id: `${appId}-${Date.now()}-${Math.random().toString(36).slice(2, 6)}`,
      appId: def.id,
      title: def.title,
      icon: def.icon,
      scope: def.scope,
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
    const vw =
      typeof window !== 'undefined' ? (window.visualViewport?.width ?? window.innerWidth) : 1280;
    const taskbarH = vw <= 640 ? 42 : 36;
    const vh =
      typeof window !== 'undefined'
        ? (window.visualViewport?.height ?? window.innerHeight) - taskbarH
        : 700;
    const cellH = 88;
    const cellW = 86;
    const maxRows = Math.max(1, Math.floor((vh - 20) / cellH));

    const arranged = sharedStateRef.current.desktopIcons.map((icon, index) => {
      const col = Math.floor(index / maxRows);
      const row = index % maxRows;
      return {
        ...icon,
        x: 14 + col * cellW,
        y: 14 + row * cellH,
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

  const resetSession = useCallback(() => {
    if (syncRef.current) {
      syncRef.current.resetRoom(DEFAULT_DESKTOP_ICONS);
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
      scratchpadText,
      localWindows,
      wallpaper: sharedState.wallpaper,
      sharedWindows: sharedState.windows,
      desktopIcons: sharedState.desktopIcons,
      windows,
      activeWindowId,
      openApp,
      closeWindow,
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
      scratchpadText,
      localWindows,
      sharedState,
      windows,
      activeWindowId,
      openApp,
      closeWindow,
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
      resetSession,
    ],
  );

  return <OSContext.Provider value={value}>{children}</OSContext.Provider>;
};

export function useOS(): OSContextValue {
  const ctx = useContext(OSContext);
  if (!ctx) {
    throw new Error('useOS must be used within OSProvider');
  }
  return ctx;
}
