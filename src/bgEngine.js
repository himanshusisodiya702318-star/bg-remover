import { removeBackground } from '@imgly/background-removal';

const ALLOWED_TYPES = new Set(['image/png', 'image/jpeg', 'image/webp']);
const MAX_FILE_BYTES = 12 * 1024 * 1024; // 12 MB
const MAX_DIMENSION = 2048;              // Prevents mobile OOM crashes

export function checkBrowserSupport() {
  if (typeof WebAssembly !== 'object') {
    throw new Error('Your browser does not support WebAssembly. Please update to a modern Chrome, Firefox, Edge, or Safari browser.');
  }
  if (typeof createImageBitmap !== 'function') {
    throw new Error('Your browser is missing required image APIs (createImageBitmap). Please update your browser.');
  }
}

export function validateImageFile(file) {
  if (!file) throw new Error('No file selected.');
  if (!ALLOWED_TYPES.has(file.type)) {
    throw new Error('Unsupported file format. Please upload a PNG, JPG, or WebP image.');
  }
  if (file.size > MAX_FILE_BYTES) {
    throw new Error(`Image is too large (${(file.size / 1024 / 1024).toFixed(1)} MB). Maximum allowed size is 12 MB.`);
  }
}

async function downscaleIfNeeded(file) {
  const bitmap = await createImageBitmap(file);
  const { width, height } = bitmap;

  if (width <= MAX_DIMENSION && height <= MAX_DIMENSION) {
    bitmap.close();
    return file;
  }

  const scale = MAX_DIMENSION / Math.max(width, height);
  const targetW = Math.round(width * scale);
  const targetH = Math.round(height * scale);

  const canvas = document.createElement('canvas');
  canvas.width = targetW;
  canvas.height = targetH;
  const ctx = canvas.getContext('2d');
  ctx.drawImage(bitmap, 0, 0, targetW, targetH);
  bitmap.close();

  const blob = await new Promise((resolve, reject) => {
    canvas.toBlob(
      (b) => (b ? resolve(b) : reject(new Error('Failed to resize image before processing.'))),
      'image/png'
    );
  });

  canvas.width = 0;
  canvas.height = 0;
  return blob;
}

export async function processImage(file, onProgress) {
  checkBrowserSupport();
  validateImageFile(file);

  const preparedBlob = await downscaleIfNeeded(file);

  try {
    return await removeBackground(preparedBlob, {
      model: 'isnet_fp16',
      output: { format: 'image/png', quality: 1 },
      progress: (key, current, total) => {
        if (!onProgress || !total) return;
        const pct = Math.min(100, Math.round((current / total) * 100));
        const label = key.includes('fetch')
          ? 'Downloading AI model (cached after first run)...'
          : 'Removing background...';
        onProgress(pct, label);
      }
    });
  } catch (err) {
    const msg = String(err?.message || err);
    if (/memory|oom|allocation|abort/i.test(msg)) {
      throw new Error('Your device ran low on memory while processing this image. Close other tabs or try a smaller photo.');
    }
    throw new Error(`Background removal failed: ${msg}`);
  }
}
