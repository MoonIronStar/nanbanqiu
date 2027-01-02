// 主干动态（12-15，所有者要求「让协作者及时知道什么已经做完，不重复劳动、不冲突；做成自动流程，不靠人提醒」）：
//   做完的事自动在 #216 留一行并 @ 对方。看板（collab_board.mjs）只看开着的 PR，下面这些以前没人说：
//   ① 合进 / 直推 main 的提交（collab-board.yml 的 feed 作业，push main 触发）
//   ② 没有 PR 的事：正式发送程序部署（deploy-notify）、正式库迁移（staging-migrate 的 auto-prod / apply）（workflow_run 触发）
//   ③ 所有者待办记回执（owner_todo.mjs --done 顺带调用）
//   ④ 会话手动报：node tools/lib/collab_feed.mjs note <已完成|正在做|计划|卡住> "<一句话>"（盘点、拍板、认领等没有提交的事）
// @ 谁：所有者侧（不在 .github/CO_OWNERS 里的账号）做的 → @ CO_OWNERS 里每个人；共同所有者做的 → 只记一行不 @（所有者已从看板收到 PR 提醒，避免邮件刷屏）。
// 去重：正文带隐藏标记 nbq-feed:<键>（push=提交号、run=运行号、note=正文哈希），近 3 天已有同键就不再发。
// 安全：只读事件载荷里的提交标题和运行元数据，不执行任何内容；标题按字符截断，不进 shell。
import fs from 'node:fs'; import path from 'node:path'; import crypto from 'node:crypto';
import { execFileSync } from 'node:child_process'; import { fileURLToPath, pathToFileURL } from 'node:url';
import { REPO } from './repo.mjs';

