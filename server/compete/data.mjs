// 比赛数据：读文件、校验、合成只含可发布内容的文档（ADR 0041；字段说明见 docs/design/比赛_数据方案.md §2）。
//   node server/compete/data.mjs [目录]   校验，有错退出码 1
// 校验不看「今天几号」：和时间有关的判断只在页面规则（src/shared/script/0660）和每周报告里，否则到日子所有人的 PR 一起变红。
import fs from 'node:fs';
import path from 'node:path';
import { fileURLToPath } from 'node:url';

export const DIR = path.join(path.dirname(fileURLToPath(import.meta.url)), '..', '..', 'data', 'compete');
export const LAYERS = ['sources', 'types', 'organisers', 'competitions', 'seasons', 'terms'];
export const load = (dir = DIR) => Object.fromEntries([...LAYERS, 'ids'].map(k => [k, JSON.parse(fs.readFileSync(path.join(dir, k + '.json'), 'utf8'))]));

const ORIGIN = ['official', 'excerpt', 'third_party', 'common'], READ = ['human', 'program', 'none'];
const ENUM = {
  mode: ['program', 'human', 'lead'],   // lead = 只当线索，不能被任何值引用成可发布
  kind: ['state', 'association', 'club', 'commercial'],
  team: ['solo', 'club'], clock: ['self', 'once', 'weekly'],
  format: ['singles', 'doubles', 'singles_doubles', 'mixed'], entry: ['solo', 'pair', 'club'],
  running: ['on', 'unsure', 'paused', 'stopped'],
  audience: ['player', 'pair', 'club'], window: ['entry', 'grading'], per: ['player', 'team', 'match', 'night'],
  area: ['east', 'southeast', 'bayside', 'west', 'northeast', 'outereast', 'inner', 'all'],
};
const DAYS = ['mon', 'tue', 'wed', 'thu', 'fri', 'sat', 'sun'];
// 每层允许哪些事实、值长什么样。strict = 日期 / 费用 / 参赛条件：必须人看过才能发布
const txt = v => typeof v === 'string' && v.trim().length > 0 && v.length <= 200;
const oneOf = k => v => ENUM[k].includes(v);
const list = ok => v => Array.isArray(v) && v.length > 0 && new Set(v).size === v.length && v.every(ok);
const month = v => Number.isInteger(v) && v >= 1 && v <= 12;
export const realDate = v => { if (!/^\d{4}-\d{2}-\d{2}$/.test(v)) return false; const d = new Date(v + 'T00:00:00Z'); return !isNaN(d) && d.toISOString().slice(0, 10) === v };
const fee = v => !!v && typeof v === 'object' && v.min > 0 && (v.max === undefined || v.max >= v.min) && ENUM.per.includes(v.per);
export const FACTS = {
  types: { team: oneOf('team'), clock: oneOf('clock'), solo: txt, when: txt, cost: txt, fit: txt, how: list(txt), prep: list(txt), myths: list(txt), months: list(month) },
  competitions: { running: oneOf('running'), format: oneOf('format'), entry: oneOf('entry'), who: txt, needs: txt, days: list(v => DAYS.includes(v)), time: txt, level: txt, play_months: list(month), entry_months: list(month), fee },
  seasons: { starts: realDate, ends: realDate, fee },
  windows: { opens: realDate, closes: realDate },
  terms: { text: txt },
};
export const STRICT = new Set(['solo', 'cost', 'prep', 'myths', 'entry', 'who', 'needs', 'fee', 'starts', 'ends', 'opens', 'closes']);

// 能不能发布（不含过期，过期由页面按当天算）：主办方自己的页，且人看过，或允许程序读的来源程序读过；没有矛盾
export function publishable(key, fact, ev, src) {
  if (!fact || !ev || fact.issue) return false;
  if (ev.origin === 'common') return !STRICT.has(key);
  if (ev.origin !== 'official' || !src || src.mode === 'lead') return false;
  return ev.read_by === 'human' || (!STRICT.has(key) && ev.read_by === 'program' && src.mode === 'program');
}

