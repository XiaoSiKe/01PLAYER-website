import assert from 'node:assert/strict';
import { chromium } from 'playwright-core';

const origin = process.env.COMMUNITY_PREVIEW_URL || 'http://127.0.0.1:5173';
const album = { eventId: 'mobile-gallery-preview', category: 'competition', name: '手机目录验证：这是一个较长的活动影像标题', photos: [
  { id: 'mobile-photo', title: '手机验证影像', description: '选手在现场合影', category: 'competition', image: '/images/activity-photos/activity-05.jpg', date: '2035.12.01' },
] };
const multiPhotoAlbum = { eventId: 'mobile-gallery-grid', category: 'competition', name: '照片墙排布验证',
  photos: Array.from({ length: 12 }, (_, index) => {
    const number = String(index + 1).padStart(2, '0');
    return { id: 'grid-' + number, title: '照片 ' + number, category: 'competition', image: '/images/activity-photos/activity-' + number + '.jpg' };
  }) };
const browser = await chromium.launch({ channel: 'chrome', headless: true });
async function geometry(page, expected) {
  const handle = await page.waitForFunction(expected => {
    const e = document.querySelector('.pg-cell'), image = e?.querySelector('.pg-thumb');
    const cell = Number.parseFloat(e?.style.width);
    if (!e || !image || !Number.isFinite(cell) || expected && Math.abs(cell - expected) > .02) return false;
    return { cell, image: Number.parseFloat(getComputedStyle(image).width), height: Number.parseFloat(image.style.height),
      cardHeight: Number.parseFloat(e.style.height), padding: Number.parseFloat(e.style.padding),
      opacity: getComputedStyle(e).opacity, transform: e.style.transform };
  }, expected);
  return handle.jsonValue();
}
async function swipeVertically(page, distance) {
  const session = await page.context().newCDPSession(page);
  const { width, height } = page.viewportSize();
  const x = Math.round(width / 2), start = Math.round(height / 2);
  try {
    await session.send('Input.dispatchTouchEvent', { type: 'touchStart', touchPoints: [{ x, y: start }] });
    for (let step = 1; step <= 6; step++) {
      await session.send('Input.dispatchTouchEvent', { type: 'touchMove',
        touchPoints: [{ x, y: Math.round(start + distance * step / 6) }] });
    }
    await session.send('Input.dispatchTouchEvent', { type: 'touchEnd', touchPoints: [] });
  } finally { await session.detach(); }
}

async function dragVertically(page, distance) {
  const { width, height } = page.viewportSize();
  const x = width / 2, y = height / 2;
  await page.mouse.move(x, y);
  await page.mouse.down();
  await page.mouse.move(x, y + distance, { steps: 6 });
  await page.mouse.up();
}

async function wheelVertically(page, distance) {
  const { width, height } = page.viewportSize();
  await page.mouse.move(width / 2, height / 2);
  await page.mouse.wheel(0, -distance);
}

async function checkVerticalPanning(page, move = swipeVertically) {
  const first = page.locator('.pg-cell').first();
  const initial = await first.evaluate(el => el.getBoundingClientRect().top);
  await move(page, -180);
  const up = await page.waitForFunction(top => {
    const y = document.querySelector('.pg-cell').getBoundingClientRect().top;
    return y < top - 12 ? y : false;
  }, initial, { timeout: 5000 });
  await move(page, 200);
  await page.waitForFunction(top => document.querySelector('.pg-cell').getBoundingClientRect().top > top + 12,
    await up.jsonValue(), { timeout: 5000 });
  assert.equal(await page.locator('#pg-focus-card.on').count(), 0);
}

