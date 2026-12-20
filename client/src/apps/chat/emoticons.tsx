import React from 'react';

export interface RetroEmoticonDef {
  code: string;
  label: string;
}

export const RETRO_EMOTICONS: readonly RetroEmoticonDef[] = [
  { code: ':)', label: 'Sorriso' },
  { code: ':D', label: 'Risada' },
  { code: ';)', label: 'Piscadinha' },
  { code: ':P', label: 'Língua' },
  { code: '<3', label: 'Coração' },
  { code: ':O', label: 'Surpreso' },
  { code: 'B)', label: 'Óculos escuros' },
  { code: ':S', label: 'Confuso' },
  { code: ':(', label: 'Triste' },
  { code: ":'(", label: 'Chorando' },
] as const;

export const EmoticonGlyph: React.FC<{ code: string; size?: number }> = ({ code, size = 15 }) => {
  switch (code) {
    case ':)':
      return (
        <svg width={size} height={size} viewBox="0 0 16 16" shapeRendering="crispEdges" aria-label="Sorriso">
          <circle cx="8" cy="8" r="6.5" fill="#ffdd33" stroke="#000000" strokeWidth="1.2" />
          <rect x="5" y="5" width="2" height="2" fill="#000000" />
          <rect x="9" y="5" width="2" height="2" fill="#000000" />
          <path d="M5 10 Q8 13 11 10" fill="none" stroke="#000000" strokeWidth="1.4" />
        </svg>
      );

    case ':D':
      return (
        <svg width={size} height={size} viewBox="0 0 16 16" shapeRendering="crispEdges" aria-label="Risada">
          <circle cx="8" cy="8" r="6.5" fill="#ffdd33" stroke="#000000" strokeWidth="1.2" />
          <rect x="5" y="5" width="2" height="2" fill="#000000" />
          <rect x="9" y="5" width="2" height="2" fill="#000000" />
          <path d="M4.5 9 H11.5 C11.5 12.5 4.5 12.5 4.5 9 Z" fill="#ffffff" stroke="#000000" strokeWidth="1.1" />
        </svg>
      );

    case ';)':
      return (
        <svg width={size} height={size} viewBox="0 0 16 16" shapeRendering="crispEdges" aria-label="Piscadinha">
          <circle cx="8" cy="8" r="6.5" fill="#ffdd33" stroke="#000000" strokeWidth="1.2" />
          <rect x="5" y="5" width="2" height="2" fill="#000000" />
          <rect x="9" y="6" width="3" height="1.2" fill="#000000" />
          <path d="M5 10 Q8 13 11 10" fill="none" stroke="#000000" strokeWidth="1.4" />
        </svg>
      );

    case ':P':
      return (
        <svg width={size} height={size} viewBox="0 0 16 16" shapeRendering="crispEdges" aria-label="Língua">
          <circle cx="8" cy="8" r="6.5" fill="#ffdd33" stroke="#000000" strokeWidth="1.2" />
          <rect x="5" y="5" width="2" height="2" fill="#000000" />
          <rect x="9" y="5" width="2" height="2" fill="#000000" />
          <rect x="5" y="9" width="6" height="1.3" fill="#000000" />
          <rect x="7" y="10" width="3" height="3.5" fill="#ff5588" stroke="#000000" strokeWidth="0.9" />
        </svg>
      );

    case '<3':
      return (
        <svg width={size} height={size} viewBox="0 0 16 16" shapeRendering="crispEdges" aria-label="Coração">
          <path
            d="M8 14 L2.5 8.5 C1 6.5 2 3.2 4.8 3.2 C6.4 3.2 7.4 4.1 8 5.2 C8.6 4.1 9.6 3.2 11.2 3.2 C14 3.2 15 6.5 13.5 8.5 Z"
            fill="#ee2233"
            stroke="#000000"
            strokeWidth="1.2"
          />
          <rect x="4" y="5" width="2" height="2" fill="#ff99aa" />
        </svg>
      );

    case ':O':
      return (
        <svg width={size} height={size} viewBox="0 0 16 16" shapeRendering="crispEdges" aria-label="Surpreso">
          <circle cx="8" cy="8" r="6.5" fill="#ffdd33" stroke="#000000" strokeWidth="1.2" />
          <rect x="5" y="4.8" width="2" height="2" fill="#000000" />
          <rect x="9" y="4.8" width="2" height="2" fill="#000000" />
          <circle cx="8" cy="10.8" r="2.2" fill="#800000" stroke="#000000" strokeWidth="1" />
        </svg>
      );

    case 'B)':
      return (
        <svg width={size} height={size} viewBox="0 0 16 16" shapeRendering="crispEdges" aria-label="Óculos escuros">
          <circle cx="8" cy="8" r="6.5" fill="#ffdd33" stroke="#000000" strokeWidth="1.2" />
          <rect x="3" y="5" width="4.5" height="3" fill="#101010" />
          <rect x="8.5" y="5" width="4.5" height="3" fill="#101010" />
          <rect x="7" y="5.5" width="2" height="1" fill="#101010" />
          <rect x="4" y="5.6" width="1.2" height="1" fill="#ffffff" />
          <rect x="9.5" y="5.6" width="1.2" height="1" fill="#ffffff" />
          <path d="M5.5 10.5 Q8 12.5 10.5 10.5" fill="none" stroke="#000000" strokeWidth="1.3" />
        </svg>
      );

    case ':S':
      return (
        <svg width={size} height={size} viewBox="0 0 16 16" shapeRendering="crispEdges" aria-label="Confuso">
          <circle cx="8" cy="8" r="6.5" fill="#ffdd33" stroke="#000000" strokeWidth="1.2" />
          <rect x="5" y="5" width="2" height="2" fill="#000000" />
          <rect x="9" y="5" width="2" height="2" fill="#000000" />
          <path d="M4.5 11 L6.5 9.8 L8.5 11.2 L11 9.8" fill="none" stroke="#000000" strokeWidth="1.3" />
        </svg>
      );

    case ':(':
      return (
        <svg width={size} height={size} viewBox="0 0 16 16" shapeRendering="crispEdges" aria-label="Triste">
          <circle cx="8" cy="8" r="6.5" fill="#ffdd33" stroke="#000000" strokeWidth="1.2" />
          <rect x="5" y="5" width="2" height="2" fill="#000000" />
          <rect x="9" y="5" width="2" height="2" fill="#000000" />
          <path d="M5 12 Q8 9 11 12" fill="none" stroke="#000000" strokeWidth="1.4" />
        </svg>
      );

    case ":'(":
      return (
        <svg width={size} height={size} viewBox="0 0 16 16" shapeRendering="crispEdges" aria-label="Chorando">
          <circle cx="8" cy="8" r="6.5" fill="#ffdd33" stroke="#000000" strokeWidth="1.2" />
          <rect x="5" y="5" width="2" height="2" fill="#000000" />
          <rect x="9" y="5" width="2" height="2" fill="#000000" />
          <rect x="10.5" y="7.5" width="1.8" height="3" fill="#2090ff" />
          <path d="M5 12 Q8 9.2 11 12" fill="none" stroke="#000000" strokeWidth="1.3" />
        </svg>
      );

    default:
      return <span>{code}</span>;
  }
};

// Longest tokens first so ":'(" matches before ":("
const EMOTICON_REGEX = /(:'\(|:\)|:D|;\)|:P|<3|:O|B\)|:S|:\()/g;

export function renderTextWithEmoticons(text: string): React.ReactNode[] {
  const parts = text.split(EMOTICON_REGEX);
  const nodes: React.ReactNode[] = [];
  for (let i = 0; i < parts.length; i += 1) {
    const part = parts[i];
    if (!part) continue;
    if (i % 2 === 1) {
      nodes.push(
        <span key={`emo-${i}`} className="w98-chat-emoticon" title={part}>
          <EmoticonGlyph code={part} size={14} />
        </span>,
      );
    } else {
      nodes.push(<React.Fragment key={`txt-${i}`}>{part}</React.Fragment>);
    }
  }
  return nodes;
}
