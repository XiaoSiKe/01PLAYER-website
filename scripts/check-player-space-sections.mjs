import assert from 'node:assert/strict';
import { chromium } from 'playwright-core';

const origin = process.env.COMMUNITY_PREVIEW_URL || 'http://127.0.0.1:5173';
const user = { id: 'space-preview', name: '资料预览玩家', role: 'player', university: '预览大学', bio: '玩家简介', avatar: '/images/branches/fzu-crest.png' };
const event = { id: 'space-event', name: '已报名的活动', status: 'open', type: '赛事', category: 'competition', date: '2035.12.01' };
const mine = { projects: [{ id: 'mine-project', name: '我的项目名称', summary: '手机不应显示这段项目简介', status: 'pending', reviewNote: '审核修改建议' }],
  registrations: [{ id: 'private-receipt-number', eventId: event.id, status: 'approved' }],
  recruitments: [{ id: 'mine-team', eventId: event.id, projectId: 'mine-project', ownerId: user.id, author: user.name, title: '我的招募标题', description: '招募伙伴' }] };
const projects = [{ id: 'saved-project', name: '收藏项目', author: '收藏作者', saved: true, liked: false },
  { id: 'liked-project', name: '喜欢项目', author: '喜欢作者', saved: false, liked: true }];
const browser = await chromium.launch({ channel: 'chrome', headless: true });
try {
  for (const width of [320, 390, 1440]) {
    const page = await browser.newPage({ viewport: { width, height: 900 }, reducedMotion: 'reduce' });
    const errors = [];
    page.on('pageerror', error => errors.push(error.message));
    await page.route('**/api/community/**', route => {
      const path = new URL(route.request().url()).pathname.split('/api/community/')[1];
      return route.fulfill({ json: path === 'session' ? { user, demo: true, eventReceiptId: null } : path === 'mine' ? mine : path === 'projects' ? projects : path === 'projects/mine-project' ? { ...mine.projects[0], ownerId: user.id, author: user.name, description: '我的项目介绍', showcaseImages: [] } : path === 'events' ? [event] : path === 'events/' + event.id ? event : path === 'recruitments' ? mine.recruitments : [] });
    });
    const source = '/players?category=salon';
    await page.goto(origin + '/plaza?view=account&from=' + encodeURIComponent(source));
    await page.getByRole('heading', { name: '我的项目', exact: true }).waitFor();
    await page.getByRole('heading', { name: '我的招募', exact: true }).waitFor();
    assert.equal(await page.locator('.site-account-link').count(), 0);
    assert.equal(await page.locator('.player-record-registration-id').count(), 0);
    const accountAddress = new URL(page.url()).pathname + new URL(page.url()).search;
    for (const [name, detail, back] of [
      ['我的项目', '.project-detail-main', '.site-nav-return'],
      ['我的报名', '.registration-ticket', '.registration-receipt-status .discovery-detail-back'],
      ['我的招募', '.recruitment-detail-heading', '.site-nav-return, .recruitment-detail-actions .detail-return-link'],
    ]) {
      await page.getByRole('region', { name, exact: true }).getByRole('link').click();
      await page.locator(detail).waitFor();
      assert.equal(new URL(page.url()).searchParams.get('from'), accountAddress);
      await page.locator(back).click();
      await page.waitForURL(url => url.pathname + url.search === accountAddress);
      await page.getByRole('heading', { name: '我的招募', exact: true }).waitFor();
    }
    const sidebar = page.getByRole('complementary', { name: '玩家信息' });
    assert.deepEqual(await sidebar.locator('.player-space-shortcuts button').allTextContents(), ['我的收藏','我的喜欢','玩家资料','账号设置']);
    if (width <= 760) {
      assert.equal(await page.locator('.player-record-project-summary').isVisible(), false);
      assert.equal(await page.locator('.player-record-project-status').isVisible(), false);
      const modules = page.locator('.player-space-records > section');
      const boxes = await modules.evaluateAll(nodes => nodes.map(node => { const r = node.getBoundingClientRect(); return { x:r.x,y:r.y,width:r.width }; }));
      assert.equal(boxes[0].y, boxes[1].y);
      assert.ok(boxes[2].y > boxes[0].y && Math.abs(boxes[2].width - (boxes[1].x + boxes[1].width - boxes[0].x)) < 1);
      const profile = sidebar.locator('.account-identity');
      const left = await profile.boundingBox(), right = await sidebar.locator('.player-space-bio').boundingBox();
      assert.ok(left.x + left.width <= right.x);
      assert.ok(Math.abs(left.y - right.y) < 1);
      assert.equal(await profile.evaluate(el => getComputedStyle(el).textAlign), 'left');
      const buttons = await sidebar.locator('.player-space-shortcuts button, .player-space-actions a').evaluateAll(nodes => nodes.map(node => {
        const { x, y, width, height } = node.getBoundingClientRect();
        return { x, y, width, height };
      }));
      assert.equal(buttons.length, 6);
      for (let row = 0; row < 3; row++) {
        const first = buttons[row * 2], second = buttons[row * 2 + 1];
        assert.equal(first.y, second.y);
        assert.ok(first.x < second.x);
        assert.equal(first.x, buttons[0].x);
        assert.equal(second.x, buttons[1].x);
        if (row) assert.ok(first.y > buttons[(row - 1) * 2].y);
      }
      const identity = await sidebar.locator('.player-space-identity').boundingBox();
      assert.ok(buttons[0].y >= identity.y + identity.height);
      assert.ok(buttons.every(button => button.height >= 44 && Math.abs(button.height - buttons[0].height) < 1 && Math.abs(button.width - buttons[0].width) < 1));
      assert.equal(await page.locator('.player-space-toolbar h2').evaluate(el => getComputedStyle(el).fontSize), '22px');
      assert.equal(await page.locator('.player-record-group h3').first().evaluate(el => getComputedStyle(el).fontSize), '18px');
      assert.equal(await page.locator('.player-record-group h4').first().evaluate(el => getComputedStyle(el).fontSize), '15px');
      const header = page.locator('.staggered-menu-header');
      const returnLink = header.getByRole('link', { name: '返回', exact: true });
      const [returnBox, nav] = await Promise.all([returnLink.boundingBox(), header.locator('.sm-toggle').boundingBox()]);
      assert.ok(returnBox.x + returnBox.width <= nav.x && Math.abs(returnBox.y + returnBox.height / 2 - nav.y - nav.height / 2) < 2);
      assert.equal(returnBox.width, 44); assert.equal(returnBox.height, 44);
      assert.equal(await returnLink.getAttribute('href'), source);
      assert.equal(await page.locator('.player-space-content').getByRole('link', { name: '返回' }).count(), 0);
    }
    if (width > 760) {
      const header = page.locator('.staggered-menu-header');
      await header.getByRole('link', { name: '发布项目', exact: true }).waitFor();
      await header.getByRole('link', { name: '参与活动', exact: true }).waitFor();
      assert.equal(await page.locator('.player-space-content').getByRole('link', { name: /^(发布项目|参与活动|返回)$/ }).count(), 0);
      const back = await header.locator('.site-nav-return').boundingBox(), nav = await header.locator('.sm-toggle').boundingBox();
      assert.ok(back.x + back.width <= nav.x && Math.abs(back.y + back.height / 2 - nav.y - nav.height / 2) < 2);
    }
    const returnButton = page.locator('.staggered-menu-header').getByRole('button', { name: '返回', exact: true });
    const back = () => returnButton.click();
    async function checkSettingsReturn(panelSelector) {
      const control = returnButton;
      assert.equal(await control.count(), 1);
      const panel = page.locator(panelSelector);
      assert.equal(await panel.getByRole('button', { name: '返回', exact: true }).count(), 0);
    }
    for (const [label, tab, included, excluded] of [['我的收藏','saved','收藏项目','喜欢项目'],['我的喜欢','liked','喜欢项目','收藏项目']]) {
      await sidebar.getByRole('button', { name: label, exact: true }).click();
      await page.getByRole('heading', { name: label + ' 1', exact: true, level: 1 }).waitFor();
      assert.equal(await page.locator('.account-title-count').innerText(), '1');
      assert.equal(await page.locator('.player-space-toolbar').count(), 0);
      assert.equal(await page.locator('.site-account-link').count(), 0);
      await page.getByRole('link', { name: new RegExp(included) }).waitFor();
      assert.equal(await page.getByRole('link', { name: new RegExp(excluded) }).count(), 0);
      assert.equal(new URL(page.url()).searchParams.get('tab'), tab);
      await page.reload();
      await page.getByRole('link', { name: new RegExp(included) }).waitFor();
      await back();
    }
    await sidebar.getByRole('button', { name: '玩家资料', exact: true }).click();
    await page.locator('[name=name]').waitFor();
    await page.getByRole('heading', { name: '玩家资料', exact: true, level: 1 }).waitFor();
    const profilePanel = await page.locator('.player-profile-edit').boundingBox();
    const profileArea = await page.locator('.player-space-content').boundingBox();
    assert.ok(Math.abs(profilePanel.x + profilePanel.width / 2 - profileArea.x - profileArea.width / 2) < 2);
    assert.equal(await page.locator('[name=currentPassword]').count(), 0);
    await checkSettingsReturn('.player-profile-edit');
    await back();
    await sidebar.getByRole('button', { name: '账号设置', exact: true }).click();
    await page.locator('[name=currentPassword]').waitFor();
    await page.getByRole('heading', { name: '账号设置', exact: true, level: 1 }).waitFor();
    assert.equal(await page.locator('.player-space-toolbar').count(), 0);
    const settingsPanel = await page.locator('.player-account-settings').boundingBox();
    const settingsArea = await page.locator('.player-space-content').boundingBox();
    assert.ok(Math.abs(settingsPanel.x + settingsPanel.width / 2 - settingsArea.x - settingsArea.width / 2) < 2);
    assert.equal(await page.locator('[name=name]').count(), 0);
    await checkSettingsReturn('.player-account-settings');
    await page.getByRole('button', { name: '退出登录', exact: true }).waitFor();
    await back();
    await page.route('**/api/community/projects', route => route.fulfill({ json: [] }));
    for (const label of ['我的收藏', '我的喜欢']) {
      await sidebar.getByRole('button', { name: label, exact: true }).click();
      await page.getByRole('heading', { name: label + ' 0', exact: true, level: 1 }).waitFor();
      assert.equal(await page.locator('.player-record-group--plain li').count(), 0);
      assert.equal(await page.locator('.player-space-toolbar, .site-account-link').count(), 0);
      await back();
    }
    await page.unroute('**/api/community/projects');
    assert.deepEqual(errors, []);
    assert.ok(await page.evaluate(() => document.documentElement.scrollWidth <= innerWidth));
    await page.close();
    console.log('通过 玩家空间收藏/喜欢/资料/账号独立入口、刷新与返回、手机左上资料及简洁记录', width);
  }
} finally { await browser.close(); }
