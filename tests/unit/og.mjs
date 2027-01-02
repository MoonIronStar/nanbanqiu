// 分享链接卡片（server/og）：文案规则、head 改写（转义、补标签）、通用兜底、整页处理（用仓库里的手机端 / 网页端页面当资源）
import fs from 'node:fs'; import path from 'node:path'; import { fileURLToPath } from 'node:url';
import { dayText, ogTitle, ogDesc, rewriteHead, cardFor, fromApiGame, BRAND, WALLS, fromApiWall, COURTS, fromApiCourt, AO, aoKeyOf, aoCodeOf, fromApiAoSession, fromApiAoMeet } from '../../server/og/card.mjs';
import { sharePage } from '../../server/og/page.mjs';
import { FILES } from '../../tools/site.mjs';
const ROOT = path.resolve(path.dirname(fileURLToPath(import.meta.url)), '..', '..');
let pass = 0, fail = 0; const T = (n, ok, x) => { ok ? pass++ : fail++; if (!ok) console.log('FAIL ' + n + (x !== undefined ? ' ' + JSON.stringify(x).slice(0, 300) : '')) };
const API0 = { share_code: 'Zz9k', starts_at: '2026-10-29T07:30:00Z', short_name: 'Tennis World', game_type: 'doubles', capacity: 4, filled: 2, utr_min: 3, utr_max: 4, host_nickname: 'Han', host_utr: 4 };
const NOW = new Date('2026-10-29T08:00:00+11:00');   // 墨尔本周四
T('日期一律写绝对日期，不写今天 / 明晚（#997 §3 D：聊天软件会缓存预览）', [-2, 0, 1, 2, 7].map(o => dayText(o, NOW)).join() === '10月27日 周二,10月29日 周四,10月30日 周五,10月31日 周六,11月5日 周四', [-2, 0, 1, 2, 7].map(o => dayText(o, NOW)));
T('跨年带年份', dayText(70, NOW) === '2027年1月7日 周四', dayText(70, NOW));
T('按墨尔本日期算（UTC 还是前一天时）', dayText(0, new Date('2026-10-28T14:30:00Z')) === '10月29日 周四');
const G = { code: 'x', o: 0, t: '18:00', v: 'South Camberwell TC', type: 'singles', spots: 1, lvl: '4.5', host: 'Han Liu', hu: '4.5' };
T('标题：缺位', ogTitle(G, NOW) === '10月29日 周四 18:00 · South Camberwell TC · 缺1位球友 · UTR 4.5', ogTitle(G, NOW));
T('标题：已满员', ogTitle({ ...G, spots: 0 }, NOW) === '10月29日 周四 18:00 · South Camberwell TC · 已满员');
T('描述', ogDesc(G) === '单打｜发起人 Han Liu UTR 4.5' && ogDesc({ ...G, type: 'doubles' }).startsWith('双打｜') && ogDesc({ ...G, type: 'rally' }).startsWith('拉球｜'));
T('已取消 / 已结束：标题不写「缺N位」（#316）', ogTitle({ ...G, closed: '已取消' }, NOW) === '10月29日 周四 18:00 · South Camberwell TC · 已取消' && ogTitle({ ...G, closed: '已结束' }, NOW).endsWith('已结束'));
T('发起人 UTR 为空：描述不写 0.0（#316）', ogDesc({ ...G, hu: '' }) === '单打｜发起人 Han Liu' && !/0\.0/.test(fromApiGame({ ...API0, host_utr: null }, NOW).hu) && ogDesc(fromApiGame({ ...API0, host_utr: null }, NOW)) === '双打｜发起人 Han');
T('接口球局状态 cancelled / completed → closed', fromApiGame({ ...API0, status: 'cancelled' }, NOW).closed === '已取消' && fromApiGame({ ...API0, status: 'completed' }, NOW).closed === '已结束' && fromApiGame({ ...API0, status: 'open' }, NOW).closed === '');
const H = '<head><title>旧</title><meta property="og:title" content="旧标题"><meta property="og:image" content="x"></head><body></body>';
const R = rewriteHead(H, { title: 'A "引号" <b> & c', desc: 'd', image: 'https://e/i.png', url: 'https://e/g/1' });
T('改写：标题换掉、引号和尖括号转义', /<meta property="og:title" content="A &quot;引号&quot; &lt;b&gt; &amp; c">/.test(R) && !/旧标题/.test(R) && /<title>A &quot;引号&quot; &lt;b&gt; &amp; c<\/title>/.test(R), R);
T('改写：缺的标签补上（描述 / url / site_name），不重复', /og:description" content="d"/.test(R) && /og:url" content="https:\/\/e\/g\/1"/.test(R) && /og:site_name" content="南伴球"/.test(R) && (R.match(/og:title/g) || []).length === 1 && (R.match(/og:image/g) || []).length === 1);
const R2 = rewriteHead(H, { title: "Park $' $& $`", desc: 'd$&', image: 'i', url: 'u' });
T('改写：用户输入里的 $\' $& 不被当替换模式（文档不被塞进标签）', R2.includes("content=\"Park $' $&amp; $`\"") && (R2.match(/<body>/g) || []).length === 1 && R2.length < H.length + 600, R2);
const D = { games: [G], users: [{ no: 7, name: 'Grace Lin', ntrp: '3.5' }] };
const c1 = cardFor('g', 'x', D, 'https://nanbanqiu.app', '/g/x', NOW);
T('分享码对得上：球局自己的卡片，图片是同域名的图标', c1.title === ogTitle(G, NOW) && c1.image === 'https://nanbanqiu.app/icons/og-share.jpg' && c1.url === 'https://nanbanqiu.app/g/x', c1);
const c2 = cardFor('g', 'nope', D, 'https://nanbanqiu.app', '/g/nope', NOW);
T('分享码不存在：品牌通用卡片（不报错、不露别的球局）', c2.title === BRAND.title && c2.desc === BRAND.desc, c2);
const c3 = cardFor('p', '0007', D, 'https://nanbanqiu.app', '/p/0007', NOW);
T('球员卡：名字只取第一个词 + UTR，编号前导 0 也认', c3.title === 'Grace · UTR 3.5' && !/Lin/.test(c3.title + c3.desc), c3);
const files = { '/pwa.html': fs.readFileSync(path.join(ROOT, '南伴球_PWA.html')), '/web.html': fs.readFileSync(path.join(ROOT, '南伴球_Web.html')) };
const env = { ASSETS: { fetch: async req => { const p = new URL(req.url).pathname; return files[p] ? new Response(files[p], { headers: { 'content-type': 'text/html' } }) : new Response('nf', { status: 404 }) } } };
const req = (u, ua) => new Request('https://nanbanqiu.app' + u, { headers: { 'user-agent': ua } });
const MOB = 'Mozilla/5.0 (iPhone; CPU iPhone OS 18_0 like Mac OS X) Mobile/15E148', DESK = 'Mozilla/5.0 (Macintosh; Intel Mac OS X 10_15_7) Chrome/130';
let r = await sharePage('g', 'x', req('/g/x?s=wx', MOB), env, D), t = await r.text();
T('整页：选排版壳（和 /melbourne/ 同一个）+ 这条球局的卡片，网址不变，不缓存；不再按 UA 选页面', r.status === 200 && /document\.write/.test(t) && /\(hover: none\) and \(pointer: coarse\)/.test(t) && /og:title" content="[^"]*South Camberwell TC/.test(t) && /no-store/.test(r.headers.get('cache-control')), r.status);
r = await sharePage('g', 'x', req('/g/x', DESK), env, D); const t2 = await r.text();
T('整页：手机和电脑 UA 拿到同一个壳（分辨在浏览器里做）', t2 === t);
r = await sharePage('p', 'x', req('/p/x', MOB), { ASSETS: { fetch: async () => new Response('x', { status: 500 }) } }, D);
T('整页：不依赖静态资源服务（资源取不到也照常给壳）', r.status === 200);
// 真实球局（接口版）：时间按墨尔本、缺位 = 容量 - 已加入、水平范围；查不到 / 出错退回演示快照或通用卡片
const API = { share_code: 'Zz9k', starts_at: '2026-10-29T07:30:00Z', short_name: 'Tennis World', game_type: 'doubles', capacity: 4, filled: 2, utr_min: 3, utr_max: 4, host_nickname: 'Han', host_utr: 4 };   // 墨尔本 10-29 18:30（今晚）
const ag = fromApiGame(API, NOW);
T('接口球局 → 卡片字段：10月29日 18:30、缺 2 位、UTR 3.0–4.0', ag.o === 0 && ag.t === '18:30' && ag.spots === 2 && ag.lvl === '3.0–4.0' && ag.host === 'Han' && ag.hu === '4.0' && ogTitle(ag, NOW) === '10月29日 周四 18:30 · Tennis World · 缺2位球友 · UTR 3.0–4.0', ag);
T('接口球局：水平不限 / 单一值 / 已满', fromApiGame({ ...API, utr_min: 1, utr_max: 16 }, NOW).lvl === '不限' && fromApiGame({ ...API, utr_min: 4, utr_max: 4 }, NOW).lvl === '4.0' && fromApiGame({ ...API, filled: 4 }, NOW).spots === 0);
r = await sharePage('g', 'Zz9k', req('/g/Zz9k', MOB), env, D, async () => ag); t = await r.text();
T('整页：真实球局的分享链接带这条球局自己的标题（不是通用卡片）', /og:title" content="[^"]*日 周. 18:30 · Tennis World/.test(t) && !t.includes(BRAND.desc), t.slice(0, 0));
r = await sharePage('g', 'Zz9k', req('/g/Zz9k', MOB), env, D, async () => { throw new Error('超时') }); t = await r.text();
T('整页：接口出错 → 退回通用卡片，不报错', r.status === 200 && t.includes(BRAND.title));
T('链接卡片图（og:image）在站点发布清单里（11-16：新图没登记，线上落回首页、微信没图）', Object.prototype.hasOwnProperty.call(FILES, BRAND.image.replace(/^\//, '')), BRAND.image);
// 地图地点（ADR 0033，/w/编号）：问到已验证的点 → 名字 · 区 · 墨尔本网球墙；没名字用类型；没通过审核 / 查不到 / 出错 → 通用地图卡片；感受原文不进卡片
{ const P = { no: 12, status: 'verified', kind: 'spot', name: '', suburb: 'Fitzroy', feels: 3, last: { body: '私人感受原文' } };
  let w = await sharePage('w', '12', req('/w/12', MOB), env, D, async () => fromApiWall(P)), wt = await w.text();
  T('/w/编号：已验证的点 → 自己的卡片（没名字用类型）', w.status === 200 && wt.includes('适合对墙打 · Fitzroy · 墨尔本网球墙') && wt.includes('3 位球友写了感受') && !wt.includes('私人感受原文'));
  T('/w/编号：待审核 / 驳回的点不给卡片（fromApiWall 只认 verified）', fromApiWall({ ...P, status: 'pending' }) === null && fromApiWall(null) === null);
  w = await sharePage('w', '99', req('/w/99', MOB), env, D, async () => { throw new Error('超时') }); wt = await w.text();
  T('/w/编号：接口出错 → 通用地图卡片，不报错', w.status === 200 && wt.includes(WALLS.title) && w.headers.get('x-robots-tag') === 'noindex, nofollow');
  T('有名字的点：名字打头', cardFor('w', '5', { walls: [{ no: 5, kind: 'wall', name: 'Princes Park 练习墙', suburb: 'Carlton North', feels: 0 }] }, 'https://x', '/w/5').title === 'Princes Park 练习墙 · Carlton North · 墨尔本网球墙') }
// 第二层公共球场（/c/编号、/melbourne/courts）：名字 · 区 · 墨尔本公共网球场；描述是速览，值不认识就不写；只认已验证的点
{ const C = { no: 3, status: 'verified', name: 'Edinburgh Gardens 球场', suburb: 'Fitzroy North', feels: 2, attrs: { fee: 'free', book: 'walkin', light: 'yes', courts: '2', surface: 'syn' } };
  const c = cardFor('c', '3', { courts: [fromApiCourt(C)] }, 'https://x', '/c/3');
  T('/c/编号：名字 · 区 · 墨尔本公共网球场，描述带速览和感受数', c.title === 'Edinburgh Gardens 球场 · Fitzroy North · 墨尔本公共网球场' && c.desc.startsWith('免费 · 不用约 · 有灯 · 2 片｜2 位球友'), c);
  T('/c/编号：乱填的值不进卡片、待审核不给卡片、整张地图用通用卡片', cardFor('c', '3', { courts: [fromApiCourt({ ...C, feels: 0, attrs: { fee: '<b>', courts: '99' } })] }, 'https://x', '/c/3').desc.startsWith('公共球场｜')
    && fromApiCourt({ ...C, status: 'pending' }) === null && cardFor('courts', '', {}, 'https://x', '/melbourne/courts').title === COURTS.title) }
// 一起看澳网（E5，/a/码）：场次 20270120n、约看 = 帖子编号去掉横线；只写绝对日期；帖子正文不进卡片；找不到 / 出错用一起看澳网通用卡片
{ const N = new Date('2026-12-27T10:00:00+11:00'), U = '0b6f1c2e-3a4d-4e5f-8a9b-0c1d2e3f4a5b';
  T('码 ↔ 键：场次和约看都能来回换，乱码不认', aoCodeOf('2027-01-20:n') === '20270120n' && JSON.stringify(aoKeyOf('20270120n')) === JSON.stringify({ t: 's', k: '2027-01-20:n' })
    && JSON.stringify(aoKeyOf(aoCodeOf(U))) === JSON.stringify({ t: 't', k: U }) && [null, '', '2027012n', '20270120x', 'ZZ', aoCodeOf(U).toUpperCase()].every(x => aoKeyOf(x) === null));
  const DOC = { sessions: [{ key: '2027-01-20:n' }, { key: '2027-01-21:d' }], matches: [{ session: '2027-01-20:n', status: 'set' }, { session: '2027-01-20:n', status: 'moved' }, { session: '2027-01-20:n', status: 'over' }, { session: '2027-01-21:d', status: 'set' }] };
  let c = cardFor('a', '20270120n', { ao: [fromApiAoSession(DOC, '2027-01-20:n')] }, 'https://x', '/a/20270120n', N);
  T('/a/场次：跨年带年份、周几、夜场；描述写已公布几场（不算已结束的）', c.title === '2027年1月20日 周三 夜场 · 一起看澳网' && c.desc.startsWith('已公布 2 场比赛 · 看赛程') && c.url === 'https://x/a/20270120n', c);
  T('/a/场次：没公布比赛只写看赛程；配置里没有的场次 → null', cardFor('a', '20270121d', { ao: [{ key: '2027-01-21:d', matches: 0 }] }, 'https://x', '/a/20270121d', new Date('2027-01-02T10:00:00+11:00')).title === '1月21日 周四 日场 · 一起看澳网'
    && cardFor('a', '20270121d', { ao: [{ key: '2027-01-21:d', matches: 0 }] }, 'https://x', '/a/20270121d', N).desc.startsWith('看赛程') && fromApiAoSession(DOC, '2027-01-22:n') === null && fromApiAoSession(null, '2027-01-20:n') === null);
  const R = { post: { id: U, session_key: '2027-01-20:n', body: '私人帖子正文', meet: { at: '18:30', place: '东门', capacity: 4, members: 2, closed: false, cancelled: false } } };
  c = cardFor('a', aoCodeOf(U), { ao: [fromApiAoMeet(R)] }, 'https://x', '/a/' + aoCodeOf(U), N);
  T('/a/约看：场次 · 还差几人；描述是碰头时间地点和几人一组；不带帖子正文', c.title === '约一起看 · 2027年1月20日 周三 夜场 · 还差 2 人' && c.desc === '18:30 在东门碰头 · 4 人一组｜点开加入搭子组' && !(c.title + c.desc).includes('私人帖子正文'), c);
  const st = m => cardFor('a', aoCodeOf(U), { ao: [fromApiAoMeet({ post: { ...R.post, meet: { ...R.post.meet, ...m } } })] }, 'https://x', '/', N).title;
  T('/a/约看：人齐了 / 已结束 / 已取消（取消优先）/ 不限人数不写人数', st({ members: 4 }).endsWith(' · 人齐了') && st({ closed: true }).endsWith(' · 已结束') && st({ closed: true, cancelled: true }).endsWith(' · 已取消') && st({ capacity: null }).endsWith('夜场'));
  T('/a/约看：不是约看帖 / 没场次 → null', fromApiAoMeet({ post: { ...R.post, meet: undefined } }) === null && fromApiAoMeet({ post: { ...R.post, session_key: null } }) === null && fromApiAoMeet(null) === null);
  let w = await sharePage('a', '20270120n', req('/a/20270120n', MOB), env, D, async () => fromApiAoSession(DOC, '2027-01-20:n')), wt = await w.text();
  T('/a/码 整页：应用壳 + 这一场自己的卡片、不缓存、不进搜索', w.status === 200 && /一起看澳网/.test(wt) && /已公布 2 场比赛/.test(wt) && /document\.write/.test(wt) && /no-store/.test(w.headers.get('cache-control')) && w.headers.get('x-robots-tag') === 'noindex, nofollow');
  w = await sharePage('a', 'nope', req('/a/nope', MOB), env, D, async () => { throw new Error('超时') }); wt = await w.text();
  T('/a/码 整页：接口出错 / 乱码 → 一起看澳网通用卡片，不报错', w.status === 200 && wt.includes(AO.title) && wt.includes(AO.desc)) }
console.log(`og: ${pass} passed, ${fail} failed`); process.exit(fail ? 1 : 0);
