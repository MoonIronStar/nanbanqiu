// 官方数据 → 看球配置候选：必须过服务端校验，且只含 confirmed 活动。
import path from 'path'; import { fileURLToPath, pathToFileURL } from 'url';
const HERE = path.dirname(fileURLToPath(import.meta.url)), DIR = process.argv[2] || path.join(HERE, '..', '..');
const { buildContent, shortTitle } = await import(pathToFileURL(path.join(DIR, 'docs/design/ao2027/to_content.mjs')).href);
const { checkContent } = await import(pathToFileURL(path.join(DIR, 'server/watch/content.mjs')).href);
let pass = 0, fail = 0; const T = (n, ok, x) => { ok ? pass++ : fail++; if (!ok) console.log('FAIL ' + n + (x !== undefined ? ' ' + JSON.stringify(x).slice(0, 300) : '')) };
const d = buildContent(undefined, undefined, '2026-12-17');
T('候选能通过发布校验', checkContent(d).length === 0, checkContent(d));
T('有倒计时卡 + 活动卡', d.cards.length > 1 && d.cards[0].big.kind === 'countdown');
T('活动卡都是 confirmed 的日期（reported 不进首页）', d.cards.slice(1).every(c => c.buttons[0].to.kind === 'day'));
const e = { items: [{ id: 'x1', date: '2027-01-12', title: '慈善赛', confidence: 'reported' }, { id: 'x2', date: '2027-01-13', title: '真活动', confidence: 'confirmed' }] };
const b = buildContent(undefined, e, '2026-12-17');
T('reported 不进卡片', b.cards.length === 2 && b.cards[1].title === '真活动' && checkContent(b).length === 0, b.cards);
const ds = d.sessions.filter(s => /:d$/.test(s.key)), ns = d.sessions.filter(s => /:n$/.test(s.key));
T('比赛官方没发布前保持空；赛期每天有一个日场，活动进「当天还有」', d.matches.length === 0 && ds.length === 22 && ds.length + ns.length === d.sessions.length, d.sessions.length);
// 夜场（A1）：正赛每天都有（2026 官方结构：第 1–15 天都有 RLA/MCA 夜场，决赛周第 14 天女单决赛、第 15 天男单决赛都在夜场）。
// 2027 开场时间官方没公布 → 不写 nightTime（前台写「待官方公布」）；附加活动只挂日场，免得「当天还有」列两遍；按日期排、日场在前。
const nightDays = ns.map(s => s.key.slice(0, 10)), want = Array.from({ length: 15 }, (_, i) => '2027-01-' + (17 + i));
T('正赛 01-17～01-31 每天一个夜场，资格赛 / 热身周没有', JSON.stringify(nightDays) === JSON.stringify(want), nightDays);
T('夜场不编时间、不挂附加活动，阶段和同日日场一样', ns.every(s => !s.nightTime && !s.dayTime && !s.extra && s.stage && s.stage === ds.find(x => x.key.slice(0, 10) === s.key.slice(0, 10)).stage), ns.slice(0, 2));
T('场次按日期排，同一天日场在前', d.sessions.map(s => s.key).join() === [...d.sessions.map(s => s.key)].sort().join());
const s13 = d.sessions.find(s => s.key === '2027-01-13:d');
T('13 日有 1 Point Slam，媒体转述的标待官方确认', s13.extra.some(x => /1 Point Slam/.test(x.title) && !/待官方确认/.test(x.title)) && s13.extra.some(x => /Showdown/.test(x.title) && /待官方确认/.test(x.title)), s13);
T('多日活动每天都有；每天都有阶段', d.sessions.find(s => s.key === '2027-01-27:d').extra.some(x => /青少年/.test(x.title)) && d.sessions.every(s => s.stage), 0);
T('标题去括号、不出半截词', shortTitle('资格赛开打 + 球员公开训练（Rod Laver Arena）') === '资格赛开打 + 球员公开训练' && shortTitle('AO Kids Tennis Day 儿童网球日') === 'AO Kids Tennis Day' && shortTitle('AO LIVE（Ground Pass 含）：TOPCOURT、Grand Slam Oval、Garden Square 音乐') === 'AO LIVE：TOPCOURT' && shortTitle('Evonne Goolagong Cawley Day（原住民艺术）') === 'Evonne Goolagong Cawley Day');
const all = d.cards.slice(1);
T('活动卡过了当天就下首页，多日活动按最后一天', all.every(c => c.to > c.buttons[0].to.value + 'T23:59' && !c.from) && all.find(c => c.id === 'eow0111').to === '2027-01-12T00:00' && all.find(c => c.id === 'eowjuniors').to === '2027-02-01T00:00', all.map(c => [c.id, c.to]));
// 赛期每天（墨尔本）首页都要有卡：用前台规则过一遍生成结果和仓库里的候选文件
const vm = (await import('vm')).default, fs = (await import('fs')).default, box = vm.createContext({ CITIES: [{ zh: '墨尔本', tz: 'Australia/Melbourne' }] });
vm.runInContext(fs.readFileSync(path.join(DIR, 'src/shared/script/0600-看球_规则.js'), 'utf8') + ';this.cards=aoCards', box);
const saved = JSON.parse(fs.readFileSync(path.join(DIR, 'docs/design/ao2027/content_candidate.json'), 'utf8'));
T('仓库里的候选文件和生成结果的场次一致（改了生成规则要重新生成）', JSON.stringify(saved.sessions) === JSON.stringify(d.sessions), saved.sessions.length);
for (const [name, doc] of [['生成结果', d], ['content_candidate.json', saved]]) {
  const empty = [];
  for (let t = Date.parse('2027-01-10T00:00:00Z'); t <= Date.parse(doc.event.end + 'T00:00:00Z'); t += 864e5) {
    const day = new Date(t).toISOString().slice(0, 10);
    for (const hm of ['00:00', '23:59']) if (!box.cards(doc, `${day}T${hm}:00+11:00`).length) empty.push(day + ' ' + hm);
  }
  T(name + '：赛期每天首页都有大卡', !empty.length, empty);
}
const mid = buildContent(undefined, undefined, '2027-01-25').cards;
T('赛期中途重新生成：进行中的多日活动还在', mid.some(c => c.id === 'eowjuniors'), mid.map(c => c.id));
console.log(`${pass} passed, ${fail} failed`); process.exit(fail ? 1 : 0);
