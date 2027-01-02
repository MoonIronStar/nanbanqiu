// Club Social 来源检查（ADR 0036）：抽事实、座机、robots、内网地址拦截、抓取结果分类、上报流程和摘要。全部用夹具和假的网络 / 假库，不联网。
import fs from 'fs'; import path from 'path'; import { fileURLToPath, pathToFileURL } from 'url';
const HERE = path.dirname(fileURLToPath(import.meta.url)), DIR = process.env.NBQ_DIR || path.join(HERE, '..', '..');
const mod = f => import(pathToFileURL(path.join(DIR, 'server/social', f)).href);
const { facts, factsHash, landline, textLines, contacts } = await mod('extract.mjs'), { privateIp, safeUrl, allowed, createFetcher } = await mod('fetch.mjs'), { run, summary, broken } = await mod('watch.mjs'), { RULE } = await import('../../server/social/verify.mjs');
let pass = 0, fail = 0; const T = (n, ok, x) => { ok ? pass++ : fail++; if (!ok) console.log('FAIL ' + n + (x !== undefined ? ' ' + JSON.stringify(x).slice(0, 600) : '')) };
const HTML = fs.readFileSync(path.join(DIR, 'tests/fixtures/social/club.html'), 'utf8');

const f = facts(HTML);
T('抽到星期时间、价格、停办三类行', f.some(x => /Wednesday nights 7:00pm – 9:00pm/.test(x)) && f.some(x => /\$10/.test(x)) && f.some(x => /No social/.test(x)), f);
T('脚本、样式、head、页脚版权里的字不算', !f.some(x => /\$99|\$5|founded|©/.test(x)), f);
T('手机号和邮箱抹掉再存', f.some(x => /Ladies morning/.test(x)) && !f.some(x => /0412|example\.org/.test(x)), f);
T('和 social 无关的段落不收', !textLines(HTML).filter(x => /sponsors/.test(x)).some(x => f.includes(x)));
T('指纹：同样内容同指纹，时间变了指纹变', factsHash(f) === factsHash(facts(HTML)) && factsHash(f) !== factsHash(facts(HTML.replace('7:00pm &ndash;', '7:30pm &ndash;'))) && /^[0-9a-f]{64}$/.test(factsHash(f)));
T('页面别处的改动不影响指纹', factsHash(facts(HTML.replace('founded in 1958', 'founded in 1960'))) === factsHash(f));
T('读不出事实 = 没有指纹', factsHash(facts('<p>Welcome</p>')) === null);
T('条数和长度有上限', facts('<p>social</p>' + Array.from({ length: 80 }, (_, i) => `<p>social Monday ${i} ${'x'.repeat(200)}</p>`).join('')).length === 40 && facts(`<p>social Monday ${'长'.repeat(200)}</p>`)[0].length === 120);
T('座机：唯一的一个才认，传真不算', landline(HTML) === '(03) 9555 1234', landline(HTML));
T('座机：两个不同号说不清 → 不认；手机号从不认', landline('<p>03 9111 1111</p><p>03 9222 2222</p>') === null && landline('<p>Call 0412 345 678</p>') === null);
T('座机：同一个号两种写法算一个；1300 认', landline('<p>(03) 9111 1111</p><p>+61 3 9111 1111</p>') !== null && landline('<p>1300 123 456</p>') === '1300 123 456');

const cc = contacts('<a href="mailto:Secretary@club.org.au">mail</a> coach john.smith@gmail.com <a href="https://www.facebook.com/sharer/sharer.php?u=x">s</a> <a href="https://facebook.com/ourclub/">fb</a> <a href="https://instagram.com/ourclub">ig</a><script>info@tracker.io</script>');
T('俱乐部邮箱和社交链接：个人邮箱、分享链接、脚本里的不认', cc.email === 'secretary@club.org.au' && cc.social === 'https://www.facebook.com/ourclub', cc);
T('两个不同的职务邮箱说不清 → 不认', contacts('info@a.org secretary@a.org').email === null && contacts('<p>x</p>').social === null);

T('内网地址认得出', ['127.0.0.1', '10.1.2.3', '192.168.0.1', '169.254.169.254', '172.16.0.1', '0.0.0.0', '::1', 'fd00::1', 'fe80::1', '::ffff:127.0.0.1'].every(privateIp) && !privateIp('8.8.8.8') && !privateIp('2606:4700::1111'));
const pub = async () => [{ address: '93.184.216.34' }], priv = async () => [{ address: '10.0.0.1' }];
T('网址检查：只收公网 http(s)', !!(await safeUrl('https://club.example.org/a', pub)) && !(await safeUrl('ftp://club.example.org', pub)) && !(await safeUrl('http://localhost/x', pub))
  && !(await safeUrl('http://169.254.169.254/', pub)) && !(await safeUrl('https://club.example.org', priv)) && !(await safeUrl('https://u:p@club.example.org', pub)) && !(await safeUrl('https://club.example.org:8080', pub)));

