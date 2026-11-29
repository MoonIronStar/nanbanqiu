// 仓库名（owner/name）的唯一来源（11-29 迁到组织时引入）：脚本、钩子、测试都从这里取，不再各写各的字面量。
// 顺序：NBQ_REPO（测试 / 手动指定）→ GITHUB_REPOSITORY（Actions 里自带）→ 本地 origin 地址 → 兜底常量。
//   兜底常量是全仓库唯一允许的字面量（tests/unit/no_hardcoded_repo.mjs 守着）；换组织 / 改名只改它。
//   origin 只认 github.com 的 https / ssh 地址；云会话的代理地址认不出就走兜底，不会解析出错的名字。
// 命令行（shell 脚本取值用，不另写一份解析）：node tools/lib/repo.mjs [--owner|--name]
import { execFileSync } from 'node:child_process'; import path from 'node:path'; import { fileURLToPath } from 'node:url';

const ROOT = path.join(path.dirname(fileURLToPath(import.meta.url)), '..', '..');
export const FALLBACK_REPO = 'MoonIronStar/nanbanqiu';
const RE = /^(?:git@github\.com:|ssh:\/\/git@github\.com\/|https?:\/\/(?:[^/@\s]+@)?github\.com\/)([\w.-]+\/[\w.-]+?)(?:\.git)?\/?$/;

// 纯函数：remote 地址 → "owner/name" 或 null
export const parseRemote = u => RE.exec(String(u || '').trim())?.[1] || null;
const originUrl = () => { try { return execFileSync('git', ['remote', 'get-url', 'origin'], { cwd: ROOT, stdio: ['ignore', 'pipe', 'ignore'], timeout: 3000 }).toString() } catch { return '' } };
// 环境变量只认 owner/name 形状，写错（空串、没有斜杠）就往下一级走，不让脚本拿到半截名字
const ok = s => (/^[\w.-]+\/[\w.-]+$/.test(s || '') ? s : null);
export const repoSlug = (env = process.env, origin = originUrl) => ok(env.NBQ_REPO) || ok(env.GITHUB_REPOSITORY) || parseRemote(origin()) || FALLBACK_REPO;

export const REPO = repoSlug();
export const OWNER_OF_REPO = REPO.split('/')[0];   // 仓库所属账号（组织或个人）；不是「所有者」人名（那是登录名，见 role_guard）

if (process.argv[1] && path.resolve(process.argv[1]) === fileURLToPath(import.meta.url)) {
  const [o, n] = REPO.split('/'); console.log(process.argv.includes('--owner') ? o : process.argv.includes('--name') ? n : REPO);
}
