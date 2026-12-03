import assert from 'node:assert/strict';
import test from 'node:test';
import { communityApi } from '../src/community/api.js';

test('异常 JSON 响应保留 HTTP 状态，并使用既有服务错误提示', async t => {
  for (const status of [200, 401, 503]) for (const body of ['null', '42', '"unexpected"', '<html>Unavailable</html>']) {
    t.mock.method(globalThis, 'fetch', async () => new Response(body, { status }));
    await assert.rejects(communityApi('session'), error => {
      assert.equal(error.message, '互动服务未连接。请使用包含后台的启动方式。');
      assert.equal(error.status, status);
      return true;
    });
    t.mock.restoreAll();
  }
});

test('异常 401 仍通知页面检查账号，公开登录接口不触发重复检查', async t => {
  const window = new EventTarget();
  const previous = Object.getOwnPropertyDescriptor(globalThis, 'window');
  Object.defineProperty(globalThis, 'window', { value: window, configurable: true });
  t.after(() => previous ? Object.defineProperty(globalThis, 'window', previous) : delete globalThis.window);
  let expired = 0;
  window.addEventListener('01player-unauthorized', () => expired++);
  t.mock.method(globalThis, 'fetch', async () => Response.json(null, { status: 401 }));
  for (const path of ['mine', 'login', 'register', 'session']) await assert.rejects(communityApi(path));
  assert.equal(expired, 1);
});

test('正常对象、列表和业务错误保持原有响应语义', async t => {
  for (const value of [{ user: null }, [], [{ id: 'project' }]]) {
    t.mock.method(globalThis, 'fetch', async () => Response.json(value));
    assert.deepEqual(await communityApi('session'), value);
    t.mock.restoreAll();
  }
  t.mock.method(globalThis, 'fetch', async () => Response.json({ error: '版本已更新' }, { status: 409 }));
  await assert.rejects(communityApi('projects', {}), { message: '版本已更新', status: 409 });
});

test('两个栏目共用匿名活动预取，项目反应随账号读取，写入后淘汰旧预取', async t => {
  const { warmCommunityListing, listingWarmup, discardListingWarmup } = await import('../src/community/listing-warmup.js');
  const previous = Object.getOwnPropertyDescriptor(globalThis, 'document');
  Object.defineProperty(globalThis, 'document', {
    configurable: true, value: { hidden: false, documentElement: { clientWidth: 960 } },
  });
  t.after(() => previous ? Object.defineProperty(globalThis, 'document', previous) : delete globalThis.document);
  t.mock.timers.enable({ apis: ['setTimeout', 'Date'] });
  const calls = [];
  t.mock.method(globalThis, 'fetch', async (url, options) => {
    calls.push([url, options.credentials]);
    return Response.json([]);
  });
  await Promise.all([warmCommunityListing('plaza'), warmCommunityListing('players'), warmCommunityListing('plaza')]);
  assert.deepEqual(calls, [
    ['/api/community/events?view=listing', 'omit'], ['/api/community/projects?view=listing', 'omit'],
  ]);
  assert.deepEqual(listingWarmup('plaza').projects.rows, []);
  await communityApi('reaction/public-project', { kind: 'like', active: true }, 'player');
  assert.deepEqual(listingWarmup('plaza'), { events: null, projects: null });
  await warmCommunityListing('players');
  const fresh = listingWarmup('players');
  assert.ok(fresh.events);
  discardListingWarmup(fresh);
  assert.equal(listingWarmup('players').events, null);
  await warmCommunityListing('players');
  t.mock.timers.tick(16000);
  assert.equal(listingWarmup('players').events, null);
});
