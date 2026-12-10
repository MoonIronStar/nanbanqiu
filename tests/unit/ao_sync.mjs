// 澳网签表同步脚本（docs/design/ao2027/sync_matches.mjs，#1202）：离线假接口。赛期每天跑一次，写坏了会丢手工数据且没人当场发现。
import fs from 'fs'; import os from 'os'; import path from 'path'; import { spawnSync } from 'child_process'; import { fileURLToPath, pathToFileURL } from 'url';
const HERE = path.dirname(fileURLToPath(import.meta.url)), DIR = process.argv[2] || process.env.NBQ_DIR || path.join(HERE, '..', '..');
const SCRIPT = path.join(DIR, 'docs/design/ao2027/sync_matches.mjs');
let pass = 0, fail = 0; const T = (n, ok, x) => { ok ? pass++ : fail++; if (!ok) console.log('FAIL ' + n + (x !== undefined ? ' ' + JSON.stringify(x).slice(0, 300) : '')) };

const tmp = fs.mkdtempSync(path.join(os.tmpdir(), 'ao-')), stub = path.join(tmp, 'stub.mjs');
fs.writeFileSync(stub, `const days = JSON.parse(process.env.AO_DAYS);
globalThis.fetch = async (url) => { const [, p, d] = url.match(/period\\/(\\w+)\\/day\\/(\\d+)/); return { json: async () => days[p + d] || { heading: 'No Schedules' } }; };`);
// 一天的接口返回：ids 是当天出场的比赛号
const day = (date, ids) => ({
  courts: [{ uuid: '12', name: 'Rod Laver Arena', ticketek_code: 'RLA' }],
  teams: [{ uuid: 'a', players: ['p1'] }, { uuid: 'b', players: ['p2'] }],
  players: [{ uuid: 'p1', full_name: 'A', nationality: { iso_code: 'CHN' } }, { uuid: 'p2', full_name: 'B', nationality: { iso_code: 'TPE' } }],
  schedule: { date, courts: [{ court_id: '12', sessions: [{ name: 'Day', activities: ids.map((id, i) => ({ match_id: id, order: i + 1, teams: [{ team_id: id.startsWith('CN') ? 'a' : 'b' }] })) }] }] },
});
const out = path.join(tmp, 'out'); fs.mkdirSync(out);
const file = (f) => path.join(out, f), text = (f) => fs.readFileSync(file(f), 'utf8'), json = (f) => JSON.parse(text(f));
const put = (f, v) => fs.writeFileSync(file(f), JSON.stringify(v));
put('matches.json', { year: '2027', count: 0, matches: [], version: '0.2.0', changelog: [{ version: '0.2.0' }] });
put('courts.json', { year_of_source: '2026', source: 'api', version: '0.2.0', changelog: [], capacity_unverified: { x: 1 },
  courts: [{ court_id: '12', access_type: '手填', geolocation: 'g' }, { court_id: '99', name: '旧球场' }] });
const run = (days, year = '2027') => spawnSync('node', ['--import', pathToFileURL(stub).href, SCRIPT, year, out], { env: { ...process.env, AO_DAYS: JSON.stringify(days) }, encoding: 'utf8' });
const snap = () => text('matches.json') + text('courts.json');

let before = snap(), r = run({});
T('官方未发布：正常退出且不动文件', r.status === 0 && snap() === before, r.stderr);

const first = { Q6: day('16-01-2027', ['CN1', 'Q2']), MD1: day('17-01-2027', ['M1']), MD2: day('18-01-2027', ['M1', 'M2']) };
r = run(first);
let m = json('matches.json'), c = json('courts.json');
T('抓到资格赛第 6 天和正赛', r.status === 0 && m.matches.some((x) => x.period === 'Q') && m.matches.some((x) => x.period === 'MD'), r.stderr);
T('改期的同一场只算一次，日期取靠后一天', m.count === 4 && m.matches.length === 4 && m.matches.find((x) => x.match_id === 'M1').date === '2027-01-18', m.matches.map((x) => [x.match_id, x.date]));
T('每场、每个球场都带来源和 confidence', [...m.matches, ...c.courts].every((x) => x.source && x.confidence));
T('本年接口没返回的旧球场标 inferred', c.courts.find((x) => x.court_id === '99')?.confidence === 'inferred', c.courts);
T('中国军团只认 CHN', m.matches.find((x) => x.match_id === 'CN1').cn_team === true && m.matches.find((x) => x.match_id === 'Q2').cn_team === false);
T('版本记录接着往下记', m.version === '0.2.1' && m.changelog.length === 2 && c.version === '0.2.1', [m.version, c.version]);
T('手工字段保留', c.capacity_unverified?.x === 1 && c.courts[0].access_type === '手填' && c.courts[0].geolocation === 'g', c);

before = snap(); r = run(first);
T('数据没变就不改文件', r.status === 0 && snap() === before, r.stdout);

T('接口少了某场所在的整天：报错且不覆盖', run({ MD2: first.MD2 }).status === 1 && snap() === before);
r = run({ MD2: first.MD2, MD3: day('19-01-2027', ['CN1', 'Q2']) });
T('整天因雨改期（场次还在）：照常更新', r.status === 0 && json('matches.json').matches.find((x) => x.match_id === 'CN1').date === '2027-01-19', r.stderr);

before = snap(); r = run(first, '2026');
T('拿别的年份覆盖本届文件：拒绝', r.status === 1 && snap() === before, r.stdout);

fs.rmSync(tmp, { recursive: true, force: true });
console.log(`ao_sync: ${pass} passed, ${fail} failed`); process.exit(fail ? 1 : 0);
