import assert from 'node:assert/strict';
import { chromium } from 'playwright-core';
import { guideContent } from '../server/guide-content.mjs';
const origin=process.env.COMMUNITY_PREVIEW_URL||'http://127.0.0.1:5173';
const browser=await chromium.launch({channel:'chrome',headless:true});
try {
  const errors=[];
  const page=await browser.newPage({viewport:{width:1440,height:900},reducedMotion:'reduce'});
  page.on('pageerror',error=>errors.push(error.message));
  const body='## 开始\n\n'+('这是一个阅读段落，保留足够空间用于验证目录定位。\n\n').repeat(45)+'### 学习方法\n\n继续尝试。\n\n## 开始\n\n第二次同名标题。\n\n```md\n## 代码中的标题\n```';
  const groups=Array.from({length:7},(_,i)=>({id:'reading-test-'+i,title:'目录 '+i,chapters:[{id:'article-test-'+i,title:'文章 '+i}]}));
  groups[0].chapters=Array.from({length:5},(_,i)=>({id:'article-test-0-'+i,title:'文章 0.'+i}));
  const content = guideContent(groups.map(group => ({ ...group, chapters: group.chapters.map(chapter => ({
    ...chapter, body, author: '验收玩家', university: '验收大学', uploadedAt: '2026-11-28',
  })) })));
  await page.route('**/site-content/manifest.json',route=>route.fulfill({json:{sections:{}}}));
  await page.route('**/site-content/earth-guide.json',route=>route.fulfill({json:{revision:'layout-fixture',...content}}));
  await page.goto(origin+'/earth');
  await page.locator('.guide-folder').last().waitFor();
  const geometry=await page.evaluate(()=>({
    columns:getComputedStyle(document.querySelector('.guide-folders')).gridTemplateColumns.split(' ').length,
    rows:[...document.querySelectorAll('.guide-folder-sleeve')].map(el=>el.getBoundingClientRect().top),
    gap:document.querySelector('.guide-folder-sleeve').getBoundingClientRect().top-document.querySelector('#reading').getBoundingClientRect().bottom,
  }));
  assert.equal(geometry.columns,3);assert.equal(new Set(geometry.rows.slice(0,3)).size,1);assert.ok(geometry.rows[3]>geometry.rows[0]);
  // Approved desktop spacing: 15px heading margin + 12px grid padding + 16.5px cover inset.
  assert.ok(Math.abs(geometry.gap - 43.5) < .5, JSON.stringify(geometry));
  await page.locator('.guide-folder').first().getByRole('heading',{name:'开始阅读',exact:true}).waitFor();
  const desktopHome = page.locator('.guide-directory-desktop .guide-home-link');
  assert.equal(await desktopHome.getAttribute('href'), '#overview');
  assert.ok(await desktopHome.evaluate(el => el.nextElementSibling.querySelector('h2').textContent === '开始阅读'));
  assert.equal(await desktopHome.evaluate(el => getComputedStyle(el).fontSize),
    await page.locator('.guide-directory-desktop .guide-directory h2').first().evaluate(el => getComputedStyle(el).fontSize));
  assert.equal(await page.locator('#guide-content .guide-home-heading').count(), 0);
  assert.equal(await page.getByRole('navigation',{name:'首页小节'}).count(), 0);
  await page.locator('.guide-folder-sleeve').first().scrollIntoViewIfNeeded();
  const folderGeometry = () => page.evaluate(() => {
    const positions = selector => [...document.querySelectorAll(selector)].map(node => {
      const rect = node.getBoundingClientRect();
      return { left: rect.left, top: rect.top + scrollY, width: rect.width };
    });
    return { sleeve: positions('.guide-folder-sleeve')[0], tray: positions('.guide-folder-tray')[0],
      stages: positions('.guide-folder-stage') };
  });
  const before=await folderGeometry();
  assert.ok(Math.abs(before.sleeve.left-await page.locator('#reading').evaluate(node=>node.getBoundingClientRect().left))<1);
  await page.locator('.guide-folder-sleeve').first().click();
  await page.waitForFunction(() => {
    const folder = document.querySelector('.guide-folder');
    const sleeve = folder.querySelector('.guide-folder-sleeve').getBoundingClientRect();
    const tray = folder.querySelector('.guide-folder-tray').getBoundingClientRect();
    return tray.left - sleeve.left > tray.width * .4;
  });
  const after=await folderGeometry();
  assert.ok(Math.abs(after.sleeve.left - before.sleeve.left + before.sleeve.width * .22) < .5);
  assert.ok(Math.abs(after.tray.left - before.tray.left - before.tray.width * .22) < .5);
  assert.deepEqual(after.stages,before.stages);

  assert.equal(await page.locator('.guide-folder-extra').count(),0);
  const start = page.locator('.guide-folder').first();
  await start.getByRole('link', { name: '安装 Skill', exact: true }).click();
  assert.equal(new URL(page.url()).hash, '#skill');
  await page.getByRole('heading', { name: '安装 Skill', level: 1 }).waitFor();
  await page.getByRole('navigation', { name: '文章小节' }).getByRole('link', { name: '安装命令' }).waitFor();
  await page.getByRole('button', { name: '复制命令' }).click();
  await page.getByRole('status').filter({ hasText: /已复制命令|已选中命令/ }).waitFor();
  await page.locator('.staggered-menu-header').getByRole('link', { name: '返回', exact: true }).click();
  await page.locator('.guide-folder').first().waitFor();
  assert.equal(new URL(page.url()).hash, '#reading');

  const folder=page.locator('.guide-folder').nth(1);
  await folder.locator('.guide-folder-sleeve').click();
  await folder.getByRole('button',{name:'「目录 0」下一页文章',exact:true}).click();
  assert.equal(await folder.locator('.guide-folder-paper').count(),2);
  assert.equal(await folder.locator('.guide-folder-paper').first().getAttribute('href'),'#article-test-0-3');
  await folder.getByRole('button',{name:'「目录 0」上一页文章',exact:true}).click();
  await folder.locator('.guide-folder-paper').first().click();
  const outline=page.getByRole('navigation',{name:'文章小节'});
  await outline.getByRole('link').first().waitFor();
  assert.deepEqual(await outline.getByRole('link').allTextContents(),['开始','学习方法','开始']);
  const links=outline.getByRole('link');
  assert.notEqual(await links.nth(0).getAttribute('href'),await links.nth(2).getAttribute('href'));
  assert.equal(await links.nth(1).evaluate(el=>getComputedStyle(el).getPropertyValue('--outline-level').trim()),'1');
  await links.nth(2).click();await page.waitForTimeout(250);
  assert.equal(await links.nth(2).getAttribute('aria-current'),'location');
  await page.reload();await outline.getByRole('link').nth(2).waitFor();
  assert.equal(await page.locator('[id="guide-heading-开始-1"]').evaluate(el=>el===document.activeElement),true);
  await page.mouse.move(600,350);await page.mouse.wheel(0,-10000);await page.waitForFunction(()=>scrollY===0);await page.waitForTimeout(200);
  assert.equal(await links.nth(0).getAttribute('aria-current'),'location');
  for(const width of[1280,1024,390,320]) {
    await page.setViewportSize({width,height:900});await page.goto(origin+'/earth');
    await page.locator('.guide-folder').last().waitFor();
    if (width <= 760) {
      const header = page.locator('.staggered-menu-header');
      const back = header.getByRole('link', { name: '返回', exact: true });
      const search = header.getByRole('button', { name: '搜索', exact: true });
      const github = header.getByRole('link', { name: 'GitHub', exact: true });
      const directory = header.getByRole('button', { name: '目录', exact: true });
      assert.equal(await header.getByRole('button', { name: '打开社区菜单', exact: true }).count(), 0);
      assert.equal(await search.count(), 0);
      assert.equal(await github.count(), 0);
      const [a, d] = await Promise.all([back.boundingBox(), directory.boundingBox()]);
      assert.ok(a.x + a.width <= d.x && d.x + d.width > width - 15 && d.x + d.width <= width);
      assert.ok(Math.abs(a.y - d.y) < 3);
      await header.getByLabel('攻略', { exact: true }).waitFor();
      assert.ok((await header.locator('.account-title-logo').boundingBox()).width >= 67);
      const panel = page.locator('.guide-directory-menu > .staggered-menu-panel');
      await directory.focus();
      await page.keyboard.press('Enter');
      assert.equal(await directory.getAttribute('aria-expanded'), 'true');
      await page.waitForFunction(() => document.querySelector('.guide-directory-menu .guide-directory a') === document.activeElement);
      await page.keyboard.press('Escape');
      assert.equal(await directory.getAttribute('aria-expanded'), 'false');
      assert.ok(await directory.evaluate(el => el === document.activeElement));
      await directory.click();
      assert.ok(await panel.locator('.guide-home-link').evaluate(el => el.nextElementSibling.querySelector('h2').textContent === '开始阅读'));
      assert.equal(await panel.locator('.guide-home-link').evaluate(el => getComputedStyle(el).fontSize),
        await panel.locator('.guide-directory h2').first().evaluate(el => getComputedStyle(el).fontSize));
      await panel.getByRole('link', { name: '安装 Skill', exact: true }).click();
      await page.getByRole('heading', { name: '安装 Skill', level: 1 }).waitFor();
      const adjacent = page.locator('.guide-adjacent a');
      assert.equal(await adjacent.count(), 2);
      assert.ok(await adjacent.evaluateAll(nodes => nodes.every(node => node.getBoundingClientRect().height === 64)));
      assert.equal(await page.locator('.guide-chapter-footer').evaluate(el => getComputedStyle(el).paddingTop), '44px');
      assert.equal(await back.getAttribute('href'), '#reading');
      await back.click();
      assert.equal(new URL(page.url()).hash, '#reading');
      await directory.click();
      await panel.getByRole('link', { name: '攻略首页', exact: true }).click();
      await page.locator('#overview .guide-reading').waitFor();
      assert.equal(await directory.getAttribute('aria-expanded'), 'false');
      assert.equal(new URL(page.url()).hash, '#overview');
      assert.equal(await back.getAttribute('href'), '/#directions');
      await page.locator('.guide-folder').last().waitFor();
    }
    const sleeves=page.locator('.guide-folder-sleeve');
    for(let i=0;i<await sleeves.count();i++)await sleeves.nth(i).click();
    assert.ok(await page.evaluate(()=>document.documentElement.scrollWidth<=innerWidth));
    if (width > 760) assert.ok(await page.locator('.guide-folders').evaluate(grid => {
      const edge = grid.getBoundingClientRect().right;
      return [...grid.querySelectorAll('.guide-folder-sleeve,.guide-folder-tray,.guide-folder-tab,.guide-folder-paper')]
        .every(node => node.getBoundingClientRect().right <= edge + .5);
    }), 'Opened folders and papers must stay inside the content right edge');
    assert.ok(await page.locator('.guide-folder-sleeve,.guide-folder-tab').evaluateAll(controls => controls.every(control => {
      const { left, right } = control.getBoundingClientRect();
      return left >= 0 && right <= innerWidth + .5;
    })));
    assert.equal(await page.locator('.guide-folders').evaluate(el=>getComputedStyle(el).gridTemplateColumns.split(' ').length),width<=760?2:3);
    await sleeves.first().focus();
    const crossRow = await page.evaluate(() => {
      const folders = [...document.querySelectorAll('.guide-folder')];
      const lower = folders[innerWidth <= 760 ? 2 : 3];
      const paper = lower.querySelector('.guide-folder-paper');
      const p = paper.getBoundingClientRect();
      const cover = folders[0].querySelector('.guide-folder-sleeve').getBoundingClientRect();
      const x = (Math.max(p.left, cover.left) + Math.min(p.right, cover.right)) / 2;
      const y = (Math.max(p.top, cover.top) + Math.min(p.bottom, cover.bottom)) / 2;
      const hit = document.elementFromPoint(x, y);
      return {
        overlap: Math.min(p.bottom, cover.bottom) - Math.max(p.top, cover.top),
        lowerOnTop: hit?.closest('.guide-folder') === lower && Boolean(hit.closest('.guide-folder-paper')),
        freeRoots: folders.every(node => getComputedStyle(node).zIndex === 'auto' && getComputedStyle(node).transform === 'none'),
      };
    });
    assert.ok(crossRow.freeRoots, JSON.stringify(crossRow));
    if (crossRow.overlap > 0) assert.ok(crossRow.lowerOnTop, JSON.stringify(crossRow));
    await page.keyboard.press('Escape');assert.equal(await sleeves.first().getAttribute('aria-expanded'),'false');
  }
  await page.close();
  for(const reducedMotion of['reduce','no-preference']) {
    const project=await browser.newPage({viewport:{width:1440,height:900},reducedMotion});
    project.on('pageerror',error=>errors.push(error.message));
    await project.goto(origin+'/plaza?project=campus-agent');
    const nav=project.getByRole('navigation',{name:'项目详情目录'});
    const recruitment=nav.getByRole('link',{name:'项目招募',exact:true});
    await recruitment.click();assert.equal(await recruitment.getAttribute('aria-current'),'location');
    await project.waitForTimeout(650);assert.equal(await recruitment.getAttribute('aria-current'),'location');
    await nav.getByRole('link',{name:'项目介绍',exact:true}).click();
    await project.waitForTimeout(650);assert.equal(await nav.getByRole('link',{name:'项目介绍',exact:true}).getAttribute('aria-current'),'location');
    // Simulate a browser that has accepted the click but has not started moving yet.
    // Keep the real navigation checks above, including the immediate aria-current assertion.
    // Start the delayed navigation on a fresh document. Native history and
    // any scrollend events from the preceding real clicks must not interfere.
    await project.goto(origin+'/plaza?project=campus-agent');
    await recruitment.waitFor();
    await recruitment.evaluate(link => {
      link.addEventListener('click', event => event.preventDefault(), { once: true });
      link.click();
    });
    await project.waitForTimeout(300);
    assert.equal(await project.evaluate(() => scrollY), 0);
    assert.equal(await recruitment.getAttribute('aria-current'), 'location', '滚动首帧延迟时应保持目标高亮');
    // Let the browser finish scrolling before issuing a second scroll command.
    await project.evaluate(() => {
      document.addEventListener('scrollend', () => { document.body.dataset.arrived = 'yes'; }, {once:true});
      document.getElementById('project-recruitment').scrollIntoView({behavior:'instant'});
    });
    await project.waitForFunction(() => document.body.dataset.arrived === 'yes');
    assert.ok(await project.evaluate(() => scrollY > 0));
    assert.equal(await recruitment.getAttribute('aria-current'), 'location');
    await recruitment.press('Home');
    await project.waitForFunction(() => scrollY === 0);
    await project.waitForFunction(() => document.querySelector('.detail-section-links [aria-current]')?.hash === '#project-overview');
    const overview = nav.getByRole('link', {name:'项目介绍', exact:true});
    assert.ok(await overview.evaluate(link => document.activeElement === link));
    await overview.press('End');
    await project.waitForFunction(() => scrollY + innerHeight >= document.documentElement.scrollHeight - 2);
    await project.waitForFunction(() => document.querySelector('.detail-section-links [aria-current]')?.hash === '#project-recruitment');
    assert.ok(await recruitment.evaluate(link => document.activeElement === link));
    await project.close();
  }
  assert.deepEqual(errors,[]);
  console.log('通过：开始阅读目录、安装命令、托盘和封套滑动、手机布局、Markdown 目录定位、项目招募导航。');
}finally{await browser.close()}
