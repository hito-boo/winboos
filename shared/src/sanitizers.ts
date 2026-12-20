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
  MAX_CHAT_MESSAGE_CHARS,
  MAX_FILE_NAME_LENGTH,
  MAX_GIF_FILE_DATA_URL_LENGTH,
  MAX_IMAGE_FILE_DATA_URL_LENGTH,
  MAX_PAINT_SIZE,
  MAX_POINTS_PER_STROKE,
  MAX_POSTIT_CHARS,
  MAX_POSTIT_HEIGHT,
  MAX_POSTIT_WIDTH,
  MAX_TEXT_FILE_CHARS,
  MIN_PAINT_SIZE,
  MIN_POSTIT_HEIGHT,
  MIN_POSTIT_WIDTH,
  PAINT_CANVAS_HEIGHT,
  PAINT_CANVAS_WIDTH,
  POSTIT_COLOR_ORDER,
  type ChatMessageKind,
  type ChatMessageRecord,
  type DesktopFileKind,
  type DesktopFileRecord,
  type PaintOperation,
  type PaintPoint,
  type PaintPreview,
  type PaintTool,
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

const VALID_PAINT_TOOLS: ReadonlySet<PaintTool> = new Set([
  'brush',
  'eraser',
  'line',
  'rect',
  'ellipse',
  'fill',
]);

const VALID_CHAT_KINDS: ReadonlySet<ChatMessageKind> = new Set([
  'message',
  'action',
  'nudge',
  'system',
]);

