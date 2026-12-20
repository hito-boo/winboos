import {
  MAX_GIF_FILE_BYTES,
  MAX_GIF_FILE_DATA_URL_LENGTH,
  MAX_IMAGE_FILE_DATA_URL_LENGTH,
  MAX_TEXT_FILE_CHARS,
  MAX_TEXT_IMPORT_BYTES,
  PAINT_CANVAS_HEIGHT,
  PAINT_CANVAS_WIDTH,
  sanitizeFileName,
  type DesktopFileKind,
} from '@winboos/shared';

const MAX_RAW_PNG_IMPORT_BYTES = 15 * 1024 * 1024; // 15 MB before adaptive canvas compression

export type DesktopImportResult =
  | {
      ok: true;
      kind: DesktopFileKind;
      name: string;
      content: string;
      isAnimatedGif: boolean;
    }
  | { ok: false; error: string };

export type TextImportResult =
  | { ok: true; name: string; content: string; truncated: boolean }
  | { ok: false; error: string };

export type PaintImageImportResult =
  | { ok: true; name: string; dataUrl: string }
  | { ok: false; error: string };

function hasPngMagicBytes(bytes: Uint8Array): boolean {
  return (
    bytes.length >= 8 &&
    bytes[0] === 0x89 &&
    bytes[1] === 0x50 &&
    bytes[2] === 0x4e &&
    bytes[3] === 0x47 &&
    bytes[4] === 0x0d &&
    bytes[5] === 0x0a &&
    bytes[6] === 0x1a &&
    bytes[7] === 0x0a
  );
}

function hasGifMagicBytes(bytes: Uint8Array): boolean {
  if (bytes.length < 14) return false;
  const sig = String.fromCharCode(
    bytes[0],
    bytes[1],
    bytes[2],
    bytes[3],
    bytes[4],
    bytes[5],
  );
  return sig === 'GIF87a' || sig === 'GIF89a';
}

/**
 * Lightweight GIF binary block parser to distinguish animated GIFs (>= 2 frames)
 * from static single-frame GIFs without false positives on random LZW data.
 */
export function countGifFrames(bytes: Uint8Array): number {
  if (!hasGifMagicBytes(bytes)) return 0;

  let offset = 6;
  // Logical Screen Descriptor (7 bytes)
  if (offset + 7 > bytes.length) return 0;
  const packed = bytes[offset + 4];
  offset += 7;

  // Global Color Table if present
  if ((packed & 0x80) !== 0) {
    const gctSize = 3 * (1 << ((packed & 0x07) + 1));
    offset += gctSize;
  }

  let frames = 0;

  const skipSubBlocks = () => {
    while (offset < bytes.length) {
      const len = bytes[offset];
      offset += 1;
      if (len === 0) break;
      offset += len;
    }
  };

  while (offset < bytes.length) {
    const introducer = bytes[offset];
    offset += 1;

    if (introducer === 0x3b) {
      // GIF Trailer
      break;
    }

    if (introducer === 0x2c) {
      // Image Descriptor (9 bytes)
      frames += 1;
      if (frames >= 2) return frames;
      if (offset + 9 > bytes.length) break;
      const imgPacked = bytes[offset + 8];
      offset += 9;

      // Local Color Table if present
      if ((imgPacked & 0x80) !== 0) {
        const lctSize = 3 * (1 << ((imgPacked & 0x07) + 1));
        offset += lctSize;
      }

      // LZW minimum code size + image data sub-blocks
      if (offset >= bytes.length) break;
      offset += 1;
      skipSubBlocks();
      continue;
    }

    if (introducer === 0x21) {
      // Extension block: label byte + sub-blocks
      if (offset >= bytes.length) break;
      offset += 1;
      skipSubBlocks();
      continue;
    }

    // Unexpected byte: stop parsing safely
    break;
  }

  return frames;
}

export function isAnimatedGifDataUrl(dataUrl: string): boolean {
  const prefix = 'data:image/gif;base64,';
  if (!dataUrl.startsWith(prefix)) return false;
  try {
    const base64 = dataUrl.slice(prefix.length);
    const binary = atob(base64);
    const bytes = new Uint8Array(binary.length);
    for (let i = 0; i < binary.length; i += 1) {
      bytes[i] = binary.charCodeAt(i);
    }
    return countGifFrames(bytes) > 1;
  } catch {
    // Treat unreadable GIF as animated so Paint won't fail unexpectedly
    return true;
  }
}

