// 读允许程序读的比赛网页，和「上次核对时的样子」比（ADR 0041；方案 比赛_数据方案.md §4.3、§4.4）。只报告，不改数据。
//   node server/compete/scan.mjs --baseline <来源 id>   人核对完以后，把这个来源现在的样子记成新基准（写 data/compete/baseline.json，走 PR）
import fs from 'node:fs';
import path from 'node:path';
import { createHash } from 'node:crypto';
import { fileURLToPath } from 'node:url';
import { createFetcher } from '../social/fetch.mjs';
import { DIR, load } from './data.mjs';
import { rows, print, diff } from './extract.mjs';
import { diffDays, melbToday } from './report.mjs';

const sleep = ms => new Promise(r => setTimeout(r, ms));
export const TRIP_MIN = 3, TRIP_RATE = 0.3;
// 允许名单和每站间隔做在最底下一层：robots.txt、跳转、页面每一次请求都过这里。不在名单 = 不请求
export function guard(sources, { fetchImpl = fetch, wait = sleep, now = Date.now, gap = 3 } = {}) {
  const gaps = new Map(sources.filter(s => s.mode === 'program').flatMap(s => s.hosts.map(h => [h, (s.gap_s || gap) * 1000]))), last = new Map(), refused = [];
  const f = async (u, o) => {
    const h = new URL(u).hostname.toLowerCase();
    if (!gaps.has(h)) { refused.push(h); throw new Error('不在允许名单：' + h) }
    const left = last.has(h) ? last.get(h) + gaps.get(h) - now() : 0;
    if (left > 0) await wait(left);
    last.set(h, now());
    return fetchImpl(u, { ...o, signal: AbortSignal.timeout(15000) });   // 等间隔的时间不算进超时
  };
  return { fetch: f, refused };
}
const sig = rs => createHash('sha256').update(rs.map(print).sort().join()).digest('hex').slice(0, 16);

