// 墨尔本免费公共网球场收集器（方案 handoff/public-courts-collector/方案.md）：OpenStreetMap → server/seed/courts/candidates.json + report.md
//   node server/seed/courts/collect.mjs              联网拉 Overpass（三个备用服务器），再整理；在 GitHub Actions 里跑（metrics.yml 的 courts 任务）
//   node server/seed/courts/collect.mjs --raw=x.json 不联网，用存下的 Overpass 结果重新整理（调规则用）
// 只写候选和报告，不碰数据库；入库由生成器出迁移、后台审核。坐标只来自 OSM（ODbL，© OpenStreetMap contributors）。
import fs from 'fs'; import vm from 'vm'; import path from 'path'; import { fileURLToPath, pathToFileURL } from 'url';
import { build } from '../../../tools/lib/courts.mjs'; import { CANONICAL_ORIGIN } from '../../site_route.mjs';
const ROOT = path.join(path.dirname(fileURLToPath(import.meta.url)), '../../..'), OUT = path.join(ROOT, 'server/seed/courts');   // 和 ao2027/daily_sync 一样放在数据旁边（tools 脚本数有上限）
const arg = k => (process.argv.find(a => a.startsWith('--' + k + '=')) || '').slice(k.length + 3);
const BB = '-38.55,144.4,-37.4,145.9';
const ENC = ['["leisure"~"^(park|recreation_ground|garden|common|village_green|sports_centre|stadium|resort|marina)$"]', '["landuse"="recreation_ground"]',
  '["amenity"~"^(school|college|university|kindergarten|social_facility|hospital|prison)$"]', '["tourism"]', '["club"]', '["access"~"^(private|members|customers|no)$"]'];
export const QUERY = `[out:json][timeout:600];nwr["leisure"="pitch"]["sport"~"tennis"](${BB})->.p;(node(w.p);node.p;)->.n;.n is_in->.a;`
  + `(${ENC.map(f => `way(pivot.a)${f};rel(pivot.a)${f};`).join('')})->.enc;`
  + `(nwr(around.p:150)["club"="sport"];nwr(around.p:150)["name"~"tennis club|lawn tennis",i];nwr(around.p:20)["leisure"~"^(park|recreation_ground)$"];)->.nb;`
  + `(.p;.enc;.nb;);out body geom qt;`;   // geom 要配 body（tags 档不带几何）

async function fetchOsm() {
  for (const h of ['https://overpass-api.de/api/interpreter', 'https://overpass.kumi.systems/api/interpreter', 'https://overpass.private.coffee/api/interpreter']) {
    try { console.log('请求', h);
      const r = await fetch(h, { method: 'POST', body: 'data=' + encodeURIComponent(QUERY), headers: { 'Content-Type': 'application/x-www-form-urlencoded', 'User-Agent': `nanbanqiu-courts/1.0 (+${CANONICAL_ORIGIN})` } });
      const t = await r.text(); let j = null; try { j = JSON.parse(t) } catch (_) { }
      if (r.ok && j?.elements?.length) return j;
      console.log('  HTTP', r.status, j ? '空结果 ' + (j.remark || '') : '不是 JSON：' + t.replace(/<[^>]+>/g, ' ').replace(/\s+/g, ' ').slice(0, 400));
    } catch (e) { console.log('  失败', e.message) }
  }
  throw new Error('三个 Overpass 服务器都没成功');
}
// 291 家球场（俱乐部 / 收费中心）：150 米内有就不算免费公共场
const venues = () => { const ctx = vm.createContext({ Set, Object, Math, Array, Map });
  vm.runInContext(fs.readFileSync(path.join(ROOT, 'src/shared/script/0080-数据.js'), 'utf8') + '\n;globalThis.__v=VEN', ctx);
  return Object.values(ctx.__v).map(v => ({ name: v.name, lat: v.lat, lng: v.lng })) };

const WHY = { in_school: '在学校里', in_sports_centre: '在体育中心里', in_club: '在俱乐部里', in_private: '在私人场所里', access_private: '标了不对外', fee_yes: '标了收费',
  name_club: '名字是俱乐部', club_150m: '150 米内有俱乐部', venue_150m: '150 米内是已收录球场', not_in_park: '不在公园里', many_courts: '5 片以上、没标公开', osm_public: 'OSM 标了免费 / 公开', in_park: '在公园里' };
