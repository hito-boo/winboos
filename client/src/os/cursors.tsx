import React from 'react';
import {
  MAX_CURSOR_DATA_URL_LENGTH,
  clampNumber,
  sanitizeHexColor,
  sanitizeImageUrl,
  type CursorConfig,
  type CursorPresetId,
} from '@winboos/shared';

export type ResizeCursorMode = 'ns-resize' | 'ew-resize' | 'nesw-resize' | 'nwse-resize';

export interface CursorPresetMeta {
  id: CursorPresetId;
  label: string;
  hotspotXRatio: number;
  hotspotYRatio: number;
}

export const CURSOR_PRESETS: readonly CursorPresetMeta[] = [
  { id: 'classic-arrow', label: 'Seta Win98', hotspotXRatio: 0.14, hotspotYRatio: 0.08 },
  { id: 'pixel-hand', label: 'Mãozinha Retrô', hotspotXRatio: 0.36, hotspotYRatio: 0.08 },
  { id: 'retro-crosshair', label: 'Mira Pixel', hotspotXRatio: 0.5, hotspotYRatio: 0.5 },
  { id: 'pixel-star', label: 'Estrela', hotspotXRatio: 0.5, hotspotYRatio: 0.12 },
  { id: 'pixel-heart', label: 'Coração', hotspotXRatio: 0.5, hotspotYRatio: 0.25 },
  { id: 'retro-sword', label: 'Espada 8-bit', hotspotXRatio: 0.12, hotspotYRatio: 0.12 },
  { id: 'custom-image', label: 'Imagem Personalizada', hotspotXRatio: 0.15, hotspotYRatio: 0.15 },
];

export function getCursorHotspotOffset(config: CursorConfig): { x: number; y: number } {
  const meta = CURSOR_PRESETS.find((p) => p.id === config.preset) ?? CURSOR_PRESETS[0];
  return {
    x: Math.round(config.size * meta.hotspotXRatio),
    y: Math.round(config.size * meta.hotspotYRatio),
  };
}

export const ResizeCursorGraphic: React.FC<{ mode: ResizeCursorMode }> = ({ mode }) => {
  const rotation =
    mode === 'ns-resize'
      ? 0
      : mode === 'ew-resize'
        ? 90
        : mode === 'nesw-resize'
          ? 45
          : -45;

  return (
    <svg
      width={24}
      height={24}
      viewBox="0 0 24 24"
      style={{ display: 'block', overflow: 'visible' }}
    >
      <g transform={`rotate(${rotation} 12 12)`}>
        <path
          d="M12 2 L16.5 7 L13.5 7 L13.5 17 L16.5 17 L12 22 L7.5 17 L10.5 17 L10.5 7 L7.5 7 Z"
          fill="#ffffff"
          stroke="#000000"
          strokeWidth="1.5"
          strokeLinejoin="miter"
        />
      </g>
    </svg>
  );
};

interface CursorGraphicProps {
  config: CursorConfig;
  sizeOverride?: number;
  opacity?: number;
}

