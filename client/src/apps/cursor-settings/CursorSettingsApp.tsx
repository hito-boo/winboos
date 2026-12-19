import React, { useRef, useState } from 'react';
import {
  DEFAULT_CURSOR_CONFIG,
  MAX_CURSOR_DATA_URL_LENGTH,
  sanitizeImageUrl,
  type CursorConfig,
  type CursorPresetId,
  type CursorTrailType,
} from '@winboos/shared';
import { TrailVisuals, useCursorTrailController } from '../../os/CursorLayer';
import { WinColorPicker } from '../../os/WinColorPicker';
import { WinSelect } from '../../os/WinSelect';
import { CURSOR_PRESETS, CursorGraphic, getCursorHotspotOffset } from '../../os/cursors';
import { optimizeCursorImage } from '../../os/imageUtils';
import { useOS } from '../../os/store';
import type { AppComponentProps } from '../logon/LogonApp';

const TRAIL_OPTIONS: readonly { value: CursorTrailType; label: string }[] = [
  { value: 'none', label: 'Sem rastro (Padrão)' },
  { value: 'classic-win98', label: 'Clássico Win98 (Fantasmas)' },
  { value: 'sparkles', label: 'Brilhos / Pixels' },
  { value: 'ribbon', label: 'Fita / Linha' },
];