const R = 'User-agent: *\nDisallow: /private\nAllow: /private/social\n\nUser-agent: BadBot\nDisallow: /';
T('robots：最长匹配', allowed(R, '/social') && !allowed(R, '/private/x') && allowed(R, '/private/social') && allowed('', '/x'));
T('robots：点名我们的那组优先', !allowed('User-agent: NanbanqiuBot\nDisallow: /\n\nUser-agent: *\nDisallow:', '/x'));
T('robots：通配和结尾', !allowed('User-agent: *\nDisallow: /*.pdf$', '/a/b.pdf') && allowed('User-agent: *\nDisallow: /*.pdf$', '/a/b.pdfx'));

const res = (status, body = '', h = {}) => ({ status, ok: status >= 200 && status < 300, headers: new Headers({ 'content-type': 'text/html', ...h }), body: (async function* () { yield Buffer.from(body) })() });
const net_ = map => { const seen = []; const fn = async u => { seen.push(u); const v = map[u] ?? (u.endsWith('/robots.txt') ? res(404) : res(404)); return typeof v === 'function' ? v() : v }; fn.seen = seen; return fn };
let n = net_({ 'https://a.example.org/s': res(200, HTML) });
let r = await createFetcher({ fetchImpl: n, resolve: pub })('https://a.example.org/s');
T('抓到页面', r.status === 'ok' && r.html.includes('Social Tennis'), r.status);
const st = async (map, url = 'https://a.example.org/s') => (await createFetcher({ fetchImpl: net_(map), resolve: async h => h === 'evil.example.org' ? priv() : pub() })(url)).status;
T('404 = gone，403 / 429 = blocked，500 = error，PDF = error', await st({}) === 'gone' && await st({ 'https://a.example.org/s': res(403) }) === 'blocked' && await st({ 'https://a.example.org/s': res(429) }) === 'blocked'
  && await st({ 'https://a.example.org/s': res(500) }) === 'error' && await st({ 'https://a.example.org/s': res(200, 'x', { 'content-type': 'application/pdf' }) }) === 'error');
T('robots 不让抓 = blocked', await st({ 'https://a.example.org/robots.txt': res(200, 'User-agent: *\nDisallow: /s', { 'content-type': 'text/plain' }), 'https://a.example.org/s': res(200, HTML) }) === 'blocked');
n = net_({ 'https://a.example.org/s': res(301, '', { location: 'http://evil.example.org/x' }) });
r = await createFetcher({ fetchImpl: n, resolve: async h => h === 'evil.example.org' ? priv() : pub() })('https://a.example.org/s');
T('跳到内网地址：不跟', r.status === 'error' && !n.seen.some(u => u.includes('evil') && !u.endsWith('robots.txt')), n.seen);
T('跳转正常跟、超过 3 次放弃', await st({ 'https://a.example.org/s': res(302, '', { location: '/t' }), 'https://a.example.org/t': res(200, HTML) }) === 'ok'
  && await st({ 'https://a.example.org/s': () => res(302, '', { location: '/s' }) }) === 'error');
T('网络异常 = error', (await createFetcher({ fetchImpl: async () => { throw new Error('boom') }, resolve: pub })('https://a.example.org/s')).status === 'error');

T('robots.txt 跳转了也照样守', await st({ 'https://a.example.org/robots.txt': res(301, '', { location: 'https://www.a.example.org/robots.txt' }), 'https://www.a.example.org/robots.txt': res(200, 'User-agent: *\nDisallow: /s', { 'content-type': 'text/plain' }), 'https://a.example.org/s': res(200, HTML) }) === 'blocked');
const dns = Object.assign(new TypeError('fetch failed'), { cause: { code: 'ENOTFOUND' } });
T('域名没了 = gone（连续 3 次会提醒后台）', (await createFetcher({ fetchImpl: async () => { throw dns }, resolve: pub })('https://a.example.org/s')).status === 'gone');

