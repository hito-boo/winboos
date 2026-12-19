import type React from 'react';
import {
  DEFAULT_WALLPAPER_CONFIG,
  MAX_WALLPAPER_DATA_URL_LENGTH,
  sanitizeHexColor,
  sanitizeImageUrl,
  type WallpaperConfig,
  type WallpaperFitMode,
  type WallpaperPresetId,
} from '@winboos/shared';

export interface WallpaperPresetMeta {
  id: WallpaperPresetId;
  label: string;
  defaultFit: WallpaperFitMode;
  fallbackColor: string;
  dataUrl: string;
}

function encodeSvg(svg: string): string {
  return `data:image/svg+xml;utf8,${encodeURIComponent(svg.trim())}`;
}

export const WALLPAPER_PRESETS: readonly WallpaperPresetMeta[] = [
  {
    id: 'clouds',
    label: 'Nuvens (Win98)',
    defaultFit: 'stretch',
    fallbackColor: '#5ea5e6',
    dataUrl: encodeSvg(`
      <svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 640 480" preserveAspectRatio="none">
        <defs>
          <linearGradient id="sky" x1="0" y1="0" x2="0" y2="1">
            <stop offset="0%" stop-color="#3c7dd9"/>
            <stop offset="55%" stop-color="#76b4f0"/>
            <stop offset="100%" stop-color="#b8dcfa"/>
          </linearGradient>
        </defs>
        <rect width="640" height="480" fill="url(#sky)"/>
        <g fill="#ffffff" opacity="0.92">
          <ellipse cx="140" cy="120" rx="70" ry="26"/>
          <ellipse cx="180" cy="106" rx="52" ry="30"/>
          <ellipse cx="220" cy="124" rx="56" ry="22"/>
          <ellipse cx="460" cy="150" rx="82" ry="28"/>
          <ellipse cx="515" cy="132" rx="60" ry="34"/>
          <ellipse cx="565" cy="154" rx="54" ry="24"/>
          <ellipse cx="280" cy="270" rx="95" ry="30"/>
          <ellipse cx="335" cy="252" rx="68" ry="34"/>
          <ellipse cx="395" cy="274" rx="64" ry="24"/>
          <ellipse cx="105" cy="365" rx="80" ry="26"/>
          <ellipse cx="160" cy="350" rx="56" ry="28"/>
          <ellipse cx="510" cy="355" rx="90" ry="28"/>
          <ellipse cx="465" cy="340" rx="52" ry="26"/>
        </g>
        <g fill="#d9ecff" opacity="0.6">
          <ellipse cx="170" cy="136" rx="92" ry="12"/>
          <ellipse cx="505" cy="168" rx="98" ry="12"/>
          <ellipse cx="330" cy="288" rx="112" ry="12"/>
        </g>
      </svg>
    `),
  },
  {
    id: 'geometric-tiles',
    label: 'Ladrilho Geométrico',
    defaultFit: 'tile',
    fallbackColor: '#006666',
    dataUrl: encodeSvg(`
      <svg xmlns="http://www.w3.org/2000/svg" width="64" height="64" viewBox="0 0 64 64">
        <rect width="64" height="64" fill="#006666"/>
        <polygon points="32,2 62,32 32,62 2,32" fill="#008080" stroke="#00a8a8" stroke-width="1"/>
        <polygon points="32,12 52,32 32,52 12,32" fill="#004d4d" stroke="#5ce1e6" stroke-width="1"/>
        <rect x="27" y="27" width="10" height="10" fill="#c0c0c0" stroke="#000000" stroke-width="1"/>
        <rect x="0" y="0" width="6" height="6" fill="#00a8a8"/>
        <rect x="58" y="0" width="6" height="6" fill="#00a8a8"/>
        <rect x="0" y="58" width="6" height="6" fill="#00a8a8"/>
        <rect x="58" y="58" width="6" height="6" fill="#00a8a8"/>
      </svg>
    `),
  },
  {
    id: 'retro-grid',
    label: 'Grade Retrô',
    defaultFit: 'stretch',
    fallbackColor: '#12082b',
    dataUrl: encodeSvg(`
      <svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 640 480" preserveAspectRatio="none">
        <defs>
          <linearGradient id="vsky" x1="0" y1="0" x2="0" y2="1">
            <stop offset="0%" stop-color="#0b0320"/>
            <stop offset="52%" stop-color="#2b0f54"/>
            <stop offset="60%" stop-color="#8b1d78"/>
            <stop offset="61%" stop-color="#14062b"/>
            <stop offset="100%" stop-color="#070214"/>
          </linearGradient>
          <linearGradient id="sun" x1="0" y1="0" x2="0" y2="1">
            <stop offset="0%" stop-color="#ffe66d"/>
            <stop offset="55%" stop-color="#ff6b6b"/>
            <stop offset="100%" stop-color="#d72688"/>
          </linearGradient>
        </defs>
        <rect width="640" height="480" fill="url(#vsky)"/>
        <circle cx="320" cy="215" r="78" fill="url(#sun)"/>
        <rect x="230" y="218" width="180" height="5" fill="#2b0f54"/>
        <rect x="230" y="232" width="180" height="7" fill="#461361"/>
        <rect x="230" y="248" width="180" height="9" fill="#68186e"/>
        <rect x="230" y="266" width="180" height="12" fill="#8b1d78"/>
        <line x1="0" y1="290" x2="640" y2="290" stroke="#00f0ff" stroke-width="2"/>
        <g stroke="#ff38c7" stroke-width="1.2" opacity="0.85">
          <line x1="0" y1="306" x2="640" y2="306"/>
          <line x1="0" y1="328" x2="640" y2="328"/>
          <line x1="0" y1="358" x2="640" y2="358"/>
          <line x1="0" y1="398" x2="640" y2="398"/>
          <line x1="0" y1="450" x2="640" y2="450"/>
          <line x1="320" y1="290" x2="320" y2="480"/>
          <line x1="270" y1="290" x2="180" y2="480"/>
          <line x1="370" y1="290" x2="460" y2="480"/>
          <line x1="220" y1="290" x2="20" y2="480"/>
          <line x1="420" y1="290" x2="620" y2="480"/>
          <line x1="160" y1="290" x2="-120" y2="480"/>
          <line x1="480" y1="290" x2="760" y2="480"/>
        </g>
      </svg>
    `),
  },
  {
    id: 'starry-night',
    label: 'Noite Estrelada',
    defaultFit: 'tile',
    fallbackColor: '#050b1f',
    dataUrl: encodeSvg(`
      <svg xmlns="http://www.w3.org/2000/svg" width="160" height="160" viewBox="0 0 160 160">
        <rect width="160" height="160" fill="#050b1f"/>
        <rect x="14" y="18" width="2" height="2" fill="#ffffff"/>
        <rect x="46" y="34" width="3" height="3" fill="#fff6a6"/>
        <rect x="88" y="16" width="2" height="2" fill="#99ccff"/>
        <rect x="132" y="28" width="2" height="2" fill="#ffffff"/>
        <rect x="24" y="76" width="3" height="3" fill="#b3d9ff"/>
        <rect x="74" y="64" width="2" height="2" fill="#ffffff"/>
        <rect x="116" y="82" width="4" height="4" fill="#fff29c"/>
        <rect x="117" y="78" width="2" height="12" fill="#fff29c" opacity="0.45"/>
        <rect x="112" y="83" width="12" height="2" fill="#fff29c" opacity="0.45"/>
        <rect x="148" y="60" width="2" height="2" fill="#ffffff"/>
        <rect x="38" y="128" width="2" height="2" fill="#ffffff"/>
        <rect x="64" y="112" width="2" height="2" fill="#99ccff"/>
        <rect x="98" y="142" width="3" height="3" fill="#ffffff"/>
        <rect x="140" y="124" width="2" height="2" fill="#ffe699"/>
        <rect x="8" y="146" width="2" height="2" fill="#b3d9ff"/>
      </svg>
    `),
  },
];

