// 触达监控登记表守卫（docs/design/触达全链路监控_方案.md）：新增浮层 / 提示 / 通知种类没接监控就红。
// 三处要对得上：tests/spec/prompts.json（提示登记表）↔ 前台 NBQ_REACH_SURFACES ↔ 库里 reach_touch_defs；通知种类 ↔ notif_kind 枚举。
import fs from 'fs'; import path from 'path'; import { fileURLToPath } from 'url';
const DIR = path.resolve(process.argv[2] || process.env.NBQ_DIR || path.join(path.dirname(fileURLToPath(import.meta.url)), '..', '..'));
const read = f => fs.readFileSync(path.join(DIR, f), 'utf8');
let pass = 0, fail = 0; const T = (n, ok, x) => { ok ? pass++ : fail++; console.log((ok ? 'PASS ' : 'FAIL ') + n + (!ok && x !== undefined ? ' ' + JSON.stringify(x) : '')) };
const diff = (a, b) => a.filter(x => !b.includes(x));
// 排除清单里不算「触达」的（结果反馈 / 用户自己点开的页面），新增一条要写理由
const EXEMPT = { toast: '操作结果反馈', push_banner: '前台收到推送的横幅：这条通知本身按 notif 记', late_chip: '让路小条', test_env_banner: '只在预览站', recap_open: '用户点开的回顾', new_profile: '登录流程下一步', a2hs_settings: '并入 a2hs_sheet' };

const js = read('src/shared/script/0650-触达监控.js');
const block = js.slice(js.indexOf('const NBQ_REACH_SURFACES=['), js.indexOf('];', js.indexOf('const NBQ_REACH_SURFACES=[')));
const surfaces = [...block.matchAll(/\{id:'(\w+)'/g)].map(m => m[1]);
const mapSrc = /const PROMPT=\{([^}]*)\}/.exec(js)[1];
const map = Object.fromEntries([...mapSrc.matchAll(/(\w+):'(\w+)'/g)].map(m => [m[1], m[2]]));
const reg = JSON.parse(read('tests/spec/prompts.json'));
const sql = read('schema.sql');
const defs = [...sql.slice(sql.lastIndexOf('insert into reach_touch_defs'), sql.indexOf('on conflict (id) do update set kind', sql.lastIndexOf('insert into reach_touch_defs'))).matchAll(/\('(\w+)','(surface|notif)','[^']*','(\w+)',(\d+),(\d+)\)/g)].map(m => ({ id: m[1], kind: m[2], goal: m[3] }));
const dsurf = defs.filter(d => d.kind === 'surface').map(d => d.id), dnotif = defs.filter(d => d.kind === 'notif').map(d => d.id);
const enums = [...new Set([...[.../create type notif_kind\s+as enum \(([^)]*)\)/.exec(sql)[1].matchAll(/'(\w+)'/g)].map(m => m[1]), ...[...sql.matchAll(/alter type notif_kind add value (?:if not exists )?'(\w+)'/g)].map(m => m[1])])];

T('解析到了清单（防空跑）', surfaces.length >= 15 && dsurf.length >= 15 && enums.length >= 30, [surfaces.length, dsurf.length, enums.length]);
T('前台监控的浮层 = 库里登记的浮层', !diff(surfaces, dsurf).length && !diff(dsurf, surfaces).length, { 库里缺: diff(surfaces, dsurf), 前台缺: diff(dsurf, surfaces) });
const prompts = reg.prompts.map(p => p.id);
T('每个登记的提示都有对应的监控浮层', prompts.every(id => surfaces.includes(map[id])), prompts.filter(id => !surfaces.includes(map[id])));
const ex = reg.excluded.map(e => e.id);
T('排除清单里的每一项：要么在监控里，要么写明为什么不用', ex.every(id => surfaces.includes(id) || EXEMPT[id]), ex.filter(id => !surfaces.includes(id) && !EXEMPT[id]));
T('每个通知种类都登记了目标（新增 notif_kind 要同时加 reach_touch_defs）', !diff(enums, dnotif).length, diff(enums, dnotif));
T('登记表里没有已经不存在的通知种类', !diff(dnotif, enums).length, diff(dnotif, enums));
for (const l of ['pwa', 'web']) T(`${l}.list 拼进了监控脚本`, read(`src/${l}.list`).split('\n').includes('shared/script/0650-触达监控.js'));
console.log(`reach_registry: ${pass} passed, ${fail} failed`); process.exit(fail ? 1 : 0);
