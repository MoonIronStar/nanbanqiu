// 比赛页规则（src/shared/script/0660）：把 2027 年逐天走一遍，没有过期的值露出、没有空白页；边界、跨年、手机在中国时区。
import fs from 'fs'; import path from 'path'; import vm from 'vm'; import { fileURLToPath, pathToFileURL } from 'url'; import { spawnSync } from 'child_process';
const HERE = path.dirname(fileURLToPath(import.meta.url)), DIR = process.env.NBQ_DIR || path.join(HERE, '..', '..'), at = p => pathToFileURL(path.join(DIR, p)).href;
const { publish, load } = await import(at('server/compete/data.mjs')), { base } = await import(at('tests/fixtures/compete/base.mjs'));
const X = vm.runInThisContext('(()=>{' + fs.readFileSync(path.join(DIR, 'src/shared/script/0660-比赛_规则.js'), 'utf8') + '\n;return{cpToday,cpView,cpFresh,cpWinState,cpSeasonState,cpMonths,cpDiff}})()');
{ const TZM = 'Australia/Melbourne', v = X.cpView, t = X.cpToday; X.cpView = (d, n) => v(d, n, TZM); X.cpToday = n => t(n, TZM) }   // 页面传 CITY.tz
let pass = 0, fail = 0; const T = (n, ok, x) => { ok ? pass++ : fail++; if (!ok) console.log('FAIL ' + n + (x !== undefined ? ' ' + JSON.stringify(x).slice(0, 400) : '')) };
const noon = d => Date.parse(d + 'T02:00:00Z'), day0 = Date.parse('2027-01-01T00:00:00Z'), iso = n => new Date(day0 + n * 864e5).toISOString().slice(0, 10);
const age = (on, d) => (Date.parse(d) - Date.parse(on)) / 864e5;

// ---- 逐天：判据在这里重写一遍，不用被测的函数 ----
const walk = (doc, label) => {
  const bad = [], seen = { win: 0, gone: 0 };
  for (let n = 0; n < 400; n++) {
    const d = iso(n), v = X.cpView(doc, noon(d));
    if (v.types.length !== doc.types.length || v.types.some(t => !t.name)) bad.push(d + ' 类型空了');
    for (const [xs, max] of [[v.types, 194], [v.terms, 194], [v.comps, 134], [v.seasons, 134]]) for (const x of xs) for (const [k, f] of Object.entries(x.facts)) {
      if (age(f.on, d) > max) bad.push(`${d} ${x.id}.${k} 过期还在`);
      if (f.old !== (age(f.on, d) > max - 14)) bad.push(`${d} ${x.id}.${k} 该不该注「可能有变」不对`);
    }
    if (!v.comps.length) seen.gone++;
    for (const s of v.seasons) for (const w of s.windows) {
      seen.win++;
      const src = doc.seasons.find(q => q.id === s.id).windows.find(q => q.audience === w.audience && q.kind === w.kind), on = (src.facts.closes || src.facts.opens).on;
      const near = w.opens && w.closes && age(d, w.opens) <= 45 && d <= w.closes;
      if (near && age(on, d) > 44) bad.push(`${d} ${s.id} 临近截止、30 天没看还在`);
      if (w.closes && d > w.closes && w.state !== 'closed') bad.push(`${d} ${s.id} 截止了没写`);
      if (w.closes && d <= w.closes && w.state === 'closed') bad.push(`${d} ${s.id} 提前写截止`);
      if (w.audience === 'club' && /报名/.test(w.label)) bad.push(`${d} 俱乐部交队写成报名`);
    }
  }
  T(label + '：400 天没有过期信息露出、没有空白页', bad.length === 0, bad.slice(0, 5)); return seen;
};
const seen = walk(publish(base()), '样本');
T('样本：时间窗真的出现过，没人核对时最后整条退场', seen.win > 20 && seen.gone > 200, seen);
const re = base(); re.competitions[0].evidence.p.checked_on = re.competitions[0].evidence.h.checked_on = re.seasons[0].evidence.h.checked_on = '2027-02-20'; walk(publish(re), '2 月重新核对过');
if (fs.existsSync(path.join(DIR, 'data/compete'))) walk(publish(load(path.join(DIR, 'data/compete'))), '真数据');

