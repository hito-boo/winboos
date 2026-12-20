import React, { useRef, useState } from 'react';
import {
  DEFAULT_WALLPAPER_CONFIG,
  WIN98_COLOR_PALETTE,
  sanitizeImageUrl,
  type WallpaperConfig,
  type WallpaperFitMode,
  type WallpaperPresetId,
} from '@winboos/shared';
import { WinColorPicker } from '../../os/WinColorPicker';
import { WinSelect } from '../../os/WinSelect';
import { optimizeWallpaperImage } from '../../os/imageUtils';
import { useOS } from '../../os/store';
import { WALLPAPER_PRESETS, getWallpaperStyle } from '../../os/wallpapers';
import type { AppComponentProps } from '../logon/LogonApp';

type TabKey = 'wallpaper' | 'color';

const FIT_OPTIONS: readonly { value: WallpaperFitMode; label: string }[] = [
  { value: 'center', label: 'Centralizar' },
  { value: 'tile', label: 'Lado a lado' },
  { value: 'stretch', label: 'Estender' },
  { value: 'fit', label: 'Ajustar' },
];

export const DisplayPropertiesApp: React.FC<AppComponentProps> = ({ onClose }) => {
  const { wallpaper, setWallpaper } = useOS();
  const [draft, setDraft] = useState<WallpaperConfig>(() => ({ ...wallpaper }));
  const [activeTab, setActiveTab] = useState<TabKey>('wallpaper');
  const [uploadError, setUploadError] = useState<string | null>(null);
  const fileInputRef = useRef<HTMLInputElement | null>(null);

  const selectNone = () => {
    setUploadError(null);
    setDraft((prev) => ({
      ...prev,
      type: 'solid',
    }));
  };

  const selectPreset = (presetId: WallpaperPresetId) => {
    setUploadError(null);
    const meta = WALLPAPER_PRESETS.find((p) => p.id === presetId);
    setDraft((prev) => ({
      ...prev,
      type: 'preset',
      presetId,
      fitMode: meta ? meta.defaultFit : prev.fitMode,
    }));
  };

  const handleImageUrlChange = (url: string) => {
    const trimmed = url.trim();
    if (trimmed && !sanitizeImageUrl(trimmed)) {
      setUploadError('Use uma URL https:// válida (ex.: https://exemplo.com/imagem.gif).');
    } else {
      setUploadError(null);
    }
    setDraft((prev) => ({
      ...prev,
      type: trimmed ? 'image' : 'solid',
      imageUrl: url,
    }));
  };

  const handleFileUpload = async (e: React.ChangeEvent<HTMLInputElement>) => {
    const file = e.target.files?.[0];
    if (!file) return;
    if (!file.type.startsWith('image/') && !file.name.toLowerCase().endsWith('.gif')) {
      setUploadError('Selecione uma imagem válida (PNG, JPG, WebP, SVG ou GIF animado).');
      return;
    }
    if (file.size > 15 * 1024 * 1024) {
      setUploadError(
        'A imagem deve ter no máximo 15 MB (imagens estáticas são comprimidas; GIFs até 1 MB).',
      );
      return;
    }

    setUploadError(null);
    try {
      const optimizedDataUrl = await optimizeWallpaperImage(file, 1280);
      setDraft((prev) => ({
        ...prev,
        type: 'image',
        imageUrl: optimizedDataUrl,
      }));
    } catch (err) {
      setUploadError(
        err instanceof Error ? err.message : 'Não foi possível processar a imagem selecionada.',
      );
    } finally {
      e.target.value = '';
    }
  };

  const validateBeforeSave = (): boolean => {
    if (draft.type === 'image' && draft.imageUrl && !sanitizeImageUrl(draft.imageUrl)) {
      setUploadError('Informe uma URL https:// válida ou faça upload de uma imagem local.');
      return false;
    }
    return true;
  };

  const handleApply = () => {
    if (!validateBeforeSave()) return;
    setWallpaper(draft);
  };

  const handleOk = () => {
    if (!validateBeforeSave()) return;
    setWallpaper(draft);
    onClose();
  };

  const handleResetDefault = () => {
    setUploadError(null);
    setDraft({ ...DEFAULT_WALLPAPER_CONFIG });
  };

  return (
    <div className="w98-col" style={{ height: '100%' }}>
      <div className="w98-tabs" role="tablist">
        <button
          type="button"
          role="tab"
          aria-selected={activeTab === 'wallpaper'}
          className={`w98-tab ${activeTab === 'wallpaper' ? 'is-active' : ''}`}
          onClick={() => setActiveTab('wallpaper')}
        >
          Plano de Fundo
        </button>
        <button
          type="button"
          role="tab"
          aria-selected={activeTab === 'color'}
          className={`w98-tab ${activeTab === 'color' ? 'is-active' : ''}`}
          onClick={() => setActiveTab('color')}
        >
          Cor da Área de Trabalho
        </button>
      </div>

      <div className="w98-tab-panel w98-col" style={{ flex: 1 }}>
        {/* Mini CRT Monitor Preview */}
        <div className="crt-wrapper">
          <div className="crt-bezel">
            <div
              className="crt-screen"
              style={getWallpaperStyle(draft)}
              aria-label="Pré-visualização do papel de parede"
            >
              <div className="crt-mini-taskbar">
                <div className="crt-mini-start" />
              </div>
            </div>
            <div className="crt-led" />
          </div>
          <div className="crt-stand-neck" />
          <div className="crt-stand-base" />
        </div>

        {activeTab === 'wallpaper' ? (
          <div className="w98-col" style={{ gap: 8 }}>
            <fieldset className="w98-fieldset">
              <legend>Papel de parede (aplicado para toda a sala)</legend>
              <div className="w98-display-row">
                <div
                  className="w98-list-box"
                  style={{ flex: 1, height: 112 }}
                  role="listbox"
                  aria-label="Presets de papel de parede"
                >
                  <button
                    type="button"
                    role="option"
                    aria-selected={draft.type === 'solid'}
                    className={`w98-list-item ${draft.type === 'solid' ? 'is-selected' : ''}`}
                    onClick={selectNone}
                  >
                    (Nenhum - Cor Sólida)
                  </button>
                  {WALLPAPER_PRESETS.map((preset) => {
                    const selected = draft.type === 'preset' && draft.presetId === preset.id;
                    return (
                      <button
                        key={preset.id}
                        type="button"
                        role="option"
                        aria-selected={selected}
                        className={`w98-list-item ${selected ? 'is-selected' : ''}`}
                        onClick={() => selectPreset(preset.id)}
                      >
                        {preset.label}
                      </button>
                    );
                  })}
                  {draft.type === 'image' && (
                    <button
                      type="button"
                      role="option"
                      aria-selected
                      className="w98-list-item is-selected"
                      onClick={() => undefined}
                    >
                      Imagem Personalizada
                    </button>
                  )}
                </div>

                <div className="w98-col w98-display-controls">
                  <div className="w98-col" style={{ gap: 3 }}>
                    <span>Exibição:</span>
                    <WinSelect
                      ariaLabel="Modo de exibição do papel de parede"
                      value={draft.fitMode}
                      disabled={draft.type === 'solid'}
                      options={FIT_OPTIONS}
                      onChange={(nextFit) =>
                        setDraft((prev) => ({
                          ...prev,
                          fitMode: nextFit,
                        }))
                      }
                    />
                  </div>

                  <input
                    ref={fileInputRef}
                    type="file"
                    accept="image/*,.gif"
                    style={{ display: 'none' }}
                    onChange={handleFileUpload}
                  />
                  <button
                    type="button"
                    className="w98-btn"
                    onClick={() => fileInputRef.current?.click()}
                    title="Enviar imagem ou GIF animado do computador"
                  >
                    Upload...
                  </button>
                  <span style={{ fontSize: 10, color: '#404040', lineHeight: 1.25 }}>
                    PNG, JPG, WebP ou GIF animado (até 1 MB).
                  </span>
                </div>
              </div>

              <div className="w98-row" style={{ marginTop: 8 }}>
                <span style={{ whiteSpace: 'nowrap' }}>URL da imagem:</span>
                <input
                  type="url"
                  className="w98-input"
                  style={{ flex: 1 }}
                  placeholder="https://exemplo.com/imagem.gif"
                  value={
                    draft.type === 'image' && !draft.imageUrl?.startsWith('data:')
                      ? draft.imageUrl || ''
                      : ''
                  }
                  onChange={(e) => handleImageUrlChange(e.target.value)}
                />
              </div>

              {uploadError && (
                <div style={{ color: '#a00000', marginTop: 4 }}>{uploadError}</div>
              )}
            </fieldset>
          </div>
        ) : (
          <fieldset className="w98-fieldset">
            <legend>Paleta clássica Windows 98 &amp; cor personalizada</legend>
            <div className="w98-col" style={{ gap: 8 }}>
              <div className="w98-palette-grid">
                {WIN98_COLOR_PALETTE.map((hex) => (
                  <button
                    key={hex}
                    type="button"
                    className={`w98-swatch ${
                      draft.backgroundColor.toLowerCase() === hex.toLowerCase()
                        ? 'is-selected'
                        : ''
                    }`}
                    style={{ backgroundColor: hex }}
                    title={hex}
                    aria-label={`Cor ${hex}`}
                    onClick={() =>
                      setDraft((prev) => ({
                        ...prev,
                        backgroundColor: hex,
                      }))
                    }
                  />
                ))}
              </div>

              <div className="w98-row" style={{ justifyContent: 'space-between' }}>
                <div className="w98-row">
                  <span>Cor livre:</span>
                  <WinColorPicker
                    ariaLabel="Escolher cor livre da área de trabalho"
                    value={draft.backgroundColor}
                    onChange={(hex) =>
                      setDraft((prev) => ({
                        ...prev,
                        backgroundColor: hex,
                      }))
                    }
                  />
                  <code>{draft.backgroundColor.toUpperCase()}</code>
                </div>

                <button
                  type="button"
                  className="w98-btn w98-btn-sm"
                  disabled={draft.type === 'solid'}
                  title="Remove a imagem ou preset atual e deixa o fundo apenas com a cor sólida selecionada"
                  onClick={() =>
                    setDraft((prev) => ({
                      ...prev,
                      type: 'solid',
                    }))
                  }
                >
                  Remover papel de parede
                </button>
              </div>
            </div>
          </fieldset>
        )}
      </div>

      <div className="w98-dialog-footer-split">
        <button type="button" className="w98-btn" onClick={handleResetDefault}>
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
