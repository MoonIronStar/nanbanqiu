// 测试分片守卫（11-11）：run_all --shard=i/n 把测试分给 n 台机器并行跑。分错了 = 悄悄少测，所以程序盯着：
//   ① 各份合起来正好是不分片的全部，互不重复（任何 n、任何档位）
//   ② 分得均衡（最大一份不比平均多出超过一个最大的单项）；同样的输入每次分法一样（每台机器各自算，必须得到同一结果）
//   ③ 非法的 --shard 一律退出码 2，不会静默当成「跑全部」或「一项都不跑」
//   ④ test_weights.json 里登记的名字都还存在（改名后登记会悄悄失效，按默认值分）
//   ⑤ tests.yml 里 matrix 的分片列表自洽：每个列表是 1/n … n/n 完整的一组（漏一份 = 那一份的测试永远没人跑）
//   ⑥ tests/frontend 下没登记的 .js 自动加入（run_all），已登记的不重复
//   ⑦ --only / --grep 匹配 0 项要报错（#1022）
import fs from 'fs'; import os from 'os'; import path from 'path'; import { spawnSync } from 'child_process'; import { fileURLToPath } from 'url';
import { cleanGitEnv } from '../lib/git_env.mjs';
const HERE = path.dirname(fileURLToPath(import.meta.url)), ROOT = path.join(HERE, '..', '..');
let pass = 0, fail = 0; const T = (n, ok, x) => { ok ? pass++ : fail++; console.log((ok ? '  ✓ ' : 'FAIL ') + n + (ok || x === undefined ? '' : ' ' + JSON.stringify(x).slice(0, 500))) };
const list = (...a) => spawnSync('node', [path.join(ROOT, 'tests', 'run_all.mjs'), '--list', ...a], { encoding: 'utf8', env: { ...process.env, NBQ_DIR: ROOT } });
const ids = r => r.stdout.split('\n').filter(l => l && !l.startsWith('--')).map(l => l.trim().split(/\s+/).slice(1).join(' '));
const W = JSON.parse(fs.readFileSync(path.join(ROOT, 'tests', 'spec', 'test_weights.json'), 'utf8')).seconds, w = id => W[id] ?? 15;

const CONFIGS = { 'CI 快速档（浏览器）': ['--quick', '--fast', '--skip=static,unit,schema,pg'], '完整档': [], '快速档全部': ['--quick', '--fast'] };
for (const [name, base] of Object.entries(CONFIGS)) {
  const all = ids(list(...base));
  T(`${name}：不分片能列出测试`, all.length > 10, all.length);
  for (const n of [1, 2, 3, 4, 7]) {
    const parts = Array.from({ length: n }, (_, k) => ids(list(...base, `--shard=${k + 1}/${n}`)));
    const flat = parts.flat();
    T(`${name} ${n} 份：合起来 = 全部、互不重复`, flat.length === all.length && new Set(flat).size === flat.length && all.every(id => flat.includes(id)),
      { 全部: all.length, 合计: flat.length, 去重: new Set(flat).size, 漏: all.filter(id => !flat.includes(id)).slice(0, 5) });
    const sums = parts.map(p => p.reduce((s, id) => s + w(id), 0)), avg = sums.reduce((a, b) => a + b, 0) / n, maxItem = Math.max(...all.map(w));
    T(`${name} ${n} 份：均衡（最大一份 ≤ 平均 + 最大单项）`, Math.max(...sums) <= avg + maxItem + 1e-9, { sums, avg, maxItem });
  }
  T(`${name}：同样的输入分法一样`, JSON.stringify(ids(list(...base, '--shard=2/3'))) === JSON.stringify(ids(list(...base, '--shard=2/3'))));
}
for (const bad of ['0/3', '4/3', '1/0', 'abc', '1/', '/3', '-1/3', '1.5/3', '2']) { const r = list('--quick', `--shard=${bad}`); T(`非法 --shard=${bad} → 退出码 2`, r.status === 2, { status: r.status }) }

const known = new Set(ids(list()));   // 完整档的全部名字
T('test_weights.json 登记的名字都存在', Object.keys(W).every(id => known.has(id)), Object.keys(W).filter(id => !known.has(id)));

