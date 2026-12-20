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
  fileId?: string;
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
  fileId?: string;
  x: number;
  y: number;
}

export type ConnectionStatus = 'connecting' | 'connected' | 'reconnecting' | 'offline';

export interface MarqueeBox {
  left: number;
  top: number;
  width: number;
  height: number;
}

export interface RemotePresence {
  clientId: number;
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

export const YDOC_KEYS = {
  WALLPAPER: 'wallpaper',
  WINDOWS: 'windows',
  ICONS: 'icons',
  SCRATCHPAD: 'scratchpad',
  FILES: 'files',
  POSTITS: 'postits',
  PAINT_OPS: 'paint-ops',
  PAINT_META: 'paint-meta',
  CHAT_MESSAGES: 'chat-messages',
} as const;

export const MAX_NICKNAME_LENGTH = 24;
export const MAX_SCRATCHPAD_CHARS = 50_000;
export const MAX_SHARED_WINDOWS = 20;
export const MAX_DESKTOP_ICONS = 64;
export const MAX_SHARED_ZINDEX = 8000;
export const MAX_WALLPAPER_DATA_URL_LENGTH = 1_450_000;
export const MAX_CURSOR_DATA_URL_LENGTH = 175_000;
export const MAX_WALLPAPER_GIF_BYTES = 1024 * 1024; // 1 MB
export const MAX_CURSOR_GIF_BYTES = 120 * 1024; // 120 KB
export const MAX_IMAGE_HTTP_URL_LENGTH = 2048;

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

function getCryptoRandomBytes(length: number): Uint8Array {
  const bytes = new Uint8Array(length);
  if (typeof globalThis.crypto !== 'undefined' && typeof globalThis.crypto.getRandomValues === 'function') {
    globalThis.crypto.getRandomValues(bytes);
    return bytes;
  }
  for (let i = 0; i < length; i += 1) {
    bytes[i] = Math.floor(Math.random() * 256);
  }
  return bytes;
}

export function generateRoomCode(): string {
  const adjectives = ['retro', 'pixel', 'teal', 'vapor', 'turbo', 'cyber', 'classic', 'win98'];
  const nouns = ['desk', 'sala', 'club', 'lab', 'zone', 'room', 'hub', 'wave'];
  const alphabet = 'abcdefghjkmnpqrstuvwxyz23456789';
  const bytes = getCryptoRandomBytes(8);
  const adj = adjectives[bytes[0] % adjectives.length];
  const noun = nouns[bytes[1] % nouns.length];
  let suffix = '';
  for (let i = 2; i < 8; i += 1) {
    suffix += alphabet[bytes[i] % alphabet.length];
  }
  return `${adj}-${noun}-${suffix}`;
}
