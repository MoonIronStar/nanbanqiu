// 仓库配置快照与对比（组织迁移用，ADR 0024）：转移前拍一张、转移后拍一张，diff 为空 = 配置没丢。
//   node tools/lib/repo_snapshot.mjs [owner/name] > snap.json      拍快照（读不了的接口记 "unreadable:状态"，不当成「没有」）
//   node tools/lib/repo_snapshot.mjs --diff before.json after.json  对比；有差异退出码 1（owner / 名字 / 时间戳不算差异）
//   node tools/lib/repo_snapshot.mjs --verify [owner/name]          转移后验收：ruleset 的三条规则、environments、默认分支
// 只读，不改任何东西；密钥只记名字，不记值（API 本来也不给值）。
import { execFileSync } from 'node:child_process';
import fs from 'node:fs';
import { fileURLToPath } from 'node:url';
import { REPO } from './repo.mjs';

const api = (p) => { try { return JSON.parse(execFileSync('gh', ['api', '--paginate', p], { encoding: 'utf8', stdio: ['ignore', 'pipe', 'pipe'], timeout: 60000 }) || 'null') }
  catch (e) { const m = /HTTP (\d+)/.exec(String(e.stderr || e.message)); return `unreadable:${m ? m[1] : 'err'}` } };
const pick = (o, ks) => (o && typeof o === 'object') ? Object.fromEntries(ks.map(k => [k, o[k]])) : o;
const names = (x, k) => Array.isArray(x) ? x.map(i => i[k]).sort() : x;

export function snapshot(slug) {
  const R = `repos/${slug}`, repo = api(R), rs = api(`${R}/rulesets`);
  const rulesets = Array.isArray(rs) ? rs.map(r => { const d = api(`${R}/rulesets/${r.id}`); return d && typeof d === 'object' ? { name: d.name, enforcement: d.enforcement, target: d.target, bypass: (d.bypass_actors || []).map(b => `${b.actor_type}:${b.actor_id}:${b.bypass_mode}`).sort(), rules: (d.rules || []).map(x => x.type).sort(), conditions: d.conditions } : d }) : rs;
  const envs = api(`${R}/environments`), envList = envs && envs.environments;
  return {
    taken_at: new Date().toISOString(), slug,
    repo: pick(repo, ['default_branch', 'visibility', 'has_issues', 'has_wiki', 'has_projects', 'allow_squash_merge', 'allow_merge_commit', 'allow_rebase_merge', 'delete_branch_on_merge', 'allow_auto_merge', 'archived']),
    rulesets,
    environments: Array.isArray(envList) ? envList.map(e => ({ name: e.name, protection: (e.protection_rules || []).map(p => p.type).sort(), branch_policy: e.deployment_branch_policy })).sort((a, b) => a.name.localeCompare(b.name)) : envs,
    secrets: (() => { const s = api(`${R}/actions/secrets`); return s && s.secrets ? names(s.secrets, 'name') : s })(),
    variables: (() => { const s = api(`${R}/actions/variables`); return s && s.variables ? names(s.variables, 'name') : s })(),
    env_secrets: Array.isArray(envList) ? Object.fromEntries(envList.map(e => { const s = api(`${R}/environments/${encodeURIComponent(e.name)}/secrets`); return [e.name, s && s.secrets ? names(s.secrets, 'name') : s] })) : null,
    hooks: (() => { const h = api(`${R}/hooks`); return Array.isArray(h) ? h.map(x => x.config && x.config.url && new URL(x.config.url).host).sort() : h })(),
    labels: (() => { const l = api(`${R}/labels`); return Array.isArray(l) ? names(l, 'name') : l })(),
    actions_permissions: api(`${R}/actions/permissions`),
  };
}

// 对比：忽略 slug / 时间戳；返回差异列表（路径 + 前后值）
export function diff(a, b, p = '', out = []) {
  if (p === '' && a && b) { a = { ...a, slug: undefined, taken_at: undefined }; b = { ...b, slug: undefined, taken_at: undefined } }
  if (JSON.stringify(a) === JSON.stringify(b)) return out;
  if (a && b && typeof a === 'object' && typeof b === 'object' && !Array.isArray(a) && !Array.isArray(b)) { for (const k of new Set([...Object.keys(a), ...Object.keys(b)])) diff(a[k], b[k], p ? `${p}.${k}` : k, out) }
  else out.push({ path: p, before: a, after: b });
  return out;
}

// 验收：转移后必须成立的几条（读不了 = 不能算通过，单独报「无法核对」）
export function verify(s) {
  const res = [], ok = (n, v, why) => res.push({ name: n, ok: v === true ? true : v === null ? null : false, why });
  const un = v => typeof v === 'string' && v.startsWith('unreadable');
  ok('默认分支是 main', s.repo && s.repo.default_branch === 'main', s.repo);
  const main = Array.isArray(s.rulesets) ? s.rulesets.find(r => /main/.test(r.name || '')) : null;
  ok('main 的 ruleset 存在且启用', Array.isArray(s.rulesets) ? !!main && main.enforcement === 'active' : null, s.rulesets);
  for (const t of ['deletion', 'non_fast_forward', 'pull_request']) ok(`ruleset 含 ${t}（转移演练里 pull_request 没存上，必须核对）`, main ? main.rules.includes(t) : null, main && main.rules);
  ok('ruleset 的豁免里仍有管理员角色（actor_type RepositoryRole）', main ? main.bypass.some(b => b.startsWith('RepositoryRole:')) : null, main && main.bypass);
  for (const e of ['backup', 'production', 'staging']) ok(`environment ${e} 在`, Array.isArray(s.environments) ? s.environments.some(x => x.name === e) : null, s.environments);
  ok('仓库级 Secrets 能读到名字', un(s.secrets) ? null : Array.isArray(s.secrets) && s.secrets.length > 0, s.secrets);
  return res;
}

if (process.argv[1] === fileURLToPath(import.meta.url)) {
  const [a, b, c] = process.argv.slice(2);
  if (a === '--diff') { const d = diff(JSON.parse(fs.readFileSync(b, 'utf8')), JSON.parse(fs.readFileSync(c, 'utf8'))); console.log(d.length ? d.map(x => `≠ ${x.path}\n   前 ${JSON.stringify(x.before)}\n   后 ${JSON.stringify(x.after)}`).join('\n') : '✅ 配置快照一致'); process.exit(d.length ? 1 : 0) }
  if (a === '--verify') { const r = verify(snapshot(b || REPO)); for (const x of r) console.log(`${x.ok === true ? '✅' : x.ok === null ? '❔ 无法核对' : '❌'} ${x.name}${x.ok === true ? '' : ' ' + JSON.stringify(x.why).slice(0, 200)}`); process.exit(r.some(x => x.ok !== true) ? 1 : 0) }
  console.log(JSON.stringify(snapshot(a || REPO), null, 1));
}
