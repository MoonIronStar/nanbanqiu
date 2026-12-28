// 正式库迁移执行前自动备份（tools/lib/migrate_backup.mjs，所有者 12-22「不需要人工 approve，一定要做到自动化流程」）：
//   真库里跑生成的 SQL：只备份点名的表、整库模式备份 public 所有表、数据一致可恢复、重跑不重复、过期清理、超上限就报错不留半截、前台角色读不到。
import path from 'path'; import { fileURLToPath } from 'url'; import { createRequire } from 'module'; import { execFileSync } from 'child_process';
import { startCluster } from './cluster.mjs';
import { backupSql, drill, rlsFacts, rlsReport } from '../../tools/lib/migrate_backup.mjs';
import { irreversibleIssues, backupPlan, batchPlan } from '../../tools/staging_migrate_check.mjs';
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

  // 12-23 演练查到：整库备份让库体积翻倍，免费档 500MB 上限 → 库现在的大小 + 备份超过 dbCapMb 就停
  let e9 = null; try { await q('begin'); await q(backupSql({ run: 109, plan: { all: true, tables: [] }, dbCapMb: 1 })); await q('commit') } catch (x) { e9 = x.message; await q('rollback') }
  T('库 + 备份超过 db-cap：报 nbq_backup_db_full，迁移不该执行', /nbq_backup_db_full/.test(e9 || ''), e9);
  T('库 + 备份超过 db-cap：没留半截备份', !(await bk()).some(t => t.startsWith('r109__')));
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

  // —— 级联 / 触发器 / 函数调用（复盘 12-22 S1：delete from users 以前只备份 users，级联删掉的子表没备份）——
  c.createdb('nbq3');
  { const p3 = new pg.Pool({ host: c.host, port: c.port, user: 'postgres', database: 'nbq3', max: 1 }), q3 = s => p3.query(s);
    await q3(`create table users (id int primary key, parent int references users(id) on delete cascade);
      create table kid (id int primary key, u int references users(id) on delete cascade);
      create table grandkid (id int primary key, k int references kid(id) on delete cascade, k2 int references kid(id) on delete set null);
      create table noted (id int, u int references users(id) on delete set null);
      create table cyc_a (id int primary key, b int); create table cyc_b (id int primary key, a int references cyc_a(id) on delete cascade);
      alter table cyc_a add foreign key (b) references cyc_b(id) on delete cascade;
      create table ev (at date, u int references users(id) on delete cascade) partition by range (at); create table ev_d partition of ev default;
      create table lone (id int); create table audit (id int); create table trg (id int);
      create function f_log() returns trigger language plpgsql as $$ begin insert into audit values (1); return old; end $$;
      create trigger t after delete on trg for each row execute function f_log();
      create function wipe() returns void language sql as $$ delete from lone $$;
      create function pure(x int) returns int language sql immutable as $$ select x $$;
      insert into users values (1, null), (2, 1); insert into kid values (10, 2); insert into grandkid values (100, 10, 10);
      insert into noted values (1, 1); insert into ev values (current_date, 1); insert into lone values (1);`);
    let n = 200;
    const taken = async mig => { const run = ++n, sql = backupSql({ run, plan: batchPlan([mig], irreversibleIssues(mig)) });
      if (!sql) return ''; await q3(sql);
      return (await q3(`select coalesce(array_to_string((select tables from nbq_backup.runs where tag = 'r${run}'), ','), '') t`)).rows[0].t };
    await q3('create view vl as select id from lone');
    await q3(backupSql({ run: 198, plan: { all: false, tables: ['lone'] } })); await q3('insert into lone values (7)');
    await q3(backupSql({ run: 198, attempt: 2, plan: { all: false, tables: ['lone'] } }));
    T('Re-run（同一运行号）重新备份，带上中间新写入的行', (await q3('select count(*)::int n from nbq_backup.r198a2__lone')).rows[0].n === 2);
    await q3('delete from lone where id = 7');
    const all = 'audit,cyc_a,cyc_b,ev,grandkid,kid,lone,noted,trg,users';
    for (const [name, mig, want] of [
      ['删父表行：子、孙、置空、自引用、分区子表都备份', 'delete from users where id = 1;', 'ev,grandkid,kid,noted,users'],
      ['带引号的 public. 前缀写法被安全检查拦下 → 整库', 'delete from "public"."users";', all],
      ['public. 前缀', 'delete from public.kid;', 'grandkid,kid'],
      ['互相级联的环不死循环', 'delete from cyc_a;', 'cyc_a,cyc_b'],
      ['经视图删 → 整库', 'delete from vl;', all],
      ['没有子表：只备份自己', 'delete from lone;', 'lone'],
      ['表上有用户触发器 → 整库', 'delete from trg;', all],
      ['语句里调了会改数据的函数 → 整库', 'update lone set id = wipe();', all],
      ['只插入但调了会改数据的函数 → 整库', 'insert into lone select 1 from wipe();', all],
      ['immutable 函数不放大范围', 'update lone set id = pure(id);', 'lone'],
      ['普通插入不备份', 'insert into lone values (lower(\'A\')::int);', ''],
      ['本批新建级联外键再删 → 整库', 'alter table lone add column u int references users(id) on delete cascade; delete from users;', all],
    ]) { const got = await taken(mig); T(name, got === want, got) }
    await q3(`create table evp (id int primary key) partition by range (id); create table evp_1 partition of evp default;
      create table refp (a int references evp_1(id) on delete cascade);
      create table pt (id int) partition by range (id); create table pt_1 partition of pt default;
      create trigger t after delete on pt_1 for each row execute function f_log()`);
    { const got = await taken('delete from evp;'); T('外键直接指向分区：引用表也备份', got === 'evp,refp', got); }
    { const got = await taken('delete from pt;'); T('触发器只挂在分区上 → 整库', got.split(',').includes('audit'), got); }
    // 删父表行后，子、孙表能从备份恢复到逐行相等
    const snap = async () => JSON.stringify((await q3(`select (select jsonb_agg(u order by id) from users u) u, (select jsonb_agg(k order by id) from kid k) k, (select jsonb_agg(g order by id) from grandkid g) g`)).rows[0]);
    const before = await snap(); await q3(backupSql({ run: 299, plan: batchPlan(['delete from users;'], irreversibleIssues('delete from users;')) }));
    await q3('delete from users');
    await q3(`insert into users select * from nbq_backup.r299__users; insert into kid select * from nbq_backup.r299__kid; insert into grandkid select * from nbq_backup.r299__grandkid;`);
    T('级联删掉的子、孙表按备份逐行恢复', await snap() === before);
    await p3.end() }

  // —— 恢复演练（复盘 S2）：每类「备份 → 迁移 → nbq_backup.restore → 逐行相等」——
  c.createdb('nbq4');
  { const p4 = new pg.Pool({ host: c.host, port: c.port, user: 'postgres', database: 'nbq4', max: 1 }), q4 = s => p4.query(s);
    await q4(`create table par (id int primary key, note text);
      create table t (id int generated always as identity primary key, par int references par(id) on delete cascade, n numeric, s text not null, up text generated always as (upper(s)) stored);
      create table nopk (a int, b jsonb); create table fired (id int);
      create function tg() returns trigger language plpgsql as $$ begin insert into fired values (1); return new; end $$;
      insert into par values (1, 'x'), (2, 'y'); insert into t (par, n, s) values (1, 3, 'a'), (2, 4, 'b'), (null, 5, 'c');
      insert into nopk values (1, '{"k":1}'), (2, '{"k":2}');
      create trigger tg after insert or update on t for each row execute function tg();`);
    const dump = async () => (await q4(`select (select jsonb_agg(x order by id) from par x) par, (select jsonb_agg(x order by id) from t x) t, (select jsonb_agg(x order by a) from nopk x) nopk`).catch(e => ({ rows: [e.code] }))).rows.map(r => JSON.stringify(r)).join();
    const fired = async () => (await q4('select count(*)::int n from fired')).rows[0].n;
    const before = await dump(); let n = 400;
    for (const [name, mig, tables, args] of [
      ['删行（父表级联子表）', 'delete from par where id = 1;', ['par', 't']],
      ['删列', 'alter table par drop column note;', ['par']],
      ['删表', 'drop table nopk;', ['nopk']],
      ['改列类型', 'alter table t alter column n type int using n::int; update t set n = n * 10;', ['t']],
      ['update', "update t set s = 'z', n = null; update par set note = 'gone';", ['t', 'par'], 'null, true'],
      ['truncate', 'truncate par cascade;', ['par', 't']],
      ['没有主键的表删行', 'delete from nopk where a = 1;', ['nopk']],
    ]) { const run = ++n;
      await q4(backupSql({ run, plan: batchPlan([mig], irreversibleIssues(mig)) })); await q4(mig); const broke = await dump(), c0 = await fired();
      let err = null; try { for (const tb of tables) await q4(`select nbq_backup.restore('r${run}', '${tb}'${args ? ', ' + args : ''})`) } catch (e) { err = e.message }
      const after = await dump();
      T('恢复演练：' + name, broke !== before && !err && after === before, err || after);
      T('恢复演练：' + name + '：不触发业务触发器', await fired() === c0) }
    // 默认只补不盖；generated always as identity 的非主键列（users.member_no）不能让恢复报错
    await q4(`create table idt (id int primary key, no bigint generated always as identity unique, nick text); insert into idt(id, nick) values (1, 'a'), (2, 'b')`);
    await q4(backupSql({ run: 460, plan: { all: false, tables: ['idt'] } }));
    await q4("delete from idt where id = 1; update idt set nick = '后来改的' where id = 2");
    const rs = async args => { try { await q4(`select nbq_backup.restore('r460', 'idt'${args})`) } catch (e) { return e.message } return (await q4('select nick, no::int no from idt order by id')).rows.map(r => r.nick + r.no).join() };
    { const got = await rs(''); T('默认：补回删掉的行，不盖迁移后的新值', got === 'a1,后来改的2', got); }
    { await q4('delete from idt where id = 1'); const got = await rs(", array['nick']"); T('点名列：只改这列、不补行', got === 'b2', got); }
    { const got = await rs(", array['nikc']"); T('列名拼错：报错', /nbq_restore_no_col/.test(got), got); }
    { const got = await rs(', null, true'); T('p_overwrite：盖回备份值', got === 'a1,b2', got); }
    await q4(`create table np (a int, b text); insert into np values (1, 'x')`); await q4(backupSql({ run: 461, plan: { all: false, tables: ['np'] } })); await q4('alter table np drop column b');
    { let e = null; try { await q4(`select nbq_backup.restore('r461', 'np')`) } catch (x) { e = x.message } T('没主键又删了列：报错、不插重复行', /nbq_restore_no_pk/.test(e || '') && (await q4('select count(*)::int n from np')).rows[0].n === 1, e); }
    await q4(backupSql({ run: 450, plan: { all: false, tables: ['t'] } })); await q4("update t set s = 'bad'"); await q4('update t set n = 99');
    await q4(`select nbq_backup.restore('r450', 't', array['s'])`);
    const two = (await q4('select s, n::int n from t order by id')).rows;
    T('只撤回指定列，别的列保留迁移后的值', two.map(r => r.s).join() === 'a,b,c' && two.every(r => r.n === 99), two);
    let e450 = null; try { await q4(`select nbq_backup.restore('r450', 'nope')`) } catch (e) { e450 = e.message }
    T('没备份过的表：明确报错', /nbq_restore_no_backup/.test(e450 || ''), e450);
    await q4('create role plain');
    T('别的角色不能执行恢复函数', !(await q4(`select has_function_privilege('plain', 'nbq_backup.restore(text,text,text[],boolean)', 'execute') x`)).rows[0].x);
    await p4.end() }

  // —— 演练（12-23，任务「演练迁移自动备份和恢复」：staging-migrate target=backup-drill / backup-rls）——
  process.env.NBQ_PSQL = path.join(c.bin, 'psql');
  { const url = db => `postgresql://${db === 'nbq2' ? 'mig' : 'postgres'}@/${db}?host=${encodeURIComponent(c.host)}&port=${c.port}`, cnt = async (db, sql) => {
      const p5 = new pg.Pool({ host: c.host, port: c.port, user: 'postgres', database: db, max: 1 }); try { return +(await p5.query(sql)).rows[0].n } finally { await p5.end() } };
    const leftover = `select count(*) n from pg_class c join pg_namespace n on n.oid = c.relnamespace where (n.nspname = 'public' and c.relname like 'nbq\\_backup\\_drill%') or (n.nspname = 'nbq_backup' and c.relname like 'r900%')`;
    const pre = (await bk()).join(), out = []; let e5 = null; try { drill({ url: url('nbq'), run: 900, say: s => out.push(s) }) } catch (x) { e5 = x.message }
    T('演练（超级用户）：通过', e5 === null, e5 || out);
    T('演练：点名备份带上级联子表、删一条再恢复逐行一致', out.some(s => /nbq_backup_drill,nbq_backup_drill_child/.test(s)) && out.some(s => /逐行和迁移前一致/.test(s)) && out.some(s => /整库备份.*通过/.test(s)), out);
    T('演练：nbq_backup 原来就有 → 只删演练的表和记录，别的备份留着', await cnt('nbq', leftover) === 0 && (await bk()).join() === pre && +(await one(`select count(*) n from nbq_backup.runs where tag like 'r900%'`)).n === 0, await bk());
    const out2 = []; let e6 = null; try { drill({ url: url('nbq2'), run: 901, say: s => out2.push(s) }) } catch (x) { e6 = x.message }
    T('演练（读不全行级安全的账号）：点名那次通过、整库那次报 nbq_backup_rls', out2.some(s => /① 点名备份.*通过/.test(s)) && /整库备份失败：nbq_backup_rls: .*secret/.test(e6 || ''), e6 || out2);
    T('演练失败也清干净（nbq_backup 是新建的，整个删掉）', await cnt('nbq2', `select count(*) n from pg_class c join pg_namespace n on n.oid = c.relnamespace where c.relname like 'nbq_backup_drill%' or n.nspname = 'nbq_backup'`) === 0);
    const f1 = rlsReport('测试库', rlsFacts(url('nbq'))), f2 = rlsReport('测试库', rlsFacts(url('nbq2')));
    T('只读核对：超级用户能读全', f1.ok && /能读全（超级用户）/.test(f1.text), f1.text);
    // 备份容量（prod-db-backup-capacity）：报告要能看出空间被谁占了——public 最大的表、每次备份各占多少
    { const q = sql => execFileSync(process.env.NBQ_PSQL, [url('nbq'), '-X', '-v', 'ON_ERROR_STOP=1', '-qAt', '-c', sql], { encoding: 'utf8' });
      q(`create table public.size_big as select g, repeat('x', 500) v from generate_series(1, 20000) g; create schema if not exists nbq_backup;
         create table if not exists nbq_backup.runs (tag text primary key, files text not null, tables text[] not null, bytes bigint not null, made_at timestamptz not null default now());
         create table nbq_backup.r7__size_big as table public.size_big; insert into nbq_backup.runs values ('r7', '20990101_x.sql', array['size_big'], 1, now())`);
      const t = rlsReport('测试库', rlsFacts(url('nbq'))).text;
      T('容量：列出 public 最大的表和大小', /public 最大的表.*size_big \d+ MB/.test(t), t);
      T('容量：列出 nbq_backup 总占用和每次备份（标签、实际大小、日期）', /nbq_backup 占 \d+ MB.*r7 \d+ MB（\d{2}-\d{2}）/.test(t), t);
      q(`drop table public.size_big; drop table nbq_backup.r7__size_big; delete from nbq_backup.runs where tag = 'r7'`) }
    T('只读核对：读不全的表点名报出来、判为不通过', !f2.ok && /读不全\*\*：secret\(主人 postgres\)/.test(f2.text), f2.text);
    let ro = null; try { execFileSync(process.env.NBQ_PSQL, [url('nbq'), '-X', '-v', 'ON_ERROR_STOP=1', '-qAt', '-1', '-c', 'set transaction read only', '-c', 'create table nope (id int)'], { stdio: 'pipe' }) } catch (x) { ro = String(x.stderr) }
    T('只读核对用的写法真是只读事务（写会被拒）', /read-only transaction/.test(ro || ''), ro); }

  // 不用备份的迁移（替换函数）→ 空 SQL
  T('替换函数：不用备份', backupSql({ run: 106, plan: backupPlan(irreversibleIssues('create or replace function f() returns int language sql as $$ select 1 $$;')) }) === '');
  T('表名不合法就拒绝生成', (() => { try { backupSql({ run: 1, plan: { all: false, tables: ['a; drop table x'] } }); return false } catch { return true } })());
  T('运行号不是数字就拒绝生成', (() => { try { backupSql({ run: '1; x', plan: { all: true, tables: [] } }); return false } catch { return true } })());
} catch (e) { fail++; console.log('FAIL 异常 ' + (e.stack || e)) } finally { if (pool) await pool.end(); c.stop() }
console.log(`migrate_backup: ${pass} 通过, ${fail} 失败`);
process.exit(fail ? 1 : 0);
