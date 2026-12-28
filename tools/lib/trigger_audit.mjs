// 定时任务每周盘点（12-28）：只出报告，不改任何任务。脚本调不到 MCP，数据由会话先调一次 list_triggers（limit 100），
// 本脚本直接从对话记录里取原始结果（不让模型转抄）：node tools/lib/trigger_audit.mjs [--transcript <记录.jsonl> | <结果.json>]
import fs from 'node:fs'; import os from 'node:os'; import path from 'node:path'; import { fileURLToPath } from 'node:url';
import { writeVerbs, needsRepo, hasSecret } from './trigger_policy.mjs';
const KINDS = { bound: '绑固定会话（每次触发重读历史；建议改为每次开新会话）', memory: '提示词像是依赖会话记忆（改绑前要改成自己能查到）', write: '提示词可能写 / 合并 / 删除 / 发布（确认是否该只读）', secret: '提示词像含密钥或个人信息（仓库与日志公开，尽快删）', norepo: '提到仓库（确认任务设置里挂了仓库、手动跑成过；盘点看不到挂没挂）', noconn: '要用连接器但没带', failed: '上次失败 / 过期没跑 / 被系统停用', dup: '疑似重复' };
export function audit(input, { now = Date.now() } = {}) {
  const list = Array.isArray(input) ? input : input?.data; if (!Array.isArray(list)) throw new Error('输入不是 list_triggers 的结果（缺 data 数组）');
  const findings = [], add = (kind, name, note = '') => findings.push({ kind, name, note }), names = new Map();
  for (const t of list) {
    const name = String(t?.name || '（无名）'), p = String(t?.derived_state?.prompt || t?.prompt || '');
    if (t?.ended_reason && t.ended_reason !== 'run_once_fired' || t?.suspension_reason) add('failed', name, t.ended_reason || t.suspension_reason);
    if (!t?.enabled) continue;
    const isBound = t.persist_session === true && !!t.persistent_session_id;
    if (isBound) add('bound', name, t.cron_expression ? '周期' : '一次性');
    if (isBound && /本对话|本会话|上次|刚才|之前说/.test(p)) add('memory', name);
    const w = writeVerbs(p); if (w.length) add('write', name, w.join('、'));
    if (hasSecret(p)) add('secret', name);
    if (!isBound && needsRepo(p)) add('norepo', name);
    if (!isBound && /gmail|slack|google drive|邮箱|日历/i.test(p) && !t.mcp_connections?.length) add('noconn', name);
    if (t.last_run?.status && !/SUCCEEDED|RUNNING|PENDING/.test(t.last_run.status)) add('failed', name, '上次运行没成功');
    else if (t.next_run_at && Date.parse(t.next_run_at) < now - 2 * 86400e3) add('failed', name, '过了下次运行时间 2 天以上');
    const k = name.replace(/[（(][^）)]*[）)]|\s|\d{1,2}[:：-]\d{2}/g, ''); names.set(k, [...(names.get(k) || []), name]);
  }
  for (const v of names.values()) if (v.length > 1) add('dup', v.join(' / '));
  return { total: list.length, enabled: list.filter(t => t?.enabled).length, partial: !!input.has_more, findings };
}
export function render(r) {
  const out = [`定时任务盘点：共 ${r.total} 个，启用 ${r.enabled} 个${r.partial ? '（has_more=true，没看全，翻页后重跑）' : ''}`];
  for (const [k, title] of Object.entries(KINDS)) { const f = r.findings.filter(x => x.kind === k); if (f.length) out.push(`- ${title}：${f.map(x => x.name + (x.note ? `（${x.note}）` : '')).join('；')}`) }
  if (!r.findings.length) out.push('- 没有发现问题');
  out.push('说明：只看得到「送达」不等于任务做成；只出清单，改绑 / 停用 / 删除由所有者定。');
  return out.join('\n');
}
export function fromTranscript(file) {
  const ids = new Set(); let last = null;
  for (const l of fs.readFileSync(file, 'utf8').split('\n')) {
    if (!l.includes('tool_')) continue; let c; try { c = JSON.parse(l).message?.content } catch { continue } if (!Array.isArray(c)) continue;
    for (const b of c) {
      if (b?.type === 'tool_use' && /list_triggers$/.test(b.name)) ids.add(b.id);
      if (b?.type !== 'tool_result' || !ids.has(b.tool_use_id) || b.is_error) continue;
      let s = typeof b.content === 'string' ? b.content : (b.content || []).map(x => x?.text || '').join('');
      const saved = /saved to: (\S+)/.exec(s); if (saved) s = fs.readFileSync(saved[1], 'utf8');
      try { let v = JSON.parse(s); if (Array.isArray(v)) v = JSON.parse(v.map(x => x?.text || '').join('')); if (Array.isArray(v?.data)) last = v } catch { }
    }
  }
  if (!last) throw new Error(`${file} 里没有可读的 list_triggers 结果：先调一次 list_triggers（limit 100）`);
  return last;
}
const newest = () => { const root = path.join(os.homedir(), '.claude/projects'); return fs.readdirSync(root, { withFileTypes: true }).filter(d => d.isDirectory()).flatMap(d => fs.readdirSync(path.join(root, d.name)).filter(f => f.endsWith('.jsonl')).map(f => path.join(root, d.name, f))).sort((a, b) => fs.statSync(b).mtimeMs - fs.statSync(a).mtimeMs)[0] };
if (process.argv[1] && path.resolve(process.argv[1]) === fileURLToPath(import.meta.url)) {
  try { const [a, b] = process.argv.slice(2); console.log(render(audit(a && a !== '--transcript' ? JSON.parse(fs.readFileSync(a, 'utf8')) : fromTranscript(b || newest())))) }
  catch (e) { console.error('盘点没做成：' + e.message); process.exit(1) }
}
