// schema.d（Issue #1865 第 2 步）：为空时和 schema.sql 逐字相同；有小文件时按文件名顺序接在后面
import fs from 'node:fs'; import path from 'node:path'; import os from 'node:os'; import { execFileSync } from 'node:child_process';
import { fileURLToPath } from 'node:url';
import { readSchema, schemaParts, schemaDirIssues } from '../lib/schema.mjs';
import { selectByChanged } from '../lib/select.mjs';
import { levelOf } from '../../tools/decision_card.mjs';
import { DB_PATH } from '../../tools/pr_body_check.mjs';
import { dbFiles } from '../../tools/collab_board.mjs';
let pass = 0, fail = 0; const T = (n, ok, x) => { ok ? pass++ : fail++; console.log((ok ? 'PASS ' : 'FAIL ') + n + (!ok && x !== undefined ? ' ' + JSON.stringify(x).slice(0, 300) : '')) };
const d = fs.mkdtempSync(path.join(os.tmpdir(), 'sd_'));
const put = (f, t) => fs.writeFileSync(path.join(d, f), t);
put('schema.sql', 'select 1;');
T('没有 schema.d：原样返回', readSchema(d) === 'select 1;' && !schemaParts(d).length);
fs.mkdirSync(path.join(d, 'schema.d')); put('schema.d/README.md', '# x');
T('只有说明文件：仍原样返回', readSchema(d) === 'select 1;');
put('schema.d/20270302_b.sql', 'select 3;\n'); put('schema.d/20270301_a.sql', 'select 2;');
T('按文件名顺序接在后面，缺换行补一个', readSchema(d) === 'select 1;\nselect 2;\nselect 3;\n', readSchema(d));
fs.mkdirSync(path.join(d, 'server/migrations'), { recursive: true });
put('server/migrations/20270301_a.sql', ''); put('server/migrations/20270302_b.sql', '');
T('文件名和迁移一一对应：没有问题', !schemaDirIssues(d).length, schemaDirIssues(d));
put('schema.d/.DS_Store', '');
T('点开头的系统文件不算', !schemaDirIssues(d).length, schemaDirIssues(d));
for (const f of ['20270303_no_migration.sql', '20270301_a.SQL', 'x.sql', 'notes.txt']) put('schema.d/' + f, '');
T('没有对应迁移 / 大写后缀 / 乱名字都点名', schemaDirIssues(d).sort().join() === '20270301_a.SQL,20270303_no_migration.sql,notes.txt,x.sql', schemaDirIssues(d));
fs.rmSync(d, { recursive: true, force: true });
// 启用（③）：改到 schema.d/*.sql 和改 schema.sql 一样对待
const F = 'schema.d/20270301_a.sql', ROOT = path.join(path.dirname(fileURLToPath(import.meta.url)), '..', '..'), rd = f => fs.readFileSync(path.join(ROOT, f), 'utf8');
const picked = selectByChanged([F]);
T('选测试：和 schema.sql 选到的一样', !picked.unmatched.length && picked.tokens.join() === selectByChanged(['schema.sql']).tokens.join(), picked);
const lv = levelOf([F], rd('.github/CODEOWNERS'));
T('级别：红线（CODEOWNERS 有 /schema.d/）', lv.level === 'owner', lv);
T('PR 描述 / 看板：算改了库结构', DB_PATH.test(F) && dbFiles([F]).length === 1);
for (const f of ['tools/merge_drift.sh', 'tools/pr_merge.sh', 'tools/land_pr.sh', 'tools/precommit.sh', 'tools/merge_gate.mjs', '.github/workflows/pr-checklist.yml', '.github/workflows/smoke.yml'])
  T(f + '：认得 schema.d', /schema(\\?\.d\b|\.d[\\/'])/.test(rd(f)));
// db_apply.sh 建库：按文件名顺序接在 schema.sql 后面，没有 schema.d 时只多不出东西
const cat = rd('tools/db_apply.sh').match(/if ! (\{ cat schema\.sql.*?\}) \|/)[1];
const d2 = fs.mkdtempSync(path.join(os.tmpdir(), 'sdc_')); fs.writeFileSync(path.join(d2, 'schema.sql'), 'select 1;\n');
const sh = () => execFileSync('bash', ['-c', cat], { cwd: d2, encoding: 'utf8' });
T('db_apply：没有 schema.d 时和 cat schema.sql 一样', sh() === 'select 1;\n', sh());
fs.mkdirSync(path.join(d2, 'schema.d')); fs.writeFileSync(path.join(d2, 'schema.d/20270302_b.sql'), 'select 3;\n'); fs.writeFileSync(path.join(d2, 'schema.d/20270301_a.sql'), 'select 2;');
T('db_apply：有 schema.d 时按文件名顺序接上', sh().replace(/\n+/g, '\n') === 'select 1;\nselect 2;\nselect 3;\n', sh());
T('db_apply：没有 schema.sql 时仍算失败', (() => { fs.rmSync(path.join(d2, 'schema.sql')); try { execFileSync('bash', ['-c', 'set -o pipefail; ' + cat + ' | cat >/dev/null'], { cwd: d2, stdio: 'ignore' }); return false } catch { return true } })());
fs.rmSync(d2, { recursive: true, force: true });
// 复核指出删掉这几处接线别的断言仍全绿：逐处钉住
for (const [f, s] of [['tests/static/check.mjs', 'schemaDirIssues(DIR)'], ['tools/merge_drift.sh', '-- schema.sql schema.d server/migrations'], ['tools/pr_merge.sh', '-- schema.sql schema.d server/migrations'],
  ['tests/lib/backup.py', "DIRS = ['schema.d',"], ['tests/run_all.mjs', 'concat(schemaParts(DIR)']]) T(f + '：接线在', rd(f).includes(s));
// 接线守卫：schema/ 套件解析的是拼好的整库结构（schema.d 为空时两者一样，漏接了别的测试看不出来）
const runner = fs.readFileSync(path.join(path.dirname(fileURLToPath(import.meta.url)), '..', 'run_all.mjs'), 'utf8');
T('run_all 的 schema/ 套件用 readSchema', runner.includes('fs.writeFileSync(full, readSchema(DIR))') && runner.includes('"${full}" "${stm}"'));
console.log(`schema_d: ${pass} passed, ${fail} failed`); process.exit(fail ? 1 : 0);
