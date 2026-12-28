// 通知种类过时规则表态：schema.sql 里 notif_kind 的每个值，必须在 staleReason 里出现，或登记在 rules.mjs 的 NO_STATE_STALE / STALE_BY_CTX，
// 或出现在 notify_scenarios / late_join 测试里。新增通知种类忘了表态时红（#715 第 3 项）。
import fs from 'fs'; import path from 'path'; import { fileURLToPath } from 'url';
import { readSchema } from '../lib/schema.mjs';
const HERE = path.dirname(fileURLToPath(import.meta.url)), DIR = path.resolve(process.argv[2] || process.env.NBQ_DIR || path.join(HERE, '..', '..'));
let pass = 0, fail = 0; const T = (n, ok, x) => { ok ? pass++ : fail++; console.log((ok ? 'PASS ' : 'FAIL ') + n + (!ok && x !== undefined ? ' ' + JSON.stringify(x).slice(0, 600) : '')) };
export function kindsOf(sql) {
  const k = new Set(), m = sql.match(/create type notif_kind\s+as\s+enum \(([^)]*)\)/);
  if (m) for (const x of m[1].matchAll(/'(\w+)'/g)) k.add(x[1]);
  for (const x of sql.matchAll(/alter\s+type\s+notif_kind\s+add\s+value\s+(?:if\s+not\s+exists\s+)?'(\w+)'/g)) k.add(x[1]);
  return k;
}
export function uncovered(kinds, covered) { return [...kinds].filter(k => !new RegExp(`'${k}'`).test(covered)) }
const rd = f => fs.readFileSync(path.join(DIR, f), 'utf8');
const rules = rd('server/notify/rules.mjs'), a = rules.indexOf('export function staleReason'), b = rules.indexOf('export function pickChannels');
const stance = rules.slice(a, b) + (rules.match(/export const (?:NO_STATE_STALE|STALE_BY_CTX|LATE_KINDS) = [^\n]*/g) || []).join('\n') + rd('tests/pg/notify_scenarios.mjs') + rd('tests/unit/late_join.mjs');
const kinds = kindsOf(readSchema(DIR));
T('自检：能解析出 notif_kind', kinds.size > 20 && kinds.has('request') && kinds.has('account_status'), kinds.size);
T('自检：解析兼容无 if not exists / 多行写法', [...kindsOf("alter type notif_kind\n add value 'zz_a'; alter type notif_kind add value if not exists 'zz_b';")].join() === 'zz_a,zz_b');
T('自检：漏一个种类会被抓到', uncovered(new Set(['request', 'zz_new_kind']), "'request'").join() === 'zz_new_kind');
const miss = uncovered(kinds, stance);
T('每个 notif_kind 都表态过时规则（staleReason / NO_STATE_STALE / 测试）', miss.length === 0, miss);
console.log(`notif_kind_cover: ${pass} passed, ${fail} failed`); process.exit(fail ? 1 : 0);
