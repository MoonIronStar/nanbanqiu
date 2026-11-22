// 每日海报出图 CI 脚本（marketing/digest/ci_run.py，ADR 0018 PR 5）：文案池合规、邮件标题、选快照（空跑 / 已发送 / 强制重做）、0 局不出图、前缀隔离、出图失败写 failed。本地目录代替 R2，不需要浏览器和网络。
import { spawnSync } from 'child_process'; import path from 'path'; import { fileURLToPath } from 'url';
const ROOT = path.join(path.dirname(fileURLToPath(import.meta.url)), '..', '..');
const r = spawnSync('python3', ['marketing/digest/ci_run.py', '--test'], { cwd: ROOT, encoding: 'utf8' });
if (r.error) { console.log('SKIP 出图 CI（python3 不可用）'); process.exit(0) }
let pass = 0, fail = 0; for (const l of r.stdout.split('\n')) { if (l.startsWith('PASS ')) pass++; else if (l.startsWith('FAIL ')) { fail++; console.log(l) } }
if (r.status !== 0 && !fail) { fail++; console.log('FAIL ci_run --test 异常退出 ' + (r.stderr || '').slice(-300)) }
console.log(`digest_ci: ${pass} passed, ${fail} failed`); process.exit(fail ? 1 : 0);
