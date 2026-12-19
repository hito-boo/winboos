import React, { useEffect, useRef, useState } from 'react';
import { createPortal } from 'react-dom';

export interface WinSelectOption<T extends string> {
  value: T;
  label: string;
}

interface WinSelectProps<T extends string> {
  value: T;
  options: readonly WinSelectOption<T>[];
  onChange: (value: T) => void;
  disabled?: boolean;
  ariaLabel?: string;
}

export function WinSelect<T extends string>({
  value,
  options,
  onChange,
  disabled = false,
  ariaLabel,
}: WinSelectProps<T>) {
  const [open, setOpen] = useState(false);
  const [menuRect, setMenuRect] = useState<{ left: number; top: number; width: number } | null>(
    null,
  );
  const triggerRef = useRef<HTMLButtonElement | null>(null);
  const menuRef = useRef<HTMLDivElement | null>(null);

  const selected = options.find((opt) => opt.value === value) ?? options[0];

  const updateMenuPosition = () => {
    const el = triggerRef.current;
    if (!el) return;
    const rect = el.getBoundingClientRect();
    const estimatedH = Math.min(180, options.length * 22 + 4);
    const spaceBelow = window.innerHeight - rect.bottom;
    const openAbove = spaceBelow < estimatedH + 8 && rect.top > estimatedH + 8;
    setMenuRect({
      left: rect.left,
      top: openAbove ? rect.top - estimatedH : rect.bottom,
      width: rect.width,
    });
  };

  const toggleOpen = () => {
    if (disabled) return;
    if (!open) {
      updateMenuPosition();
      setOpen(true);
    } else {
      setOpen(false);
    }
  };

  useEffect(() => {
    if (!open) return;

    const handleOutsidePointerDown = (e: PointerEvent) => {
      const target = e.target as Node;
      if (triggerRef.current?.contains(target) || menuRef.current?.contains(target)) {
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

    const handleReposition = () => updateMenuPosition();

    window.addEventListener('pointerdown', handleOutsidePointerDown);
    window.addEventListener('keydown', handleKeyDown);
    window.addEventListener('resize', handleReposition);
    window.addEventListener('scroll', handleReposition, true);
    return () => {
      window.removeEventListener('pointerdown', handleOutsidePointerDown);
      window.removeEventListener('keydown', handleKeyDown);
      window.removeEventListener('resize', handleReposition);
      window.removeEventListener('scroll', handleReposition, true);
    };
  }, [open, options.length]);

  return (
    <div className="w98-custom-select">
      <button
        ref={triggerRef}
        type="button"
        disabled={disabled}
        className="w98-custom-select-trigger"
        aria-haspopup="listbox"
        aria-expanded={open}
        aria-label={ariaLabel}
        onClick={toggleOpen}
      >
        <span className="w98-custom-select-value">{selected?.label ?? ''}</span>
        <span className="w98-custom-select-arrow" aria-hidden="true">
          <svg width="8" height="6" viewBox="0 0 8 6" shapeRendering="crispEdges">
            <polygon points="0,1 8,1 4,5" fill={disabled ? '#808080' : '#000000'} />
          </svg>
        </span>
      </button>

      {open &&
        menuRect &&
        createPortal(
          <div
            ref={menuRef}
            role="listbox"
            className="w98-custom-select-menu"
            style={{
              left: menuRect.left,
              top: menuRect.top,
              width: menuRect.width,
            }}
          >
            {options.map((opt) => {
              const isSelected = opt.value === value;
              return (
                <button
                  key={opt.value}
                  type="button"
                  role="option"
                  aria-selected={isSelected}
                  className={`w98-custom-select-option ${isSelected ? 'is-selected' : ''}`}
                  onClick={() => {
                    onChange(opt.value);
                    setOpen(false);
                  }}
                >
                  {opt.label}
                </button>
              );
            })}
          </div>,
          document.body,
        )}
    </div>
  );
}
