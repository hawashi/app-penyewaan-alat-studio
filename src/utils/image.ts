import { FIELD_LIMITS } from '../types';

export interface CompressedImageResult {
  dataUrl: string;
  approxKB: number;
}

const IMAGE_EXT_REGEX = /\.(jpe?g|png|webp|gif|bmp|heic|heif)$/i;

function isImageFile(file: File): boolean {
  if (file.type && file.type.startsWith('image/')) return true;
  if (!file.type && IMAGE_EXT_REGEX.test(file.name)) return true;
  return IMAGE_EXT_REGEX.test(file.name);
}

function loadImageWithObjectUrl(file: File): Promise<HTMLImageElement> {
  return new Promise((resolve, reject) => {
    const objectUrl = URL.createObjectURL(file);
    const img = new Image();
    img.onload = () => {
      URL.revokeObjectURL(objectUrl);
      resolve(img);
    };
    img.onerror = () => {
      URL.revokeObjectURL(objectUrl);
      reject(new Error('Format gambar tidak dapat dibaca oleh browser.'));
    };
    img.src = objectUrl;
  });
}

function loadImageWithFileReader(file: File): Promise<HTMLImageElement> {
  return new Promise((resolve, reject) => {
    const reader = new FileReader();
    reader.onerror = () => reject(new Error('Gagal membaca file gambar.'));
    reader.onload = () => {
      const img = new Image();
      img.onload = () => resolve(img);
      img.onerror = () =>
        reject(new Error('Format gambar tidak didukung. Gunakan file JPG, PNG, atau WebP.'));
      img.src = String(reader.result);
    };
    reader.readAsDataURL(file);
  });
}

async function loadImageFromFile(file: File): Promise<HTMLImageElement> {
  try {
    return await loadImageWithObjectUrl(file);
  } catch {
    return await loadImageWithFileReader(file);
  }
}

export async function compressImageToDataUrl(file: File): Promise<CompressedImageResult> {
  if (!isImageFile(file)) {
    throw new Error('Pilih file gambar yang valid (JPG, PNG, atau WebP).');
  }
  if (file.size === 0) {
    throw new Error('File gambar kosong atau tidak terbaca.');
  }
  if (file.size > 25 * 1024 * 1024) {
    throw new Error('Ukuran file terlalu besar (maksimal 25 MB).');
  }

  const img = await loadImageFromFile(file);
  const srcWidth = img.naturalWidth || img.width;
  const srcHeight = img.naturalHeight || img.height;
  if (!srcWidth || !srcHeight) {
    throw new Error('Dimensi gambar tidak valid. Coba pilih foto lain.');
  }

  const attempts = [
    { maxEdge: 960, quality: 0.78 },
    { maxEdge: 840, quality: 0.72 },
    { maxEdge: 720, quality: 0.65 },
    { maxEdge: 620, quality: 0.56 },
    { maxEdge: 520, quality: 0.48 },
    { maxEdge: 420, quality: 0.40 },
    { maxEdge: 320, quality: 0.34 },
  ];

  const canvas = document.createElement('canvas');
  const ctx = canvas.getContext('2d');
  if (!ctx) {
    throw new Error('Browser tidak mendukung pemrosesan gambar.');
  }

  const maxDataUrlLen = FIELD_LIMITS.imageDataMax - 10000;

  for (const attempt of attempts) {
    const scale = Math.min(1, attempt.maxEdge / Math.max(srcWidth, srcHeight));
    canvas.width = Math.max(1, Math.round(srcWidth * scale));
    canvas.height = Math.max(1, Math.round(srcHeight * scale));
    ctx.fillStyle = '#FFFFFF';
    ctx.fillRect(0, 0, canvas.width, canvas.height);
    ctx.drawImage(img, 0, 0, canvas.width, canvas.height);
    const dataUrl = canvas.toDataURL('image/jpeg', attempt.quality);
    if (dataUrl.startsWith('data:image/jpeg;base64,') && dataUrl.length <= maxDataUrlLen) {
      return {
        dataUrl,
        approxKB: Math.max(1, Math.round((dataUrl.length * 0.75) / 1024)),
      };
    }
  }

  throw new Error('Gambar masih terlalu besar setelah kompresi. Coba pilih foto lain.');
}

