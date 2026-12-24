#!/usr/bin/env node
// 球场 social 采集批次 → 导入迁移（ADR 0034，方案 docs/design/球场social数据方案.md §8 / §11 S2）
//   读 server/seed/social/E*_球场补充列.csv、E*_活动.csv、E*_时间.csv 和名录 俱乐部总表.csv（编号 → 球场名），
//   写 server/migrations/20270101_venue_social_seed_<n>.sql（每份不超过 100KB）。只用 insert … select，按 venues.name + suburb 找球场：
//   · 来源 venue_sources：同球场同网址不重复
//   · 活动 venue_sessions：一律 draft（来源多是缓存副本，后台核对后才上线）；同球场同名同类没结束的已有就跳过
//   · 时间 venue_session_times：只给还没有时间规则的草稿活动加
//   · 球场档案（官网、平台、social 结论等）不直接改 venues：每个球场一条 import 来源的待审核修改（venue_suggestions），
//     后台在审核队列里通过才生效；同球场已有待审核的导入就跳过
//   用法：node server/seed/social_seed.mjs          生成迁移（--owner 连 B 一起写）
//         node server/seed/social_seed.mjs --check  只校验（测试用，不写文件）
//   新批次（E12 起，ADR 0036）不再生成迁移：种子迁移固定是 E1–E11（已执行过，内容不能跟着 CSV 变），新数据走运行时导入
//         node server/seed/social_seed.mjs --import E12 [E13…]     环境变量 NBQ_DB_URL；加 --dry 只校验、不写（svc_social_import：只填空着的，已上线的进审核队列）
//   迁移文件头写的「tools/social_seed.mjs 生成」是本脚本原来的位置：那几份迁移已在测试库、正式库执行，原文不改（tools 脚本数有上限，12-21 搬到这里）
import fs from 'node:fs';
import path from 'node:path';

const ROOT = path.resolve(path.dirname(new URL(import.meta.url).pathname), '../..');
const DIR = path.join(ROOT, 'server/seed/social');
// 两个迁移：A 能自动跑；B 是文字里有 .net.au 这类网址的球场（迁移检查会当成 Supabase 内部 schema「net」，要所有者看过再跑），
//   按球场整家分开（来源、活动、时间、档案一起），不改写网址
const MIG = [
  { version: '20270101_venue_social_seed', note: '能自动跑的部分' },
  { version: '20270102_venue_social_seed_owner', note: '要所有者看过再跑的部分：这几家的网址是 .net.au 等，迁移检查按规则当成碰 Supabase 内部 schema，人工核对后执行' },
];
const outPath = m => path.join(ROOT, `server/migrations/${m.version}.sql`);
// 和 tools/staging_migrate_check.mjs「内部 schema」同一条规则
const SUPA = new RegExp('(^|[^a-z0-9_$])"?(auth|storage|vault|realtime|supabase_functions|supabase_migrations|pgsodium|graphql|graphql_public|extensions|cron|net|pgbouncer)"?\\s*\\.\\s*"?[a-z_]');

export function parseCsv(text) {
  text = text.replace(/^\uFEFF/, '');
  const rows = []; let row = []; let f = ''; let q = false;
  for (let i = 0; i < text.length; i++) {
    const c = text[i];
    if (q) {
      if (c === '"' && text[i + 1] === '"') { f += '"'; i++; }
      else if (c === '"') q = false;
      else f += c;
    } else if (c === '"') q = true;
    else if (c === ',') { row.push(f); f = ''; }
    else if (c === '\n' || c === '\r') {
      if (c === '\r' && text[i + 1] === '\n') i++;
      row.push(f); f = ''; if (row.length > 1 || row[0] !== '') rows.push(row); row = [];
    } else f += c;
  }
  if (f !== '' || row.length) { row.push(f); rows.push(row); }
  const [h, ...rest] = rows;
  return rest.map(r => Object.fromEntries(h.map((k, j) => [k, r[j] ?? ''])));
}

const read = f => parseCsv(fs.readFileSync(path.join(DIR, f), 'utf8'));
const lit = v => (v === null || v === undefined || v === '') ? 'null' : `'${String(v).replace(/'/g, "''")}'`;

