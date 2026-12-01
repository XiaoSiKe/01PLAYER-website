import assert from 'node:assert/strict';
import { test } from 'node:test';
import { DatabaseSync } from 'node:sqlite';
import { createRequire } from 'node:module';
import { pathToFileURL } from 'node:url';
import { staffPlayerProfile } from '../cms/src/content/player-directory.mjs';
import { PLAYER_BIO_MAX_LENGTH } from '../src/community/account/profile.js';

test('运营账号简介最多50字，可清空且保留旧联系方式与版本检查', async () => {
  let account = { id: 1, email: 'owner@example.test', role: 'owner', updatedAt: 'v1',
    profile: { name: '原昵称', publicContact: 'legacy@example.test' } };
  let writes = 0;
  const req = {
    routeParams: { id: '1' }, user: { id: 1, role: 'owner' },
    headers: new Headers({ 'x-01-desk': '1' }),
    payload: {
      async findByID() { return account; },
      async update({ data }) { writes++; account = { ...account, ...data, updatedAt: 'v' + (writes + 1) }; return account; },
    },
  };
  const initial = await staffPlayerProfile(req, 'read');
  assert.equal(initial.data.bio, '');
  assert.equal(Object.hasOwn(initial.data, 'publicContact'), false);
  const save = body => staffPlayerProfile({ ...req, json: async () => body }, 'profile');
  const body = { name: '新昵称', expectedProfileRevision: 'v1' };
  assert.equal((await save({ ...body, bio: '字'.repeat(PLAYER_BIO_MAX_LENGTH + 1) })).status, 400);
  assert.equal((await save({ ...body, bio: 123 })).status, 400);
  assert.equal(writes, 0);
  const saved = await save({ ...body, bio: '字'.repeat(PLAYER_BIO_MAX_LENGTH) });
  assert.equal(saved.status, 200);
  assert.equal(saved.data.bio.length, 50);
  assert.equal(account.profile.publicContact, 'legacy@example.test');
  assert.equal((await save({ ...body, bio: '旧版本的提交' })).status, 409);
  const cleared = await save({ ...body, expectedProfileRevision: account.updatedAt, bio: '' });
  assert.equal(cleared.data.bio, '');
});

test('简介数据库升级保留已有账号与旧联系方式，新简介保持空白', async () => {
  const cmsRequire = createRequire(new URL('../cms/package.json', import.meta.url));
  const { SQLiteSyncDialect } = await import(pathToFileURL(cmsRequire.resolve('@payloadcms/db-sqlite/drizzle/sqlite-core')).href);
  const { up, down } = await import('../cms/src/migrations/20261201_010000_player_bio.ts');
  const dialect = new SQLiteSyncDialect();
  const sqlite = new DatabaseSync(':memory:');
  try {
    sqlite.exec("CREATE TABLE staff (id INTEGER PRIMARY KEY, profile_public_contact TEXT); INSERT INTO staff VALUES (1,'legacy@example.test');");
    const db = { run: async query => sqlite.exec(dialect.sqlToQuery(query).sql) };
    await up({ db });
    assert.deepEqual({ ...sqlite.prepare('SELECT * FROM staff').get() },
      { id: 1, profile_public_contact: 'legacy@example.test', profile_bio: null });
    sqlite.prepare('UPDATE staff SET profile_bio=? WHERE id=1').run('玩家自己填写的简介');
    assert.equal(sqlite.prepare('SELECT profile_bio FROM staff').get().profile_bio, '玩家自己填写的简介');
    await down({ db });
    assert.equal(sqlite.prepare('SELECT profile_public_contact FROM staff').get().profile_public_contact, 'legacy@example.test');
  } finally { sqlite.close(); }
});