const fakeDb = (due, changed = false) => { const sent = []; return { sent, query: async (sql, p) => { if (sql.includes('watch_due')) return { rows: [{ r: due }] }; sent.push(JSON.parse(p[0])); return { rows: [{ r: { changed } }] } } } };
const due = [{ id: 'i1', url: 'https://a.example.org/s', venue: 'Alpha', hash: null }, { id: 'i2', url: 'https://a.example.org/gone', venue: 'Beta', hash: 'x' }];
const page = async u => u.endsWith('/s') ? { status: 'ok', html: HTML } : { status: 'gone' };
let waits = 0, db = fakeDb(due, true), o = await run(db, { page, wait: async () => { waits++ } });
T('逐个上报：读到的带事实、指纹、座机，打不开的只带状态', db.sent.length === 2 && db.sent[0].facts.length > 0 && db.sent[0].hash && db.sent[0].phone === '(03) 9555 1234' && db.sent[1].status === 'gone' && !db.sent[1].facts, db.sent);
T('同一主机两次之间等一下', waits === 1);
T('结果计数和变化名单', o.ok === 1 && o.gone === 1 && o.changed.includes('Alpha') && o.failed[0].startsWith('Beta'), o);
db = fakeDb([{ ...due[0], hash: 'f'.repeat(64) }]); o = await run(db, { page, dry: true, wait: async () => {} });
T('试跑：不写库，但报出哪家变了', db.sent.length === 0 && o.changed.join() === 'Alpha', o);
const bad = { sent: [], query: async (sql, p) => { if (sql.includes('watch_due')) return { rows: [{ r: due }] }; const x = JSON.parse(p[0]); if (x.id === 'i1') throw new Error('invalid'); bad.sent.push(x); return { rows: [{ r: { changed: false } }] } } };
o = await run(bad, { page, wait: async () => {} }).catch(e => ({ threw: e.message }));
T('一家上报失败：记 error，其余照常', !o.threw && bad.sent.length === 1 && o.error === 1 && o.ok === 0 && o.failed.some(x => x.startsWith('Alpha')), o);
o = { due: 2, ok: 1, gone: 1, blocked: 0, error: 0, empty: 0, changed: ['Alpha'], failed: ['Beta（gone）'] };
const H = { sessions: { active: 3, draft: 5, paused: 0, seasonal_off: 0, ended: 0 }, fresh: { fresh: 3, aging: 0, stale: 0 }, due: 1, overdue: 0, pending: 2, pending_oldest_days: 1, venues_without_phone: 3, problems: { active_without_times: 0, active_on_closed_venue: 0 } };
T('摘要：一切正常没有告警', summary(o, H, false).alerts.length === 0);
T('摘要：过期、积压、数据问题各算一条', summary(o, { ...H, overdue: 2, pending_oldest_days: 9, problems: { active_without_times: 1, active_on_closed_venue: 0 } }, false).alerts.length === 3);
T('积压告警：有 20270307 只看要先处理的，导入积压不报', !summary(o, { ...H, pending_oldest_days: 30, queue: { n: 0, oldest_days: 0 } }, false).alerts.length
  && (s => s.alerts.length === 1 && /要先处理的待审 2 条/.test(s.alerts[0]))(summary(o, { ...H, queue: { n: 2, oldest_days: 8 } }, false)) && !summary(o, { ...H, queue: { n: 2, oldest_days: 7 } }, false).alerts.length);
