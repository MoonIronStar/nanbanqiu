// 澳网赛期手册（docs/design/ao2027/赛期手册/）不许悄悄过时（12-27：#1858 #1861 #1868 #1892 合并后手册有 8 处对不上，靠人手对照才发现）。
//   ① 手册里给所有者复制的脚本真跑一遍：A5 只换大卡（合并后能发布、和线上比只有「大卡」一行）、F3 早上核对、F2 读运行日志（按 NBQ_WATCH_DB 认库）
//   ② 手册里引号「…」引用的页面 / 报告原文，在代码里还找得到；改了文案就同改手册（动态拼出来、用户自己打的字在 FREE 里登记）
import fs from 'fs'; import os from 'os'; import path from 'path'; import { execFileSync } from 'child_process'; import { fileURLToPath, pathToFileURL } from 'url';
const HERE = path.dirname(fileURLToPath(import.meta.url)), DIR = process.argv[2] || path.join(HERE, '..', '..');
const BOOK = path.join(DIR, 'docs/design/ao2027/赛期手册'), rd = f => fs.readFileSync(path.join(BOOK, f), 'utf8');
const { buildContent } = await import(pathToFileURL(path.join(DIR, 'docs/design/ao2027/to_content.mjs')).href);
const { checkContent, diffContent } = await import(pathToFileURL(path.join(DIR, 'server/watch/content.mjs')).href);
let pass = 0, fail = 0; const T = (n, ok, x) => { ok ? pass++ : fail++; if (!ok) console.log('FAIL ' + n + (x !== undefined ? ' ' + JSON.stringify(x).slice(0, 400) : '')) };
const tmp = fs.mkdtempSync(path.join(os.tmpdir(), 'ao-runbook-')), at = f => path.join(tmp, f);
const nodeScripts = md => [...md.matchAll(/node -e '\n([\s\S]*?)' \\\n/g)].map(m => m[1].replaceAll('/tmp/', tmp + '/'));
const runNode = src => execFileSync(process.execPath, ['-e', src], { encoding: 'utf8' });
const W = (f, o) => fs.writeFileSync(at(f), JSON.stringify(o));

// ---------- ① A5：只换大卡 ----------
const a5 = rd('A5_大卡发布.md'), a5s = nodeScripts(a5);
T('A5 有测试站、正式站两段脚本，内容一样', a5s.length === 2 && a5s[0] === a5s[1], a5s.length);
T('A5 两段分别读测试站和正式站', a5.includes('curl -sf https://staging.nanbanqiu-preview.pages.dev/api/watch/content') && a5.includes('curl -sf https://nanbanqiu.app/api/watch/content'));
const cand = buildContent(undefined, undefined, '2027-01-01'); W('ao_cand.json', cand);
const hand = { id: 'cmjhand1', order: 9, tone: 2, title: '后台手加的卡', big: { kind: 'text', value: '今晚' }, body: { kind: 'line', text: 'x' }, buttons: [] };
const live = { ...cand, cards: [...cand.cards.slice(0, 4).map(c => ({ ...c, title: c.title + '（旧）' })), { ...cand.cards[1], id: 'eoldgone' }, hand],
  sessions: cand.sessions.some(x => x.key === '2027-01-18:n') ? cand.sessions : [...cand.sessions, { key: '2027-01-18:n', stage: '正赛' }],   // 候选已带夜场（A1）就不重复加
  matches: [{ id: 'ms101', session: '2027-01-18:n', status: 'set', source: 'https://ausopen.com/match-schedule', a: 'zheng', b: '待定' }] };