function readFileAsArrayBuffer(file: File): Promise<ArrayBuffer> {
  return new Promise((resolve, reject) => {
    const reader = new FileReader();
    reader.onload = () => {
      if (reader.result instanceof ArrayBuffer) {
        resolve(reader.result);
      } else {
        reject(new Error('Não foi possível ler os bytes do arquivo.'));
      }
    };
    reader.onerror = () => reject(new Error('Erro ao ler o arquivo selecionado.'));
    reader.readAsArrayBuffer(file);
  });
}

function readFileAsDataUrl(file: File): Promise<string> {
  return new Promise((resolve, reject) => {
    const reader = new FileReader();
    reader.onload = () => {
      if (typeof reader.result === 'string') {
        resolve(reader.result);
      } else {
        reject(new Error('Falha ao converter arquivo para Data URL.'));
      }
    };
    reader.onerror = () => reject(new Error('Erro ao ler a imagem selecionada.'));
    reader.readAsDataURL(file);
  });
}

function loadImageElement(src: string): Promise<HTMLImageElement> {
  return new Promise((resolve, reject) => {
    const img = new Image();
    img.onload = () => resolve(img);
    img.onerror = () => reject(new Error('Não foi possível decodificar a imagem.'));
    img.src = src;
  });
}

export function encodeCanvasToSafePngDataUrl(
  sourceCanvas: HTMLCanvasElement,
  maxDataUrlLength = MAX_IMAGE_FILE_DATA_URL_LENGTH,
): string | null {
  const direct = sourceCanvas.toDataURL('image/png');
  if (direct.length <= maxDataUrlLength) {
    return direct;
  }

  let scale = 0.85;
  for (let attempt = 0; attempt < 8; attempt += 1) {
    const w = Math.max(64, Math.round(sourceCanvas.width * scale));
    const h = Math.max(64, Math.round(sourceCanvas.height * scale));
    const tmp = document.createElement('canvas');
    tmp.width = w;
    tmp.height = h;
    const ctx = tmp.getContext('2d');
    if (!ctx) return null;
    ctx.imageSmoothingEnabled = true;
    ctx.imageSmoothingQuality = 'high';
    ctx.drawImage(sourceCanvas, 0, 0, w, h);
    const out = tmp.toDataURL('image/png');
    if (out.length <= maxDataUrlLength) {
      return out;
    }
    scale *= 0.82;
  }

  return null;
}

async function reencodeStaticImageToPngDataUrl(
  srcDataUrl: string,
  maxWidth: number,
  maxHeight: number,
  options?: { fitToExactCanvas?: boolean; fillWhiteBg?: boolean },
): Promise<string | null> {
  const img = await loadImageElement(srcDataUrl);
  const srcW = Math.max(1, img.naturalWidth || img.width);
  const srcH = Math.max(1, img.naturalHeight || img.height);

  const ratio = Math.min(1, maxWidth / srcW, maxHeight / srcH);
  const drawW = Math.max(1, Math.round(srcW * ratio));
  const drawH = Math.max(1, Math.round(srcH * ratio));

  const canvas = document.createElement('canvas');
  if (options?.fitToExactCanvas) {
    canvas.width = maxWidth;
    canvas.height = maxHeight;
  } else {
    canvas.width = drawW;
    canvas.height = drawH;
  }

  const ctx = canvas.getContext('2d');
  if (!ctx) return null;

  if (options?.fillWhiteBg) {
    ctx.fillStyle = '#ffffff';
    ctx.fillRect(0, 0, canvas.width, canvas.height);
  }

  const offsetX = Math.round((canvas.width - drawW) / 2);
  const offsetY = Math.round((canvas.height - drawH) / 2);
  ctx.imageSmoothingEnabled = true;
  ctx.imageSmoothingQuality = 'high';
  ctx.drawImage(img, offsetX, offsetY, drawW, drawH);

  return encodeCanvasToSafePngDataUrl(canvas, MAX_IMAGE_FILE_DATA_URL_LENGTH);
}

export async function convertStaticDataUrlToPaintPng(dataUrl: string): Promise<string | null> {
  if (dataUrl.startsWith('data:image/gif;base64,') && isAnimatedGifDataUrl(dataUrl)) {
    return null;
  }
  return reencodeStaticImageToPngDataUrl(dataUrl, PAINT_CANVAS_WIDTH, PAINT_CANVAS_HEIGHT, {
    fitToExactCanvas: true,
    fillWhiteBg: true,
  });
}

