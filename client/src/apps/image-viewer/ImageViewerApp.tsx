import React, { useEffect, useMemo, useState } from 'react';
import {
  convertStaticDataUrlToPaintPng,
  isAnimatedGifDataUrl,
} from '../../os/fileImport';
import { useOS } from '../../os/store';
import { loadImageIntoPaintDoc } from '../paint/usePaintSync';
import type { AppComponentProps } from '../registry';
import './image-viewer.css';

const ZOOM_STEPS = [25, 50, 75, 100, 125, 150, 200, 300, 400] as const;

export const ImageViewerApp: React.FC<AppComponentProps> = ({ fileId, onClose }) => {
  const {
    ydoc,
    desktopFiles,
    wallpaper,
    downloadDesktopFile,
    deleteDesktopFile,
    setWallpaper,
    openApp,
  } = useOS();

  const [notice, setNotice] = useState<string | null>(null);
  const [openingPaint, setOpeningPaint] = useState<boolean>(false);
  const [zoomMode, setZoomMode] = useState<'fit' | 'manual'>('fit');
  const [zoomPercent, setZoomPercent] = useState<number>(100);
  const [naturalSize, setNaturalSize] = useState<{ width: number; height: number } | null>(null);

  const file = useMemo(
    () =>
      fileId
        ? desktopFiles.find((f) => f.id === fileId && (f.kind === 'image' || f.kind === 'gif')) ??
          null
        : null,
    [fileId, desktopFiles],
  );

  const isAnimatedGif = useMemo(() => {
    if (!file || file.kind !== 'gif') return false;
    return isAnimatedGifDataUrl(file.content);
  }, [file]);

  useEffect(() => {
    setZoomMode('fit');
    setZoomPercent(100);
    setNaturalSize(null);
  }, [file?.id]);

  useEffect(() => {
    if (!notice) return;
    const timer = window.setTimeout(() => setNotice(null), 2800);
    return () => window.clearTimeout(timer);
  }, [notice]);

  if (!file) {
    return (
      <div className="w98-viewer">
        <div className="w98-viewer-stage">
          <div className="w98-viewer-empty w98-col">
            <strong>Imagem indisponível</strong>
            <span>Este arquivo foi removido da Área de Trabalho da sala.</span>
            <div>
              <button type="button" className="w98-btn" onClick={onClose}>
                Fechar
              </button>
            </div>
          </div>
        </div>
      </div>
    );
  }

  const kindLabel =
    file.kind === 'gif' ? (isAnimatedGif ? 'GIF animado' : 'GIF estático') : 'PNG';

  const handleZoomIn = () => {
    const base = zoomMode === 'fit' ? 100 : zoomPercent;
    const next = ZOOM_STEPS.find((step) => step > base) ?? ZOOM_STEPS[ZOOM_STEPS.length - 1];
    setZoomMode('manual');
    setZoomPercent(next);
  };

  const handleZoomOut = () => {
    const base = zoomMode === 'fit' ? 100 : zoomPercent;
    let prev: number = ZOOM_STEPS[0];
    for (const step of ZOOM_STEPS) {
      if (step < base) prev = step;
    }
    setZoomMode('manual');
    setZoomPercent(prev);
  };

  const handleWheel = (e: React.WheelEvent<HTMLDivElement>) => {
    if (!e.ctrlKey && !e.metaKey) return;
    e.preventDefault();
    if (e.deltaY < 0) {
      handleZoomIn();
    } else if (e.deltaY > 0) {
      handleZoomOut();
    }
  };

  const handleSetWallpaper = () => {
    setWallpaper({
      ...wallpaper,
      type: 'image',
      imageUrl: file.content,
      fitMode: 'fit',
    });
    setNotice(`"${file.name}" aplicado como Papel de Parede da sala!`);
  };

  const handleOpenInPaint = async () => {
    if (isAnimatedGif || openingPaint) return;
    setOpeningPaint(true);
    try {
      const pngDataUrl = await convertStaticDataUrlToPaintPng(file.content);
      if (!pngDataUrl) {
        setNotice('Não foi possível preparar a imagem para edição no Paint.');
        return;
      }
      const ok = loadImageIntoPaintDoc(ydoc, pngDataUrl);
      if (!ok) {
        setNotice('Não foi possível enviar a imagem para o Paint.');
        return;
      }
      openApp('paint');
      setNotice(`"${file.name}" carregado no Paint da sala!`);
    } finally {
      setOpeningPaint(false);
    }
  };

  const handleDelete = () => {
    deleteDesktopFile(file.id);
    onClose();
  };

  const manualImgStyle: React.CSSProperties | undefined =
    zoomMode === 'manual' && naturalSize
      ? {
          width: Math.max(16, Math.round((naturalSize.width * zoomPercent) / 100)),
          height: Math.max(16, Math.round((naturalSize.height * zoomPercent) / 100)),
        }
      : undefined;

  return (
    <div className="w98-viewer">
      <div className="w98-viewer-toolbar">
        <button
          type="button"
          className="w98-btn w98-btn-sm"
          onClick={() => {
            downloadDesktopFile(file.id);
            setNotice(`Download iniciado: ${file.name}`);
          }}
        >
          Baixar no PC
        </button>

        <button type="button" className="w98-btn w98-btn-sm" onClick={handleSetWallpaper}>
          Papel de Parede
        </button>

        <button
          type="button"
          className="w98-btn w98-btn-sm"
          disabled={isAnimatedGif || openingPaint}
          title={
            isAnimatedGif
              ? 'GIFs animados não podem ser editados no Paint'
              : 'Carregar esta imagem no Paint colaborativo da sala'
          }
          onClick={handleOpenInPaint}
        >
          {openingPaint ? 'Abrindo...' : 'Abrir no Paint'}
        </button>

        <div className="w98-viewer-zoom-group" role="group" aria-label="Controles de zoom">
          <button
            type="button"
            className="w98-btn w98-btn-sm w98-viewer-zoom-btn"
            title="Diminuir zoom (Ctrl + Roda do mouse)"
            aria-label="Diminuir zoom"
            disabled={zoomMode === 'manual' && zoomPercent <= ZOOM_STEPS[0]}
            onClick={handleZoomOut}
          >
            -
          </button>

          <span
            className="w98-viewer-zoom-label"
            title="Nível de zoom atual"
            aria-label={`Zoom atual: ${zoomMode === 'fit' ? 'Ajustar' : `${zoomPercent}%`}`}
          >
            {zoomMode === 'fit' ? 'Ajustar' : `${zoomPercent}%`}
          </span>

          <button
            type="button"
            className="w98-btn w98-btn-sm w98-viewer-zoom-btn"
            title="Aumentar zoom (Ctrl + Roda do mouse)"
            aria-label="Aumentar zoom"
            disabled={zoomMode === 'manual' && zoomPercent >= ZOOM_STEPS[ZOOM_STEPS.length - 1]}
            onClick={handleZoomIn}
          >
            +
          </button>

          <button
            type="button"
            className={`w98-btn w98-btn-sm ${zoomMode === 'fit' ? 'is-pressed' : ''}`}
            title="Ajustar imagem à janela"
            onClick={() => setZoomMode('fit')}
          >
            Ajustar
          </button>

          <button
            type="button"
            className={`w98-btn w98-btn-sm ${zoomMode === 'manual' && zoomPercent === 100 ? 'is-pressed' : ''}`}
            title="Tamanho original (100%)"
            onClick={() => {
              setZoomMode('manual');
              setZoomPercent(100);
            }}
          >
            100%
          </button>
        </div>

        <button
          type="button"
          className="w98-btn w98-btn-sm"
          style={{ marginLeft: 'auto' }}
          onClick={handleDelete}
        >
          Excluir
        </button>
      </div>

      <div className="w98-viewer-stage" onWheel={handleWheel}>
        <img
          src={file.content}
          alt={file.name}
          className={`w98-viewer-img ${zoomMode === 'fit' ? 'is-fit' : ''} ${
            zoomMode === 'manual' && zoomPercent > 100 ? 'is-pixelated' : ''
          }`}
          style={manualImgStyle}
          referrerPolicy="no-referrer"
          draggable={false}
          onLoad={(e) => {
            const img = e.currentTarget;
            if (img.naturalWidth > 0 && img.naturalHeight > 0) {
              setNaturalSize({ width: img.naturalWidth, height: img.naturalHeight });
            }
          }}
        />
      </div>

      {notice && (
        <div className="w98-viewer-banner" role="status">
          <span>{notice}</span>
          <button
            type="button"
            className="w98-btn w98-btn-sm"
            style={{ minHeight: 16, padding: '0 5px' }}
            onClick={() => setNotice(null)}
            aria-label="Fechar aviso"
          >
            ×
          </button>
        </div>
      )}

      <div className="w98-viewer-statusbar">
        <span
          className="w98-status-cell"
          style={{ flex: 1, overflow: 'hidden', textOverflow: 'ellipsis' }}
          title={file.name}
        >
          {file.name}
        </span>
        {naturalSize && (
          <span className="w98-status-cell">
            {naturalSize.width} x {naturalSize.height} px
          </span>
        )}
        <span className="w98-status-cell">{kindLabel}</span>
        <span className="w98-status-cell">por {file.createdBy}</span>
      </div>
    </div>
  );
};