// HAN 12-21 举的 4 个例子：每次都要在报告里看到它们在哪一档
const EXAMPLES = [['Carlson Reserve', /carlson/i], ['Braybrook Park', /braybrook/i], ['Springlake Village Park', /springlake/i], ['Maidstone', /maidstone/i]];

export function report(list, prev, when) {
  const n = t => list.filter(x => x.tier === t).length, old = new Set(prev.map(x => x.ref)), now = new Set(list.map(x => x.ref));
  const add = list.filter(x => x.tier !== 'C' && !old.has(x.ref)), gone = prev.filter(x => x.tier !== 'C' && !now.has(x.ref));
  const why = {}; list.filter(x => x.tier === 'C').forEach(x => x.why.forEach(w => why[w] = (why[w] || 0) + 1));
  const ex = EXAMPLES.map(([t, re]) => { const h = list.filter(x => re.test(x.name || '') || re.test(x.park || ''));
    return `- ${t}：${h.length ? h.map(x => `${x.tier} 档 · ${x.name || '（无名）'} · ${x.attrs.courts} 片 · ${x.why.map(w => WHY[w] || w).join('、')}`).join('；') : '**没找到**'}` });
  const row = x => `| ${x.tier} | ${x.name || '（无名）'} | ${x.attrs.courts} | ${['fee', 'book', 'light', 'surface'].map(k => x.attrs[k] || '').join(' / ')} | ${x.lat}, ${x.lng} | ${x.ref} |`;
  return [`# 免费公共网球场候选（${when}，OpenStreetMap）`, '', `- 场地聚成 ${list.length} 个点：A 档 ${n('A')}、B 档 ${n('B')}（这两档会导入、进后台待审核），C 档 ${n('C')}（排除，只列原因）`,
    `- 和上次比：新增 ${add.length}、消失 ${gone.length}${gone.length ? '（消失的不会自动删，见下）' : ''}`, '', '## HAN 的 4 个例子', ...ex, '',
    '## C 档排除原因', ...Object.entries(why).sort((a, b) => b[1] - a[1]).map(([w, c]) => `- ${WHY[w] || w}：${c}`), '',
    ...(gone.length ? ['## 来源里消失的（不自动删）', ...gone.map(x => `- ${x.name || '（无名）'} ${x.ref}`), ''] : []),
    '## A / B 档清单', '| 档 | 名字 | 片 | 费用 / 预约 / 灯 / 地面 | 位置 | 来源 |', '|---|---|---|---|---|---|', ...list.filter(x => x.tier !== 'C').map(row), '',
    '位置信息 © OpenStreetMap contributors（ODbL）。'].join('\n');
}

if (process.argv[1] && import.meta.url === pathToFileURL(process.argv[1]).href) {   // 中文 / 空格路径也认（#1362）
  const raw = arg('raw') ? JSON.parse(fs.readFileSync(arg('raw'), 'utf8')) : await fetchOsm();
  if (arg('save')) fs.writeFileSync(arg('save'), JSON.stringify(raw));
  const list = build(raw.elements, venues()), cf = path.join(OUT, 'candidates.json');
  const prev = fs.existsSync(cf) ? JSON.parse(fs.readFileSync(cf, 'utf8')).items : [];
  const when = new Date().toLocaleDateString('sv', { timeZone: 'Australia/Melbourne' });
  fs.mkdirSync(OUT, { recursive: true });
  fs.writeFileSync(cf, JSON.stringify({ _说明: '免费公共网球场候选（server/seed/courts/collect.mjs 生成，请勿手改）。位置 © OpenStreetMap contributors，ODbL。', osm_base: raw.osm3s?.timestamp_osm_base || null, items: list }, null, 1) + '\n');
  fs.writeFileSync(path.join(OUT, 'report.md'), report(list, prev, when) + '\n');
  console.log(`完成：${list.length} 个点（A ${list.filter(x => x.tier === 'A').length} · B ${list.filter(x => x.tier === 'B').length}）→ server/seed/courts/`);
}