const VOC = {
  source_kind: ['club_site', 'clubspark', 'facebook', 'instagram', 'council', 'pdf', 'other'],
  platform: ['', 'clubspark', 'own_site', 'facebook', 'council', 'other'],
  social_state: ['unknown', 'has_open', 'members_only', 'none_listed', 'site_missing', 'closed'],
  kind: ['social', 'social_comp', 'cardio', 'round_robin', 'open_day', 'come_try'],
  access: ['drop_in', 'weekly_signup', 'season_team', 'booking', 'members', 'members_guest', 'unknown'],
  visitors: ['yes', 'trial', 'guest', 'sub_only', 'no', 'unknown'],
  audience: ['all', 'women', 'men', 'seniors', 'juniors', 'beginners'],
  level_band: ['all', 'beginner', 'intermediate', 'advanced', 'mixed', 'unknown'],
  format: ['', 'doubles', 'singles', 'mixed_doubles', 'varies'],
  includes: ['balls', 'lights', 'food', 'drinks', 'bar', 'coach'],
  confidence: ['high', 'medium', 'low'],
  repeat: ['weekly', 'monthly', 'once'],
};
const LEN = { title: 80, title_zh: 30, level_text: 60, fee_note: 80, trial_note: 60, how_to_join: 120, organizer_name: 60, note: 120 };
// 个人手机（澳洲 04 / +614 开头）一律不进库，备注里也不能有
const MOBILE = /(\+?61\s?|\b0)4\d{2}[\s-]?\d{3}[\s-]?\d{3}/;

