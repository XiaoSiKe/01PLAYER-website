import assert from 'node:assert/strict';
import { chromium } from 'playwright-core';

const origin = process.env.COMMUNITY_PREVIEW_URL || 'http://127.0.0.1:5174';
const browser = await chromium.launch({ channel: 'chrome', headless: true });
try {
  const page = await browser.newPage({ viewport: { width: 390, height: 844 }, reducedMotion: 'reduce' });
  const errors = [];
  page.on('pageerror', error => errors.push(error.message));
  let blocked = true, rejected = 0;
  await page.route(/\/(?:assets\/main-[^/]+\.js|src\/main\.jsx)(?:\?.*)?$/, route => {
    if (blocked) { rejected++; return route.abort('failed'); }
    return route.continue();
  });
  await page.goto(origin + '/players');
  await page.getByRole('alert').filter({ hasText: '页面暂时无法加载' }).waitFor({ timeout: 5000 });
  assert.ok(rejected > 0);
  assert.deepEqual(errors, []);
  blocked = false;
  await page.getByRole('button', { name: '重新加载', exact: true }).click();
  await page.locator('.staggered-menu-header').waitFor();
  assert.equal(await page.getByRole('alert').filter({ hasText: '页面暂时无法加载' }).count(), 0);
  assert.deepEqual(errors, []);
  console.log('通过 启动模块加载失败时提示重试，恢复网络后可重新加载，无未处理异常');
} finally {
  await browser.close();
}
