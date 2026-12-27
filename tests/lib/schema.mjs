// 整库结构的读取入口（Issue #1865 第 2 步，复盘 12-24 §11 T5）。
// 为什么：schema.sql 一个文件被很多开着的 PR 同时在末尾追加，合并时互相冲突。
// 现在：新迁移的结构段可以写进 schema.d/<迁移名>.sql（一个迁移一个文件），建库 = schema.sql 之后按文件名顺序接上它们，等同于追加在 schema.sql 末尾。
//   定期用一个 PR 折回 schema.sql。现在只有建库（loadSchema）和 schema/ 套件走这里；别处接上之前 schema.d/ 里不要放文件。
//   正式库不走这里：正式库只认 server/migrations/。
import fs from 'node:fs'; import path from 'node:path'; import { fileURLToPath } from 'node:url';
const ROOT = path.join(path.dirname(fileURLToPath(import.meta.url)), '..', '..');
export function schemaParts(root = ROOT) {
  const dir = path.join(root, 'schema.d');
  return fs.existsSync(dir) ? fs.readdirSync(dir).filter(f => f.endsWith('.sql')).sort().map(f => path.join(dir, f)) : [];
}
// schema.d 为空时返回值和 schema.sql 逐字相同
export function readSchema(root = ROOT) {
  let out = fs.readFileSync(path.join(root, 'schema.sql'), 'utf8');
  for (const f of schemaParts(root)) out += (out.endsWith('\n') ? '' : '\n') + fs.readFileSync(f, 'utf8');
  return out;
}