const ROOT = path.join(path.dirname(fileURLToPath(import.meta.url)), '..', '..');
export const FEED_ISSUE = 216, STATES = ['已完成', '正在做', '计划', '卡住'];
const SKIP_SUBJ = /^(合并 origin\/main|Merge (remote-tracking )?branch |Merge branch 'main'|Revert "变异|变异（)/;   // 同步 main、变异验证的临时提交不算「做完的事」
const cut = (s, n) => { const a = [...String(s).split('\n')[0].trim()]; return a.length > n ? a.slice(0, n).join('') + '…' : a.join('') };
export const coOwners = (txt = fs.readFileSync(path.join(ROOT, '.github/CO_OWNERS'), 'utf8')) => txt.split('\n').map(l => l.trim()).filter(l => l && !l.startsWith('#'));
const tag = key => `<!-- nbq-feed:${key} -->`;
const head = (actor, co) => { const owner = !co.includes(actor); return { at: owner ? co.map(c => '@' + c).join(' ') + ' ' : '', who: actor } };

// 纯函数：push 载荷 → 正文或 null（没有值得说的提交 / 机器人推送）
export function buildPush(ev, actor, co) {
  if (!ev || !ev.after || /\[bot\]$/.test(actor || '')) return null;
  const subs = (ev.commits || []).map(c => c.message || '').filter(m => !SKIP_SUBJ.test(m)).map(m => cut(m, 60));
  if (!subs.length) return null;
  const h = head(actor, co), more = subs.length > 8 ? `\n- …另 ${subs.length - 8} 个提交` : '';
  return `【主干动态 ${ev.after.slice(0, 7)}】${h.at}${h.who} 合进 main（已完成）：\n${subs.slice(0, 8).map(s => '- ' + s).join('\n')}${more}\n\n开工前 \`git pull\`；和你手上的改动撞文件就先同步。\n${tag('push:' + ev.after)}`;
}

// 纯函数：workflow_run 载荷 + 该运行的作业列表 → 正文或 null（只报正式环境真的执行了的）
export function buildRun(run, jobs, co) {
  if (!run || run.conclusion !== 'success') return null;
  const ok = (j, step) => j && j.conclusion === 'success' && (!step || (j.steps || []).some(s => s.name.startsWith(step) && s.conclusion === 'success'));
  const wf = String(run.path || '').split('@')[0].replace(/^\.github\/workflows\/|\.yml$/g, '');   // 按文件认工作流：run.name 是运行标题（run-name）
  let what = null;
  if (wf === 'deploy-notify') { const j = jobs.find(x => x.name === 'deploy'); if (ok(j, '部署')) what = `发送程序已部署（${/staging/.test(run.display_title || '') ? '测试库' : '正式'}）`; }
  if (wf === 'staging-migrate' && jobs.some(j => ['auto-prod', 'apply'].includes(j.name) && ok(j))) what = '正式库迁移已执行';
  if (!what) return null;
  const h = head(run.triggering_actor?.login || run.actor?.login || '', co);
  return `【主干动态 ${String(run.head_sha || '').slice(0, 7)}】${h.at}已完成：${what}（${h.who} 触发，run ${run.id}）\n${tag('run:' + run.id)}`;
}

// 纯函数：会话手动报 → 正文；状态不在四种里就抛错（逼着写清是计划还是已完成）
export function buildNote(state, text, actor, co) {
  if (!STATES.includes(state)) throw new Error(`状态只能是 ${STATES.join(' / ')}，收到「${state}」`);
  if (!String(text || '').trim()) throw new Error('缺正文');
  const h = head(actor, co), body = cut(text, 300);
  return `【主干动态】${h.at}${state}：${body}（${h.who} 会话）\n${tag('note:' + crypto.createHash('sha1').update(state + body).digest('hex').slice(0, 12))}`;
}

const gh = (args, input) => execFileSync('gh', ['api', ...args], { encoding: 'utf8', input, maxBuffer: 32 << 20, stdio: [input ? 'pipe' : 'ignore', 'pipe', 'pipe'] });
const keyOf = body => (/nbq-feed:([^ ]+) -->/.exec(body) || [])[1];
export function post(body, { repo = REPO, dry = false } = {}) {
  if (!body) return 'nothing';
  if (dry) { console.log(body); return 'dry' }
  const since = new Date(Date.now() - 3 * 864e5).toISOString(), key = keyOf(body);
  for (let p = 1; p <= 5; p++) {
    const page = JSON.parse(gh([`repos/${repo}/issues/${FEED_ISSUE}/comments?per_page=100&page=${p}&since=${since}`]));
    if (page.some(c => (c.body || '').includes(`nbq-feed:${key} -->`))) return 'dup';
    if (page.length < 100) break;
  }
  gh(['-X', 'POST', `repos/${repo}/issues/${FEED_ISSUE}/comments`, '--input', '-'], JSON.stringify({ body }));
  return 'posted';
}

const login = () => process.env.GITHUB_ACTOR || (() => { try { return gh(['user', '--jq', '.login']).trim() } catch { return '' } })();

if (import.meta.url === pathToFileURL(process.argv[1] || '').href) {
  const a = process.argv.slice(2), dry = a.includes('--dry'), co = coOwners(); let body = null;
  const bad = a.find(x => x !== '--dry' && (x.startsWith('-') || a[0] !== 'note')); if (bad !== undefined) { console.error(`❌ 不认识的参数：${bad}（只有 note <类> <正文> 和 --dry）。没有发。`); process.exit(2) }   // 01-02，守卫 unit/tool_args
  if (a[0] === 'note') body = buildNote(a[1], a.slice(2).filter(x => x !== '--dry').join(' '), login(), co);
  else {   // Actions：按事件类型取
    const ev = JSON.parse(fs.readFileSync(process.env.GITHUB_EVENT_PATH, 'utf8')), name = process.env.GITHUB_EVENT_NAME;
    if (name === 'push') body = buildPush(ev, process.env.GITHUB_ACTOR, co);
    else if (name === 'workflow_run') { const r = ev.workflow_run; body = buildRun(r, JSON.parse(gh([`repos/${REPO}/actions/runs/${r.id}/jobs`])).jobs || [], co) }
  }
  console.log('collab_feed:', post(body, { dry }));
}