// ---- 边界 ----
const doc = publish(re), V = t => X.cpView(doc, Date.parse(t)), win = t => V(t).seasons[0].windows[0];
T('截止当天 23:59 还没截止，过了零点就截止（3-25 是夏令时 +11）', win('2027-03-25T23:59:00+11:00').state === 'closing' && win('2027-03-26T00:01:00+11:00').state === 'closed');
T('开放前一天 / 当天', win('2027-03-15T23:59:00+11:00').state === 'before' && win('2027-03-16T00:01:00+11:00').state === 'open');
T('夏令时切换日的日期', X.cpToday('2027-04-04T01:30:00+11:00') === '2027-04-04' && X.cpToday('2027-04-04T23:30:00+10:00') === '2027-04-04' && X.cpToday('2027-10-03T00:30:00+10:00') === '2027-10-03' && X.cpToday('2027-10-03T23:30:00+11:00') === '2027-10-03');
T('跨年赛季', X.cpSeasonState('2026-10-10', '2027-03-20', '2027-01-02') === 'on' && X.cpSeasonState('2026-10-10', '2027-03-20', '2027-03-21') === 'over');
T('只有一头的时间窗不猜', X.cpWinState('2027-03-01', null, '2027-04-01') === 'unknown' && X.cpWinState(null, '2027-03-25', '2027-03-01') === 'unknown' && X.cpWinState(null, '2027-03-25', '2027-03-20') === 'closing');
const f = on => ({ on }); const at2 = n => X.cpFresh(f('2027-01-02'), 120, iso(1 + n));
T('过期三段：120 天内 / 14 天宽限 / 之后', at2(120) === 'ok' && at2(121) === 'aging' && at2(134) === 'aging' && at2(135) === 'gone');
T('核对日写到未来：不显示（差一天当时区误差）', X.cpFresh(f('2027-02-01'), 120, '2027-01-02') === 'gone' && X.cpFresh(f('2027-01-03'), 120, '2027-01-02') === 'ok');
T('在不在办过期 = 整条和它的赛季都不显示', (v => !v.comps.length && !v.seasons.length)(X.cpView(doc, noon('2027-07-20'))));
T('没有日期时只说往年，不说「没公布」', /^往年约 3 月报名/.test(V('2027-04-01T12:00:00+11:00').comps[0].usual) && !/没公布/.test(V('2027-04-01T12:00:00+11:00').comps[0].usual) && V('2027-03-01T12:00:00+11:00').comps[0].usual === '');
T('月份：连续、跨年、全年、分开的', X.cpMonths([4, 5, 6, 7, 8, 9]) === '4–9 月' && X.cpMonths([1, 2, 3, 10, 11, 12]) === '10–3 月' && X.cpMonths([1, 2, 3, 4, 5, 6, 7, 8, 9, 10, 11, 12]) === '全年' && X.cpMonths([3, 8]) === '3 月、8 月', [X.cpMonths([1, 2, 3, 10, 11, 12]), X.cpMonths([3, 8])]);
const old = base(); old.seasons[0].evidence.h.checked_on = '2026-12-01'; const near = d => X.cpView(publish(old), noon(d)).seasons[0].windows.length;
T('开放前 45 天起按 30 天算：63 天没看的日期从那天起不显示', near('2027-01-29') === 1 && near('2027-01-31') === 0, [near('2027-01-29'), near('2027-01-31')]);
const off = JSON.parse(JSON.stringify(doc)); off.competitions[0].facts.running.v = 'paused';
T('文档里混进不在办的：比赛和赛季都不显示', (v => !v.comps.length && !v.seasons.length)(X.cpView(off, noon('2027-03-01'))));
T('打完的赛季不显示', (d => { const q = JSON.parse(JSON.stringify(doc)); Object.values(q.seasons[0].facts).forEach(f => { f.on = d }); q.competitions[0].facts.running.on = d; return X.cpView(q, noon('2027-09-04')).seasons.length === 1 && X.cpView(q, noon('2027-09-05')).seasons.length === 0 })('2027-08-20'));
T('名词的解释过期：整条不显示', X.cpView(doc, noon('2027-07-20')).terms.length === 0 && X.cpView(doc, noon('2027-03-01')).terms.length === 1);
T('空文档不报错', (v => v.types.length === 0 && v.comps.length === 0)(X.cpView({}, noon('2027-01-02'))));
// 已拍板（D:no-letter-writing）：不代写、不帮写信给主办方。前台和服务端的比赛代码里都不许出现写信入口和可复制的话术
const mine = ['src/shared/script', 'src/pwa/script', 'src/web/script'].flatMap(d => fs.readdirSync(path.join(DIR, d)).filter(f => /^\d+-比赛_/.test(f)).map(f => d + '/' + f)), letter = mine.filter(f => /mailto:|复制(文案|英文|询问)|Hi there|Dear /i.test(fs.readFileSync(path.join(DIR, f), 'utf8')));
T('比赛页没有写信入口、没有可复制的话术', mine.length >= 1 && letter.length === 0, letter);
// 开关：正式站关、预览站开；本机 1 / 0 两边都压得住；后台熄灭压过一切
const on = (fs.readFileSync(path.join(DIR, 'src/shared/script/0661-比赛_页面.js'), 'utf8').match(/^const NBQ_COMPETE_ON=(.*);$/m) || [])[1], sw = (NBQ_ENV, mine, off) => vm.runInNewContext(on, { NBQ_ENV, localStorage: { getItem: () => mine }, nbqFF: (n, v) => !!v && !off });
T('开关：正式站默认关、预览站默认开、本机设置和后台熄灭都管用', !sw('prod', null) && sw('staging', null) && sw('prod', '1') && !sw('staging', '0') && !sw('staging', '1', true));
if (!process.env.NBQ_TZ_CHILD) for (const TZ of ['Asia/Shanghai', 'America/Los_Angeles']) { const r = spawnSync(process.execPath, [fileURLToPath(import.meta.url)], { env: { ...process.env, TZ, NBQ_TZ_CHILD: '1' }, encoding: 'utf8' }); T('手机在 ' + TZ + ' 结果一样', r.status === 0, r.stdout) }
console.log(`compete_rules: ${pass} passed, ${fail} failed`); process.exit(fail ? 1 : 0);
