import { siteAsset } from '../editorial/content.js';
import assets from '../data/image-assets.json' with { type: 'json' };

const variantOriginals = new Map(Object.entries(assets).flatMap(([source, asset]) =>
  asset.variants.map(variant => [variant.src, asset.canonicalSrc || source])));
let publishedImages;
let publishedOriginals = new Map();

// Every display size points back to the same original, including old thumbnail
// URLs and sizes created by the operations media library.
export function imageOriginal(src) {
  if (typeof src === 'string' && src.startsWith('/cms-api/media/file/')) src = src.replace(/\?previewWidth=\d+$/, '');
  const images = globalThis.__clubContent?.images;
  if (images !== publishedImages) {
    publishedImages = images;
    publishedOriginals = new Map(Object.entries(images || {}).flatMap(([source, asset]) =>
      asset.variants.map(variant => [variant.src, source])));
  }
  src = siteAsset(src);
  src = publishedOriginals.get(src) || variantOriginals.get(src) || src;
  return siteAsset(assets[src]?.canonicalSrc || src);
}

// Use enough pixels for the actual display and screen density. If the available
// variants are too small, use the original instead of stretching a thumbnail.
export function imageSource(src, width, height = Infinity, dpr = globalThis.devicePixelRatio || 1, fit = 'contain') {
  src = imageOriginal(src);
  const asset = globalThis.__clubContent?.images?.[src] || assets[src];
  if (!asset) {
    // Album uploads can be published independently of the editorial snapshot.
    const pixels = Math.ceil(width * dpr);
    return Number.isSafeInteger(pixels) && pixels > 0 && /^\/cms-api\/media\/file\/[^/?#]+$/.test(src)
      ? src + '?previewWidth=' + pixels : src;
  }
  const scale = fit === 'cover'
    ? Math.max(width / asset.width, height / asset.height)
    : Math.min(width / asset.width, height / asset.height);
  const edge = Math.max(asset.width, asset.height) * scale * dpr;
  if (edge >= Math.max(asset.width, asset.height)) return src;
  return asset.variants.find(item => Math.max(item.width, item.height) >= edge)?.src || src;
}

export function imageDimensions(src) {
  src = imageOriginal(src);
  const asset = globalThis.__clubContent?.images?.[src] || assets[src];
  return asset ? { width: asset.width, height: asset.height } : {};
}
