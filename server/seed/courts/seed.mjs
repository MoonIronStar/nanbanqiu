// 免费公共网球场 · 入库迁移生成器（方案 handoff/public-courts-collector/方案.md §6）：server/seed/courts/candidates.json → 只调 map_import 的迁移。
//   node server/seed/courts/seed.mjs            写 server/migrations/<编号>_courts_osm_<OSM 数据日期>.sql（编号 = 现有迁移里最大的 + 1，排在 20270106_map_import 之后；同一份 OSM 数据再跑沿用原文件名）
//   node server/seed/courts/seed.mjs --check    只核对：已有的那份迁移和 candidates.json 一致（不一致退出 1）
// 只导入 A / B 档（过了用地核验；M 待人工、C 排除都不导入）；导入的点一律待审核。
// 12-22 所有者「保证正确率」：先拿答案集 truth.json 量准确率，没有答案集、核对过的少于 30 个或准确率不到 95% → 不出迁移（gate() 抛错）重跑同一份迁移不会多出点（map_import 按来源编号认）。
import fs from 'fs'; import path from 'path'; import { fileURLToPath, pathToFileURL } from 'url'; import { score, GATE } from '../../../tools/lib/courts_verify.mjs';
const ROOT = path.join(path.dirname(fileURLToPath(import.meta.url)), '../../..');
const q = s => "'" + String(s).replace(/'/g, "''") + "'";
export function gate(cand, truth) {
  if (!truth) throw new Error('没有答案集 server/seed/courts/truth.json，不出导入迁移');
  const sc = score(cand.items.filter(x => x.tier === 'A' || x.tier === 'B'), truth.items);
  if (sc.judged < GATE.judged || sc.precision < GATE.precision) throw new Error(`准确率没过门槛：核对过 ${sc.judged} 个（要 ≥ ${GATE.judged}），准确率 ${((sc.precision || 0) * 100).toFixed(1)}%（要 ≥ ${GATE.precision * 100}%），不出导入迁移`);
  return sc;
}
export function sqlOf(cand, num) {
  const day = String(cand.osm_base || '').slice(0, 10);
  if (!/^\d{4}-\d{2}-\d{2}$/.test(day)) throw new Error('candidates.json 缺 osm_base（OSM 数据日期）');
  const items = cand.items.filter(x => x.tier === 'A' || x.tier === 'B')
    .map(x => ({ refs: x.refs, name: x.name, lat: x.lat, lng: x.lng, tier: x.tier, why: x.why, attrs: x.attrs }));
  const ver = `${num}_courts_osm_${day.replace(/-/g, '')}`, label = 'osm ' + day;
  const sql = [`-- 免费公共网球场自动导入（server/seed/courts/seed.mjs 生成，请勿手改）：OpenStreetMap ${day} 的 A / B 档 ${items.length} 个点，全部进后台待审核。`,
    '-- 可重复运行：map_import 按来源编号认点，没人动过的待审核点才会更新；已审核 / 驳回的不动。位置 © OpenStreetMap contributors（ODbL）。',
    `-- 撤回：select map_import_undo((select id from map_import_runs where layer = 'court' and source = 'osm' and label = ${q(label)}));`,
    `select map_import('court', 'osm', ${q(label)}, ${q(JSON.stringify(items))}::jsonb);`, '',
    `insert into schema_migrations(version) values (${q(ver)}) on conflict do nothing;`, ''].join('\n');
  return { ver, sql, n: items.length };
}
if (process.argv[1] && import.meta.url === pathToFileURL(process.argv[1]).href) {
  const cand = JSON.parse(fs.readFileSync(path.join(ROOT, 'server/seed/courts/candidates.json'), 'utf8')), tf = path.join(ROOT, 'server/seed/courts/truth.json');
  try { const sc = gate(cand, fs.existsSync(tf) ? JSON.parse(fs.readFileSync(tf, 'utf8')) : null); console.log(`准确率 ${(sc.precision * 100).toFixed(1)}%（核对过 ${sc.judged} 个）、查全率 ${((sc.recall || 0) * 100).toFixed(1)}%`) }
  catch (e) { console.error('seed：' + e.message); process.exit(1) }
  const dir = path.join(ROOT, 'server/migrations'), files = fs.readdirSync(dir).filter(f => /^\d{8}_.*\.sql$/.test(f)).sort();
  const day = String(cand.osm_base || '').slice(0, 10).replace(/-/g, ''), had = files.find(f => f.endsWith(`_courts_osm_${day}.sql`));
  const num = had ? had.slice(0, 8) : String(+files[files.length - 1].slice(0, 8) + 1);   // 编号只用来排序（和协作者 2027xxxx 一样），不当日期读
  const { ver, sql, n } = sqlOf(cand, num), f = path.join(dir, ver + '.sql');
  if (process.argv.includes('--check')) { const ok = !!had && fs.readFileSync(f, 'utf8') === sql; console.log(ok ? `seed --check: ${ver}.sql 和候选一致` : `seed --check: 这份候选的迁移不存在或不一致，重跑生成器`); process.exit(ok ? 0 : 1) }
  fs.writeFileSync(f, sql); console.log(`写好 ${path.relative(ROOT, f)}：${n} 个点`);
}
