import assert from 'node:assert/strict';
import { chromium } from 'playwright-core';
import { readDeskOptions, readDeskValue, selectDeskValue } from './desk-browser-select.mjs';

// Called from the isolated operations integration run with disposable staff and player accounts.
export async function verifyUserDirectory({ admin, site, owner, operator, email, password, id }) {
  const browser = await chromium.launch({ channel: 'chrome', headless: true });
  try {
    const guest = await browser.newPage({ baseURL: admin });
    await guest.goto('/admin/community-users?user=' + encodeURIComponent(id));
    await guest.waitForURL((url) => url.pathname === '/admin/login');
    assert.equal(new URL(guest.url()).searchParams.get('redirect'), '/admin/community-users?user=' + id);
    await guest.close();
    for (const [role, jwt, width] of [
      ['operator', operator, 390],
      ['owner', owner, 1280],
    ]) {
      const context = await browser.newContext({ baseURL: admin, viewport: { width, height: 844 } });
      await context.addCookies([
        { name: 'payload-token', value: jwt, url: admin, httpOnly: true, sameSite: 'Lax' },
      ]);
      const page = await context.newPage();
      const errors = [];
      page.on('pageerror', (e) => errors.push(e.message));
      await page.goto('/admin/community-users');
      await page.getByRole('heading', { name: '玩家管理' }).waitFor();
      const identities = page.getByRole('combobox', { name: '身份', exact: true });
      assert.deepEqual(await readDeskOptions(identities),
        ['全部身份', '头号玩家', '先锋玩家', '零一玩家']);
      await selectDeskValue(identities, 'pioneer');
      await page.getByText('共 1 个账号', { exact: true }).waitFor();
      assert.ok((await page.locator('.cu-role').allTextContents()).every(identity => identity === '先锋玩家'));
      if (role === 'owner') {
        await selectDeskValue(identities, 'all');
        const administratorEmail = 'directory-' + crypto.randomUUID() + '@example.test';
        const initialPassword = crypto.randomUUID();
        const updatedPassword = crypto.randomUUID();
        await page.getByRole('link', { name: '新增', exact: true }).click();
        await page.getByLabel('邮箱').fill(administratorEmail);
        await page.getByLabel('密码', { exact: false }).fill(initialPassword);
        const staffIdentity = page.getByRole('combobox', { name: '玩家级别', exact: true });
        assert.deepEqual(await readDeskOptions(staffIdentity), ['零一玩家', '先锋玩家', '头号玩家']);
        assert.equal(await readDeskValue(staffIdentity), 'player');
        await page.getByRole('button', { name: '创建零一账号' }).click();
        await page.getByRole('heading', { name: administratorEmail }).waitFor();
        const facts = page.getByRole('region', { name: '账号资料' });
        await facts.getByText('零一玩家', { exact: true }).waitFor();
        const staffActions = page.getByRole('region', { name: '账号操作' });
        const settings = staffActions.getByRole('region', { name: '账号设置', exact: true });
        const level = settings.getByRole('combobox', { name: '玩家级别', exact: true });
        assert.deepEqual(await readDeskOptions(level), ['头号玩家', '先锋玩家', '零一玩家']);
        for (const [identity, label] of [['pioneer', '先锋玩家'], ['head', '头号玩家'], ['player', '零一玩家'], ['head', '头号玩家']]) {
          await selectDeskValue(level, identity);
          await settings.getByRole('button', { name: '保存级别', exact: true }).click();
          await facts.getByText(label, { exact: true }).waitFor();
          assert.equal(await readDeskValue(level), identity);
        }
        await staffActions.getByRole('button', { name: '玩家资料', exact: true }).click();
        const staffProfile = staffActions.getByRole('region', { name: '玩家资料', exact: true });
        await staffProfile.getByRole('textbox', { name: /^昵称/ }).fill('头号玩家资料验收');
        await staffProfile.getByRole('textbox', { name: '大学' }).fill('福州大学');
        await staffProfile.getByRole('button', { name: '保存资料' }).click();
        await page.getByRole('heading', { name: '头号玩家资料验收', exact: true }).waitFor();
        await staffActions.getByRole('button', { name: '账号设置', exact: true }).click();
        await page.getByLabel('新密码（可选）').fill(updatedPassword);
        await page.getByRole('button', { name: '保存账号' }).click();
        await page.getByText('运营账号已更新。').waitFor();
        const login = await fetch(admin + '/cms-api/staff/login', {
          method: 'POST',
          headers: { 'content-type': 'application/json' },
          body: JSON.stringify({ email: administratorEmail, password: updatedPassword }),
        });
        assert.equal(login.status, 200);
        await login.body?.cancel();
        await page.locator(width <= 760 ? '.op-mobile-return' : '.op-head').first().getByRole('link', { name: '返回', exact: true }).click();
        const staffRow = page.locator('.cu-row').filter({ hasText: administratorEmail });
        await staffRow.locator('.cu-identity').waitFor();
        assert.deepEqual(await staffRow.locator('.cu-identity > *').allTextContents(), ['头号玩家资料验收', administratorEmail]);
        const disposableEmail = 'remove-' + crypto.randomUUID() + '@example.test';
        const account = await fetch(site + '/api/community/register', {
          method: 'POST', headers: { 'content-type': 'application/json', 'x-community-request': '1' },
          body: JSON.stringify({ email: disposableEmail, name: '批量删除验收', password: initialPassword }),
        });
        assert.equal(account.status, 200);
        const cookie = account.headers.getSetCookie()[0].split(';')[0];
        await account.body?.cancel();
        await page.reload();
        await page.setViewportSize({ width: 390, height: 844 });
        const current = (await (await page.request.get('/cms-api/staff/me')).json()).user;
        const deleteEndpoint = '/cms-api/player-directory/bulk-delete';
        assert.equal((await page.request.post(deleteEndpoint, {
          headers: { 'x-01-desk': '1' }, data: { keys: ['staff:' + current.id] },
        })).status(), 400);
        await page.getByRole('button', { name: '删除', exact: true }).click();
        const selectionFor = loginEmail => page.getByRole('checkbox', { name: '选择删除账号 ' + loginEmail, exact: true });
        await selectionFor(current.email).waitFor();
        assert.equal(await selectionFor(current.email).isDisabled(), true);
        assert.ok(await selectionFor(administratorEmail).evaluate(input => {
          const box = input.getBoundingClientRect();
          const row = input.closest('label');
          const padding = parseFloat(getComputedStyle(row).paddingRight);
          return box.width === 14 && box.height === 14 && Math.abs(row.getBoundingClientRect().right - padding - box.right) < 1;
        }));
        await selectionFor(administratorEmail).check();
        await selectionFor(disposableEmail).check();
        await page.getByRole('button', { name: '删除所选（2）', exact: true }).click();
        await page.getByText('已删除 2 个账号。', { exact: true }).waitFor();
        await page.getByRole('link', { name: '新增', exact: true }).waitFor();
        await page.locator('.cu-list').waitFor();
        assert.equal(await page.locator('.cu-row').filter({ hasText: administratorEmail }).count(), 0);
        assert.equal(await page.locator('.cu-row').filter({ hasText: disposableEmail }).count(), 0);
        const session = await fetch(site + '/api/community/session', { headers: { cookie } });
        assert.equal((await session.json()).user, null);
        await page.setViewportSize({ width, height: 844 });
      } else {
        assert.equal(await page.getByRole('link', { name: '新增', exact: true }).count(), 0);
        assert.equal(await page.getByRole('button', { name: '删除', exact: true }).count(), 0);
        assert.equal((await page.request.post('/cms-api/player-directory/bulk-delete', {
          headers: { 'x-01-desk': '1' }, data: { keys: [id] },
        })).status(), 403);
        await page.locator('.cu-list a').click();
        await page.getByRole('heading', { name: '先锋玩家自有资料', exact: true }).waitFor();
        const staffActions = page.getByRole('region', { name: '账号操作' });
        assert.equal(await staffActions.getByRole('button', { name: '保存账号' }).count(), 0);
        await staffActions.getByRole('button', { name: '玩家资料', exact: true }).click();
        const staffProfile = staffActions.getByRole('region', { name: '玩家资料', exact: true });
        await staffProfile.getByRole('textbox', { name: '大学' }).fill('福州大学');
        await staffProfile.getByRole('button', { name: '保存资料' }).click();
        await staffActions.getByText('玩家资料已保存。').waitFor();
        await page.locator(width <= 760 ? '.op-mobile-return' : '.op-head').first().getByRole('link', { name: '返回', exact: true }).click();
        await selectDeskValue(identities, 'all');
      }
      await page.getByLabel('搜索账号').fill(email);
      await page.getByRole('button', { name: '搜索', exact: true }).click();
      await page.getByText('共 1 个账号').waitFor();
      await page.getByRole('link', { name: new RegExp('官网联调玩家') }).click();
      await page.getByRole('heading', { name: '官网联调玩家' }).waitFor();
      const activity = page.getByRole('group', { name: '玩家记录分类' });
      await page.getByRole('region', { name: '报名记录' }).getByRole('link', { name: '账号联调活动' }).waitFor();
      for (const label of ['发布项目', '收藏', '喜欢']) {
        await activity.getByRole('button', { name: label + ' 1' }).click();
        await page.getByRole('region', { name: label }).getByRole('link', { name: '账号关联作品' }).waitFor();
      }
      await page.getByRole('heading', { name: '最近管理记录' }).waitFor();
      await page.getByText(/撤销了所有登录会话/).waitFor();
      assert.ok(await page.evaluate(() => document.documentElement.scrollWidth <= innerWidth));
      const actions = page.getByRole('region', { name: '账号操作' });
      const profileButton = actions.getByRole('button', { name: '玩家资料', exact: true });
      const accountButton = actions.getByRole('button', { name: '账号设置', exact: true });
      const profile = actions.getByRole('region', { name: '玩家资料', exact: true });
      const account = actions.getByRole('region', { name: '账号设置', exact: true });
      const disable = account.getByRole('button', { name: '停用账号', exact: true });
      assert.equal(await accountButton.getAttribute('aria-pressed'), 'true');
      if (role === 'operator') {
        assert.equal(await disable.count(), 0);
        assert.equal(await page.getByRole('link', { name: '修改报名', exact: true }).count(), 0);
        assert.equal(await account.getByRole('combobox', { name: '玩家级别', exact: true }).count(), 0);
        await profileButton.click();
        await profile.getByText('官网联调玩家', { exact: true }).waitFor();
        assert.equal(await profile.getByRole('button', { name: '保存资料' }).count(), 0);
        await accountButton.click();
        await account.getByText('先锋玩家可查看用户资料。账号状态与登录设备由头号玩家管理。').waitFor();
      } else {
        await selectDeskValue(account.getByRole('combobox', { name: '玩家级别', exact: true }), 'pioneer');
        await account.getByRole('button', { name: '保存级别', exact: true }).click();
        await actions.getByText('玩家级别已保存。', { exact: true }).waitFor();
        await activity.getByRole('button', { name: '报名记录 1' }).click();
        await page.getByRole('link', { name: '修改报名', exact: true }).click();
        await page.getByRole('heading', { name: '修改报名', exact: true }).waitFor();
        await page.getByRole('textbox', { name: /^姓名或昵称/ }).fill('运营核对姓名');
        await page.getByRole('button', { name: '保存报名', exact: true }).click();
        await page.getByText('报名修改已保存。', { exact: true }).waitFor();
        await page.getByRole('button', { name: '返回', exact: true }).click();
        await activity.getByRole('button', { name: '发布项目 1' }).click();
        await page.getByRole('link', { name: '修改作品', exact: true }).click();
        await page.getByRole('heading', { name: '修改作品', exact: true }).waitFor();
        await page.getByRole('textbox', { name: /^项目名称/ }).fill('运营核对作品');
        await page.getByRole('button', { name: '保存作品', exact: true }).click();
        await page.getByText('作品修改已保存。', { exact: true }).waitFor();
        await page.getByRole('button', { name: '返回', exact: true }).click();
        await page.getByRole('region', { name: '发布项目', exact: true }).getByRole('link', { name: '运营核对作品' }).waitFor();
        const player = await browser.newPage({ baseURL: site, viewport: { width: 390, height: 844 } });
        await player.goto('/plaza?view=account');
        await player.locator('input[name="email"]').fill(email);
        await player.locator('input[name="password"]').fill(password);
        await player.getByRole('button', { name: '欢迎加入地球Online：零一玩家' }).click();
        await player.getByRole('heading', { name: '玩家空间', exact: true }).waitFor();
        await player.getByRole('complementary', { name: '玩家信息' }).getByText('先锋玩家', { exact: true }).waitFor();
        const session = await player.request.get('/api/community/session');
        assert.equal((await session.json()).user.email, email);
        await profileButton.click();
        await profile.getByRole('textbox', { name: /^昵称/ }).fill('运营更新的玩家资料');
        await profile.getByRole('textbox', { name: '大学' }).fill('福州大学');
        await profile.getByRole('textbox', { name: '玩家简介' }).fill('喜欢把想法做成作品。');
        await profile.getByLabel('更换头像').setInputFiles({
          name: 'avatar.png', mimeType: 'image/png',
          buffer: Buffer.from('iVBORw0KGgoAAAANSUhEUgAAAAEAAAABCAYAAAAfFcSJAAAACklEQVR4nGNgAAAAAgABSK+kcQAAAABJRU5ErkJggg==', 'base64'),
        });
        await profile.getByRole('button', { name: '保存资料' }).click();
        await actions.getByText('玩家资料已保存。').waitFor();
        await page.getByRole('heading', { name: '运营更新的玩家资料' }).waitFor();
        const updated = (await (await player.request.get('/api/community/session')).json()).user;
        assert.equal(updated.university, '福州大学');
        assert.equal(updated.bio, '喜欢把想法做成作品。');
        assert.match(updated.avatar, /^\/api\/community\/account\/avatar/);
        await page.getByText(/更新了玩家资料/).waitFor();
        await accountButton.click();
        await account.getByRole('button', { name: '退出全部设备', exact: true }).waitFor();
        await disable.click();
        await page.getByRole('button', { name: '取消', exact: true }).click();
        await disable.click();
        await page.getByRole('button', { name: '确认停用账号' }).click();
        await page.getByText('账号已停用，所有设备均已退出。').waitFor();
        await player.reload();
        await player.locator('input[name="password"]').waitFor();
        assert.equal(await player.getByText(email, { exact: true }).count(), 0);
        await page.getByRole('button', { name: '恢复账号', exact: true }).click();
        await page.getByRole('button', { name: '确认恢复账号' }).click();
        await page.getByText('账号已恢复，玩家现在可以重新登录。').waitFor();
        await player.reload();
        await player.locator('input[name="password"]').waitFor();
        await player.locator('input[name="email"]').fill(email);
        await player.locator('input[name="password"]').fill(password);
        await player.getByRole('button', { name: '欢迎加入地球Online：零一玩家' }).click();
        await player.getByRole('heading', { name: '玩家空间', exact: true }).waitFor();
        // Another owner session acts using the current record while this detail view stays open.
        const request = { headers: { 'x-01-desk': '1' } };
        const latest = await context.request.post('/cms-api/desk', {
          ...request,
          data: { path: 'staff/users/' + id, method: 'GET' },
        });
        assert.ok(latest.ok());
        const concurrent = await context.request.post('/cms-api/desk', {
          ...request,
          data: {
            path: 'staff/users/' + id + '/revoke-sessions',
            method: 'POST',
            data: { expectedRevision: (await latest.json()).accountRevision },
          },
        });
        assert.ok(concurrent.ok());
        await disable.click();
        await page.getByRole('button', { name: '确认停用账号' }).click();
        await page.getByRole('button', { name: '读取最新资料' }).click();
        await page.getByRole('button', { name: '停用账号', exact: true }).waitFor();
        await player.close();
      }
      await page.locator(width <= 760 ? '.op-mobile-return' : '.op-head').first().getByRole('link', { name: '返回', exact: true }).click();
      await page.getByText('共 1 个账号').waitFor();
      assert.equal(await page.getByLabel('搜索账号').inputValue(), email);
      assert.deepEqual(errors, []);
      await context.close();
    }
    console.log('通过：后台访客登录回跳、玩家资料编辑与只读权限、账号设置、手机布局与返回筛选。');
  } finally {
    await browser.close();
  }
}
