import assert from 'node:assert/strict';
import { chromium } from 'playwright-core';

const origin = process.env.COMMUNITY_PREVIEW_URL || 'http://127.0.0.1:5173';
const browser = await chromium.launch({ channel: 'chrome', headless: true });
try {
  for (const width of [1440, 390]) {
    const mobile = width < 760;
    const page = await browser.newPage({ viewport: { width, height: 844 }, hasTouch: mobile, isMobile: mobile });
    const errors = [];
    page.on('pageerror', error => errors.push(error.message));
    await page.goto(origin);
    const initialTime = await page.evaluate(() => performance.timeOrigin);
    const players = page.locator('.home-work-panel-link').getByText('玩家计划', { exact: true });
    await players.scrollIntoViewIfNeeded();
    const previousTop = await page.evaluate(() => scrollY);
    await players.click();
    await page.locator('.calendar-tools').waitFor();
    assert.equal(await page.evaluate(() => performance.timeOrigin), initialTime);
    assert.equal(await page.evaluate(() => scrollY), 0);
    await page.getByRole('group', { name: '活动分类' }).getByRole('button', { name: '赛事', exact: true }).click();
    await page.waitForURL(url => url.searchParams.get('category') === 'competition');
    await page.goBack();
    await page.locator('.homepage').waitFor();
    await page.waitForFunction(y => Math.abs(scrollY - y) <= 4, previousTop);
    await page.goForward();
    await page.locator('.calendar-tools').waitFor();
    assert.equal(await page.getByRole('button', { name: '赛事', exact: true }).getAttribute('aria-pressed'), 'true');
    await page.goBack();
    const plaza = page.locator('.hero-actions').getByRole('link', { name: '共创广场', exact: true });
    if (mobile) await plaza.tap();
    else { await plaza.focus(); await page.keyboard.press('Enter'); }
    await page.locator('.plaza-results').waitFor();
    assert.equal(await page.evaluate(() => performance.timeOrigin), initialTime);
    await page.reload();
    await page.locator('.plaza-results').waitFor();
    assert.notEqual(await page.evaluate(() => performance.timeOrigin), initialTime);
    assert.deepEqual(errors, []);
    console.log('通过 官网入口站内切换、返回滚动位置、前进筛选与独立刷新', width);
    await page.close();
  }
} finally { await browser.close(); }
