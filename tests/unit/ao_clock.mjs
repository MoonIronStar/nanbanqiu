// 澳网同步准点闹钟（server/notify/ao_clock.mjs）：什么时候触发、带什么输入、失败怎么重试。
import fs from 'node:fs'; import path from 'node:path'; import { fileURLToPath } from 'node:url';
import { aoClock, aoSlot, INPUTS, DISPATCH_URL } from '../../server/notify/ao_clock.mjs';
const ROOT = path.resolve(path.dirname(fileURLToPath(import.meta.url)), '..', '..');
let pass = 0, fail = 0; const T = (n, ok, x) => { ok ? pass++ : fail++; if (!ok) console.log('FAIL ' + n + (x !== undefined ? ' ' + JSON.stringify(x).slice(0, 300) : '')) };
const at = s => Date.parse(s + '+11:00');   // 墨尔本夏令时

T('00:00 起整点内算一档', aoSlot(at('2027-01-05T00:00:00')) === '2027-01-05T00' && aoSlot(at('2027-01-05T00:59:00')) === '2027-01-05T00');
T('00:00 档到 02-01 为止', aoSlot(at('2027-02-01T00:00:00')) === '2027-02-01T00' && aoSlot(at('2027-02-02T00:00:00')) === null);
T('18:00 档只在赛期 01-11～01-31', aoSlot(at('2027-01-10T18:00:00')) === null && aoSlot(at('2027-01-11T18:00:00')) === '2027-01-11T18' && aoSlot(at('2027-01-31T18:00:00')) !== null && aoSlot(at('2027-02-01T18:00:00')) === null);
T('其他钟点不触发', aoSlot(at('2027-01-12T17:59:00')) === null && aoSlot(at('2027-01-12T01:00:00')) === null);

const mem = () => { const m = new Map(); return { m, head: async k => m.get(k) || null, put: async (k, v) => { m.set(k, v) } } };
const calls = []; let status = 204; const fetch = async (u, o) => { calls.push([u, o]); return { ok: status < 300, status } };
const log = { log() { }, error() { } }, now = at('2027-01-12T18:00:00');
const env = { GH_DISPATCH_TOKEN: 't', DIGESTS: mem() };
T('没配密钥：不触发', (await aoClock({ DIGESTS: mem() }, { now, fetch, log })) === null && calls.length === 0);
status = 401; let r = await aoClock(env, { now, fetch, log }); T('失败：不记号，下一分钟再试', r.ok === false && env.DIGESTS.m.size === 0);
status = 204; r = await aoClock(env, { now: now + 60000, fetch, log }); T('重试成功并记号', r.ok === true && env.DIGESTS.m.size === 1 && calls.length === 2);
await aoClock(env, { now: now + 120000, fetch, log }); T('同一档不再发', calls.length === 2);
const body = JSON.parse(calls[1][1].body);
T('发到 main 的 metrics.yml，带 ao 和 watch 两个输入', calls[1][0] === DISPATCH_URL && body.ref === 'main' && body.inputs.ao === 'true' && body.inputs.watch === 'write', body);

// 和工作流对得上：输入名存在、write 是可选值；Worker 真的调了它
const yml = fs.readFileSync(path.join(ROOT, '.github/workflows/metrics.yml'), 'utf8');
for (const k of Object.keys(INPUTS)) T(`metrics.yml 有输入 ${k}`, new RegExp(`\\n      ${k}: \\{`).test(yml));
T('watch 的可选值含 write', /\n      watch: \{[^\n]*options: \[[^\]]*\bwrite\b/.test(yml));
T('定时 Worker 调用了 aoClock', /aoClock\(env\)/.test(fs.readFileSync(path.join(ROOT, 'worker/notify.mjs'), 'utf8')));
console.log(`ao_clock: ${pass} passed, ${fail} failed`); process.exit(fail ? 1 : 0);
