// 正式库迁移执行前自动备份（tools/lib/migrate_backup.mjs，所有者 12-22「不需要人工 approve，一定要做到自动化流程」）：
//   真库里跑生成的 SQL：只备份点名的表、整库模式备份 public 所有表、数据一致可恢复、重跑不重复、过期清理、超上限就报错不留半截、前台角色读不到。
import path from 'path'; import { fileURLToPath } from 'url'; import { createRequire } from 'module';
import { startCluster } from './cluster.mjs';
import { backupSql } from '../../tools/lib/migrate_backup.mjs';
import { irreversibleIssues, backupPlan } from '../../tools/staging_migrate_check.mjs';
const require = createRequire(import.meta.url); const pg = require('pg');
let pass = 0, fail = 0; const T = (n, ok, x) => { ok ? pass++ : fail++; if (!ok) console.log('FAIL ' + n + (x !== undefined ? ' ' + JSON.stringify(x).slice(0, 400) : '')) };
const c = startCluster(); let pool;
try {
  c.createdb('nbq');
  pool = new pg.Pool({ host: c.host, port: c.port, user: 'postgres', database: 'nbq', max: 2 });
  const q = (s, p) => pool.query(s, p), one = async (s, p) => (await q(s, p)).rows[0];
  await q(`create table places (id int primary key, name text); insert into places select g, 'p' || g from generate_series(1, 50) g;
           create table users (id int primary key, nick text); insert into users values (1, 'a'), (2, 'b');
           create table untouched (id int); insert into untouched values (1);
           create role nbq_user; create role nbq_admin;`);
  const run = sql => q(sql);
  const bk = async () => (await q(`select c.relname from pg_class c join pg_namespace n on n.oid = c.relnamespace where n.nspname = 'nbq_backup' and c.relkind = 'r' order by 1`)).rows.map(r => r.relname);

  // 迁移「删数据」：只点名 places → 只备份 places
  const mig = 'delete from places where id > 10;\nalter table users drop column if exists nick;';
  const plan = backupPlan(irreversibleIssues(mig));
  T('备份计划：点名的两张表', !plan.all && plan.tables.join() === 'places,users', plan);
  await run(backupSql({ run: 101, plan, files: ['20270112_x.sql'] }));
  T('只建了点名表的备份 + runs 记录', (await bk()).join() === 'r101__places,r101__users,runs', await bk());
  await run(mig);
  T('迁移后原表少了数据、备份里还在', +(await one(`select count(*) n from places`)).n === 10 && +(await one(`select count(*) n from nbq_backup.r101__places`)).n === 50);
  T('删掉的列在备份里还在', (await one(`select nick from nbq_backup.r101__users where id = 2`)).nick === 'b');
  await q(`insert into places select * from nbq_backup.r101__places on conflict (id) do nothing`);
  T('按备份恢复：回到 50 条', +(await one(`select count(*) n from places`)).n === 50);
  const r = await one(`select files, tables, bytes from nbq_backup.runs where tag = 'r101'`);
  T('runs 记了文件、表、字节数', r.files === '20270112_x.sql' && r.tables.join() === 'places,users' && +r.bytes > 0, r);
  await run(backupSql({ run: 101, plan, files: ['20270112_x.sql'] }));
  T('同一运行重跑：不重复、不报错', (await bk()).length === 3);
  T('前台 / 后台角色读不到备份', !(await one(`select has_schema_privilege('nbq_user', 'nbq_backup', 'usage') u`)).u && !(await one(`select has_table_privilege('nbq_admin', 'nbq_backup.r101__places', 'select') u`)).u);

  // 点不出表名（顶层 select 调函数）→ 整个 public
  const p2 = backupPlan(irreversibleIssues('select job_x();'));
  T('顶层调函数：整库备份', p2.all, p2);
  await run(backupSql({ run: 102, plan: p2, files: ['20270113_y.sql'] }));
  const b2 = await bk(); T('整库：public 每张表都有备份', ['r102__places', 'r102__untouched', 'r102__users'].every(t => b2.includes(t)), b2);

  // 点名的表不存在（迁移自己新建的）：跳过，不报错
  await run(backupSql({ run: 103, plan: { all: false, tables: ['nope', 'users'] } }));
  T('不存在的表跳过', (await bk()).includes('r103__users') && !(await bk()).some(t => t.includes('nope')));

  // 过期清理：把 r101 标成 31 天前，下一次备份时删掉
  await q(`update nbq_backup.runs set made_at = now() - interval '31 days' where tag = 'r101'`);
  await run(backupSql({ run: 104, plan: { all: false, tables: ['users'] } }));
  const b4 = await bk();
  T('超过 30 天的备份自动删掉，别的留着', !b4.some(t => t.startsWith('r101__')) && b4.includes('r102__places') && !(await one(`select 1 x from nbq_backup.runs where tag = 'r101'`)), b4);

  // 超过体积上限：报错、什么都不留（整段在一个事务里）
  let e = null; try { await q('begin'); await q(backupSql({ run: 105, plan: { all: true, tables: [] }, maxMb: 0.000001 })); await q('commit') } catch (x) { e = x.message; await q('rollback') }
  T('超过上限：报错，迁移不该执行', /nbq_backup_too_big/.test(e || ''), e);
  T('超过上限：没留半截备份', !(await bk()).some(t => t.startsWith('r105__')));

  // 执行账号读不全（表开了行级安全、账号不是主人也不能绕过）→ 报错，不留不全的备份
  c.createdb('nbq2');   // 另一个库：执行账号 mig 能建 schema（库的主人），但 secret 表的主人是 postgres、开了行级安全
  { const p2 = new pg.Pool({ host: c.host, port: c.port, user: 'postgres', database: 'nbq2', max: 1 });
    await p2.query(`create table secret (id int); insert into secret values (1), (2); alter table secret enable row level security;
             create role mig login nobypassrls; grant select on secret to mig; alter database nbq2 owner to mig;`); await p2.end();
    const cl = new pg.Client({ host: c.host, port: c.port, user: 'mig', database: 'nbq2' }); await cl.connect(); let e2 = null, left = null;
    try { await cl.query('begin'); await cl.query(backupSql({ run: 107, plan: { all: false, tables: ['secret'] } })); await cl.query('commit') } catch (x) { e2 = x.message; await cl.query('rollback') }
    left = (await cl.query(`select to_regclass('nbq_backup.r107__secret') is not null x`)).rows[0].x; await cl.end();
    T('行级安全读不全：报错 nbq_backup_rls，迁移不该执行', /nbq_backup_rls: .*secret/.test(e2 || ''), e2);
    T('行级安全读不全：没留半截备份', left === false, left) }

  // 不用备份的迁移（替换函数）→ 空 SQL
  T('替换函数：不用备份', backupSql({ run: 106, plan: backupPlan(irreversibleIssues('create or replace function f() returns int language sql as $$ select 1 $$;')) }) === '');
  T('表名不合法就拒绝生成', (() => { try { backupSql({ run: 1, plan: { all: false, tables: ['a; drop table x'] } }); return false } catch { return true } })());
  T('运行号不是数字就拒绝生成', (() => { try { backupSql({ run: '1; x', plan: { all: true, tables: [] } }); return false } catch { return true } })());
} catch (e) { fail++; console.log('FAIL 异常 ' + (e.stack || e)) } finally { if (pool) await pool.end(); c.stop() }
console.log(`migrate_backup: ${pass} 通过, ${fail} 失败`);
process.exit(fail ? 1 : 0);
