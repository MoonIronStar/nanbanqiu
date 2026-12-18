// 合并 main 后沿用本机测试戳（#1572 D，tests/lib/stamp.mjs restampMerge）：文件不重叠 + 预演干净 → 沿用；同改 / 动了闸门 / 动了库结构 / 旧戳不是 PR 侧的树 → 不沿用
import fs from 'fs'; import os from 'os'; import path from 'path'; import { spawnSync } from 'child_process'; import { fileURLToPath } from 'url';
import { restampMerge } from '../lib/stamp.mjs';
let pass = 0, fail = 0; const T = (n, ok, x) => { ok ? pass++ : fail++; if (!ok) console.log('FAIL ' + n + (x !== undefined ? ' ' + JSON.stringify(x).slice(0, 400) : '')) };
const ROOT = path.join(path.dirname(fileURLToPath(import.meta.url)), '..', '..');
const env0 = Object.fromEntries(Object.entries(process.env).filter(([k]) => !k.startsWith('GIT_')));
const lines = (first, last) => [first, 2, 3, 4, 5, 6, 7, 8, 9, last].join('\n') + '\n';
// main 比 feat 多一个提交（改 mainFile）；feat 上改 src/a.txt 第一行；stamp = feat 头的树；然后在 feat 上合 origin/main
function scene({ mainFile = 'src/b.txt', stamp = 'p1', dirty = false, merge = true, cli = false, evil = false } = {}) {
  const d = fs.mkdtempSync(path.join(os.tmpdir(), 'restamp_')), w = path.join(d, 'w');
  const env = { ...env0, GIT_CONFIG_GLOBAL: '/dev/null', GIT_CONFIG_NOSYSTEM: '1', GIT_AUTHOR_NAME: 't', GIT_AUTHOR_EMAIL: 't@t', GIT_COMMITTER_NAME: 't', GIT_COMMITTER_EMAIL: 't@t' };
  const git = (...a) => { const r = spawnSync('git', a, { cwd: w, env, encoding: 'utf8' }); if (r.status !== 0) throw new Error('git ' + a.join(' ') + ': ' + r.stderr); return r.stdout.trim() };
  const put = (f, t) => { fs.mkdirSync(path.dirname(path.join(w, f)), { recursive: true }); fs.writeFileSync(path.join(w, f), t) };
  fs.mkdirSync(w); spawnSync('git', ['init', '-q', '--bare', '-b', 'main', path.join(d, 'o.git')], { env });
  git('init', '-q', '-b', 'main'); git('remote', 'add', 'origin', path.join(d, 'o.git'));
  put('tools/merge_drift.sh', fs.readFileSync(path.join(ROOT, 'tools/merge_drift.sh'), 'utf8'));
  put('src/a.txt', lines(1, 10)); put('src/b.txt', 'b\n'); put('schema.sql', 's\n'); put('.github/workflows/tests.yml', 'x\n');
  git('add', '-A'); git('commit', '-qm', 'base'); git('push', '-q', 'origin', 'main');
  git('checkout', '-q', '-b', 'feat'); put('src/a.txt', lines('feat', 10)); git('commit', '-qam', 'feat');
  const p1tree = git('rev-parse', 'HEAD^{tree}'), stampFile = path.join(w, '.git/nbq_changed_ok');
  git('checkout', '-q', 'main'); put(mainFile, mainFile === 'src/a.txt' ? lines(1, 'main') : 'main\n'); git('add', '-A'); git('commit', '-qm', 'main moved'); git('push', '-q', 'origin', 'main'); git('checkout', '-q', 'feat');
  if (stamp === 'p1') fs.writeFileSync(stampFile, p1tree + '\n'); else if (stamp === 'other') fs.writeFileSync(stampFile, 'deadbeef\n');
  if (merge && evil) { git('merge', '-q', '--no-commit', '--no-ff', 'origin/main'); put('evil.js', 'x\n'); git('add', '-A'); git('commit', '-qm', 'merge + 夹带') } else if (merge) git('merge', '-q', '--no-edit', 'origin/main');
  if (dirty) put('src/dirty.txt', 'x\n');
  let r;
  if (cli) { const c = spawnSync('node', [path.join(ROOT, 'tests/lib/stamp.mjs'), 'restamp-merge', w], { encoding: 'utf8', env }); r = { out: c.stdout, status: c.status } }
  else r = restampMerge(w);
  const o = { r, p1tree, newTree: git('rev-parse', 'HEAD^{tree}'), stamp: fs.existsSync(stampFile) ? fs.readFileSync(stampFile, 'utf8').trim() : '' };
  fs.rmSync(d, { recursive: true, force: true }); return o;
}
{ const s = scene(); T('main 改了不重叠的文件、预演干净 → 沿用：戳改记为合并后的树', s.r.ok && s.stamp === s.newTree && s.newTree !== s.p1tree, s) }
{ const s = scene({ mainFile: 'notes.md' }); T('main 只多文档 → 沿用', s.r.ok && s.stamp === s.newTree, s) }
{ const s = scene({ mainFile: 'src/a.txt' }); T('先红后绿：main 和 PR 同改一个文件（语义冲突风险）→ 不沿用，戳仍是旧树', !s.r.ok && s.stamp === s.p1tree && /同改/.test(s.r.why), s) }
for (const f of ['schema.sql', '.github/workflows/tests.yml', 'tools/gate.sh']) { const s = scene({ mainFile: f }); T(`main 动了 ${f}（库结构 / 测试类 CI / 闸门）→ 永远严格，不沿用`, !s.r.ok && s.stamp === s.p1tree && /严格/.test(s.r.why), s) }
{ const s = scene({ stamp: 'other' }); T('旧戳不是 PR 侧（第一父）的树 → 不沿用，不伪造戳', !s.r.ok && s.stamp === 'deadbeef' && /第一父/.test(s.r.why), s) }
{ const s = scene({ stamp: 'none' }); T('本来没有戳 → 不凭空盖戳', !s.r.ok && s.stamp === '', s) }
{ const s = scene({ merge: false }); T('HEAD 不是合并提交 → 不沿用', !s.r.ok && /不是合并提交/.test(s.r.why) && s.stamp === s.p1tree, s) }
{ const s = scene({ dirty: true }); T('工作区不干净 → 不沿用', !s.r.ok && /不干净/.test(s.r.why) && s.stamp === s.p1tree, s) }
{ const s = scene({ evil: true }); T('独立复核反例：合并提交夹带了没测过的文件 → 不沿用，戳仍是旧树', !s.r.ok && /夹带/.test(s.r.why) && s.stamp === s.p1tree, s) }
{ const s = scene({ cli: true }); T('命令行 restamp-merge：沿用时打印说明、退出 0', s.r.status === 0 && /沿用本机测试戳/.test(s.r.out) && s.stamp === s.newTree, s) }
{ const s = scene({ mainFile: 'src/a.txt', cli: true }); T('命令行：不沿用时只提示作废、退出 0（不拦合并流程）', s.r.status === 0 && /测试戳作废/.test(s.r.out) && s.stamp === s.p1tree, s) }
console.log(`\nrestamp_merge: ${pass} passed, ${fail} failed`); process.exit(fail ? 1 : 0);
