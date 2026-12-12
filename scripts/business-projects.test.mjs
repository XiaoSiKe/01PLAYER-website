import test from 'node:test';
import assert from 'node:assert/strict';
import { existsSync } from 'node:fs';
import { businesses } from '../src/data/business.js';
import { importBusinessProjects } from '../server/business-projects.mjs';
import { publicPlayer } from '../server/public-player.mjs';
import { publicEventProjects } from '../server/event-links.mjs';
import { serializeProject } from '../server/community-indexes.mjs';

test('原轮播的七件作品按团队署名，成员可查到自己参与的每件作品', () => {
  const db = { users: [], projects: [], reactions: [], recruitments: [], events: [] };
  importBusinessProjects(db);
  assert.equal(publicEventProjects(db).length, 7);
  for (const b of businesses) {
    const p = db.projects.find(p => p.name === b.title);
    assert.equal(p.eventId, null);
    assert.equal(p.example, false);
    assert.equal(p.demoUrl, b.href);
    assert.equal(p.imageUrl, b.src);
    assert.ok(existsSync('public' + p.imageUrl));
    assert.deepEqual(serializeProject(p, null, db, true).team.map(m => m.name), b.members.map(m => m.name));
    for (const m of p.team) {
      assert.ok(existsSync('public' + m.avatar));
      const profile = publicPlayer(db, m.id);
      assert.equal(profile.name, m.name);
      assert.deepEqual(profile.projects.map(row => row.name), businesses.filter(b => b.members.some(a => a.name === m.name)).map(b => b.title));
    }
  }
});
test('重复导入不覆盖审核、删除和既有作品', () => {
  const first = businesses[0];
  const existing = { id:'existing', name:first.title, demoUrl:first.href.slice(0,-1), status:'returned' };
  const db = { projects:[existing] };
  importBusinessProjects(db);
  assert.equal(db.projects.length, 7);
  assert.equal(db.projects[0], existing);
  db.projects.pop();
  importBusinessProjects(db);
  assert.equal(db.projects.length, 6);
  assert.equal(publicEventProjects(db).length, 5);
});
