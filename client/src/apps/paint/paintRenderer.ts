import {
  DEFAULT_PAINT_BG_COLOR,
  PAINT_CANVAS_HEIGHT,
  PAINT_CANVAS_WIDTH,
  type PaintOperation,
  type PaintPoint,
  type PaintPreview,
} from '@winboos/shared';

function parseHexToRgb(hex: string): [number, number, number] {
  const clean = hex.replace('#', '');
  if (clean.length !== 6) return [0, 0, 0];
  const r = parseInt(clean.slice(0, 2), 16);
  const g = parseInt(clean.slice(2, 4), 16);
  const b = parseInt(clean.slice(4, 6), 16);
  if (Number.isNaN(r) || Number.isNaN(g) || Number.isNaN(b)) return [0, 0, 0];
  return [r, g, b];
}

/**
 * Fast iterative scanline flood fill on the 720x480 Paint canvas.
 * Replaces the contiguous color region at (startX, startY) with fillHex,
 * using a small per-channel tolerance to cleanly cover anti-aliased stroke edges.
 */
function floodFillCanvas(
  ctx: CanvasRenderingContext2D,
  rawX: number,
  rawY: number,
  fillHex: string,
  tolerance = 28,
): void {
  const w = PAINT_CANVAS_WIDTH;
  const h = PAINT_CANVAS_HEIGHT;
  const sx = Math.max(0, Math.min(w - 1, Math.floor(rawX)));
  const sy = Math.max(0, Math.min(h - 1, Math.floor(rawY)));

  const imageData = ctx.getImageData(0, 0, w, h);
  const data = imageData.data;

  const [fr, fg, fb] = parseHexToRgb(fillHex);
  const startIdx = (sy * w + sx) * 4;
  const tr = data[startIdx];
  const tg = data[startIdx + 1];
  const tb = data[startIdx + 2];
  const ta = data[startIdx + 3];

  // Already the same color: avoid redundant work
  if (
    Math.abs(tr - fr) <= 2 &&
    Math.abs(tg - fg) <= 2 &&
    Math.abs(tb - fb) <= 2 &&
    ta >= 250
  ) {
    return;
  }

  const visited = new Uint8Array(w * h);
  const stackX = new Int32Array(w * h);
  const stackY = new Int32Array(w * h);
  let sp = 0;

  const matchesTarget = (pixelIndex: number): boolean => {
    if (visited[pixelIndex]) return false;
    const di = pixelIndex * 4;
    return (
      Math.abs(data[di] - tr) <= tolerance &&
      Math.abs(data[di + 1] - tg) <= tolerance &&
      Math.abs(data[di + 2] - tb) <= tolerance &&
      Math.abs(data[di + 3] - ta) <= tolerance
    );
  };

  stackX[sp] = sx;
  stackY[sp] = sy;
  sp += 1;

  while (sp > 0) {
    sp -= 1;
    const cx = stackX[sp];
    const cy = stackY[sp];
    const rowOffset = cy * w;

    if (!matchesTarget(rowOffset + cx)) continue;

    let left = cx;
    while (left > 0 && matchesTarget(rowOffset + left - 1)) {
      left -= 1;
    }

    let right = cx;
    while (right < w - 1 && matchesTarget(rowOffset + right + 1)) {
      right += 1;
    }

    let spanAbove = false;
    let spanBelow = false;

    for (let x = left; x <= right; x += 1) {
      const pIdx = rowOffset + x;
      visited[pIdx] = 1;
      const di = pIdx * 4;
      data[di] = fr;
      data[di + 1] = fg;
      data[di + 2] = fb;
      data[di + 3] = 255;

      if (cy > 0) {
        const upMatch = matchesTarget((cy - 1) * w + x);
        if (!spanAbove && upMatch) {
          stackX[sp] = x;
          stackY[sp] = cy - 1;
          sp += 1;
          spanAbove = true;
        } else if (spanAbove && !upMatch) {
          spanAbove = false;
        }
      }

      if (cy < h - 1) {
        const downMatch = matchesTarget((cy + 1) * w + x);
        if (!spanBelow && downMatch) {
          stackX[sp] = x;
          stackY[sp] = cy + 1;
          sp += 1;
          spanBelow = true;
        } else if (spanBelow && !downMatch) {
          spanBelow = false;
        }
      }
    }
  }

  ctx.putImageData(imageData, 0, 0);
}

