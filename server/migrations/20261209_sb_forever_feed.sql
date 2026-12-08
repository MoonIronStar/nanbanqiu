-- 场边长期帖（续 20261208_sb_forever，独立复核发现）：动态流不能靠逐行判权限扫完全部历史帖。
-- 接口只取「长期帖」或「最近 48 小时」两类；给前台角色读 forever 列，给长期帖单独建部分索引。
grant select (forever) on sb_posts to nbq_user;
create index if not exists sb_posts_forever on sb_posts (city, publish_at desc, id desc) where forever and status = 'visible' and deleted_at is null;

-- forever 只认 true（传别的值不再报库错误）
create or replace function api_sb_post(p jsonb) returns jsonb language plpgsql security definer set search_path = public as $$
declare u uuid := nbq_sb_gate(); b text := btrim(coalesce(p->>'body', '')); ph jsonb := coalesce(p->'photos', '[]'::jsonb);
        v uuid; ct text; tp text; isnew boolean := false; t sb_topics; fl int; pid uuid; pub timestamptz; i int; x jsonb; tone text := coalesce(p->>'tone', '');
begin
  -- 内容
  if char_length(b) > sb_setting('post_max_len') then perform nbq_err('invalid', 'body'); end if;
  if b ~* '(https?://|www\.|[a-z0-9-]+\.(com|net|org|au|cn|io|me|co)(\M|/))' then perform nbq_err('message_link'); end if;
  if jsonb_typeof(ph) <> 'array' or jsonb_array_length(ph) > 3 then perform nbq_err('invalid', 'photos'); end if;
  if b = '' and jsonb_array_length(ph) = 0 then perform nbq_err('invalid', 'body'); end if;
  for x in select * from jsonb_array_elements(ph) loop
    if coalesce(x->>'key', '') !~ ('^sb/' || u::text || '/[A-Za-z0-9_-]{8,64}\.(jpg|webp)$') then perform nbq_err('invalid', 'photos'); end if;
  end loop;
  if (select count(distinct e->>'key') from jsonb_array_elements(ph) e) <> jsonb_array_length(ph) then perform nbq_err('invalid', 'photos'); end if;
  if tone not in ('', 'warm', 'film', 'dawn') then perform nbq_err('invalid', 'tone'); end if;
  -- 球场和城市：带球场就用球场的城市
  if nullif(p->>'venue_id', '') is not null then
    begin v := (p->>'venue_id')::uuid; exception when others then perform nbq_err('invalid', 'venue'); end;
    select city into ct from venues where id = v and status = 'active';
    if ct is null then perform nbq_err('invalid', 'venue'); end if;
  end if;
  ct := coalesce(ct, nullif(p->>'city', ''), (select home_city from users where id = u), 'melb');
  if not exists (select 1 from cities where key = ct and status in ('beta','on')) then perform nbq_err('city_closed', ct); end if;
  -- 话题：选已有的（id）或输入名字
  if nullif(p->>'topic_id', '') is not null then tp := p->>'topic_id';
  elsif nullif(btrim(p->>'topic_title'), '') is not null then select r.topic_id, r.created into tp, isnew from sb_topic_resolve(p->>'topic_title', u, ct) r;
  end if;
  if tp is not null then
    select * into t from sb_topics where id = tp for update;
    while found and t.merged_into is not null loop select * into t from sb_topics where id = t.merged_into for update; end loop;
    if not found or (t.kind = 'user' and not t.active and t.created_by is distinct from u) then perform nbq_err('not_found', 'topic'); end if;
    if not t.active or (t.kind = 'limited' and not (now() >= t.starts_at and now() < t.ends_at)) then perform nbq_err('topic_ended'); end if;
    if t.city is not null and t.city <> ct then perform nbq_err('invalid', 'topic_city'); end if;
    update sb_topics set post_count = post_count + 1, sunk_at = null, updated_at = now() where id = t.id returning post_count into fl;   -- 行锁：同时发也不会重号
    tp := t.id;
  end if;
  perform nbq_rate(u::text, 'sb_post');
  pub := case when coalesce((p->>'later')::boolean, false) then now() + make_interval(hours => sb_setting('later_hours')) else now() end;
  insert into sb_posts(user_id, city, body, topic_id, floor, venue_id, photo_count, tone, replies_open, publish_at, forever)
  values (u, ct, b, tp, fl, v, jsonb_array_length(ph), tone, coalesce((p->>'replies_open')::boolean, true), pub, coalesce(p->>'forever' = 'true', false)) returning id into pid;
  i := 0;
  for x in select * from jsonb_array_elements(ph) loop
    insert into sb_photos(post_id, idx, storage_key, width, height) values (pid, i, x->>'key', nullif(x->>'w', '')::int, nullif(x->>'h', '')::int);
    i := i + 1;
  end loop;
  return jsonb_build_object('id', pid, 'topic_id', tp, 'floor', fl, 'new_topic', isnew, 'publish_at', pub);
end $$;

-- 后台「看得最多的帖子」：长期帖算仍公开
create or replace function sb_stat_top_posts(p_city text, p_from timestamptz, p_to timestamptz, p_limit int default 20)
returns table(post_id uuid, body text, topic_id text, venue text, author text, has_photo boolean, views int, balls int, replies int, shares int, still_public boolean, status text)
language sql stable security definer set search_path = public as $$
  select p.id, p.body, p.topic_id, v.short_name, u.nickname, p.photo_count > 0, p.views, p.balls, p.replies, p.shares,
         p.forever or now() < p.publish_at + interval '24 hours', p.status
    from sb_posts p join users u on u.id = p.user_id left join venues v on v.id = p.venue_id
   where (p_city is null or p.city = p_city) and p.publish_at >= p_from and p.publish_at < p_to and p.deleted_at is null
   order by p.views desc, p.balls desc limit greatest(1, least(p_limit, 100))
$$;

insert into schema_migrations(version) values ('20261209_sb_forever_feed') on conflict do nothing;
