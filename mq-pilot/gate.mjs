// 阶段 0 试验版 nbq-gate：描述核对用真的 tools/pr_body_check.mjs；复核 / 迁移 / 暂停用描述里的模拟标记（不碰正式开关和库）。
// 脚本从基线分支检出，不用 PR 里的版本。
import { execFileSync, spawnSync } from 'node:child_process';
const repo = process.env.GITHUB_REPOSITORY, n = process.env.PR || /\/pr-(\d+)-/.exec(process.env.HEAD_REF || '')?.[1];
if (!n) { console.log('✅ 不是 PR / 队列事件，跳过'); process.exit(0); }
const pr = JSON.parse(execFileSync('gh', ['api', `repos/${repo}/pulls/${n}`], { encoding: 'utf8' }));
const bad = [];
for (const [mark, why] of [['no-review', '缺独立复核'], ['no-migration', '迁移没跑'], ['hold', '发布暂停开着']])
  if ((pr.body || '').includes(`mq-sim:${mark}`)) bad.push(`${why}（模拟）`);
if (spawnSync('node', ['tools/pr_body_check.mjs', n], { stdio: 'inherit' }).status !== 0) bad.push('描述核对没过');
console.log(bad.length ? `❌ nbq-gate PR #${n}：${bad.join('；')}` : `✅ nbq-gate PR #${n}`);
process.exit(bad.length ? 1 : 0);