const SAFE_DATA_IMAGE_REGEX = /^data:image\/(png|jpeg|webp|gif);base64,[A-Za-z0-9+/=]+$/;
const SAFE_DATA_PNG_REGEX = /^data:image\/png;base64,[A-Za-z0-9+/=]+$/;
const SAFE_DATA_GIF_REGEX = /^data:image\/gif;base64,[A-Za-z0-9+/=]+$/;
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
  const ext = kind === 'image' ? '.png' : kind === 'gif' ? '.gif' : '.txt';
  const fallbackBase = kind === 'image' ? 'desenho' : kind === 'gif' ? 'animacao' : 'nota';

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
    obj.kind === 'text' || obj.kind === 'image' || obj.kind === 'gif' ? obj.kind : null;
  if (!kind) return null;

  const name = sanitizeFileName(obj.name, kind);

  let content = '';
  if (kind === 'text') {
    if (typeof obj.content !== 'string') return null;
    content = obj.content.replace(/\u0000/g, '').slice(0, MAX_TEXT_FILE_CHARS);
  } else if (kind === 'image') {
    if (typeof obj.content !== 'string') return null;
    const trimmed = obj.content.trim();
    if (trimmed.length > MAX_IMAGE_FILE_DATA_URL_LENGTH || !SAFE_DATA_PNG_REGEX.test(trimmed)) {
      return null;
    }
    content = trimmed;
  } else {
    if (typeof obj.content !== 'string') return null;
    const trimmed = obj.content.trim();
    if (trimmed.length > MAX_GIF_FILE_DATA_URL_LENGTH || !SAFE_DATA_GIF_REGEX.test(trimmed)) {
      return null;
    }
    content = trimmed;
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

function sanitizePaintPoint(raw: unknown): PaintPoint | null {
  if (!raw || typeof raw !== 'object') return null;
  const pt = raw as Partial<PaintPoint>;
  if (typeof pt.x !== 'number' || !Number.isFinite(pt.x)) return null;
  if (typeof pt.y !== 'number' || !Number.isFinite(pt.y)) return null;
  return {
    x: Math.round(clampNumber(pt.x, 0, PAINT_CANVAS_WIDTH, 0) * 10) / 10,
    y: Math.round(clampNumber(pt.y, 0, PAINT_CANVAS_HEIGHT, 0) * 10) / 10,
  };
}

function sanitizePaintPoints(raw: unknown): PaintPoint[] {
  if (!Array.isArray(raw)) return [];
  const out: PaintPoint[] = [];
  for (const item of raw) {
    const pt = sanitizePaintPoint(item);
    if (!pt) continue;
    out.push(pt);
    if (out.length >= MAX_POINTS_PER_STROKE) break;
  }
  return out;
}

export function sanitizePaintDataUrl(raw: unknown): string | undefined {
  if (typeof raw !== 'string') return undefined;
  const trimmed = raw.trim();
  if (!trimmed || trimmed.length > MAX_IMAGE_FILE_DATA_URL_LENGTH) return undefined;
  if (!SAFE_DATA_PNG_REGEX.test(trimmed)) return undefined;
  return trimmed;
}

export function sanitizePaintOperation(raw: unknown): PaintOperation | null {
  if (!raw || typeof raw !== 'object') return null;
  const obj = raw as Partial<PaintOperation>;

  const id = sanitizeEntityId(obj.id);
  if (!id) return null;

  if (typeof obj.tool !== 'string' || !VALID_PAINT_TOOLS.has(obj.tool as PaintTool)) {
    return null;
  }
  const tool = obj.tool as PaintTool;
  const color = sanitizeHexColor(obj.color, '#000000');
  const size = Math.round(clampNumber(obj.size, MIN_PAINT_SIZE, MAX_PAINT_SIZE, 3));
  const author = sanitizeNickname(obj.author);
  const createdAt =
    typeof obj.createdAt === 'number' && Number.isFinite(obj.createdAt) && obj.createdAt > 0
      ? Math.round(obj.createdAt)
      : Date.now();

  if (tool === 'fill') {
    const from = obj.from ? sanitizePaintPoint(obj.from) : null;
    return {
      id,
      author,
      tool,
      color,
      size,
      ...(from ? { from } : undefined),
      createdAt,
    };
  }

  if (tool === 'brush' || tool === 'eraser') {
    const points = sanitizePaintPoints(obj.points);
    if (points.length === 0) return null;
    return { id, author, tool, color, size, points, createdAt };
  }

  const from = sanitizePaintPoint(obj.from);
  const to = sanitizePaintPoint(obj.to);
  if (!from || !to) return null;

  return {
    id,
    author,
    tool,
    color,
    size,
    from,
    to,
    filled: Boolean(obj.filled),
    createdAt,
  };
}

export function sanitizePaintPreview(raw: unknown): PaintPreview | null {
  if (!raw || typeof raw !== 'object') return null;
  const obj = raw as Partial<PaintPreview>;

  const rawTool = obj.tool as string | undefined;
  if (
    typeof rawTool !== 'string' ||
    !VALID_PAINT_TOOLS.has(rawTool as PaintTool) ||
    rawTool === 'fill'
  ) {
    return null;
  }
  const tool = rawTool as Exclude<PaintTool, 'fill'>;
  const color = sanitizeHexColor(obj.color, '#000000');
  const size = Math.round(clampNumber(obj.size, MIN_PAINT_SIZE, MAX_PAINT_SIZE, 3));
  const author = sanitizeNickname(obj.author);
  const updatedAt =
    typeof obj.updatedAt === 'number' && Number.isFinite(obj.updatedAt) && obj.updatedAt > 0
      ? Math.round(obj.updatedAt)
      : Date.now();

  if (tool === 'brush' || tool === 'eraser') {
    const points = sanitizePaintPoints(obj.points);
    if (points.length === 0) return null;
    return { author, tool, color, size, points, updatedAt };
  }

  const from = sanitizePaintPoint(obj.from);
  const to = sanitizePaintPoint(obj.to);
  if (!from || !to) return null;

  return {
    author,
    tool,
    color,
    size,
    from,
    to,
    filled: Boolean(obj.filled),
    updatedAt,
  };
}

export function sanitizeChatMessage(raw: unknown): ChatMessageRecord | null {
  if (!raw || typeof raw !== 'object') return null;
  const obj = raw as Partial<ChatMessageRecord>;

  const id = sanitizeEntityId(obj.id);
  if (!id) return null;

  const kind: ChatMessageKind =
    typeof obj.kind === 'string' && VALID_CHAT_KINDS.has(obj.kind as ChatMessageKind)
      ? (obj.kind as ChatMessageKind)
      : 'message';

  const rawText = typeof obj.text === 'string' ? obj.text : '';
  const text = rawText
    .replace(/[\u0000-\u001f\u007f]/g, ' ')
    .replace(/\s+/g, ' ')
    .trim()
    .slice(0, MAX_CHAT_MESSAGE_CHARS);

  if (!text) return null;

  const userId =
    typeof obj.userId === 'string'
      ? obj.userId.replace(/[\u0000-\u001f\u007f]/g, '').trim().slice(0, 64)
      : '';

  const targetUserId =
    typeof obj.targetUserId === 'string'
      ? obj.targetUserId.replace(/[\u0000-\u001f\u007f]/g, '').trim().slice(0, 64)
      : '';
  const targetAuthor = targetUserId ? sanitizeNickname(obj.targetAuthor, '') : '';

  const createdAt =
    typeof obj.createdAt === 'number' && Number.isFinite(obj.createdAt) && obj.createdAt > 0
      ? Math.round(obj.createdAt)
      : Date.now();

  return {
    id,
    userId: userId || 'anon',
    author: sanitizeNickname(obj.author),
    authorColor: sanitizeHexColor(obj.authorColor, '#000080'),
    kind,
    text,
    ...(targetUserId ? { targetUserId, ...(targetAuthor ? { targetAuthor } : undefined) } : undefined),
    createdAt,
  };
}