const host = u => { try { const x = new URL(u); return x.protocol === 'https:' ? x.hostname.toLowerCase() : null } catch { return null } };
const PHONE = /(?:\+?61|(?<!\d)0)[\s().-]*4(?:[\s().-]*\d){8}(?!\d)/, MAIL = /[\w.+-]+@[\w-]+(\.[\w-]+)+/;
export function validate(d) {
  const errs = [], err = (at, m) => errs.push(`${at}：${m}`), ids = {};
  for (const k of LAYERS) {
    ids[k] = new Map();
    if (!Array.isArray(d[k])) { err(k, '要是数组'); d = { ...d, [k]: [] }; continue }
    for (const x of d[k]) {
      if (!/^[a-z0-9]+(-[a-z0-9]+)*$/.test(x.id || '')) err(k, `id 不合规 ${x.id}`);
      if (ids[k].has(x.id)) err(`${k}/${x.id}`, 'id 重复');
      ids[k].set(x.id, x);
    }
    // id 登记表：发布过的 id 不许消失，停办只改 running
    const reg = (d.ids || {})[k] || [];
    for (const id of reg) if (!ids[k].has(id)) err(`${k}/${id}`, 'id 登记过，不能删或改名（停办改 running）');
    for (const id of ids[k].keys()) if (!reg.includes(id)) err(`${k}/${id}`, '没登记到 ids.json');
  }
  const ref = (at, k, id) => { if (!ids[k].has(id)) err(at, `引用的 ${k} 不存在：${id}`) };
  const pick = (at, k, v) => { if (!ENUM[k].includes(v)) err(at, `${k} 取值不对：${v}`) };
  const hosts = new Set(d.sources.filter(s => s.mode !== 'lead').flatMap(s => s.hosts || []));
  const link = (at, u) => { const h = host(u); if (!h) err(at, `网址要是 https：${u}`); else if (!hosts.has(h)) err(at, `域名没在来源表登记：${h}`) };
  const facts = (at, layer, box, evs) => {
    for (const [k, f] of Object.entries(box || {})) {
      const ok = FACTS[layer][k];
      if (!ok) { err(`${at}.${k}`, '没有这个字段'); continue }
      if (!f || typeof f !== 'object' || !ok(f.value)) { err(`${at}.${k}`, '值不合规'); continue }
      if (!evs[f.ev]) err(`${at}.${k}`, `没有出处 ${f.ev}`);
      if (evs[f.ev]?.origin === 'common' && !(layer === 'terms' || k === 'fit')) err(`${at}.${k}`, 'common 只给名词和「适合谁」用');
    }
  };
  const evidence = (at, evs) => {
    for (const [k, e] of Object.entries(evs || {})) {
      const p = `${at}.evidence.${k}`, s = ids.sources.get(e.source);
      if (!ORIGIN.includes(e.origin)) err(p, `origin 取值不对：${e.origin}`);
      if (!READ.includes(e.read_by)) err(p, `read_by 取值不对：${e.read_by}`);
      if (!realDate(e.checked_on || '')) err(p, 'checked_on 不是真实日期');
      if (e.origin !== 'common') { ref(p, 'sources', e.source); if (!txt(e.where)) err(p, '没写在页面哪一行（where）') }
      if (e.read_by === 'program' && s && s.mode !== 'program') err(p, `${e.source} 只由人看，不能写 program`);
      if (e.read_by === 'human' && !/^[A-Za-z0-9-]{1,39}$/.test(e.checked_by || '')) err(p, '人看过要写 checked_by（GitHub 账号）');
      if (e.read_by !== 'human' && e.checked_by) err(p, '没有人看过，checked_by 要空着');
    }
    return evs || {};
  };
  for (const s of d.sources) {
    const at = `sources/${s.id}`; pick(at, 'mode', s.mode);
    if (!txt(s.why)) err(at, '没写为什么这样读（why）');
    if (!(s.hosts || []).length) err(at, '没写域名');
    for (const p of s.pages || []) { if (!(s.hosts || []).includes(host(p.url))) err(at, `页面不在自己的域名里：${p.url}`) }
    for (const w of s.look || []) if (!/^(0[1-9]|1[0-2])-(0[1-9]|[12]\d|3[01])$/.test(w.on || '') || !txt(w.why)) err(at, `人工日程不合规：${w.on}`);
    if (s.mode === 'program' && !(s.pages || []).length) err(at, '程序来源没写页面');
  }
  for (const x of d.types) { const at = `types/${x.id}`, ev = evidence(at, x.evidence); facts(at, 'types', x.facts, ev); if (x.link) link(at, x.link) }
  for (const x of d.terms) facts(`terms/${x.id}`, 'terms', x.facts, evidence(`terms/${x.id}`, x.evidence));
  for (const x of d.organisers) { const at = `organisers/${x.id}`; pick(at, 'kind', x.kind); pick(at, 'area', x.area); link(at, x.link) }
  for (const x of d.competitions) {
    const at = `competitions/${x.id}`; ref(at, 'types', x.type); ref(at, 'organisers', x.organiser); link(at, x.link);
    facts(at, 'competitions', x.facts, evidence(at, x.evidence));
    if (!x.facts?.running) err(at, '没写在不在办（running）');
  }
  for (const x of d.seasons) {
    const at = `seasons/${x.id}`, ev = evidence(at, x.evidence), v = k => x.facts?.[k]?.value; ref(at, 'competitions', x.competition);
    facts(at, 'seasons', x.facts, ev);
    const s = v('starts'), e = v('ends');
    if (s && e && (s > e || Date.parse(e) - Date.parse(s) > 275 * 864e5)) err(at, '赛季起止不对，或超过 9 个月');
    (x.windows || []).forEach((w, i) => {
      const p = `${at}.windows[${i}]`; pick(p, 'window', w.kind); pick(p, 'audience', w.audience); facts(p, 'windows', w.facts, ev);
      const o = w.facts?.opens?.value, c = w.facts?.closes?.value;
      if (w.note !== undefined && !txt(w.note)) err(p, 'note 要是短句');
      if (!o && !c) err(p, '开放和截止都没有');
      if (o && c && o > c) err(p, '开放晚于截止');
      if (c && s && c > s) err(p, '截止晚于开赛');
    });
  }
  const raw = JSON.stringify(d);
  if (PHONE.test(raw)) err('全部', '出现手机号');
  if (MAIL.test(raw)) err('全部', '出现邮箱');
  return errs;
}

