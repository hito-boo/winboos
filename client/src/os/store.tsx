import React, { createContext, useCallback, useContext, useEffect, useMemo, useRef, useState } from 'react';
import {
  DEFAULT_CURSOR_CONFIG,
  DEFAULT_WALLPAPER_CONFIG,
  generateRoomCode,
  sanitizeRoomCode,
  type CursorConfig,
  type DesktopIconConfig,
  type UserProfile,
  type WallpaperConfig,
  type WindowConfig,
} from '@winboos/shared';
import { getAppDefinition, type AppId } from '../apps/registry';

const LOCAL_PROFILE_KEY = 'winboos:v1:local-profile';
const SESSION_ACTIVE_KEY = 'winboos:v1:session-active';
const ROOM_STATE_PREFIX = 'winboos:v1:room:';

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
];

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
          id: savedProfile?.id || generateUserId(),
          nickname: savedProfile?.nickname || '',
          roomCode,
          cursor: {
            ...DEFAULT_CURSOR_CONFIG,
            ...(savedProfile?.cursor || {}),
          },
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

function loadSharedRoomState(roomCode: string): SharedRoomState {
  try {
    const raw = localStorage.getItem(`${ROOM_STATE_PREFIX}${roomCode}`);
    if (raw) {
      const parsed = JSON.parse(raw) as Partial<SharedRoomState>;
      // Migrate older cached windows whose scope changed to 'local'
      const validSharedWindows = Array.isArray(parsed.windows)
        ? parsed.windows.filter((w) => {
            const def = getAppDefinition(w.appId as AppId);
            return def ? def.scope === 'shared' : w.scope === 'shared';
          })
        : [];
      const existingIcons =
        Array.isArray(parsed.desktopIcons) && parsed.desktopIcons.length > 0
          ? parsed.desktopIcons
          : DEFAULT_DESKTOP_ICONS.map((icon) => ({ ...icon }));
      const existingIds = new Set(existingIcons.map((i) => i.id));
      const mergedIcons = [
        ...existingIcons,
        ...DEFAULT_DESKTOP_ICONS.filter((def) => !existingIds.has(def.id)).map((i) => ({ ...i })),
      ];
      return {
        wallpaper: {
          ...DEFAULT_WALLPAPER_CONFIG,
          ...(parsed.wallpaper || {}),
        },
        windows: validSharedWindows,
        desktopIcons: mergedIcons,
      };
    }
  } catch {
    // Ignore corrupted storage
  }

  return {
    wallpaper: { ...DEFAULT_WALLPAPER_CONFIG },
    windows: [],
    desktopIcons: DEFAULT_DESKTOP_ICONS.map((icon) => ({ ...icon })),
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
  return maxZ + 1;
}

interface OSContextValue {
  userProfile: UserProfile;
  hasLoggedIn: boolean;
  invitedRoom: string | null;
  showSharePopup: boolean;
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
  const [sharedState, setSharedState] = useState<SharedRoomState>(() =>
    loadSharedRoomState(initialLocal.profile.roomCode),
  );

  const cascadeCounterRef = useRef<number>(0);

  // Sync URL ?room=... once logged in
  useEffect(() => {
    if (hasLoggedIn) {
      syncRoomToUrl(userProfile.roomCode);
    }
  }, [hasLoggedIn, userProfile.roomCode]);

  // Persist local profile in localStorage
  useEffect(() => {
    try {
      const payload: StoredLocalProfile = { profile: userProfile };
      localStorage.setItem(LOCAL_PROFILE_KEY, JSON.stringify(payload));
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

  // Persist shared room state (local fallback until Yjs in Marco 2)
  useEffect(() => {
    try {
      localStorage.setItem(
        `${ROOM_STATE_PREFIX}${userProfile.roomCode}`,
        JSON.stringify(sharedState),
      );
    } catch {
      // Ignore storage quota errors
    }
  }, [sharedState, userProfile.roomCode]);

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

  const openApp = useCallback(
    (appId: AppId, options?: { centered?: boolean }) => {
      const def = getAppDefinition(appId);
      if (!def) return;

      const allWindows = [...sharedState.windows, ...localWindows];
      const nextZ = computeNextZIndex(sharedState.windows, localWindows);

      if (def.singleton) {
        const existing = allWindows.find((w) => w.appId === appId);
        if (existing) {
          const updateFn = (list: WindowConfig[]) =>
            list.map((w) =>
              w.id === existing.id ? { ...w, minimized: false, zIndex: nextZ } : w,
            );
          if (existing.scope === 'shared') {
            setSharedState((prev) => ({ ...prev, windows: updateFn(prev.windows) }));
          } else {
            setLocalWindows(updateFn);
          }
          return;
        }
      }

      const vw = typeof window !== 'undefined' ? window.innerWidth : 1280;
      const vh = typeof window !== 'undefined' ? window.innerHeight - 30 : 720;
      const width = Math.min(def.defaultWidth, Math.max(def.minWidth, vw - 24));
      const height = Math.min(def.defaultHeight, Math.max(def.minHeight, vh - 24));

      let x: number;
      let y: number;
      if (options?.centered) {
        x = Math.max(12, Math.round((vw - width) / 2));
        y = Math.max(12, Math.round((vh - height) / 2));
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
        setSharedState((prev) => ({
          ...prev,
          windows: [...prev.windows, newWin],
        }));
      } else {
        setLocalWindows((prev) => [...prev, newWin]);
      }
    },
    [sharedState.windows, localWindows],
  );

  const updateWindow = useCallback(
    (windowId: string, updater: (win: WindowConfig, nextZ: number) => WindowConfig) => {
      const nextZ = computeNextZIndex(sharedState.windows, localWindows);
      const isShared = sharedState.windows.some((w) => w.id === windowId);
      if (isShared) {
        setSharedState((prev) => ({
          ...prev,
          windows: prev.windows.map((w) => (w.id === windowId ? updater(w, nextZ) : w)),
        }));
      } else {
        setLocalWindows((prev) =>
          prev.map((w) => (w.id === windowId ? updater(w, nextZ) : w)),
        );
      }
    },
    [sharedState.windows, localWindows],
  );

  const closeWindow = useCallback((windowId: string) => {
    setSharedState((prev) =>
      prev.windows.some((w) => w.id === windowId)
        ? { ...prev, windows: prev.windows.filter((w) => w.id !== windowId) }
        : prev,
    );
    setLocalWindows((prev) => prev.filter((w) => w.id !== windowId));
  }, []);

  const focusWindow = useCallback(
    (windowId: string) => {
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
      updateWindow(windowId, (w) => ({ ...w, x, y }));
    },
    [updateWindow],
  );

  const resizeWindow = useCallback(
    (windowId: string, x: number, y: number, width: number, height: number) => {
      updateWindow(windowId, (w) => ({ ...w, x, y, width, height }));
    },
    [updateWindow],
  );

  const setWallpaper = useCallback((config: WallpaperConfig) => {
    setSharedState((prev) => ({
      ...prev,
      wallpaper: { ...config },
    }));
  }, []);

  const setCursorConfig = useCallback((config: CursorConfig) => {
    setUserProfile((prev) => ({
      ...prev,
      cursor: { ...config },
    }));
  }, []);

  const updateSession = useCallback(
    (nickname: string, rawRoomCode: string, options?: { openSharePopup?: boolean }) => {
      const cleanRoom = sanitizeRoomCode(rawRoomCode) || generateRoomCode();
      const cleanNick = nickname.trim() || 'Visitante98';
      const roomChanged = cleanRoom !== userProfile.roomCode;

      setUserProfile((prev) => ({
        ...prev,
        nickname: cleanNick,
        roomCode: cleanRoom,
      }));
      setHasLoggedIn(true);

      if (options?.openSharePopup) {
        setShowSharePopup(true);
      }

      if (roomChanged) {
        setSharedState(loadSharedRoomState(cleanRoom));
      }
    },
    [userProfile.roomCode],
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
    const vh = typeof window !== 'undefined' ? window.innerHeight - 36 : 700;
    const cellH = 88;
    const cellW = 86;
    const maxRows = Math.max(1, Math.floor((vh - 20) / cellH));

    setSharedState((prev) => ({
      ...prev,
      desktopIcons: prev.desktopIcons.map((icon, index) => {
        const col = Math.floor(index / maxRows);
        const row = index % maxRows;
        return {
          ...icon,
          x: 14 + col * cellW,
          y: 14 + row * cellH,
        };
      }),
    }));
  }, []);

  const moveDesktopIcon = useCallback((iconId: string, x: number, y: number) => {
    setSharedState((prev) => ({
      ...prev,
      desktopIcons: prev.desktopIcons.map((icon) =>
        icon.id === iconId ? { ...icon, x, y } : icon,
      ),
    }));
  }, []);

  const moveDesktopIcons = useCallback((updates: Record<string, { x: number; y: number }>) => {
    setSharedState((prev) => ({
      ...prev,
      desktopIcons: prev.desktopIcons.map((icon) =>
        updates[icon.id] ? { ...icon, x: updates[icon.id].x, y: updates[icon.id].y } : icon,
      ),
    }));
  }, []);

  const resetSession = useCallback(() => {
    setSharedState({
      wallpaper: { ...DEFAULT_WALLPAPER_CONFIG },
      windows: [],
      desktopIcons: DEFAULT_DESKTOP_ICONS.map((icon) => ({ ...icon })),
    });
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
