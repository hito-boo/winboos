export type AppScope = 'shared' | 'local';

export type CursorPresetId =
  | 'classic-arrow'
  | 'pixel-hand'
  | 'retro-crosshair'
  | 'pixel-star'
  | 'pixel-heart'
  | 'retro-sword'
  | 'custom-image';

export type CursorTrailType = 'none' | 'classic-win98' | 'sparkles' | 'ribbon';

export interface CursorConfig {
  preset: CursorPresetId;
  customImageUrl?: string;
  fillColor: string;
  strokeColor: string;
  strokeWidth: number;
  size: number;
  trail: CursorTrailType;
  trailIntensity: number;
}

export type WallpaperType = 'solid' | 'preset' | 'image';

export type WallpaperPresetId =
  | 'clouds'
  | 'geometric-tiles'
  | 'retro-grid'
  | 'starry-night';

export type WallpaperFitMode = 'center' | 'tile' | 'stretch' | 'fit';

export interface WallpaperConfig {
  type: WallpaperType;
  backgroundColor: string;
  presetId?: WallpaperPresetId;
  imageUrl?: string;
  fitMode: WallpaperFitMode;
}

export interface UserProfile {
  id: string;
  nickname: string;
  roomCode: string;
  cursor: CursorConfig;
}

export interface WindowConfig {
  id: string;
  appId: string;
  title: string;
  icon: string;
  scope: AppScope;
  x: number;
  y: number;
  width: number;
  height: number;
  minWidth: number;
  minHeight: number;
  zIndex: number;
  minimized: boolean;
  maximized: boolean;
  resizable: boolean;
}

export interface DesktopIconConfig {
  id: string;
  appId: string;
  label: string;
  icon: string;
  scope: AppScope;
  x: number;
  y: number;
}

export type ConnectionStatus = 'connecting' | 'connected' | 'reconnecting' | 'offline';

export interface RemotePresence {
  clientId: number;
  userId: string;
  nickname: string;
  cursor: CursorConfig;
  x: number;
  y: number;
  visible: boolean;
  updatedAt: number;
}

export const YDOC_KEYS = {
  WALLPAPER: 'wallpaper',
  WINDOWS: 'windows',
  ICONS: 'icons',
  SCRATCHPAD: 'scratchpad',
} as const;

export const WIN98_DEFAULT_DESKTOP_COLOR = '#008080';

export const WIN98_COLOR_PALETTE: readonly string[] = [
  '#008080', // Classic Teal
  '#000080', // Win98 Navy
  '#000000', // Black
  '#808080', // Dark Gray
  '#c0c0c0', // Silver
  '#ffffff', // White
  '#800000', // Maroon
  '#ff0000', // Red
  '#808000', // Olive
  '#ffff00', // Yellow
  '#008000', // Green
  '#00ff00', // Lime
  '#00ffff', // Aqua
  '#0000ff', // Blue
  '#800080', // Purple
  '#ff00ff', // Fuchsia
  '#3a6ea5', // Classic Slate Blue
  '#2b4c7e', // Deep Cobalt
  '#1b3b36', // Pine Green
  '#4b2e5e', // Retro Plum
] as const;

export const DEFAULT_CURSOR_CONFIG: CursorConfig = {
  preset: 'classic-arrow',
  fillColor: '#ffffff',
  strokeColor: '#000000',
  strokeWidth: 1.5,
  size: 24,
  trail: 'none',
  trailIntensity: 5,
};

export const DEFAULT_WALLPAPER_CONFIG: WallpaperConfig = {
  type: 'solid',
  backgroundColor: WIN98_DEFAULT_DESKTOP_COLOR,
  presetId: 'clouds',
  fitMode: 'stretch',
};

export function sanitizeRoomCode(raw: string): string {
  return raw
    .trim()
    .toLowerCase()
    .replace(/[^a-z0-9-_]/g, '')
    .slice(0, 32);
}

export function generateRoomCode(): string {
  const adjectives = ['retro', 'pixel', 'teal', 'vapor', 'turbo', 'cyber', 'classic', 'win98'];
  const nouns = ['desk', 'sala', 'club', 'lab', 'zone', 'room', 'hub', 'wave'];
  const adj = adjectives[Math.floor(Math.random() * adjectives.length)];
  const noun = nouns[Math.floor(Math.random() * nouns.length)];
  const num = Math.floor(100 + Math.random() * 900);
  return `${adj}-${noun}-${num}`;
}
