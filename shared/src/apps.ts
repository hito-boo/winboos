export type DesktopFileKind = 'text' | 'image';

export interface DesktopFileRecord {
  id: string;
  name: string;
  kind: DesktopFileKind;
  content: string;
  createdBy: string;
  updatedBy: string;
  createdAt: number;
  updatedAt: number;
}

export type PostItPresetColor = 'yellow' | 'pink' | 'blue' | 'green' | 'purple';
export type PostItColor = PostItPresetColor | `#${string}`;

export interface PostItRecord {
  id: string;
  text: string;
  color: PostItColor;
  x: number;
  y: number;
  width: number;
  height: number;
  author: string;
  updatedAt: number;
}

export interface PostItColorStyle {
  id: PostItPresetColor;
  label: string;
  bg: string;
  header: string;
  border: string;
  text: string;
}

export const POSTIT_COLOR_STYLES: Record<PostItPresetColor, PostItColorStyle> = {
  yellow: {
    id: 'yellow',
    label: 'Amarelo',
    bg: '#fff69b',
    header: '#ead74b',
    border: '#998714',
    text: '#111111',
  },
  pink: {
    id: 'pink',
    label: 'Rosa',
    bg: '#ffc7dc',
    header: '#ee95b8',
    border: '#9e476a',
    text: '#111111',
  },
  blue: {
    id: 'blue',
    label: 'Azul',
    bg: '#bfe8ff',
    header: '#83c5eb',
    border: '#347499',
    text: '#111111',
  },
  green: {
    id: 'green',
    label: 'Verde',
    bg: '#c9f7c5',
    header: '#8fd88a',
    border: '#3e803a',
    text: '#111111',
  },
  purple: {
    id: 'purple',
    label: 'Lilás',
    bg: '#e3ccff',
    header: '#be97ec',
    border: '#664394',
    text: '#111111',
  },
};

export const POSTIT_COLOR_ORDER: readonly PostItPresetColor[] = [
  'yellow',
  'pink',
  'blue',
  'green',
  'purple',
] as const;

function hexToRgbTuple(hex: string): [number, number, number] {
  const clean = hex.replace('#', '');
  const r = parseInt(clean.slice(0, 2), 16);
  const g = parseInt(clean.slice(2, 4), 16);
  const b = parseInt(clean.slice(4, 6), 16);
  if (Number.isNaN(r) || Number.isNaN(g) || Number.isNaN(b)) {
    return [255, 246, 155];
  }
  return [r, g, b];
}

function rgbTupleToHex(r: number, g: number, b: number): string {
  const toHex = (n: number) => Math.max(0, Math.min(255, Math.round(n))).toString(16).padStart(2, '0');
  return `#${toHex(r)}${toHex(g)}${toHex(b)}`;
}

export function resolvePostItTheme(color: PostItColor): {
  bg: string;
  header: string;
  border: string;
  text: string;
} {
  if (color in POSTIT_COLOR_STYLES) {
    const preset = POSTIT_COLOR_STYLES[color as PostItPresetColor];
    return {
      bg: preset.bg,
      header: preset.header,
      border: preset.border,
      text: preset.text,
    };
  }

  if (/^#[0-9a-fA-F]{6}$/.test(color)) {
    const [r, g, b] = hexToRgbTuple(color);
    const luminance = (0.299 * r + 0.587 * g + 0.114 * b) / 255;
    const header = rgbTupleToHex(r * 0.84, g * 0.84, b * 0.84);
    const border = rgbTupleToHex(r * 0.52, g * 0.52, b * 0.52);
    const text = luminance < 0.45 ? '#ffffff' : '#111111';
    return {
      bg: color.toLowerCase(),
      header,
      border,
      text,
    };
  }

  return POSTIT_COLOR_STYLES.yellow;
}

export const MAX_DESKTOP_FILES = 16;
export const MAX_FILE_NAME_LENGTH = 48;
export const MAX_TEXT_FILE_CHARS = 30_000;
export const MAX_IMAGE_FILE_DATA_URL_LENGTH = 320_000;

export const MAX_POSTITS = 24;
export const MAX_POSTIT_CHARS = 300;
export const DEFAULT_POSTIT_WIDTH = 196;
export const DEFAULT_POSTIT_HEIGHT = 164;
export const MIN_POSTIT_WIDTH = 156;
export const MAX_POSTIT_WIDTH = 440;
export const MIN_POSTIT_HEIGHT = 128;
export const MAX_POSTIT_HEIGHT = 420;

export const FILE_TEXT_KEY_PREFIX = 'file-text:';
export const NOTEPAD_DRAFT_KEY_PREFIX = 'notepad-draft:';

export function getFileTextDocKey(fileId: string): string {
  return `${FILE_TEXT_KEY_PREFIX}${fileId}`;
}

export function getNotepadDraftDocKey(windowId: string): string {
  return `${NOTEPAD_DRAFT_KEY_PREFIX}${windowId}`;
}
