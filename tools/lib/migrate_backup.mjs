// 正式库迁移执行前的自动备份（所有者 12-22：「不需要人工 approve，一定要做到自动化流程」）。
//   以前：删表 / 删列 / 改列类型 / delete 这类迁移要所有者点批准（ADR 0012 补充 11–14）。
//   现在：staging-migrate 的 apply 作业在执行前，把这批迁移会动到的表整表复制到正式库的 nbq_backup schema（staging_migrate_check --backup-plan 算出来；
//   点不出表名的按整个 public 备份），备份成功（单独一个事务、先提交）才执行迁移；失败或超过体积上限就停，不执行。
//   · 备份只在正式库里，不出库（不进 GitHub 产物、不经任何第三方）；nbq_backup 不给任何角色权限，前台 / 后台接口都读不到
//   · 备份范围 = 点名表 + 外键引用它们的子孙表；范围里有用户触发器、或语句调了会改数据的函数 → 整个 public
//   · 执行账号读不全的表（行级安全、又不是主人）就停：不留不全的备份
//   · 表名 = <标签>__<原表名>，标签 = r<运行号>；nbq_backup.runs 记每次备份了什么；超过 keep 天的自动删掉
//   · 恢复（所有者或会话在 SQL Editor）：select nbq_backup.restore('r<运行号>', '<表>');（见下面 RESTORE_FN 的说明）
// 用法：node tools/lib/migrate_backup.mjs --run=<运行号> --plan='<JSON>' --files=<逗号分隔> [--max-mb=2048] [--db-cap-mb=450] [--keep-days=30]   → 打印一段 SQL（psql -1 执行）
// 演练（12-23，任务「演练迁移自动备份和恢复」；staging-migrate target=backup-drill / backup-rls 调这两个，连接串经环境变量 PGURL）：
//   PGURL=<测试库> node tools/lib/migrate_backup.mjs --drill --run=<运行号>   只在测试库：建演练表 → 和 apply 同一套工具备份 → 执行「删一条数据」的演练迁移 → restore → 逐行核对 → 整库备份一次 → 全部清掉
//   PGURL=<库> node tools/lib/migrate_backup.mjs --rls-check=<测试库|正式库>   只读事务：迁移账号能否读全行级安全的表、能否建 nbq_backup、public 多大。退出 1 = 备份会停
import { fileURLToPath } from 'url';
import path from 'path';
import fs from 'fs';
import os from 'os';
import { execFileSync } from 'child_process';

