// 每周盘点（tools/lib/trigger_audit.mjs）：固定 JSON 样例，不碰网络。
import fs from 'node:fs'; import os from 'node:os'; import path from 'node:path'; import { spawnSync } from 'node:child_process';
const A = await import('../../tools/lib/trigger_audit.mjs'), FILE = new URL('../../tools/lib/trigger_audit.mjs', import.meta.url).pathname;
let ok = 0, bad = 0; const T = (n, c, d) => { if (c) ok++; else { bad++; console.log('✗', n, d === undefined ? '' : JSON.stringify(d)) } };
const t = (name, o = {}, prompt = '只读，只汇报。') => ({ name, enabled: true, cron_expression: '0 9 * * 1', next_run_at: '2027-01-04T00:00:00Z', derived_state: { prompt }, ...o });
const bound = { persist_session: true, persistent_session_id: 'session_1' }, now = Date.parse('2027-01-01T00:00:00Z');
const data = [
  t('绑定周期', bound, '在本对话继续，按上次结论核对。'),
  t('起新会话但只是记了来源会话', { persist_session: false, persistent_session_id: 'session_2' }),
  t('会写', {}, '核对后直接合并到 main。add_repo nanbanqiu'),
  t('没带仓库', {}, '在 nanbanqiu 仓库核对用量，只读。'),
  t('没连接器', { mcp_connections: [] }, '读 Gmail 里的账单，只读。'),
  t('上次失败', { last_run: { status: 'ROUTINE_RUN_STATUS_FAILED' } }),
  t('过期没跑', { next_run_at: '2026-12-20T00:00:00Z' }),
  t('复核巡检（所有者侧）'), t('复核巡检（固定会话）'),
  t('停掉的', { enabled: false, ...bound }), t('系统停的', { enabled: false, ended_reason: 'auto_disabled_env_deleted' }),
  t('密钥', {}, '用 token ghp_abcdefghijklmnopqrstuvwxyz012345 查。只读。'),
  { enabled: true },
];
const R = A.audit({ data, has_more: false }, { now }), of = k => R.findings.filter(f => f.kind === k).map(f => f.name);
T('绑固定会话：只算 persist_session 且启用的', of('bound').join() === '绑定周期', of('bound'));
T('依赖会话记忆单独标出', of('memory').join() === '绑定周期', of('memory'));
T('会写', of('write').join() === '会写', of('write'));
T('没带仓库 / 连接器', of('norepo').join() === '没带仓库' && of('noconn').join() === '没连接器', [of('norepo'), of('noconn')]);
T('失败 / 过期没跑 / 系统停用', of('failed').join() === '上次失败,过期没跑,系统停的', of('failed'));
T('重复（去掉括号后同名）', of('dup').length === 1 && /所有者侧.*固定会话/.test(of('dup')[0]), of('dup'));
T('密钥', of('secret').join() === '密钥', of('secret'));
T('缺字段的条目不抛错，计入总数', R.total === 13 && R.enabled === 11, R);
T('has_more=true 要说没看全', /没看全/.test(A.render(A.audit({ data: [], has_more: true }, { now }))));
T('报告不含会话编号与提示词原文', !/session_|add_repo nanbanqiu/.test(A.render(R)), A.render(R));
T('坏输入抛错，不假装干净', [null, {}, { data: 'x' }].every(x => { try { A.audit(x); return false } catch { return true } }));
// 从对话记录取结果
const tmp = fs.mkdtempSync(path.join(os.tmpdir(), 'nbq-aud-')), J = JSON.stringify;
const use = id => J({ type: 'assistant', message: { content: [{ type: 'tool_use', id, name: 'mcp__claude-code-remote__list_triggers' }] } });
const res = (id, content) => J({ type: 'user', message: { content: [{ type: 'tool_result', tool_use_id: id, content }] } });
const log = path.join(tmp, 's.jsonl'); fs.writeFileSync(log, [use('a'), res('a', J({ data: [], has_more: false })), use('b'), res('b', [{ type: 'text', text: J({ data: data.slice(0, 2), has_more: false }) }]), res('zz', '{"data":[1,2,3]}'), '坏行'].join('\n'));
T('取最后一次 list_triggers 的结果', A.fromTranscript(log).data.length === 2);
const big = path.join(tmp, 'out.txt'); fs.writeFileSync(big, J({ data, has_more: false })); fs.writeFileSync(log, [use('c'), res('c', `<persisted-output>\nOutput too large (50KB). Full output saved to: ${big}\n\nPreview…`)].join('\n'));
T('结果太大被存成文件：读那个文件', A.fromTranscript(log).data.length === 13);
const cli = a => spawnSync('node', [FILE, ...a], { encoding: 'utf8' });
T('命令行：--transcript 出报告、退出 0', (r => r.status === 0 && /定时任务盘点/.test(r.stdout))(cli(['--transcript', log])));
fs.writeFileSync(log, use('d'));
T('命令行：取不到结果 → 非 0 并说原因（不能静默当没问题）', (r => r.status !== 0 && /list_triggers/.test(r.stderr))(cli(['--transcript', log])));
console.log(`trigger_audit: ${ok} passed, ${bad} failed`); process.exit(bad ? 1 : 0);
