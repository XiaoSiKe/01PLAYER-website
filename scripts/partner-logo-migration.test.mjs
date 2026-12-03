import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import test from 'node:test';
import { addYuanfangPartner } from '../cms/src/content/yuanfang-partner.mjs';
import { partners } from '../src/data/partners.js';

const row = JSON.parse(readFileSync(new URL('../cms/src/migrations/20261203_110000_yuanfang_partner.json', import.meta.url)));

test('圆方智谷的官网、后台种子和迁移沿用同一透明主题素材', () => {
  assert.deepEqual(partners.find(partner => partner.id === row.id), row);
  const catalog = JSON.parse(readFileSync(new URL('../cms/src/content/catalog.json', import.meta.url)));
  assert.deepEqual(catalog.find(section => section.key === 'partners').rows.find(partner => partner.id === row.id), row);
  for (const source of [row.src, row.darkSrc]) {
    const svg = readFileSync(new URL('../public' + source, import.meta.url), 'utf8');
    assert.ok(svg.includes('viewBox="-1 -7.7 535.4 129.4"'));
    assert.ok(!/<(?:image|text|rect|script|foreignObject)\b/.test(svg));
  }
});

test('伙伴追加保留既有顺序、运营修改与未发布草稿，并沿用迁移事务', async () => {
  const published = { id: 4, _status: 'published', rows: [{ id: 'custom', name: '运营已修改' }] };
  const draft = { ...published, _status: 'draft', rows: [{ id: 'custom', name: '尚未发布' }] };
  const writes = [], req = { transactionID: 'migration-transaction' };
  const payload = {
    find: async input => {
      assert.equal(input.req, req);
      assert.equal(input.where.sectionKey.equals, 'partners');
      return { docs: [input.draft ? draft : published] };
    },
    update: async input => writes.push(input),
  };
  await addYuanfangPartner(payload, row, req);
  assert.deepEqual(writes[0].data, { rows: [...published.rows, row], _status: 'published' });
  assert.deepEqual(writes[1].data, { rows: [...draft.rows, row], _status: 'draft' });
  assert.equal(writes[1].draft, true);
  assert.ok(writes.every(write => write.req === req));
});

test('重复执行不覆盖已维护的伙伴；新安装和空名单均可处理', async () => {
  const edited = { ...row, name: '运营维护的名称', src: '/custom.svg' };
  const existing = { id: 4, _status: 'published', rows: [edited] };
  const noWrite = { find: async () => ({ docs: [existing] }), update: async () => assert.fail('must preserve operator content') };
  await addYuanfangPartner(noWrite, row);
  await addYuanfangPartner(noWrite, row);
  await addYuanfangPartner({ ...noWrite, find: async () => ({ docs: [] }) }, row);
  const writes = [];
  await addYuanfangPartner({ find: async () => ({ docs: [{ id: 4, _status: 'published', rows: [] }] }),
    update: async input => writes.push(input) }, row);
  assert.deepEqual(writes[0].data.rows, [row]);
});
