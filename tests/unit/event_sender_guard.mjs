// R027（12-18 复盘）：事件进了字典（schema.sql 的事件字典）却没有发送点 = 看板永远是 0，#1571 的 less_effect / follow_notify 就是复核才发现。
// 规则：字典里状态为 active 的事件，必须在 src/ 或 server/ 的某个文件里以字符串字面量出现，或在 schema.sql 的字典行之外出现（服务端函数里记的）。
// deprecated 的不要求。存量：本守卫上线时 active 缺发送点 = 0 条，之后不许新增（没有登记表，直接红）。
import fs from 'fs'; import path from 'path';
import { readSchema } from '../lib/schema.mjs';
const DIR = process.argv[2] || path.join(path.dirname(new URL(import.meta.url).pathname), '..', '..');
let pass = 0, fail = 0; const T = (n, ok, x) => { ok ? pass++ : fail++; if (!ok) console.log('FAIL ' + n + (x !== undefined ? ' ' + JSON.stringify(x) : '')) };
export const dictRows = sch => { const m = new Map(); for (const x of sch.matchAll(/^\s*\('([a-z0-9_]+)','[^']*','[^']*','(?:[^']|'')*','(client|server)','([a-z]+)',/gm)) m.set(x[1], { event: x[1], source: x[2], status: x[3] }); return [...m.values()] };
const walk = (d, o = []) => { if (!fs.existsSync(d)) return o; for (const f of fs.readdirSync(d, { withFileTypes: true })) { if (f.name === 'node_modules') continue; const p = path.join(d, f.name); f.isDirectory() ? walk(p, o) : /\.(js|mjs|ts|sql|html)$/.test(f.name) && o.push(p) } return o };
export const missing = (sch, texts) => dictRows(sch).filter(r => r.status === 'active').filter(r => {
  const re = new RegExp('[\'"`]' + r.event + '[\'"`]');
  if (texts.some(t => re.test(t))) return false;
  return !sch.split('\n').some(l => l.includes("'" + r.event + "'") && !/^\s*\('/.test(l) && !/^\s*'/.test(l)) }).map(r => r.event);

// 自测：必须抓到「进了字典没发送点」，且放行有发送点 / deprecated
const dict = "insert into t values\n ('ev_a','组','说明','p','client','active',null),\n ('ev_b','组','说明','p','server','active',null),\n ('ev_c','组','说明','p','client','deprecated',null);\n";
T('抓到：没有任何发送点', JSON.stringify(missing(dict, ['x()'])) === JSON.stringify(['ev_a', 'ev_b']), missing(dict, ['x()']));
T('放行：前台有字面量', JSON.stringify(missing(dict, ["track('ev_a')"])) === JSON.stringify(['ev_b']));
T('放行：服务端函数里记（字典行之外）', JSON.stringify(missing(dict + "perform log_event('ev_b');\n", ["track('ev_a')"])) === '[]');
T('不抓 deprecated', !missing(dict, []).includes('ev_c'));

const sch = readSchema(DIR);
const texts = [...walk(path.join(DIR, 'src')), ...walk(path.join(DIR, 'server'))].map(f => fs.readFileSync(f, 'utf8'));
T('字典解析到事件', dictRows(sch).length > 100, dictRows(sch).length);
const m = missing(sch, texts); T('active 事件都有发送点（缺：' + m.join(',') + '）', m.length === 0, m);
console.log(`${pass} passed, ${fail} failed`); process.exit(fail ? 1 : 0);
