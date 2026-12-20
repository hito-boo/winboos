import React, { useCallback, useEffect, useRef, useState } from 'react';
import {
  DEFAULT_PAINT_BG_COLOR,
  MAX_DESKTOP_FILES,
  MAX_FILE_NAME_LENGTH,
  MAX_PAINT_OPS,
  MAX_PAINT_SIZE,
  MAX_POINTS_PER_STROKE,
  MIN_PAINT_SIZE,
  PAINT_CANVAS_HEIGHT,
  PAINT_CANVAS_WIDTH,
  PAINT_PALETTE_28,
  sanitizeFileName,
  type PaintOperation,
  type PaintPoint,
  type PaintPreview,
  type PaintTool,
} from '@winboos/shared';
import { WinIcon } from '../../assets/icons';
import {
  encodeCanvasToSafePngDataUrl,
  importStaticImageForPaint,
} from '../../os/fileImport';
import { useOS } from '../../os/store';
import { WinColorPicker } from '../../os/WinColorPicker';
import type { AppComponentProps } from '../registry';
import {
  drawPaintStrokeOrShape,
  renderBasePaintCanvas,
  renderOverlayPaintCanvas,
} from './paintRenderer';
import { usePaintSync } from './usePaintSync';
import './paint.css';

type PaintMenuKey = 'file' | 'edit' | 'image';

const TOOL_ITEMS: readonly { id: PaintTool; label: string }[] = [
  { id: 'brush', label: 'Pincel' },
  { id: 'eraser', label: 'Borracha' },
  { id: 'line', label: 'Linha' },
  { id: 'rect', label: 'Retângulo' },
  { id: 'ellipse', label: 'Elipse' },
  { id: 'fill', label: 'Balde de Tinta' },
];

const SIZE_PRESETS = [2, 5, 10, 18] as const;

function generateOpId(): string {
  if (typeof crypto !== 'undefined' && typeof crypto.randomUUID === 'function') {
    return `op-${crypto.randomUUID().slice(0, 10)}`;
  }
  return `op-${Date.now().toString(36)}-${Math.random().toString(36).slice(2, 6)}`;
}

const ToolGlyph: React.FC<{ tool: PaintTool }> = ({ tool }) => {
  switch (tool) {
    case 'brush':
      return (
        <svg width="16" height="16" viewBox="0 0 16 16" shapeRendering="crispEdges">
          <polygon points="11,2 14,5 6,13 3,10" fill="#d9a036" stroke="#000" strokeWidth="1" />
          <polygon points="3,10 6,13 2,14" fill="#101010" />
        </svg>
      );
    case 'eraser':
      return (
        <svg width="16" height="16" viewBox="0 0 16 16" shapeRendering="crispEdges">
          <polygon points="6,3 14,3 10,12 2,12" fill="#ff99aa" stroke="#000" strokeWidth="1" />
          <rect x="2" y="10" width="8" height="3" fill="#ffffff" stroke="#000" strokeWidth="1" />
        </svg>
      );
    case 'line':
      return (
        <svg width="16" height="16" viewBox="0 0 16 16" shapeRendering="crispEdges">
          <line x1="2" y1="13" x2="14" y2="3" stroke="#000" strokeWidth="2" />
        </svg>
      );
    case 'rect':
      return (
        <svg width="16" height="16" viewBox="0 0 16 16" shapeRendering="crispEdges">
          <rect x="2" y="4" width="12" height="8" fill="none" stroke="#000" strokeWidth="1.6" />
        </svg>
      );
    case 'ellipse':
      return (
        <svg width="16" height="16" viewBox="0 0 16 16" shapeRendering="crispEdges">
          <ellipse cx="8" cy="8" rx="6" ry="4.5" fill="none" stroke="#000" strokeWidth="1.6" />
        </svg>
      );
    case 'fill':
      return (
        <svg width="16" height="16" viewBox="0 0 16 16" shapeRendering="crispEdges">
          <polygon points="3,8 8,3 13,8 8,13" fill="#c0c0c0" stroke="#000" strokeWidth="1.2" />
          <path d="M12 9 C14 11 14 14 12 14 C10 14 10 11 12 9 Z" fill="#1084d0" stroke="#000" strokeWidth="0.8" />
        </svg>
      );
  }
};

