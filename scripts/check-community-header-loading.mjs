import assert from 'node:assert/strict';
import { chromium } from 'playwright-core';

const origin = process.env.COMMUNITY_PREVIEW_URL || 'http://127.0.0.1:5174';
const user = { id: 'loading-player', name: '加载验收玩家', role: 'player' };
const event = {
  id: 'loading-event', name: '加载验收活动', status: 'active', category: 'competition',
  date: '2035.12.01', description: '活动介绍', rules: [], formFields: [],
};
const project = {
  id: 'loading-project', name: '加载验收项目', ownerId: user.id, author: user.name,
  status: 'approved', description: '项目介绍', showcaseImages: [], likes: 0, saves: 0,
};
const team = {
  id: 'loading-team', eventId: event.id, projectId: project.id, projectPublic: true,
  projectName: project.name, title: '招募伙伴', description: '招募说明',
  ownerId: user.id, author: user.name, roles: '开发', work: '实现项目', requirements: '交流', contact: 'player@example.test',
};
const cases = [
  { path: '/players?event=' + event.id, title: '玩家计划', back: true, content: '.event-entry' },
  { path: '/plaza?project=' + project.id, title: '共创广场', back: true, content: '.project-detail-main' },
  { path: '/players?view=register&event=' + event.id, title: '活动报名', mobileTitle: '报名', back: true, tickets: true, content: '.registration-form-heading' },
  { path: '/players?event=' + event.id + '&recruit=' + team.id, title: '招募', back: true, tickets: 'desktop', content: '.recruitment-detail' },
  { path: '/plaza?view=account', title: '玩家空间', back: true, content: '.player-space' },
  { path: '/players?view=account&tab=profile', title: '玩家资料', back: true, tickets: 'desktop', content: '.player-profile-edit' },
  { path: '/plaza?view=player&user=' + user.id, title: '玩家主页', back: true, content: '.public-player-page' },
];
const browser = await chromium.launch({ channel: 'chrome', headless: true });
try {
  for (const width of [320, 390, 1440]) {
    for (const scenario of cases) {
      const page = await browser.newPage({ viewport: { width, height: 900 }, reducedMotion: 'reduce' });
      const errors = [];
      page.on('pageerror', error => errors.push(error.message));
      let release;
      let sessionUser = user;
      let businessReads = 0;
      const pending = new Promise(resolve => { release = resolve; });
      await page.route('**/api/community/**', async route => {
        await pending;
        const path = new URL(route.request().url()).pathname.slice('/api/community/'.length);
        if (path !== 'session') businessReads++;
        const result = path === 'session' ? { user: sessionUser, demo: true, eventReceiptId: null }
          : path === 'events' ? [event] : path === 'events/' + event.id ? event
            : path === 'projects' ? [project] : path === 'projects/' + project.id ? project
              : path === 'recruitments' ? [team]
                : path === 'mine' ? { projects: [], registrations: [], recruitments: [] }
                  : path === 'profiles/' + user.id ? { ...user, projects: [], recruitments: [] } : [];
        await route.fulfill({ json: result }).catch(() => {});
      });
      try {
        await page.goto(origin + scenario.path);
        const header = page.locator('.staggered-menu-header');
        await header.waitFor();
        const read = () => header.evaluate(node => ({
          title: node.querySelector('.account-title')?.getAttribute('aria-label'),
          tickets: Boolean(node.querySelector('.site-tickets-link')),
          back: Boolean(node.querySelector('.site-nav-return, .recruitment-detail-actions .detail-return-link')),
          textOnly: node.classList.contains('staggered-menu-header--text-only'),
        }));
        const before = await read();
        if (width > 760) assert.equal(await header.locator('.site-account-link').isVisible(), false,
          scenario.path + ' displays a login control before the session is known');
        assert.equal(before.title, width <= 760 && scenario.mobileTitle ? scenario.mobileTitle : scenario.title, scenario.path + ' initially shows a different page title');
        const tickets = scenario.tickets === 'desktop' ? width > 760 : scenario.tickets ?? false;
        assert.equal(before.tickets, tickets, scenario.path + ' shows the wrong My Registrations control');
        assert.equal(before.back, scenario.back === true || width <= 760, scenario.path + ' return control waits for business data');
        assert.equal(before.textOnly, false, scenario.path + ' briefly uses the login header');
        const brand = await header.locator('.account-title').elementHandle();
        const backgroundOpacity = await page.locator('.homepage-background').evaluate(node => getComputedStyle(node).opacity);
        const back = await header.locator('.site-nav-return, .recruitment-detail-actions .detail-return-link').elementHandles();
        const positions = back.length ? await back[0].boundingBox() : null;
        release();
        await page.locator(scenario.content).waitFor();
        assert.deepEqual(await read(), before, scenario.path + ' header changes after loading');
        assert.ok(await brand.evaluate(node => node.isConnected), 'loading remounts the brand animation');
        assert.equal(await page.locator('.homepage-background').evaluate(node => getComputedStyle(node).opacity), backgroundOpacity,
          scenario.path + ' changes the background brightness after loading');
        if (back.length) {
          assert.ok(await back[0].evaluate(node => node.isConnected), 'loading replaces the return control');
          const bounds = await back[0].boundingBox();
          assert.ok(Math.abs(bounds.x - positions.x) < 1 && Math.abs(bounds.y - positions.y) < 1,
            scenario.path + ' moves the return button after loading');
        }
        // A cross-tab profile save must update identity without clearing loaded content.
        const content = await page.locator(scenario.content).elementHandle();
        const reads = businessReads;
        sessionUser = { ...user, name: '更新后的玩家', identity: 'pioneer', bio: 'new@example.test' };
        await page.evaluate(() => window.dispatchEvent(new StorageEvent('storage', { key: '01player-account-change', newValue: 'profile' })));
        if (scenario.path.includes('view=account')) {
          if (scenario.path.includes('tab=profile'))
            await page.waitForFunction(() => document.querySelector('.player-profile-edit [name=name]')?.defaultValue === '更新后的玩家');
          else await page.getByRole('heading', { name: '更新后的玩家', exact: true }).waitFor();
          assert.equal(await header.locator('.site-account-link').count(), 0);
        } else await page.locator('.site-account-link[title="更新后的玩家"]').waitFor({ state: 'attached' });
        assert.ok(await content.evaluate(node => node.isConnected), scenario.path + ' remounts content on profile changes');
        assert.equal(businessReads, reads, scenario.path + ' refetches business content on profile changes');
        assert.deepEqual(await read(), before, scenario.path + ' changes the header on profile changes');
        assert.deepEqual(errors, []);
      } finally {
        release();
        await page.close();
      }
    }
    console.log('通过 延迟加载顶栏、背景及返回位置稳定，资料更新保留活动/项目/招募/玩家空间/主页正文', width);
  }
} finally {
  await browser.close();
}
