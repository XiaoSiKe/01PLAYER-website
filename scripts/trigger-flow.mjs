import { readFileSync } from 'node:fs';
import { pathToFileURL } from 'node:url';

const repositoryId = 1351584381;
const production = 'https://club.01aiedu.com';
const pause = ms => new Promise(resolve => setTimeout(resolve, ms));

export function validatePush(event, commit) {
  if (event.repository?.id !== repositoryId || event.ref !== 'refs/heads/main'
    || event.deleted || !/^[a-f0-9]{40}$/.test(commit || '') || /^0+$/.test(commit)
    || event.after !== commit) {
    throw new Error('仅允许当前仓库 main 分支的本次推送触发发布。');
  }
}

export async function triggerFlow({ webhook, event, commit, fetchImpl = fetch, wait = pause }) {
  validatePush(event, commit);
  const url = new URL(webhook);
  if (url.protocol !== 'https:' || url.hostname !== 'flow-openapi.aliyun.com'
    || !/^\/scm\/webhook\/[a-zA-Z0-9_-]+$/.test(url.pathname)
    || url.username || url.password || url.search || url.hash || url.port) {
    throw new Error('云效 Webhook 地址无效。');
  }
  let failure;
  for (let attempt = 0; attempt < 3; attempt++) {
    try {
      // Forward the validated push directly over HTTPS. The workflow can retry
      // failed delivery and report whether this exact revision reached production.
      const response = await fetchImpl(url.href, {
        method: 'POST', headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify(event), signal: AbortSignal.timeout(20000),
      });
      const result = await response.json();
      if (response.ok && result.successful === true) return;
      const code = /^\d{1,12}$/.test(String(result.errorCode)) ? result.errorCode : 'unknown';
      failure = new Error(`云效拒绝触发：HTTP ${response.status}，错误码 ${code}。`);
    } catch {
      // Never echo a transport exception: it can contain the secret webhook URL.
      failure = new Error('云效触发请求失败或响应无效。');
    }
    if (attempt < 2) await wait((attempt + 1) * 3000);
  }
  throw failure;
}

export async function waitForProduction({ commit, fetchImpl = fetch, wait = pause, requireRuntime = false, latestCommit }) {
  for (let attempt = 0; attempt < 120; attempt++) {
    if (latestCommit && await latestCommit() !== commit) return false;
    try {
      const response = await fetchImpl(`${production}/version.json`, {
        cache: 'no-store', signal: AbortSignal.timeout(5000),
      });
      const version = await response.json();
      if (response.ok && version.commit === commit && version.source !== 'working-tree-snapshot') {
        if (!requireRuntime) return true;
        const runtime = await fetchImpl(`${production}/api/community/health`, {
          cache: 'no-store', signal: AbortSignal.timeout(5000),
        });
        const health = await runtime.json();
        if (runtime.ok && health.service === '01player-community' && health.demo === false && health.status === 'ok' && health.revision === commit) return true;
      }
    } catch { /* A transient CDN/network error must not stop the next check. */ }
    if (attempt < 119) await wait(5000);
  }
  throw new Error('等待发布超时：官网版本尚未更新为本次提交，请检查云效运行记录。');
}

async function main() {
  if (process.env.CLUB_AUTO_DEPLOY !== '1') {
    console.log('自动发布已暂停；仅执行检查，不触发云效或更改线上版本。');
    return;
  }
  if (process.env.GITHUB_EVENT_NAME !== 'push') throw new Error('发布入口仅接受 push 事件。');
  const webhook = process.env.CLUB_FLOW_WEBHOOK_URL;
  if (!webhook) throw new Error('缺少 GitHub Secret：CLUB_FLOW_WEBHOOK_URL。');
  const event = JSON.parse(readFileSync(process.env.GITHUB_EVENT_PATH, 'utf8'));
  const commit = process.env.GITHUB_SHA;
  validatePush(event, commit);
  if (!/^[A-Za-z0-9_.-]+\/[A-Za-z0-9_.-]+$/.test(event.repository.full_name)) throw Error('仓库名称无效。');
  const latestCommit = async () => {
    const response = await fetch(`https://api.github.com/repos/${event.repository.full_name}/git/ref/heads/main`, {
      headers: { 'User-Agent': '01player-publish', ...(process.env.GITHUB_TOKEN && { Authorization: `Bearer ${process.env.GITHUB_TOKEN}` }) },
      signal: AbortSignal.timeout(10000),
    });
    if (!response.ok) throw Error('无法核对 main 最新提交。');
    return (await response.json()).object.sha;
  };
  const output = async deployed => {
    if (process.env.GITHUB_OUTPUT) {
      const { appendFileSync } = await import('node:fs');
      appendFileSync(process.env.GITHUB_OUTPUT, `deployed=${deployed}\n`);
    }
  };
  if (await latestCommit() !== commit) {
    console.log('该提交已被更新的 main 替代，由后续工作流接续发布。');
    await output(false); return;
  }
  await triggerFlow({ webhook, event, commit });
  console.log(`云效已接受 main 提交 ${commit}，等待自动构建与发布。`);
  const deployed = await waitForProduction({ commit, requireRuntime: true, latestCommit });
  await output(deployed);
  if (!deployed) { console.log('更新的 main 已接续发布。'); return; }
  console.log(`官网与后台发布验收通过：${commit}`);
  if (process.env.GITHUB_STEP_SUMMARY) {
    const { appendFileSync } = await import('node:fs');
    appendFileSync(process.env.GITHUB_STEP_SUMMARY,
      `官网与后台已共同发布 [${commit.slice(0, 7)}](https://github.com/${event.repository.full_name}/commit/${commit})。\n\n[访问官网](${production}/) · [运营后台](${production}/admin)\n`);
  }
}

if (process.argv[1] && import.meta.url === pathToFileURL(process.argv[1]).href) {
  main().catch(error => { console.error(error.message); process.exitCode = 1; });
}
