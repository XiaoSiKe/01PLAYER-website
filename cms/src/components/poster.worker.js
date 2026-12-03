// Keep full-resolution decoding and WebP encoding off the editor's UI thread.
async function staticPng(file) {
  const bytes = new DataView(await file.slice(0, 65536).arrayBuffer());
  for (let offset = 8; offset + 12 <= bytes.byteLength;) {
    const type = bytes.getUint32(offset + 4);
    if (type === 0x6163544c) return false; // acTL precedes the first IDAT in animated PNGs.
    if (type === 0x49444154) return true;
    offset += 12 + bytes.getUint32(offset);
  }
  return false;
}

async function encode(bitmap, limit, quality) {
  const scale = Math.min(1, limit / Math.max(bitmap.width, bitmap.height));
  const canvas = new OffscreenCanvas(Math.max(1, Math.round(bitmap.width * scale)), Math.max(1, Math.round(bitmap.height * scale)));
  canvas.getContext('2d').drawImage(bitmap, 0, 0, canvas.width, canvas.height);
  return canvas.convertToBlob({ type: 'image/webp', quality });
}

self.onmessage = async ({ data: file }) => {
  let bitmap;
  try {
    bitmap = await createImageBitmap(file);
    const tiny = await encode(bitmap, 40, 0.6);
    const preview = tiny.type === 'image/webp' && tiny.size < 2048 ? new FileReaderSync().readAsDataURL(tiny) : '';
    let upload = file;
    if (file.size > 256 * 1024 && (file.type === 'image/jpeg' || (file.type === 'image/png' && await staticPng(file)))) {
      const blob = await encode(bitmap, 2560, 0.88);
      if (blob.type === 'image/webp' && blob.size < file.size) {
        upload = new File([blob], file.name.replace(/\.[^.]+$/, '') + '.webp', { type: blob.type });
      }
    }
    self.postMessage({ file: upload, preview });
  } catch {
    self.postMessage({ file, preview: '' });
  } finally {
    bitmap?.close();
  }
};
