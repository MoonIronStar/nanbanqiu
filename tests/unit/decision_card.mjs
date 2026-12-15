// 决定卡级别判定（ADR 0010）：红线跟着 CODEOWNERS 走，不另存一份；需复核的路径、自助合并的路径各有断言。
import fs from 'fs'; import path from 'path'; import { fileURLToPath } from 'url';
import { spawnSync } from 'child_process';
import { levelOf } from '../../tools/decision_card.mjs';
const ROOT = path.join(path.dirname(fileURLToPath(import.meta.url)), '..', '..');
const CO = fs.readFileSync(path.join(ROOT, '.github/CODEOWNERS'), 'utf8');
let pass = 0, fail = 0; const T = (n, ok, x) => { ok ? pass++ : fail++; console.log((ok ? 'PASS ' : 'FAIL ') + n + (!ok && x !== undefined ? ' ' + JSON.stringify(x).slice(0, 400) : '')) };
const lv = f => levelOf(f, CO).level;
T('改文案 / 样式 → 自助合并', lv(['src/web/style/0300-我的页.css', '南伴球_Web.html']) === 'self');
T('改测试 → 自助合并', lv(['tests/frontend/web_me.js']) === 'self');
T('改测试运行器 / 测试公共库（run_all、tests/lib）→ 需独立复核（11-11：出错会让 CI 悄悄少测）', lv(['tests/run_all.mjs']) === 'review' && lv(['tests/lib/preload.js']) === 'review' && lv(['tests/frontend/a.js', 'tests/lib/app.js']) === 'review');
T('改单元测试 / 测试数据 → 仍自助合并', lv(['tests/unit/shard.mjs']) === 'self' && lv(['tests/spec/actions.json']) === 'self' && lv(['tests/library.js']) === 'self');
T('改普通 tools → 自助（ADR 0012：不再要独立复核）', lv(['tools/handoff_check.sh']) === 'self');
T('改公共层 0495 → 需独立复核（不再是红线）', lv(['src/shared/script/0495-接口调用.js']) === 'review');
T('改接口 server/api → 需独立复核', lv(['server/api/handler.mjs']) === 'review');
T('纯文档 / 技能 PR → 免独立复核（12-15 省额度：不开复核会话）', lv(['docs/design/x.md', 'docs/历史/y.md', '.claude/skills/nbq-dev-playbook/references/省额度规则.md', '.claude/skills/a/正文.md']) === 'self');
T('改 .claude/skills → 自助（ADR 0012）', lv(['.claude/skills/x/SKILL.md']) === 'self');
T('公共层 / 接口 / 迁移仍需独立复核', ['src/shared/script/0495-x.js', 'server/api/x.mjs', 'functions/api/x.js'].every(f => lv([f]) === 'review'));
for (const f of ['server/migrations/20261201_x.sql', 'schema.sql', 'wrangler.jsonc', 'notify-worker/index.mjs', 'privacy.html', 'tools/pr_merge.sh', 'tools/gate.sh', '.githooks/pre-push', '.github/CODEOWNERS', '.github/workflows/deploy-notify.yml', 'CLAUDE.md', '业务规则.md', 'docs/adr/0011-x.md', 'tests/spec/doc_budget.json'])
  T(`红线：${f}`, lv([f]) === 'owner', lv([f]));
T('红线和普通文件混在一起 → 按红线算', lv(['tests/x.js', 'tools/gate.sh']) === 'owner');
T('.github/workflows/tests.yml 不是红线（要改 paths），自助（ADR 0012）', lv(['.github/workflows/tests.yml']) === 'self');
T('共同所有者名单是红线（只有 SMG562 能改谁和所有者同权）', lv(['.github/CO_OWNERS']) === 'owner');
// #1274：文件名当参数传会被忽略、空输入打印 self，看起来像「可以自助合并」→ 直接报错
const CLI = fileURLToPath(new URL('../../tools/decision_card.mjs', import.meta.url));
const run = (args, input) => spawnSync('node', [CLI, '--level', ...args], { input, encoding: 'utf8' });
let c = run(['tools/gate.sh'], '');
T('--level 后面带文件名 → 退出 2、不打印级别、说明怎么写', c.status === 2 && c.stdout === '' && /标准输入/.test(c.stderr), c);
c = run([], 'tools/gate.sh\n');
T('--level 从标准输入读照常', c.status === 0 && c.stdout.trim() === 'owner', c);
console.log(`${pass} passed, ${fail} failed`); process.exit(fail ? 1 : 0);
