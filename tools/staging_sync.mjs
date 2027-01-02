#!/usr/bin/env node
// 推 main 后自动把 staging 分支快进到 main，并核对测试站上线的就是这个提交（11-11，#161 原第 2 项，所有者授权）。
//   背景：测试站 staging.nanbanqiu-preview.pages.dev 对应 staging 分支，不会随 main 自动更新；以前要手动 `git push origin HEAD:refs/heads/staging`，忘了就测到旧版。
//   node tools/staging_sync.mjs [--dry]     要 GH_TOKEN（contents: write）；--dry 只说明会做什么
// 只做「快进」：用 API 更新引用且 force=false，staging 上有 main 里没有的提交（分叉）就不推、让任务变红，永不强推。
// 核对：轮询 /version.json 的 sha 直到等于 main 的提交（最多 10 分钟），对不上就让任务变红（有人收到通知）。
import path from 'node:path'; import fs from 'node:fs'; import { execFileSync } from 'node:child_process'; import { fileURLToPath } from 'node:url';
import { REPO } from './lib/repo.mjs';
export const SITE = 'https://staging.nanbanqiu-preview.pages.dev', WAIT_MS = 10 * 60e3, STEP_MS = 20e3;
// compare(staging...main).status：ahead = main 比 staging 多（可快进）；identical = 一样；behind / diverged = 不能快进
export const decide = status => status === 'ahead' ? 'push' : status === 'identical' ? 'noop' : 'skip';
export const versionOk = (json, sha) => { try { return String(JSON.parse(json).sha || '').startsWith(sha.slice(0, 7)) } catch { return false } };
export const latestPagesCheck = checks => [...(Array.isArray(checks) ? checks : [])]
  .filter(check => check?.name === 'Cloudflare Pages')
  .sort((a, b) => Number(b.id) - Number(a.id))[0] || null;
export const pagesCheckSummary = check => check && ({
  name: check.name, status: check.status, conclusion: check.conclusion,
  details_url: check.details_url || '',
  output: {
    title: String(check.output?.title || '').slice(0, 200),
    summary: String(check.output?.summary || '').slice(0, 1200)
  }
});
export const pagesDeploymentFailure = checks => {
  const check = latestPagesCheck(checks);
  if (check?.status !== 'completed' || check.conclusion !== 'failure') return null;
  return pagesCheckSummary(check);
};

async function main() {
  { const bad = process.argv.slice(2).find(a => !/^--dry$/.test(a)); if (bad !== undefined) { console.error(`❌ 不认识的参数：${bad}（只有 --dry：只说明会做什么）。没有动 staging。`); process.exit(2) } }   // 01-02：认不出就停，不当默认动作往下走；守卫 unit/tool_args
  const dry = process.argv.includes('--dry'), R = REPO;
  const gh = (...a) => execFileSync('gh', ['api', ...a], { encoding: 'utf8', stdio: ['ignore', 'pipe', 'pipe'] }).trim();
  const checksFor = sha => JSON.parse(gh(`repos/${R}/commits/${sha}/check-runs?per_page=100`)).check_runs || [];
  const main = gh(`repos/${R}/git/ref/heads/main`, '--jq', '.object.sha');          // 始终同步到「现在的 main」，不是触发事件那个提交（排队时旧事件不会把 staging 拉回去）
  const status = gh(`repos/${R}/compare/staging...${main}`, '--jq', '.status'), act = decide(status);
  console.log(`main ${main.slice(0, 7)} · staging 相对关系 ${status} → ${act}`);
  if (act === 'skip') { console.log(`::warning::staging 不能快进到 main（${status}）：staging 上有 main 里没有的提交，或已经更新。不强推；需要人看一眼 git log main..staging`); process.exit(1) }   // 变红 = 有人收到通知；静默跳过会让 staging 分叉后一直不同步（独立复核 11-11）
  if (act === 'push' && !dry) gh('-X', 'PATCH', `repos/${R}/git/refs/heads/staging`, '-f', `sha=${main}`, '-F', 'force=false');
  if (dry) return;
  const t0 = Date.now(); let last = '';
  while (Date.now() - t0 < WAIT_MS) {
    try { last = await (await fetch(`${SITE}/version.json?_=${Date.now()}`, { cache: 'no-store' })).text(); if (versionOk(last, main)) { console.log(`✅ 测试站已是 ${main.slice(0, 7)}（${Math.round((Date.now() - t0) / 1e3)} 秒）`); return } } catch { }
    const failed = pagesDeploymentFailure(checksFor(main));
    if (failed) { console.log(`Cloudflare Pages 部署检查失败：${JSON.stringify(failed)}`); process.exit(1) }
    await new Promise(r => setTimeout(r, STEP_MS));
  }
  const latest = latestPagesCheck(checksFor(main));
  console.log(`::error::测试站 10 分钟内没有更新到 ${main.slice(0, 7)}（现在：${last.slice(0, 120)}）`);
  if (latest) console.log(`最新 Cloudflare Pages 检查：${JSON.stringify(pagesCheckSummary(latest))}`);
  else console.log('目标提交没有 Cloudflare Pages 检查记录；请检查 Pages 分支构建触发与 GitHub 集成。');
  process.exit(1);
}
if (process.argv[1] && fs.realpathSync(path.resolve(process.argv[1])) === fs.realpathSync(fileURLToPath(import.meta.url))) main();
