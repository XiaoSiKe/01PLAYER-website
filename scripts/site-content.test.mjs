import assert from 'node:assert/strict';
import { createServer } from 'node:http';
import { mkdtemp, rename, rm, writeFile } from 'node:fs/promises';
import { tmpdir } from 'node:os';
import { join } from 'node:path';
import test from 'node:test';
import { serveSiteContent } from '../server/site-content.mjs';

test('官网栏目与攻略读取同一次发布，支持条件请求和原子替换', async t => {
  const dir = await mkdtemp(join(tmpdir(), '01player-editorial-'));
  t.after(() => rm(dir, { recursive: true, force: true }));
  const prior = process.env.CLUB_CMS_DATA;
  process.env.CLUB_CMS_DATA = dir;
  t.after(() => {
    if (prior === undefined) delete process.env.CLUB_CMS_DATA;
    else process.env.CLUB_CMS_DATA = prior;
  });
  const server = createServer((req, res) => serveSiteContent(req, res, () => res.writeHead(404).end()));
  await new Promise(resolve => server.listen(0, '127.0.0.1', resolve));
  t.after(() => new Promise(resolve => server.close(resolve)));
  const get = (file, options) => fetch('http://127.0.0.1:' + server.address().port + '/site-content/' + file, options);
  const publish = async title => {
    const content = { sections: { earthGuide: { version: 2, groups: [
      { id: 'reading-campus', title, chapters: [] },
    ] } } };
    await writeFile(join(dir, 'publish.tmp'), JSON.stringify(content));
    await rename(join(dir, 'publish.tmp'), join(dir, 'manifest.json'));
    return content;
  };

  assert.deepEqual(await (await get('manifest.json')).json(), {});
  const first = await publish('甲');
  const manifest = await get('manifest.json?preview=0');
  assert.deepEqual(await manifest.json(), first);
  const guide = await get('earth-guide.json');
  assert.equal((await guide.json()).groups[0].title, '甲');
  for (const [file, response] of [['manifest.json', manifest], ['earth-guide.json', guide]]) {
    const weakTag = 'W/' + response.headers.get('etag');
    const cached = await get(file, { headers: { 'If-None-Match': weakTag } });
    assert.equal(cached.status, 304);
    assert.equal(await cached.text(), '');
    const head = await get(file, { method: 'HEAD' });
    assert.equal(head.headers.get('etag'), response.headers.get('etag'));
    assert.equal(await head.text(), '');
    const post = await get(file, { method: 'POST' });
    assert.equal(post.status, 405);
    assert.equal(post.headers.get('allow'), 'GET, HEAD');
  }
  await publish('乙');
  const refreshed = await get('earth-guide.json', { headers: { 'If-None-Match': guide.headers.get('etag') } });
  assert.equal(refreshed.status, 200);
  assert.equal((await refreshed.json()).groups[0].title, '乙');
  assert.equal((await get('other.json')).status, 404);
});