// prev = 上次的状态（report.mjs readState）；on = 提醒已打开（空跑期只计数）
export async function scan(d, base, prev, today, { on = false, page, refused = [], ...net } = {}) {
  // 每次尝试用新的抓取器：robots.txt 读失败会被它记住，同一个抓取器重试没有用
  if (!page) { const g = guard(d.sources, net); refused = g.refused; page = u => createFetcher({ fetchImpl: g.fetch, timeout: 60000, ...(net.resolve ? { resolve: net.resolve } : {}) })(u) }
  const out = [], state = { fail: {}, sig: { ...prev.sig } };
  for (const s of d.sources.filter(x => x.mode === 'program')) for (const p of s.pages) {
    const n0 = refused.length; let r = await page(p.url);
    if (r.status === 'error' && refused.length === n0) r = await page(p.url);   // 超时 / 5xx 当次重试一次
    if (refused.length > n0) r = { status: 'blocked', why: '跳到名单外的站 ' + refused.at(-1) };
    const b = base[p.url]?.prints || null, now = r.status === 'ok' ? rows(r.html) : [];
    // 读到了但日期、价格行少得不像话：多半是改版，或者日期换成了图片
    if (r.status === 'ok' && now.length < (p.expect || 1) && b?.length) r = { status: 'lost', why: '原来有的日期、价格行读不到了' };
    const x = { s, url: p.url, status: r.status, why: r.why || '', d: r.status === 'ok' && b ? diff(b, now) : null, nobase: r.status === 'ok' && !b };
    if (r.status === 'ok') { const g = sig(now); x.fresh = !!x.d?.changed && prev.sig[p.url] !== g; state.sig[p.url] = g } else state.fail[p.url] = (prev.fail[p.url] || 0) + 1;
    x.fails = state.fail[p.url] || 0; out.push(x);
  }
  const ok = out.filter(x => x.status === 'ok'), cmp = ok.filter(x => x.d), fresh = cmp.filter(x => x.fresh), alerts = [];
  // 同一次里超过三成「新变了」多半是抽取坏了：整批不提醒，旧状态也不更新，下次照样看得见。只数这周新变的，没人处理的旧变化不会把它撑爆
  const tripped = cmp.length >= TRIP_MIN && fresh.length > cmp.length * TRIP_RATE && fresh.length > 1;
  if (tripped) { for (const x of fresh) if (prev.sig[x.url]) state.sig[x.url] = prev.sig[x.url]; else delete state.sig[x.url] }
  // 这个来源 30 天内有日子：第一次失败就提醒
  const near = s => d.seasons.some(q => [q.facts, ...(q.windows || []).map(w => w.facts)].some(f => Object.values(f || {}).some(v => q.evidence[v.ev]?.source === s.id && /^\d{4}-/.test(v.value) && v.value >= today && diffDays(today, v.value) <= 30)));
  for (const x of out) {
    const at = `[${x.s.id}](${x.url})`;
    if (x.status === 'blocked') alerts.push(`❌ ${at}：不让读了（${x.why}）。停读，把来源改成 human，不换身份、不绕`);
    else if (x.status === 'gone') alerts.push(`❌ ${at}：打不开（${x.why}）。核实是不是停办；确认前把 running 改成 unsure`);
    else if (x.status !== 'ok' && (x.fails >= 2 || near(x.s))) alerts.push(`⚠️ ${at}：${x.why}，连续 ${x.fails} 次`);
    else if (x.nobase) alerts.push(`ℹ️ ${at}：还没有基准，核对后跑一次 --baseline ${x.s.id}`);
    else if (x.d?.changed && on && !tripped) alerts.push(`🔎 ${at}：和上次核对时不一样${x.d.added.length ? '，新看到 ' + x.d.added.slice(0, 3).map(r => '`' + [r.ctx, r.text].filter(Boolean).join(' · ').replace(/[`<>|@#\[\]]/g, ' ').slice(0, 100) + '`').join('、') : ''}${x.d.gone ? `，${x.d.gone} 行没了` : ''}`);
  }
  if (tripped) alerts.unshift(`❌ 检查程序异常：${fresh.length} / ${cmp.length} 个页面同时变了，这批变化先不提醒，先看是不是抽取坏了`);
  const changed = cmp.filter(x => x.d.changed).length, broken = tripped || (out.length > 0 && ok.length * 2 < out.length);
  return { alerts, state, broken, pages: out, note: `读网页：${ok.length} / ${out.length} 页读到，${changed} 页和基准不同${on ? '' : '（空跑中，只计数不提醒）'}` };
}

export const BASE = path.join(DIR, 'baseline.json');
export const readBase = () => { try { return JSON.parse(fs.readFileSync(BASE, 'utf8')) } catch { return {} } };
if (process.argv[1] === fileURLToPath(import.meta.url)) {
  const id = process.argv[process.argv.indexOf('--baseline') + 1], d = load(), s = d.sources.find(x => x.id === id && x.mode === 'program');
  if (!process.argv.includes('--baseline') || !s) { console.log('用法：node server/compete/scan.mjs --baseline <程序可读的来源 id>'); process.exit(1) }
  const page = createFetcher({ fetchImpl: guard(d.sources).fetch, timeout: 60000 }), b = readBase(); let bad = 0;
  for (const p of s.pages) {
    const r = await page(p.url), rs = r.status === 'ok' ? rows(r.html) : [];
    if (rs.length < (p.expect || 1)) { bad++; console.log(`❌ ${p.url}：${r.why || '读不到日期、价格行'}，基准没动`); continue }
    b[p.url] = { on: melbToday(), prints: rs.map(print) }; console.log(`✅ ${p.url}：${rs.length} 行`);
  }
  fs.writeFileSync(BASE, '{\n' + Object.keys(b).sort().map(k => ` ${JSON.stringify(k)}: ${JSON.stringify(b[k])}`).join(',\n') + '\n}\n');
  process.exit(bad ? 1 : 0);
}