// ⑥ 页面测试自动发现（11-11，#172 第 5 项）：tests/frontend 下新加的 .js 不用登记也会跑；已登记的不会再加一遍
const all0 = ids(list()); T('完整档没有重名的项（已登记的页面测试没被自动发现再加一遍）', new Set(all0).size === all0.length, all0.filter((id, i) => all0.indexOf(id) !== i));
{ const tmp = fs.mkdtempSync(path.join(os.tmpdir(), 'nbq-autodisc-')), src = path.join(ROOT, 'tests');
  try {
    fs.cpSync(src, path.join(tmp, 'tests'), { recursive: true, filter: s => !/[\\/](reports|node_modules)$/.test(s) });
    fs.writeFileSync(path.join(tmp, 'tests', 'frontend', 'zz_probe.js'), 'console.log("zz_probe: 1 passed, 0 failed")\n');
    const r = spawnSync('node', [path.join(tmp, 'tests', 'run_all.mjs'), '--list', '--quick'], { encoding: 'utf8', env: { ...process.env, NBQ_DIR: ROOT } });
    const got = ids(r), base = ids(list('--quick'));
    T('新加 tests/frontend/zz_probe.js、不改 run_all → 自动出现在快速档', got.includes('frontend/zz_probe') && got.length === base.length + 1, { status: r.status, 多: got.filter(id => !base.includes(id)), err: r.stderr.slice(0, 300) });
    // 12-09（#1166 第 2 条）：tests/pg 同样自动收录；夹具名单（PG_HELPERS）里的不跑
    fs.writeFileSync(path.join(tmp, 'tests', 'pg', 'zz_probe.mjs'), 'console.log("zz_probe: 1 通过, 0 失败")\n');
    const g2 = ids(spawnSync('node', [path.join(tmp, 'tests', 'run_all.mjs'), '--list'], { encoding: 'utf8', env: { ...process.env, NBQ_DIR: ROOT } }));
    T('新加 tests/pg/zz_probe.mjs、不改 run_all → 自动出现在完整档', g2.includes('pg/zz_probe') && g2.length === all0.length + 2, g2.filter(id => !all0.includes(id)));
  } finally { fs.rmSync(tmp, { recursive: true, force: true }) } }
