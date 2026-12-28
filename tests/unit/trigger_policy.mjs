// 定时任务护栏（12-28）：绑固定会话的定时任务每次触发整段重读历史。规则见 tools/lib/trigger_policy.mjs。
import fs from 'node:fs'; import os from 'node:os'; import path from 'node:path';
const P = await import('../../tools/lib/trigger_policy.mjs'), G = await import('../../tools/lib/token_guard.mjs');
let ok = 0, bad = 0; const T = (n, c, d) => { if (c) ok++; else { bad++; console.log('✗', n, d === undefined ? '' : JSON.stringify(d)) } };
const tmp = fs.mkdtempSync(path.join(os.tmpdir(), 'nbq-trig-')); process.env.NBQ_GUARD_DIR = tmp; delete process.env.NBQ_TRIG; delete process.env.NBQ_NOSUB_K;
const big = path.join(tmp, 'big.jsonl'), small = path.join(tmp, 'small.jsonl');
const usage = n => JSON.stringify({ type: 'assistant', message: { usage: { input_tokens: n }, content: [] } });
fs.writeFileSync(big, usage(60000)); fs.writeFileSync(small, usage(59999));
const CT = 'mcp__claude-code-remote__create_trigger';
let n = 0; const pre = (tool_input, o = {}) => G.preDecision({ tool_name: CT, tool_input, session_id: o.sid || 's' + n++, transcript_path: o.tp || small });
const out = d => d?.hookSpecificOutput || {}, denied = d => out(d).permissionDecision === 'deny';

// 该拦
T('周期任务绑本会话：小会话也拦（每次触发都重读，且越来越长）', denied(pre({ name: 'a', cron_expression: '0 9 * * 1' })));
T('周期任务绑别的会话：拦', denied(pre({ name: 'a', cron_expression: '0 9 * * 1', persistent_session_id: 'session_x' })));
T('一次性绑别的会话：拦（对方多大不知道）', denied(pre({ name: 'a', run_once_at: '2027-01-01T00:00:00Z', persistent_session_id: 'session_x' })));
T('一次性绑本会话、上下文刚到阈值：拦', denied(pre({ name: 'a', run_once_at: '2027-01-01T00:00:00Z' }, { tp: big })));
const why = out(pre({ name: 'a', cron_expression: '0 9 * * 1' })).permissionDecisionReason;
T('拒绝理由带台账标签、给替代参数、说明再调一次放行', /^\[nbq:wake\] /.test(why) && /create_new_session_on_fire=true/.test(why) && /再调一次/.test(why), why);
// 该放
T('一次性绑本会话、上下文差 1 token 不到阈值：放', pre({ name: 'a', run_once_at: '2027-01-01T00:00:00Z' }) === null);
T('读不到对话记录：一次性绑本会话放行', pre({ name: 'a', run_once_at: '2027-01-01T00:00:00Z' }, { tp: path.join(tmp, 'none') }) === null);
T('每次开新会话、不碰仓库、只读：放行无提示', pre({ name: 'a', cron_expression: '0 9 * * 1', create_new_session_on_fire: true, prompt: '核对天气。只读。不合并、不推分支。' }, { tp: big }) === null);
T('提示词里写了 add_repo 也要提醒（实跑：新会话没有这个工具）', /设置页挂上仓库/.test(out(pre({ name: 'ar', create_new_session_on_fire: true, prompt: '先 add_repo 并 clone nanbanqiu。只读。' })).additionalContext || ''));
// 二次放行，按任务区分
const a = { name: 'weekly', cron_expression: '0 9 * * 1' };
T('同一个任务再调一次放行', denied(pre(a, { sid: 'r' })) && pre(a, { sid: 'r' }) === null);
T('同一会话里另一个任务仍要提醒一次', denied(pre({ ...a, name: 'monthly' }, { sid: 'r' })));
T('create_new_session_on_fire 传字符串 "false"：按绑会话处理', denied(pre({ name: "str", cron_expression: "0 9 * * 1", create_new_session_on_fire: "false" })));
// 开新会话的提示
const h = out(pre({ name: 'a', cron_expression: '0 9 * * 1', create_new_session_on_fire: true, prompt: '在 nanbanqiu 仓库核对用量，然后合并 PR。token=ghp_abcdefghijklmnopqrstuvwxyz012345' }));
T('新会话：没写接仓库 / 会写 / 带密钥 → 只提示不拦', !h.permissionDecision && /\[nbq:trig\]/.test(h.additionalContext) && /仓库/.test(h.additionalContext) && /只读/.test(h.additionalContext) && /密钥/.test(h.additionalContext), h);
// 开关与坏输入
process.env.NBQ_TRIG = '0'; T('NBQ_TRIG=0 关闭', pre(a) === null); delete process.env.NBQ_TRIG;
process.env.NBQ_NOSUB_K = '0'; T('NBQ_NOSUB_K=0：按上下文的规则关掉，周期任务仍提醒', pre({ name: 'a', run_once_at: 'x' }, { tp: big }) === null && denied(pre(a))); delete process.env.NBQ_NOSUB_K;
process.env.NBQ_NOSUB_K = '80'; T('阈值可调：80K 时 60K 会话的一次性任务放行', pre({ name: 'a', run_once_at: 'x' }, { tp: big }) === null); delete process.env.NBQ_NOSUB_K;
T('没有 tool_input / 空对象 / 类型不对：不抛错', [undefined, {}, { prompt: 5, name: {} }].every(x => { try { pre(x); return true } catch { return false } }));
const boom = G.preDecision({ tool_name: CT, tool_input: { get create_new_session_on_fire() { throw new Error('boom') } }, session_id: 'e' });
T('护栏自身出错：放行且用户看得见', !out(boom).permissionDecision && /出错已放行.*boom/.test(boom?.systemMessage || ''), boom);
// 标记写不下去时不能每次都拦（否则卡死）
process.env.NBQ_GUARD_DIR = path.join(tmp, 'no', 'such'); T('标记目录不可写：放行', pre(a) === null && G.preDecision({ tool_name: 'mcp__claude-code-remote__send_later', tool_input: {}, transcript_path: big, session_id: 'w' }) === null); process.env.NBQ_GUARD_DIR = tmp;

// 写动作识别（盘点与提示共用）
T('否定句不算写', ['只读，不改代码、不开 PR。', '不合并、不推任何分支。', '不做：删除、force push、对外发布', 'never merge or push', '部署、对外发布、删除只提案或登记 owner_todos'].every(s => !P.writeVerbs(s).length), ['只读，不改代码、不开 PR。', '不合并、不推任何分支。', '不做：删除、force push、对外发布', 'never merge or push'].map(P.writeVerbs));
T('肯定句算写', ['合并走 land_pr.sh', '不停下来问，直接合并到 main', '清理旧分支并删除', '跑完 update_trigger 停掉自己'].every(s => P.writeVerbs(s).length), ['合并走 land_pr.sh', '不停下来问，直接合并到 main', '清理旧分支并删除', '跑完 update_trigger 停掉自己'].map(P.writeVerbs));
console.log(`trigger_policy: ${ok} passed, ${bad} failed`); process.exit(bad ? 1 : 0);