export function getWallpaperPreset(id?: WallpaperPresetId): WallpaperPresetMeta | undefined {
  return WALLPAPER_PRESETS.find((preset) => preset.id === id);
}

export function getWallpaperStyle(config: WallpaperConfig): React.CSSProperties {
  const base: React.CSSProperties = {
    backgroundColor: sanitizeHexColor(
      config.backgroundColor,
      DEFAULT_WALLPAPER_CONFIG.backgroundColor,
    ),
  };

  let imageUrl: string | undefined;
  if (config.type === 'preset') {
    const preset = getWallpaperPreset(config.presetId) ?? WALLPAPER_PRESETS[0];
    imageUrl = preset.dataUrl;
  } else if (config.type === 'image') {
    imageUrl = sanitizeImageUrl(config.imageUrl, {
      maxDataUrlLength: MAX_WALLPAPER_DATA_URL_LENGTH,
    });
  }

  if (!imageUrl) {
    return base;
  }

  base.backgroundImage = `url("${imageUrl}")`;
  base.backgroundPosition = 'center center';

  switch (config.fitMode) {
    case 'tile':
      base.backgroundRepeat = 'repeat';
      base.backgroundSize = 'auto';
      base.backgroundPosition = 'top left';
      break;
    case 'center':
      base.backgroundRepeat = 'no-repeat';
      base.backgroundSize = 'auto';
      break;
    case 'fit':
      base.backgroundRepeat = 'no-repeat';
      base.backgroundSize = 'contain';
      break;
    case 'stretch':
    default:
      base.backgroundRepeat = 'no-repeat';
      base.backgroundSize = '100% 100%';
      break;
  }

  return base;
}
