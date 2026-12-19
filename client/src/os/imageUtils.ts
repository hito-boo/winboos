import {
  MAX_CURSOR_DATA_URL_LENGTH,
  MAX_CURSOR_GIF_BYTES,
  MAX_WALLPAPER_DATA_URL_LENGTH,
  MAX_WALLPAPER_GIF_BYTES,
  sanitizeImageUrl,
} from '@winboos/shared';

function loadImageFromFile(file: File): Promise<HTMLImageElement> {
  return new Promise((resolve, reject) => {
    const objectUrl = URL.createObjectURL(file);
    const img = new Image();
    img.onload = () => {
      URL.revokeObjectURL(objectUrl);
      resolve(img);
    };
    img.onerror = () => {
      URL.revokeObjectURL(objectUrl);
      reject(new Error('Não foi possível decodificar a imagem selecionada.'));
    };
    img.src = objectUrl;
  });
}

function readFileAsDataUrl(file: File): Promise<string> {
  return new Promise((resolve, reject) => {
    const reader = new FileReader();
    reader.onload = () => {
      if (typeof reader.result === 'string') {
        resolve(reader.result);
      } else {
        reject(new Error('Falha ao ler arquivo de imagem.'));
      }
    };
    reader.onerror = () => reject(new Error('Falha ao ler arquivo de imagem.'));
    reader.readAsDataURL(file);
  });
}

async function hasValidGifSignature(file: File): Promise<boolean> {
  try {
    const headerBuf = await file.slice(0, 6).arrayBuffer();
    if (headerBuf.byteLength < 6) return false;
    const bytes = new Uint8Array(headerBuf);
    const header = String.fromCharCode(...bytes);
    return header === 'GIF87a' || header === 'GIF89a';
  } catch {
    return false;
  }
}

function isGifFile(file: File): boolean {
  return file.type === 'image/gif' || file.name.toLowerCase().endsWith('.gif');
}

function renderCanvasDataUrl(
  img: HTMLImageElement,
  maxDimension: number,
  mimeType: 'image/webp' | 'image/jpeg' | 'image/png',
  quality?: number,
): string {
  const naturalW = img.naturalWidth || img.width || maxDimension;
  const naturalH = img.naturalHeight || img.height || maxDimension;
  const scale = Math.min(1, maxDimension / Math.max(naturalW, naturalH));
  const targetW = Math.max(1, Math.round(naturalW * scale));
  const targetH = Math.max(1, Math.round(naturalH * scale));

  const canvas = document.createElement('canvas');
  canvas.width = targetW;
  canvas.height = targetH;

  const ctx = canvas.getContext('2d');
  if (!ctx) {
    throw new Error('Contexto gráfico indisponível para otimizar a imagem.');
  }

  ctx.clearRect(0, 0, targetW, targetH);
  ctx.drawImage(img, 0, 0, targetW, targetH);

  const encoded = canvas.toDataURL(mimeType, quality);
  if (mimeType === 'image/webp' && !encoded.startsWith('data:image/webp')) {
    return canvas.toDataURL('image/jpeg', quality ?? 0.8);
  }
  return encoded;
}

export async function optimizeWallpaperImage(file: File, maxDimension = 1280): Promise<string> {
  // Preserve all animation frames for GIF files
  if (isGifFile(file)) {
    const validGif = await hasValidGifSignature(file);
    if (!validGif) {
      throw new Error('Arquivo GIF inválido ou corrompido.');
    }
    if (file.size > MAX_WALLPAPER_GIF_BYTES) {
      throw new Error(
        'GIFs enviados por Upload devem ter até 1 MB. Para GIFs maiores, cole um link https://...gif em URL da imagem.',
      );
    }
    const rawDataUrl = await readFileAsDataUrl(file);
    const safeGif = sanitizeImageUrl(rawDataUrl, {
      maxDataUrlLength: MAX_WALLPAPER_DATA_URL_LENGTH,
    });
    if (!safeGif) {
      throw new Error(
        'Não foi possível carregar este GIF. Tente um GIF menor ou cole uma URL https://...gif.',
      );
    }
    return safeGif;
  }

  const img = await loadImageFromFile(file);

  const attempts: ReadonlyArray<{ dim: number; quality: number }> = [
    { dim: maxDimension, quality: 0.82 },
    { dim: maxDimension, quality: 0.68 },
    { dim: Math.min(maxDimension, 960), quality: 0.65 },
    { dim: Math.min(maxDimension, 720), quality: 0.6 },
  ];

  for (const step of attempts) {
    const candidate = renderCanvasDataUrl(img, step.dim, 'image/webp', step.quality);
    const safe = sanitizeImageUrl(candidate, {
      maxDataUrlLength: MAX_WALLPAPER_DATA_URL_LENGTH,
    });
    if (safe) {
      return safe;
    }
  }

  throw new Error('A imagem continuou grande demais após a compressão. Tente outra imagem.');
}

export async function optimizeCursorImage(file: File, maxDimension = 64): Promise<string> {
  // Preserve all animation frames for GIF cursors
  if (isGifFile(file)) {
    const validGif = await hasValidGifSignature(file);
    if (!validGif) {
      throw new Error('Arquivo GIF inválido ou corrompido.');
    }
    if (file.size > MAX_CURSOR_GIF_BYTES) {
      throw new Error(
        'GIFs de cursor por Upload devem ter até 120 KB. Para GIFs maiores, cole um link https://...gif em URL da imagem.',
      );
    }
    const rawDataUrl = await readFileAsDataUrl(file);
    const safeGif = sanitizeImageUrl(rawDataUrl, {
      maxDataUrlLength: MAX_CURSOR_DATA_URL_LENGTH,
    });
    if (!safeGif) {
      throw new Error(
        'Não foi possível carregar este GIF de cursor. Tente um GIF menor ou cole uma URL https://...gif.',
      );
    }
    return safeGif;
  }

  const img = await loadImageFromFile(file);

  const attempts = [maxDimension, 48, 32];
  for (const dim of attempts) {
    const candidate = renderCanvasDataUrl(img, dim, 'image/png');
    const safe = sanitizeImageUrl(candidate, {
      maxDataUrlLength: MAX_CURSOR_DATA_URL_LENGTH,
    });
    if (safe) {
      return safe;
    }
  }

  throw new Error('A imagem de cursor continuou grande demais após o redimensionamento.');
}