W('ao_live.json', { doc: live, version: 7, published_at: '2027-01-10T13:00:05Z' });
let out = '';
try { out = runNode(a5s[0]) } catch (e) { T('A5 脚本能跑', false, String(e.stderr || e.message)) }
const paste = fs.existsSync(at('ao_paste.json')) ? JSON.parse(fs.readFileSync(at('ao_paste.json'), 'utf8')) : null;
T('A5 生成要粘贴的内容', !!paste, out);
if (paste) {
  T('A5 合并后服务端校验零错误（夜场挂着用户数据也不删）', checkContent(paste, { sessions: ['2027-01-18:n'] }).length === 0, checkContent(paste, { sessions: ['2027-01-18:n'] }));
  const d = diffContent(live, paste);
  T('A5「和线上比」只有大卡一行，没有要勾「录错」的比赛', d.lines.length === 1 && d.lines[0].startsWith('大卡：') && !d.need.length, d);
  T('A5 场次、比赛、球员一字不动', ['sessions', 'matches', 'players', 'slots', 'event'].every(k => JSON.stringify(paste[k]) === JSON.stringify(live[k])));
  T('A5 手加的卡保留并排第一', paste.cards[0].id === 'cmjhand1' && paste.cards.filter(c => c.id === 'cmjhand1').length === 1);
  T('A5 候选的卡全换上，过期的旧活动卡（e 开头）去掉', cand.cards.every(c => paste.cards.some(x => x.id === c.id && x.title === c.title)) && !paste.cards.some(c => c.id === 'eoldgone'));
  T('A5 顺序号重排成 1..N', paste.cards.every((c, i) => c.order === i + 1));
  T('A5 终端说明写了张数和保留几张', /线上 v7：大卡 6 张 → \d+ 张（你手加的 1 张/.test(out), out);
}
W('ao_live.json', { version: 0 }); fs.rmSync(at('ao_paste.json'), { force: true });
try { out = runNode(a5s[0]) } catch (e) { out = String(e.stderr || e.message) }
T('A5 从没发布过的站：整份候选原样备好', fs.existsSync(at('ao_paste.json')) && fs.readFileSync(at('ao_paste.json'), 'utf8') === JSON.stringify(cand) && out.includes('还没发布过'), out);

// ---------- ① F3：早上核对 ----------
const f3s = nodeScripts(rd('F3_赛期每日流程.md'));
T('F3 有一段早上核对脚本', f3s.length === 1, f3s.length);
if (f3s.length === 1) {
  const z = { timeZone: 'Australia/Melbourne' }, today = new Date().toLocaleDateString('sv-SE', z);
  W('ao_live.json', { version: 12, published_at: new Date().toISOString(), doc: { sessions: [{ key: today + ':d' }, { key: today + ':n' }], matches: [{ session: today + ':d' }, { session: today + ':n' }, { session: '2000-01-01:d' }], cards: [{ id: 'a' }, { id: 'b', to: '2000-01-01T00:00' }] } });
  const o = runNode(f3s[0]);
  T('F3 写线上版本', o.includes('线上 v12，发布于 '), o);
  T('F3 只数今天的场次和比赛', o.includes(`今天 ${today}：场次 2 个，比赛 2 场`), o);
  T('F3 大卡按开始 / 结束过滤', o.includes('今天能显示的大卡约 1 张'), o);
  W('ao_live.json', { version: 0 });
  T('F3 线上没内容时直接报出来', runNode(f3s[0]).includes('❌ 线上没有看球内容'));
}

// ---------- ① F2：读运行日志（A4 之后正式库那步脚本不带库名，按日志里的 NBQ_WATCH_DB 认库）----------
const awk = /awk -F'\\t' '([^']+)'/.exec(rd('F2_演练脚本.md'));
T('F2 有读日志的 awk', !!awk);
if (awk) {
  const L = (s) => `watch-sync\tUNKNOWN STEP\t2027-01-10T13:00:01.0000000Z ${s}`;
  const log = [L('##[group]Run [ -n "$NBQ_DB_URL" ] || { echo "❌ 跳过测试库：读不到 Secret NBQ_DB_URL_STAGING" > "$NBQ_WATCH_REPORT"; exit 1; }'),
    L('\x1b[36;1m[ -n "$NBQ_DB_URL" ] || { echo "❌ 跳过测试库" }\x1b[0m'), L('  NBQ_WATCH_DB: staging'), L('🧪 演练：2026 年官方数据平移到今年日期，只写测试库'),
    L('- 比赛：新增 3（a、b、c）'), L('✅ 已发布看球内容 v8：自动同步'), L('##[group]Run node server/watch/sync_schedule.mjs'), L('  NBQ_WATCH_DB: prod'),
    L('⏭️ 跳过正式库：演练参数 NBQ_WATCH_REHEARSE 只对测试库生效，这一库不动'), L('##[group]Run first() { head -1 "$RUNNER_TEMP/$1.md"; }'), L('##[warning]测试库：✅ 已发布；正式库：⏭️ 跳过正式库'), L('- 不该出现')].join('\n') + '\n';
  const got = execFileSync('awk', ['-F', '\t', awk[1]], { input: log, encoding: 'utf8' }).trim().split('\n');
  T('F2 日志按库列出报告行，不混进脚本回显和摘要', JSON.stringify(got) === JSON.stringify(['测试库：🧪 演练：2026 年官方数据平移到今年日期，只写测试库', '测试库：- 比赛：新增 3（a、b、c）', '测试库：✅ 已发布看球内容 v8：自动同步', '正式库：⏭️ 跳过正式库：演练参数 NBQ_WATCH_REHEARSE 只对测试库生效，这一库不动']), got);
}

