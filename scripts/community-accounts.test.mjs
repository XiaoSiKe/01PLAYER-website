import assert from 'node:assert/strict';
import { execFileSync } from 'node:child_process';
import { mkdtemp, rm } from 'node:fs/promises';
import { tmpdir } from 'node:os';
import { join } from 'node:path';
import test from 'node:test';
import { createCommunityApi } from '../server/community-api.mjs';
import { handleStaffAccounts } from '../server/community-accounts.mjs';

test('后台授权只读取启用账号的当前修订号，其他进程的撤销即时可见', async t => {
  const dir = await mkdtemp(join(tmpdir(), '01player-account-revision-'));
  t.after(() => rm(dir, { recursive: true, force: true }));
  const dataFile = join(dir, 'community.json');
  const api = createCommunityApi({ dataFile, demo: true });
  t.after(() => api.close());
  assert.equal(api.activeAccountRevision('demo-player'), 0);
  assert.equal(api.activeAccountRevision('unknown'), undefined);

  // A separate publisher uses the same atomic rename as the identity service.
  const publish = (status, accountRevision) => execFileSync(process.execPath, ['--input-type=module', '-e', `
    import { readFileSync, renameSync, writeFileSync } from 'node:fs';
    const [file, status, version] = process.argv.slice(1);
    const db = JSON.parse(readFileSync(file, 'utf8'));
    const player = db.users.find(user => user.id === 'demo-player');
    Object.assign(player, { status, accountRevision: Number(version) });
    writeFileSync(file + '.next', JSON.stringify(db), { mode: 0o600 });
    renameSync(file + '.next', file);
  `, dataFile, status, String(accountRevision)]);
  publish('active', 1);
  assert.equal(api.activeAccountRevision('demo-player'), 1);
  publish('disabled', 2);
  assert.equal(api.activeAccountRevision('demo-player'), undefined);
  publish('active', 3);
  assert.equal(api.activeAccountRevision('demo-player'), 3);
});

test('批量删除校验头号权限、保留当前账号和历史作品，并撤销被删账号的会话', () => {
  const db = {
    users: [{ id: 'owner' }, { id: 'old' }],
    sessions: [{ userId: 'owner' }, { userId: 'old' }],
    reactions: [{ userId: 'old' }],
    projects: [{ id: 'published', ownerId: 'old' }],
  };
  let saved, response;
  const run = (role, ids, store = db) => handleStaffAccounts({
    db: store, staff: { role, id: 'community:owner' }, get: false, id: 'bulk-delete', body: { ids },
    persist: value => { saved = value; }, send: value => { response = value; },
  });
  assert.throws(() => run('operator', ['old']), /仅头号玩家/);
  assert.throws(() => run('owner', ['old', 'owner']), /不能删除当前账号/);
  assert.equal(saved, undefined);
  assert.ok(run('owner', ['old', 'old']));
  assert.deepEqual(saved.users, [{ id: 'owner' }]);
  assert.deepEqual(saved.deletedUserIds, ['old']);
  assert.deepEqual(saved.sessions, [{ userId: 'owner' }]);
  assert.deepEqual(saved.reactions, []);
  assert.equal(saved.projects, db.projects);
  assert.ok(run('owner', ['old'], saved));
  assert.deepEqual(response, { ok: true });
});
