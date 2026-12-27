// 影子比对（Issue #1865 第 2 步）：同一份结构，「整个 schema.sql」和「前段 schema.sql + 后几段放进 schema.d/」两种建库方式，pg_dump 出来的结构必须一字不差
import fs from 'fs'; import os from 'os'; import path from 'path'; import { execSync } from 'child_process'; import { fileURLToPath } from 'url';
import { startCluster, loadSchema } from './cluster.mjs';
import { readSchema } from '../lib/schema.mjs';
const DIR = process.env.NBQ_DIR || path.join(path.dirname(fileURLToPath(import.meta.url)), '..', '..');
let pass = 0, fail = 0; const T = (n, ok, x) => { ok ? pass++ : fail++; if (!ok) console.log('FAIL ' + n + (x !== undefined ? ' ' + JSON.stringify(x).slice(0, 500) : '')) };

// 按现有的「-- ===== …（迁移 <名>…）」段头，把最后几段切出来当作新迁移的小文件
const full = readSchema(DIR);
const heads = [...full.matchAll(/^-- =+ .*?迁移 (\d{8}_[a-z0-9_]+).*$/gm)].slice(-4);
T('找得到可切的段头', heads.length === 4, heads.map(h => h[1]));
const tmp = fs.mkdtempSync(path.join(os.tmpdir(), 'sdpg_')); fs.mkdirSync(path.join(tmp, 'schema.d'));
fs.writeFileSync(path.join(tmp, 'schema.sql'), full.slice(0, heads[0].index));
// 文件名前加序号：段在 schema.sql 里的先后不一定是迁移号的先后，影子比对要按原文顺序拼回去
heads.forEach((h, i) => fs.writeFileSync(path.join(tmp, 'schema.d', `${i}_${h[1]}.sql`), full.slice(h.index, heads[i + 1]?.index)));
T('切开再拼回来逐字相同', readSchema(tmp) === full);

const c = startCluster();
try {
  const build = (db, root) => {
    c.createdb(db); const errs = loadSchema(c, db, path.join(root, 'schema.sql')); T(db + ' 建库无错误', !errs.length, errs.slice(0, 3));
    const dump = execSync(`"${c.bin}/pg_dump" -s ${db}`, { env: c.env, maxBuffer: 64 << 20 }).toString().replace(/^\\(un)?restrict .*$/gm, '');   // 新版 pg_dump 每次带随机口令行
    return { dump, vers: c.psql(db, `-tAc "select version from schema_migrations order by 1"`) };
  };
  const a = build('whole', DIR), b = build('parts', tmp);
  const bl = b.dump.split('\n'); T('结构一字不差', a.dump === b.dump, a.dump.split('\n').filter((l, i) => l !== bl[i]).slice(0, 3));
  T('结构不是空的', a.dump.includes('CREATE TABLE public.users') && a.dump.includes('CREATE FUNCTION public.'));
  T('迁移记录相同', a.vers === b.vers && a.vers.includes(heads.at(-1)[1]));
} finally { c.stop(); fs.rmSync(tmp, { recursive: true, force: true }) }
console.log(`schema_d: ${pass} passed, ${fail} failed`); process.exit(fail ? 1 : 0);
