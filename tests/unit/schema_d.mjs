// schema.d（Issue #1865 第 2 步）：为空时和 schema.sql 逐字相同；有小文件时按文件名顺序接在后面
import fs from 'node:fs'; import path from 'node:path'; import os from 'node:os';
import { readSchema, schemaParts } from '../lib/schema.mjs';
let pass = 0, fail = 0; const T = (n, ok, x) => { ok ? pass++ : fail++; console.log((ok ? 'PASS ' : 'FAIL ') + n + (!ok && x !== undefined ? ' ' + JSON.stringify(x).slice(0, 300) : '')) };
const d = fs.mkdtempSync(path.join(os.tmpdir(), 'sd_'));
const put = (f, t) => fs.writeFileSync(path.join(d, f), t);
put('schema.sql', 'select 1;');
T('没有 schema.d：原样返回', readSchema(d) === 'select 1;' && !schemaParts(d).length);
fs.mkdirSync(path.join(d, 'schema.d')); put('schema.d/README.md', '# x');
T('只有说明文件：仍原样返回', readSchema(d) === 'select 1;');
put('schema.d/20270302_b.sql', 'select 3;\n'); put('schema.d/20270301_a.sql', 'select 2;');
T('按文件名顺序接在后面，缺换行补一个', readSchema(d) === 'select 1;\nselect 2;\nselect 3;\n', readSchema(d));
fs.rmSync(d, { recursive: true, force: true });
console.log(`schema_d: ${pass} passed, ${fail} failed`); process.exit(fail ? 1 : 0);
