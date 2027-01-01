// 独立来源比对（server/social/verify.mjs）：时间解析、逐场结论、链接挑选、来源限制、报告转义。全部用夹具，不联网。
import fs from 'fs'; import path from 'path'; import { fileURLToPath, pathToFileURL } from 'url';
const HERE = path.dirname(fileURLToPath(import.meta.url)), DIR = process.env.NBQ_DIR || path.join(HERE, '..', '..');
const mod = f => import(pathToFileURL(path.join(DIR, f)).href);
const { parseWhen, lineDays, lineStarts, compare, links, verify, report, usable } = await mod('server/social/verify.mjs'), { parseCsv } = await mod('server/seed/social_seed.mjs');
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