export async function importTextFileFromPC(file: File): Promise<TextImportResult> {
  const lowerName = file.name.toLowerCase();
  const isTxtMime = file.type === '' || file.type === 'text/plain';
  if (!lowerName.endsWith('.txt') && !isTxtMime) {
    return {
      ok: false,
      error: 'Apenas arquivos de texto (.txt) podem ser importados no Bloco de Notas.',
    };
  }

  if (file.size > MAX_TEXT_IMPORT_BYTES) {
    return {
      ok: false,
      error: 'Arquivo .txt muito grande (limite de 256 KB para importação).',
    };
  }

  try {
    const buffer = await readFileAsArrayBuffer(file);
    const bytes = new Uint8Array(buffer);
    for (let i = 0; i < bytes.length; i += 1) {
      if (bytes[i] === 0x00) {
        return {
          ok: false,
          error: 'O arquivo selecionado parece ser binário e não texto puro (.txt).',
        };
      }
    }

    const decoded = new TextDecoder('utf-8', { fatal: false }).decode(bytes);
    const normalized = decoded.replace(/\r\n/g, '\n').replace(/\u0000/g, '');
    const truncated = normalized.length > MAX_TEXT_FILE_CHARS;
    const content = normalized.slice(0, MAX_TEXT_FILE_CHARS);

    return {
      ok: true,
      name: sanitizeFileName(file.name, 'text'),
      content,
      truncated,
    };
  } catch (err) {
    return {
      ok: false,
      error: err instanceof Error ? err.message : 'Falha ao ler o arquivo .txt.',
    };
  }
}

export async function importDesktopFileFromPC(file: File): Promise<DesktopImportResult> {
  const lowerName = file.name.toLowerCase();

  // Reject explicit disallowed formats immediately
  if (
    lowerName.endsWith('.svg') ||
    lowerName.endsWith('.html') ||
    lowerName.endsWith('.htm') ||
    file.type === 'image/svg+xml' ||
    file.type === 'text/html'
  ) {
    return {
      ok: false,
      error: 'Formato não permitido por segurança. Importe apenas arquivos .txt, .png ou .gif.',
    };
  }

  // 1. TXT
  if (lowerName.endsWith('.txt') || file.type === 'text/plain') {
    const textResult = await importTextFileFromPC(file);
    if (!textResult.ok) return textResult;
    return {
      ok: true,
      kind: 'text',
      name: textResult.name,
      content: textResult.content,
      isAnimatedGif: false,
    };
  }

  // 2. PNG
  if (lowerName.endsWith('.png') || file.type === 'image/png') {
    if (file.size > MAX_RAW_PNG_IMPORT_BYTES) {
      return {
        ok: false,
        error: 'Imagem .png muito grande (limite de 15 MB para importação).',
      };
    }

    try {
      const buffer = await readFileAsArrayBuffer(file);
      const bytes = new Uint8Array(buffer);
      if (!hasPngMagicBytes(bytes)) {
        return {
          ok: false,
          error: 'O arquivo não possui assinatura válida de imagem PNG.',
        };
      }

      const rawDataUrl = await readFileAsDataUrl(file);
      const safePng = await reencodeStaticImageToPngDataUrl(
        rawDataUrl,
        PAINT_CANVAS_WIDTH,
        PAINT_CANVAS_HEIGHT,
      );
      if (!safePng) {
        return {
          ok: false,
          error: 'Não foi possível comprimir o PNG dentro do limite seguro da sala (~240 KB).',
        };
      }

      return {
        ok: true,
        kind: 'image',
        name: sanitizeFileName(file.name, 'image'),
        content: safePng,
        isAnimatedGif: false,
      };
    } catch (err) {
      return {
        ok: false,
        error: err instanceof Error ? err.message : 'Falha ao importar o arquivo .png.',
      };
    }
  }

  // 3. GIF (preserves animation frames safely)
  if (lowerName.endsWith('.gif') || file.type === 'image/gif') {
    if (file.size > MAX_GIF_FILE_BYTES) {
      return {
        ok: false,
        error: 'Arquivo .gif excede o limite de 240 KB para manter a sala rápida e segura.',
      };
    }

    try {
      const buffer = await readFileAsArrayBuffer(file);
      const bytes = new Uint8Array(buffer);
      if (!hasGifMagicBytes(bytes)) {
        return {
          ok: false,
          error: 'O arquivo não possui assinatura válida de imagem GIF (GIF87a/GIF89a).',
        };
      }

      const isAnimatedGif = countGifFrames(bytes) > 1;
      const dataUrl = await readFileAsDataUrl(file);
      if (
        !dataUrl.startsWith('data:image/gif;base64,') ||
        dataUrl.length > MAX_GIF_FILE_DATA_URL_LENGTH
      ) {
        return {
          ok: false,
          error: 'O arquivo .gif ultrapassa o limite seguro de sincronização da sala.',
        };
      }

      return {
        ok: true,
        kind: 'gif',
        name: sanitizeFileName(file.name, 'gif'),
        content: dataUrl,
        isAnimatedGif,
      };
    } catch (err) {
      return {
        ok: false,
        error: err instanceof Error ? err.message : 'Falha ao importar o arquivo .gif.',
      };
    }
  }

  return {
    ok: false,
    error: 'Formato não suportado. Selecione um arquivo .txt, .png ou .gif.',
  };
}