T('过半出错才算坏（4 个以上）', broken({ due: 4, error: 3, gone: 0 }) && !broken({ due: 3, error: 3, gone: 0 }) && !broken({ due: 10, error: 5, gone: 0 }) && broken({ due: 10, error: 2, gone: 4 }));
// 独立复核（#1827）找到的三处
T('手机号各种分隔写法都抹掉', ['0412.345.678', '04 1234 5678', '(0412) 345 678', '+61 (0) 412 345 678', '+61412345678'].every(m => !/\d{3}/.test(facts(`<p>social Monday call ${m}</p>`)[0].replace('social Monday call', ''))), ['0412.345.678', '04 1234 5678', '(0412) 345 678', '+61 (0) 412 345 678'].map(m => facts(`<p>social Monday call ${m}</p>`)[0]));
T('robots：同名的几个组合并看', !allowed('User-agent: *\nDisallow: /a\n\nUser-agent: *\nDisallow: /club', '/club'));
T('robots：别人的组（bot、空名）不算针对我们', !allowed('User-agent: bot\nAllow: /\n\nUser-agent:\nAllow: /\n\nUser-agent: *\nDisallow: /', '/x'));
const page200 = res(200, HTML);
T('robots 读不到（500 / 503 / 429）= 不抓页面', (await Promise.all([500, 503, 429].map(async c => { const m = net_({ 'https://a.example.org/robots.txt': res(c), 'https://a.example.org/s': res(200, HTML) }); const r = await createFetcher({ fetchImpl: m, resolve: pub })('https://a.example.org/s'); return r.status === 'error' && !m.seen.includes('https://a.example.org/s') }))).every(Boolean));
// 告警步骤：GitHub 默认 bash -e，只有测试库摘要时也要能拼出正文
const { execFileSync } = await import('child_process'); const os = await import('os');
const yml = fs.readFileSync(path.join(DIR, '.github/workflows/metrics.yml'), 'utf8'), job = yml.slice(yml.indexOf('\n  social-watch:'), yml.indexOf('免费公共网球场收集（所有者'));
const line = job.split('\n').find(l => l.trim().startsWith('body="$(for f in stg prod')).trim();
const tmp = fs.mkdtempSync(path.join(os.tmpdir(), 'sw-')); fs.writeFileSync(path.join(tmp, 'stg.md'), '测试库摘要');
let out = ''; try { out = execFileSync('bash', ['-e', '-c', line + '; printf %s "$body"'], { env: { ...process.env, RUNNER_TEMP: tmp, GITHUB_SERVER_URL: 'u', GITHUB_REPOSITORY: 'r', GITHUB_RUN_ID: '1' } }).toString() } catch (e) { out = 'EXIT ' + e.status }
T('告警正文：只有一份摘要时不中途退出', out.includes('测试库摘要'), out);
T('改页演练不碰正式库', /if: vars\.NBQ_SOCIAL_WATCH_PROD == '1' && [^\n]*inputs\.watch != 'social-change'\n/.test(job));
T('抓取出错时摘要仍写进运行页', !/watch\.mjs; rc=\$\?/.test(job) && (job.match(/watch\.mjs \|\| rc=\$\?/g) || []).length === 2);
// 12-31 起 TA / ClubSpark 页面默认照常抓（#2123 程序读过原页可放行；守 robots）
{ const tdb = fakeDb([{ id: 't1', url: 'https://play.tennis.com.au/x/social', venue: 'Ta', hash: null }, { id: 't2', url: 'https://ta2.clubspark.com.au:443/y', venue: 'Tb', hash: null }, { id: 't3', url: 'https://club.example.org/s', venue: 'C', hash: null }]);
  const to = await run(tdb, { page: createFetcher({ fetchImpl: net_({ 'https://play.tennis.com.au/x/social': res(200, HTML), 'https://ta2.clubspark.com.au/y': res(403, ''), 'https://club.example.org/s': res(200, HTML) }), resolve: pub }), wait: async () => {}, dry: true });
  T('TA / ClubSpark 页面单独计数（官网不算进去）', to.ta.due === 2 && to.ta.ok === 1 && to.ta.blocked === 1, to.ta);
  T('摘要里有 TA 一行；没有 TA 来源时不出这一行', summary(to, H, true).text.includes('Tennis Australia / ClubSpark 页面：到期 2，读到 1、不让抓 1') && !summary({ ...to, ta: { due: 0 } }, H, true).text.includes('Tennis Australia'), summary(to, H, true).text) }
{ // 逐场比对（20270225）：读到的来源下的草稿和页面事实比对，上报给后台整批通过当证据；试跑不写
  const mkDb = (extra = []) => { const sent = []; return { sent, query: async (sql, p) => {
    if (sql.includes('watch_due')) return { rows: [{ r: [{ id: 'm1', url: 'https://m.example.org/s', venue: 'M', hash: null }, { id: 'm2', url: 'https://m.example.org/gone', venue: 'N', hash: null }] }] };
    if (sql.includes('session_times')) return { rows: [{ r: [{ session: 's1', source: 'm1', rev: 3, when: '每周三 19:00' }, { session: 's2', source: 'm1', rev: 1, when: '每周三 20:30' }, ...extra] }] };
    sent.push([sql.includes('session_reads') ? 'reads' : 'report', JSON.parse(p[0])]); return { rows: [{ r: { changed: false } }] } } } };
  const OPEN = HTML.replace(/No social over the Christmas break[^<]*/, '');   // 夹具写着圣诞停办：新规则下不算吻合（#1988）
  const mp = async u => u.endsWith('/s') ? { status: 'ok', html: OPEN } : { status: 'gone' };
  let mdb = mkDb(), mo = await run(mdb, { page: mp, wait: async () => {}, reads: true });
  const rr = (mdb.sent.find(x => x[0] === 'reads') || [])[1] || [];
  T('逐场比对：时间对上算吻合、对不上算时间不同，带版本和原文；只问读到的来源', rr.length === 2 && rr[0].level === 'match' && rr[0].rev === 3 && rr[0].rule === RULE && /Wednesday/i.test(rr[0].line) && rr[1].level === 'differs' && mo.matched === 1 && mo.compared === 2, rr);
  T('摘要里有逐场比对一行', summary(mo, H, false).text.includes('逐场比对：草稿 2 场，和原页吻合 1 场'));
  { const cdb = mkDb([{ session: 's3', source: 'm1', no: 9, rev: 1, when: '每周三 19:00', visitors: 'yes' }]), far = '<p>Closed from 20 December</p>' + '<p>x</p>'.repeat(9);
    const co = await run(cdb, { page: async u => { const r = await mp(u); return r.html ? { ...r, html: far + r.html } : r }, wait: async () => {}, reads: true });
    const cr = cdb.sent.find(x => x[0] === 'reads')[1], f = cdb.sent.find(x => x[0] === 'report')[1].facts;
    T('页头写着停办：不算吻合，摘要点名；指纹用的事实行不变（不会触发熔断）', co.matched === 0 && cr[2].level === 'conflict' && /Closed from 20/.test(cr[2].line) && summary(co, H, false).text.includes('#9（停办；页面 `Closed from … December`）') && !f.some(x => /Closed from 20/.test(x)), [cr, f]); }
  { // 已上线的也比对（20270302）：分开计数；对不上的带原因和批次上报，摘要点名
    const on = (session, no, when, x = {}) => ({ session, source: 'm1', rev: 1, no, when, status: 'active', ...x });
    const ldb = mkDb([on('s4', 11, '每周三 19:00'), on('s5', 12, '每周三 20:30'), on('s6', 13, '每周三 19:00', { fee_visitor: 99 }), on('s7', 14, '每周日 06:00')]);
    const lo = await run(ldb, { page: mp, wait: async () => {}, reads: true, runId: '2027-01-03T00:00:00Z' }), lr = ldb.sent.find(x => x[0] === 'reads')[1], lt = summary(lo, H, false).text;
    T('已上线比对：和草稿分开计数', lo.compared === 2 && lo.matched === 1 && lo.live.n === 4 && lo.live.matched === 1 && !lo.conflict.length, lo);
    T('已上线比对：对不上的带原因、批次上报；吻合和没提的不带原因', lr[3].why === '时间不同' && lr[4].why === '价格不同' && !lr[2].why && !lr[5].why && lr.every(x => x.run === '2027-01-03T00:00:00Z'), lr);
    T('已上线比对：摘要单独一行，点名对不上的', lt.includes('逐场比对：草稿 2 场，和原页吻合 1 场') && /已上线逐场比对：4 场，和原页吻合 1 场；对不上 2 场[^\n]*#12（时间不同；[^\n]*#13（价格不同；上线 会员 没写 \/ 外人 99/.test(lt), lt); }
  mdb = mkDb(); mo = await run(mdb, { page: mp, wait: async () => {}, reads: true, dry: true });
  T('试跑：比对照算，不上报', !mdb.sent.length && mo.matched === 1);
  mdb = mkDb(); await run(mdb, { page: mp, wait: async () => {} });
  T('库里没有 20270225（reads 关）：不比对不上报', !mdb.sent.some(x => x[0] === 'reads')); }
{ // 官网候选（20270227）：写库运行后调一次；试跑、熔断、库里没有函数都不调
  const wdb = () => { const calls = []; return { calls, query: async (sql, p) => { calls.push(sql);
    if (sql.includes('watch_due')) return { rows: [{ r: [{ id: 'w1', url: 'https://w.example.org/s', venue: 'W', hash: null }] }] };
    if (sql.includes('website_candidates')) return { rows: [{ r: 2 }] };
    return { rows: [{ r: { changed: false } }] } } } };
  const wp = async () => ({ status: 'ok', html: HTML });
  let d = wdb(), w = await run(d, { page: wp, wait: async () => {}, web: true, runId: '2027-01-01T00:00:00Z' });
  T('官网候选：写库运行后调一次，结果进摘要', d.calls.filter(x => x.includes('website_candidates')).length === 1 && w.web === 2 && summary(w, H, false).text.includes('官网建议：2 条'), w);
  d = wdb(); await run(d, { page: wp, wait: async () => {}, web: true, dry: true });
  T('官网候选：试跑不调', !d.calls.some(x => x.includes('website_candidates')));
  d = wdb(); await run(d, { page: wp, wait: async () => {} });
  T('官网候选：库里没有 20270227（web 关）不调', !d.calls.some(x => x.includes('website_candidates'))); }
T('TA 页面默认照常抓', (await st({ 'https://play.tennis.com.au/x': res(200, HTML) }, 'https://play.tennis.com.au/x')) === 'ok');
{ // 被拒原因分清 + 同一主机连续拒绝就停 + 矛盾原文只带白名单里的词（#1988）
  const { publicLine } = await mod('extract.mjs'), A = 'https://a.example.org/s', full = async map => createFetcher({ fetchImpl: net_(map), resolve: pub })(A);
  const why = async map => (await full(map)).why;
  T('被拒原因：robots / 返回码分得清', await why({ 'https://a.example.org/robots.txt': res(200, 'User-agent: *\nDisallow: /s', { 'content-type': 'text/plain' }) }) === 'robots 不允许'
    && await why({ [A]: res(403) }) === 'HTTP 403' && await why({ [A]: res(429) }) === 'HTTP 429' && await why({ [A]: res(500) }) === 'HTTP 500' && await why({ 'https://a.example.org/robots.txt': res(503) }) === 'robots.txt 读不到');
  const many = (host, n, x = {}) => Array.from({ length: n }, (_, i) => ({ id: host + i, url: `https://${host}/p${i}`, venue: host + i, hash: null, ...x }));
  const go = async (due, fn, opt = {}) => { const asked = [], d = fakeDb(due); return { asked, d, o: await run(d, { page: async u => { asked.push(u); return fn(u) }, wait: async () => {}, ...opt }) } };
  const no = code => ({ status: 'blocked', why: `HTTP ${code}`, code }), ok = { status: 'ok', html: HTML };
  let g = await go([...many('ta.example.org', 10), ...many('b.example.org', 2)], u => u.includes('ta.') ? no(403) : ok);
  T('同一主机连续 3 次拒绝：这次不再请求它，没请求的不上报；别的主机照读', g.asked.filter(u => u.includes('ta.')).length === 3 && g.d.sent.length === 5 && g.o.blocked === 3 && g.o.skipped === 7 && g.o.ok === 2, g.o);
  T('没请求的也算没读到：大面积被拒照样告警', broken(g.o));
  T('摘要按站点和原因计数', summary(g.o, H, false).text.includes('ta.example.org：HTTP 403 3 个、没再请求 7 个'), summary(g.o, H, false).text);
  g = await go(many('ta.example.org', 5), () => no(429)); T('429（请求太多）：一次就停', g.asked.length === 1 && g.o.skipped === 4, g.o);
  let i = 0; g = await go(many('ta.example.org', 6), () => i++ % 3 === 2 ? ok : no(403)); T('中间读到过就重新数，不误停', g.asked.length === 6 && !g.o.skipped, g.o);
  g = await go(many('ta.example.org', 5), () => ({ status: 'blocked', why: 'robots 不允许' })); T('robots 不允许不触发停（本来就没请求页面）', g.asked.length === 5 && !g.o.skipped, g.o);
  const pl = publicLine('Members only Friday 5:30-8pm $8.50, contact John Smith 0412 345 678 / 9555 1234 @all `x`');
  T('公开日志里的原文：留时间价格和常用词，人名、号码、符号一律去掉', /members only friday 5:30-8pm \$8\.50/i.test(pl) && !/john|smith|0412|345|9555|@|`/i.test(pl), pl);
  const cdb = { query: async sql => ({ rows: [{ r: sql.includes('watch_due') ? many('b.example.org', 1) : sql.includes('session_times') ? [{ session: 's', source: 'b.example.org0', no: 71, rev: 1, when: '每周五 17:30–20:00', visitors: 'no', fee_member: 10, fee_visitor: null }] : 1 }] }) };
  const co = await run(cdb, { page: async () => ({ status: 'ok', html: '<p>Social with Mary Jones ($8.50): Friday 5:30-8pm</p>' }), wait: async () => {}, reads: true, dry: true }), ct = summary(co, H, true).text;
  T('矛盾场次带草稿价和页面原文短行，不带人名', /#71（价格不同；草稿 会员 10 \/ 外人 没写；页面 `[^`]*\$8\.50[^`]*`）/.test(ct) && !/Mary|Jones/i.test(ct), ct); }
// 停读名单（仓库变量 NBQ_SOCIAL_DENY_HOSTS）：下面几条在名单写了 TA 站名时跑，止血机制照旧
process.env.NBQ_SOCIAL_DENY_HOSTS = 'tennis.com.au, clubspark.net';
const TA = ['https://play.tennis.com.au/x', 'https://www.tennis.com.au/y', 'https://TENNIS.com.au./z', 'https://clubspark.net/a'];
const denyNet = net_({ 'https://a.example.org/s': res(302, '', { location: 'https://play.tennis.com.au/x' }) }), denyPage = createFetcher({ fetchImpl: denyNet, resolve: pub });
T('禁抓站点：直接和跳转过去都不请求；跳过去的算不让抓（会提醒后台）', (await Promise.all(TA.map(u => denyPage(u)))).every(x => x.status === 'excluded') && (await denyPage('https://a.example.org/s')).status === 'blocked' && !denyNet.seen.some(u => /tennis\.com\.au|clubspark/.test(u)), denyNet.seen);
T('名字像但不是的站照常抓', (await st({ 'https://nottennis.com.au/s': res(200, HTML) }, 'https://nottennis.com.au/s')) === 'ok');
db = fakeDb([{ id: 'i9', url: TA[0], venue: 'Ta', hash: null }]); o = await run(db, { page: createFetcher({ fetchImpl: denyNet, resolve: pub }), wait: async () => {} });
T('禁抓站点：不上报、单独计数、不算失败', db.sent.length === 0 && o.excluded === 1 && !broken(o), o);
T('全部被拒算失败；过半被拒也算', broken({ due: 1, error: 0, gone: 0, blocked: 1 }) && broken({ due: 4, error: 0, gone: 0, blocked: 3 }) && !broken({ due: 4, error: 0, gone: 0, blocked: 1 }));
const rn = net_({ 'https://a.example.org/robots.txt': res(301, '', { location: 'https://play.tennis.com.au/robots.txt' }), 'https://a.example.org/s': res(200, HTML) });
T('robots.txt 跳到禁抓站：不请求那边，也不抓', (await createFetcher({ fetchImpl: rn, resolve: pub })('https://a.example.org/s')).status === 'error' && rn.seen.length === 1, rn.seen);
delete process.env.NBQ_SOCIAL_DENY_HOSTS;
const slow = net_({ 'https://a.example.org/robots.txt': () => { throw new DOMException('timeout', 'TimeoutError') }, 'https://a.example.org/s': res(200, HTML) });
T('robots 超时 = 不抓页面', (await createFetcher({ fetchImpl: slow, resolve: pub })('https://a.example.org/s')).status === 'error' && !slow.seen.includes('https://a.example.org/s'), slow.seen);
// 用环境级 Secret 的作业必须声明环境，读不到连接串要失败
const jobs = yml.split(/\n(?=  [\w-]+:\n)/).filter(j => j.includes('secrets.NBQ_DB_URL_STAGING'));
T('来源检查每天跑（周日和其余六天两条 cron 都触发它），别的作业不被新 cron 带起', yml.includes("cron: '23 21 * * 1-6'") && job.includes("schedule == '23 21 * * 1-6'") && yml.includes("schedule != '23 21 * * 1-6'"));
T('用测试库连接串的作业都声明 environment: staging，缺连接串就失败', jobs.length === 4 && jobs.every(j => /\n    environment: staging/.test(j) && /::error::读不到 NBQ_DB_URL_STAGING[^\n]*exit 1/.test(j)), jobs.map(j => j.split(':')[0]));

// 熔断与每日检查
const many = n => Array.from({ length: 10 }, (_, i) => ({ id: 'm' + i, url: `https://a.example.org/s${i}`, venue: 'M' + i, hash: i < n ? 'f'.repeat(64) : factsHash(facts(HTML)) }));
db = fakeDb(many(3)); o = await run(db, { page: async () => ({ status: 'ok', html: HTML }), wait: async () => {} });
T('超过两成同时变了：熔断，变化的那几条不带指纹上报，运行算失败', o.tripped === 3 && broken(o) && db.sent.filter(x => !x.hash && !x.facts && !x.phone).length === 3 && db.sent.length === 10, o);
db = fakeDb(many(2)); o = await run(db, { page: async () => ({ status: 'ok', html: HTML }), wait: async () => {} });
T('两成以内照常入队', o.tripped === 0 && db.sent.every(x => x.hash) && !broken(o), o);
db = fakeDb(many(3)); o = await run(db, { page: async () => ({ status: 'ok', html: HTML }), wait: async () => {}, accept: true });
T('人工放行：同一批照常入队', o.tripped === 0 && db.sent.every(x => x.hash), o);
db = fakeDb(many(0).map(s => ({ ...s, had: true }))); o = await run(db, { page: async () => ({ status: 'ok', html: '<p>nothing here</p>' }), wait: async () => {} });
T('事实整批消失也算变了：熔断，不带 facts 上报（库里不算消失）', o.tripped === 10 && db.sent.every(x => !('facts' in x)), o);
db = fakeDb(due.map(s => ({ ...s, retry: true }))); o = await run(db, { page: async () => ({ status: 'error' }), wait: async () => {} });
const { beat: hb } = await mod('watch.mjs');
T('失败重试不算过半出错和心跳', o.retry.n === 2 && o.retry.bad === 2 && !broken(o) && hb(o) === 'ok', o);
T('首次失败照常算', broken({ due: 3, ok: 0, error: 0, gone: 0, blocked: 2, retry: { n: 1, ok: 0, bad: 0, blocked: 0 } }));
const { beat } = await mod('watch.mjs');
T('一个都没读到不算心跳；没有到期的算正常', beat({ due: 3, ok: 0, error: 3, gone: 0, blocked: 0 }) === 'failed' && beat({ due: 0, ok: 0, error: 0, gone: 0, blocked: 0 }) === 'ok' && beat({ due: 2, ok: 0, excluded: 2, error: 0, gone: 0, blocked: 0 }) === 'ok');
const { judge, probe } = await mod('check.mjs');
T('每日检查：正常 / 有问题 / 心跳超期 / 从没跑过', !judge({ live: 1, problems: {}, watch_age_days: 8 }).bad.length && judge({ live: 1, problems: { no_start: [3] }, watch_age_days: 0 }).bad[0].includes('编号 3')
  && judge({ live: 0, problems: {}, watch_age_days: 9 }).bad.length === 1 && judge({ live: 0, problems: {}, watch_age_days: null }).bad.length === 1);
T('每日检查：俱乐部资料检查超期才报；关着或没有网页可查不报（20270307）', (f => f({ sources: 3, age_days: 11 }).length === 1 && f({ sources: 3, age_days: null }).length === 1
  && !f({ sources: 3, age_days: 10 }).length && !f({ sources: 3, age_days: 30, off: true }).length && !f({ sources: 0, age_days: null }).length)(club => judge({ live: 1, problems: {}, watch_age_days: 0, club }).bad));
T('每日检查：自动暂停了的场次要人去看（20270185）', (j => j.bad.length === 1 && j.bad[0].includes('编号 7、9') && j.text.includes('没开'))(judge({ live: 1, problems: {}, watch_age_days: 0, autopaused: [7, 9] })) && !judge({ live: 1, problems: {}, watch_age_days: 0, autopaused: [] }).bad.length);
const ok0 = { live: 2, problems: {}, watch_age_days: 0 };
T('上线后探测：库里该有、接口读不到才报（20270186）', judge({ ...ok0, probe: { want: 2, status: 200, got: 0 } }).bad.length === 1
  && judge({ ...ok0, probe: { want: 2, err: '超时' } }).bad[0].includes('超时') && judge({ ...ok0, probe: { want: 2, status: 502 } }).bad.length === 1
  && !judge({ ...ok0, probe: { want: 2, status: 200, got: 1 } }).bad.length && !judge({ ...ok0, probe: { want: 0, status: 200, got: 0 } }).bad.length
  && !judge({ ...ok0, probe: { want: 0, status: 500 } }).bad.length && !judge({ ...ok0, probe: { want: 3, status: 403, code: 'social_off' } }).bad.length
  && judge({ ...ok0, probe: { want: 2, status: 200, got: 2 } }).text.includes('公开接口今天 2 场') && probe(null) === null && !judge(ok0).text.includes('公开接口'));

// 市政 / 政府网页不是俱乐部官网：座机（两条通道）、邮箱、社交链接都不交
const GOVPAGE = '<p>Social tennis Monday 7pm</p><p>Call (03) 9518 3555</p><a href="mailto:info@monash.vic.gov.au">mail</a> <a href="https://facebook.com/citycouncil">fb</a>';
const govRun = async (url, kind) => { const sent = []; await run({ query: async (sql, p) => { if (sql.includes('watch_due')) return { rows: [{ r: [{ id: 'g', url, kind, venue: 'G', hash: null }] }] }; sent.push({ sql, ...JSON.parse(p[0]) }); return { rows: [{ r: { changed: false, proposed: 0 } }] } } }, { page: async () => ({ status: 'ok', html: GOVPAGE }), wait: async () => {}, club: true }); return sent };
for (const [url, kind] of [['https://www.stonnington.vic.gov.au/x', 'council'], ['https://monash.vic.gov.au/x', 'club_site'], ['https://WWW.Ryde.NSW.gov.au./x', 'other'], ['https://council.example.org/x', 'council']]) {
  const g = await govRun(url, kind);
  T(`市政页不提俱乐部联系方式：${kind} ${url}`, g.length === 1 && g[0].facts.length > 0 && !('phone' in g[0]) && !g.some(x => x.sql.includes('club_report')), g);
}
const own = await govRun('https://notgov.au.example.org/x', 'club_site');
T('俱乐部自己的页面照常提', own.length === 2 && own[0].phone === '(03) 9518 3555' && own[1].sql.includes('club_report'), own);

const { drillRun } = await mod('watch.mjs');
const dr = await drillRun({ page: async () => ({ status: 'gone' }), wait: async () => {} });
T('告警演练：4 个假来源都没读到 → 按失败退出，网址是 .invalid', dr.due === 4 && dr.failed.length === 4 && broken(dr), dr);

// 写库的某一步整个失败 = 这次运行失败（以前只在「没抓到」里列一行，作业照样显示成功）
{ const { clubBeat } = await mod('watch.mjs'), CLUB = '<p>Social tennis Monday 7pm</p><a href="mailto:info@club.org.au">mail</a>', two = ['a', 'b'].map(x => ({ id: x, url: `https://${x}.example.org/s`, kind: 'club_site', venue: x.toUpperCase(), hash: null }));
  const go = (bad, opt = {}) => run({ query: async (sql, p) => { if (bad(sql, p)) throw new Error('permission denied'); return { rows: [{ r: sql.includes('watch_due') ? two : sql.includes('session_times') ? [] : sql.includes('candidates') ? 0 : { changed: false, proposed: 1 } }] } } },
    { page: async () => ({ status: 'ok', html: CLUB }), wait: async () => {}, club: true, reads: true, web: true, ...opt });
  let x = await go(() => false); T('三步都写进去：运行成功', !x.steps?.length && !broken(x) && beat(x) === 'ok' && !summary(x, H, false).text.includes('没写进库'), x);
  for (const [fn, name] of [['session_times', '逐场比对'], ['website_candidates', '官网建议'], ['club_report', '俱乐部资料上报']]) {
    x = await go(s => s.includes(fn)); T(`${name}整步失败：运行算失败、心跳不算、摘要点名`, x.steps?.join() === name && broken(x) && beat(x) === 'failed' && summary(x, H, false).text.includes(`没写进库：${name}`), x) }
  x = await go((s, p) => s.includes('club_report') && p[0].includes('"id":"a"')); T('只有一家资料上报出错：照常算成功', x.failed.length === 1 && !x.steps?.length && !broken(x), x);
  T('俱乐部资料心跳：读到网页且上报没坏才算成功', clubBeat(await go(() => false)) === 'ok' && (await go(() => false)).clubPages === 2 && clubBeat(await go(s => s.includes('club_report'))) === 'failed');
  x = await go(s => s.includes('club_report') || s.includes('candidates'), { dry: true }); T('试跑不写库，不受影响', !broken(x), x); }

console.log(`social_watch: ${pass} passed, ${fail} failed`); process.exit(fail ? 1 : 0);
