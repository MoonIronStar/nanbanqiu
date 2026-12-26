#!/usr/bin/env node
// ci-ok（ADR 0038 §2 必过检查 1，阶段 1：先只记录、不设必过）：把一个 PR 头提交上 tests-fast / tests 的结论汇总成一个提交状态。
//   node tools/lib/ci_ok.mjs <PR号>          打印结论
//   node tools/lib/ci_ok.mjs <PR号> --post   同时写 commit status「ci-ok」（要 statuses: write）
// 为什么是状态而不是 needs 汇总作业：两套测试在两个工作流里、各带 paths 过滤，跨不了 needs；在作业里干等又占并发。
// 所以由 .github/workflows/pr-checklist.yml 在 PR 事件和两套测试跑完时各判一次。判不出来一律不是 success。
import { execFileSync } from 'node:child_process'; import fs from 'node:fs'; import path from 'node:path'; import { fileURLToPath } from 'node:url';
import { REPO } from './repo.mjs';
import { isDocsOnly } from '../merge_gate.mjs';
export const WORKFLOWS = ['tests-fast', 'tests'];
const NOT_RUN = /visual-baseline|未测：草稿/;

// runs = GitHub actions/runs 的元素（同一提交）。返回 { state: success|pending|failure, why }
export function verdict({ draft, files, runs }) {
  if (draft) return { state: 'failure', why: '草稿：还没测' };
  if (!files.length) return { state: 'failure', why: '读不到改动文件' };
  if (isDocsOnly(files)) return { state: 'success', why: '只改文档 / 图片，不需要测试' };
  const wait = [], red = [];
  for (const w of WORKFLOWS) {
    const x = runs.filter(r => r.path === `.github/workflows/${w}.yml` && !NOT_RUN.test(r.display_title || ''))
      .sort((a, b) => a.created_at < b.created_at ? 1 : -1)[0];
    if (!x) wait.push(`${w} 还没有运行记录`);
    else if (x.status !== 'completed') wait.push(`${w} 进行中`);
    else if (x.conclusion !== 'success') red.push(`${w} ${x.conclusion}`);   // 取消、跳过、超时都算红
  }
  if (red.length) return { state: 'failure', why: red.join('；') };
  return wait.length ? { state: 'pending', why: wait.join('；') } : { state: 'success', why: 'tests-fast 和 tests 通过' };
}

// 写提交状态；和现有最新一条相同就不写（每个提交每个 context 有条数上限）
export function postStatus(sha, context, state, why, gh = ghApi) {
  const description = String(why).replace(/\s+/g, ' ').slice(0, 140);
  const last = JSON.parse(gh(`repos/${REPO}/commits/${sha}/statuses?per_page=100`)).find(s => s.context === context);
  if (last && last.state === state && last.description === description) return false;
  gh(`repos/${REPO}/statuses/${sha}`, '-f', `state=${state}`, '-f', `context=${context}`, '-f', `description=${description}`);
  return true;
}
const ghApi = (...a) => execFileSync('gh', ['api', ...a], { encoding: 'utf8', maxBuffer: 1 << 26 });

if (process.argv[1] && fs.realpathSync(path.resolve(process.argv[1])) === fs.realpathSync(fileURLToPath(import.meta.url))) {
  const N = process.argv[2];
  if (!/^\d+$/.test(N || '')) { console.error('用法：node tools/lib/ci_ok.mjs <PR号> [--post]'); process.exit(2) }
  const pr = JSON.parse(ghApi(`repos/${REPO}/pulls/${N}`));
  const files = [];
  for (let p = 1; p <= 30; p++) { const a = JSON.parse(ghApi(`repos/${REPO}/pulls/${N}/files?per_page=100&page=${p}`)); files.push(...a.flatMap(f => [f.filename, f.previous_filename].filter(Boolean))); if (a.length < 100) break }
  const runs = JSON.parse(ghApi(`repos/${REPO}/actions/runs?head_sha=${pr.head.sha}&per_page=100`)).workflow_runs;
  const v = verdict({ draft: pr.draft, files, runs });
  console.log(`ci-ok PR #${N} @${pr.head.sha.slice(0, 7)}：${v.state} — ${v.why}`);
  if (process.argv.includes('--post')) postStatus(pr.head.sha, 'ci-ok', v.state, v.why);
}
