-- 20270191 俱乐部活动抓取补漏（方案 §12.5 第 3 项）：连续 3 次失败含 error 进队列；原有事实消失进队列；提醒带新旧事实；
--   排期带 had（原来有没有事实）和 retry（失败重试，脚本不把它算进心跳和过半告警）。可重复运行；只替换三个函数，不改表。
--   回退：只单独执行 20270151 里这三个函数的定义（别重跑整个文件，会把后来收窄过的 social_watchable 放宽回去）。
create or replace function svc_social_watch_due(p_limit int default 200) returns jsonb language sql stable security definer set search_path = public as $$
  select coalesce(jsonb_agg(jsonb_build_object('id', z.id, 'url', z.url, 'kind', z.kind, 'venue', z.name, 'hash', z.content_hash, 'had', z.facts <> '[]'::jsonb, 'retry', z.fail_count > 0) order by z.next_fetch_at nulls first, z.id), '[]'::jsonb)
    from (select x.id, x.url, x.kind, x.content_hash, x.facts, x.fail_count, x.next_fetch_at, v.name from venue_sources x join venues v on v.id = x.venue_id
           where social_watchable(x) and (x.next_fetch_at is null or x.next_fetch_at <= now())
           order by x.next_fetch_at nulls first, x.id limit least(greatest(coalesce(p_limit, 200), 1), 500)) z $$;

create or replace function social_watch_flag(x venue_sources, p_note text) returns void language plpgsql security definer set search_path = public as $$
declare ev jsonb := jsonb_build_object('kind', x.kind, 'url', x.url, 'note', left(p_note, 120)); now_facts jsonb;
begin
  -- x 是更新前的行：x.facts = 原来的事实，库里这行 = 现在的。不一样就两份都带上，审核时对照
  select facts into now_facts from venue_sources where id = x.id;
  if x.facts is distinct from now_facts then ev := ev || jsonb_build_object('old', x.facts, 'new', now_facts); end if;
  update venue_suggestions set evidence = ev, created_at = created_at
   where venue_id = x.venue_id and origin = 'machine' and op = 'flag' and status = 'pending' and evidence->>'url' = x.url;
  if not found then
    insert into venue_suggestions(venue_id, user_id, payload, origin, target, target_id, op, changes, evidence)
    values (x.venue_id, null, jsonb_build_object('v', 2), 'machine', 'venue', x.venue_id, 'flag', '{}'::jsonb, ev);
  end if;
end $$;

create or replace function svc_social_watch_report(p jsonb) returns jsonb language plpgsql security definer set search_path = public as $$
declare x venue_sources; st text; h text; f jsonb; ph text; dg text; changed boolean := false; n int;
begin
  if jsonb_typeof(p) is distinct from 'object' or coalesce(p->>'id', '') !~ '^[0-9a-f-]{36}$' then perform nbq_err('invalid', 'id'); end if;
  st := coalesce(p->>'status', ''); h := p->>'hash'; f := coalesce(p->'facts', '[]'::jsonb);
  if st not in ('ok', 'gone', 'blocked', 'error') then perform nbq_err('invalid', 'status'); end if;
  if h is not null and h !~ '^[0-9a-f]{64}$' then perform nbq_err('invalid', 'hash'); end if;
  if jsonb_typeof(f) <> 'array' then perform nbq_err('invalid', 'facts'); end if;
  if jsonb_array_length(f) > 40 or exists (select 1 from jsonb_array_elements(f) e where jsonb_typeof(e) <> 'string' or char_length(e #>> '{}') > 120) then
    perform nbq_err('invalid', 'facts'); end if;
  select * into x from venue_sources where id = (p->>'id')::uuid for update;
  if not found then perform nbq_err('not_found'); end if;
  if st <> 'ok' then
    update venue_sources set fetch_status = st, fail_count = fail_count + 1, next_fetch_at = now() + interval '1 day' where id = x.id returning fail_count into n;
    if n = 3 then perform social_watch_flag(x, case when st = 'error' then '连续 3 次抓取出错（超时或服务器错误），确认网址还在不在' else '连续 3 次打不开或不让抓，确认网址还在不在' end); end if;
    return jsonb_build_object('changed', false);
  end if;
  -- 读得出事实才比：页面改版成抽不出东西时保留旧指纹，不当成「内容变了」
  if jsonb_array_length(f) > 0 and h is not null then
    changed := x.content_hash is not null and x.content_hash <> h;
    update venue_sources set content_hash = h, facts = f, last_change_at = case when changed then now() else last_change_at end where id = x.id;
  end if;
  -- 原来读得出、现在一条都抽不到（停办 / 改版）：清掉 facts、保留指纹（下次不重复提醒；原文回来指纹一样就不算变化）。
  --   没带 facts 键（熔断时脚本会删掉）不算消失
  if p ? 'facts' and jsonb_array_length(f) = 0 and x.content_hash is not null and x.facts <> '[]'::jsonb then
    changed := true;
    update venue_sources set facts = f, last_change_at = now() where id = x.id;
  end if;
  update venue_sources set fetch_status = 'ok', fail_count = 0, last_seen_at = now(), next_fetch_at = now() + interval '6 days' where id = x.id;
  if changed then
    perform social_watch_flag(x, case when jsonb_array_length(f) = 0 then '页面上原来的活动信息读不到了（可能停办或改版）'
      else '页面有变化：' || (select string_agg(e, '；') from jsonb_array_elements_text(f) e) end);
    update venue_sessions set next_check_at = least(coalesce(next_check_at, mel_today()), mel_today())
     where venue_id = x.venue_id and status in ('active', 'paused', 'seasonal_off');
  end if;
  -- 座机补全：只收座机 / 1300 / 1800（手机号是个人信息，不存）；球场还没电话、这个号没提过才提一条，审核通过才写
  ph := btrim(coalesce(p->>'phone', ''));
  dg := regexp_replace(ph, '[^0-9+]', '', 'g');
  if ph ~ '^\+?[0-9 ()-]{6,20}$' and dg ~ '^((\+?61|0)[2378][0-9]{8}|1[38]00[0-9]{6})$'
     and exists (select 1 from venues v where v.id = x.venue_id and v.contact_phone is null)
     and not exists (select 1 from venue_suggestions g where g.venue_id = x.venue_id and regexp_replace(coalesce(g.changes->'contact_phone'->>'new', ''), '[^0-9+]', '', 'g') = dg) then
    insert into venue_suggestions(venue_id, user_id, payload, origin, target, target_id, op, changes, evidence)
    values (x.venue_id, null, jsonb_build_object('v', 2), 'machine', 'venue', x.venue_id, 'update',
            jsonb_build_object('contact_phone', jsonb_build_object('old', null, 'new', ph)),
            jsonb_build_object('kind', x.kind, 'url', x.url, 'note', '页面上读到的座机'));
  end if;
  return jsonb_build_object('changed', changed);
end $$;

insert into schema_migrations(version) values ('20270191_venue_social_gaps') on conflict do nothing;