export async function importStaticImageForPaint(file: File): Promise<PaintImageImportResult> {
  const lowerName = file.name.toLowerCase();

  if (lowerName.endsWith('.png') || file.type === 'image/png') {
    if (file.size > MAX_RAW_PNG_IMPORT_BYTES) {
      return {
        ok: false,
        error: 'Imagem .png muito grande (limite de 15 MB).',
      };
    }
    try {
      const buffer = await readFileAsArrayBuffer(file);
      if (!hasPngMagicBytes(new Uint8Array(buffer))) {
        return { ok: false, error: 'Assinatura PNG inválida.' };
      }
      const rawDataUrl = await readFileAsDataUrl(file);
      const pngDataUrl = await reencodeStaticImageToPngDataUrl(
        rawDataUrl,
        PAINT_CANVAS_WIDTH,
        PAINT_CANVAS_HEIGHT,
        { fitToExactCanvas: true, fillWhiteBg: true },
      );
      if (!pngDataUrl) {
        return {
          ok: false,
          error: 'Não foi possível ajustar a imagem dentro do limite seguro do Paint.',
        };
      }
      return {
        ok: true,
        name: sanitizeFileName(file.name, 'image'),
        dataUrl: pngDataUrl,
      };
    } catch (err) {
      return {
        ok: false,
        error: err instanceof Error ? err.message : 'Falha ao carregar imagem PNG no Paint.',
      };
    }
  }

  if (lowerName.endsWith('.gif') || file.type === 'image/gif') {
    if (file.size > MAX_RAW_PNG_IMPORT_BYTES) {
      return { ok: false, error: 'Arquivo .gif muito grande.' };
    }
    try {
      const buffer = await readFileAsArrayBuffer(file);
      const bytes = new Uint8Array(buffer);
      if (!hasGifMagicBytes(bytes)) {
        return { ok: false, error: 'Assinatura GIF inválida.' };
      }
      if (countGifFrames(bytes) > 1) {
        return {
          ok: false,
          error:
            'GIFs animados não podem ser importados no Paint. Importe-o na Área de Trabalho para visualizar ou usar como Papel de Parede.',
        };
      }
      const rawDataUrl = await readFileAsDataUrl(file);
      const pngDataUrl = await reencodeStaticImageToPngDataUrl(
        rawDataUrl,
        PAINT_CANVAS_WIDTH,
        PAINT_CANVAS_HEIGHT,
        { fitToExactCanvas: true, fillWhiteBg: true },
      );
      if (!pngDataUrl) {
        return {
          ok: false,
          error: 'Não foi possível ajustar a imagem dentro do limite seguro do Paint.',
        };
      }
      return {
        ok: true,
        name: sanitizeFileName(file.name, 'image'),
        dataUrl: pngDataUrl,
      };
    } catch (err) {
      return {
        ok: false,
        error: err instanceof Error ? err.message : 'Falha ao carregar imagem GIF no Paint.',
      };
    }
  }

  return {
    ok: false,
    error: 'Selecione uma imagem não animada (.png ou .gif estático de 1 quadro) para o Paint.',
  };
}
