import {
  DEFAULT_CURSOR_CONFIG,
  DEFAULT_WALLPAPER_CONFIG,
  MAX_CURSOR_DATA_URL_LENGTH,
  MAX_DESKTOP_ICONS,
  MAX_IMAGE_HTTP_URL_LENGTH,
  MAX_NICKNAME_LENGTH,
  MAX_WALLPAPER_DATA_URL_LENGTH,
  type CursorConfig,
  type CursorPresetId,
  type CursorTrailType,
  type MarqueeBox,
  type WallpaperConfig,
  type WallpaperFitMode,
  type WallpaperPresetId,
  type WallpaperType,
} from './os.js';
import {
  DEFAULT_POSTIT_HEIGHT,
  DEFAULT_POSTIT_WIDTH,
  MAX_FILE_NAME_LENGTH,
  MAX_IMAGE_FILE_DATA_URL_LENGTH,
  MAX_POSTIT_CHARS,
  MAX_POSTIT_HEIGHT,
  MAX_POSTIT_WIDTH,
  MAX_TEXT_FILE_CHARS,
  MIN_POSTIT_HEIGHT,
  MIN_POSTIT_WIDTH,
  POSTIT_COLOR_ORDER,
  type DesktopFileKind,
  type DesktopFileRecord,
  type PostItColor,
  type PostItPresetColor,
  type PostItRecord,
} from './apps.js';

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

const VALID_POSTIT_COLORS: ReadonlySet<PostItPresetColor> = new Set(POSTIT_COLOR_ORDER);

const SAFE_DATA_IMAGE_REGEX = /^data:image\/(png|jpeg|webp|gif);base64,[A-Za-z0-9+/=]+$/;
const CONTROL_OR_CSS_UNSAFE_REGEX = /[\u0000-\u001f\u007f"'\\()<>`\s]/;
const BIDI_OVERRIDE_REGEX = /[\u202a-\u202e\u2066-\u2069]/g;
const WINDOWS_RESERVED_FILENAME_REGEX = /^(con|prn|aux|nul|com[1-9]|lpt[1-9])$/i;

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

export function sanitizeRoomCode(raw: string): string {
  return raw
    .trim()
    .toLowerCase()
    .replace(/[^a-z0-9-_]/g, '')
    .slice(0, 32);
}

export function sanitizeEntityId(raw: unknown): string | null {
  if (typeof raw !== 'string') return null;
  const clean = raw.replace(/[\u0000-\u001f\u007f]/g, '').trim();
  if (!clean || clean.length > 64) return null;
  if (!/^[a-zA-Z0-9._-]+$/.test(clean)) return null;
  return clean;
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

export function sanitizeFileName(raw: unknown, kind: DesktopFileKind = 'text'): string {
  const ext = kind === 'image' ? '.png' : '.txt';
  const fallbackBase = kind === 'image' ? 'desenho' : 'nota';

  if (typeof raw !== 'string') {
    return `${fallbackBase}${ext}`;
  }

  let cleaned = raw
    .replace(/[\u0000-\u001f\u007f]/g, '')
    .replace(BIDI_OVERRIDE_REGEX, '')
    .replace(/[/\\:*?"<>|]/g, '')
    .replace(/\s+/g, ' ')
    .trim();

  // Strip leading/trailing dots and spaces (prevents hidden files or weird extensions)
  cleaned = cleaned.replace(/^[. ]+|[. ]+$/g, '').trim();

  const lower = cleaned.toLowerCase();
  let base = lower.endsWith(ext) ? cleaned.slice(0, cleaned.length - ext.length).trim() : cleaned;
  base = base.replace(/^[. ]+|[. ]+$/g, '').trim();

  const maxBaseLen = Math.max(1, MAX_FILE_NAME_LENGTH - ext.length);
  base = base.slice(0, maxBaseLen).trim();

  if (!base || WINDOWS_RESERVED_FILENAME_REGEX.test(base)) {
    base = fallbackBase;
  }

  return `${base}${ext}`;
}

export function sanitizeDesktopFile(raw: unknown): DesktopFileRecord | null {
  if (!raw || typeof raw !== 'object') return null;
  const obj = raw as Partial<DesktopFileRecord>;

  const id = sanitizeEntityId(obj.id);
  if (!id) return null;

  const kind: DesktopFileKind | null =
    obj.kind === 'text' || obj.kind === 'image' ? obj.kind : null;
  if (!kind) return null;

  const name = sanitizeFileName(obj.name, kind);

  let content = '';
  if (kind === 'text') {
    if (typeof obj.content !== 'string') return null;
    content = obj.content.replace(/\u0000/g, '').slice(0, MAX_TEXT_FILE_CHARS);
  } else {
    const safeImg = sanitizeImageUrl(obj.content, {
      maxDataUrlLength: MAX_IMAGE_FILE_DATA_URL_LENGTH,
    });
    if (!safeImg) return null;
    content = safeImg;
  }

  const now = Date.now();
  const createdAt =
    typeof obj.createdAt === 'number' && Number.isFinite(obj.createdAt) && obj.createdAt > 0
      ? Math.round(obj.createdAt)
      : now;
  const updatedAt =
    typeof obj.updatedAt === 'number' && Number.isFinite(obj.updatedAt) && obj.updatedAt > 0
      ? Math.round(obj.updatedAt)
      : createdAt;

  return {
    id,
    name,
    kind,
    content,
    createdBy: sanitizeNickname(obj.createdBy),
    updatedBy: sanitizeNickname(obj.updatedBy, sanitizeNickname(obj.createdBy)),
    createdAt,
    updatedAt,
  };
}

export function sanitizePostItColor(raw: unknown): PostItColor {
  if (typeof raw === 'string') {
    const trimmed = raw.trim().toLowerCase();
    if (VALID_POSTIT_COLORS.has(trimmed as PostItPresetColor)) {
      return trimmed as PostItPresetColor;
    }
    if (/^#([0-9a-f]{3}|[0-9a-f]{6})$/.test(trimmed)) {
      return sanitizeHexColor(trimmed, '#fff69b') as PostItColor;
    }
  }
  return 'yellow';
}

export function sanitizePostIt(raw: unknown): PostItRecord | null {
  if (!raw || typeof raw !== 'object') return null;
  const obj = raw as Partial<PostItRecord>;

  const id = sanitizeEntityId(obj.id);
  if (!id) return null;

  const rawText = typeof obj.text === 'string' ? obj.text : '';
  const text = rawText
    .replace(/[\u0000-\u0008\u000b\u000c\u000e-\u001f\u007f]/g, '')
    .slice(0, MAX_POSTIT_CHARS);

  const updatedAt =
    typeof obj.updatedAt === 'number' && Number.isFinite(obj.updatedAt) && obj.updatedAt > 0
      ? Math.round(obj.updatedAt)
      : Date.now();

  return {
    id,
    text,
    color: sanitizePostItColor(obj.color),
    x: Math.round(clampNumber(obj.x, 0, 4000, 140)),
    y: Math.round(clampNumber(obj.y, 0, 4000, 40)),
    width: Math.round(
      clampNumber(obj.width, MIN_POSTIT_WIDTH, MAX_POSTIT_WIDTH, DEFAULT_POSTIT_WIDTH),
    ),
    height: Math.round(
      clampNumber(obj.height, MIN_POSTIT_HEIGHT, MAX_POSTIT_HEIGHT, DEFAULT_POSTIT_HEIGHT),
    ),
    author: sanitizeNickname(obj.author),
    updatedAt,
  };
}
