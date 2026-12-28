// 守卫（Issue #1865 第 2 步 ②）：测试读整库结构一律走 tests/lib/schema.mjs 的 readSchema（schema.sql + schema.d/），
//   直接读 schema.sql 会漏掉 schema.d/ 里新迁移的结构段。建库用的 loadSchema(…, 'schema.sql') 和「文件在不在」检查不算读。
import fs from 'node:fs'; import path from 'node:path'; import { fileURLToPath } from 'node:url';
const TESTS = path.join(path.dirname(fileURLToPath(import.meta.url)), '..');
let pass = 0, fail = 0; const T = (n, ok, x) => { ok ? pass++ : fail++; console.log((ok ? 'PASS ' : 'FAIL ') + n + (!ok && x !== undefined ? ' ' + JSON.stringify(x).slice(0, 500) : '')) };
const RE = /\b(?:readFileSync|readFile|createReadStream|rd|read)\s*\([^;\n]*?['"`](?:[^'"`\n]*\/)?schema\.sql['"`]/;
const walk = d => fs.readdirSync(d, { withFileTypes: true }).flatMap(e => e.isDirectory() ? (e.name === 'node_modules' ? [] : walk(path.join(d, e.name))) : [path.join(d, e.name)]);
const bad = walk(TESTS).filter(f => /\.(mjs|js)$/.test(f) && f !== fileURLToPath(import.meta.url) && !f.endsWith(path.join('lib', 'schema.mjs')))
  .flatMap(f => fs.readFileSync(f, 'utf8').split('\n').flatMap((l, i) => RE.test(l) ? [path.relative(TESTS, f) + ':' + (i + 1)] : []));
T('测试里没有直接读 schema.sql 的地方（改用 readSchema(DIR)）', !bad.length, bad);
// 红绿自测：几种直接读法认得出，建库 / 存在性检查 / 造临时文件不误报
const hit = ["fs.readFileSync(path.join(DIR, 'schema.sql'), 'utf8')", "rd('schema.sql')", "read('schema.sql')", "readFileSync(`${DIR}/schema.sql`)", "fs.readFileSync(DIR + '/schema.sql')", "readFileSync(new URL('../../schema.sql', import.meta.url))"];
const miss = ["loadSchema(c, 'nbq', path.join(DIR, 'schema.sql'))", "fs.existsSync(path.join(DIR, 'schema.sql'))", "put('schema.sql', 'x')", 'readSchema(DIR)'];
T('直接读法都认得出', hit.every(x => RE.test(x)), hit.filter(x => !RE.test(x)));
T('不是读取的写法不误报', !miss.some(x => RE.test(x)), miss.filter(x => RE.test(x)));
console.log(`schema_read_guard: ${pass} passed, ${fail} failed`); process.exit(fail ? 1 : 0);
