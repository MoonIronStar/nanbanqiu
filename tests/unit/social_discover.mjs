// 来源发现与深读（server/social/discover.mjs）和俱乐部回信解析（confirm.mjs）。全部用夹具，不联网。
import path from 'path'; import { fileURLToPath, pathToFileURL } from 'url';
const HERE = path.dirname(fileURLToPath(import.meta.url)), DIR = process.env.NBQ_DIR || path.join(HERE, '..', '..');
const mod = f => import(pathToFileURL(path.join(DIR, f)).href);
const { isClubPage, scope, hrefs, locs, pdfText, crawl, judge, endDiffers, sessionsFrom, summary } = await mod('server/social/discover.mjs'), { ask, fresh, parseReply } = await mod('server/social/confirm.mjs'), { createFetcher } = await mod('server/social/fetch.mjs');
let pass = 0, fail = 0; const T = (n, ok, x) => { ok ? pass++ : fail++; if (!ok) console.log('FAIL ' + n + (x !== undefined ? ' ' + JSON.stringify(x).slice(0, 600) : '')) };

// 身份：实测按名字猜域名命中过珀斯、伦敦、美国的同名俱乐部
const mine = '<p>Bayswater Tennis Club</p><p>Reserve Rd, Bayswater VIC 3153</p>';
T('身份：名字 + 区 + VIC 邮编', isClubPage(mine, 'Bayswater Tennis Club', 'Bayswater'));
T('身份：西澳同名同区不认', !isClubPage('<p>Bayswater Tennis Club, Bayswater. Tennis West leagues</p>', 'Bayswater Tennis Club', 'Bayswater'));
T('身份：伦敦 / 美国同名不认', !isClubPage('<p>Chelsea Tennis Club · Kensington & Chelsea</p>', 'Chelsea Tennis Club', 'Chelsea') && !isClubPage('<p>Brighton Tennis Club Austin Texas</p>', 'Brighton Tennis Club', 'Brighton'));
T('政府页不深读；建站平台只在自己路径下；自己的域名不限', !scope('https://www.x.vic.gov.au/clubs/a')('https://www.x.vic.gov.au/events/b') && !scope('https://sites.google.com/site/abc/home')('https://sites.google.com/site/other') && scope('https://sites.google.com/site/abc/home')('https://sites.google.com/site/abc/social') && scope('https://club.org.au/')('https://club.org.au/x'));
const H = hrefs('<a href="/about">About</a><a href="/social">S</a><a href="https://cdn.other.com/News_social.pdf">n</a><a href="https://cdn.other.com/form.pdf">f</a><a href="https://other.com/social">x</a><a href="/a.jpg">j</a>', 'https://www.club.org.au/');
T('链接：同站 + 有关键词的外站 PDF', H.map(h => h.url).join() === 'https://www.club.org.au/about,https://www.club.org.au/social,https://cdn.other.com/News_social.pdf', H);
T('sitemap 地址', locs('<url><loc> https://a.au/social </loc></url><loc><![CDATA[https://a.au/x?a=1&amp;b=2]]></loc>').join() === 'https://a.au/social,https://a.au/x?a=1&b=2');
T('pdftotext 失败给空串', pdfText(Buffer.from('x'), () => ({ status: 1 })) === '' && pdfText(Buffer.from('x'), () => ({ status: 0, stdout: 'Social' })) === 'Social');

const site = { 'https://c.org.au/': ['text/html', '<a href="/news.pdf">Social newsletter</a><a href="https://play.tennis.com.au/social">social</a>'],
  'https://c.org.au/sitemap.xml': ['text/xml', '<loc>https://c.org.au/social-tennis</loc><loc>https://c.org.au/about</loc>'],
  'https://c.org.au/social-tennis': ['text/html', '<p>Social tennis</p><p>Friday 6pm - 8pm</p>'], 'https://c.org.au/news.pdf': ['application/pdf', 'PDF'] };
const asked = [], page = async u => { asked.push(u); const s = site[u]; return s ? { status: 'ok', type: s[0], html: s[1], buf: Buffer.from(s[1]), url: u } : { status: 'gone' } };
const g = await crawl('https://c.org.au/', { page, wait: async () => {}, pdf: () => 'Social hit\nSunday 3pm' });
T('深读：子页面、sitemap、PDF 都读到', g.pages === 3 && g.pdfs === 1 && g.lines.some(l => l.l === 'Friday 6pm - 8pm') && g.lines.some(l => l.l === 'Sunday 3pm'), g);
T('深读：禁抓站一次都不请求', !asked.some(u => u.includes('tennis.com.au')), asked);
T('深读：页数有上限', (await crawl('https://c.org.au/', { page, wait: async () => {}, limit: 1, pdf: () => '' })).pages === 1);

