// tools/lib/repo.mjs：仓库名（owner/name）解析的唯一来源（11-29 迁到组织时引入）。
// 顺序：NBQ_REPO → GITHUB_REPOSITORY → origin 地址 → 兜底常量；命令行 --owner / --name 给 shell 脚本用。
import path from 'node:path'; import { spawnSync } from 'node:child_process'; import { pathToFileURL } from 'node:url';
const DIR = process.argv[2] || path.join(path.dirname(new URL(import.meta.url).pathname), '..', '..');
const M = await import(pathToFileURL(path.join(DIR, 'tools/lib/repo.mjs')));
let pass = 0, fail = 0; const T = (n, ok, x) => { ok ? pass++ : fail++; console.log((ok ? 'PASS ' : 'FAIL ') + n + (!ok && x !== undefined ? ' ' + JSON.stringify(x).slice(0, 300) : '')) };
const none = () => '';

// ① remote 地址解析：只认 github.com 的 https / ssh；认不出返回 null（不猜）
const P = M.parseRemote;
T('https', P('https://github.com/acme/widgets') === 'acme/widgets');
T('https + .git + 末尾斜杠', P('https://github.com/acme/widgets.git') === 'acme/widgets' && P('https://github.com/acme/widgets/') === 'acme/widgets');
T('https 带令牌用户名', P('https://x-access-token:abc@github.com/acme/widgets.git') === 'acme/widgets');
T('scp 风格 ssh', P('git@github.com:acme/widgets.git') === 'acme/widgets');
T('ssh:// 风格', P('ssh://git@github.com/acme/widgets.git') === 'acme/widgets');
T('名字里有点和连字符', P('https://github.com/a-b/c.d-e.git') === 'a-b/c.d-e');
T('云会话代理地址 / 本地路径 / 别的主机 / 空：认不出 → null', [P('http://local_proxy@127.0.0.1:8080/git/acme/widgets'), P('/tmp/x/acme/widgets.git'), P('https://gitlab.com/acme/widgets'), P(''), P(undefined)].every(v => v === null));

// ② 优先级与兜底
T('NBQ_REPO 最优先', M.repoSlug({ NBQ_REPO: 'a/b', GITHUB_REPOSITORY: 'c/d' }, () => 'https://github.com/e/f') === 'a/b');
T('其次 GITHUB_REPOSITORY', M.repoSlug({ GITHUB_REPOSITORY: 'c/d' }, () => 'https://github.com/e/f') === 'c/d');
T('再次 origin 地址', M.repoSlug({}, () => 'https://github.com/e/f.git') === 'e/f');
T('都没有 → 兜底常量', M.repoSlug({}, none) === M.FALLBACK_REPO);
T('origin 认不出 → 兜底常量（不解析出错名字）', M.repoSlug({}, () => 'http://127.0.0.1:1/git/x') === M.FALLBACK_REPO);
T('环境变量写错（空串 / 没有斜杠 / 多余字符）→ 跳过，不让脚本拿到半截名字', M.repoSlug({ NBQ_REPO: '', GITHUB_REPOSITORY: 'noslash' }, () => 'https://github.com/e/f') === 'e/f' && M.repoSlug({ NBQ_REPO: 'a/b c' }, none) === M.FALLBACK_REPO);
T('兜底常量本身是 owner/name 形状', /^[\w.-]+\/[\w.-]+$/.test(M.FALLBACK_REPO));

// ③ 命令行（shell 脚本取值走这里）
const cli = (args, env) => spawnSync('node', [path.join(DIR, 'tools/lib/repo.mjs'), ...args], { env: { PATH: process.env.PATH, ...env }, encoding: 'utf8' });
let r = cli([], { NBQ_REPO: 'acme/widgets' }); T('CLI 打印 owner/name', r.status === 0 && r.stdout.trim() === 'acme/widgets', r.stdout + r.stderr);
r = cli(['--owner'], { NBQ_REPO: 'acme/widgets' }); T('CLI --owner', r.stdout.trim() === 'acme');
r = cli(['--name'], { NBQ_REPO: 'acme/widgets' }); T('CLI --name', r.stdout.trim() === 'widgets');
r = cli([], { GITHUB_REPOSITORY: 'org/repo' }); T('CLI 在 Actions 里读 GITHUB_REPOSITORY', r.stdout.trim() === 'org/repo');
console.log(`repo_resolve: ${pass} passed, ${fail} failed`); process.exit(fail ? 1 : 0);
