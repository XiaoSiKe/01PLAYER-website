import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import test from 'node:test';
import { addHuoyeProject } from '../cms/src/content/huoye-project.mjs';
import { updateBusinessOrder } from '../cms/src/content/business-order.mjs';
import { businesses } from '../src/data/business.js';

const row = businesses.find(business => business.id === 'huoye');
test('Huoye uses its live domain, selected logo, slogan and the shared member identity', () => {
  assert.equal(row.href, 'https://print.01aiedu.com/');
  assert.equal(row.subtitle, '每一页，都有改写的余地。');
  assert.equal(row.src, '/images/business-huoye.png');
  assert.equal(row.members[0].memberId, 'XiaoSiKe');
  assert.equal(row.members[0].name, '零一扬');
  assert.equal(row.members[0].src, '/images/business-members-exdrink/04-lingyiyang.jpg');
});
test('the content upgrade publishes the added project while preserving existing edits and drafts', async () => {
  const published = { id: 5, _status: 'published', rows: [{ id: 'custom', title: '运营已修改' }] };
  const draft = { ...published, _status: 'draft', rows: [{ id: 'custom', title: '尚未发布' }] };
  const writes = [];
  const payload = { find: async ({draft: useDraft}) => ({ docs: [useDraft ? draft : published] }),
    update: async input => { writes.push(input); } };
  await addHuoyeProject(payload, row);
  assert.deepEqual(writes[0].data.rows.map(item => item.id), ['huoye', 'custom']);
  assert.equal(writes[0].data.rows[1].title, '运营已修改');
  assert.equal(writes[0].data._status, 'published');
  assert.equal(writes[1].draft, true);
  assert.equal(writes[1].data.rows[1].title, '尚未发布');
  assert.equal(writes[1].data._status, 'draft');
});
test('re-running the content upgrade retains an already edited Huoye entry', async () => {
  const existing = { id: 5, _status: 'published', rows: [{ ...row, subtitle: '运营更新的标语' }] };
  const payload = { find: async () => ({docs:[existing]}), update: async () => assert.fail('should not overwrite operator content') };
  await addHuoyeProject(payload, row);
});

test('the order update moves only QuickCut and Huoye and restores the saved draft', async () => {
  const first = { id: 'ezcut', title: '快剪' };
  const leaf = { id: 'huoye', title: '活页' };
  const atlas = { id: 'architecture-atlas' };
  const other = { id: 'other' };
  const published = { id: 5, _status: 'published', rows: [leaf, other, first, atlas] };
  const draft = { ...published, _status: 'draft', rows: [first, { ...leaf, title: '草稿' }] };
  const writes = [];
  const payload = {
    find: async ({ draft: useDraft }) => ({ docs: [useDraft ? draft : published] }),
    update: async value => writes.push(value),
  };
  await updateBusinessOrder(payload);
  assert.deepEqual(writes.map(x => x.data), [
    { _status: 'published', rows: [first, other, leaf, atlas] },
    { _status: 'draft', rows: draft.rows },
  ]);
  assert.equal(writes[1].draft, true);
});

test('the website owns the current order and the historical migration can replay independently', async () => {
  const ids = businesses.map(entry => entry.id);
  assert.equal(ids[0], 'ezcut');
  assert.equal(ids[ids.indexOf('architecture-atlas') - 1], 'huoye');
  const catalog = JSON.parse(readFileSync(new URL('../cms/src/content/catalog.json', import.meta.url), 'utf8'));
  assert.ok(!catalog.some(entry => entry.key === 'businesses'));
  const migrationRow = JSON.parse(readFileSync(new URL('../cms/src/migrations/20261201_140000_huoye_project.json', import.meta.url), 'utf8'));
  assert.deepEqual(migrationRow, row);
  const existing = { id: 5, _status: 'published', rows: businesses };
  const payload = { find: async () => ({ docs: [existing] }), update: async () => assert.fail('already sorted') };
  await updateBusinessOrder(payload);
});
