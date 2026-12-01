import assert from 'node:assert/strict';
import { execFileSync } from 'node:child_process';
import { mkdtemp, rm } from 'node:fs/promises';
import { tmpdir } from 'node:os';
import { join } from 'node:path';
import test from 'node:test';
import { createCommunityApi } from '../server/community-api.mjs';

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