// 核对批次（E12 起）的来源门槛：第三方聚合站、总会网站首页和短链不算来源；一律写「俱乐部」。E1–E11 是未核对的草稿，不追溯
const THIRD = /^https?:\/\/([^/]*\.)?(melbourneplaygrounds\.com\.au|playsport\.com)([/?#]|$)/i;
const PEAK = /^https?:\/\/(www\.)?tennis\.com\.au(\/[^/?#]*)?\/?$/i;
export function checkVerified(rows) {
  const out = [];
  for (const r of rows) {
    const id = r.key || r.venue_no;
    if ('key' in r && !r.source_url) out.push(`${id}: 没有来源网址`);
    for (const k of ['source_url', 'join_url', 'website_url', 'social_url']) {
      if (THIRD.test(r[k] || '')) out.push(`${id}: ${k} 是第三方网站`);
      else if (PEAK.test(r[k] || '')) out.push(`${id}: ${k} 是总会网站首页 / 短链`);
    }
    if (/会所/.test(Object.values(r).join(' '))) out.push(`${id}: 写「俱乐部」，不写「会所」`);
  }
  return out;
}

export const SEEDED = 11;   // 种子迁移里的批次：E1–E11
export function build(pick = b => +b.slice(1) <= SEEDED) {
  const errs = [];
  const err = (w, m) => errs.push(`${w}: ${m}`);
  const files = fs.readdirSync(DIR);
  const batches = files.map(f => f.match(/^(E\d+)_球场补充列\.csv$/)?.[1]).filter(Boolean)
    .sort((a, b) => +a.slice(1) - +b.slice(1)).filter(pick);
  // 名录：编号 → 球场名；种子：球场名 → 区（venues 按 name + suburb 找，和 venues_seed.sql 一致）
  const cat = Object.fromEntries(read('俱乐部总表.csv').map(r => [r['编号'], r['俱乐部']]));
  const seed = fs.readFileSync(path.join(ROOT, 'server/seed/venues_seed.sql'), 'utf8');
  const sub = {};
  for (const m of seed.matchAll(/^\s*\('((?:[^']|'')+)', '(?:[^']|'')*', '((?:[^']|'')+)', '\d{4}'/gm)) sub[m[1].replace(/''/g, "'")] ??= m[2].replace(/''/g, "'");
  const where = no => { const name = cat[no]; if (!name) { err(no, '名录里没有这个编号'); return null; } if (!sub[name]) { err(no, `种子里没有球场 ${name}`); return null; } return { name, suburb: sub[name] }; };

  const V = [], S = [], T = [];
  for (const b of batches) {
    for (const r of read(`${b}_球场补充列.csv`)) V.push({ b, ...r });
    for (const r of read(`${b}_活动.csv`)) S.push({ b, ...r });
    for (const r of read(`${b}_时间.csv`)) T.push({ b, ...r });
  }
  const all = JSON.stringify([V, S, T]);
  if (MOBILE.test(all)) err('全部', '出现个人手机号（不存）');
  errs.push(...checkVerified([...V, ...S].filter(r => +r.b.slice(1) > SEEDED)));

  const seenV = new Set(), src = new Map(), sug = [];
  const addSrc = (loc, url, kind, note) => {
    if (!url) return;
    if (!/^https?:\/\//.test(url)) return err(loc.name, `来源网址不对 ${url}`);
    const k = `${loc.name}\u0000${url}`;
    if (!src.has(k)) src.set(k, { ...loc, url, kind: VOC.source_kind.includes(kind) ? kind : 'other', note: note || '' });
  };
  for (const r of V) {
    if (seenV.has(r.venue_no)) err(r.venue_no, '球场在两批里都出现');
    seenV.add(r.venue_no);
    const loc = where(r.venue_no); if (!loc) continue;
    if (!VOC.platform.includes(r.platform)) err(r.venue_no, `platform ${r.platform}`);
    if (!VOC.social_state.includes(r.social_state)) err(r.venue_no, `social_state ${r.social_state}`);
    if (r.platform_slug && !/^[A-Za-z0-9_()-]{2,80}$/.test(r.platform_slug)) err(r.venue_no, `platform_slug ${r.platform_slug}`);
    if (r.contact_phone && !/^(\+?61|0)[2378]\d{8}$|^1[38]00\d{6}$/.test(r.contact_phone.replace(/[ ()-]/g, ''))) err(r.venue_no, 'contact_phone（只收座机 / 1300 / 1800）');
    if (r.contact_email && !/^[a-z0-9._%+-]+@[a-z0-9.-]+\.[a-z]{2,}$/i.test(r.contact_email)) err(r.venue_no, 'contact_email');
    for (const k of ['website_url', 'social_url', 'contact_form_url']) if (r[k] && !/^https?:\/\//.test(r[k])) err(r.venue_no, k);
    for (const k of ['parking_note', 'transport_note', 'note']) if ([...r[k]].length > 120) err(r.venue_no, `${k} 超过 120 字`);
    if (!/^\d{4}-\d{2}-\d{2}$/.test(r.social_checked_at)) err(r.venue_no, 'social_checked_at');
    addSrc(loc, r.source_url, r.source_kind, r.note);
    const ch = {};
    for (const k of ['website_url', 'platform', 'platform_slug', 'social_url', 'contact_email', 'contact_form_url', 'parking_note', 'transport_note', 'social_state', 'social_checked_at'])
      if (r[k]) ch[k] = { old: null, new: r[k] };
    if (r.contact_phone) ch.contact_phone = { old: null, new: r.contact_phone };
    const ev = { kind: VOC.source_kind.includes(r.source_kind) ? r.source_kind : 'other', batch: r.b };
    if (r.source_url) ev.url = r.source_url;
    if (r.note) ev.note = r.note;
    if (r.address_note) ev.address = r.address_note;
    sug.push({ ...loc, changes: ch, evidence: ev, confidence: r.confidence === 'low' ? 0.4 : 0.7 });
  }

  const ses = new Map(), sesKey = new Set();
  for (const r of S) {
    const loc = where(r.venue_no); if (!loc) continue;
    for (const k of ['kind', 'access', 'visitors', 'audience', 'level_band', 'format', 'confidence'])
      if (!VOC[k].includes(r[k])) err(r.key, `${k} ${r[k]}`);
    const inc = r.includes ? r.includes.split(',').map(x => x.trim()) : [];
    if (!inc.every(x => VOC.includes.includes(x))) err(r.key, `includes ${r.includes}`);
    for (const [k, n] of Object.entries(LEN)) if ([...(r[k] || '')].length > n) err(r.key, `${k} 超过 ${n} 字`);
    for (const k of ['fee_member', 'fee_visitor']) if (r[k] && !(+r[k] >= 0 && +r[k] <= 500)) err(r.key, k);
    for (const k of ['utr_min', 'utr_max']) if (r[k] && !(+r[k] >= 1 && +r[k] <= 16.5)) err(r.key, k);
    for (const k of ['join_url', 'source_url']) if (r[k] && !/^https?:\/\//.test(r[k])) err(r.key, k);
    const dk = `${loc.name}\u0000${r.title.toLowerCase()}\u0000${r.kind}`;
    if (sesKey.has(dk)) err(r.key, '同球场同名同类活动重复'); sesKey.add(dk);
    addSrc(loc, r.source_url, /play\.tennis\.com\.au|tennis\.com\.au/.test(r.source_url) ? 'clubspark' : 'other', '');
    // 采集时写「暂停」的也先进草稿（暂停要有核对日，核对后在后台改）
    let note = r.note;
    if (r.status === 'paused') { const n2 = `采集时写暂停${note ? '：' + note : ''}`; note = [...n2].length <= 120 ? n2 : note; }
    ses.set(r.key, { ...loc, ...r, includes: inc, note });
  }
  for (const r of T) {
    const s = ses.get(r.session_key);
    if (!s) { err(r.session_key, '时间行找不到活动'); continue; }
    if (!VOC.repeat.includes(r.repeat)) err(r.session_key, `repeat ${r.repeat}`);
    const dowOk = /^\{[1-7](,[1-7])*\}$/.test(r.dow), mwOk = /^\{(-1|[1-5])(,(-1|[1-5]))*\}$/.test(r.month_week);
    const shape = r.repeat === 'weekly' ? dowOk && !r.month_week && !r.on_date
      : r.repeat === 'monthly' ? dowOk && mwOk && !r.on_date : !r.dow && !r.month_week && /^\d{4}-\d{2}-\d{2}$/.test(r.on_date);
    if (!shape) err(r.session_key, '时间规则形状不对');
    for (const k of ['start_time', 'end_time']) if (r[k] && !/^\d{2}:\d{2}$/.test(r[k])) err(r.session_key, k);
    if (r.start_time && r.end_time && r.end_time <= r.start_time) err(r.session_key, '结束早于开始');
    if ([...r.note].length > 40) err(r.session_key, '时间备注超过 40 字');
  }
  return { errs, batches, V, S, T, src: [...src.values()], ses: [...ses.values()], sug };
}

function sql(d, m) {
  const VERSION = m.version;
  const vals = (rows, f) => rows.map(r => `  (${f(r).join(', ')})`).join(',\n');
  const L = [];
  L.push(`-- 球场 social 采集数据导入（迁移 ${VERSION}，ADR 0034，方案 §8 / §11 S2；tools/social_seed.mjs 生成，请勿手改）。可重复运行；只用 insert：`);
  L.push(`--   · ${m.note}`);
  L.push(`--   · 批次 ${d.batches[0]}–${d.batches.at(-1)}：球场 ${d.sug.length} 家、来源 ${d.src.length} 条、活动 ${d.ses.length} 场、时间规则 ${d.T.length} 条（数据在 server/seed/social/）`);
  L.push('--   · 活动一律 draft：来源多是搜索缓存副本，后台按来源重新核对、补核对日后才上线（admin_social_verify）');
  L.push('--   · 球场档案（官网、平台、social 结论、核对日）不直接改 venues，每家一条 import 来源的待审核修改，后台审核通过才生效');
  L.push('--   · 按 venues.name + suburb 找球场；找不到的（比如正式库没这家）就跳过；只存俱乐部官方渠道，不存个人手机');
  L.push('-- 回退：delete from venue_suggestions where origin = \'import\' and status = \'pending\'；delete from venue_sessions where status = \'draft\'（时间规则级联）；来源表同理。');
  L.push('');
  L.push('insert into venue_sources(venue_id, url, kind, note)');
  L.push('select v.id, x.url, x.kind, x.note from (values');
  L.push(vals(d.src, r => [lit(r.name), lit(r.suburb), lit(r.url), lit(r.kind), lit(r.note)]));
  L.push(') as x(name, suburb, url, kind, note)');
  L.push('join venues v on v.name = x.name and v.suburb = x.suburb');
  L.push('on conflict (venue_id, url) where url is not null do nothing;');
  L.push('');
  const cols = ['name', 'suburb', 'title', 'title_zh', 'kind', 'access', 'visitors', 'audience', 'level_band', 'utr_min', 'utr_max', 'level_text', 'format',
    'fee_member', 'fee_visitor', 'fee_note', 'first_free', 'trial_note', 'includes', 'how_to_join', 'join_url', 'organizer_name', 'src', 'confidence', 'note'];
  L.push('insert into venue_sessions(venue_id, title, title_zh, kind, access, visitors, audience, level_band, utr_min, utr_max, level_text, format,');
  L.push('  fee_member, fee_visitor, fee_note, first_free, trial_note, includes, how_to_join, join_url, organizer_name, status, source_id, confidence, note)');
  L.push('select v.id, x.title, x.title_zh, x.kind, x.access, x.visitors, x.audience::text[], x.level_band, x.utr_min::numeric, x.utr_max::numeric, x.level_text, x.format,');
  L.push('  x.fee_member::numeric, x.fee_visitor::numeric, x.fee_note, x.first_free::boolean, x.trial_note, x.includes::text[], x.how_to_join, x.join_url, x.organizer_name,');
  L.push("  'draft', (select s.id from venue_sources s where s.venue_id = v.id and s.url = x.src), x.confidence, x.note");
  L.push('from (values');
  L.push(vals(d.ses, r => [lit(r.name), lit(r.suburb), lit(r.title), lit(r.title_zh), lit(r.kind), lit(r.access), lit(r.visitors), lit(`{${r.audience}}`),
    lit(r.level_band), lit(r.utr_min), lit(r.utr_max), lit(r.level_text), lit(r.format), lit(r.fee_member), lit(r.fee_visitor), lit(r.fee_note),
    lit(r.first_free === 'true' ? 'true' : 'false'), lit(r.trial_note), lit(`{${r.includes.join(',')}}`), lit(r.how_to_join), lit(r.join_url),
    lit(r.organizer_name), lit(r.source_url), lit(r.confidence), lit(r.note)]));
  L.push(`) as x(${cols.join(', ')})`);
  L.push('join venues v on v.name = x.name and v.suburb = x.suburb');
  L.push("where not exists (select 1 from venue_sessions e where e.venue_id = v.id and lower(e.title) = lower(x.title) and e.kind = x.kind and e.status <> 'ended');");
  L.push('');
  const byKey = Object.fromEntries(d.ses.map(s => [s.key, s]));
  L.push('insert into venue_session_times(session_id, repeat, dow, month_week, on_date, start_time, end_time, valid_from, valid_to, note)');
  L.push('select s.id, x.repeat, x.dow::smallint[], x.month_week::smallint[], x.on_date::date, x.start_time::time, x.end_time::time, x.valid_from::date, x.valid_to::date, x.note');
  L.push('from (values');
  L.push(vals(d.T, r => { const s = byKey[r.session_key]; return [lit(s.name), lit(s.suburb), lit(s.title), lit(s.kind), lit(r.repeat), lit(r.dow), lit(r.month_week),
    lit(r.on_date), lit(r.start_time), lit(r.end_time), lit(r.valid_from), lit(r.valid_to), lit(r.note)]; }));
  L.push(') as x(name, suburb, title, kind, repeat, dow, month_week, on_date, start_time, end_time, valid_from, valid_to, note)');
  L.push('join venues v on v.name = x.name and v.suburb = x.suburb');
  L.push("join venue_sessions s on s.venue_id = v.id and lower(s.title) = lower(x.title) and s.kind = x.kind and s.status = 'draft'");
  L.push('where not exists (select 1 from venue_session_times t where t.session_id = s.id);');
  L.push('');
  L.push('insert into venue_suggestions(venue_id, user_id, payload, origin, target, target_id, op, changes, evidence, confidence)');
  L.push("select v.id, null, '{\"v\":2}'::jsonb, 'import', 'venue', v.id, 'update', x.changes::jsonb, x.evidence::jsonb, x.confidence::numeric");
  L.push('from (values');
  L.push(vals(d.sug, r => [lit(r.name), lit(r.suburb), lit(JSON.stringify(r.changes)), lit(JSON.stringify(r.evidence)), lit(r.confidence)]));
  L.push(') as x(name, suburb, changes, evidence, confidence)');
  L.push('join venues v on v.name = x.name and v.suburb = x.suburb');
  L.push("where not exists (select 1 from venue_suggestions g where g.venue_id = v.id and g.origin = 'import' and g.target = 'venue' and g.status = 'pending');");
  L.push('');
  L.push(`insert into schema_migrations(version) values ('${VERSION}') on conflict do nothing;`);
  return L.join('\n') + '\n';
}

export function split(d) {
  const flag = new Set();
  const txt = r => JSON.stringify(r).toLowerCase();
  for (const r of [...d.src, ...d.ses, ...d.sug]) if (SUPA.test(txt(r))) flag.add(r.name);
  const byKey = Object.fromEntries(d.ses.map(s => [s.key, s]));
  const part = own => {
    const k = r => flag.has(r.name) === own;
    return { ...d, src: d.src.filter(k), ses: d.ses.filter(k), sug: d.sug.filter(k), T: d.T.filter(t => flag.has(byKey[t.session_key].name) === own) };
  };
  return [part(false), part(true)];
}

// 一份迁移文件不能超过 100KB（staging-migrate 的规则），A 部分按球场整家切成几份，每份不超过 90KB
const LIMIT = 90000;
const sub = (p, names, byKey) => {
  const k = r => names.has(r.name);
  return { ...p, src: p.src.filter(k), ses: p.ses.filter(k), sug: p.sug.filter(k), T: p.T.filter(t => names.has(byKey[t.session_key].name)) };
};
export function plan(d) {
  const [a, b] = split(d), byKey = Object.fromEntries(d.ses.map(s => [s.key, s]));
  const order = [...new Set(a.sug.map(r => r.name))], groups = [];
  let cur = [];
  for (const n of order) {
    const t = new Set([...cur, n]);
    if (cur.length && Buffer.byteLength(sql(sub(a, t, byKey), { version: '20270101_venue_social_seed_9', note: '能自动跑的部分（第 9 / 9 份）' })) > LIMIT) { groups.push(cur); cur = [n]; }
    else cur.push(n);
  }
  if (cur.length) groups.push(cur);
  const out = groups.map((g, i) => ({ part: sub(a, new Set(g), byKey), m: { version: `20270101_venue_social_seed_${i + 1}`, note: `能自动跑的部分（第 ${i + 1} / ${groups.length} 份；一份文件不能超过 100KB，按球场整家切开）` } }));
  out.push({ part: b, m: MIG[1], owner: true });
  return out;
}

// 运行时导入：按球场整理成 svc_social_import 的参数（空值不带，让库里用默认值 / 保留原值）
const arr = s => String(s || '').replace(/[{}\s]/g, '').split(',').filter(Boolean);
export function payloads(d) {
  const by = new Map(), at = r => { const k = `${r.name}\u0000${r.suburb}`; if (!by.has(k)) by.set(k, { name: r.name, suburb: r.suburb, venue: {}, sources: [], sessions: [] }); return by.get(k) };
  for (const r of d.sug) at(r).venue = Object.fromEntries(Object.entries(r.changes).map(([k, v]) => [k, v.new]));
  for (const r of d.src) at(r).sources.push({ url: r.url, kind: r.kind, note: r.note });
  for (const r of d.ses) {
    const times = d.T.filter(t => t.session_key === r.key).map(t => Object.fromEntries(Object.entries({ repeat: t.repeat,
      dow: t.dow ? arr(t.dow).map(Number) : '', month_week: t.month_week ? arr(t.month_week).map(Number) : '', on_date: t.on_date,
      start: t.start_time.slice(0, 5), end: t.end_time.slice(0, 5), valid_from: t.valid_from, valid_to: t.valid_to, note: t.note }).filter(([, v]) => v !== '')));
    const x = Object.fromEntries(['title', 'title_zh', 'kind', 'access', 'visitors', 'level_band', 'level_text', 'format', 'fee_note', 'trial_note', 'how_to_join',
      'join_url', 'organizer_name', 'confidence', 'note', 'source_url'].filter(k => r[k]).map(k => [k, r[k]]));
    for (const k of ['utr_min', 'utr_max', 'fee_member', 'fee_visitor']) if (r[k]) x[k] = +r[k];
    x.audience = arr(r.audience); x.includes = r.includes; x.first_free = r.first_free === 'true';
    if (times.length) x.times = times;
    at(r).sessions.push(x);
  }
  return [...by.values()];
}

// db = 已连接的 pg 客户端（迁移账号或 nbq_service）。找不到球场的列出来，不猜
export async function importBatches(db, d) {
  const out = { venues: 0, created: 0, updated: 0, suggested: 0, sources: 0, missing: [] };
  for (const { name, suburb, ...p } of payloads(d)) {
    const v = (await db.query('select id from venues where name = $1 and suburb = $2', [name, suburb])).rows[0];
    if (!v) { out.missing.push(`${name}（${suburb}）`); continue }
    const r = (await db.query('select svc_social_import($1::jsonb) as r', [JSON.stringify({ venue_id: v.id, ...p })])).rows[0].r;
    out.venues++; for (const k of ['created', 'updated', 'suggested', 'sources']) out[k] += r[k];
  }
  return out;
}

if (process.argv[1] && path.resolve(process.argv[1]) === path.resolve(new URL(import.meta.url).pathname)) {
  const imp = process.argv.indexOf('--import'), want = imp < 0 ? [] : process.argv.slice(imp + 1).filter(a => /^E\d+$/.test(a));
  if (imp >= 0 && !want.length) { console.error('social_seed: --import 后面要跟批次号，如 E12'); process.exit(1); }
  const d = imp < 0 ? build() : build(b => want.includes(b));
  if (d.errs.length) { console.error(d.errs.join('\n')); console.error(`social_seed: ${d.errs.length} 个问题`); process.exit(1); }
  if (imp >= 0) {
    const lost = want.filter(b => !d.batches.includes(b));
    if (lost.length) { console.error(`social_seed: 没有这些批次的 CSV：${lost.join('、')}`); process.exit(1); }
    console.log(`social_seed: ${d.batches.join('、')} 校验通过 · 球场 ${d.sug.length}、活动 ${d.ses.length}`);
    if (process.argv.includes('--dry')) process.exit(0);
    const { default: pg } = await import('pg'), db = new pg.Client({ connectionString: process.env.NBQ_DB_URL });
    await db.connect();
    try { await db.query('begin'); const r = await importBatches(db, d); await db.query('commit'); console.log('social_seed: 导入完成', JSON.stringify(r)); }
    finally { await db.end(); }
    process.exit(0);
  }
  let bad = 0;
  // B 单独开 PR（等所有者在 #1421 点头再跑正式库），默认不写；--owner 才写。--check 只核已经在仓库里的文件
  for (const { part: p, m, owner } of plan(d)) {
    const out = sql(p, m), f = outPath(m);
    if (owner && !process.argv.includes('--owner') && !fs.existsSync(f)) { console.log(`social_seed: 跳过 ${m.version}（--owner 才写）· 球场 ${p.sug.length}`); continue; }
    const msg = `${m.version}：球场 ${p.sug.length}、来源 ${p.src.length}、活动 ${p.ses.length}、时间 ${p.T.length}`;
    if (Buffer.byteLength(out) >= 100000) { console.error(`social_seed: ${m.version} 超过 100KB`); bad = 1; }
    if (process.argv.includes('--check')) {
      if ((fs.existsSync(f) ? fs.readFileSync(f, 'utf8') : '') !== out) { console.error(`social_seed: ${m.version} 和数据不一致，重跑 node server/seed/social_seed.mjs`); bad = 1; }
      else console.log(`social_seed: 一致 · ${msg}`);
    } else { fs.writeFileSync(f, out); console.log(`social_seed: 写好 ${msg}`); }
  }
  process.exit(bad);
}