export async function compressBrandAssetToDataUrl(
  file: File,
  kind: 'logo' | 'stamp'
): Promise<CompressedImageResult> {
  if (!isImageFile(file)) {
    throw new Error('Pilih file gambar yang valid (PNG, WebP, atau JPG).');
  }
  if (file.size === 0) {
    throw new Error('File gambar kosong atau tidak terbaca.');
  }
  if (file.size > 10 * 1024 * 1024) {
    throw new Error('Ukuran file terlalu besar (maksimal 10 MB).');
  }

  const img = await loadImageFromFile(file);
  const srcWidth = img.naturalWidth || img.width;
  const srcHeight = img.naturalHeight || img.height;
  if (!srcWidth || !srcHeight) {
    throw new Error('Dimensi gambar tidak valid. Coba pilih file lain.');
  }

  const canvas = document.createElement('canvas');
  const ctx = canvas.getContext('2d');
  if (!ctx) {
    throw new Error('Browser tidak mendukung pemrosesan gambar.');
  }

  const maxDataUrlLen = FIELD_LIMITS.brandImageMax - 8000;
  const preferAlpha =
    file.type === 'image/png' ||
    file.type === 'image/webp' ||
    /\.(png|webp)$/i.test(file.name);

  const sizes = kind === 'logo' ? [420, 340, 260, 200] : [400, 320, 260, 200];

  const renderAt = (maxEdge: number, fillWhite: boolean) => {
    const scale = Math.min(1, maxEdge / Math.max(srcWidth, srcHeight));
    canvas.width = Math.max(1, Math.round(srcWidth * scale));
    canvas.height = Math.max(1, Math.round(srcHeight * scale));
    ctx.clearRect(0, 0, canvas.width, canvas.height);
    if (fillWhite) {
      ctx.fillStyle = '#FFFFFF';
      ctx.fillRect(0, 0, canvas.width, canvas.height);
    }
    ctx.drawImage(img, 0, 0, canvas.width, canvas.height);
  };

  if (preferAlpha) {
    // 1. Try PNG first (preserves crisp alpha transparency for logo & stamp)
    for (const edge of sizes) {
      renderAt(edge, false);
      const pngUrl = canvas.toDataURL('image/png');
      if (pngUrl.startsWith('data:image/png;base64,') && pngUrl.length <= maxDataUrlLen) {
        return {
          dataUrl: pngUrl,
          approxKB: Math.max(1, Math.round((pngUrl.length * 0.75) / 1024)),
        };
      }
    }
    // 2. Fallback to WebP (smaller size while keeping alpha transparency)
    for (const edge of sizes) {
      renderAt(edge, false);
      const webpUrl = canvas.toDataURL('image/webp', 0.82);
      if (webpUrl.startsWith('data:image/webp;base64,') && webpUrl.length <= maxDataUrlLen) {
        return {
          dataUrl: webpUrl,
          approxKB: Math.max(1, Math.round((webpUrl.length * 0.75) / 1024)),
        };
      }
    }
  }

  // 3. Fallback to JPEG (or primary for JPG photos)
  const jpegAttempts = [
    { maxEdge: 420, quality: 0.84 },
    { maxEdge: 360, quality: 0.76 },
    { maxEdge: 280, quality: 0.68 },
    { maxEdge: 220, quality: 0.58 },
  ];
  for (const attempt of jpegAttempts) {
    renderAt(attempt.maxEdge, true);
    const jpegUrl = canvas.toDataURL('image/jpeg', attempt.quality);
    if (jpegUrl.startsWith('data:image/jpeg;base64,') && jpegUrl.length <= maxDataUrlLen) {
      return {
        dataUrl: jpegUrl,
        approxKB: Math.max(1, Math.round((jpegUrl.length * 0.75) / 1024)),
      };
    }
  }

  throw new Error(
    `Ukuran ${kind === 'logo' ? 'logo' : 'stempel'} masih terlalu besar setelah kompresi. Gunakan PNG/JPG beresolusi lebih kecil.`
  );
}
