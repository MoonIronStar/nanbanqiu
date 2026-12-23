// tools/db_parity.sh --diff（#1274 第 3 条）：测试库记过而正式库没记的版本单列出来，但仍然判红。
//   不能放宽成「只比两库都记过的」：db-parity 在 main 上跑，PR 的迁移「只进了测试库」全靠这个差异拦住（pr_merge ④）。
// 用假 psql（按连接串返回固定的迁移记录），不接任何库。用法：node tests/unit/db_parity_staging_only.mjs [仓库根目录]
import fs from 'fs'; import os from 'os'; import path from 'path'; import { spawn, spawnSync } from 'child_process'; import { fileURLToPath } from 'url';
const ROOT = process.argv[2] || path.join(path.dirname(fileURLToPath(import.meta.url)), '..', '..');
let pass = 0, fail = 0; const T = (n, ok, x) => { ok ? pass++ : fail++; console.log((ok ? 'PASS ' : 'FAIL ') + n + (!ok && x !== undefined ? ' ' + JSON.stringify(x).slice(0, 600) : '')) };
const tmp = fs.mkdtempSync(path.join(os.tmpdir(), 'nbq-dbpso-')), bin = path.join(tmp, 'bin'); fs.mkdirSync(bin);
fs.writeFileSync(path.join(bin, 'psql'), `#!/bin/sh
url="$1"; for a in "$@"; do sql="$a"; done
case "$sql" in *"from schema_migrations"*) case "$url" in *@stg/*) printf '%b' "$STG_ROWS";; *) printf '%b' "$PROD_ROWS";; esac;; esac
`, { mode: 0o755 });
const run = (stg, prod) => {
  const r = spawnSync('bash', [path.join(ROOT, 'tools/db_parity.sh'), '--diff'], { encoding: 'utf8', env: { ...process.env, PATH: bin + ':' + process.env.PATH, STG_ROWS: stg, PROD_ROWS: prod, NBQ_DB_URL: 'postgresql://u:p@stg/db', NBQ_DB_URL_B: 'postgresql://u:p@prod/db' } });
  return { code: r.status, out: r.stdout + r.stderr };
};
const line = (out, head) => out.split('\n').find(l => l.startsWith(head)) || '';

let r = run('20990101_a\\n20990102_b\\n', '20990101_a\\n');
T('测试库多记了一个版本 → 仍判红', r.code === 1, r);
T('单列「仅测试库记过」并点出版本', /20990102_b/.test(line(r.out, '仅测试库记过')) && !/20990101_a/.test(line(r.out, '仅测试库记过')), r);
T('这一行在差别明细之前（运行页只截开头几十行）', r.out.indexOf('仅测试库记过') > -1 && r.out.indexOf('仅测试库记过') < r.out.indexOf('--- '), r);
r = run('20990101_a\\n', '20990101_a\\n20990103_c\\n');
T('正式库多记了一个版本 → 判红并单列「仅正式库记过」', r.code === 1 && /20990103_c/.test(line(r.out, '仅正式库记过')) && !line(r.out, '仅测试库记过'), r);
r = run('20990101_a\\n', '20990101_a\\n');
T('两库记录相同 → 绿，不出现单列行', r.code === 0 && !/仅(测试|正式)库记过/.test(r.out), r);
// 同时跑多份（别的 worktree 也在提交前检查时就是这样）不能串中间文件
const env = { ...process.env, PATH: bin + ':' + process.env.PATH, STG_ROWS: '20990101_a\\n', PROD_ROWS: '20990101_a\\n', NBQ_DB_URL: 'postgresql://u:p@stg/db', NBQ_DB_URL_B: 'postgresql://u:p@prod/db' };
delete env.NBQ_PARITY_TMP;
const codes = await Promise.all(Array.from({ length: 8 }, () => new Promise(done => spawn('bash', [path.join(ROOT, 'tools/db_parity.sh'), '--diff'], { env, stdio: 'ignore' }).on('close', done))));
T('8 份同时跑 → 全绿（中间文件各用各的）', codes.every(c => c === 0), codes);
fs.rmSync(tmp, { recursive: true, force: true });
console.log(`db_parity_staging_only: ${pass} passed, ${fail} failed`); process.exit(fail ? 1 : 0);
