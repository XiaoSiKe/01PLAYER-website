import assert from 'node:assert/strict';
import { test } from 'node:test';
import * as images from '../src/components/imageSource.js';
import assets from '../src/data/image-assets.json' with { type: 'json' };

test('a photo thumbnail and its original share display variants and full preview', () => {
  const thumbnail = '/images/competition/competition-01-thumb.webp';
  const original = '/images/competition/competition-01.webp';
  for (const width of [120, 280, 700]) {
    assert.equal(images.imageSource(thumbnail, width, Infinity, 2), images.imageSource(original, width, Infinity, 2));
  }
  assert.equal(images.imageOriginal(thumbnail), original);
  assert.deepEqual(images.imageDimensions(thumbnail), images.imageDimensions(original));
});

test('a large image uses its original when no display variant has enough pixels', () => {
  const source = '/images/activity-photos/activity-11.jpg';
  assert.equal(images.imageSource(source, 900, 900, 2), source);
  assert.equal(images.imageOriginal(images.imageSource(source, 150, 150, 2)), source);
});

test('the default selection respects the screen density', () => {
  const previous = globalThis.devicePixelRatio;
  try {
    globalThis.devicePixelRatio = 3;
    const source = '/images/activity-photos/activity-11.jpg';
    assert.equal(images.imageSource(source, 270, 270), images.imageSource(source, 270, 270, 3));
    assert.notEqual(images.imageSource(source, 270, 270), images.imageSource(source, 270, 270, 1.5));
  } finally {
    if (previous === undefined) delete globalThis.devicePixelRatio;
    else globalThis.devicePixelRatio = previous;
  }
});

test('published replacements and uploaded display sizes resolve to one original', () => {
  const previous = globalThis.__clubContent;
  const original = '/cms-api/media/file/photo.jpg';
  const card = '/cms-api/media/file/photo-640.jpg';
  try {
    globalThis.__clubContent = {
      assets: { '/images/competition/competition-01.webp': original },
      images: { [original]: { width: 2400, height: 1600, variants: [
        { src: card, width: 640, height: 427 },
        { src: original, width: 2400, height: 1600 },
      ] } },
    };
    assert.equal(images.imageOriginal('/images/competition/competition-01-thumb.webp'), original);
    assert.equal(images.imageOriginal(card), original);
    assert.equal(images.imageSource(original, 200, 140, 2), card);
    assert.equal(images.imageSource(card, 1500, 1000, 2), original);
  } finally {
    if (previous === undefined) delete globalThis.__clubContent;
    else globalThis.__clubContent = previous;
  }
});

test('album-only CMS pictures request a display size and keep the original for zoom', () => {
  const original = '/cms-api/media/file/album-photo.jpg';
  const thumb = images.imageSource(original, 192, 144, 2);
  assert.equal(thumb, original + '?previewWidth=384');
  assert.equal(images.imageOriginal(thumb), original);
  assert.equal(images.imageSource(thumb, 216, 180, 1), original + '?previewWidth=216');
});

test('every managed image can be selected at its native size without losing resolution', () => {
  for (const [source, asset] of Object.entries(assets)) {
    const original = images.imageOriginal(source);
    const size = images.imageDimensions(original);
    const selected = images.imageSource(source, size.width, size.height, 3);
    assert.equal(selected, original, source);
    for (const variant of asset.variants) assert.equal(images.imageOriginal(variant.src), original, variant.src);
  }
});

test('QR codes, vector marks and external images keep their source', () => {
  for (const source of ['/images/join-official-wechat-qr.png', '/images/club-logo-white.svg', 'https://example.test/photo.jpg']) {
    assert.equal(images.imageSource(source, 900, 900, 3), source);
    assert.equal(images.imageOriginal(source), source);
  }
});