// 一张表一行恢复：select nbq_backup.restore('r<运行号>', '<表>');
//   默认只补不盖：补回备份里有、现在没有的行（注意：迁移后用户删掉 / 注销的行也会回来），把删掉的列加回来并填值、改过类型的列改回去、整张删掉的表按数据重建。
//   改回被改写的行要点名列 array['列']（只动这几列，不补行），或第四个参数 true（全部列盖回备份值，会盖掉迁移后用户的新改动）。
//   不做的：迁移之后新增的行不动；重建的表 / 加回的列没有约束、默认值、索引、权限（按 schema.sql 补）。恢复期间关掉触发器和外键检查（账号没这个权限就照常触发）。
export const RESTORE_FN = `create or replace function nbq_backup.restore(p_tag text, p_table text, p_cols text[] default null, p_overwrite boolean default false) returns text language plpgsql as $nbq_restore$
declare src regclass := to_regclass(format('nbq_backup.%I', p_tag || '__' || p_table)); dst regclass := to_regclass(format('public.%I', p_table));
  r record; pk text[]; cols text[]; identity text[]; fix text[] := '{}'; bad text; on_pk text; n_upd bigint := 0; n_ins bigint := 0;
begin
  if src is null then raise exception 'nbq_restore_no_backup: % 没有 % 的备份', p_tag, p_table; end if;
  select string_agg(x, ',') into bad from unnest(p_cols) x where not exists (select 1 from pg_attribute a where a.attrelid = src and a.attname = x and a.attnum > 0 and not a.attisdropped);
  if bad is not null then raise exception 'nbq_restore_no_col: 备份里没有这些列：%', bad; end if;
  if dst is null then
    execute format('create table public.%I as table %s', p_table, src);
    return format('表 %s 已按备份重建（只有数据：约束、索引、权限按 schema.sql 补）', p_table);
  end if;
  begin set local session_replication_role = replica; exception when insufficient_privilege then null; end;
  for r in select a.attname, format_type(a.atttypid, a.atttypmod) as t, b.attname is null as gone, format_type(b.atttypid, b.atttypmod) as now_t
      from pg_attribute a left join pg_attribute b on b.attrelid = dst and b.attname = a.attname and not b.attisdropped
      where a.attrelid = src and a.attnum > 0 and not a.attisdropped and (p_cols is null or a.attname = any(p_cols)) loop
    if r.gone then execute format('alter table public.%I add column %I %s', p_table, r.attname, r.t); fix := fix || r.attname::text;
    elsif r.t <> r.now_t then execute format('alter table public.%I alter column %I type %s using %I::text::%s', p_table, r.attname, r.t, r.attname, r.t); fix := fix || r.attname::text; end if;
  end loop;
  -- generated always as identity 的列不能 update
  select coalesce(array_agg(a.attname::text), '{}') into identity from pg_attribute a where a.attrelid = dst and a.attidentity = 'a' and not a.attisdropped;
  select array_agg(a.attname::text) into pk from pg_index i join pg_attribute a on a.attrelid = i.indrelid and a.attnum = any(i.indkey) where i.indrelid = dst and i.indisprimary;
  select array_agg(a.attname::text order by a.attnum) into cols from pg_attribute a
    where a.attrelid = dst and a.attnum > 0 and not a.attisdropped and a.attgenerated = ''
      and exists (select 1 from pg_attribute b where b.attrelid = src and b.attname = a.attname and not b.attisdropped);
  if pk is not null then
    select string_agg(format('d.%I = s.%I', x, x), ' and ') into on_pk from unnest(pk) x;
    for r in select string_agg(format('%I = s.%I', x, x), ', ') as setl, string_agg(format('d.%I', x), ', ') as dl, string_agg(format('s.%I', x), ', ') as sl
        from unnest(cols) x where x <> all(pk) and x <> all(identity) and (case when p_cols is not null then x = any(p_cols) else p_overwrite or x = any(fix) end) loop
      if r.setl is not null then
        execute format('update public.%I d set %s from %s s where %s and row(%s)::text is distinct from row(%s)::text', p_table, r.setl, src, on_pk, r.dl, r.sl);
        get diagnostics n_upd = row_count;
      end if;
    end loop;
  elsif cardinality(fix) > 0 and p_cols is null then raise exception 'nbq_restore_no_pk: % 没有主键，删掉 / 改过类型的列对不回行，手动从 nbq_backup 里取', p_table;
  elsif p_cols is not null then raise exception 'nbq_restore_no_pk: % 没有主键，不能只恢复某几列', p_table;
  else on_pk := 'to_jsonb(d) = to_jsonb(s)'; end if;
  if p_cols is null then
    execute format('insert into public.%I (%s) overriding system value select %s from %s s where not exists (select 1 from public.%I d where %s)',
      p_table, (select string_agg(format('%I', x), ', ') from unnest(cols) x), (select string_agg(format('s.%I', x), ', ') from unnest(cols) x), src, p_table, on_pk);
    get diagnostics n_ins = row_count;
  end if;
  return format('%s：改回 %s 行，补回 %s 行', p_table, n_upd, n_ins);
end $nbq_restore$;
revoke all on function nbq_backup.restore(text, text, text[], boolean) from public;
`;
const IDENT = /^[a-z_][a-z0-9_]{0,62}$/;
const lit = s => "'" + String(s).replace(/'/g, "''") + "'";
// dbCapMb：备份后整个库的上限。12-23 演练查到正式库 public 196MB，整库备份一次就翻倍；正式库在免费档（库上限 500MB，超了 Supabase 把库改成只读，出事处理手册.md §3），
//   所以默认 450MB 留余量：库现在的大小 + 这次备份 > 上限就停、迁移不执行（停下比把正式库挤成只读好）。升 Pro（8GB）后改大。
export function backupSql({ run, attempt = 1, plan, files = [], maxMb = 2048, dbCapMb = 450, keepDays = 30 }) {
  if (!/^[0-9]{1,20}$/.test(String(run))) throw new Error('run 要是数字（GitHub 运行号）');
  if (!/^[0-9]{1,4}$/.test(String(attempt))) throw new Error('attempt 要是数字（GITHUB_RUN_ATTEMPT）');
  if (!plan || typeof plan.all !== 'boolean' || !Array.isArray(plan.tables)) throw new Error('plan 格式不对');
  const bad = plan.tables.filter(t => !IDENT.test(t)); if (bad.length) throw new Error('表名不合法：' + bad.join(','));
  const calls = plan.calls || [];
  if (!Array.isArray(calls) || calls.some(f => !IDENT.test(f))) throw new Error('函数名不合法');
  if (!plan.all && !plan.tables.length && !calls.length) return '';
  if (!(maxMb > 0 && maxMb <= 100000) || !(dbCapMb > 0 && dbCapMb <= 1000000) || !(keepDays >= 1 && keepDays <= 365)) throw new Error('max-mb / db-cap-mb / keep-days 超出范围');
  // 点 Re-run 时运行号不变：标签带上第几次，否则会沿用上一次的旧备份（中间新写入的数据没备到）
  const tag = 'r' + run + (+attempt > 1 ? 'a' + attempt : ''), textArr = a => `array[${a.map(lit).join(', ')}]::text[]`;
  return `-- nbq migrate backup ${tag}
create schema if not exists nbq_backup;
revoke all on schema nbq_backup from public;
${RESTORE_FN}
do $nbq_backup$
declare v_tag text := ${lit(tag)}; ts text[]; named text[]; wide boolean := ${plan.all}; t text; nm text; tot bigint; old text;
begin
  create schema if not exists nbq_backup;
  revoke all on schema nbq_backup from public;
  create table if not exists nbq_backup.runs (tag text primary key, files text not null, tables text[] not null, bytes bigint not null, made_at timestamptz not null default now());
  revoke all on nbq_backup.runs from public;
  -- 过期清理（${keepDays} 天）
  for old in select r.tag from nbq_backup.runs r where r.made_at < now() - interval '${keepDays} days' loop
    for nm in select c.relname from pg_class c join pg_namespace n on n.oid = c.relnamespace where n.nspname = 'nbq_backup' and c.relkind = 'r' and c.relname like old || '\\_\\_%' loop
      execute format('drop table nbq_backup.%I', nm);
    end loop;
    delete from nbq_backup.runs where nbq_backup.runs.tag = old;
  end loop;
  if exists (select 1 from nbq_backup.runs r where r.tag = v_tag) then raise notice 'nbq_backup: % 已备份过，跳过', v_tag; return; end if;
  named := array(select x from unnest(${textArr(plan.tables)}) x where to_regclass(format('public.%I', x)) is not null);
  -- 语句里调了 public 里会改数据的函数（volatile，扩展自带的除外）：看不出它动哪些表 → 整库
  if exists (select 1 from pg_proc p where p.pronamespace = 'public'::regnamespace and p.provolatile = 'v' and p.proname = any(${textArr(calls)})
             and not exists (select 1 from pg_depend d where d.classid = 'pg_proc'::regclass and d.objid = p.oid and d.deptype = 'e')) then wide := true; end if;
  -- 经视图删改：看不出底表和级联 → 整库
  if exists (select 1 from unnest(named) x join pg_class r on r.oid = to_regclass(format('public.%I', x)) where r.relkind in ('v', 'm')) then wide := true; end if;
  -- 点名表 + 沿外键引用它们的子 / 孙表（级联删除、置空、改键、truncate cascade 都会带到；不分动作，宁可多备）
  if not wide then
    -- 分区表：外键可能直接指向某个分区，点名表和每个子表都连同各分区一起往下找
    ts := array(with recursive g(id) as (
        select p.id from unnest(named) x, lateral (select to_regclass(format('public.%I', x))::oid as id union select relid::oid from pg_partition_tree(to_regclass(format('public.%I', x)))) p
        union select p.id from pg_constraint c join g on c.confrelid = g.id,
          lateral (select c.conrelid as id union select relid::oid from pg_partition_tree(c.conrelid)) p where c.contype = 'f')
      select distinct r.relname::text from g join pg_class r on r.oid = coalesce(pg_partition_root(g.id), g.id)
        join pg_namespace n on n.oid = r.relnamespace where n.nspname = 'public' order by 1);
    -- 这些表上有用户触发器：触发器可能改别的表，静态看不出 → 整库
    if exists (select 1 from unnest(ts) x, lateral (select to_regclass(format('public.%I', x))::oid as id) k
        join pg_trigger tg on not tg.tgisinternal and (tg.tgrelid = k.id or tg.tgrelid in (select relid from pg_partition_tree(k.id)))) then wide := true; end if;
  end if;
  if wide then ts := array(select c.relname::text from pg_class c join pg_namespace n on n.oid = c.relnamespace where n.nspname = 'public' and c.relkind in ('r','p','m') and not c.relispartition order by 1); end if;
  if coalesce(array_length(ts, 1), 0) = 0 then raise notice 'nbq_backup: 没有要备份的表'; return; end if;
  -- 分区表的体积在各分区上，父表自己是 0
  select coalesce(sum(pg_total_relation_size(format('public.%I', x)::regclass)
      + coalesce((select sum(pg_total_relation_size(p.relid)) from pg_partition_tree(format('public.%I', x)::regclass) p where p.level > 0), 0)), 0) into tot from unnest(ts) x;
  if tot > ${maxMb}::bigint * 1024 * 1024 then raise exception 'nbq_backup_too_big: % 字节，超过 ${maxMb} MB 上限，迁移没有执行', tot; end if;
  if pg_database_size(current_database()) + tot > ${dbCapMb}::numeric * 1024 * 1024 then
    raise exception 'nbq_backup_db_full: 库现在 % MB，这次备份 % MB，合计超过 ${dbCapMb} MB（免费档库上限 500MB，超了库会变只读），迁移没有执行', pg_database_size(current_database()) / 1048576, tot / 1048576; end if;
  -- 行级安全会让复制只拿到一部分行而不报错：执行账号既不能绕过 RLS、又不是表的主人（或表强制 RLS）就停，不留不全的备份
  if not (select r.rolsuper or r.rolbypassrls from pg_roles r where r.rolname = current_user) then
    select string_agg(c.relname, ',') into nm from pg_class c join pg_namespace n on n.oid = c.relnamespace
     where n.nspname = 'public' and c.relname = any(ts) and c.relrowsecurity and (c.relforcerowsecurity or pg_get_userbyid(c.relowner) <> current_user);
    if nm is not null then raise exception 'nbq_backup_rls: 执行账号读不全这些表（行级安全）：%，迁移没有执行', nm; end if;
  end if;
  foreach t in array ts loop
    nm := v_tag || '__' || t;
    if char_length(nm) > 63 then raise exception 'nbq_backup_name_too_long: %', t; end if;
    execute format('create table nbq_backup.%I as table public.%I', nm, t);
    execute format('revoke all on nbq_backup.%I from public', nm);
  end loop;
  insert into nbq_backup.runs(tag, files, tables, bytes) values (v_tag, ${lit(files.join(','))}, ts, tot);
  raise notice 'nbq_backup: % 备份了 % 张表，共 % 字节', v_tag, coalesce(array_length(ts, 1), 0), tot;
end $nbq_backup$;
`;
}


// ---------- 演练与只读核对 ----------
const psqlOf = url => (args, opt = {}) => execFileSync(process.env.NBQ_PSQL || 'psql', [url, '-X', '-v', 'ON_ERROR_STOP=1', '-qAt', ...args], { encoding: 'utf8', stdio: ['ignore', 'pipe', 'pipe'], ...opt }).trim();
const errText = e => String((e.stderr || '') + (e.stdout || '') || e.message).trim().split('\n').slice(-3).join(' ');

// 和 backupSql 同一个判断（见上面「行级安全会让复制只拿到一部分行」）：返回 { user, su, bypass, create, blocked: [...], rlsN, size, runs }
export function rlsFacts(url) {
  const ro = sql => psqlOf(url)(['-1', '-c', 'set transaction read only', '-c', sql]);   // -1 + 多个 -c = 同一个只读事务
  const [user, su, bypass, create] = ro(`select current_user || '|' || r.rolsuper::int || '|' || r.rolbypassrls::int || '|' || has_database_privilege(current_user, current_database(), 'CREATE')::int from pg_roles r where r.rolname = current_user`).split('|');
  const tbl = `from pg_class c join pg_namespace n on n.oid = c.relnamespace where n.nspname = 'public' and c.relkind in ('r', 'p') and not c.relispartition and c.relrowsecurity`;
  const blocked = ro(`select c.relname || '(主人 ' || pg_get_userbyid(c.relowner) || case when c.relforcerowsecurity then '，强制' else '' end || ')' ${tbl} and (c.relforcerowsecurity or pg_get_userbyid(c.relowner) <> current_user) order by 1`).split('\n').filter(Boolean);
  const hasRuns = ro(`select to_regclass('nbq_backup.runs') is not null`) === 't';
  return { user, su: su === '1', bypass: bypass === '1', create: create === '1', blocked, rlsN: +ro(`select count(*) ${tbl}`),
    size: ro(`select pg_size_pretty(coalesce(sum(pg_total_relation_size(c.oid)), 0)) from pg_class c join pg_namespace n on n.oid = c.relnamespace where n.nspname = 'public' and c.relkind in ('r', 'm')`),
    dbMb: +ro(`select pg_database_size(current_database()) / 1048576`), publicMb: +ro(`select (coalesce(sum(pg_total_relation_size(c.oid)), 0) / 1048576)::bigint from pg_class c join pg_namespace n on n.oid = c.relnamespace where n.nspname = 'public' and c.relkind in ('r', 'm')`),
    hasSchema: ro(`select to_regnamespace('nbq_backup') is not null`) === 't',
    top: ro(`select coalesce(string_agg(n || ' ' || pg_size_pretty(b), '、' order by b desc), '无') from (select r.relname n, sum(pg_total_relation_size(c.oid))::bigint b from pg_class c join pg_namespace s on s.oid = c.relnamespace join pg_class r on r.oid = coalesce(pg_partition_root(c.oid), c.oid) where s.nspname = 'public' and c.relkind in ('r', 'm') group by 1 order by 2 desc limit 8) t`),
    bkSize: ro(`select pg_size_pretty(coalesce(sum(pg_total_relation_size(c.oid)), 0)) from pg_class c join pg_namespace s on s.oid = c.relnamespace where s.nspname = 'nbq_backup' and c.relkind = 'r'`),
    bkTags: ro(`select coalesce(string_agg(g.tag || ' ' || pg_size_pretty(g.b) || '（' || ${hasRuns ? `coalesce((select to_char(r.made_at at time zone 'Australia/Melbourne', 'MM-DD') from nbq_backup.runs r where r.tag = g.tag), '?')` : `'?'`} || '）', '、' order by g.b desc), '无') from (select split_part(c.relname, '__', 1) as tag, sum(pg_total_relation_size(c.oid))::bigint as b from pg_class c join pg_namespace s on s.oid = c.relnamespace where s.nspname = 'nbq_backup' and c.relkind = 'r' group by 1 order by 2 desc limit 10) g`),
    runs: hasRuns ? ro(`select count(*) || ' 次备份记录，最近 ' || coalesce(to_char(max(made_at) at time zone 'Australia/Melbourne', 'YYYY-MM-DD HH24:MI'), '无') from nbq_backup.runs`) : '还没有 nbq_backup' };
}
export function rlsReport(label, f) {
  const full = f.su || f.bypass || !f.blocked.length;
  const verdict = f.su ? '能读全（超级用户）' : f.bypass ? '能读全（能绕过行级安全）' : !f.blocked.length ? `能读全（开了行级安全的 ${f.rlsN} 张表都由它当主人、没强制）`
    : `**读不全**：${f.blocked.join('、')}。整库备份、或点名备份点到这些表时会停，迁移不执行`;
  const lines = [`## ${label}迁移账号：\`${f.user}\``, `- 行级安全：${verdict}`,
    `- 建 nbq_backup（库上 CREATE 权限）：${f.create ? '能' : f.hasSchema ? '不能，但 nbq_backup 已经建好' : '**不能**，第一次备份会失败'}`,
    `- 恢复时关触发器 / 外键检查（要超级用户）：${f.su ? '能' : '不能，恢复时触发器照常触发（见 出事处理手册.md §3）'}`,
    `- public 体积 ${f.size}，整个库 ${f.dbMb} MB；整库备份后约 ${f.dbMb + f.publicMb} MB（备份后上限 450MB，${f.dbMb + f.publicMb > 450 ? '**整库备份会停**' : '整库备份放得下'}）；${f.runs}`,
    `- public 最大的表：${f.top}`, `- nbq_backup 占 ${f.bkSize}：${f.bkTags}`];
  return { ok: full && (f.create || f.hasSchema), text: lines.join('\n') + '\n' };
}

// 测试库演练。summary：写运行页的函数。抛错 = 没通过（已清理）
export function drill({ url, run, say = s => process.stdout.write(s + '\n') }) {
  if (!/^[0-9]{1,18}$/.test(String(run))) throw new Error('run 要是数字');
  const q = psqlOf(url), T1 = `r${run}`, T2 = `r${run}a99`, MIG = '20991231_backup_drill.sql';   // 整库那次用 attempt=99 的标签，和真运行撞不上
  const tmp = fs.mkdtempSync(path.join(os.tmpdir(), 'nbq-drill-')), file = path.join(tmp, MIG);
  const node = args => execFileSync(process.execPath, args, { encoding: 'utf8', stdio: ['ignore', 'pipe', 'pipe'] }).trim();
  const here = path.dirname(fileURLToPath(import.meta.url)), check = path.join(here, '..', 'staging_migrate_check.mjs'), self = fileURLToPath(import.meta.url);
  const hadSchema = q(['-c', `select to_regnamespace('nbq_backup') is not null`]) === 't';
  const fp = t => q(['-c', `select coalesce(md5(string_agg(to_jsonb(x)::text, ',' order by id)), '-') from public.${t} x`]);
  const like = `(c.relname like '${T1}\\_\\_%' or c.relname like '${T2}\\_\\_%')`;
  const must = (ok, msg) => { if (!ok) throw new Error(msg) };
  try {
    say(`## 迁移备份演练（测试库，运行 ${run}）`);
    say(`执行账号：\`${q(['-c', `select current_user || '  超级用户=' || rolsuper || '  绕过行级安全=' || rolbypassrls from pg_roles where rolname = current_user`])}\``);
    // 1. 演练表：父表 3 行（开行级安全）+ 外键级联子表 1 行（挂在要删的那行下面）
    q(['-1', '-c', `set local client_min_messages = warning; drop table if exists public.nbq_backup_drill_child; drop table if exists public.nbq_backup_drill;
      create table public.nbq_backup_drill (id int primary key, note text not null);
      create table public.nbq_backup_drill_child (id int primary key, parent int not null references public.nbq_backup_drill(id) on delete cascade, note text);
      alter table public.nbq_backup_drill enable row level security; alter table public.nbq_backup_drill_child enable row level security;
      insert into public.nbq_backup_drill values (1, '留着'), (2, '演练要删的这行'), (3, '留着');
      insert into public.nbq_backup_drill_child values (10, 2, '跟着父行被级联删掉');`]);
    const before = fp('nbq_backup_drill') + '/' + fp('nbq_backup_drill_child');
    // 2. 演练迁移只在临时目录：不进 server/migrations、不记 schema_migrations
    fs.writeFileSync(file, '-- 备份演练：删一条数据（不进 server/migrations）\ndelete from nbq_backup_drill where id = 2;\n');
    node([check, file]);
    const plan = node([check, '--backup-plan', file]);
    must(plan === '{"all":false,"tables":["nbq_backup_drill"]}', '备份计划不对：' + plan);
    // 3. 执行前备份：和 staging-migrate.yml apply 同一条命令
    fs.writeFileSync(path.join(tmp, 'b.sql'), node([self, `--run=${run}`, `--plan=${plan}`, `--files=${MIG}`]));
    try { q(['-1', '-f', path.join(tmp, 'b.sql')]) } catch (e) { throw new Error('执行前备份失败（正式库同样情况会停下、迁移不执行）：' + errText(e)) }
    const tables = q(['-c', `select array_to_string(tables, ',') from nbq_backup.runs where tag = '${T1}'`]);
    must(tables === 'nbq_backup_drill,nbq_backup_drill_child', '备份的表不对：' + (tables || '没有记录'));
    const n1 = q(['-c', `select (select count(*) from nbq_backup.${T1}__nbq_backup_drill) || '/' || (select count(*) from nbq_backup.${T1}__nbq_backup_drill_child)`]);
    must(n1 === '3/1', `备份行数 ${n1}，应为 3/1`);
    const priv = q(['-c', `select count(*) from pg_roles r where r.rolname in ('anon', 'authenticated', 'nbq_user', 'nbq_admin', 'nbq_api', 'nbq_admin_api') and has_schema_privilege(r.rolname, 'nbq_backup', 'usage')`]);
    must(priv === '0', '有前台 / 后台角色能进 nbq_backup');
    say(`### ① 点名备份 → 删一条 → 恢复：通过`);
    say(`- 备份计划 \`${plan}\`，备份了（运行页会列出）\`${tables}\`（外键级联的子表自动带上），行数 ${n1}；前台 / 后台角色进不了 nbq_backup`);
    // 4. 执行演练迁移：和 apply 同样 psql -1 -c
    q(['-1', '-c', `-- prod-migrate: ${MIG}\n` + fs.readFileSync(file, 'utf8')]);
    const n2 = q(['-c', `select (select count(*) from public.nbq_backup_drill) || '/' || (select count(*) from public.nbq_backup_drill_child)`]);
    must(n2 === '2/0', `迁移后行数 ${n2}，应为 2/0`);
    say(`- 执行迁移后父表 / 子表 = ${n2}（删了 1 行，子行被级联删掉）`);
    // 5. 恢复：先父后子（子表外键要父行在）
    const r1 = q(['-c', `select nbq_backup.restore('${T1}', 'nbq_backup_drill')`]), r2 = q(['-c', `select nbq_backup.restore('${T1}', 'nbq_backup_drill_child')`]);
    const after = fp('nbq_backup_drill') + '/' + fp('nbq_backup_drill_child');
    must(after === before, `恢复后和迁移前不一致（${r1}；${r2}）`);
    const again = q(['-c', `select nbq_backup.restore('${T1}', 'nbq_backup_drill')`]);
    must(/补回 0 行/.test(again), '重复恢复又补了行：' + again);
    say(`- 恢复 \`${r1}\`、\`${r2}\`，两张表逐行和迁移前一致；再恢复一次 \`${again}\`，不会重复补`);
    // 6. 整库备份：真表、真行级安全、真体积；不删任何东西，只证明在真库上能备份完
    fs.writeFileSync(path.join(tmp, 'all.sql'), node([self, `--run=${run}`, '--attempt=99', '--plan={"all":true,"tables":[]}', `--files=${MIG}`]));
    try { q(['-1', '-f', path.join(tmp, 'all.sql')]) } catch (e) { throw new Error('整库备份失败：' + ((/nbq_backup_[a-z_]+:.*?迁移没有执行/.exec(errText(e)) || [errText(e)])[0])) }
    say(`### ② 整库备份（点不出表名时走这条）：通过，${q(['-c', `select coalesce(array_length(tables, 1), 0) || ' 张表，' || pg_size_pretty(bytes) from nbq_backup.runs where tag = '${T2}'`])}`);
  } finally {
    let left = '?';
    try {
      q(['-c', `set client_min_messages = warning; drop table if exists public.nbq_backup_drill_child; drop table if exists public.nbq_backup_drill;`]);
      if (hadSchema) q(['-c', `do $c$ declare nm text; begin
          for nm in select c.relname from pg_class c join pg_namespace n on n.oid = c.relnamespace where n.nspname = 'nbq_backup' and c.relkind = 'r' and ${like} loop
            execute format('drop table nbq_backup.%I', nm); end loop;
          if to_regclass('nbq_backup.runs') is not null then delete from nbq_backup.runs where tag in ('${T1}', '${T2}'); end if; end $c$;`]);
      else q(['-c', 'set client_min_messages = warning; drop schema if exists nbq_backup cascade']);
      left = q(['-c', `select count(*) from pg_class c join pg_namespace n on n.oid = c.relnamespace where (n.nspname = 'public' and c.relname like 'nbq\\_backup\\_drill%') or (n.nspname = 'nbq_backup' and ${like})`]);
    } catch (e) { say('清理出错：' + errText(e)) }
    fs.rmSync(tmp, { recursive: true, force: true });
    say(`### 清理：${left === '0' ? '演练表、两次备份都已删掉' : `还剩 ${left} 个对象，要手动删（public.nbq_backup_drill*、nbq_backup.${T1}__* / ${T2}__*）`}${hadSchema ? '' : '；nbq_backup 是这次新建的，已整个删掉'}`);
    if (left !== '0') throw new Error('清理没做完');
  }
}

if (process.argv[1] && path.resolve(process.argv[1]) === fileURLToPath(import.meta.url)) {
  const args = process.argv.slice(2), val = k => args.find(a => a.startsWith(`--${k}=`))?.slice(k.length + 3);
  const sum = process.env.GITHUB_STEP_SUMMARY, say = s => { console.log(s); if (sum) fs.appendFileSync(sum, s + '\n') };
  if (args.includes('--drill') || val('rls-check')) {
    if (!process.env.PGURL) { console.error('migrate_backup: 没有 PGURL'); process.exit(2) }
    try {
      if (args.includes('--drill')) { drill({ url: process.env.PGURL, run: val('run'), say }); console.log('演练通过') }
      else { const r = rlsReport(val('rls-check'), rlsFacts(process.env.PGURL)); say(r.text); if (!r.ok) { console.error(`::error::${val('rls-check')}迁移账号做不了完整的执行前备份（见运行页）`); process.exit(1) } }
    } catch (e) { const m = e.message || String(e); console.error('::error::' + m); if (sum) fs.appendFileSync(sum, `**没通过：${m}**\n`); process.exit(1) }
    process.exit(0);
  }
  try {
    const sql = backupSql({ run: val('run'), attempt: val('attempt') || 1, plan: JSON.parse(val('plan') || 'null'), files: (val('files') || '').split(',').filter(Boolean),
      maxMb: +(val('max-mb') || 2048), dbCapMb: +(val('db-cap-mb') || 450), keepDays: +(val('keep-days') || 30) });
    process.stdout.write(sql);
  } catch (e) { console.error('migrate_backup: ' + e.message); process.exit(2) }
}
