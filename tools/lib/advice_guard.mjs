// 撤不回的建议之前先查现行决定（12-31 逃逸缺陷「照旧决定建议删数据」，流程类第 2 次 → 自动检查）。Stop 钩子经 role_guard.mjs 调用。
// 规则：这一轮发出去的话（直接回复 + 回复 / 发消息类工具的正文）里出现「删数据、清掉、永远不能」这类撤不回的建议，
//   而这一轮既没跑过 `decision_refs.mjs --find`，正文里也没写依据的决定编号（D:xxx）→ 退回一次，提醒先查台账和现行代码。
// 另一条：给所有者的本机命令里用 find … | head 找仓库 → 退回（固定路径 ~/Documents/nanbanqiu）。
// 安全阀：同一次停止只退回一次（stop_hook_active）；读不到记录 / 出错 → 放行。否定句（不删、草稿不清）和「」里的引文不算。
import fs from 'node:fs';

export const RISKY = /删(掉|除)?(这批|全部|数据|草稿|记录|表|账号|旧)|清(掉|除|空)(这批|草稿|数据|记录|旧|$|[，。、])|建议清|永远不能|永远用不上|永久删除|drop\s+table|truncate\s/i;
const NEG = /不(要|用|再|会)?(删|清)|别(删|清)|(删|清)不(掉|了)|收回|不建议/;
const SAY_TOOL = /(^|__)(reply|post_message|send_message|update_message)$/;

// 最后一轮（最后一条人说的话之后）助手说的话和跑过的命令
export function lastTurn(jsonl) {
  const rows = String(jsonl || '').split('\n').filter(Boolean).map(l => { try { return JSON.parse(l) } catch { return null } }).filter(Boolean);
  const human = r => r.type === 'user' && !r.isMeta && (typeof r.message?.content === 'string' ? !/^<(system-reminder|command-|local-command)/.test(r.message.content.trim())
    : Array.isArray(r.message?.content) && r.message.content.some(b => b.type === 'text' && !/^<system-reminder>/.test(String(b.text).trim())));
  let start = 0; for (let i = rows.length - 1; i >= 0; i--) if (human(rows[i])) { start = i + 1; break }
  const said = [], cmds = [];
  for (const r of rows.slice(start)) {
    if (r.type !== 'assistant' || !Array.isArray(r.message?.content)) continue;
    for (const b of r.message.content) {
      if (b.type === 'text') said.push(b.text);
      else if (b.type === 'tool_use' && SAY_TOOL.test(b.name || '') && typeof b.input?.text === 'string') said.push(b.input.text);
      else if (b.type === 'tool_use' && b.name === 'Bash') cmds.push(String(b.input?.command || ''));
    }
  }
  return { said: said.join('\n'), cmds };
}

export function riskyLines(text) {
  return String(text).split('\n').map(l => l.replace(/「[^」]*」/g, '')).filter(l => RISKY.test(l) && !NEG.test(l));
}

export function decide({ said, cmds, stopActive = false }) {
  if (stopActive) return null;
  // 12-31：给所有者的本机命令用 find … | head 挑仓库，挑中了他电脑上 GitHub Copilot 的副本（~/.copilot/repos/nanbanqiu）。主仓库路径固定：~/Documents/nanbanqiu
  if (/find\s+~[^\n]*\|\s*head\b/.test(said)) return '回复里给所有者的命令用 `find … | head` 找仓库目录，会挑错（他电脑上有好几份副本）。固定写 `cd ~/Documents/nanbanqiu && …` 再发。';
  const lines = riskyLines(said); if (!lines.length) return null;
  if (/\bD:[a-z0-9][a-z0-9-]{1,40}\b/.test(said) || cmds.some(c => /decision_refs\.mjs\s+--find/.test(c))) return null;
  return `这一轮的回复里有撤不回的建议（${lines[0].trim().slice(0, 60)}），但没查过现行决定。先跑 \`node tools/lib/decision_refs.mjs --find <关键词>\`，`
    + `再看现行代码 / 测试里的规则和近期合并的 PR（git log --grep），确认前提没被新决定取代；在回复里写明依据（台账的 D:编号或 PR 号和日期）再发。`;
}

export function stopReason(input) {
  try {
    if (!input?.transcript_path || !fs.existsSync(input.transcript_path)) return null;
    const st = fs.statSync(input.transcript_path), fd = fs.openSync(input.transcript_path, 'r'), n = Math.min(st.size, 4 << 20), buf = Buffer.alloc(n);
    fs.readSync(fd, buf, 0, n, st.size - n); fs.closeSync(fd);
    return decide({ ...lastTurn(buf.toString('utf8')), stopActive: !!input.stop_hook_active });
  } catch { return null }
}