// 合成 compete.json：只留可发布的值，剥掉出处、待核、线索。by：h = 人核对过，p = 程序从官网读到
export function publish(d) {
  const src = new Map(d.sources.map(s => [s.id, s]));
  const keep = (box, evs) => Object.fromEntries(Object.entries(box || {}).filter(([k, f]) => publishable(k, f, evs[f.ev], src.get(evs[f.ev]?.source)))
    .map(([k, f]) => [k, { v: f.value, on: evs[f.ev].checked_on, by: evs[f.ev].read_by === 'human' ? 'h' : evs[f.ev].origin === 'common' ? 'c' : 'p' }]));
  const org = new Map(d.organisers.map(o => [o.id, o]));
  const competitions = d.competitions.map(x => ({ id: x.id, type: x.type, organiser: x.organiser, name: x.name, link: x.link, facts: keep(x.facts, x.evidence) })).filter(x => x.facts.running?.v === 'on');
  const on = new Set(competitions.map(x => x.id));
  return {
    v: 1,
    types: d.types.map(x => ({ id: x.id, name: x.name, en: x.en, link: x.link, facts: keep(x.facts, x.evidence) })),
    terms: d.terms.map(x => ({ id: x.id, name: x.name, ...(x.identity ? { identity: true } : {}), facts: keep(x.facts, x.evidence) })).filter(x => x.facts.text),
    organisers: [...new Set(competitions.map(x => x.organiser))].map(id => org.get(id)).map(o => ({ id: o.id, name: o.name, zh: o.zh, kind: o.kind, area: o.area, link: o.link })),
    competitions,
    seasons: d.seasons.filter(x => on.has(x.competition)).map(x => ({ id: x.id, competition: x.competition, name: x.name, facts: keep(x.facts, x.evidence),
      windows: (x.windows || []).map(w => ({ kind: w.kind, audience: w.audience, ...(w.note ? { note: w.note } : {}), facts: keep(w.facts, x.evidence) })).filter(w => Object.keys(w.facts).length) })),
  };
}

if (process.argv[1] === fileURLToPath(import.meta.url)) {
  const d = load(process.argv[2]), errs = validate(d);
  console.log(errs.length ? errs.join('\n') : `比赛数据没有问题：${d.competitions.length} 项比赛，可发布 ${publish(d).competitions.length} 项`);
  process.exit(errs.length ? 1 : 0);
}
