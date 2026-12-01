import assert from 'node:assert/strict';
import { createServer } from 'node:http';
import { mkdtemp, rename, rm, writeFile } from 'node:fs/promises';
import { join } from 'node:path';
import { tmpdir } from 'node:os';
import { test } from 'node:test';
import { createSiteContentHandler } from '../server/site-content.mjs';
import { guideContent, readGuideGroups, storeGuideGroups, validateGuide } from '../server/guide-content.mjs';
import { guideCollections, guideFolderTree, visibleGuideGroups } from '../src/earth-guide/guideStructure.js';
const group = () => [{ id: 'reading-campus', title: '大学生活', chapters: [
  { id: 'learning', title: '学习方法', body: '## 开始\n\n内容', author: '作者', university: '大学', uploadedAt: '2026-11-27' },
] }];
test('website guide reads only CMS publications, revalidates atomic updates and clears removals', async t => {
  const directory = await mkdtemp(join(tmpdir(), '01player-guide-test-'));
  t.after(() => rm(directory, { recursive: true, force: true }));
  const manifestFile = join(directory, 'manifest.json');
  const publish = async rows => { await writeFile(manifestFile + '.tmp', JSON.stringify({ sections: { earthGuide: rows } })); await rename(manifestFile + '.tmp', manifestFile); };
  const serve = createSiteContentHandler({ manifestFile });
  const server = createServer((req, res) => serve(req, res, () => res.writeHead(404).end()));
  await new Promise(resolve => server.listen(0, '127.0.0.1', resolve));
  t.after(() => new Promise(resolve => server.close(resolve)));
  const url = `http://127.0.0.1:${server.address().port}/site-content/earth-guide.json`;
  assert.deepEqual((await (await fetch(url)).json()).groups, []);
  await publish(group());
  const first = await fetch(url), etag = first.headers.get('etag'), initial = await first.json();
  assert.equal(initial.articles.learning.author, '作者');
  assert.equal(initial.groups[0].title, '开始阅读');
  assert.deepEqual(initial.groups[0].chapters.map(chapter => chapter.id), ['overview', 'skill']);
  assert.equal(initial.groups[1].chapters[0].title, '学习方法');
  assert.equal((await fetch(url, { headers: { 'If-None-Match': 'W/' + etag } })).status, 304);
  assert.equal((await fetch(url, { method: 'HEAD' })).status, 200);
  assert.equal((await fetch(url, { method: 'POST' })).status, 405);
  const changed = group(); changed[0].chapters[0].body = '更新正文'; await publish(changed);
  const updated = await (await fetch(url)).json();
  assert.notEqual(initial.revision, updated.revision);
  assert.equal(updated.articles.learning.body, '更新正文');
  await publish(storeGuideGroups(changed));
  assert.deepEqual((await (await fetch(url)).json()).groups.map(item => item.title), ['大学生活']);
  await publish(storeGuideGroups([]));
  assert.deepEqual((await (await fetch(url)).json()).articles, {});
  await publish([{ id: 'broken' }]);
  assert.equal((await fetch(url)).status, 503);
  assert.equal((await fetch(url, { headers: { 'If-None-Match': etag } })).status, 503,
    'a cached valid guide must not hide an invalid newer publication');
  await publish(group());
  assert.equal((await fetch(url)).status, 200);
});
test('guide validates stable links, metadata, dates, duplicates and Markdown size', () => {
  assert.equal(validateGuide(group()), true);
  const badDate = group(); badDate[0].chapters[0].uploadedAt = '2026-02-30'; assert.notEqual(validateGuide(badDate), true);
  const duplicate = group(); duplicate[0].chapters.push(duplicate[0].chapters[0]); assert.notEqual(validateGuide(duplicate), true);
  const tooLarge = group(); tooLarge[0].chapters[0].body = '文'.repeat(50000); assert.notEqual(validateGuide(tooLarge), true);
  assert.equal(validateGuide([]), true);
  const full = Array.from({ length: 100 }, (_, index) => ({
    ...group()[0], id: 'reading-' + index,
    chapters: [{ ...group()[0].chapters[0], id: 'article-' + index }],
  }));
  assert.equal(validateGuide(storeGuideGroups(readGuideGroups(full))), true);
});
test('guide preserves collection folders, standalone README and empty article drafts', () => {
  const blank = (id, title) => ({ id, title, body: '', author: '', university: '', uploadedAt: '' });
  const rows = [
    { id: 'reading-readme', title: 'README', chapters: [blank('overview', 'README')] },
    { id: 'reading-theory', title: '零一玩家论', chapters: [blank('preface', '序言'), blank('principles', '玩家理念')] },
    { id: 'reading-recovery', title: '大学救赎之道', chapters: [blank('core-build', '核心出装')] },
    { id: 'reading-research', title: '科研篇', collection: '玩家打法合集', chapters: [] },
    { id: 'reading-career', title: '求职篇', collection: '玩家打法合集', chapters: [] },
    { id: 'reading-life', title: '玩家生活', chapters: [] },
  ];
  assert.equal(validateGuide(storeGuideGroups(rows)), true);
  const content = guideContent(storeGuideGroups(rows));
  assert.deepEqual(Object.keys(content.articles), ['overview', 'preface', 'principles', 'core-build']);
  assert.ok(Object.values(content.articles).every(article => article.body === ''));
  const groups = visibleGuideGroups(content.groups);
  assert.deepEqual(groups.map(group => group.title), ['零一玩家论', '大学救赎之道', '科研篇', '求职篇', '玩家生活']);
  const sections = guideCollections(groups);
  assert.deepEqual(sections.map(section => section.title), ['', '玩家打法合集', '']);
  assert.deepEqual(sections[1].groups.map(group => group.title), ['科研篇', '求职篇']);
  const folders = guideFolderTree(groups);
  assert.deepEqual(folders.map(folder => folder.title), ['零一玩家论', '大学救赎之道', '玩家打法合集', '玩家生活']);
  assert.deepEqual(folders[2].folders.map(folder => folder.title), ['科研篇', '求职篇']);
  assert.deepEqual(folders[2].chapters, []);
  assert.equal(content.groups[0].chapters[0].id, 'overview');
  assert.notEqual(validateGuide([{ ...rows[3], collection: {} }]), true);
  assert.notEqual(validateGuide([{ ...rows[3], collection: '字'.repeat(121) }]), true);
});
