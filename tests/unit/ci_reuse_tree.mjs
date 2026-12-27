// CI 按内容复用（ADR 0010）：用假的 gh 验证——提交号相同命中 / 提交号不同但 tree 相同命中 / tree 不同不命中。不碰 GitHub。
import fs from 'fs'; import os from 'os'; import path from 'path'; import { spawnSync } from 'child_process'; import { fileURLToPath } from 'url';
const ROOT = path.join(path.dirname(fileURLToPath(import.meta.url)), '..', '..');
let pass = 0, fail = 0; const T = (n, ok, x) => { ok ? pass++ : fail++; console.log((ok ? 'PASS ' : 'FAIL ') + n + (!ok && x !== undefined ? ' ' + JSON.stringify(x).slice(0, 300) : '')) };
const d = fs.mkdtempSync(path.join(os.tmpdir(), 'nbq-reuse-')); fs.mkdirSync(path.join(d, 'bin'));
// 假 gh：runs?head_sha=X → 只有 PRSHA 有成功运行 99；commits/SHA → tree；commits/SHA/pulls → [PRSHA]
fs.writeFileSync(path.join(d, 'bin', 'gh'), `#!/usr/bin/env bash
u="$2"
case "$u" in
  *"actions/runs?head_sha=HEADSHA&event=pull_request"*) [ -n "$HEAD_GREEN" ] && echo 77; exit 0;;
  *"/commits/SQUASH/pulls"*) echo HEADSHA; exit 0;;
  *"/commits/SQUASH"*) echo tree-squash; exit 0;;
  *"/commits/HEADSHA"*) echo tree-head; exit 0;;
  *"actions/runs?head_sha=PRSHA"*) echo 99;;
  *"actions/runs?head_sha="*) echo "";;
  *"/commits/MAINSHA/pulls"*) echo PRSHA;;
  *"/commits/MAINSHA"*) echo "tree-$TREE_MAIN";;
  *"/commits/PRSHA"*) echo "tree-same";;
esac
`, { mode: 0o755 });
const run = (sha, treeMain) => { const out = path.join(d, 'out'); fs.writeFileSync(out, ''); spawnSync('bash', [path.join(ROOT, 'tools/ci_reuse.sh'), 'tests-fast', sha], { env: { ...process.env, PATH: path.join(d, 'bin') + ':' + process.env.PATH, GITHUB_REPOSITORY: 'o/r', GITHUB_OUTPUT: out, GITHUB_STEP_SUMMARY: path.join(d, 'sum'), GITHUB_RUN_ID: '1', TREE_MAIN: treeMain }, encoding: 'utf8' }); return fs.readFileSync(out, 'utf8').trim() };
T('同一提交号：命中', run('PRSHA', 'same') === 'hit=1');
T('提交号不同、内容（tree）相同：命中', run('MAINSHA', 'same') === 'hit=1');
T('提交号不同、内容不同：不命中（重跑）', run('MAINSHA', 'other') === 'hit=0');
// 12-05（#522）：压缩合并、内容和测过的不同——只有 main 上的 tests 认「PR 头提交已绿」
const sq = (wf, green, ref = 'refs/heads/main') => { const out = path.join(d, 'out'); fs.writeFileSync(out, ''); spawnSync('bash', [path.join(ROOT, 'tools/ci_reuse.sh'), wf, 'SQUASH'], { env: { ...process.env, PATH: path.join(d, 'bin') + ':' + process.env.PATH, GITHUB_REPOSITORY: 'o/r', GITHUB_OUTPUT: out, GITHUB_STEP_SUMMARY: path.join(d, 'sum'), GITHUB_RUN_ID: '1', GITHUB_REF: ref, NBQ_PR_GREEN: '', HEAD_GREEN: green }, encoding: 'utf8' }); return fs.readFileSync(out, 'utf8').trim() };
T('main 上 tests：PR 头提交绿 → 命中', sq('tests', '1') === 'hit=1');
T('main 上 tests：PR 头提交查不到绿色运行 → 照常测', sq('tests', '') === 'hit=0');
T('tests-fast 不走 PR 头提交这条', sq('tests-fast', '1') === 'hit=0');
T('非 main 分支不走这条', sq('tests', '1', 'refs/heads/staging-env') === 'hit=0');
// gate.sh：运行成功但没开分片时不能默认当通过
{ const gate = fs.readFileSync(path.join(ROOT, 'tools/gate.sh'), 'utf8'); T('gate.sh：tests 没开分片要经 ci_reuse 核对到绿色运行，否则 ❌', /! shards_ran "\$ID"/.test(gate) && /ci_reuse\.sh" tests/.test(gate) && /查不到可复用的绿色运行/.test(gate)); }
// ADR 0038 阶段 2 预备：队列里的运行也算数（队列 squash 合入后 main 的提交号就是队列测过的那个），两套测试都挂 merge_group
{ const rd = f => fs.readFileSync(path.join(ROOT, f), 'utf8'), ev = rd('tools/ci_reuse.sh').match(/EV='[^']*'/g) || [];
  T('ci_reuse 两种口径都认 merge_group', ev.length === 2 && ev.every(x => x.includes('"merge_group"')), ev);
  T('tests / tests-fast 都监听 merge_group', ['tests', 'tests-fast'].every(w => /^  merge_group:/m.test(rd(`.github/workflows/${w}.yml`)))); }
fs.rmSync(d, { recursive: true, force: true });
console.log(`${pass} passed, ${fail} failed`); process.exit(fail ? 1 : 0);