export const PaintApp: React.FC<AppComponentProps> = () => {
  const {
    userProfile,
    remoteUsers,
    desktopFiles,
    wallpaper,
    saveDesktopFile,
    setWallpaper,
  } = useOS();

  const {
    ops,
    meta,
    remotePreviews,
    publishPreview,
    pushOperation,
    undoLastOwnOperation,
    clearCanvas,
    setBackgroundImage,
  } = usePaintSync();

  const baseCanvasRef = useRef<HTMLCanvasElement | null>(null);
  const overlayCanvasRef = useRef<HTMLCanvasElement | null>(null);
  const menubarRef = useRef<HTMLDivElement | null>(null);
  const fileInputRef = useRef<HTMLInputElement | null>(null);
  const coordsCellRef = useRef<HTMLSpanElement | null>(null);
  const bgImgRef = useRef<HTMLImageElement | null>(null);
  const effectiveBgRef = useRef<string>(DEFAULT_PAINT_BG_COLOR);
  const renderedBaseRef = useRef<{
    initialized: boolean;
    bgColor: string;
    bgImgVersion: number;
    opIds: string[];
  }>({
    initialized: false,
    bgColor: DEFAULT_PAINT_BG_COLOR,
    bgImgVersion: -1,
    opIds: [],
  });

  const [openMenu, setOpenMenu] = useState<PaintMenuKey | null>(null);
  const [tool, setTool] = useState<PaintTool>('brush');
  const [color, setColor] = useState<string>('#000000');
  const [size, setSize] = useState<number>(4);
  const [filledShape, setFilledShape] = useState<boolean>(false);
  const [notice, setNotice] = useState<string | null>(null);
  const [bgImgVersion, setBgImgVersion] = useState<number>(0);

  const [saveModalOpen, setSaveModalOpen] = useState<boolean>(false);
  const [saveNameInput, setSaveNameInput] = useState<string>('desenho.png');
  const [saveError, setSaveError] = useState<string | null>(null);
  const [overwriteTarget, setOverwriteTarget] = useState<{ id: string; name: string } | null>(null);

  const localPreviewRef = useRef<PaintPreview | null>(null);
  const drawingPointerIdRef = useRef<number | null>(null);

  // Auto-dismiss transient banner
  useEffect(() => {
    if (!notice) return;
    const timer = window.setTimeout(() => setNotice(null), 3200);
    return () => window.clearTimeout(timer);
  }, [notice]);

  // Close menus on outside pointerdown or Escape
  useEffect(() => {
    if (!openMenu) return;
    const closeOutside = (e: Event) => {
      if (e.target instanceof Node && menubarRef.current?.contains(e.target)) return;
      setOpenMenu(null);
    };
    const closeEsc = (e: KeyboardEvent) => {
      if (e.key === 'Escape') setOpenMenu(null);
    };
    window.addEventListener('pointerdown', closeOutside);
    window.addEventListener('keydown', closeEsc);
    return () => {
      window.removeEventListener('pointerdown', closeOutside);
      window.removeEventListener('keydown', closeEsc);
    };
  }, [openMenu]);

  // Load optional background image whenever meta.bgImage changes
  useEffect(() => {
    if (!meta.bgImage) {
      bgImgRef.current = null;
      setBgImgVersion((v) => v + 1);
      return;
    }

    let cancelled = false;
    const img = new Image();
    img.onload = () => {
      if (cancelled) return;
      bgImgRef.current = img;
      setBgImgVersion((v) => v + 1);
    };
    img.onerror = () => {
      if (cancelled) return;
      bgImgRef.current = null;
      setBgImgVersion((v) => v + 1);
    };
    img.src = meta.bgImage;

    return () => {
      cancelled = true;
    };
  }, [meta.bgImage]);

  const updateCoordsDisplay = useCallback((pt: PaintPoint | null) => {
    const el = coordsCellRef.current;
    if (!el) return;
    el.textContent = pt ? `${Math.round(pt.x)}, ${Math.round(pt.y)} px` : '720 x 480';
  }, []);

  const redrawOverlay = useCallback(() => {
    const overlay = overlayCanvasRef.current;
    if (!overlay) return;
    const ctx = overlay.getContext('2d');
    if (!ctx) return;
    renderOverlayPaintCanvas(ctx, {
      localPreview: localPreviewRef.current,
      remotePreviews,
      effectiveBgColor: effectiveBgRef.current,
    });
  }, [remotePreviews]);

  const redrawOverlayRef = useRef(redrawOverlay);
  redrawOverlayRef.current = redrawOverlay;

  // Redraw base canvas incrementally when ops append, or full replay on clear/undo/bg change.
  // Intentionally decoupled from redrawOverlay so remote cursor/preview ticks never replay base ops.
  useEffect(() => {
    const base = baseCanvasRef.current;
    if (!base) return;
    const ctx = base.getContext('2d', { willReadFrequently: true });
    if (!ctx) return;

    const prev = renderedBaseRef.current;
    let canRenderIncrementally =
      prev.initialized &&
      prev.bgColor === meta.bgColor &&
      prev.bgImgVersion === bgImgVersion &&
      ops.length >= prev.opIds.length;

    if (canRenderIncrementally) {
      for (let i = 0; i < prev.opIds.length; i += 1) {
        if (ops[i]?.id !== prev.opIds[i]) {
          canRenderIncrementally = false;
          break;
        }
      }
    }

    if (canRenderIncrementally) {
      if (ops.length > prev.opIds.length) {
        let effectiveBg = effectiveBgRef.current;
        for (let i = prev.opIds.length; i < ops.length; i += 1) {
          const op = ops[i];
          if (op.tool === 'fill' && !op.from) {
            effectiveBg = op.color;
          }
          drawPaintStrokeOrShape(ctx, op, effectiveBg);
        }
        effectiveBgRef.current = effectiveBg;
      }
    } else {
      effectiveBgRef.current = renderBasePaintCanvas(ctx, {
        baseBgColor: meta.bgColor,
        bgImageElement: bgImgRef.current,
        ops,
      });
    }

    renderedBaseRef.current = {
      initialized: true,
      bgColor: meta.bgColor,
      bgImgVersion,
      opIds: ops.map((op) => op.id),
    };
    redrawOverlayRef.current();
  }, [ops, meta.bgColor, bgImgVersion]);

  // Redraw overlay whenever remote previews update
  useEffect(() => {
    redrawOverlay();
  }, [redrawOverlay]);

  // Keyboard shortcuts inside Paint (Ctrl+Z undo, Ctrl+S save)
  const openSaveDialog = useCallback(() => {
    setOpenMenu(null);
    setSaveError(null);
    setOverwriteTarget(null);
    setSaveNameInput('desenho.png');
    setSaveModalOpen(true);
  }, []);

  const handleUndo = useCallback(() => {
    setOpenMenu(null);
    const undone = undoLastOwnOperation();
    if (!undone) {
      setNotice('Nenhum traço seu para desfazer.');
    }
  }, [undoLastOwnOperation]);

  useEffect(() => {
    const handleKeyDown = (e: KeyboardEvent) => {
      const target = e.target as HTMLElement | null;
      if (target && (target.tagName === 'INPUT' || target.tagName === 'TEXTAREA')) return;
      if ((e.ctrlKey || e.metaKey) && e.key.toLowerCase() === 'z') {
        e.preventDefault();
        handleUndo();
      } else if ((e.ctrlKey || e.metaKey) && e.key.toLowerCase() === 's') {
        e.preventDefault();
        openSaveDialog();
      }
    };
    window.addEventListener('keydown', handleKeyDown);
    return () => window.removeEventListener('keydown', handleKeyDown);
  }, [handleUndo, openSaveDialog]);

  const toCanvasPoint = (clientX: number, clientY: number): PaintPoint | null => {
    const canvas = baseCanvasRef.current;
    if (!canvas) return null;
    const rect = canvas.getBoundingClientRect();
    if (rect.width <= 0 || rect.height <= 0) return null;
    const x = Math.max(
      0,
      Math.min(PAINT_CANVAS_WIDTH, ((clientX - rect.left) / rect.width) * PAINT_CANVAS_WIDTH),
    );
    const y = Math.max(
      0,
      Math.min(PAINT_CANVAS_HEIGHT, ((clientY - rect.top) / rect.height) * PAINT_CANVAS_HEIGHT),
    );
    return {
      x: Math.round(x * 10) / 10,
      y: Math.round(y * 10) / 10,
    };
  };

  const handleCanvasPointerDown = (e: React.PointerEvent<HTMLCanvasElement>) => {
    const isTouch = e.pointerType === 'touch';
    if (!isTouch && e.button !== 0) return;
    e.stopPropagation();
    setOpenMenu(null);

    const pt = toCanvasPoint(e.clientX, e.clientY);
    if (!pt) return;
    updateCoordsDisplay(pt);

    const author = userProfile.nickname || 'Visitante98';

    if (tool === 'fill') {
      pushOperation({
        id: generateOpId(),
        author,
        tool: 'fill',
        color,
        size,
        from: pt,
        createdAt: Date.now(),
      });
      return;
    }

    const pointerId = e.pointerId;
    drawingPointerIdRef.current = pointerId;
    const activeTool = tool;
    const activeColor = color;
    const activeSize = size;
    const activeFilled = filledShape;

    const preview: PaintPreview =
      activeTool === 'brush' || activeTool === 'eraser'
        ? {
            author,
            tool: activeTool,
            color: activeColor,
            size: activeSize,
            points: [pt],
            updatedAt: Date.now(),
          }
        : {
            author,
            tool: activeTool,
            color: activeColor,
            size: activeSize,
            from: pt,
            to: pt,
            filled: activeFilled,
            updatedAt: Date.now(),
          };

    localPreviewRef.current = preview;
    redrawOverlay();
    publishPreview(preview);

    const handleMove = (moveEvent: PointerEvent) => {
      if (moveEvent.pointerId !== pointerId || drawingPointerIdRef.current !== pointerId) return;
      const curPt = toCanvasPoint(moveEvent.clientX, moveEvent.clientY);
      if (!curPt) return;
      updateCoordsDisplay(curPt);

      const current = localPreviewRef.current;
      if (!current) return;

      if (current.tool === 'brush' || current.tool === 'eraser') {
        const pts = current.points ?? [];
        const last = pts[pts.length - 1];
        if (last && Math.hypot(curPt.x - last.x, curPt.y - last.y) < 2.2) return;
        if (pts.length < MAX_POINTS_PER_STROKE) {
          const nextPreview: PaintPreview = {
            ...current,
            points: [...pts, curPt],
            updatedAt: Date.now(),
          };
          localPreviewRef.current = nextPreview;
          redrawOverlay();
          publishPreview(nextPreview);
        }
      } else {
        const nextPreview: PaintPreview = {
          ...current,
          to: curPt,
          updatedAt: Date.now(),
        };
        localPreviewRef.current = nextPreview;
        redrawOverlay();
        publishPreview(nextPreview);
      }
    };

    const handleEnd = (endEvent: PointerEvent) => {
      if (endEvent.pointerId !== pointerId) return;
      window.removeEventListener('pointermove', handleMove);
      window.removeEventListener('pointerup', handleEnd);
      window.removeEventListener('pointercancel', handleEnd);

      const finalPreview = localPreviewRef.current;
      drawingPointerIdRef.current = null;
      localPreviewRef.current = null;
      publishPreview(null);
      redrawOverlay();

      if (finalPreview && endEvent.type !== 'pointercancel') {
        const op: PaintOperation = {
          id: generateOpId(),
          author: finalPreview.author,
          tool: finalPreview.tool,
          color: finalPreview.color,
          size: finalPreview.size,
          ...(finalPreview.points ? { points: finalPreview.points } : undefined),
          ...(finalPreview.from ? { from: finalPreview.from } : undefined),
          ...(finalPreview.to ? { to: finalPreview.to } : undefined),
          ...(finalPreview.filled ? { filled: true } : undefined),
          createdAt: Date.now(),
        };
        pushOperation(op);
      }
    };

    window.addEventListener('pointermove', handleMove);
    window.addEventListener('pointerup', handleEnd);
    window.addEventListener('pointercancel', handleEnd);
  };

  const handleCanvasPointerMove = (e: React.PointerEvent<HTMLCanvasElement>) => {
    const pt = toCanvasPoint(e.clientX, e.clientY);
    if (pt) updateCoordsDisplay(pt);
  };

  const exportCurrentPng = (): string | null => {
    const base = baseCanvasRef.current;
    if (!base) return null;
    return encodeCanvasToSafePngDataUrl(base);
  };

  const executeSavePng = (safeName: string, targetId?: string) => {
    const dataUrl = exportCurrentPng();
    if (!dataUrl) {
      setSaveError('Não foi possível exportar o desenho dentro do limite seguro (~240 KB).');
      setOverwriteTarget(null);
      return;
    }

    const saved = saveDesktopFile({
      id: targetId,
      name: safeName,
      kind: 'image',
      content: dataUrl,
    });

    if (!saved) {
      setSaveError(`Limite atingido: máximo de ${MAX_DESKTOP_FILES} arquivos por sala.`);
      setOverwriteTarget(null);
      return;
    }

    setSaveModalOpen(false);
    setSaveError(null);
    setOverwriteTarget(null);
    setNotice(`Desenho salvo na Área de Trabalho como ${saved.name}`);
  };

  const handleConfirmSave = (e: React.FormEvent) => {
    e.preventDefault();
    const trimmed = saveNameInput.trim();
    if (!trimmed) {
      setSaveError('Digite um nome para o arquivo .png.');
      setOverwriteTarget(null);
      return;
    }

    const safeName = sanitizeFileName(trimmed, 'image');
    const existing = desktopFiles.find(
      (f) => f.kind === 'image' && f.name.toLowerCase() === safeName.toLowerCase(),
    );

    if (existing && (!overwriteTarget || overwriteTarget.id !== existing.id)) {
      setSaveError(null);
      setOverwriteTarget({ id: existing.id, name: existing.name });
      return;
    }

    executeSavePng(safeName, existing?.id);
  };

  const handleDownloadPng = () => {
    setOpenMenu(null);
    const base = baseCanvasRef.current;
    if (!base) return;
    const dataUrl = base.toDataURL('image/png');
    const filename = sanitizeFileName(`paint-${userProfile.roomCode}`, 'image');
    const link = document.createElement('a');
    link.href = dataUrl;
    link.download = filename;
    document.body.appendChild(link);
    link.click();
    document.body.removeChild(link);
    setNotice(`Download iniciado: ${filename}`);
  };

  const handleApplyAsWallpaper = () => {
    setOpenMenu(null);
    const dataUrl = exportCurrentPng();
    if (!dataUrl) {
      setNotice('Não foi possível converter o desenho para papel de parede.');
      return;
    }
    setWallpaper({
      ...wallpaper,
      type: 'image',
      imageUrl: dataUrl,
      fitMode: 'fit',
    });
    setNotice('Desenho aplicado como Papel de Parede da sala!');
  };

  const handleImportImageChange = async (e: React.ChangeEvent<HTMLInputElement>) => {
    const file = e.target.files?.[0];
    e.target.value = '';
    if (!file) return;

    const result = await importStaticImageForPaint(file);
    if (!result.ok) {
      setNotice(result.error);
      return;
    }

    const ok = setBackgroundImage(result.dataUrl);
    if (ok) {
      setNotice(`Imagem ${result.name} importada para o Paint da sala!`);
    } else {
      setNotice('Não foi possível carregar a imagem no Paint.');
    }
  };

  const activeToolLabel = TOOL_ITEMS.find((t) => t.id === tool)?.label ?? 'Pincel';
  const onlineCount = remoteUsers.length + 1;

  return (
    <div className="w98-paint">
      <input
        ref={fileInputRef}
        type="file"
        accept=".png,.gif,image/png,image/gif"
        style={{ display: 'none' }}
        onChange={handleImportImageChange}
      />

      <div className="w98-paint-menubar" ref={menubarRef} role="menubar" aria-label="Menu do Paint">
        <div className="w98-menubar-group">
          <button
            type="button"
            className={`w98-menubar-trigger ${openMenu === 'file' ? 'is-open' : ''}`}
            role="menuitem"
            aria-haspopup="menu"
            aria-expanded={openMenu === 'file'}
            onClick={() => setOpenMenu((prev) => (prev === 'file' ? null : 'file'))}
            onMouseEnter={() => {
              if (openMenu && openMenu !== 'file') setOpenMenu('file');
            }}
          >
            Arquivo
          </button>

          {openMenu === 'file' && (
            <div className="w98-menubar-dropdown" role="menu">
              <button
                type="button"
                className="w98-menubar-item"
                role="menuitem"
                onClick={openSaveDialog}
              >
                <span className="w98-menubar-item-main">
                  <span className="w98-menubar-check" />
                  <span>Salvar .png na Área de Trabalho...</span>
                </span>
                <span className="w98-menubar-shortcut">Ctrl+S</span>
              </button>

              <button
                type="button"
                className="w98-menubar-item"
                role="menuitem"
                onClick={() => {
                  setOpenMenu(null);
                  fileInputRef.current?.click();
                }}
              >
                <span className="w98-menubar-item-main">
                  <span className="w98-menubar-check" />
                  <span>Importar imagem no Paint...</span>
                </span>
              </button>

              <button
                type="button"
                className="w98-menubar-item"
                role="menuitem"
                onClick={handleDownloadPng}
              >
                <span className="w98-menubar-item-main">
                  <span className="w98-menubar-check" />
                  <span>Baixar .png no PC</span>
                </span>
              </button>

              <div className="w98-menubar-sep" />

              <button
                type="button"
                className="w98-menubar-item"
                role="menuitem"
                onClick={handleApplyAsWallpaper}
              >
                <span className="w98-menubar-item-main">
                  <span className="w98-menubar-check" />
                  <span>Aplicar como Papel de Parede</span>
                </span>
              </button>
            </div>
          )}
        </div>

        <div className="w98-menubar-group">
          <button
            type="button"
            className={`w98-menubar-trigger ${openMenu === 'edit' ? 'is-open' : ''}`}
            role="menuitem"
            aria-haspopup="menu"
            aria-expanded={openMenu === 'edit'}
            onClick={() => setOpenMenu((prev) => (prev === 'edit' ? null : 'edit'))}
            onMouseEnter={() => {
              if (openMenu && openMenu !== 'edit') setOpenMenu('edit');
            }}
          >
            Editar
          </button>

          {openMenu === 'edit' && (
            <div className="w98-menubar-dropdown" role="menu">
              <button
                type="button"
                className="w98-menubar-item"
                role="menuitem"
                onClick={handleUndo}
              >
                <span className="w98-menubar-item-main">
                  <span className="w98-menubar-check" />
                  <span>Desfazer meu último traço</span>
                </span>
                <span className="w98-menubar-shortcut">Ctrl+Z</span>
              </button>

              <div className="w98-menubar-sep" />

              <button
                type="button"
                className="w98-menubar-item"
                role="menuitem"
                onClick={() => {
                  setOpenMenu(null);
                  clearCanvas(DEFAULT_PAINT_BG_COLOR);
                  setNotice('Tela limpa para toda a sala.');
                }}
              >
                <span className="w98-menubar-item-main">
                  <span className="w98-menubar-check" />
                  <span>Limpar tela</span>
                </span>
              </button>
            </div>
          )}
        </div>

        <div className="w98-menubar-group">
          <button
            type="button"
            className={`w98-menubar-trigger ${openMenu === 'image' ? 'is-open' : ''}`}
            role="menuitem"
            aria-haspopup="menu"
            aria-expanded={openMenu === 'image'}
            onClick={() => setOpenMenu((prev) => (prev === 'image' ? null : 'image'))}
            onMouseEnter={() => {
              if (openMenu && openMenu !== 'image') setOpenMenu('image');
            }}
          >
            Imagem
          </button>

          {openMenu === 'image' && (
            <div className="w98-menubar-dropdown" role="menu">
              <button
                type="button"
                className="w98-menubar-item"
                role="menuitem"
                onClick={() => {
                  setOpenMenu(null);
                  pushOperation({
                    id: generateOpId(),
                    author: userProfile.nickname || 'Visitante98',
                    tool: 'fill',
                    color,
                    size,
                    createdAt: Date.now(),
                  });
                }}
              >
                <span className="w98-menubar-item-main">
                  <span className="w98-menubar-check" />
                  <span>Preencher fundo com cor atual</span>
                </span>
              </button>
            </div>
          )}
        </div>
      </div>

      <div className="w98-paint-main">
        <aside className="w98-paint-toolbox" aria-label="Ferramentas do Paint">
          <div className="w98-paint-tool-grid">
            {TOOL_ITEMS.map((item) => (
              <button
                key={item.id}
                type="button"
                className={`w98-paint-tool-btn ${tool === item.id ? 'is-active' : ''}`}
                title={item.label}
                aria-label={item.label}
                aria-pressed={tool === item.id}
                onClick={() => setTool(item.id)}
              >
                <ToolGlyph tool={item.id} />
              </button>
            ))}
          </div>

          <div className="w98-paint-options-box" aria-label="Espessura do traço">
            <div className="w98-paint-size-presets">
              {SIZE_PRESETS.map((preset) => (
                <button
                  key={preset}
                  type="button"
                  className={`w98-paint-size-btn ${size === preset ? 'is-active' : ''}`}
                  title={`Espessura ${preset}px`}
                  aria-label={`Espessura ${preset} pixels`}
                  onClick={() => setSize(preset)}
                >
                  <span
                    className="w98-paint-size-line"
                    style={{ height: Math.min(8, Math.max(1, Math.round(preset / 2))) }}
                  />
                </button>
              ))}
            </div>

            <input
              type="range"
              className="w98-range"
              min={MIN_PAINT_SIZE}
              max={MAX_PAINT_SIZE}
              value={size}
              aria-label="Ajustar espessura do pincel"
              title={`Espessura: ${size}px`}
              onChange={(e) => setSize(Number(e.target.value))}
            />

            {(tool === 'rect' || tool === 'ellipse') && (
              <div className="w98-paint-fill-toggle" role="group" aria-label="Modo da forma">
                <button
                  type="button"
                  className={`w98-paint-fill-btn ${!filledShape ? 'is-active' : ''}`}
                  title="Apenas contorno"
                  aria-label="Apenas contorno"
                  onClick={() => setFilledShape(false)}
                >
                  <span
                    style={{
                      width: 14,
                      height: 9,
                      border: `1.5px solid ${!filledShape ? '#ffffff' : '#000000'}`,
                      display: 'block',
                    }}
                  />
                </button>
                <button
                  type="button"
                  className={`w98-paint-fill-btn ${filledShape ? 'is-active' : ''}`}
                  title="Forma preenchida"
                  aria-label="Forma preenchida"
                  onClick={() => setFilledShape(true)}
                >
                  <span
                    style={{
                      width: 14,
                      height: 9,
                      background: filledShape ? '#ffffff' : '#404040',
                      border: `1px solid ${filledShape ? '#ffffff' : '#000000'}`,
                      display: 'block',
                    }}
                  />
                </button>
              </div>
            )}
          </div>
        </aside>

        <div className="w98-paint-canvas-area">
          <div className="w98-paint-stage">
            <canvas
              ref={baseCanvasRef}
              width={PAINT_CANVAS_WIDTH}
              height={PAINT_CANVAS_HEIGHT}
              className="w98-paint-canvas"
              aria-label="Tela de desenho colaborativa do Paint"
              onPointerDown={handleCanvasPointerDown}
              onPointerMove={handleCanvasPointerMove}
              onPointerLeave={() => updateCoordsDisplay(null)}
            />
            <canvas
              ref={overlayCanvasRef}
              width={PAINT_CANVAS_WIDTH}
              height={PAINT_CANVAS_HEIGHT}
              className="w98-paint-canvas w98-paint-canvas-overlay"
              aria-hidden="true"
            />
          </div>
        </div>
      </div>

      <div className="w98-paint-palette-bar" aria-label="Paleta de cores do Paint">
        <div className="w98-paint-active-color" title={`Cor ativa: ${color.toUpperCase()}`}>
          <span className="w98-paint-active-swatch" style={{ backgroundColor: color }} />
        </div>

        <div className="w98-paint-palette-28">
          {PAINT_PALETTE_28.map((swatch) => (
            <button
              key={swatch}
              type="button"
              className={`w98-paint-swatch ${color.toLowerCase() === swatch ? 'is-selected' : ''}`}
              style={{ backgroundColor: swatch }}
              title={swatch.toUpperCase()}
              aria-label={`Cor ${swatch}`}
              onClick={() => setColor(swatch)}
            />
          ))}
        </div>

        <div className="w98-paint-custom-picker">
          <span>Cor livre:</span>
          <WinColorPicker
            value={color}
            ariaLabel="Escolher cor personalizada do Paint"
            onChange={(hex) => setColor(hex)}
          />
        </div>
      </div>

      {notice && (
        <div className="w98-paint-banner" role="status">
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

      <div className="w98-paint-statusbar" aria-live="polite">
        <span className="w98-status-cell" style={{ flex: 1 }}>
          {activeToolLabel} ({size}px)
        </span>
        <span ref={coordsCellRef} className="w98-status-cell">
          720 x 480
        </span>
        <span className="w98-status-cell">
          {ops.length}/{MAX_PAINT_OPS} traços
        </span>
        <span className="w98-status-cell">{onlineCount} online</span>
      </div>

      {saveModalOpen && (
        <div
          className="w98-paint-dialog-overlay"
          onPointerDown={(e) => e.stopPropagation()}
        >
          <form
            className="w98-paint-dialog"
            onSubmit={handleConfirmSave}
            role="dialog"
            aria-modal="true"
            aria-label="Salvar .png na Área de Trabalho"
          >
            <div className="w98-titlebar">
              <div className="w98-titlebar-left">
                <WinIcon name="file-png" size={14} />
                <span className="w98-titlebar-title">Salvar .png na Área de Trabalho</span>
              </div>
              <div className="w98-titlebar-controls">
                <button
                  type="button"
                  className="w98-win-btn"
                  aria-label="Fechar"
                  onClick={() => {
                    setSaveModalOpen(false);
                    setOverwriteTarget(null);
                  }}
                >
                  <WinIcon name="close" size={10} />
                </button>
              </div>
            </div>

            <div className="w98-paint-dialog-body">
              <div style={{ lineHeight: 1.35 }}>
                O desenho será salvo como ícone <strong>.png</strong> no Desktop compartilhado da
                sala <strong>#{userProfile.roomCode}</strong>.
              </div>

              <label className="w98-col" style={{ gap: 4 }}>
                <span>Nome do arquivo:</span>
                <input
                  type="text"
                  className="w98-input"
                  value={saveNameInput}
                  maxLength={MAX_FILE_NAME_LENGTH}
                  placeholder="ex: arte.png"
                  onChange={(e) => {
                    setSaveNameInput(e.target.value);
                    setSaveError(null);
                    setOverwriteTarget(null);
                  }}
                  onKeyDown={(e) => {
                    if (e.key === 'Escape') {
                      e.stopPropagation();
                      setSaveModalOpen(false);
                      setOverwriteTarget(null);
                    }
                  }}
                  autoFocus
                />
              </label>

              {overwriteTarget && (
                <div className="w98-paint-dialog-warning" role="alert">
                  <strong>Atenção:</strong> o arquivo <strong>{overwriteTarget.name}</strong> já
                  existe na Área de Trabalho. Deseja substituir?
                </div>
              )}

              {saveError && <div className="w98-paint-dialog-error">{saveError}</div>}

              <div className="w98-dialog-footer" style={{ marginTop: 2 }}>
                {overwriteTarget ? (
                  <>
                    <button type="submit" className="w98-btn is-default">
                      Substituir
                    </button>
                    <button
                      type="button"
                      className="w98-btn"
                      onClick={() => setOverwriteTarget(null)}
                    >
                      Voltar
                    </button>
                  </>
                ) : (
                  <button type="submit" className="w98-btn is-default">
                    Salvar
                  </button>
                )}
                <button
                  type="button"
                  className="w98-btn"
                  onClick={() => {
                    setSaveModalOpen(false);
                    setOverwriteTarget(null);
                  }}
                >
                  Cancelar
                </button>
              </div>
            </div>
          </form>
        </div>
      )}
    </div>
  );
};