// 同一段「跑一次自动发布并读报告」在几页里重复（F2、A2）：必须一字不差，改一处就得全改
const runBlocks = fs.readdirSync(BOOK).filter(f => f.endsWith('.md')).flatMap(f => [...rd(f).matchAll(/```bash\n([\s\S]*?)```/g)].map(m => m[1]).filter(b => b.includes('gh workflow run metrics.yml')).map(b => ({ f, b })));
T('「跑一次自动发布」那段在各页一字不差', runBlocks.length >= 2 && runBlocks.every(x => x.b === runBlocks[0].b), runBlocks.map(x => x.f));

// ---------- ② 引用的原文还在 ----------
const walk = d => fs.existsSync(d) ? fs.readdirSync(d, { withFileTypes: true }).flatMap(e => e.isDirectory() ? walk(path.join(d, e.name)) : [path.join(d, e.name)]) : [];
const corpus = [...walk(path.join(DIR, 'src')), ...walk(path.join(DIR, 'server')), ...walk(path.join(DIR, '.github/workflows')), ...fs.readdirSync(path.join(DIR, 'docs/design/ao2027')).map(f => path.join(DIR, 'docs/design/ao2027', f))]
  .filter(f => /\.(js|mjs|sql|ya?ml|md)$/.test(f) && fs.statSync(f).isFile()).map(f => fs.readFileSync(f, 'utf8')).join('\n');
// 动态拼出来的、手册自己起的名字、所有者自己打的字：登记在这里（含 … / N / 数字 / 「名字」、纯英文的外站按钮不查）
const FREE = new Set(['看球人数', '有未发布的草稿 · 某人 几小时前', '墨尔本 · 南伴球整理，非赛事官方', '哪天能在现场看到郑钦文', '关注郑钦文', '登录后可以关注球员', '已关注郑钦文',
  '已关注 郑钦文，他出场的日子会标橙点', '测试帖：第一次去看', '测试约看', '我也去', '赛期收到报警怎么办', 'F2 全过', '和线上比：没有差别', '✅ 已复制', '我在 Garden Square 等', '没有新的看球告警 Issue ✅', '失败怎么办']);
for (const f of fs.readdirSync(BOOK).filter(x => x.endsWith('.md'))) {
  const text = rd(f).replace(/```[\s\S]*?```/g, ''), qs = [...new Set([...text.matchAll(/「([^「」]+)」/g)].map(m => m[1]))];
  const miss = qs.filter(q => !FREE.has(q) && !/[…\d]|名字|N|^[\x20-\x7e]+$/.test(q) && !corpus.includes(q));
  T(`${f}：引号里的原文在代码里都找得到（改了文案就同改手册，动态文字登记进 FREE）`, !miss.length, miss);
}
// 开关默认开以后，「开关关着」那一支的旧文案还留在代码里，上面那条查不出（12-28：B2 默认开后 C3 还写着「登录后可以加入」）。
//   代码里 NBQ_X_ON?新:'旧' 且 X 默认开 → '旧' 不许出现在手册引号里
const src = walk(path.join(DIR, 'src')).filter(f => f.endsWith('.js')).map(f => fs.readFileSync(f, 'utf8')).join('\n');
const onByDefault = flag => { const m = new RegExp(`const ${flag}=nbqFF\\('${flag}',(.*)`).exec(src); return !!m && (/return true\}\)\(\)\)/.test(m[1]) || /!=='0'/.test(m[1])) };
const stale = [...src.matchAll(/(NBQ_[A-Z0-9_]+_ON)\?[^:;?]{1,120}:'([^']{2,80})'/g)].filter(m => onByDefault(m[1])).map(m => ({ flag: m[1], text: m[2] }));
T('找得到「默认开的开关 ? 新 : 旧」写法（守卫本身没失效）', stale.some(x => x.flag === 'NBQ_AO_LOGIN_ON' && x.text === '登录后可以加入'), stale);
for (const f of fs.readdirSync(BOOK).filter(x => x.endsWith('.md'))) {
  const text = rd(f), hit = stale.filter(x => text.includes('「' + x.text + '」'));
  T(`${f}：不引用默认开的开关关掉时才有的旧文案`, !hit.length, hit);
}
for (const q of FREE) T(`FREE 里的「${q}」手册里还在用（不用了就删掉登记）`, fs.readdirSync(BOOK).some(f => f.endsWith('.md') && rd(f).includes('「' + q + '」')), q);

fs.rmSync(tmp, { recursive: true, force: true });
console.log(`ao_runbook: ${pass} passed, ${fail} failed`); if (fail) process.exit(1);