// 孤儿测试（#1166 第 2 条，#1140 写了没跑）：tests/pg、tests/unit 下每个 .mjs 都有一项在跑，或在夹具名单里（名单里的文件必须存在）；tests/unit 只放 .mjs
{ const src = fs.readFileSync(path.join(ROOT, 'tests', 'run_all.mjs'), 'utf8'), helpers = JSON.parse((src.match(/const PG_HELPERS = (\[[^\]]*\])/) || [, '[]'])[1].replace(/'/g, '"'));
  const full = new Set(ids(list()).map(id => id.replace(/@.*/, ''))), files = d => fs.readdirSync(path.join(ROOT, 'tests', d));
  const orphan = ['pg', 'unit'].flatMap(d => files(d).filter(f => f.endsWith('.mjs') && !(d === 'pg' && helpers.includes(f.slice(0, -4)))).filter(f => !full.has(`${d}/${f.slice(0, -4)}`)).map(f => `${d}/${f}`));
  T('tests/pg、tests/unit 下没有孤儿测试（没登记也没自动收录 → 从没在 CI 跑过）', orphan.length === 0, orphan);
  T('夹具名单 PG_HELPERS 非空且每个文件都在', helpers.length > 0 && helpers.every(h => fs.existsSync(path.join(ROOT, 'tests', 'pg', h + '.mjs'))), helpers);
  T('tests/unit 只放 .mjs（别的扩展名不会被收录）', files('unit').every(f => f.endsWith('.mjs')), files('unit').filter(f => !f.endsWith('.mjs'))); }

// ⑦ --list 输出稳定（11-12）：原来打印完立刻 process.exit，输出走管道时偶尔被截断（约 4%/次只列出前 171 / 183 项，退出码 0 无报错）。概率性守卫：连续 25 次必须逐字一致。
{ const first = list().stdout, bad = Array.from({ length: 25 }, () => list().stdout).filter(o => o !== first).length;
  T('连续 25 次 --list 输出逐字一致（没被截断）', bad === 0 && first.trim().split('\n').length > 100, { 不一致次数: bad, 行数: first.trim().split('\n').length }) }

const wf = fs.readFileSync(path.join(ROOT, '.github', 'workflows', 'tests.yml'), 'utf8');
const lists = [...wf.matchAll(/'(\[(?:"\d+\/\d+"(?:,\s*)?)+\])'/g)].map(m => JSON.parse(m[1]));
T('tests.yml 里有 matrix 分片列表', lists.length >= 1, lists.length);
for (const l of lists) {
  const n = +l[0].split('/')[1];
  T(`tests.yml 分片列表 ${JSON.stringify(l)} 是完整的一组 1/${n}…${n}/${n}`, l.length === n && l.every((s, k) => s === `${k + 1}/${n}`), l);
}
// ⑧ 12-17：云端代跑（local-tests.yml）= --changed + --shard。先选后分，各份合起来必须等于不分片选出的全部；工作流的分片列表要完整
{ const lt = fs.readFileSync(path.join(ROOT, '.github', 'workflows', 'local-tests.yml'), 'utf8');
  const m = lt.match(/'(\[(?:"\d+\/\d+",)+"\d+\/\d+"\])'/), l = m ? JSON.parse(m[1]) : [];
  T('local-tests.yml 完整代跑的分片列表是 1/n…n/n', l.length > 1 && l.every((x, k) => x === `${k + 1}/${l.length}`), l);
  T('local-tests.yml 完整代跑带 --changed=origin/main 和 --shard', /run_all\.mjs --changed=origin\/main --shard="\$SHARD"/.test(lt));
  T('local-tests.yml 各分片钉在同一个 main 提交上', /needs: baseline/.test(lt) && /BASE_SHA: \$\{\{ needs\.baseline\.outputs\.sha \}\}/.test(lt) && /update-ref refs\/remotes\/origin\/main "\$BASE_SHA"/.test(lt));
  const repo = fs.mkdtempSync(path.join(os.tmpdir(), 'nbq-chg-')), env = { ...cleanGitEnv(), GIT_AUTHOR_NAME: 't', GIT_AUTHOR_EMAIL: 't@t', GIT_COMMITTER_NAME: 't', GIT_COMMITTER_EMAIL: 't@t' };
  const git = (...a) => spawnSync('git', a, { cwd: repo, env, encoding: 'utf8' });
  const commit = f => { fs.mkdirSync(path.dirname(path.join(repo, f)), { recursive: true }); fs.writeFileSync(path.join(repo, f), f); git('add', '-A'); git('commit', '-qm', f) };
  try {
    git('init', '-q'); commit('README.md');
    for (const [name, f] of [['按改动挑', 'src/admin/x.js'], ['改了公共库选整个快速档', 'tests/lib/x.mjs']]) {
      commit(f);
      const run = (...a) => ids(spawnSync('node', [path.join(ROOT, 'tests', 'run_all.mjs'), '--list', '--changed=HEAD~1', ...a], { encoding: 'utf8', env: { ...env, NBQ_DIR: repo } }));
      const all = run(), flat = l.flatMap(x => run(`--shard=${x}`));
      T(`--changed（${name}）分片合起来 = 全部、互不重复`, all.length > 3 && flat.length === all.length && new Set(flat).size === all.length && all.every(id => flat.includes(id)), { 全部: all.length, 合计: flat.length });
    }
  } finally { fs.rmSync(repo, { recursive: true, force: true }) } }
// ⑦ #1022：--only / --grep 一项都配不上 → 非零退出并列出组名；配得上的照常
for (const bad of [['--only=real_chat'], ['--grep=zz_no_such_test'], ['--only=static', '--grep=zz_no_such_test']]) {
  const r = list(...bad);
  T(`过滤匹配 0 项 ${bad.join(' ')} → 退出码 2，列出组名`, r.status === 2 && /匹配 0 项/.test(r.stderr) && /frontend/.test(r.stderr), { status: r.status, err: r.stderr.slice(0, 200) });
}
{ const r = list('--only=static'); T('过滤配得上时照常退出 0', r.status === 0 && ids(r).length > 0, r.status) }
console.log(`\nshard: ${pass} passed, ${fail} failed`); process.exit(fail ? 1 : 0);
