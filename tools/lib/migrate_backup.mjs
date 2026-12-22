// 正式库迁移执行前的自动备份（所有者 12-22：「不需要人工 approve，一定要做到自动化流程」）。
//   以前：删表 / 删列 / 改列类型 / delete 这类撤不回的迁移要所有者在 production-migrate-manual 点批准。
//   现在：staging-migrate 的 apply 作业在执行前，把这批迁移会动到的表整表复制到正式库的 nbq_backup schema（staging_migrate_check --backup-plan 算出来；
//   点不出表名的按整个 public 备份），备份成功（单独一个事务、先提交）才执行迁移；失败或超过体积上限就停，不执行。
//   · 备份只在正式库里，不出库（不进 GitHub 产物、不经任何第三方）；nbq_backup 不给任何角色权限，前台 / 后台接口都读不到
//   · 备份范围 = 点名表 + 外键引用它们的子孙表；范围里有用户触发器、或语句调了会改数据的函数 → 整个 public
//   · 执行账号读不全的表（行级安全、又不是主人）就停：不留不全的备份
//   · 表名 = <标签>__<原表名>，标签 = r<运行号>；nbq_backup.runs 记每次备份了什么；超过 keep 天的自动删掉
//   · 恢复（所有者或会话在 SQL Editor）：select nbq_backup.restore('r<运行号>', '<表>');（见下面 RESTORE_FN 的说明）
// 用法：node tools/lib/migrate_backup.mjs --run=<运行号> --plan='<JSON>' --files=<逗号分隔> [--max-mb=2048] [--keep-days=30]   → 打印一段 SQL（psql -1 执行）
import { fileURLToPath } from 'url';
import path from 'path';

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
export function backupSql({ run, attempt = 1, plan, files = [], maxMb = 2048, keepDays = 30 }) {
  if (!/^[0-9]{1,20}$/.test(String(run))) throw new Error('run 要是数字（GitHub 运行号）');
  if (!/^[0-9]{1,4}$/.test(String(attempt))) throw new Error('attempt 要是数字（GITHUB_RUN_ATTEMPT）');
  if (!plan || typeof plan.all !== 'boolean' || !Array.isArray(plan.tables)) throw new Error('plan 格式不对');
  const bad = plan.tables.filter(t => !IDENT.test(t)); if (bad.length) throw new Error('表名不合法：' + bad.join(','));
  const calls = plan.calls || [];
  if (!Array.isArray(calls) || calls.some(f => !IDENT.test(f))) throw new Error('函数名不合法');
  if (!plan.all && !plan.tables.length && !calls.length) return '';
  if (!(maxMb > 0 && maxMb <= 100000) || !(keepDays >= 1 && keepDays <= 365)) throw new Error('max-mb / keep-days 超出范围');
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

if (process.argv[1] && path.resolve(process.argv[1]) === fileURLToPath(import.meta.url)) {
  const args = process.argv.slice(2), val = k => args.find(a => a.startsWith(`--${k}=`))?.slice(k.length + 3);
  try {
    const sql = backupSql({ run: val('run'), attempt: val('attempt') || 1, plan: JSON.parse(val('plan') || 'null'), files: (val('files') || '').split(',').filter(Boolean),
      maxMb: +(val('max-mb') || 2048), keepDays: +(val('keep-days') || 30) });
    process.stdout.write(sql);
  } catch (e) { console.error('migrate_backup: ' + e.message); process.exit(2) }
}
