import assert from 'node:assert/strict';
import { chromium } from 'playwright-core';
const origin=process.env.COMMUNITY_PREVIEW_URL || 'http://127.0.0.1:5173';
const event={id:'return-event',name:'返回路径验收活动',category:'competition',type:'赛事',status:'active',description:'活动介绍',date:'2035.12.01',startsAt:'2035-12-01T10:00:00+08:00',endsAt:'2035-12-01T18:00:00+08:00',registrationOpen:true,submissionsOpen:true,formFields:[],rules:[]};
const project={id:'return-project',name:'返回路径验收项目',author:'测试玩家',ownerId:'return-owner',status:'approved',summary:'返回来源验证',description:'项目介绍。',demoUrl:'https://example.test/demo',eventId:event.id,likes:0,saves:0,showcaseImages:[]};
const receipt={id:'return-receipt',eventId:event.id,receiptToken:'local-test-only',status:'approved',participantName:'测试玩家',event};
const browser=await chromium.launch({channel:'chrome',headless:true});
try {
 for(const width of [1440,390,320]) {
  const page=await browser.newPage({viewport:{width,height:950},reducedMotion:'reduce'}),errors=[];
  page.on('pageerror',error=>errors.push(error.message));
  await page.addInitScript(receipt=>localStorage.setItem('01player.web.receipt.'+receipt.id,JSON.stringify(receipt)),receipt);
  await page.route('**/api/community/**',route=>{
   const path=new URL(route.request().url()).pathname.slice('/api/community/'.length);
   const data=path==='session'?{user:null,demo:true}:path==='events'?[event]:path==='events/'+event.id?event:path==='projects'?[project]:path==='projects/'+project.id?project:path==='registration-status'?receipt:[];
   return route.fulfill({json:data});
  });
  async function assertActions() {
   await page.locator('.discovery-detail').waitFor();
   const back = page.locator('.site-nav-return');
   await back.waitFor();
   const button = await back.boundingBox(), nav = await page.locator('.sm-toggle').boundingBox();
   assert.ok(button.x + button.width <= nav.x && Math.abs(button.y + button.height / 2 - nav.y - nav.height / 2) < 2);
   const actions = page.locator('.detail-section-actions');
   assert.equal(await actions.getByRole('link', { name: '返回', exact: true }).count(), 0);
   if (await page.locator('.discovery-detail--event').count())
     await actions.getByRole('link', { name: '报名', exact: true }).waitFor();
   assert.ok(await page.evaluate(()=>document.documentElement.scrollWidth<=innerWidth));
  }
  const goBack=()=>page.getByRole('link',{name:'返回',exact:true}).click();
  await page.goto(origin+'/players?category=competition&q='+encodeURIComponent('返回'));
  await page.locator('.calendar-lead').click();await assertActions();
  const eventUrl=page.url();
  await page.getByRole('link',{name:'查看报名',exact:true}).click();await page.locator('.registration-ticket').waitFor();
  await page.reload();await page.locator('.registration-ticket').waitFor();
  assert.equal(await page.locator('.registration-receipt-return').count(),0);
  assert.equal(await page.locator('.site-tickets-link').isVisible(),width>760);
  await page.locator('.registration-receipt-status').getByRole('link',{name:'返回',exact:true}).click();await page.waitForURL(eventUrl);
  await goBack();await page.waitForFunction(()=>!new URLSearchParams(location.search).has('event'));
  assert.equal(new URL(page.url()).searchParams.get('q'),'返回');assert.equal(new URL(page.url()).searchParams.get('category'),'competition');
  await page.locator('.calendar-lead').click();await assertActions();
  const fromEvent=page.url();
  await page.locator('.event-works-grid .community-list-card').click();await assertActions();
  await page.reload();await assertActions();await goBack();await page.waitForURL(fromEvent);

  await page.goto(origin+'/plaza?q='+encodeURIComponent('返回')+'&source=club');
  await page.locator('.community-list-card-title a').first().click();await assertActions();
  const projectUrl=page.url();
  await page.locator('.project-detail-facts .community-source').click();await assertActions();
  const viaProject=page.url();
  await page.getByRole('link',{name:'查看报名',exact:true}).click();await page.locator('.registration-ticket').waitFor();
  await page.locator('.registration-receipt-status').getByRole('link',{name:'返回',exact:true}).click();await page.waitForURL(viaProject);
  await goBack();await page.waitForURL(projectUrl);await goBack();await page.waitForFunction(()=>!new URLSearchParams(location.search).has('project'));
  assert.equal(new URL(page.url()).searchParams.get('q'),'返回');assert.equal(new URL(page.url()).searchParams.get('source'),'club');

  await page.goto(origin+'/players?view=tickets');await page.locator('.registration-record').click();await page.locator('.registration-ticket').waitFor();
  await page.locator('.registration-receipt-status').getByRole('link',{name:'返回',exact:true}).click();await page.waitForURL(/view=tickets/);
  for(const suffix of ['', '&from=https%3A%2F%2Fother.test']) {
   await page.goto(origin+'/plaza?project='+project.id+suffix);await assertActions();
   assert.equal(await page.getByRole('link',{name:'返回',exact:true}).getAttribute('href'),'/plaza');
  }
  await page.route('**/api/community/events/'+event.id, route => route.fulfill({json:{...event,status:'ended',hasAlbum:true}}));
  let eventWorks = [];
  await page.route('**/api/community/projects?event='+event.id, route => route.fulfill({json:eventWorks}));
  for (const works of [[], [project]]) {
    eventWorks = works;
    await page.goto(origin+'/players?event='+event.id);
    const actions = page.locator('.detail-section-actions');
    await actions.getByRole('link',{name:'影像',exact:true}).waitFor();
    assert.equal(new URL(await actions.getByRole('link',{name:'报名',exact:true}).getAttribute('href'),origin).searchParams.get('view'),'tickets');
    assert.equal(await page.locator('#event-works').count(), works.length);
    assert.equal(await page.locator('a[href="#event-works"]').count(), works.length ? 2 : 0);
  }
  assert.deepEqual(errors,[]);await page.close();
  console.log('通过 活动与项目返回在导航左边、票根逐层来源、筛选与刷新、无来源回退、无顶部票根返回',width);
 }
}finally{await browser.close()}
