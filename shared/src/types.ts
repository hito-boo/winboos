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

const VALID_CURSOR_PRESETS: ReadonlySet<CursorPresetId> = new Set([
  'classic-arrow',
  'pixel-hand',
  'retro-crosshair',
  'pixel-star',
  'pixel-heart',
  'retro-sword',
  'custom-image',
]);

const VALID_CURSOR_TRAILS: ReadonlySet<CursorTrailType> = new Set([
  'none',
  'classic-win98',
  'sparkles',
  'ribbon',
]);

const VALID_WALLPAPER_PRESETS: ReadonlySet<WallpaperPresetId> = new Set([
  'clouds',
  'geometric-tiles',
  'retro-grid',
  'starry-night',
]);

const VALID_WALLPAPER_FITS: ReadonlySet<WallpaperFitMode> = new Set([
  'center',
  'tile',
  'stretch',
  'fit',
]);

const SAFE_DATA_IMAGE_REGEX = /^data:image\/(png|jpeg|webp|gif);base64,[A-Za-z0-9+/=]+$/;
const CONTROL_OR_CSS_UNSAFE_REGEX = /[\u0000-\u001f\u007f"'\\()<>`\s]/;

export function clampNumber(raw: unknown, min: number, max: number, fallback: number): number {
  if (typeof raw !== 'number' || !Number.isFinite(raw)) {
    return fallback;
  }
  return Math.max(min, Math.min(max, raw));
}

export function sanitizeHexColor(raw: unknown, fallback: string): string {
  if (typeof raw !== 'string') return fallback;
  const trimmed = raw.trim();
  if (/^#[0-9a-fA-F]{6}$/.test(trimmed)) {
    return trimmed.toLowerCase();
  }
  if (/^#[0-9a-fA-F]{3}$/.test(trimmed)) {
    const r = trimmed[1];
    const g = trimmed[2];
    const b = trimmed[3];
    return `#${r}${r}${g}${g}${b}${b}`.toLowerCase();
  }
  return fallback;
}

export function sanitizeNickname(raw: unknown, fallback = 'Visitante98'): string {
  if (typeof raw !== 'string') return fallback;
  const cleaned = raw.replace(/[\u0000-\u001f\u007f]/g, '').trim().slice(0, MAX_NICKNAME_LENGTH);
  return cleaned || fallback;
}

export function sanitizeMarqueeBox(raw: unknown): MarqueeBox | null {
  if (!raw || typeof raw !== 'object') return null;
  const obj = raw as Partial<MarqueeBox>;
  const width = Math.round(clampNumber(obj.width, 0, 6000, 0));
  const height = Math.round(clampNumber(obj.height, 0, 6000, 0));
  if (width < 1 || height < 1) return null;
  return {
    left: Math.round(clampNumber(obj.left, 0, 6000, 0)),
    top: Math.round(clampNumber(obj.top, 0, 6000, 0)),
    width,
    height,
  };
}

export function sanitizeSelectedIconIds(raw: unknown): string[] {
  if (!Array.isArray(raw)) return [];
  const seen = new Set<string>();
  const result: string[] = [];
  for (const item of raw) {
    if (typeof item !== 'string') continue;
    const clean = item.replace(/[\u0000-\u001f\u007f]/g, '').trim();
    if (!clean || clean.length > 64 || seen.has(clean)) continue;
    seen.add(clean);
    result.push(clean);
    if (result.length >= MAX_DESKTOP_ICONS) break;
  }
  return result;
}

export function sanitizeImageUrl(
  raw: unknown,
  options?: { maxDataUrlLength?: number; maxHttpUrlLength?: number },
): string | undefined {
  if (typeof raw !== 'string') return undefined;
  const trimmed = raw.trim();
  if (!trimmed) return undefined;

  const maxDataLen = options?.maxDataUrlLength ?? MAX_WALLPAPER_DATA_URL_LENGTH;
  const maxHttpLen = options?.maxHttpUrlLength ?? MAX_IMAGE_HTTP_URL_LENGTH;

  if (trimmed.startsWith('data:')) {
    if (trimmed.length > maxDataLen) return undefined;
    if (!SAFE_DATA_IMAGE_REGEX.test(trimmed)) return undefined;
    return trimmed;
  }

  if (trimmed.length > maxHttpLen) return undefined;
  if (CONTROL_OR_CSS_UNSAFE_REGEX.test(trimmed)) return undefined;

  try {
    const parsed = new URL(trimmed);
    if (parsed.protocol !== 'https:') return undefined;
    if (parsed.username || parsed.password) return undefined;
    const normalized = parsed.toString();
    if (normalized.length > maxHttpLen || CONTROL_OR_CSS_UNSAFE_REGEX.test(normalized)) {
      return undefined;
    }
    return normalized;
  } catch {
    return undefined;
  }
}

export function sanitizeCursorConfig(raw: unknown): CursorConfig {
  if (!raw || typeof raw !== 'object') {
    return { ...DEFAULT_CURSOR_CONFIG };
  }
  const obj = raw as Partial<CursorConfig>;
  const rawPreset = obj.preset;
  const preset: CursorPresetId =
    typeof rawPreset === 'string' && VALID_CURSOR_PRESETS.has(rawPreset as CursorPresetId)
      ? (rawPreset as CursorPresetId)
      : DEFAULT_CURSOR_CONFIG.preset;

  const customImageUrl = sanitizeImageUrl(obj.customImageUrl, {
    maxDataUrlLength: MAX_CURSOR_DATA_URL_LENGTH,
  });

  const rawTrail = obj.trail;
  const trail: CursorTrailType =
    typeof rawTrail === 'string' && VALID_CURSOR_TRAILS.has(rawTrail as CursorTrailType)
      ? (rawTrail as CursorTrailType)
      : DEFAULT_CURSOR_CONFIG.trail;

  return {
    preset: preset === 'custom-image' && !customImageUrl ? DEFAULT_CURSOR_CONFIG.preset : preset,
    customImageUrl,
    fillColor: sanitizeHexColor(obj.fillColor, DEFAULT_CURSOR_CONFIG.fillColor),
    strokeColor: sanitizeHexColor(obj.strokeColor, DEFAULT_CURSOR_CONFIG.strokeColor),
    strokeWidth: clampNumber(obj.strokeWidth, 0, 3.5, DEFAULT_CURSOR_CONFIG.strokeWidth),
    size: clampNumber(obj.size, 16, 48, DEFAULT_CURSOR_CONFIG.size),
    trail,
    trailIntensity: Math.round(
      clampNumber(obj.trailIntensity, 1, 10, DEFAULT_CURSOR_CONFIG.trailIntensity),
    ),
  };
}

export function sanitizeWallpaperConfig(raw: unknown): WallpaperConfig {
  if (!raw || typeof raw !== 'object') {
    return { ...DEFAULT_WALLPAPER_CONFIG };
  }
  const obj = raw as Partial<WallpaperConfig>;
  const rawType = obj.type;
  const imageUrl = sanitizeImageUrl(obj.imageUrl, {
    maxDataUrlLength: MAX_WALLPAPER_DATA_URL_LENGTH,
  });
  const presetId: WallpaperPresetId =
    typeof obj.presetId === 'string' &&
    VALID_WALLPAPER_PRESETS.has(obj.presetId as WallpaperPresetId)
      ? (obj.presetId as WallpaperPresetId)
      : (DEFAULT_WALLPAPER_CONFIG.presetId ?? 'clouds');

  let type: WallpaperType =
    rawType === 'solid' || rawType === 'preset' || rawType === 'image'
      ? rawType
      : DEFAULT_WALLPAPER_CONFIG.type;

  if (type === 'image' && !imageUrl) {
    type = 'solid';
  }

  const fitMode: WallpaperFitMode =
    typeof obj.fitMode === 'string' && VALID_WALLPAPER_FITS.has(obj.fitMode as WallpaperFitMode)
      ? (obj.fitMode as WallpaperFitMode)
      : DEFAULT_WALLPAPER_CONFIG.fitMode;

  return {
    type,
    backgroundColor: sanitizeHexColor(obj.backgroundColor, DEFAULT_WALLPAPER_CONFIG.backgroundColor),
    presetId,
    imageUrl,
    fitMode,
  };
}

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