T('结束时间对不上', endDiffers('每周日 15:00–18:00', 'Sundays – 3.00pm to 5.00pm') && !endDiffers('每周五 18:00–20:00', 'Fridays – 6.00pm to 8.00pm') && !endDiffers('每周日 08:30–?', 'Sunday from 8.30am') && !endDiffers('每周一 08:30–10:00', 'between 8.30 and 10am'));
const j = judge([{ 编号: '1', 俱乐部: 'C', 现有时间: '每周日 15:00–18:00' }, { 编号: '2', 俱乐部: 'C', 现有时间: '每周五 18:00–20:00' }], ['Sundays 3pm to 5pm', 'Fridays 6pm to 8pm'].map(l => ({ l, url: 'u' })));
T('结束时间不同降为时间不同', j[0].level === 'differs' && j[1].level === 'match' && j[1].url === 'u', j);
T('汇总', summary([{ starts: ['u'], pages: 2, pdfs: 1, facts: 3, rows: j, found: [] }]).match === 1);
const at = (l, url = 'https://c.org.au/x') => ({ l, url });
const F = sessionsFrom([at('Social tennis Sundays 6-8pm'), at('Social tennis Sundays 6-8pm', 'https://c.org.au/news'), at('Wednesday and Friday 9-11am', 'https://c.org.au/social/'),
  at('Monday Mens Social Doubles Comp 7:30pm'), at('Fri 6 Nov social from 5.30pm'), at('Saturday competition 1pm'), at('Social every day 9am Monday to Sunday'), at('Thursday 9am'), at('Social every 3rd Sunday 2-4pm')]);
T('场次候选：星期 + 时间 + social；比赛、带日期、整周营业时间、无关行不算；两页同一场合并', F.map(x => `${x.day}@${x.start}`).join() === '7@18:00,3@09:00,5@09:00' && F[0].urls.length === 2, F);
T('场次候选：原文里的联系人名字不带出来', sessionsFrom([at('Social Monday 9am contact Sam')])[0].quote === 'Social Monday 9am contact …');

const bin = createFetcher({ types: /pdf/, resolve: async () => [{ address: '1.1.1.1' }], fetchImpl: async u => new Response(u.endsWith('robots.txt') ? '' : 'abcdef', { headers: { 'content-type': u.endsWith('robots.txt') ? 'text/plain' : 'application/pdf' } }), max: 3 });
const b = await bin('https://c.org.au/a.pdf');
T('抓取器：放开类型时给原始字节并限量', b.status === 'ok' && String(b.buf) === 'abc' && /pdf/.test(b.type), b);
T('抓取器：默认仍只收网页', (await createFetcher({ resolve: async () => [{ address: '1.1.1.1' }], fetchImpl: async () => new Response('x', { headers: { 'content-type': 'application/pdf' } }) })('https://c.org.au/a.pdf')).status !== 'ok');

const q = ask('C', [{ 现有时间: '每周三 19:00–21:00' }, { 现有时间: '每周六 ?–?' }]);
T('问题带编号和现有时间', q.includes('1. Wed from 19:00') && q.includes('2. Sat (time?)'), q);
const V = (t, n = 2) => parseReply(t, n).rows.map(r => r.verdict).join();
T('确认和停办', V('1 yes\n2. stopped') === 'confirm,stop');
const ch = parseReply('1) Wed 6.30pm-8.30pm $12\n2: no longer running', 2).rows[0];
T('改动要有唯一开始时间', ch.verdict === 'change' && ch.start === '18:30' && ch.fee === 12 && ch.days.join() === '3', ch);
T('带条件、疑问、多个时间、光说 no 都不认', ['1 yes but not in January', '1 Wed 7pm except holidays', '1 Wed 7pm?', '1 Wed 7pm and Fri 6pm', '1 no', '1 yes, now 8pm', '1 from March 7pm'].every(t => V(t, 1) === 'unclear'));
T('引用里的原问题不算回答', V(`Thanks!\nOn Mon, 5 Jan 2027 at 9:00 NBQ <a@b.c> wrote:\n> 1 yes\n> 2 stopped`) === 'unclear,unclear' && fresh('> 1 yes').length === 0);
T('同一号答两次不认；超出编号忽略', V('1 yes\n1 stopped\n7 yes') === 'unclear,unclear');
T('单场整句 yes；多场不认', V('Yes, all correct', 1) === 'confirm' && V('Yes, all correct') === 'unclear,unclear');
T('要求撤下', parseReply('Please remove us', 2).remove);

console.log(`social_discover: ${pass} passed, ${fail} failed`); process.exit(fail ? 1 : 0);
