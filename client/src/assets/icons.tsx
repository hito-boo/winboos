import React from 'react';

export type IconName =
  | 'win-logo'
  | 'computer'
  | 'display'
  | 'mouse'
  | 'logon'
  | 'info'
  | 'minimize'
  | 'maximize'
  | 'restore'
  | 'close'
  | 'users'
  | 'refresh'
  | 'board'
  | 'notepad'
  | 'file-txt'
  | 'file-png'
  | 'file-gif'
  | 'postit'
  | 'paint'
  | 'image-viewer'
  | 'chat'
  | 'nudge';

interface WinIconProps {
  name: IconName | string;
  size?: number;
}

export const WinIcon: React.FC<WinIconProps> = ({ name, size = 16 }) => {
  switch (name) {
    case 'win-logo':
      return (
        <svg width={size} height={size} viewBox="0 0 16 16" shapeRendering="crispEdges">
          <rect x="1" y="2" width="6" height="5" fill="#e03020" stroke="#000" strokeWidth="1" />
          <rect x="8" y="2" width="6" height="5" fill="#20a030" stroke="#000" strokeWidth="1" />
          <rect x="1" y="8" width="6" height="5" fill="#1868d8" stroke="#000" strokeWidth="1" />
          <rect x="8" y="8" width="6" height="5" fill="#f0c010" stroke="#000" strokeWidth="1" />
        </svg>
      );

    case 'computer':
      return (
        <svg width={size} height={size} viewBox="0 0 32 32" shapeRendering="crispEdges">
          <rect x="4" y="3" width="24" height="17" fill="#c0c0c0" stroke="#000" strokeWidth="2" />
          <rect x="7" y="6" width="18" height="11" fill="#008080" stroke="#404040" strokeWidth="1" />
          <rect x="9" y="8" width="6" height="4" fill="#ffffff" />
          <rect x="9" y="8" width="6" height="1" fill="#000080" />
          <rect x="12" y="20" width="8" height="3" fill="#808080" stroke="#000" strokeWidth="1" />
          <rect x="6" y="23" width="20" height="5" fill="#dfdfdf" stroke="#000" strokeWidth="2" />
          <rect x="20" y="25" width="3" height="1" fill="#00a000" />
        </svg>
      );

    case 'display':
      return (
        <svg width={size} height={size} viewBox="0 0 32 32" shapeRendering="crispEdges">
          <rect x="3" y="3" width="24" height="18" fill="#c0c0c0" stroke="#000" strokeWidth="2" />
          <rect x="6" y="6" width="18" height="12" fill="#3a8ee6" stroke="#404040" strokeWidth="1" />
          <rect x="8" y="12" width="5" height="4" fill="#ffffff" />
          <rect x="14" y="9" width="7" height="5" fill="#ffff66" />
          <rect x="10" y="21" width="10" height="3" fill="#808080" stroke="#000" strokeWidth="1" />
          <rect x="7" y="24" width="16" height="4" fill="#c0c0c0" stroke="#000" strokeWidth="2" />
          <rect x="20" y="15" width="9" height="12" fill="#ffff99" stroke="#000" strokeWidth="1.5" />
          <rect x="22" y="17" width="5" height="3" fill="#ff3333" />
          <rect x="22" y="21" width="5" height="3" fill="#00aa55" />
        </svg>
      );

    case 'mouse':
      return (
        <svg width={size} height={size} viewBox="0 0 32 32" shapeRendering="crispEdges">
          <path
            d="M7 4 L7 25 L12 20 L16 28 L19 26.5 L15 18.5 L22 18.5 Z"
            fill="#ffffff"
            stroke="#000000"
            strokeWidth="2"
            strokeLinejoin="miter"
          />
          <rect x="21" y="5" width="3" height="3" fill="#ffff00" stroke="#000" strokeWidth="1" />
          <rect x="25" y="10" width="3" height="3" fill="#00ffff" stroke="#000" strokeWidth="1" />
          <rect x="22" y="24" width="3" height="3" fill="#ff55aa" stroke="#000" strokeWidth="1" />
        </svg>
      );

    case 'logon':
      return (
        <svg width={size} height={size} viewBox="0 0 32 32" shapeRendering="crispEdges">
          <circle cx="12" cy="11" r="5" fill="#ffd2a6" stroke="#000" strokeWidth="2" />
          <path d="M4 26 C4 19 20 19 20 26 Z" fill="#1084d0" stroke="#000" strokeWidth="2" />
          <circle cx="23" cy="14" r="4" fill="#ffdd33" stroke="#000" strokeWidth="1.5" />
          <rect x="21" y="18" width="4" height="9" fill="#ffdd33" stroke="#000" strokeWidth="1.5" />
          <rect x="25" y="22" width="3" height="2" fill="#ffdd33" stroke="#000" strokeWidth="1" />
          <rect x="25" y="25" width="2" height="2" fill="#ffdd33" stroke="#000" strokeWidth="1" />
        </svg>
      );

    case 'info':
      return (
        <svg width={size} height={size} viewBox="0 0 32 32" shapeRendering="crispEdges">
          <circle cx="16" cy="16" r="12" fill="#1084d0" stroke="#000" strokeWidth="2" />
          <rect x="14" y="8" width="4" height="4" fill="#ffffff" />
          <rect x="14" y="14" width="4" height="10" fill="#ffffff" />
        </svg>
      );

    case 'users':
      return (
        <svg width={size} height={size} viewBox="0 0 16 16" shapeRendering="crispEdges">
          <rect x="5" y="2" width="6" height="5" fill="#ffd2a6" stroke="#000" strokeWidth="1" />
          <rect x="2" y="8" width="12" height="6" fill="#008080" stroke="#000" strokeWidth="1" />
        </svg>
      );

    case 'minimize':
      return (
        <svg width={size} height={size} viewBox="0 0 10 10" shapeRendering="crispEdges">
          <rect x="1" y="7" width="7" height="2" fill="#000" />
        </svg>
      );

    case 'maximize':
      return (
        <svg width={size} height={size} viewBox="0 0 10 10" shapeRendering="crispEdges">
          <rect x="1" y="1" width="8" height="8" fill="none" stroke="#000" strokeWidth="1" />
          <rect x="1" y="1" width="8" height="2" fill="#000" />
        </svg>
      );

    case 'restore':
      return (
        <svg width={size} height={size} viewBox="0 0 10 10" shapeRendering="crispEdges">
          <rect x="3" y="1" width="6" height="6" fill="none" stroke="#000" strokeWidth="1" />
          <rect x="3" y="1" width="6" height="2" fill="#000" />
          <rect x="1" y="3" width="6" height="6" fill="#c0c0c0" stroke="#000" strokeWidth="1" />
          <rect x="1" y="3" width="6" height="2" fill="#000" />
        </svg>
      );

    case 'close':
      return (
        <svg width={size} height={size} viewBox="0 0 10 10" shapeRendering="crispEdges">
          <path d="M1.5 1.5 L8.5 8.5 M8.5 1.5 L1.5 8.5" stroke="#000" strokeWidth="1.6" />
        </svg>
      );

    case 'refresh':
      return (
        <svg width={size} height={size} viewBox="0 0 16 16" shapeRendering="crispEdges">
          <path d="M12 5 A5 5 0 1 0 13 9" fill="none" stroke="#000" strokeWidth="1.8" />
          <polygon points="10,2 14,5 10,7" fill="#000" />
        </svg>
      );

    case 'board':
      return (
        <svg width={size} height={size} viewBox="0 0 32 32" shapeRendering="crispEdges">
          <rect x="4" y="4" width="24" height="24" fill="#ffffc8" stroke="#000000" strokeWidth="2" />
          <rect x="4" y="4" width="24" height="5" fill="#000080" />
          <rect x="8" y="12" width="16" height="2" fill="#404040" />
          <rect x="8" y="16" width="13" height="2" fill="#404040" />
          <rect x="8" y="20" width="15" height="2" fill="#404040" />
          <rect x="20" y="22" width="6" height="4" fill="#ff5555" stroke="#000" strokeWidth="1" />
        </svg>
      );

    case 'notepad':
      return (
        <svg width={size} height={size} viewBox="0 0 32 32" shapeRendering="crispEdges">
          <rect x="6" y="4" width="20" height="25" fill="#ffffff" stroke="#000000" strokeWidth="2" />
          <rect x="6" y="4" width="20" height="6" fill="#008080" stroke="#000000" strokeWidth="2" />
          <rect x="9" y="2" width="2" height="4" fill="#c0c0c0" stroke="#000000" strokeWidth="1" />
          <rect x="15" y="2" width="2" height="4" fill="#c0c0c0" stroke="#000000" strokeWidth="1" />
          <rect x="21" y="2" width="2" height="4" fill="#c0c0c0" stroke="#000000" strokeWidth="1" />
          <rect x="9" y="13" width="14" height="2" fill="#000080" />
          <rect x="9" y="17" width="12" height="2" fill="#404040" />
          <rect x="9" y="21" width="14" height="2" fill="#404040" />
          <rect x="9" y="25" width="9" height="2" fill="#808080" />
        </svg>
      );

    case 'file-txt':
      return (
        <svg width={size} height={size} viewBox="0 0 32 32" shapeRendering="crispEdges">
          <polygon
            points="6,3 20,3 26,9 26,29 6,29"
            fill="#ffffff"
            stroke="#000000"
            strokeWidth="2"
            strokeLinejoin="miter"
          />
          <polygon points="20,3 20,9 26,9" fill="#c0c0c0" stroke="#000000" strokeWidth="1.5" />
          <rect x="9" y="12" width="12" height="2" fill="#000080" />
          <rect x="9" y="16" width="14" height="2" fill="#404040" />
          <rect x="9" y="20" width="11" height="2" fill="#404040" />
          <rect x="9" y="24" width="13" height="2" fill="#808080" />
        </svg>
      );

    case 'file-png':
      return (
        <svg width={size} height={size} viewBox="0 0 32 32" shapeRendering="crispEdges">
          <polygon
            points="6,3 20,3 26,9 26,29 6,29"
            fill="#ffffff"
            stroke="#000000"
            strokeWidth="2"
            strokeLinejoin="miter"
          />
          <polygon points="20,3 20,9 26,9" fill="#c0c0c0" stroke="#000000" strokeWidth="1.5" />
          <rect x="9" y="12" width="14" height="13" fill="#bfe8ff" stroke="#000000" strokeWidth="1" />
          <rect x="19" y="14" width="3" height="3" fill="#ffdd00" />
          <polygon points="10,24 14,17 18,24" fill="#008000" />
          <polygon points="15,24 19,19 22,24" fill="#00a040" />
        </svg>
      );

    case 'file-gif':
      return (
        <svg width={size} height={size} viewBox="0 0 32 32" shapeRendering="crispEdges">
          <polygon
            points="6,3 20,3 26,9 26,29 6,29"
            fill="#ffffff"
            stroke="#000000"
            strokeWidth="2"
            strokeLinejoin="miter"
          />
          <polygon points="20,3 20,9 26,9" fill="#c0c0c0" stroke="#000000" strokeWidth="1.5" />
          <rect x="9" y="11" width="14" height="9" fill="#202060" stroke="#000000" strokeWidth="1" />
          <rect x="11" y="13" width="3" height="3" fill="#ff55aa" />
          <rect x="15" y="14" width="3" height="3" fill="#55ffff" />
          <rect x="19" y="13" width="2" height="3" fill="#ffff55" />
          <rect x="8" y="21" width="16" height="6" fill="#008080" />
          <text
            x="16"
            y="26"
            textAnchor="middle"
            fill="#ffffff"
            fontSize="5.5"
            fontWeight="bold"
            fontFamily="MS Sans Serif, Arial, sans-serif"
          >
            GIF
          </text>
        </svg>
      );

    case 'paint':
      return (
        <svg width={size} height={size} viewBox="0 0 32 32" shapeRendering="crispEdges">
          <rect x="5" y="14" width="17" height="14" fill="#e6e6e6" stroke="#000000" strokeWidth="2" />
          <rect x="5" y="14" width="17" height="4" fill="#c0c0c0" stroke="#000000" strokeWidth="1" />
          <rect x="8" y="20" width="4" height="4" fill="#ff2020" />
          <rect x="13" y="20" width="4" height="4" fill="#20a030" />
          <rect x="10" y="23" width="4" height="3" fill="#1868d8" />
          <polygon points="18,4 28,6 21,18 15,15" fill="#f0c010" stroke="#000000" strokeWidth="1.5" />
          <polygon points="15,15 21,18 14,22" fill="#ff3366" stroke="#000000" strokeWidth="1.5" />
        </svg>
      );

    case 'image-viewer':
      return (
        <svg width={size} height={size} viewBox="0 0 32 32" shapeRendering="crispEdges">
          <rect x="3" y="5" width="26" height="22" fill="#c0c0c0" stroke="#000000" strokeWidth="2" />
          <rect x="6" y="8" width="20" height="16" fill="#8fd8ff" stroke="#404040" strokeWidth="1" />
          <rect x="20" y="10" width="4" height="4" fill="#ffdd00" />
          <polygon points="7,23 13,14 19,23" fill="#008000" />
          <polygon points="15,23 20,16 25,23" fill="#00a040" />
        </svg>
      );

    case 'chat':
      return (
        <svg width={size} height={size} viewBox="0 0 32 32" shapeRendering="crispEdges">
          <path
            d="M3 5 H22 V18 H12 L7 22 V18 H3 Z"
            fill="#8fd8ff"
            stroke="#000000"
            strokeWidth="2"
            strokeLinejoin="miter"
          />
          <rect x="6" y="9" width="12" height="2" fill="#000080" />
          <rect x="6" y="13" width="8" height="2" fill="#000080" />
          <path
            d="M12 14 H29 V25 H25 V29 L20 25 H12 Z"
            fill="#c9f7c5"
            stroke="#000000"
            strokeWidth="2"
            strokeLinejoin="miter"
          />
          <rect x="15" y="18" width="10" height="2" fill="#006020" />
          <rect x="15" y="21" width="7" height="2" fill="#006020" />
        </svg>
      );

    case 'nudge':
      return (
        <svg width={size} height={size} viewBox="0 0 16 16" shapeRendering="crispEdges">
          <polygon
            points="9,1 3,9 8,9 6,15 13,7 8,7"
            fill="#ffdd00"
            stroke="#000000"
            strokeWidth="1.2"
          />
        </svg>
      );

    case 'postit':
      return (
        <svg width={size} height={size} viewBox="0 0 32 32" shapeRendering="crispEdges">
          <polygon
            points="4,4 28,4 28,22 22,28 4,28"
            fill="#fff69b"
            stroke="#000000"
            strokeWidth="2"
            strokeLinejoin="miter"
          />
          <rect x="4" y="4" width="24" height="5" fill="#ead74b" stroke="#000000" strokeWidth="1.5" />
          <polygon points="22,28 22,22 28,22" fill="#d9c436" stroke="#000000" strokeWidth="1.5" />
          <rect x="8" y="13" width="15" height="2" fill="#5a4f00" />
          <rect x="8" y="17" width="12" height="2" fill="#5a4f00" />
          <rect x="8" y="21" width="10" height="2" fill="#5a4f00" />
        </svg>
      );

    default:
      return (
        <svg width={size} height={size} viewBox="0 0 16 16" shapeRendering="crispEdges">
          <rect x="2" y="2" width="12" height="12" fill="#dfdfdf" stroke="#000" strokeWidth="1" />
        </svg>
      );
  }
};
