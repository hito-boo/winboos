import React, { useCallback, useEffect, useRef, useState } from 'react';
import { createPortal } from 'react-dom';

const QUICK_SWATCHES = [
  '#ffffff',
  '#c0c0c0',
  '#808080',
  '#000000',
  '#ff0000',
  '#ff8000',
  '#ffff00',
  '#00ff00',
  '#00ffff',
  '#0080ff',
  '#0000ff',
  '#8000ff',
  '#ff00ff',
  '#ff66aa',
  '#008080',
  '#000080',
] as const;

interface HsvColor {
  h: number; // 0..360
  s: number; // 0..1
  v: number; // 0..1
}

function clamp(n: number, min: number, max: number): number {
  return Math.max(min, Math.min(max, n));
}

function normalizeHex(raw: string): string | null {
  const trimmed = raw.trim().replace(/^#/, '');
  if (/^[0-9a-fA-F]{6}$/.test(trimmed)) {
    return `#${trimmed.toLowerCase()}`;
  }
  if (/^[0-9a-fA-F]{3}$/.test(trimmed)) {
    const expanded = trimmed
      .split('')
      .map((ch) => ch + ch)
      .join('');
    return `#${expanded.toLowerCase()}`;
  }
  return null;
}

function hexToHsv(hex: string): HsvColor {
  const clean = normalizeHex(hex) ?? '#008080';
  const r = parseInt(clean.slice(1, 3), 16) / 255;
  const g = parseInt(clean.slice(3, 5), 16) / 255;
  const b = parseInt(clean.slice(5, 7), 16) / 255;

  const max = Math.max(r, g, b);
  const min = Math.min(r, g, b);
  const delta = max - min;

  let h = 0;
  if (delta > 0) {
    if (max === r) {
      h = 60 * (((g - b) / delta) % 6);
    } else if (max === g) {
      h = 60 * ((b - r) / delta + 2);
    } else {
      h = 60 * ((r - g) / delta + 4);
    }
  }
  if (h < 0) h += 360;

  const s = max === 0 ? 0 : delta / max;
  const v = max;
  return { h, s, v };
}

function hsvToHex({ h, s, v }: HsvColor): string {
  const hue = ((h % 360) + 360) % 360;
  const c = v * s;
  const x = c * (1 - Math.abs(((hue / 60) % 2) - 1));
  const m = v - c;

  let r1 = 0;
  let g1 = 0;
  let b1 = 0;
  if (hue < 60) {
    r1 = c;
    g1 = x;
  } else if (hue < 120) {
    r1 = x;
    g1 = c;
  } else if (hue < 180) {
    g1 = c;
    b1 = x;
  } else if (hue < 240) {
    g1 = x;
    b1 = c;
  } else if (hue < 300) {
    r1 = x;
    b1 = c;
  } else {
    r1 = c;
    b1 = x;
  }

  const toByte = (val: number) =>
    Math.round(clamp((val + m) * 255, 0, 255))
      .toString(16)
      .padStart(2, '0');

  return `#${toByte(r1)}${toByte(g1)}${toByte(b1)}`;
}

interface WinColorPickerProps {
  value: string;
  onChange: (hex: string) => void;
  ariaLabel?: string;
}

const POPUP_W = 248;
const POPUP_H = 264;

export const WinColorPicker: React.FC<WinColorPickerProps> = ({
  value,
  onChange,
  ariaLabel = 'Escolher cor',
}) => {
  const [open, setOpen] = useState(false);
  const [popupPos, setPopupPos] = useState<{ left: number; top: number } | null>(null);
  const [hsv, setHsv] = useState<HsvColor>(() => hexToHsv(value));
  const [hexInput, setHexInput] = useState<string>(() => (normalizeHex(value) ?? '#008080').toUpperCase());

  const triggerRef = useRef<HTMLButtonElement | null>(null);
  const popupRef = useRef<HTMLDivElement | null>(null);
  const svBoxRef = useRef<HTMLDivElement | null>(null);
  const hueBarRef = useRef<HTMLDivElement | null>(null);
  const hsvRef = useRef<HsvColor>(hsv);
  hsvRef.current = hsv;

  // Keep internal HSV synced when external value changes (e.g. clicking palette swatch or reset)
  useEffect(() => {
    const normalized = normalizeHex(value);
    if (!normalized) return;
    const currentHex = hsvToHex(hsvRef.current);
    if (normalized !== currentHex) {
      const nextHsv = hexToHsv(normalized);
      // Preserve hue if picking pure gray/white/black so the gradient keeps its current hue
      if (nextHsv.s === 0) {
        nextHsv.h = hsvRef.current.h;
      }
      setHsv(nextHsv);
    }
    setHexInput(normalized.toUpperCase());
  }, [value]);

  const updatePopupPosition = useCallback(() => {
    const el = triggerRef.current;
    if (!el) return;
    const rect = el.getBoundingClientRect();
    const margin = 8;

    let left = rect.left;
    if (left + POPUP_W > window.innerWidth - margin) {
      left = Math.max(margin, window.innerWidth - POPUP_W - margin);
    }

    const spaceBelow = window.innerHeight - rect.bottom;
    let top = rect.bottom + 4;
    if (spaceBelow < POPUP_H + margin && rect.top > POPUP_H + margin) {
      top = rect.top - POPUP_H - 4;
    } else if (top + POPUP_H > window.innerHeight - margin) {
      top = Math.max(margin, window.innerHeight - POPUP_H - margin);
    }

    setPopupPos({ left: Math.round(left), top: Math.round(top) });
  }, []);

  const toggleOpen = () => {
    if (!open) {
      updatePopupPosition();
      setOpen(true);
    } else {
      setOpen(false);
    }
  };

  useEffect(() => {
    if (!open) return;

    const handleOutsidePointerDown = (e: PointerEvent) => {
      const target = e.target as Node;
      if (triggerRef.current?.contains(target) || popupRef.current?.contains(target)) {
        return;
      }
      setOpen(false);
    };

    const handleKeyDown = (e: KeyboardEvent) => {
      if (e.key === 'Escape') {
        setOpen(false);
        triggerRef.current?.focus();
      }
    };

    window.addEventListener('pointerdown', handleOutsidePointerDown);
    window.addEventListener('keydown', handleKeyDown);
    window.addEventListener('resize', updatePopupPosition);
    window.addEventListener('scroll', updatePopupPosition, true);
    return () => {
      window.removeEventListener('pointerdown', handleOutsidePointerDown);
      window.removeEventListener('keydown', handleKeyDown);
      window.removeEventListener('resize', updatePopupPosition);
      window.removeEventListener('scroll', updatePopupPosition, true);
    };
  }, [open, updatePopupPosition]);

  const commitHsv = useCallback(
    (next: HsvColor) => {
      hsvRef.current = next;
      setHsv(next);
      const hex = hsvToHex(next);
      setHexInput(hex.toUpperCase());
      onChange(hex);
    },
    [onChange],
  );

  const pickSvFromClientPoint = useCallback(
    (clientX: number, clientY: number) => {
      const box = svBoxRef.current;
      if (!box) return;
      const rect = box.getBoundingClientRect();
      const s = clamp((clientX - rect.left) / rect.width, 0, 1);
      const v = clamp(1 - (clientY - rect.top) / rect.height, 0, 1);
      commitHsv({ h: hsvRef.current.h, s, v });
    },
    [commitHsv],
  );

  const handleSvPointerDown = (e: React.PointerEvent<HTMLDivElement>) => {
    if (e.button !== 0) return;
    e.preventDefault();
    pickSvFromClientPoint(e.clientX, e.clientY);

    const handleMove = (moveEvent: PointerEvent) => {
      pickSvFromClientPoint(moveEvent.clientX, moveEvent.clientY);
    };
    const handleUp = () => {
      window.removeEventListener('pointermove', handleMove);
      window.removeEventListener('pointerup', handleUp);
    };
    window.addEventListener('pointermove', handleMove);
    window.addEventListener('pointerup', handleUp);
  };

  const pickHueFromClientY = useCallback(
    (clientY: number) => {
      const bar = hueBarRef.current;
      if (!bar) return;
      const rect = bar.getBoundingClientRect();
      const ratio = clamp((clientY - rect.top) / rect.height, 0, 1);
      const nextH = ratio * 359.9;
      // If starting from pure white/gray/black, make the chosen hue immediately visible
      const current = hsvRef.current;
      const nextS = current.s < 0.05 ? 1 : current.s;
      const nextV = current.v < 0.05 ? 0.9 : current.v;
      commitHsv({ h: nextH, s: nextS, v: nextV });
    },
    [commitHsv],
  );

  const handleHuePointerDown = (e: React.PointerEvent<HTMLDivElement>) => {
    if (e.button !== 0) return;
    e.preventDefault();
    pickHueFromClientY(e.clientY);

    const handleMove = (moveEvent: PointerEvent) => {
      pickHueFromClientY(moveEvent.clientY);
    };
    const handleUp = () => {
      window.removeEventListener('pointermove', handleMove);
      window.removeEventListener('pointerup', handleUp);
    };
    window.addEventListener('pointermove', handleMove);
    window.addEventListener('pointerup', handleUp);
  };

  const handleHexInputChange = (raw: string) => {
    setHexInput(raw.toUpperCase());
    const valid = normalizeHex(raw);
    if (valid) {
      const nextHsv = hexToHsv(valid);
      hsvRef.current = nextHsv;
      setHsv(nextHsv);
      onChange(valid);
    }
  };

  const currentHex = normalizeHex(value) ?? hsvToHex(hsv);
  const pureHueHex = hsvToHex({ h: hsv.h, s: 1, v: 1 });

  return (
    <>
      <button
        ref={triggerRef}
        type="button"
        className="w98-color-trigger"
        aria-label={ariaLabel}
        aria-expanded={open}
        aria-haspopup="dialog"
        onClick={toggleOpen}
        title={`Cor selecionada: ${currentHex.toUpperCase()} (clique para alterar)`}
      >
        <span className="w98-color-trigger-swatch" style={{ backgroundColor: currentHex }} />
      </button>

      {open &&
        popupPos &&
        createPortal(
          <div
            ref={popupRef}
            role="dialog"
            aria-label={ariaLabel}
            className="w98-color-popup"
            style={{ left: popupPos.left, top: popupPos.top, width: POPUP_W }}
            onPointerDown={(e) => e.stopPropagation()}
          >
            <div className="w98-color-popup-title">
              <span>Selecionar Cor</span>
              <button
                type="button"
                className="w98-win-btn"
                aria-label="Fechar seletor de cor"
                onClick={() => setOpen(false)}
              >
                ×
              </button>
            </div>

            <div className="w98-color-popup-body">
              <div className="w98-color-canvas-row">
                <div
                  ref={svBoxRef}
                  className="w98-color-sv-box"
                  style={{ backgroundColor: pureHueHex }}
                  onPointerDown={handleSvPointerDown}
                  aria-label="Campo de saturação e brilho"
                >
                  <div className="w98-color-sv-white" />
                  <div className="w98-color-sv-black" />
                  <div
                    className="w98-color-sv-cursor"
                    style={{
                      left: `${hsv.s * 100}%`,
                      top: `${(1 - hsv.v) * 100}%`,
                    }}
                  />
                </div>

                <div
                  ref={hueBarRef}
                  className="w98-color-hue-bar"
                  onPointerDown={handleHuePointerDown}
                  aria-label="Barra de matiz"
                >
                  <div
                    className="w98-color-hue-thumb"
                    style={{ top: `${(hsv.h / 360) * 100}%` }}
                  />
                </div>
              </div>

              <div className="w98-color-swatches">
                {QUICK_SWATCHES.map((swatch) => (
                  <button
                    key={swatch}
                    type="button"
                    className={`w98-swatch ${
                      currentHex.toLowerCase() === swatch ? 'is-selected' : ''
                    }`}
                    style={{ backgroundColor: swatch, height: 15 }}
                    title={swatch.toUpperCase()}
                    aria-label={`Cor ${swatch}`}
                    onClick={() => {
                      const nextHsv = hexToHsv(swatch);
                      if (nextHsv.s === 0) {
                        nextHsv.h = hsvRef.current.h;
                      }
                      commitHsv(nextHsv);
                    }}
                  />
                ))}
              </div>

              <div className="w98-row" style={{ justifyContent: 'space-between', gap: 6 }}>
                <div className="w98-row" style={{ gap: 5 }}>
                  <span
                    className="w98-color-preview"
                    style={{ backgroundColor: currentHex }}
                    aria-hidden="true"
                  />
                  <input
                    type="text"
                    className="w98-input"
                    style={{ width: 72, fontFamily: 'Consolas, monospace', fontSize: 11 }}
                    maxLength={7}
                    value={hexInput}
                    aria-label="Código hexadecimal da cor"
                    onChange={(e) => handleHexInputChange(e.target.value)}
                  />
                </div>

                <button
                  type="button"
                  className="w98-btn w98-btn-sm is-default"
                  onClick={() => setOpen(false)}
                >
                  OK
                </button>
              </div>
            </div>
          </div>,
          document.body,
        )}
    </>
  );
};