export const CursorSettingsApp: React.FC<AppComponentProps> = ({ onClose }) => {
  const { userProfile, setCursorConfig } = useOS();
  const [draft, setDraft] = useState<CursorConfig>(() => ({ ...userProfile.cursor }));
  const [isHoveringPreview, setIsHoveringPreview] = useState(false);
  const [uploadError, setUploadError] = useState<string | null>(null);
  const fileInputRef = useRef<HTMLInputElement | null>(null);
  const previewCursorRef = useRef<HTMLDivElement | null>(null);

  const { points: previewPoints, pushPoint, clearTrail } = useCursorTrailController(draft);
  const hotspot = getCursorHotspotOffset(draft);

  const handlePresetChange = (preset: CursorPresetId) => {
    setUploadError(null);
    setDraft((prev) => ({ ...prev, preset }));
  };

  const handleFileUpload = async (e: React.ChangeEvent<HTMLInputElement>) => {
    const file = e.target.files?.[0];
    if (!file) return;
    if (!file.type.startsWith('image/') && !file.name.toLowerCase().endsWith('.gif')) {
      setUploadError('Envie uma imagem válida (PNG, JPG, WebP, SVG ou GIF animado).');
      return;
    }
    if (file.size > 5 * 1024 * 1024) {
      setUploadError('Use uma imagem menor que 5 MB (GIFs animados até 120 KB).');
      return;
    }
    setUploadError(null);
    try {
      const optimizedDataUrl = await optimizeCursorImage(file, 64);
      setDraft((prev) => ({
        ...prev,
        preset: 'custom-image',
        customImageUrl: optimizedDataUrl,
      }));
    } catch (err) {
      setUploadError(
        err instanceof Error ? err.message : 'Não foi possível processar a imagem do cursor.',
      );
    } finally {
      e.target.value = '';
    }
  };

  const validateBeforeSave = (): boolean => {
    if (
      draft.preset === 'custom-image' &&
      draft.customImageUrl?.trim() &&
      !sanitizeImageUrl(draft.customImageUrl, { maxDataUrlLength: MAX_CURSOR_DATA_URL_LENGTH })
    ) {
      setUploadError('Use uma URL https:// válida ou faça upload de uma imagem local.');
      return false;
    }
    return true;
  };

  const handleApply = () => {
    if (!validateBeforeSave()) return;
    setCursorConfig(draft);
  };

  const handleOk = () => {
    if (!validateBeforeSave()) return;
    setCursorConfig(draft);
    onClose();
  };

  const handleReset = () => {
    setUploadError(null);
    setDraft({ ...DEFAULT_CURSOR_CONFIG });
  };

  const handlePreviewMove = (e: React.PointerEvent<HTMLDivElement>) => {
    const rect = e.currentTarget.getBoundingClientRect();
    const x = e.clientX - rect.left;
    const y = e.clientY - rect.top;
    if (!isHoveringPreview) {
      setIsHoveringPreview(true);
    }
    if (previewCursorRef.current) {
      previewCursorRef.current.style.transform = `translate3d(${x - hotspot.x}px, ${y - hotspot.y}px, 0)`;
    }
    pushPoint(x, y);
  };

  const handlePreviewLeave = () => {
    setIsHoveringPreview(false);
    clearTrail();
  };

  return (
    <div className="w98-col" style={{ height: '100%' }}>
      {/* Live interactive preview box */}
      <fieldset className="w98-fieldset">
        <legend>Pré-visualização ao vivo (mova o mouse aqui dentro)</legend>
        <div
          className="cursor-preview-box"
          data-cursor-preview-zone="true"
          onPointerDown={handlePreviewMove}
          onPointerMove={handlePreviewMove}
          onPointerUp={(e) => {
            if (e.pointerType === 'touch') handlePreviewLeave();
          }}
          onPointerLeave={handlePreviewLeave}
          onPointerCancel={handlePreviewLeave}
        >
          <TrailVisuals config={draft} points={previewPoints} hotspot={hotspot} />
          <div
            ref={previewCursorRef}
            style={{
              position: 'absolute',
              left: 0,
              top: 0,
              willChange: 'transform',
              display: isHoveringPreview ? 'block' : 'none',
              pointerEvents: 'none',
            }}
          >
            <CursorGraphic config={draft} />
          </div>
          {!isHoveringPreview && (
            <div
              style={{
                position: 'absolute',
                inset: 0,
                display: 'flex',
                flexDirection: 'column',
                alignItems: 'center',
                justifyContent: 'center',
                gap: 8,
                color: '#ffffff',
                textShadow: '1px 1px 0 #000',
                pointerEvents: 'none',
              }}
            >
              <CursorGraphic config={draft} />
              <span>Passe o mouse aqui para testar o cursor e o rastro</span>
            </div>
          )}
        </div>
      </fieldset>

      <div className="w98-cursor-grid">
        {/* Left: Presets & Custom Image */}
        <fieldset className="w98-fieldset">
          <legend>Formato do Cursor</legend>
          <div className="w98-col" style={{ gap: 6 }}>
            <div
              className="w98-list-box"
              style={{ height: 152 }}
              role="listbox"
              aria-label="Presets de cursor"
            >
              {CURSOR_PRESETS.map((p) => {
                const selected = draft.preset === p.id;
                return (
                  <button
                    key={p.id}
                    type="button"
                    role="option"
                    aria-selected={selected}
                    className={`w98-list-item ${selected ? 'is-selected' : ''}`}
                    onClick={() => handlePresetChange(p.id)}
                  >
                    <span style={{ width: 18, display: 'inline-flex', justifyContent: 'center' }}>
                      <CursorGraphic config={{ ...draft, preset: p.id }} sizeOverride={15} />
                    </span>
                    <span>{p.label}</span>
                  </button>
                );
              })}
            </div>

            <div className="w98-col" style={{ gap: 4 }}>
              <span style={{ fontSize: 10 }}>URL da imagem (PNG, WebP ou GIF):</span>
              <div className="w98-row" style={{ gap: 4 }}>
                <input
                  type="url"
                  className="w98-input"
                  style={{ flex: 1, minWidth: 0 }}
                  placeholder="https://exemplo.com/imagem.gif"
                  value={
                    draft.customImageUrl && !draft.customImageUrl.startsWith('data:')
                      ? draft.customImageUrl
                      : ''
                  }
                  onChange={(e) => {
                    const val = e.target.value;
                    const trimmed = val.trim();
                    if (
                      trimmed &&
                      !sanitizeImageUrl(trimmed, { maxDataUrlLength: MAX_CURSOR_DATA_URL_LENGTH })
                    ) {
                      setUploadError('Use uma URL https:// válida (ex.: https://exemplo.com/imagem.gif).');
                    } else {
                      setUploadError(null);
                    }
                    setDraft((prev) => ({
                      ...prev,
                      preset: trimmed ? 'custom-image' : prev.preset,
                      customImageUrl: val,
                    }));
                  }}
                />
                <input
                  ref={fileInputRef}
                  type="file"
                  accept="image/*,.gif"
                  style={{ display: 'none' }}
                  onChange={handleFileUpload}
                />
                <button
                  type="button"
                  className="w98-btn w98-btn-sm"
                  onClick={() => fileInputRef.current?.click()}
                  title="Enviar imagem ou GIF animado do computador"
                >
                  Upload...
                </button>
              </div>
            </div>
            {uploadError && <div style={{ color: '#a00000' }}>{uploadError}</div>}
          </div>
        </fieldset>

        {/* Right: Colors, Size & Trail */}
        <fieldset className="w98-fieldset">
          <legend>Aparência e Rastro</legend>
          <div className="w98-col" style={{ gap: 6 }}>
            <div className="w98-row" style={{ justifyContent: 'space-between' }}>
              <div className="w98-row" style={{ gap: 4 }}>
                <span>Cor:</span>
                <WinColorPicker
                  ariaLabel="Escolher cor do cursor"
                  value={draft.fillColor}
                  onChange={(hex) => setDraft((prev) => ({ ...prev, fillColor: hex }))}
                />
              </div>

              <div className="w98-row" style={{ gap: 4 }}>
                <span>Borda:</span>
                <WinColorPicker
                  ariaLabel="Escolher cor da borda do cursor"
                  value={draft.strokeColor}
                  onChange={(hex) => setDraft((prev) => ({ ...prev, strokeColor: hex }))}
                />
              </div>
            </div>

            <label className="w98-col" style={{ gap: 2 }}>
              <div className="w98-row" style={{ justifyContent: 'space-between' }}>
                <span>Espessura da borda:</span>
                <span>{draft.strokeWidth.toFixed(1)}px</span>
              </div>
              <input
                type="range"
                className="w98-range"
                min={0}
                max={3.5}
                step={0.5}
                value={draft.strokeWidth}
                onChange={(e) =>
                  setDraft((prev) => ({ ...prev, strokeWidth: Number(e.target.value) }))
                }
              />
            </label>

            <label className="w98-col" style={{ gap: 2 }}>
              <div className="w98-row" style={{ justifyContent: 'space-between' }}>
                <span>Tamanho:</span>
                <span>{draft.size}px</span>
              </div>
              <input
                type="range"
                className="w98-range"
                min={16}
                max={48}
                step={2}
                value={draft.size}
                onChange={(e) =>
                  setDraft((prev) => ({ ...prev, size: Number(e.target.value) }))
                }
              />
            </label>

            <div className="w98-col" style={{ gap: 3 }}>
              <span>Efeito de rastro:</span>
              <WinSelect
                ariaLabel="Efeito de rastro do cursor"
                value={draft.trail}
                options={TRAIL_OPTIONS}
                onChange={(nextTrail) =>
                  setDraft((prev) => ({ ...prev, trail: nextTrail }))
                }
              />
            </div>

            <label className="w98-col" style={{ gap: 2 }}>
              <div className="w98-row" style={{ justifyContent: 'space-between' }}>
                <span>Intensidade do rastro:</span>
                <span>{draft.trailIntensity}/10</span>
              </div>
              <input
                type="range"
                className="w98-range"
                min={1}
                max={10}
                step={1}
                disabled={draft.trail === 'none'}
                value={draft.trailIntensity}
                onChange={(e) =>
                  setDraft((prev) => ({ ...prev, trailIntensity: Number(e.target.value) }))
                }
              />
            </label>
          </div>
        </fieldset>
      </div>

      <div className="w98-dialog-footer-split">
        <button type="button" className="w98-btn" onClick={handleReset}>
          Restaurar Padrão
        </button>

        <div className="w98-row" style={{ gap: 6 }}>
          <button type="button" className="w98-btn is-default" onClick={handleOk}>
            OK
          </button>
          <button type="button" className="w98-btn" onClick={onClose}>
            Cancelar
          </button>
          <button type="button" className="w98-btn" onClick={handleApply}>
            Aplicar
          </button>
        </div>
      </div>
    </div>
  );
};
