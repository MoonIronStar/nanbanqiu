#!/usr/bin/env node
// 每周经验提炼的「收集」一步（确定性、不用模型）：输出最近 N 天（默认 7）的素材，≤ 60 行，只含摘要不含对话。
// 素材 = ① Issue/PR 评论里「踩过的坑」行（交接固定格式）② 逃逸缺陷.md / 技能 / 开发规矩 的近期提交 ③ 技能各条规则体量。
// 用法：node tools/lib/lessons_digest.mjs [天数]；出错不崩，只少一类素材。判断和改写由定时会话做（技能 §十一）。
import { execFileSync } from 'node:child_process';
import { REPO } from './repo.mjs';
const days = +process.argv[2] || 7, since = new Date(Date.now() - days * 864e5).toISOString();
const sh = (c, a) => { try { return execFileSync(c, a, { encoding: 'utf8', timeout: 180000, maxBuffer: 1 << 26, stdio: ['ignore', 'pipe', 'ignore'] }) } catch { return '' } };
// 评论取全（12-06）：原来只读第一页（按时间升序 100 条），一周 1400+ 条时九成多看不到。取数失败返回 null，要打出来，不能当成「0 条」
export const fetchBodies = (path, extra = [], run = (c, a) => execFileSync(c, a, { encoding: 'utf8', timeout: 180000, maxBuffer: 1 << 26, stdio: ['ignore', 'pipe', 'ignore'] })) => {
  try { return run('gh', ['api', '--paginate', '-X', 'GET', `repos/${REPO}/${path}`, '-f', 'per_page=100', ...extra, '--jq', '.[].body|@json']).split('\n').filter(Boolean).map(l => JSON.parse(l)) } catch { return null }
};
const got = (name, b) => { if (b === null) console.log(`⚠ 取数失败：${name}（本节不完整，别当成「没有」）`); return b || [] };
export const pitfalls = bodies => bodies.flatMap(b => String(b || '').split('\n').filter(l => /踩过的坑|教训|复发|第二次/.test(l)).map(l => l.replace(/[*_`]/g, '').trim().slice(0, 160)));
export const dupes = lines => { const k = l => l.replace(/\W+/g, '').slice(0, 24), m = new Map(); for (const l of lines) m.set(k(l), (m.get(k(l)) || 0) + 1); return [...m].filter(([, n]) => n > 1).map(([x]) => x) };
// 规则体检：每条编号规则 = 一行；年龄取 git blame 的提交日期；「近期被用到」= 它点名的 #号 / `脚本名` 在近 30 天提交说明或评论里出现过。老（>30 天）且没被用到 = 候选删除（时效性）；有 #号证据却从没出现 = 证据缺失
export const ruleKeys = line => [...new Set([...(line.match(/#\d{2,4}/g) || []), ...(line.match(/`([\w./-]+\.(?:mjs|sh|js))`/g) || []).map(x => x.replace(/`/g, ''))])];
export const latestCheck = bodies => [...bodies].reverse().find(b => /^\s*(<!--[\s\S]*?-->\s*)?\**【规则体检】/.test(b || '')) || '';   // 所有者周任务（#216）发的台账体检结论：有效性（命中 + 指标变化）
export const gateHits = (bodies, min = 2) => { const m = {}; for (const b of bodies) for (const l of String(b || '').split('\n')) { const x = /^NBQ-LEDGER v1 .*\| blocks=(\S+)\s*$/.exec(l); if (x && x[1] !== '-') for (const kv of x[1].split(',')) { const [g, n] = kv.split(':'); if (g && +n) m[g] = (m[g] || 0) + +n } } return Object.entries(m).filter(([, n]) => n >= min).sort((a, b) => b[1] - a[1]) };   // ③b（#410）：台账 #349 里 blocks=闸门:次数，近 N 天同一闸门 ≥2 次 = 升级候选
// ④（#1116）：交接评论固定一行「成本：本段会话数 N / 留下的编号意见数 M」→ 每个被采纳改动的成本 = ΣN ÷ ΣM（甲 §七）；没填数字的「待填」不计
export const adoptCost = bodies => { const rows = []; for (const b of bodies) for (const l of String(b || '').split('\n')) { const x = /本段会话数\s*[:：]?\s*(\d+)\s*[\/／]\s*留下的编号意见数\s*[:：]?\s*(\d+)/.exec(l); if (x) rows.push([+x[1], +x[2]]) } const s = rows.reduce((a, [n]) => a + n, 0), m = rows.reduce((a, [, k]) => a + k, 0); return { rows, sessions: s, kept: m, cost: m ? +(s / m).toFixed(2) : null } };
export const stale = (age, hits, days = 30) => age > days && hits === 0;
if (process.argv[1] && process.argv[1].endsWith('lessons_digest.mjs')) {
  const bodies = got('Issue / PR 评论', fetchBodies('issues/comments', ['-f', `since=${since}`]));
  const p = pitfalls(bodies); console.log(`## ① 近 ${days} 天评论里的踩坑 / 教训（扫了 ${bodies.length} 条评论，命中 ${p.length} 条，重复 ${dupes(p).length} 组 = 该升级成自动检查）`); p.slice(-40).forEach(l => console.log('- ' + l));
  const led = got('台账 #349', fetchBodies('issues/349/comments', ['-f', `since=${since}`]));
  const gh = gateHits(led); console.log(`## ③b 闸门命中（台账 #349，近 ${days} 天同一闸门 ≥2 次 = 升级候选：在 #216 开一条「一句话问话 + 建议的机器检查」，走 24 小时无异议机制；${gh.length} 个）`); gh.forEach(([g, n]) => console.log(`- ${g}：${n} 次`));
  const ac = adoptCost(bodies); console.log(`## ④ 每个被采纳改动的成本（交接「成本」行 ${ac.rows.length} 条：会话 ${ac.sessions} ÷ 留下的编号意见 ${ac.kept} = ${ac.cost ?? '—（无采纳）'}；与上周比，降 = 流程在变好）`);
  console.log('## ② 近期改动过的经验文档'); console.log(sh('git', ['log', `--since=${since}`, '--oneline', '--', '逃逸缺陷.md', '.claude/skills', '开发规矩.md']).split('\n').slice(0, 15).join('\n') || '（无）');
  console.log('## ③ 规则体检（老 >30 天且近 30 天没被用到 = 候选删除；净增行数必须 ≤ 0）');
  const chk = latestCheck(got('#216', fetchBodies('issues/216/comments'))); console.log(chk ? '- 台账体检（#216 最近一条，有效性）：\n' + chk.split('\n').slice(0, 8).map(x => '  ' + x.slice(0, 160)).join('\n') + '\n  → 删除候选取并集（本表时效 ∪ 体检无效/过时）；任一侧反对 = 保留一周' : '- 台账体检：#216 上还没有「【规则体检】」，只用时效一侧');
  const recent = sh('git', ['log', '--since=30 days ago', '--format=%s%n%b']) + bodies.join('\n'); let n = 0, un = 0;
  for (const f of sh('git', ['ls-files', '.claude/skills/collaborator-pitfalls']).split('\n').filter(x => x.endsWith('.md'))) { const txt = sh('git', ['show', 'HEAD:' + f]).split('\n'), bl = sh('git', ['blame', '--date=short', '-e', f]).split('\n');   // E1a：技能拆成入口 + 引用文件，逐个体检
  txt.forEach((l, i) => { if (!/^\d+\.\s/.test(l)) return; const d = (/(\d{4}-\d{2}-\d{2})/.exec(bl[i] || '') || [])[1], age = d ? Math.round((Date.now() - Date.parse(d)) / 864e5) : 0, keys = ruleKeys(l), hits = keys.filter(k => recent.includes(k)).length;
    if (stale(age, hits)) { n++; console.log(`- 候选删除（${age} 天、近期 0 次引用）：${l.slice(0, 60)}`) } else if (!keys.length) { if (age <= 30) { n++; if (n <= 5) console.log(`- 新规则缺证据（要写 #号 / 脚本名）：${l.slice(0, 60)}`) } else un++ } }); }
  if (un) console.log(`（另有 ${un} 条旧规则没写证据、无法自动检验：提炼时顺手补 #号 / 脚本名，补不出的就是该删的）`);
  if (n > 5) console.log(`…（共 ${n} 条要补证据 / 候选删除，仓库还不满 30 天，现在多数是「新规则」，满 30 天后才开始出现真正的候选删除）`); if (!n) console.log('（无）');
  console.log(sh('bash', ['-c', 'wc -l .claude/skills/*/SKILL.md']).trim());
}
