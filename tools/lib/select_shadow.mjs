// 选测影子对照（#2210，ADR 0038 第 3 阶段的前置）：PR 照跑全量，这里只离线算「按选测会跑哪些、全量测红的项选测抓不抓得到、能省多少」。只读数据，不改任何闸门。
//   用法：周报自带一节；单独看：node tools/weekly_metrics.mjs --shadow [--days=14]（约一分钟）
// 口径：只看 PR 上的 tests 运行（成功 / 失败；草稿、取消的不算，只改海报 / 文档 / 单测的不开浏览器分片，也不算）。
//   改动文件取 PR 现在的清单，选测规则取现在的 main，和当时的提交可能略有出入；重跑变绿的运行看不到第一次的红。
//   用时按 tests/spec/test_weights.json 估（没登记的 15 秒）；选测时按函数名多挑的回归测试没算进去。
import fs from 'fs'; import path from 'path'; import { execFileSync } from 'child_process'; import { fileURLToPath } from 'url';
import { selectByChanged, matches } from '../../tests/lib/select.mjs'; import { adminLite } from './admin_lite.mjs';
const ROOT = path.join(path.dirname(fileURLToPath(import.meta.url)), '..', '..'), DEFAULT_W = 15, JOBS = 2;
export const MISS_MAX = 0.02;   // ADR 0038：「选测绿、全量红」< 2% 才考虑进第 3 阶段
export const prNo = r => r.pull_requests?.[0]?.number ?? (+(/PR #(\d+)/.exec(r.display_title || '')?.[1] || 0) || null);
const isPr = r => /tests\.yml/.test(r.path || '') && r.event === 'pull_request' && ['success', 'failure'].includes(r.conclusion);

// 测红的项：「测试结果」注解列全（失败注解最多 10 条），没有它再看失败注解的标题
export function redItems(annots) {
  const out = new Set();
  for (const a of annots) {
    const m = a.title === '测试结果' && /失败 \d+ 项：(.+)$/.exec(a.message || '');
    if (m) m[1].split('、').forEach(x => out.add(x.trim()));
    else if (a.annotation_level === 'failure' && /^[a-z0-9_]+\/\S+$/.test(a.title || '')) out.add(a.title);
  }
  return [...out];
}

// all：PR 全量会跑的测试名；files：{ PR 号: [pulls/N/files 的条目] }；reds：{ 运行号: [测试名] }，取不到的不放
export function shadow({ runs, files, reds, all, weights = {}, liteRe }) {
  const sec = ids => ids.reduce((a, id) => a + (weights[id] ?? DEFAULT_W), 0), cache = {};
  const plan = n => (cache[n] ??= (() => {
    const fl = files[n]; if (!fl?.length) return { skip: 'noFiles' };
    if (liteRe && fl.every(f => [f.filename, f.previous_filename].filter(Boolean).every(x => liteRe.test(x)))) return { skip: 'lite' };
    const base = adminLite(fl).ok ? all.filter(id => id.includes('admin')) : all;   // L 档本来就只跑后台相关
    const of = smoke => { const s = selectByChanged(fl.map(f => f.filename), { smoke }), hit = id => s.all || matches(id, s.tokens); return { hit, sec: sec(base.filter(hit)) } };
    return { full: sec(base), normal: of(false), smoke: of(true) };
  })());
  const r = { runs: 0, lite: 0, noFiles: 0, unread: 0, redRuns: 0, full: 0, modes: {} }, items = new Map();
  for (const k of ['normal', 'smoke']) r.modes[k] = { sec: 0, blind: 0, caught: 0, missed: [] };
  for (const run of runs.filter(isPr)) {
    const n = prNo(run), p = n ? plan(n) : { skip: 'noFiles' };
    if (p.skip) { r[p.skip]++; continue }
    const red = run.conclusion === 'failure' ? reds[run.id] : [];
    if (run.conclusion === 'failure' && !red?.length) { r.unread++; continue }   // 环境没起来 / 注解读不到：不当成「没测红」
    r.runs++; r.full += p.full; if (red.length) r.redRuns++;
    for (const k of ['normal', 'smoke']) { r.modes[k].sec += p[k].sec; if (red.length && !red.some(p[k].hit)) r.modes[k].blind++ }
    for (const id of red) items.set(n + ' ' + id, { pr: n, id, p });
  }
  r.items = items.size;
  for (const { pr, id, p } of items.values()) for (const k of ['normal', 'smoke']) p[k].hit(id) ? r.modes[k].caught++ : r.modes[k].missed.push(`#${pr} ${id}`);
  return r;
}

const pc = (a, b) => b ? `${Math.round(a / b * 1000) / 10}%` : '—';
export function renderShadow(s) {
  if (!s) return '';
  if (s.err) return `\n### 选测影子对照\n- 没算出来：${s.err}\n`;
  const row = (name, m) => `| ${name} | ${pc(m.sec, s.full)} | ${Math.round((s.full - m.sec) / 60 / JOBS)} | ${m.caught} / ${s.items} | ${m.blind}（占运行 ${pc(m.blind, s.runs)}，占测红的 ${pc(m.blind, s.redRuns)}） |`;
  const miss = s.modes.normal.missed;
  return `
### 选测影子对照（#2210，只记账不改闸门）

| PR 级跑什么 | 测试时间占全量 | 估省机器分钟 | 测红的项抓到 | 选测绿、全量红的运行 |
|---|---|---|---|---|
${row('普通选测', s.modes.normal)}
${row('冒烟选测', s.modes.smoke)}

- 过关线：「选测绿、全量红」占运行 < ${MISS_MAX * 100}%。算了 ${s.runs} 次 PR 运行（红 ${s.redRuns} 次）；另有 ${s.lite} 次不开浏览器分片、${s.unread} 次失败读不出是哪项、${s.noFiles} 次读不到改动文件，都没算。
- 普通选测漏的：${miss.length ? miss.slice(0, 20).join('、') + (miss.length > 20 ? ` 等 ${miss.length} 项` : '') : '无'}
- 省的分钟是估的（每台同时跑 ${JOBS} 项），没算装环境的时间，也没扣合并队列多跑的那轮全量。
`;
}

// 取数：失败运行的注解 + 每个 PR 的改动文件，并发取；某个取不到就少那一个（报告里会计数）
export async function fetchShadow(repo, runs, get, pool, { n = 16, root = ROOT } = {}) {
  const mine = runs.filter(isPr), reds = {}, files = {}, read = f => fs.readFileSync(path.join(root, f), 'utf8');
  await Promise.all([
    pool(mine.filter(r => r.conclusion === 'failure'), async r => { try {
      const jobs = (await get(`repos/${repo}/actions/runs/${r.id}/jobs?per_page=100`)).jobs.filter(j => j.conclusion === 'failure' && /^test \(/.test(j.name)), a = [];
      for (const j of jobs) a.push(...await get(`repos/${repo}/check-runs/${j.id}/annotations?per_page=100`));
      reds[r.id] = redItems(a) } catch { /* 计进 unread */ } }, n >> 1),
    pool([...new Set(mine.map(prNo).filter(Boolean))], async no => { try {
      const a = []; for (let p = 1; p <= 30; p++) { const j = await get(`repos/${repo}/pulls/${no}/files?per_page=100&page=${p}`); a.push(...j); if (j.length < 100) break }
      files[no] = a } catch { /* 计进 noFiles */ } }, n >> 1),
  ]);
  // 全量 = tests.yml 在 PR 上跑的那条命令；轻量类的正则也从 tests.yml 读，不另抄一份
  const list = execFileSync(process.execPath, [path.join(root, 'tests/run_all.mjs'), '--quick', '--fast', '--skip=static,unit,schema,pg', '--list=json'], { encoding: 'utf8', maxBuffer: 1 << 28, env: { ...process.env, NBQ_DIR: '' } });
  const lite = /LITE_RE='([^']+)'/.exec(read('.github/workflows/tests.yml')); if (!lite) throw new Error('tests.yml 里找不到 LITE_RE');
  return { runs: mine, reds, files, all: JSON.parse(list).map(t => t.id), weights: JSON.parse(read('tests/spec/test_weights.json')).seconds, liteRe: new RegExp(lite[1]) };
}
