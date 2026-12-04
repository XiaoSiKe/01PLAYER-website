import assert from 'node:assert/strict';
import { chromium } from 'playwright-core';

const origin = process.env.COMMUNITY_PREVIEW_URL || 'http://127.0.0.1:5173';
const event = { id: 'poster-event', name: '活动海报验收', status: 'active', type: '比赛',
  coverUrl: '/cms-api/media/file/perf-poster.jpg', rules: [], description: '活动介绍' };
const project = { id: 'poster-project', name: '项目海报验收', status: 'approved', author: '玩家',
  imageUrl: '/api/community/project-media/cover.jpg', bannerUrl: '/api/community/project-media/banner.jpg',
  description: '项目介绍', eventId: event.id, eventName: event.name, showcaseImages: [] };
const sample = Buffer.from('iVBORw0KGgoAAAANSUhEUgAAAAEAAAABCAQAAAC1HAwCAAAAC0lEQVR42mP8/x8AAwMCAO+aVCsAAAAASUVORK5CYII=', 'base64');
const browser = await chromium.launch({ channel: 'chrome' });
try {
  for (const section of ['plaza', 'players']) {
    const page = await browser.newPage({ viewport: { width: 390, height: 844 }, reducedMotion: 'reduce' });
    const { promise: pending, resolve: release } = Promise.withResolvers();
    const fullCatalog = [];
    await page.route('**/cms-api/media/file/perf-poster.jpg*', route => route.fulfill({ contentType: 'image/png', body: sample }));
    await page.route('**/api/community/**', async route => {
      const url = new URL(route.request().url());
      const path = url.pathname.slice('/api/community/'.length);
      if (path.startsWith('project-media/')) return route.fulfill({ contentType: 'image/png', body: sample });
      if (path === 'events') fullCatalog.push(url.search || 'full');
      if (path === 'events' || (['projects', 'recruitments'].includes(path) && url.searchParams.has('event'))) await pending;
      const json = path === 'session' ? { user: null } : path === 'events' ? [event]
        : path === 'events/' + event.id ? event : path === 'projects/' + project.id ? project
        : path === 'projects' ? [project] : [];
      await route.fulfill({ json });
    });
    // A slow secondary response must not hold the title or uploaded hero off screen.
    const link = section === 'plaza' ? '/plaza?project=' + project.id : '/players?event=' + event.id;
    try {
      await page.goto(origin + link, { waitUntil: 'domcontentloaded' });
      const result = await page.waitForFunction(() => {
        const img = document.querySelector('.detail-hero-media img[src*="perf-poster"], .detail-hero-media img[src*="banner.jpg"]');
        return document.querySelector('.detail-hero h1') && img?.complete && img.naturalWidth > 0;
      }, undefined, { timeout: 5000 }).then(() => true, () => false);
      console.log(section, '关联接口仍在等待时，已显示标题和海报：', result);
      assert.ok(result, section + ' 首屏被无关接口阻塞');
      if (section === 'plaza') assert.deepEqual(fullCatalog, []);
    } finally {
      release();
      await page.unrouteAll({ behavior: 'wait' });
    }
    if (section === 'players') await page.locator('#event-works').getByText(project.name).waitFor();
    await page.close();
  }
} finally { await browser.close(); }
