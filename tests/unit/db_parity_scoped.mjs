// tools/db_parity.sh --diff 的「只核对本 PR 的迁移」模式（#1603）：别的未合并 PR 的迁移不算红；本 PR 的迁移没两库都记上、或没有「他人迁移」时仍严格。
// 假 psql 按连接串返回固定的迁移记录和列清单，不接任何库。用法：node tests/unit/db_parity_scoped.mjs [仓库根目录]
import fs from 'fs'; import os from 'os'; import path from 'path'; import { spawnSync } from 'child_process'; import { fileURLToPath } from 'url';
const ROOT = process.argv[2] || path.join(path.dirname(fileURLToPath(import.meta.url)), '..', '..');
let pass = 0, fail = 0; const T = (n, ok, x) => { ok ? pass++ : fail++; console.log((ok ? 'PASS ' : 'FAIL ') + n + (!ok && x !== undefined ? ' ' + JSON.stringify(x).slice(0, 700) : '')) };
const tmp = fs.mkdtempSync(path.join(os.tmpdir(), 'nbq-dbps-')), bin = path.join(tmp, 'bin'), mine = path.join(tmp, 'mine'); fs.mkdirSync(bin); fs.mkdirSync(mine);
fs.writeFileSync(path.join(bin, 'psql'), `#!/bin/sh
url="$1"; for a in "$@"; do sql="$a"; done
case "$url" in *@stg/*) S=STG;; *) S=PROD;; esac
case "$sql" in *"from schema_migrations"*) eval "printf '%b' \\"\\$\${S}_ROWS\\"";; *"information_schema.columns"*) eval "printf '%b' \\"\\$\${S}_COLS\\"";; esac
`, { mode: 0o755 });
fs.writeFileSync(path.join(mine, '20990101_mine.sql'), 'create table if not exists mine_t (id int);\nalter table users add column if not exists mine_c int;\n');
const main = fs.readdirSync(path.join(ROOT, 'server/migrations')).filter(f => /^2\d+_.*\.sql$/.test(f)).map(f => f.replace(/\.sql$/, '')).join('\\n') + '\\n';   // main 里的迁移两库都已记录（否则会按「main 的迁移没执行」判红）
const run = (o) => {
  const r = spawnSync('bash', [path.join(ROOT, 'tools/db_parity.sh'), '--diff'], { encoding: 'utf8', cwd: ROOT, env: { ...process.env, PATH: bin + ':' + process.env.PATH, STG_ROWS: main + o.stg, PROD_ROWS: main + o.prod, NBQ_PARITY_TMP: tmp, STG_COLS: o.sc || '', PROD_COLS: o.pc || '', NBQ_PARITY_MINE_DIR: o.scoped === false ? '' : mine, NBQ_DB_URL: 'postgresql://u:p@stg/db', NBQ_DB_URL_B: 'postgresql://u:p@prod/db' } });
  return { code: r.status, out: r.stdout + r.stderr };
};
const both = '20990101_mine\\n', other = '20990102_other\\n';
// 他人的迁移只进了测试库（多了一列 other_t.x），本 PR 的迁移两库都有 → 绿
let r = run({ stg: both + other, prod: both, sc: 'other_t.x integer\\nmine_t.id integer\\n', pc: 'mine_t.id integer\\n' });
T('他人未合并迁移只在测试库 → 绿（验收：两个带迁移的 PR 并行互不挡）', r.code === 0 && /他人未合并的迁移.*20990102_other/.test(r.out), r);
// 同一情形不带 mine = 原来的完整比对，仍红（旧行为不变）
r = run({ stg: both + other, prod: both, sc: 'other_t.x integer\\n', pc: '', scoped: false });
T('不带 mine → 完整比对，照旧判红', r.code === 1, r);
// 他人迁移在正式库先跑（正式库多记）也不挡
r = run({ stg: both, prod: both + other, sc: 'mine_t.id integer\\n', pc: 'mine_t.id integer\\nother_t.x integer\\n' });
T('他人迁移只在正式库 → 也绿', r.code === 0, r);
// 本 PR 的迁移只进了测试库 → 红（正式库还没执行）
r = run({ stg: both + other, prod: other, sc: 'mine_t.id integer\\n', pc: '' });
T('本 PR 迁移正式库没记 → 红', r.code === 1 && /20990101_mine/.test(r.out), r);
// 他人迁移动了本 PR 涉及的表（users）→ 保守判红
r = run({ stg: both + other, prod: both, sc: 'users.zzz integer\\n', pc: '' });
T('他人迁移动了本 PR 涉及的表 → 红', r.code === 1 && /users\.zzz/.test(r.out), r);
// 没有他人迁移时不放宽：纯结构差别（手工改库）照旧红
r = run({ stg: both, prod: both, sc: 'other_t.x integer\\n', pc: '' });
T('没有他人迁移时仍严格（结构差别判红）', r.code === 1, r);
r = run({ stg: both, prod: both, sc: 'mine_t.id integer\\n', pc: 'mine_t.id integer\\n' });
T('两库一致 → 绿', r.code === 0, r);
console.log(`db_parity_scoped: ${pass} passed, ${fail} failed`); process.exit(fail ? 1 : 0);