function drawFreehand(
  ctx: CanvasRenderingContext2D,
  points: readonly PaintPoint[],
  color: string,
  size: number,
): void {
  if (points.length === 0) return;
  ctx.save();
  ctx.strokeStyle = color;
  ctx.fillStyle = color;
  ctx.lineWidth = size;
  ctx.lineCap = 'round';
  ctx.lineJoin = 'round';

  if (points.length === 1) {
    ctx.beginPath();
    ctx.arc(points[0].x, points[0].y, Math.max(0.8, size / 2), 0, Math.PI * 2);
    ctx.fill();
    ctx.restore();
    return;
  }

  ctx.beginPath();
  ctx.moveTo(points[0].x, points[0].y);
  for (let i = 1; i < points.length; i += 1) {
    ctx.lineTo(points[i].x, points[i].y);
  }
  ctx.stroke();
  ctx.restore();
}

function drawShape(
  ctx: CanvasRenderingContext2D,
  tool: 'line' | 'rect' | 'ellipse',
  from: PaintPoint,
  to: PaintPoint,
  color: string,
  size: number,
  filled: boolean,
): void {
  ctx.save();
  ctx.strokeStyle = color;
  ctx.fillStyle = color;
  ctx.lineWidth = size;
  ctx.lineCap = 'round';
  ctx.lineJoin = 'miter';

  if (tool === 'line') {
    ctx.beginPath();
    ctx.moveTo(from.x, from.y);
    ctx.lineTo(to.x, to.y);
    ctx.stroke();
    ctx.restore();
    return;
  }

  const left = Math.min(from.x, to.x);
  const top = Math.min(from.y, to.y);
  const width = Math.abs(to.x - from.x);
  const height = Math.abs(to.y - from.y);

  if (tool === 'rect') {
    if (filled) {
      ctx.fillRect(left, top, width, height);
    } else {
      ctx.strokeRect(left, top, width, height);
    }
    ctx.restore();
    return;
  }

  // ellipse
  const rx = width / 2;
  const ry = height / 2;
  const cx = left + rx;
  const cy = top + ry;
  ctx.beginPath();
  ctx.ellipse(cx, cy, Math.max(0.5, rx), Math.max(0.5, ry), 0, 0, Math.PI * 2);
  if (filled) {
    ctx.fill();
  } else {
    ctx.stroke();
  }
  ctx.restore();
}

export function drawPaintStrokeOrShape(
  ctx: CanvasRenderingContext2D,
  op: Pick<
    PaintOperation | PaintPreview,
    'tool' | 'color' | 'size' | 'points' | 'from' | 'to' | 'filled'
  >,
  currentBgColor: string,
): void {
  if (op.tool === 'fill') {
    if (op.from) {
      floodFillCanvas(ctx, op.from.x, op.from.y, op.color);
      return;
    }
    ctx.save();
    ctx.fillStyle = op.color;
    ctx.fillRect(0, 0, PAINT_CANVAS_WIDTH, PAINT_CANVAS_HEIGHT);
    ctx.restore();
    return;
  }

  if (op.tool === 'brush' || op.tool === 'eraser') {
    const strokeColor = op.tool === 'eraser' ? currentBgColor : op.color;
    drawFreehand(ctx, op.points ?? [], strokeColor, op.size);
    return;
  }

  if (!op.from || !op.to) return;
  drawShape(ctx, op.tool, op.from, op.to, op.color, op.size, Boolean(op.filled));
}

export function renderBasePaintCanvas(
  ctx: CanvasRenderingContext2D,
  options: {
    baseBgColor: string;
    bgImageElement: HTMLImageElement | null;
    ops: readonly PaintOperation[];
  },
): string {
  const initialBg = options.baseBgColor || DEFAULT_PAINT_BG_COLOR;
  ctx.save();
  ctx.fillStyle = initialBg;
  ctx.fillRect(0, 0, PAINT_CANVAS_WIDTH, PAINT_CANVAS_HEIGHT);

  if (options.bgImageElement) {
    ctx.drawImage(options.bgImageElement, 0, 0, PAINT_CANVAS_WIDTH, PAINT_CANVAS_HEIGHT);
  }
  ctx.restore();

  let effectiveBg = initialBg;
  for (const op of options.ops) {
    if (op.tool === 'fill' && !op.from) {
      effectiveBg = op.color;
    }
    drawPaintStrokeOrShape(ctx, op, effectiveBg);
  }
  return effectiveBg;
}

export function renderOverlayPaintCanvas(
  ctx: CanvasRenderingContext2D,
  options: {
    localPreview: PaintPreview | null;
    remotePreviews: readonly PaintPreview[];
    effectiveBgColor: string;
  },
): void {
  ctx.clearRect(0, 0, PAINT_CANVAS_WIDTH, PAINT_CANVAS_HEIGHT);

  for (const remote of options.remotePreviews) {
    drawPaintStrokeOrShape(ctx, remote, options.effectiveBgColor);
  }

  if (options.localPreview) {
    drawPaintStrokeOrShape(ctx, options.localPreview, options.effectiveBgColor);
  }
}
