import { spawn } from 'node:child_process';
import { fileURLToPath } from 'node:url';
import { resolve, join } from 'node:path';
import { existsSync } from 'node:fs';
import { loadEnv } from 'vite';
const root = fileURLToPath(new URL('../', import.meta.url));
const settings = { ...loadEnv('development', root, ''), ...process.env };
const cms = join(root, 'cms');
const sitePort = Number(settings.CLUB_PREVIEW_PORT || 5173);
const adminPort = Number(settings.CLUB_ADMIN_PORT || 4317);
const vite = join(root, 'node_modules/vite/bin/vite.js');
const next = join(cms, 'node_modules/next/dist/bin/next');
if (!existsSync(vite) || !existsSync(next))
  throw Error('先在官网目录运行 npm ci 和 npm ci --prefix cms。');
const env = {
  ...settings,
  CLUB_CMS_DATA: resolve(settings.CLUB_CMS_DATA || join(root, '.local/operations')),
  CMS_INTERNAL_ORIGIN: 'http://127.0.0.1:' + adminPort,
  COMMUNITY_INTERNAL_ORIGIN: 'http://127.0.0.1:' + sitePort,
};
if (env.PLAYER_ORIGIN) {
  const response = await fetch(new URL('/api/community/health', env.PLAYER_ORIGIN), {
    signal: AbortSignal.timeout(5000), redirect: 'error',
  });
  const health = await response.json();
  if (!response.ok || health.service !== '01player-community' || health.status !== 'ok')
    throw Error('共用账号服务未就绪，请先启动 PLAYER_ORIGIN 指定的 Shadow。');
  console.log('官网与 Shadow 共用账号服务：' + new URL(env.PLAYER_ORIGIN).origin);
}
const children = [];
let closing = false;
function stop(code) {
  if (closing) return;
  closing = true;
  process.exitCode = code;
  for (const child of children) if (child.exitCode === null) child.kill('SIGTERM');
}
function start(cwd, args) {
  const child = spawn(process.execPath, args, { cwd, env, stdio: 'inherit' });
  children.push(child);
  child.once('error', (err) => {
    console.error(err.message);
    stop(1);
  });
  child.once('exit', (code, signal) => {
    if (!closing) stop(code ?? (signal ? 1 : 0));
  });
}
process.on('SIGINT', () => stop(0));
process.on('SIGTERM', () => stop(0));
start(root, [vite, '--host', '127.0.0.1', '--port', String(sitePort), '--strictPort']);
start(cms, [next, 'dev', '--webpack', '-H', '127.0.0.1', '-p', String(adminPort)]);
