import assert from 'node:assert/strict';
import { createServer } from 'node:http';
import { once } from 'node:events';
import { existsSync } from 'node:fs';
import { mkdtemp, rm } from 'node:fs/promises';
import { tmpdir } from 'node:os';
import { join } from 'node:path';
import { fileURLToPath, pathToFileURL } from 'node:url';
import test from 'node:test';
import { createServer as createViteServer } from 'vite';
import { createCommunityApi } from '../server/community-api.mjs';

test('官网与独立账号服务共用注册、登录、改密和会话撤销，不创建第二份账号库', async t => {
  const temp = await mkdtemp(join(tmpdir(), '01player-shared-accounts-'));
  const dataFile = join(temp, 'shared.json');
  let api, authority, site;
  const previous = { PLAYER_ORIGIN: process.env.PLAYER_ORIGIN, COMMUNITY_DATA_FILE: process.env.COMMUNITY_DATA_FILE };
  t.after(async () => {
    await site?.close();
    if (authority?.listening) await stopAuthority();
    for (const [key, value] of Object.entries(previous)) {
      if (value === undefined) delete process.env[key]; else process.env[key] = value;
    }
    await rm(temp, { recursive: true, force: true });
  });
  async function startAuthority(port = 0) {
    if (process.env.SHADOW_PROJECT) {
      const { createSuite } = await import(pathToFileURL(join(process.env.SHADOW_PROJECT, 'server/api.mjs')));
      const suite = createSuite({ env: { PLAYER_DATA_DIR: join(temp, 'shadow'),
        COMMUNITY_ADMIN_EMAIL: 'owner@example.test', COMMUNITY_ADMIN_PASSWORD: 'Owner-shared-2026!' } });
      api = (req, res) => suite.handle(req, res, () => { res.writeHead(404); res.end(); });
      api.close = suite.close;
    } else {
      api = createCommunityApi({ dataFile, demo: false,
        adminEmail: 'owner@example.test', adminPassword: 'Owner-shared-2026!' });
    }
    authority = createServer(api);
    authority.listen(port, '127.0.0.1');
    await once(authority, 'listening');
    return 'http://127.0.0.1:' + authority.address().port;
  }
  async function stopAuthority() {
    authority.closeAllConnections();
    await new Promise((resolve, reject) => authority.close(error => error ? reject(error) : resolve()));
    await api.close();
  }
  const shadow = await startAuthority();
  process.env.PLAYER_ORIGIN = shadow;
  process.env.COMMUNITY_DATA_FILE = join(temp, 'must-not-exist.json');
  site = await createViteServer({
    root: fileURLToPath(new URL('../', import.meta.url)),
    configFile: fileURLToPath(new URL('../vite.config.js', import.meta.url)),
    server: { host: '127.0.0.1', port: 0, strictPort: false, watch: null },
    logLevel: 'silent',
  });
  await site.listen();
  const website = 'http://127.0.0.1:' + site.httpServer.address().port;
  async function request(origin, path, { body, cookie, status = 200, headers = {} } = {}) {
    const response = await fetch(origin + '/api/community/' + path, {
      method: body ? 'POST' : 'GET',
      headers: { origin, ...(body && { 'content-type': 'application/json', 'x-community-request': '1' }),
        ...(cookie && { cookie }), ...headers },
      body: body && JSON.stringify(body), signal: AbortSignal.timeout(10000),
    });
    const data = await response.json();
    assert.equal(response.status, status, path + ': ' + (data.error || ''));
    return { data, cookie: response.headers.getSetCookie()[0]?.split(';')[0] };
  }
  const email = 'shared-player@example.test';
  const original = 'Original-shared-2026!';
  const changed = 'Changed-from-shadow-2026!';
  const final = 'Changed-from-website-2026!';
  const registered = await request(website, 'register', { body: { email, password: original, name: '共用账号验收' } });
  const loggedIn = await request(shadow, 'login', { body: { email, password: original } });
  assert.equal(registered.data.user.id, loggedIn.data.user.id);
  assert.equal((await request(shadow, 'session', { cookie: registered.cookie })).data.user.id, registered.data.user.id);
  assert.equal((await request(website, 'session', { cookie: loggedIn.cookie })).data.user.id, registered.data.user.id);
  await request(shadow, 'account/password', { cookie: loggedIn.cookie,
    body: { currentPassword: original, newPassword: changed } });
  assert.equal((await request(website, 'session', { cookie: registered.cookie })).data.user, null);
  await request(website, 'login', { status: 401, body: { email, password: original } });
  const secondLogin = await request(website, 'login', { body: { email, password: changed } });
  const otherSession = await request(shadow, 'login', { body: { email, password: changed } });
  await request(website, 'account/password', { cookie: secondLogin.cookie,
    body: { currentPassword: changed, newPassword: final } });
  assert.equal((await request(shadow, 'session', { cookie: otherSession.cookie })).data.user, null);
  await request(shadow, 'login', { status: 401, body: { email, password: changed } });
  await request(shadow, 'login', { body: { email, password: final } });
  await request(website, 'register', { status: 409, body: { email, password: final, name: '重复注册' } });
  const fromShadow = await request(shadow, 'register', { body: {
    email: 'shadow-first@example.test', password: original, name: 'Shadow 注册验收',
  } });
  assert.equal((await request(website, 'login', { body: { email: 'shadow-first@example.test', password: original } })).data.user.id, fromShadow.data.user.id);
  await request(website, 'login', { status: 403, body: { email, password: final }, headers: { origin: 'https://foreign.example' } });
  const port = authority.address().port;
  await stopAuthority();
  const unavailable = await fetch(website + '/api/community/session');
  assert.ok(unavailable.status >= 500);
  await unavailable.body?.cancel();
  assert.equal(existsSync(process.env.COMMUNITY_DATA_FILE), false);
  await startAuthority(port);
  assert.equal((await request(website, 'login', { body: { email, password: final } })).data.user.id, registered.data.user.id);
});
