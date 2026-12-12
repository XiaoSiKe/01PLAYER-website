import test from 'node:test';
import assert from 'node:assert/strict';
import { readDeskJson, readProjectUsers } from '../components/desk.js';

test('后台拒绝成功状态下的无效响应，列表和对象正常返回', async t => {
  for (const value of [false, 'bad', 7, {}, []]) {
    t.mock.method(globalThis,'fetch', async () => Response.json(value));
    if (typeof value === 'object') assert.deepEqual(await readDeskJson('/test'),value);
    else await assert.rejects(readDeskJson('/test'), /运营服务/);
    t.mock.restoreAll();
  }
});

test('作品用户选择器遇到重复分页及时停止，不返回缺失账号的名单', async t => {
  let calls = 0;
  t.mock.method(globalThis,'fetch',async () => Response.json({page:++calls > 2 ? 2 : 1, totalPages:2, items:[{id:'u'}]}));
  await assert.rejects(readProjectUsers(),/分页/);
  assert.equal(calls,2);
});
