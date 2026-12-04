import assert from 'node:assert/strict';
import { readFile } from 'node:fs/promises';
import { pathToFileURL } from 'node:url';
import { readDeskValue } from './desk-browser-select.mjs';

const { chromium } = await import(process.env.PLAYWRIGHT_MODULE || 'playwright-core');
export async function verifyProjectUserPicker({ url, ownerToken } = {}) {
  const origin = new URL(url || process.env.COMMUNITY_PREVIEW_URL || 'http://127.0.0.1:5173');
  if (!['localhost', '127.0.0.1', '[::1]'].includes(origin.hostname)) throw Error('请指定本机运营预览地址。');
  const browser = await chromium.launch({ channel: 'chrome', headless: true });
  try {
    const context = await browser.newContext({ baseURL: origin.origin, viewport: { width: 390, height: 844 }, hasTouch: true });
    if (ownerToken) {
      await context.addCookies([{ name: 'payload-token', value: ownerToken, url: origin.origin, httpOnly: true, sameSite: 'Lax' }]);
    } else {
      const password = process.env.CMS_OWNER_PASSWORD ||
        (await readFile(new URL('../.local/operations/preview-password', import.meta.url), 'utf8')).trim();
      const login = await context.request.post('/cms-api/staff/login', {
        data: { email: process.env.CMS_OWNER_EMAIL || 'operator@01player.test', password },
      });
      assert.ok(login.ok(), '请启动本机运营预览，并使用该预览的账号。');
    }
    const page = await context.newPage();
    const errors = [];
    page.on('pageerror', error => errors.push(error.message));
    const users = Array.from({ length: 101 }, (_, index) => ({
      id: 'project-user-' + (index + 1), name: index === 100 ? '目标玩家' : '同名玩家',
      email: 'player-' + (index + 1) + '@example.test', status: index === 100 ? 'disabled' : 'active',
    }));
    let failUserRead = true, saved, submissions = 0;
    // All project writes and user reads are fixtures; no workspace records are changed.
    await page.route('**/cms-api/desk', async route => {
      const request = route.request().postDataJSON();
      if (request.method === 'GET' && request.path === 'staff/users') {
        if (failUserRead) return route.fulfill({ status: 503, json: { error: '测试用户列表读取失败' } });
        assert.equal(request.query.status, 'all');
        assert.equal(request.query.pageSize, '100');
        const page = Number(request.query.page);
        return route.fulfill({ json: { items: users.slice((page - 1) * 100, page * 100), total: users.length, page, totalPages: 2 } });
      }
      if (request.path === 'staff/projects' && request.method === 'POST') {
        submissions++;
        assert.equal(request.data.ownerId, 'project-user-101');
        assert.ok(!Object.hasOwn(request.data, 'author'));
        saved = { ...request.data, author: '目标玩家', accountId: request.data.ownerId, status: 'approved', createdByStaff: 'operator', reviewRevision: 'v1' };
        return route.fulfill({ json: saved });
      }
      if (saved && request.path === 'staff/projects/' + saved.id) {
        assert.equal(request.data.expectedRevision, saved.reviewRevision);
        saved = { ...saved, ...request.data, reviewRevision: saved.reviewRevision + 'x' };
        return route.fulfill({ json: saved });
      }
      if (saved && request.path === 'staff/projects/' + saved.id + '/remove') {
        assert.equal(request.data.expectedRevision, saved.reviewRevision);
        saved = null;
        return route.fulfill({ json: { id: request.path.split('/')[2] } });
      }
      if (request.path === 'staff/projects') return route.fulfill({ json: saved ? [saved] : [] });
      if (request.path === 'staff/events') return route.fulfill({ json: [] });
      throw Error('未预期的项目表单请求：' + request.path);
    });
    await page.goto('/admin/operations?tab=projects&new=1');
    await page.getByRole('heading', { name: '新建共创广场', exact: true }).waitFor();
    const submit = page.getByRole('button', { name: '直接发布', exact: true });
    await page.getByRole('alert').getByText('测试用户列表读取失败').waitFor();
    assert.ok(await submit.isDisabled());
    failUserRead = false;
    await page.getByRole('button', { name: '重新读取', exact: true }).click();
    await page.waitForFunction(() => document.querySelector('select[name="ownerId"]')?.options.length === 102);
    const user = page.getByRole('combobox', { name: '用户', exact: true });
    assert.equal(await readDeskValue(user), '');
    await page.getByLabel('项目名称').fill('用户关联浏览器验收');
    await page.getByLabel('项目简介').fill('完整用户列表与账号关联');
    await page.getByLabel('项目介绍').fill('验证必填、分页、搜索和保存关联。');
    const image = await page.evaluate(() => {
      const canvas = document.createElement('canvas');
      canvas.width = canvas.height = 160;
      canvas.getContext('2d').fillRect(0, 0, 160, 160);
      return canvas.toDataURL('image/png').split(',')[1];
    });
    for (const label of ['项目头像', '横幅封面']) {
      await page.getByLabel(label, { exact: true }).setInputFiles({ name: 'project.png', mimeType: 'image/png', buffer: Buffer.from(image, 'base64') });
      await page.getByAltText(label + '预览', { exact: true }).waitFor();
    }
    await submit.click();
    await page.getByRole('alert').getByText('请选择', { exact: true }).waitFor();
    assert.equal(submissions, 0);
    // Search the second page by nickname, exact email and ID; keyboard selection must submit the ID.
    for (const query of ['目标玩家', 'player-101@example.test', 'project-user-101']) {
      await user.fill(query);
      await page.getByRole('option', { name: /目标玩家/ }).waitFor();
      assert.equal(await page.getByRole('option').count(), 1);
    }
    await user.press('ArrowDown');
    await user.press('Enter');
    assert.equal(await readDeskValue(user), 'project-user-101');
    assert.match(await page.locator('.op-select').filter({ has: user }).textContent(), /目标玩家/);
    // Check the real dropdown under touch and desktop widths, in both themes.
    for (const width of [390, 1440]) {
      await page.setViewportSize({ width, height: 844 });
      for (const theme of ['light', 'dark']) {
        if (await page.evaluate(() => document.documentElement.dataset.theme) !== theme) {
          await page.evaluate(theme => {
            localStorage.setItem('01ai-theme', theme);
            window.dispatchEvent(new StorageEvent('storage', { key: '01ai-theme', newValue: theme }));
          }, theme);
          await page.waitForFunction(theme => document.documentElement.dataset.theme === theme, theme);
        }
        await user.fill('目标玩家');
        const option = page.getByRole('option', { name: /目标玩家/ });
        await option.waitFor();
        const rect = await option.boundingBox();
        assert.ok(rect.x >= 0 && rect.x + rect.width <= width + 1 && rect.height >= 44);
        assert.ok(await page.evaluate(() => document.documentElement.scrollWidth <= innerWidth));
        if (process.env.PROJECT_USER_SCREENSHOT && width === 390 && theme === 'dark')
          await page.screenshot({ path: process.env.PROJECT_USER_SCREENSHOT, fullPage: true });
        await user.press('Escape');
      }
    }
    await submit.click();
    await page.getByText('项目已发布。', { exact: true }).waitFor();
    const id = saved.id;
    for (const title of ['第一次保存', '再次保存']) {
      await page.getByLabel('项目名称').fill(title);
      await Promise.all([
        page.waitForResponse(res => res.url().endsWith('/cms-api/desk') && res.request().postDataJSON()?.path === 'staff/projects/' + id),
        page.getByRole('button', { name: '保存作品', exact: true }).click(),
      ]);
      await page.getByText('作品修改已保存。', { exact: true }).waitFor();
      assert.equal(saved.name, title);
      assert.equal(new URL(page.url()).searchParams.get('edit'), id);
      await page.reload();
      await page.getByRole('button', { name: '保存作品', exact: true }).waitFor();
      assert.equal(await page.getByLabel('项目名称').inputValue(), title);
    }
    await page.getByRole('button', { name: '返回', exact: true }).click();
    assert.equal(submissions, 1);
    const card = page.locator('.op-review-card').filter({ hasText: saved.name });
    await card.locator('summary').click();
    assert.match(await card.getByRole('link', { name: /目标玩家/ }).getAttribute('href'), /community-users\?user=project-user-101$/);
    const remove = card.getByRole('button', { name: '删除项目', exact: true });
    page.once('dialog', dialog => dialog.dismiss());
    await remove.click();
    assert.equal(saved.id, id);
    page.once('dialog', dialog => dialog.accept());
    await remove.click();
    await page.getByText('项目已删除。', { exact: true }).waitFor();
    assert.equal(saved, null);
    assert.deepEqual(errors, []);
    console.log('通过：用户列表失败重试、101 个用户完整分页、必填拦截、昵称/邮箱/ID 搜索、键盘选择、手机电脑深浅主题和保存账号关联。');
  } finally {
    await browser.close();
  }
}

if (process.argv[1] && import.meta.url === pathToFileURL(process.argv[1]).href) await verifyProjectUserPicker();
