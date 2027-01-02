// 独立来源比对（server/social/verify.mjs）：时间解析、逐场结论、链接挑选、来源限制、报告转义。全部用夹具，不联网。
import fs from 'fs'; import path from 'path'; import { fileURLToPath, pathToFileURL } from 'url';
const HERE = path.dirname(fileURLToPath(import.meta.url)), DIR = process.env.NBQ_DIR || path.join(HERE, '..', '..');
const mod = f => import(pathToFileURL(path.join(DIR, f)).href);
const { parseWhen, lineDays, lineStarts, compare, links, verify, report, usable } = await mod('server/social/verify.mjs'), { parseCsv } = await mod('server/seed/social_seed.mjs'), { notices = () => [] } = await mod('server/social/extract.mjs');
let pass = 0, fail = 0; const T = (n, ok, x) => { ok ? pass++ : fail++; if (!ok) console.log('FAIL ' + n + (x !== undefined ? ' ' + JSON.stringify(x).slice(0, 600) : '')) };
const s = x => [...x].join();

T('清单时间解析', JSON.stringify(parseWhen('每周一四 9:30–?；每月第1个周日 ?–?')) === '[{"days":[1,4],"start":"09:30"},{"days":[7],"start":null}]', parseWhen('每周一四 9:30–?；每月第1个周日 ?–?'));
T('星期：全称、复数、区间', s(lineDays('Mondays and Thursdays')) === '1,4' && s(lineDays('Monday to Wednesday')) === '1,2,3' && s(lineDays('Sat-Sun')) === '6,7');
T('开始时间：区间只取起点', s(lineStarts('7:00 - 9:00pm')) === '19:00' && s(lineStarts('9am–12pm')) === '09:00' && s(lineStarts('11-1pm')) === '11:00' && s(lineStarts('12-1:30pm')) === '12:00' && s(lineStarts('from noon')) === '12:00' && s(lineStarts('19:30')) === '19:30');
T('价格和光数字不算时间', s(lineStarts('$10.00 per visit, 4 courts')) === '');
const lines = ['Wednesday night social 7:00pm - 9:00pm', 'Saturday social', '1.00pm onwards'];
T('吻合 / 时间不同 / 跨两行', compare('每周三 19:00–21:00', lines).level === 'match' && compare('每周三 19:30–?', lines).level === 'differs' && compare('每周六 13:00–?', lines).level === 'match');
T('结束时间不能当开始时间', compare('每周三 21:00–?', lines).level === 'differs');
T('多个星期几缺一个就不算吻合；清单没写时间最多对上星期', compare('每周三四 19:00–?', lines).level === 'none' && compare('每周三 ?–?', lines).level === 'day');
// 补严（#1988，2027-01-01）：星期和开始时间对上还不够；停办、仅限会员、结束时间或价格对不上 → conflict，转人工
const WED = 'Wednesday night social 7:00pm - 9:00pm', D = { visitors: 'yes', fee_visitor: 10, fee_member: 5 }, W = '每周三 19:00–21:00';
const why = (ls, d = D, when = W) => { const r = compare(when, [].concat(ls), d); return r.level === 'conflict' ? r.why : r.level };
T('停办：同一行写着关到几月', why('Wednesday social 7pm. Closed from 20 December, resumes 3 February') === '停办');
T('停办：另一行写着假期不办', why([WED, 'No social tennis during January school holidays']) === '停办' && why([WED, 'Closed from Friday 20 December']) === '停办');
T('停办：只在学期内办（假期停）也转人工', why([WED, 'School terms only']) === '停办' && why('Wednesday social 7pm during school term') === '停办');
T('停办：说的是别的日子不算', why([WED, 'Thursday social cancelled']) === 'match' && why([WED, 'No tennis experience needed', 'Wear closed shoes']) === 'match');
T('仅限会员：草稿写外人能去 / 不知道 → 转人工；草稿写外人不能去 → 照样吻合', ['yes', 'trial', 'unknown'].every(v => why([WED, 'Members only'], { visitors: v }) === '仅限会员') && why([WED, 'Members only'], { visitors: 'no' }) === 'match');
T('「非会员」不算仅限会员；别的日子仅限会员不算', why([WED, 'Non-members only $10']) === 'match' && why([WED, 'Tuesday members only']) === 'match');
T('结束时间对不上；页面没写结束时间不算对不上', why('Wednesday social 7pm-10pm') === '结束时间不同' && why('Wednesday social 7-9pm') === 'match' && why('Wednesday social 7pm') === 'match' && why('Wednesday social 11am-1', {}, '每周三 11:00–13:00') === 'match');
T('价格对不上：同一行、另一行、只对上会员价', why(WED + ' $15') === '价格不同' && why([WED, 'Visitors $15']) === '价格不同' && why([WED, 'Members $5'], { fee_visitor: 5 }) === '价格不同');
T('价格对上，或页面 / 草稿没写价格', why([WED, 'Members $5, visitors $10.00']) === 'match' && why(WED) === 'match' && why(WED + ' $15', { visitors: 'yes' }) === 'match' && why(WED + ' free', { fee_visitor: 0 }) === 'match');
T('多个星期几：原文每天都带上', compare('每周三六 19:00', [WED, 'Saturday social 7pm']).text === WED + ' ／ Saturday social 7pm');
const nt = notices(`<p>Closed 20 December to 3 February. Call 0412 345 678</p>${'<p>x</p>'.repeat(9)}<p>Social tennis</p><p>Members only</p>${'<p>x</p>'.repeat(9)}<p>Members only</p><p>Gate closed</p>`);
T('提示行：离 social 远的停办日期也要，手机号抹掉；远处的会员菜单、没日期的 closed 不要', nt.length === 2 && /Closed 20 December/.test(nt[0]) && !/0412/.test(nt[0]) && nt[1] === 'Members only', nt);
const L = links('<a href="/about">About</a><a href="/social-tennis">x</a><a href="/play">Play</a><a href="https://other.org/social">s</a><a href="/social.pdf">s</a>', 'https://club.org.au/');
T('只跟同站、相关、非文件链接，social 优先', L.join() === 'https://club.org.au/social-tennis,https://club.org.au/play', L);
T('汇总站、订场和社交平台不算独立来源', ['https://www.melbourneplaygrounds.com.au/x', 'https://a.helloclub.com/x', 'https://facebook.com/x'].every(u => !usable(u)) && usable('https://club.org.au/'));
// 12-31 起读 TA 页面（#2123 程序读过原页可放行）；仓库变量 NBQ_SOCIAL_DENY_HOSTS 写了站名就停读
T('TA 页面默认能读；写进停读名单就不读', usable('https://play.tennis.com.au/x') && (() => { process.env.NBQ_SOCIAL_DENY_HOSTS = 'tennis.com.au'; const r = !usable('https://play.tennis.com.au/x') && usable('https://club.org.au/'); delete process.env.NBQ_SOCIAL_DENY_HOSTS; return r })());
const src = JSON.parse(fs.readFileSync(path.join(DIR, 'server/social/independent.json'), 'utf8'));
const list = parseCsv(fs.readFileSync(path.join(DIR, 'docs/design/ClubSocial_核对清单.csv'), 'utf8')), names = new Set(list.map(x => x.俱乐部));
T('来源清单：网址都可用，俱乐部名都在核对清单里', src.length > 0 && src.every(x => usable(x.url) && names.has(x.club)), src.filter(x => !usable(x.url) || !names.has(x.club)));
const asked = [];
const res = await verify([{ club: 'A', url: 'https://a.org.au/' }, { club: 'B', url: 'https://play.tennis.com.au/b' }],
  [{ 编号: '1', 俱乐部: 'A', 现有时间: '每周三 19:00–?' }, { 编号: '2', 俱乐部: 'B', 现有时间: '每周三 19:00–?' }],
  { wait: async () => {}, page: async u => { asked.push(u); return { status: 'ok', html: u.endsWith('/s') ? '<p>Social Wednesday 7pm `@x`</p>' : '<a href="/s">social</a>' } } });
T('跟进子页面读到事实；TA 页面也读', res.rows[0].level === 'match' && res.rows[0].url === 'https://a.org.au/s' && res.rows[1].level === 'match' && asked.some(u => u.includes('tennis.com.au')), res);
const md = report(res, 2);
T('网页文字只出现在行内代码里', md.includes('`Social Wednesday 7pm  @x `'), md);

console.log(`social_verify: ${pass} passed, ${fail} failed`); process.exit(fail ? 1 : 0);
