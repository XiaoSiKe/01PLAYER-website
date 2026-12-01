import assert from 'node:assert/strict';
import { execFileSync, spawnSync } from 'node:child_process';
import { copyFileSync, mkdirSync, mkdtempSync, readFileSync, rmSync, writeFileSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { join } from 'node:path';
import test from 'node:test';

function fixture(t) {
  const root = mkdtempSync(join(tmpdir(), '01player-source-revision-'));
  t.after(() => rmSync(root, { recursive: true, force: true }));
  for (const name of ['deploy', 'scripts', 'dist']) mkdirSync(join(root, name));
  copyFileSync(new URL('../deploy/source-revision.sh', import.meta.url), join(root, 'deploy/source-revision.sh'));
  copyFileSync(new URL('./finalize-build.mjs', import.meta.url), join(root, 'scripts/finalize-build.mjs'));
  writeFileSync(join(root, '.gitignore'), 'dist/\n');
  writeFileSync(join(root, 'map.json'), '{"derived":0}\n');
  writeFileSync(join(root, 'dist/index.html'), '<main>fixture</main>');
  const git = (...args) => execFileSync('git', ['-c', 'core.hooksPath=/dev/null', ...args], { cwd: root, encoding: 'utf8' }).trim();
  git('init', '-q'); git('add', '.');
  git('-c', 'user.email=fixture@localhost', '-c', 'user.name=Fixture', 'commit', '--no-gpg-sign', '-qm', 'fixture');
  const capture = () => spawnSync('bash', ['deploy/source-revision.sh'], { cwd: root, encoding: 'utf8' });
  const finalize = revision => {
    execFileSync(process.execPath, ['scripts/finalize-build.mjs'], { cwd: root,
      env: { ...process.env, BUILD_VCS_NUMBER: revision } });
    return JSON.parse(readFileSync(join(root, 'dist/version.json'), 'utf8'));
  };
  return { root, git, capture, finalize };
}

test('正式构建在派生地图重写前固定干净源码提交，保留本地快照判断', t => {
  const { root, git, capture, finalize } = fixture(t);
  const captured = capture();
  assert.equal(captured.status, 0, captured.stderr);
  assert.equal(captured.stdout.trim(), git('rev-parse', 'HEAD'));
  writeFileSync(join(root, 'map.json'), '{"derived":1}\n');
  assert.match(git('status', '--porcelain'), /map.json/);
  assert.equal(finalize('').source, 'working-tree-snapshot');
  const formal = finalize(captured.stdout.trim());
  assert.equal(formal.commit, git('rev-parse', 'HEAD'));
  assert.equal(formal.source, undefined);
});

test('源码预先修改或存在未提交文件时拒绝固定正式提交号', t => {
  const { root, git, capture } = fixture(t);
  writeFileSync(join(root, 'map.json'), 'uncommitted change');
  let result = capture();
  assert.notEqual(result.status, 0);
  assert.equal(result.stdout, '');
  assert.match(result.stderr, /干净的已提交源码/);
  git('restore', 'map.json');
  writeFileSync(join(root, 'untracked.txt'), 'uncommitted source');
  result = capture();
  assert.notEqual(result.status, 0);
  assert.equal(result.stdout, '');
});
