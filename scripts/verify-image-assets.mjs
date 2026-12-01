import assert from 'node:assert/strict';
import { readFileSync, existsSync } from 'node:fs';
import { fileURLToPath } from 'node:url';
import { join } from 'node:path';
import { createHash } from 'node:crypto';
import { inflateSync } from 'node:zlib';
import { imageOriginal, imageSource } from '../src/components/imageSource.js';
import { tunnelCardWidth, tunnelPhotos } from '../src/components/heroImages.js';
import { pioneers } from '../src/data/pioneers.js';
import { businesses } from '../src/data/business.js';
import { contactQr } from '../src/data/community.js';
import assets from '../src/data/image-assets.json' with { type: 'json' };

const publicRoot = fileURLToPath(new URL('../public/', import.meta.url));
const variants = new Map();
function pngProfile(buffer) {
  if (buffer.toString('ascii', 1, 4) !== 'PNG') return undefined;
  for (let offset = 8; offset + 12 <= buffer.length;) {
    const length = buffer.readUInt32BE(offset);
    if (buffer.toString('ascii', offset + 4, offset + 8) === 'iCCP') {
      const data = buffer.subarray(offset + 8, offset + 8 + length);
      return inflateSync(data.subarray(data.indexOf(0) + 2));
    }
    offset += length + 12;
  }
}
function webpProfile(buffer) {
  for (let offset = 12; offset + 8 <= buffer.length;) {
    const length = buffer.readUInt32LE(offset + 4);
    if (buffer.toString('ascii', offset, offset + 4) === 'ICCP') return buffer.subarray(offset + 8, offset + 8 + length);
    offset += 8 + length + (length % 2);
  }
}
function webpSize(buffer) {
  assert.equal(buffer.toString('ascii', 0, 4), 'RIFF');
  assert.equal(buffer.toString('ascii', 8, 12), 'WEBP');
  const kind = buffer.toString('ascii', 12, 16);
  if (kind === 'VP8X') return [buffer.readUIntLE(24, 3) + 1, buffer.readUIntLE(27, 3) + 1];
  if (kind === 'VP8L') {
    const bits = buffer.readUInt32LE(21);
    return [(bits & 0x3fff) + 1, ((bits >>> 14) & 0x3fff) + 1];
  }
  assert.equal(kind, 'VP8 ');
  return [buffer.readUInt16LE(26) & 0x3fff, buffer.readUInt16LE(28) & 0x3fff];
}
for (const [src, image] of Object.entries(assets)) {
  assert.ok(!/qr|wechat/.test(src), 'QR images must keep their original pixels.');
  assert.ok(existsSync(join(publicRoot, src)));
  const original = readFileSync(join(publicRoot, src));
  const profile = /\/partners\/|\/business-/.test(src) ? pngProfile(original) : undefined;
  assert.equal(createHash('sha256').update(original).digest('hex'), image.sourceHash,
    `${src} changed; run npm run images:build to regenerate its display variants.`);
  if (image.canonicalSrc) {
    assert.ok(assets[image.canonicalSrc] && !assets[image.canonicalSrc].canonicalSrc, `${src}: one full-resolution owner`);
    assert.equal(image.variants.length, 0, `${src}: reuse the original's display variants`);
    assert.equal(imageOriginal(src), image.canonicalSrc);
    for (const width of [160, 320, 700])
      assert.equal(imageSource(src, width, Infinity, 2), imageSource(image.canonicalSrc, width, Infinity, 2));
    continue;
  }
  assert.ok(image.variants.length > 0);
  let previous = 0;
  for (const variant of image.variants) {
    const buffer = readFileSync(join(publicRoot, variant.src));
    if (profile) assert.ok(webpProfile(buffer)?.equals(profile), `${variant.src}: preserve the original logo color profile`);
    assert.deepEqual(webpSize(buffer), [variant.width, variant.height], variant.src);
    assert.equal(buffer.length, variant.bytes);
    const edge = Math.max(variant.width, variant.height);
    assert.ok(edge > previous && edge <= Math.max(image.width, image.height), variant.src);
    previous = edge;
    variants.set(variant.src, variant);
  }
}
const bytes = src => {
  const image = variants.get(src) || assets[src];
  assert.ok(image, src);
  return image.width * image.height * 4;
};
for (const pioneer of pioneers) {
  assert.ok(bytes(imageSource(pioneer.photo, 44, 44, 1.5)) <= 96 * 96 * 4, pioneer.name);
  assert.ok(bytes(imageSource(pioneer.photo, 160, 200, 1.5)) <= 320 * 320 * 4, pioneer.name);
}
const textureBytes = businesses.reduce((sum, item) => {
  const edge = 280 * (item.imageScale || 1);
  return sum + bytes(imageSource(item.src, edge, edge, 1.5));
}, 0);
assert.ok(textureBytes <= 5 * 480 * 480 * 4, 'Carousel texture budget exceeded.');
// Keep the tunnel at 1.5x sampling while limiting the longest edge of tall cards.
for (const photo of tunnelPhotos) {
  assert.ok(assets[imageOriginal(photo.src)].variants.some(variant => Math.max(variant.width, variant.height) === 480), photo.id);
  const width = tunnelCardWidth(1500, photo);
  const selected = variants.get(imageSource(photo.src, width, width * photo.height / photo.width, 1.5));
  assert.ok(Math.max(selected.width, selected.height) <= 480, photo.id);
  assert.ok(selected.width >= width * 1.5 - 1, `${photo.id}: tunnel sampling target`);
}
// Intermediate sizes must retain the same sampling density while fitting a
// smaller decoded-pixel budget on both high-DPR phones and desktop screens.
for (const [viewportWidth, budget] of [[390, 3_400_000], [1440, 9_000_000], [1500, 9_200_000]]) {
  const selected = tunnelPhotos.map(photo => {
    const width = tunnelCardWidth(viewportWidth, photo);
    const variant = variants.get(imageSource(photo.src, width, width * photo.height / photo.width, 1.5));
    assert.ok(variant.width >= width * 1.5 - 1, `${photo.id}: preserve tunnel density at ${width}px`);
    return variant;
  });
  assert.ok(selected.reduce((sum, image) => sum + image.width * image.height * 4, 0) <= budget,
    `Tunnel decoded-pixel budget exceeded at ${viewportWidth}px viewport width.`);
}
for (const pioneer of pioneers) {
  assert.ok(bytes(imageSource(pioneer.photo, 80, 100, 1.5)) <= 128 * 128 * 4, `${pioneer.name}: small portrait budget`);
}
assert.ok(existsSync(join(publicRoot, contactQr.image)), 'official contact QR asset exists');
assert.equal(imageSource(contactQr.image, 300, 300), contactQr.image);
assert.equal(imageSource('/images/partners/chinamobile.svg', 144, 34), '/images/partners/chinamobile.svg');
console.log(`Image assets verified: ${Object.keys(assets).length} sources, ${variants.size} variants, ${Object.values(assets).filter(asset => asset.canonicalSrc).length} thumbnails share originals; explicit 1.5 DPR budget checks passed.`);
