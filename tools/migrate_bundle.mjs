#!/usr/bin/env node
/**
 * 把「还没确认执行过」的迁移拼成一个 SQL，一次粘贴到 Supabase SQL Editor 运行（11-03）。
 *   node tools/migrate_bundle.mjs            → 写 server/migrations/_bundle.sql（并打印路径）
 * 每个迁移都可重复运行、结尾会在 schema_migrations 记一行自己；跑完后冒烟测试（或 /api/version）会显示库里已执行的版本。
 * 默认拼 20261030 之后的所有迁移（20261030 已确认跑过）；--all 拼全部。
 *   node tools/migrate_bundle.mjs --fold-schema → 只折回：schema.d/*.sql 按文件名顺序接进 schema.sql 末尾并删掉已折入的小文件（不写 _bundle.sql，写法和节奏见 开发规矩.md §8）
 */
import fs from 'node:fs'; import path from 'node:path'; import { fileURLToPath } from 'node:url';
import { readSchema, schemaParts, schemaDirIssues } from '../tests/lib/schema.mjs';
const ROOT = path.resolve(path.dirname(fileURLToPath(import.meta.url)), '..'), D = path.join(ROOT, 'server', 'migrations');
{ const bad = process.argv.slice(2).find(a => !/^--(all|fold-schema)$/.test(a)); if (bad !== undefined) { console.error(`❌ 不认识的参数：${bad}（只有 --all / --fold-schema）。没有写文件。`); process.exit(2) } }   // 01-02：认不出就停，不当默认动作往下走；守卫 unit/tool_args
// 折回（Issue #1865 第 2 步 ④）：写完回读一致才删小文件；有名字不合规的文件就整个不动（折进去会变成没有对应迁移的结构）
if (process.argv.includes('--fold-schema')) {
  const bad = schemaDirIssues(ROOT), parts = schemaParts(ROOT);
  if (bad.length) { console.error(`没有折回：schema.d/ 里这些文件没有同名迁移：${bad.join('、')}`); process.exit(1); }
  if (!parts.length) { console.log('schema.d/ 里没有要折回的文件'); process.exit(0); }
  const full = readSchema(ROOT), target = path.join(ROOT, 'schema.sql');
  fs.writeFileSync(target, full);
  if (fs.readFileSync(target, 'utf8') !== full) { console.error('schema.sql 回读不一致，小文件没删'); process.exit(1); }
  for (const f of parts) fs.rmSync(f);
  console.log(`已折回 schema.sql（${parts.length} 个：${parts.map(f => path.basename(f)).join('、')}）`);
  process.exit(0);
}
const all = process.argv.includes('--all');
const files = fs.readdirSync(D).filter(f => f.endsWith('.sql') && !f.startsWith('_')).sort().filter(f => all || f > '20261030_zzz');
// 记录表迁移必须最先（别的迁移结尾会引用它；它自己也可重复运行）
files.sort((a, b) => (a.includes('schema_migrations') ? -1 : 0) - (b.includes('schema_migrations') ? -1 : 0) || a.localeCompare(b));
const out = files.map(f => `-- ===== ${f} =====\n${fs.readFileSync(path.join(D, f), 'utf8')}`).join('\n');
fs.writeFileSync(path.join(D, '_bundle.sql'), `-- 自动拼接，别手改：node tools/migrate_bundle.mjs\n${out}`);
console.log(`已写 server/migrations/_bundle.sql（${files.length} 个迁移：${files.join('、')}）`);
