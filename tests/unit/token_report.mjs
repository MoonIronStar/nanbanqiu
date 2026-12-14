// tools/lib/token_report.mjs 的「回合识别」：用户消息的 content 可能是字符串，也可能是内容块数组（桌面端 / 云端会话）。
// 反例（11-29）：台账 #349 的 169 行全是协作者账号，所有者侧一行都没有——所有者会话的用户消息是数组，旧代码只认字符串，human 恒为 0，被「human<3 不记」整条跳过。
import path from 'node:path'; import { pathToFileURL } from 'node:url';
const DIR = process.argv[2] || path.join(path.dirname(new URL(import.meta.url).pathname), '..', '..');
const { analyze } = await import(pathToFileURL(path.join(DIR, 'tools/lib/token_report.mjs')));
let pass = 0, fail = 0; const T = (n, ok, x) => { ok ? pass++ : fail++; console.log((ok ? 'PASS ' : 'FAIL ') + n + (!ok && x !== undefined ? '  ' + JSON.stringify(x) : '')) };
const J = a => a.map(o => JSON.stringify(o)).join('\n');
const usage = (r) => ({ input_tokens: 1, cache_read_input_tokens: r, cache_creation_input_tokens: 0, output_tokens: 5 });
const asst = (id, r, content = [{ type: 'text', text: '好' }]) => ({ type: 'assistant', uuid: 'a' + id, message: { id: 'm' + id, content, usage: usage(r) } });
const userStr = (t, extra = {}) => ({ type: 'user', userType: 'external', message: { role: 'user', content: t }, ...extra });
const userArr = (t, extra = {}) => ({ type: 'user', userType: 'external', message: { role: 'user', content: [{ type: 'text', text: t }] }, ...extra });
const toolRes = id => ({ type: 'user', userType: 'external', message: { role: 'user', content: [{ type: 'tool_result', tool_use_id: id, content: 'ok' }] } });
const toolUse = id => asst('t' + id, 100, [{ type: 'tool_use', id, name: 'Bash', input: {} }]);

// 1) 旧行为不变：字符串消息 = 一个人类回合
const a = analyze(J([userStr('你好'), asst(1, 1000), userStr('再来'), asst(2, 2000)]));
T('字符串用户消息：2 个人类回合、读 3000', a.human === 2 && a.turns === 2 && a.read === 3000, a);
// 2) 反例：数组内容块的用户消息也是一个回合（旧代码 human=0）
const b = analyze(J([userArr('你好'), asst(1, 1000), userArr('再来'), asst(2, 2000)]));
T('数组内容块用户消息：2 个人类回合（旧代码为 0）', b.human === 2 && b.turns === 2 && b.read === 3000, b);
// 3) 工具结果不开新回合：一个人类回合里多次工具调用，读量全记在这一回合
const c = analyze(J([userArr('干活'), toolUse('x1'), toolRes('x1'), toolUse('x2'), toolRes('x2'), asst(9, 500)]));
T('tool_result 不算新回合：1 回合、3 次调用', c.turns === 1 && c.calls === 3 && c.human === 1, c);
T('开场基线 ctx0 = 第一次调用的上下文；每条人类消息调用数 = 3（12-14）', c.ctx0 === 101 && c.callsPerHuman === 3 && a.ctx0 === 1001 && a.callsPerHuman === 1, [c.ctx0, c.callsPerHuman, a.ctx0, a.callsPerHuman]);
// 4) 通知回合（origin.kind != human）不算人类，字符串 / 数组都一样
const d = analyze(J([userArr('a'), asst(1, 10), userArr('<task-notification/>', { origin: { kind: 'task-notification' } }), asst(2, 20), userStr('n', { origin: { kind: 'system' } }), asst(3, 30)]));
T('origin.kind 非 human = 通知：人 1 / 通知 2', d.human === 1 && d.notif === 2, d);
// 5) 只有图片 / 空文本的数组、纯 system-reminder 注入不算人类回合
const e = analyze(J([{ type: 'user', userType: 'external', message: { role: 'user', content: [{ type: 'image', source: {} }] } }, asst(1, 10)]));
T('没有文本块的数组消息不开回合', e.turns === 0, e);
const f = analyze(J([userArr('   ')]));
T('空白文本不开回合', f.turns === 0, f);
// 6) 坏行不崩
T('坏行不崩', analyze('not json\n' + J([userArr('x'), asst(1, 5)])).human === 1);
console.log(`\ntoken_report: ${pass} passed, ${fail} failed`); process.exit(fail ? 1 : 0);
