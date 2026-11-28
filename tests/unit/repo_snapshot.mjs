// tools/lib/repo_snapshot.mjs 的对比与验收逻辑（纯函数，不联网）
import path from 'node:path'; import { pathToFileURL } from 'node:url';
const DIR = process.argv[2] || path.join(path.dirname(new URL(import.meta.url).pathname), '..', '..');
const { diff, verify } = await import(pathToFileURL(path.join(DIR, 'tools/lib/repo_snapshot.mjs')));
let pass = 0, fail = 0; const T = (n, ok, x) => { ok ? pass++ : fail++; console.log((ok ? 'PASS ' : 'FAIL ') + n + (!ok && x !== undefined ? ' ' + JSON.stringify(x).slice(0, 300) : '')) };
const good = { slug: 'a/b', taken_at: '1', repo: { default_branch: 'main' }, rulesets: [{ name: 'main 防误操作', enforcement: 'active', rules: ['deletion', 'non_fast_forward', 'pull_request'], bypass: ['RepositoryRole:5:always'] }], environments: [{ name: 'backup' }, { name: 'production' }, { name: 'staging' }], secrets: ['X'] };
T('只有名字 / 时间戳不同 → 无差异', diff(good, { ...good, slug: 'c/d', taken_at: '2' }).length === 0);
const lost = JSON.parse(JSON.stringify(good)); lost.rulesets[0].rules = ['deletion', 'non_fast_forward'];
const d = diff(good, lost); T('ruleset 少一条规则 → 报差异并指出路径', d.length === 1 && d[0].path.startsWith('rulesets'), d);
const lostEnv = { ...good, environments: [{ name: 'backup' }] }; T('环境少了 → 差异', diff(good, lostEnv).length === 1);
T('全齐 → 验收全过', verify(good).every(x => x.ok === true), verify(good));
T('少 pull_request → 验收红', verify(lost).some(x => x.ok === false && /pull_request/.test(x.name)));
T('没有管理员豁免 → 验收红', verify({ ...good, rulesets: [{ ...good.rulesets[0], bypass: [] }] }).some(x => x.ok === false && /管理员/.test(x.name)));
T('读不了（403）→ 「无法核对」而不是通过', verify({ ...good, secrets: 'unreadable:403', environments: 'unreadable:403' }).filter(x => x.ok === null).length === 4);
console.log(`repo_snapshot: ${pass} passed, ${fail} failed`); process.exit(fail ? 1 : 0);
