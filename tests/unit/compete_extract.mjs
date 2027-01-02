// 比赛网页的日期 / 价格行抽取（server/compete/extract.mjs）。页面是自己写的仿真小页面，不存别人的网页。
import path from 'path'; import { fileURLToPath, pathToFileURL } from 'url';
const HERE = path.dirname(fileURLToPath(import.meta.url)), DIR = process.env.NBQ_DIR || path.join(HERE, '..', '..');
const { rows, print, diff } = await import(pathToFileURL(path.join(DIR, 'server/compete/extract.mjs')).href);
let pass = 0, fail = 0; const T = (n, ok, x) => { ok ? pass++ : fail++; if (!ok) console.log('FAIL ' + n + (x !== undefined ? ' ' + JSON.stringify(x).slice(0, 500) : '')) };
const PAGE = `<html><head><title>1 May 2027</title></head><body><nav><a>Home</a></nav>
<div>Winter entries open</div><p>16th March, 2027</p><div>Winter entries close</div><p>25th March, 2027</p>
<h3>Night competition 2027</h3><table><tr><td>Round 1 – Feb 8</td></tr><tr><td>Round 2 – 15 February</td></tr></table>
<p>The season runs from October to March.</p><p>Team fee $55, call 0412 345 678 or a.b@demo.org</p><p>Registrations are now closed</p>
<aside>Big sale today!</aside><script>var d="3 June 2027, $999"</script><footer>© Demo 2027 · Last updated 2 January 2027</footer></body></html>`;
const r = rows(PAGE), has = (re, k) => r.some(x => re.test(x.text) && x.kind === k), base = r.map(print), d = h => diff(base, rows(h));
T('日期、月份、价格、报名状态都抽到', has(/16th March, 2027/, 'date') && has(/Round 1/, 'date') && has(/October to March/, 'month') && has(/\$55/, 'price') && has(/now closed/, 'state'), r);
T('标题、脚本、页脚版权、更新时间不算', !r.some(x => /1 May|June|Demo 2027|updated/.test(x.text)), r);
T('手机号和邮箱抹掉', !/0412|a\.b@/.test(JSON.stringify(r)), r);
T('只有日期的短行带上一行的标签', r[1].ctx === 'Winter entries open' && r[3].ctx === 'Winter entries close', r.slice(0, 4));
T('没写年份的带上小标题里的年份', r.find(x => /Round 1/.test(x.text)).ctx.includes('2027') && r.find(x => /Round 2/.test(x.text)).ctx.includes('2027'), r);
T('同一页再读一次：没变', !d(PAGE).changed && rows(PAGE).length === r.length);
T('只改广告、页脚、空格、大小写：没变', !d(PAGE.replace('Big sale today!', 'New shop').replace('2 January 2027', '9 January 2027').replace('Round 1 – Feb 8', 'ROUND 1  –  Feb 8')).changed);
{ const x = d(PAGE.replace('25th March', '18th March')); T('改截止日：看得出哪一行，旧行少一条', x.changed && x.gone === 1 && x.added.length === 1 && x.added[0].ctx === 'Winter entries close', x) }
T('两个日期对调：看得出来', d(PAGE.replace('16th March', 'TMP').replace('25th March', '16th March').replace('TMP', '25th March')).changed);
T('只改小标题年份：下面没写年份的行都算变了', d(PAGE.replace('competition 2027', 'competition 2028')).added.length === 2);
T('改价格 / 报名状态', d(PAGE.replace('$55', '$60')).changed && d(PAGE.replace('now closed', 'now open')).changed);
T('去掉一行：算变了', (x => x.changed && !x.added.length && x.gone === 1)(d(PAGE.replace('<td>Round 2 – 15 February</td>', ''))));
T('改版、日期换成图片：一行都不剩', rows('<h1>Dates</h1><img src="/a/autumn.png"><p>See the image</p>').length === 0);
T('各种写法', ['3/10/2027', '2027-10-03', '3 Oct', 'October 3rd', '17th/18th April', 'Sept 4', '4th of Sept'].every(s => rows(`<p>${s}</p>`)[0]?.kind === 'date'), ['3/10/2027', '2027-10-03', '3 Oct', 'October 3rd', '17th/18th April', 'Sept 4', '4th of Sept'].filter(s => rows(`<p>${s}</p>`)[0]?.kind !== 'date'));
T('不是日期的不收', ['May be closed for lunch', 'Court 12', 'March on!', '1/2 price', 'Call 9555 1234', 'May 7:30 start'].every(s => !rows(`<p>${s}</p>`).some(x => x.kind === 'date')), ['May be closed for lunch', 'Court 12', 'March on!', '1/2 price', 'May 7:30 start'].map(s => rows(`<p>${s}</p>`)));
T('条数有上限', rows(Array.from({ length: 400 }, (_, i) => `<p>Round ${i} 3 May</p>`).join('')).length === 200);
console.log(`compete_extract: ${pass} passed, ${fail} failed`); process.exit(fail ? 1 : 0);
