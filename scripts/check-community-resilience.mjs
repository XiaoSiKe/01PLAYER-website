// Exercise the shipped components with disposable browser state and no business writes.
import assert from 'node:assert/strict';
import { mkdtemp, rm } from 'node:fs/promises';
import { tmpdir } from 'node:os';
import { join } from 'node:path';
import { fileURLToPath } from 'node:url';
import { createServer } from 'vite';
import { chromium } from 'playwright-core';

const root = fileURLToPath(new URL('../', import.meta.url));
const temp = await mkdtemp(join(tmpdir(), '01player-resilience-'));
const keys = ['PLAYER_ORIGIN', 'COMMUNITY_DATA_FILE', 'CLUB_CMS_DATA'];
const prior = new Map(keys.map(key => [key, process.env[key]]));
Object.assign(process.env, { PLAYER_ORIGIN: '', COMMUNITY_DATA_FILE: join(temp, 'community.json'), CLUB_CMS_DATA: temp });
const fixtureId = 'virtual:community-resilience';
const fixture = `
import React from 'react';
import { createRoot } from 'react-dom/client';
import { ThemeContext } from '/src/ThemeControl.jsx';
import { Form, Field } from '/src/community/CommunityUi.jsx';
import ProjectImageFields from '/src/community/plaza/ProjectImageFields.jsx';
let root;
export function mount(kind, value = {}) {
  window.restoreFixtureStorage?.();
  root?.unmount();
  const target = document.createElement('main');
  document.body.replaceChildren(target);
  root = createRoot(target);
  window.fixtureSubmissions = 0;
  const child = kind === 'form'
    ? React.createElement(Form, { draftKey: 'resilience-draft', onSubmit: async () => { window.fixtureSubmissions++; } },
        React.createElement(Field, { label: '验收字段', name: 'value', defaultValue: '已确认的内容' }))
    : React.createElement(ProjectImageFields, { value, staffPreview: kind === 'staff-images' });
  root.render(React.createElement(ThemeContext.Provider, { value: { theme: 'light' } }, child));
}
`;
let server, browser;
try {
  server = await createServer({
    root, cacheDir: join(temp, 'vite-cache'), logLevel: 'error',
    server: { host: '127.0.0.1', port: 0, strictPort: false },
    plugins: [{
      name: 'community-resilience-fixture',
      resolveId: id => id === '/__resilience_fixture__.js' ? fixtureId : undefined,
      load: id => id === fixtureId ? fixture : undefined,
    }],
  });
  await server.listen();
  const origin = 'http://127.0.0.1:' + server.httpServer.address().port;
  browser = await chromium.launch({ channel: 'chrome', headless: true });
  const page = await browser.newPage({ viewport: { width: 390, height: 844 }, reducedMotion: 'reduce' });
  page.setDefaultTimeout(10000);
  const errors = [];
  page.on('pageerror', error => errors.push(error.message));
  await page.goto(origin + '/plaza');
  await page.locator('.community-page').waitFor();
  const mount = async (kind, value) => {
    await page.evaluate(async ({ kind, value }) => (await import('/__resilience_fixture__.js')).mount(kind, value), { kind, value });
    await page.locator(kind === 'form' ? 'form' : '.project-image-fields').waitFor();
  };
  const png = await page.evaluate(() => {
    const canvas = document.createElement('canvas');
    canvas.width = canvas.height = 32;
    const ctx = canvas.getContext('2d');
    return Object.fromEntries(['red', 'blue'].map(color => {
      ctx.fillStyle = color; ctx.fillRect(0, 0, 32, 32);
      return [color, canvas.toDataURL('image/png').split(',')[1]];
    }));
  });
  const file = color => ({ name: color + '.png', mimeType: 'image/png', buffer: Buffer.from(png[color], 'base64') });
  const pauseDecoder = () => page.evaluate(() => {
    window.fixtureNativeDecode ||= Image.prototype.decode;
    window.fixtureDecoders = [];
    Image.prototype.decode = async function () {
      await window.fixtureNativeDecode.call(this);
      await new Promise(resolve => window.fixtureDecoders.push(resolve));
    };
  });
  const finish = async index => {
    await page.evaluate(index => window.fixtureDecoders[index](), index);
    await page.evaluate(() => new Promise(resolve => requestAnimationFrame(() => requestAnimationFrame(resolve))));
  };
  const cover = () => page.locator('input[name="imageUrl"]');

  await mount('form');
  await page.evaluate(() => {
    const remove = Storage.prototype.removeItem;
    Storage.prototype.removeItem = function (key) {
      if (key === 'resilience-draft') throw new DOMException('Storage denied', 'SecurityError');
      return remove.call(this, key);
    };
    window.restoreFixtureStorage = () => { Storage.prototype.removeItem = remove; };
  });
  await page.getByRole('button', { name: '提交', exact: true }).click();
  await page.waitForFunction(() => window.fixtureSubmissions === 1);
  assert.equal(await page.getByRole('alert').count(), 0, '成功提交不能因清理本地草稿失败而误报错误');
  console.log('通过：草稿存储被拒绝时，成功提交仍按成功处理');

  for (const showcaseImages of ['null', '{}', '42', 'invalid JSON', [null, {}, false]]) {
    await mount('images', { showcaseImages });
    assert.equal(await page.locator('input[name="showcaseImages"]').inputValue(), '[]');
  }
  console.log('通过：异常图片草稿可重新编辑，图片控件正常显示');

  await mount('staff-images', { imageUrl: {}, bannerUrl: 123, showcaseImages: ['first.jpg', 'second.jpg', 'invisible-third.jpg'] });
  assert.equal(await page.locator('input[name="imageUrl"]').inputValue(), '');
  assert.equal(await page.locator('input[name="bannerUrl"]').inputValue(), '');
  assert.equal(await page.locator('input[name="showcaseImages"]').inputValue(), '["first.jpg","second.jpg"]');
  console.log('通过：异常图片字段不会阻断后台预览，多余旧图片不会滞留在不可见字段中');

  await mount('images'); await pauseDecoder();
  const input = page.getByLabel('卡片封面', { exact: true });
  await input.setInputFiles(file('red'));
  await page.waitForFunction(() => window.fixtureDecoders.length === 1);
  await input.setInputFiles(file('blue'));
  await page.waitForFunction(() => window.fixtureDecoders.length === 2);
  await finish(1);
  const latest = await cover().inputValue();
  assert.ok(latest.startsWith('data:image/jpeg;'));
  await finish(0);
  assert.ok(await cover().inputValue() === latest, '较早上传的慢响应不能覆盖最后选择的图片');
  console.log('通过：图片处理乱序结束时保留最后一次选择');

  await mount('images'); await pauseDecoder();
  await input.setInputFiles(file('red'));
  await page.waitForFunction(() => window.fixtureDecoders.length === 1);
  await input.setInputFiles(file('blue'));
  await page.waitForFunction(() => window.fixtureDecoders.length === 2);
  await finish(0);
  assert.ok(await input.evaluate(node => node.validity.customError), '最新图片仍在处理中时继续阻止提前提交');
  await finish(1);
  assert.equal(await input.evaluate(node => node.validity.customError), false);
  console.log('通过：旧处理完成不会提前解除最新图片的提交保护');

  await page.evaluate(() => { Image.prototype.decode = window.fixtureNativeDecode; });
  await mount('images', { imageUrl: 'data:image/png;base64,' + png.red }); await pauseDecoder();
  await input.setInputFiles(file('blue'));
  await page.waitForFunction(() => window.fixtureDecoders.length === 1);
  await page.getByRole('button', { name: '移除', exact: true }).click();
  await finish(0);
  assert.equal(await cover().inputValue(), '', '移除图片后，正在处理的结果不能将图片重新添加回来');
  assert.equal(await input.evaluate(node => node.validity.customError), false);
  assert.deepEqual(errors, []);
  console.log('通过：移除图片会取消尚未完成的图片替换');
} finally {
  await browser?.close();
  await server?.close();
  for (const [key, value] of prior) {
    if (value === undefined) delete process.env[key]; else process.env[key] = value;
  }
  await rm(temp, { recursive: true, force: true });
}
