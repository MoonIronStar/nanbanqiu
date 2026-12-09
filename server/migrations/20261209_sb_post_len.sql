-- 场边帖子字数上限 60 → 300（2026-12-09 所有者：「输了几行就不能再输了，要再放宽」）。可重复运行；只放宽（expand），回退前端不受影响。
--   · 数据库硬上限放到 500（check 约束），后台「字数上限」可在 10–500 之间调，默认 300
--   · 回复上限（reply_max_len）不动，仍是 60
--   · 配置版本：库里最新版还写着 60 的，补成 300——最新版是第 1 版就原地改（前台读内置配置，同步改了），否则发一个新版本让已缓存的前台拿到
-- 先在两库执行本迁移，再合并前台（前台 maxlength 读配置，放宽到 300 后旧库会拒绝 61 字以上）。
alter table sb_posts drop constraint if exists sb_posts_body_check;
alter table sb_posts add constraint sb_posts_body_check check (char_length(body) <= 500);

-- 后台配置校验：post_max_len 的范围 10–60 → 10–500（其余原样）
create or replace function sb_config_apply(c jsonb) returns void language plpgsql security definer set search_path = public as $$
declare part text := 'config'; k text; x jsonb; v int; i int; ids text[] := '{}'; cur sb_topics;
begin
  if jsonb_typeof(c) is distinct from 'object' then perform nbq_err('invalid', 'config'); end if;
  for k in select jsonb_object_keys(c) loop
    if k not in ('topics','alias','generic','settings','hints','slots','starters','week','specials') then perform nbq_err('invalid', 'config:' || k); end if;
  end loop;
  begin
    -- 设置：只能改已有的项，整数，在范围内
    part := 'settings';
    if c ? 'settings' then
      if jsonb_typeof(c->'settings') <> 'object' then perform nbq_err('invalid', 'config:settings'); end if;
      for k, x in select key, value from jsonb_each(c->'settings') loop
        if jsonb_typeof(x) <> 'number' or (x)::text !~ '^[0-9]+$' then perform nbq_err('invalid', 'config:settings:' || k); end if;
        v := (x)::text::int;
        if not exists (select 1 from (values ('name_min',1,12),('name_max',2,20),('release_people',1,50),('release_days',1,90),('sink_days',1,365),('hint_every',2,30),
              ('hint_hold',1,30),('suggest_n',1,6),('hint_max_len',4,20),('post_max_len',10,500),('reply_max_len',10,60),('later_hours',1,6),('public_hours',1,48)) r(key, lo, hi)
              where r.key = k and v between r.lo and r.hi) then perform nbq_err('invalid', 'config:settings:' || k); end if;
        update sb_settings set value = to_jsonb(v), updated_at = now() where key = k and value is distinct from to_jsonb(v);
      end loop;
      if sb_setting('name_min') > sb_setting('name_max') then perform nbq_err('invalid', 'config:settings:name_min'); end if;
    end if;
    -- 话题：常驻 / 限时整份；没列出的常驻 / 限时 → 下线；大家发起的列进来改成常驻 = 转为常驻
    part := 'topics';
    if c ? 'topics' then
      if jsonb_typeof(c->'topics') <> 'array' then perform nbq_err('invalid', 'config:topics'); end if;
      for x in select * from jsonb_array_elements(c->'topics') loop
        k := x->>'id';
        if k is null or k = any(ids) then perform nbq_err('invalid', 'config:topics:' || coalesce(k, '?')); end if;
        ids := ids || k;
        if coalesce(x->>'kind', '') not in ('evergreen','limited') then perform nbq_err('invalid', 'config:topics:' || k); end if;
        if exists (select 1 from jsonb_array_elements(coalesce(x->'starters', '[]')) s where jsonb_typeof(s) <> 'string')
           or exists (select 1 from jsonb_array_elements(coalesce(x->'photo_tags', '[]')) s where jsonb_typeof(s) <> 'string') then perform nbq_err('invalid', 'config:topics:' || k); end if;
        select * into cur from sb_topics where id = k;
        if found and (cur.merged_into is not null or (cur.kind = 'user' and x->>'kind' <> 'evergreen')) then perform nbq_err('invalid', 'config:topics:' || k); end if;
        insert into sb_topics(id, title, kind, intro, ask, starters, photo_tags, suggest, active, starts_at, ends_at, sort, updated_at)
        values (k, btrim(x->>'title'), x->>'kind', coalesce(x->>'intro', ''), coalesce(x->>'ask', ''),
                array(select jsonb_array_elements_text(coalesce(x->'starters', '[]'))), array(select jsonb_array_elements_text(coalesce(x->'photo_tags', '[]'))),
                coalesce((x->>'suggest')::boolean, true), coalesce((x->>'active')::boolean, false), (x->>'starts_at')::timestamptz, (x->>'ends_at')::timestamptz,
                coalesce((x->>'sort')::smallint, 100), now())
        on conflict (id) do update set title = excluded.title, kind = excluded.kind, intro = excluded.intro, ask = excluded.ask, starters = excluded.starters,
          photo_tags = excluded.photo_tags, suggest = excluded.suggest, active = excluded.active, starts_at = excluded.starts_at, ends_at = excluded.ends_at,
          sort = excluded.sort, updated_at = now()
         where (sb_topics.title, sb_topics.kind, sb_topics.intro, sb_topics.ask, sb_topics.starters, sb_topics.photo_tags, sb_topics.suggest, sb_topics.active,
                sb_topics.starts_at, sb_topics.ends_at, sb_topics.sort)
           is distinct from (excluded.title, excluded.kind, excluded.intro, excluded.ask, excluded.starters, excluded.photo_tags, excluded.suggest, excluded.active,
                excluded.starts_at, excluded.ends_at, excluded.sort);
        if char_length(btrim(x->>'title')) < sb_setting('name_min') or char_length(btrim(x->>'title')) > sb_setting('name_max') then perform nbq_err('invalid', 'config:topics:' || k); end if;
      end loop;
      update sb_topics set active = false, updated_at = now() where kind in ('evergreen','limited') and merged_into is null and active and not (id = any(ids));
    end if;
    part := 'alias';
    if c ? 'alias' then
      delete from sb_topic_alias;
      insert into sb_topic_alias(word, topic_id) select btrim(e->>0), e->>1 from jsonb_array_elements(c->'alias') e;
      if exists (select 1 from sb_topic_alias a join sb_topics t on t.id = a.topic_id where t.merged_into is not null) then perform nbq_err('invalid', 'config:alias'); end if;
    end if;
    part := 'generic';
    if c ? 'generic' then
      delete from sb_generic_words;
      insert into sb_generic_words(word) select btrim(e) from jsonb_array_elements_text(c->'generic') e;
    end if;
    part := 'hints';
    if c ? 'hints' then
      delete from sb_hints; i := 0;
      for x in select * from jsonb_array_elements(c->'hints') loop
        i := i + 1;
        insert into sb_hints(kind, text, daypart, sort, active) values (x->>'kind', btrim(x->>'text'), coalesce(x->>'daypart', 'any'), i * 10, coalesce((x->>'active')::boolean, true));
      end loop;
      if not exists (select 1 from sb_hints where kind = 'general' and active) then perform nbq_err('invalid', 'config:hints:general'); end if;
    end if;
    part := 'starters';
    if c ? 'starters' then
      delete from sb_starters;
      for k in select jsonb_object_keys(c->'starters') loop
        if k not in ('court','lost') then perform nbq_err('invalid', 'config:starters:' || k); end if;
        insert into sb_starters(kind, sort, text) select k, o::smallint, btrim(e) from jsonb_array_elements_text(c->'starters'->k) with ordinality t(e, o);
      end loop;
    end if;
    part := 'slots';
    if c ? 'slots' then
      delete from sb_slots;
      insert into sb_slots(slot, name, from_hour, to_hour, topic_ids)
      select (e->>'slot')::smallint, btrim(e->>'name'), (e->>'from')::smallint, (e->>'to')::smallint, array(select jsonb_array_elements_text(e->'topics')) from jsonb_array_elements(c->'slots') e;
      if (select count(*) from sb_slots) <> 4 then perform nbq_err('invalid', 'config:slots'); end if;
    end if;
    part := 'week';
    if c ? 'week' then
      delete from sb_week;
      insert into sb_week(dow, topic_id, alt_topic_id, auto_hot, note)
      select (e->>'dow')::smallint, nullif(e->>'topic_id', ''), nullif(e->>'alt_topic_id', ''), coalesce((e->>'auto_hot')::boolean, false), coalesce(e->>'note', '')
        from jsonb_array_elements(c->'week') e;
      if (select count(*) from sb_week) <> 7 then perform nbq_err('invalid', 'config:week'); end if;
    end if;
    part := 'specials';
    if c ? 'specials' then
      delete from sb_specials;
      insert into sb_specials(id, topic_id, trigger, starts_at, ends_at, city, active, note)
      select coalesce(nullif(e->>'id', '')::uuid, gen_random_uuid()), e->>'topic_id', coalesce(e->>'trigger', 'date'), (e->>'starts_at')::timestamptz, (e->>'ends_at')::timestamptz,
             nullif(e->>'city', ''), coalesce((e->>'active')::boolean, true), coalesce(e->>'note', '')
        from jsonb_array_elements(c->'specials') e;
    end if;
    -- 互相引用的检查（话题下线后，时段 / 周历 / 相似词还指着它就不行）
    part := 'refs';
    if exists (select 1 from sb_slots s, unnest(s.topic_ids) t where not exists (select 1 from sb_topics x where x.id = t and x.active and x.kind <> 'user')) then perform nbq_err('invalid', 'config:slots:topic'); end if;
    if exists (select 1 from sb_week w, unnest(array[w.topic_id, w.alt_topic_id]) t where t is not null and not exists (select 1 from sb_topics x where x.id = t and x.active and x.kind <> 'user')) then perform nbq_err('invalid', 'config:week:topic'); end if;
    if exists (select 1 from sb_specials s join sb_topics x on x.id = s.topic_id where s.active and s.trigger = 'date' and x.kind = 'user') then perform nbq_err('invalid', 'config:specials:topic'); end if;
  exception when data_exception or integrity_constraint_violation then
    perform nbq_err('invalid', 'config:' || part);
  end;
end $$;


update sb_settings set value = to_jsonb(300), updated_at = now() where key = 'post_max_len' and value = to_jsonb(60);

do $$
declare v sb_config_versions := sb_config_latest();
begin
  if v.version is not null and (v.config #>> '{settings,post_max_len}') = '60' then
    if v.version = 1 then
      update sb_config_versions set config = jsonb_set(config, '{settings,post_max_len}', '300') where version = 1;
    else
      insert into sb_config_versions(config, note) values (jsonb_set(v.config, '{settings,post_max_len}', '300'), '帖子字数上限 60 → 300');
    end if;
  end if;
  update sb_config_draft set config = jsonb_set(config, '{settings,post_max_len}', '300') where (config #>> '{settings,post_max_len}') = '60';
end $$;

insert into schema_migrations(version) values ('20261209_sb_post_len') on conflict do nothing;
