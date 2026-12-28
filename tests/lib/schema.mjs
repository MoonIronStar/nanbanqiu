// 整库结构的读取入口（Issue #1865 第 2 步，复盘 12-24 §11 T5）。
// 为什么：schema.sql 一个文件被很多开着的 PR 同时在末尾追加，合并时互相冲突。
// 现在：新迁移的结构段可以写进 schema.d/<迁移名>.sql（一个迁移一个文件），建库 = schema.sql 之后按文件名顺序接上它们，等同于追加在 schema.sql 末尾。
//   定期用一个 PR 折回 schema.sql。建库（loadSchema）、schema/ 套件和读结构文本的测试走这里（守卫 tests/unit/schema_read_guard.mjs）。文件名要和迁移同名（schemaDirIssues，static/check 在查）。
//   正式库不走这里：正式库只认 server/migrations/。
import fs from 'node:fs'; import path from 'node:path'; import { fileURLToPath } from 'node:url';
const ROOT = path.join(path.dirname(fileURLToPath(import.meta.url)), '..', '..');
export function schemaParts(root = ROOT) {
  const dir = path.join(root, 'schema.d');
  return fs.existsSync(dir) ? fs.readdirSync(dir).filter(f => f.endsWith('.sql')).sort().map(f => path.join(dir, f)) : [];
}
// schema.d/ 里只能有 README.md 和与 server/migrations/ 同名的 .sql（别的名字会被静默漏掉，或正式库没有对应迁移）
export function schemaDirIssues(root = ROOT) {
  const dir = path.join(root, 'schema.d');
  if (!fs.existsSync(dir)) return [];
  return fs.readdirSync(dir).filter(f => f !== 'README.md' && !f.startsWith('.') && !(/^\d{8}_[a-z0-9_]+\.sql$/.test(f) && fs.existsSync(path.join(root, 'server', 'migrations', f))));
}
// schema.d 为空时返回值和 schema.sql 逐字相同
export function readSchema(root = ROOT) {
  let out = fs.readFileSync(path.join(root, 'schema.sql'), 'utf8');
  for (const f of schemaParts(root)) out += (out.endsWith('\n') ? '' : '\n') + fs.readFileSync(f, 'utf8');
  return out;
}