export const CursorGraphic: React.FC<CursorGraphicProps> = ({
  config,
  sizeOverride,
  opacity = 1,
}) => {
  const size = clampNumber(sizeOverride ?? config.size, 12, 64, 24);
  const fill = sanitizeHexColor(config.fillColor, '#ffffff');
  const stroke = sanitizeHexColor(config.strokeColor, '#000000');
  const strokeWidth = clampNumber(config.strokeWidth, 0, 3.5, 1.5);
  const safeCustomImageUrl =
    config.preset === 'custom-image'
      ? sanitizeImageUrl(config.customImageUrl, {
          maxDataUrlLength: MAX_CURSOR_DATA_URL_LENGTH,
        })
      : undefined;

  if (safeCustomImageUrl) {
    return (
      <img
        src={safeCustomImageUrl}
        alt=""
        draggable={false}
        referrerPolicy="no-referrer"
        style={{
          width: size,
          height: size,
          objectFit: 'contain',
          display: 'block',
          opacity,
          imageRendering: 'pixelated',
          filter:
            strokeWidth > 0
              ? `drop-shadow(0 0 ${Math.max(0.5, strokeWidth * 0.7)}px ${stroke})`
              : undefined,
        }}
      />
    );
  }

  const commonSvgStyle: React.CSSProperties = {
    display: 'block',
    opacity,
    overflow: 'visible',
  };

  switch (config.preset) {
    case 'pixel-hand':
      return (
        <svg width={size} height={size} viewBox="0 0 24 24" style={commonSvgStyle}>
          <path
            d="M9 2 L11.5 2 L11.5 10 L13.5 9 L15 10 L16.5 9.5 L18 11 L19.5 11.5 L19.5 17.5 L16.5 21.5 L8.5 21.5 L5 16.5 L4.5 13 L7 12.5 L8.5 14 L8.5 2 Z"
            fill={fill}
            stroke={stroke}
            strokeWidth={strokeWidth}
            strokeLinejoin="miter"
          />
        </svg>
      );

    case 'retro-crosshair':
      return (
        <svg width={size} height={size} viewBox="0 0 24 24" style={commonSvgStyle}>
          <circle cx="12" cy="12" r="7" fill="none" stroke={stroke} strokeWidth={strokeWidth + 1.2} />
          <circle cx="12" cy="12" r="7" fill="none" stroke={fill} strokeWidth={Math.max(1, strokeWidth)} />
          <line x1="12" y1="1" x2="12" y2="8" stroke={stroke} strokeWidth={strokeWidth + 1.2} />
          <line x1="12" y1="16" x2="12" y2="23" stroke={stroke} strokeWidth={strokeWidth + 1.2} />
          <line x1="1" y1="12" x2="8" y2="12" stroke={stroke} strokeWidth={strokeWidth + 1.2} />
          <line x1="16" y1="12" x2="23" y2="12" stroke={stroke} strokeWidth={strokeWidth + 1.2} />
          <line x1="12" y1="2" x2="12" y2="8" stroke={fill} strokeWidth={Math.max(1, strokeWidth)} />
          <line x1="12" y1="16" x2="12" y2="22" stroke={fill} strokeWidth={Math.max(1, strokeWidth)} />
          <line x1="2" y1="12" x2="8" y2="12" stroke={fill} strokeWidth={Math.max(1, strokeWidth)} />
          <line x1="16" y1="12" x2="22" y2="12" stroke={fill} strokeWidth={Math.max(1, strokeWidth)} />
          <rect x="11" y="11" width="2" height="2" fill={fill} />
        </svg>
      );

    case 'pixel-star':
      return (
        <svg width={size} height={size} viewBox="0 0 24 24" style={commonSvgStyle}>
          <polygon
            points="12,2 14.9,8.4 22,9.2 16.7,13.9 18.2,21 12,17.4 5.8,21 7.3,13.9 2,9.2 9.1,8.4"
            fill={fill}
            stroke={stroke}
            strokeWidth={strokeWidth}
            strokeLinejoin="miter"
          />
        </svg>
      );

    case 'pixel-heart':
      return (
        <svg width={size} height={size} viewBox="0 0 24 24" style={commonSvgStyle}>
          <path
            d="M12 21 L4.2 13.4 C1.8 11 1.8 7 4.4 4.8 C6.8 2.8 10.2 3.5 12 6 C13.8 3.5 17.2 2.8 19.6 4.8 C22.2 7 22.2 11 19.8 13.4 Z"
            fill={fill}
            stroke={stroke}
            strokeWidth={strokeWidth}
            strokeLinejoin="miter"
          />
        </svg>
      );

    case 'retro-sword':
      return (
        <svg width={size} height={size} viewBox="0 0 24 24" style={commonSvgStyle}>
          <path
            d="M3 3 L10 5 L18 13 L20.5 10.5 L22 12 L18.5 15.5 L21.5 18.5 L18.5 21.5 L15.5 18.5 L12 22 L10.5 20.5 L13 18 L5 10 Z"
            fill={fill}
            stroke={stroke}
            strokeWidth={strokeWidth}
            strokeLinejoin="miter"
          />
        </svg>
      );

    case 'classic-arrow':
    default:
      return (
        <svg width={size} height={size} viewBox="0 0 24 24" style={commonSvgStyle}>
          <path
            d="M3.5 2 L3.5 19.5 L7.8 15.4 L11 22 L13.6 20.8 L10.4 14.3 L16.2 14.3 Z"
            fill={fill}
            stroke={stroke}
            strokeWidth={strokeWidth}
            strokeLinejoin="miter"
          />
        </svg>
      );
  }
};