try {
  for (const width of [320, 390, 1440]) {
    const mobile = width <= 760;
    const page = await browser.newPage({ viewport: { width, height: 844 }, hasTouch: mobile, isMobile: mobile, reducedMotion: 'reduce' });
    const errors = [];
    page.on('pageerror', error => errors.push(error.message));
    await page.route('**/site-content/manifest.json', route => route.fulfill({ json: { sections: { activityPhotos: [], competitionItems: [] } } }));
    await page.route('**/api/community/**', route => {
      const path = new URL(route.request().url()).pathname.split('/api/community/')[1];
      return route.fulfill({ json: path === 'session' ? { user: null, demo: true } : path === 'albums' ? [album, multiPhotoAlbum] : [] });
    });
    await page.goto(origin + '/?page=time-machine');
    const baseSize = Math.min(215.6, (width - 24) * .4928);
    const mobileScale = mobile ? .8 : 1;
    const columns = width === 320 ? 2 : 3;
    const filledWidth = (width - 24 - (columns - 1) * 8) / columns;
    const overview = await geometry(page, mobile ? filledWidth : baseSize);
    const toggle = mobile ? page.getByRole('button', { name: '目录', exact: true }) : page.locator('.tm-catalog-toggle');
    const directory = mobile ? page.locator('.tm-mobile-directory > .staggered-menu-panel')
      : page.getByRole('dialog', { name: '影像目录', exact: true });
    const selectCategory = async name => {
      await toggle.click();
      await directory.getByRole('button', { name, exact: true }).click();
    };
    const mode = await page.locator('#pg-stage').getAttribute('data-presentation');
    assert.equal(mode, mobile ? 'bright' : 'spotlight');
    for (const selector of ['#pg-dim','#pg-spotlight','#pg-vignette']) {
      assert.equal(await page.locator(selector).evaluate(e => getComputedStyle(e).display), mobile ? 'none' : 'block');
    }
    if (mobile) {
      assert.equal(await page.getByRole('button', { name: '打开社区菜单', exact: true }).count(), 0);
      assert.equal(await page.locator('.tm-session-select').count(), 0);
      const horizontal = await page.locator('.pg-cell').evaluateAll(cells => ({
        left: Math.min(...cells.map(cell => cell.getBoundingClientRect().left)),
        right: Math.max(...cells.map(cell => cell.getBoundingClientRect().right)),
        columns: new Set(cells.map(cell => cell.style.left)).size,
      }));
      assert.equal(horizontal.columns, columns);
      assert.ok(Math.abs(horizontal.left - 12) < 1 && Math.abs(horizontal.right - (width - 12)) < 1);
      assert.equal(overview.opacity, '1');
      assert.match(overview.transform, /rotateY\(0deg\).*rotateX\(0deg\).*scale\(1\)/);
      await page.locator('.pg-thumb').first().tap();
      await page.locator('#pg-focus-card.on').waitFor();
      await page.waitForFunction(() => document.querySelector('#pg-focus-img')?.naturalWidth > 0);
      await page.setViewportSize({ width: width + 8, height: 780 });
      await page.waitForTimeout(550);
      const preview = await page.locator('#pg-focus-img').evaluate(e => {
        const r = e.getBoundingClientRect();
        return { width: r.width, ratio: r.width / r.height, natural: e.naturalWidth / e.naturalHeight };
      });
      assert.ok(Math.abs(preview.ratio - preview.natural) < .01);
      assert.ok(preview.width <= width + 8 - 30);
      await page.keyboard.press('Escape');
      await page.waitForFunction(() => !document.body.classList.contains('pg-focused'));
      await page.setViewportSize({ width, height: 844 });
      await checkVerticalPanning(page);
    }
    await selectCategory('玩家计划');
    const label = page.locator('.tm-session-select .choice-menu__label');
    await label.waitFor();
    assert.equal(await label.textContent(), '全部场次');
    const select = page.locator('.tm-session-select .language-switcher__trigger');
    if (mobile) {
      const box = await select.boundingBox();
      const directoryButton = await toggle.boundingBox();
      assert.ok(box.x <= 14 && box.width >= width - 30 && box.y >= directoryButton.y + directoryButton.height);
      assert.equal(await select.locator('.language-switcher__chevron').isVisible(), true);
      await selectCategory('零一沙龙');
      await label.getByText('全部沙龙', { exact: true }).waitFor();
    }
    await selectCategory('零一赛事');
    await label.getByText(mobile ? '全部赛事' : '全部场次', { exact: true }).waitFor();
    await select.click();
    await page.getByRole('menuitemradio', { name: album.name, exact: true }).click();
    await page.waitForFunction(name => document.querySelector('.tm-session-select .choice-menu__label')?.textContent === name, album.name);
    assert.equal(await label.textContent(), album.name);
    assert.equal(new URL(page.url()).searchParams.get('event'), album.eventId);
    const sessionWidth = mobile ? width - 24 : baseSize * 1.3;
    const session = await geometry(page, sessionWidth);
    assert.ok(Math.abs(session.padding - 10 * mobileScale) < .02);
    assert.ok(Math.abs(session.image - (sessionWidth - 20 * mobileScale)) < .04);
    assert.ok(Math.abs(session.cardHeight - session.height - 50 * mobileScale) < .03);
    if (mobile) {
      assert.ok(await label.evaluate(e => e.scrollHeight <= e.clientHeight + 1 && e.scrollWidth <= e.clientWidth + 1));
      assert.equal(await page.locator('.pg-cell').first().evaluate(e => getComputedStyle(e).opacity), '1');
      await page.locator('.pg-thumb').first().tap();
      await page.locator('.pg-cap-head').getByText('零一赛事｜' + album.name, { exact:true }).waitFor();
      await page.locator('.pg-cap-desc').getByText('手机验证影像 · 选手在现场合影', { exact:true }).waitFor();
      assert.equal(await page.locator('#pg-focus-card').getByRole('link').count(), 0);
      assert.equal(await page.getByRole('link', { name:'报道', exact:true }).count(), 0);
      await page.keyboard.press('Escape');
      await checkVerticalPanning(page);
      await checkVerticalPanning(page, dragVertically);
      await checkVerticalPanning(page, wheelVertically);
    }
    await selectCategory('全部影像');
    await geometry(page, overview.cell);
    assert.equal(await page.locator('.tm-session-select').count(), 0);
    if (mobile) {
      await page.goto(origin + '/?page=time-machine&view=archive');
      await directory.getByRole('button', { name: '全部影像', exact: true }).waitFor();
      assert.equal(await toggle.getAttribute('aria-expanded'), 'true');
    }
    assert.ok(await page.evaluate(() => document.documentElement.scrollWidth <= innerWidth));
    assert.deepEqual(errors, []);
    await page.close();
    console.log('通过 时光机目录、场次范围、照片墙铺满、触摸与鼠标滚动、原图预览', width);
  }
} finally { await browser.close(); }
