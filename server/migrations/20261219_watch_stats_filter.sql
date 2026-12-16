-- 一月看球 #13b（#1006，ADR 0028）：场边后台统计不把看球帖算进去（场边读取 scene is null 过滤的最后一块）。可重复运行，只重定义 6 个统计函数
--   （内容 = 上一版 + 只数 scene is null 的帖子；sb_stat_topics 不用改：看球帖没有话题，本来就不进 topic_id is not null 的统计）。
-- 回退：把这 6 个函数换回上一版（20261208_sb_forever 及更早迁移里的定义）；数据不用动。
create or replace function sb_stat_kpis(p_city text, p_from timestamptz, p_to timestamptz)
returns table(posts bigint, posters bigint, balls bigint, replies bigint, with_photo numeric, views bigint) language sql stable security definer set search_path = public as $$
  with p as (select * from sb_posts where scene is null and (p_city is null or city = p_city) and publish_at >= p_from and publish_at < p_to and deleted_at is null)
  select count(*), count(distinct user_id),
         (select count(*) from sb_balls b join p on p.id = b.post_id),
         (select count(*) from sb_replies r join p on p.id = r.post_id where r.deleted_at is null),
         round(avg((photo_count > 0)::int), 4), coalesce(sum(views), 0)
  from p
$$;

create or replace function sb_stat_courts(p_city text, p_from timestamptz, p_to timestamptz)
returns table(venue_id uuid, name text, posts bigint, views bigint, interactions bigint) language sql stable security definer set search_path = public as $$
  select v.id, v.name, count(*), sum(p.views), sum(p.balls + p.replies)
    from sb_posts p join venues v on v.id = p.venue_id
   where p.scene is null and (p_city is null or p.city = p_city) and p.publish_at >= p_from and p.publish_at < p_to and p.deleted_at is null
   group by v.id, v.name order by 3 desc
$$;

create or replace function sb_stat_top_posts(p_city text, p_from timestamptz, p_to timestamptz, p_limit int default 20)
returns table(post_id uuid, body text, topic_id text, venue text, author text, has_photo boolean, views int, balls int, replies int, shares int, still_public boolean, status text)
language sql stable security definer set search_path = public as $$
  select p.id, p.body, p.topic_id, v.short_name, u.nickname, p.photo_count > 0, p.views, p.balls, p.replies, p.shares,
         p.forever or now() < p.publish_at + interval '24 hours', p.status
    from sb_posts p join users u on u.id = p.user_id left join venues v on v.id = p.venue_id
   where p.scene is null and (p_city is null or p.city = p_city) and p.publish_at >= p_from and p.publish_at < p_to and p.deleted_at is null
   order by p.views desc, p.balls desc limit greatest(1, least(p_limit, 100))
$$;

create or replace function sb_stat_heat(p_city text, p_from timestamptz, p_to timestamptz)
returns table(dow int, hour int, posts bigint) language sql stable security definer set search_path = public as $$
  select extract(isodow from p.publish_at at time zone c.tz)::int, extract(hour from p.publish_at at time zone c.tz)::int, count(*)
    from sb_posts p join cities c on c.key = p.city
   where p.scene is null and (p_city is null or p.city = p_city) and p.publish_at >= p_from and p.publish_at < p_to and p.deleted_at is null
   group by 1, 2 order by 1, 2
$$;

create or replace function sb_stat_choices(p_city text, p_from timestamptz, p_to timestamptz)
returns table(posts bigint, with_topic numeric, with_venue numeric, with_photo numeric, later numeric, replies_closed numeric) language sql stable security definer set search_path = public as $$
  select count(*), round(avg((topic_id is not null)::int), 4), round(avg((venue_id is not null)::int), 4), round(avg((photo_count > 0)::int), 4),
         round(avg((publish_at > created_at + interval '30 minutes')::int), 4), round(avg((not replies_open)::int), 4)
    from sb_posts where scene is null and (p_city is null or city = p_city) and created_at >= p_from and created_at < p_to
$$;

create or replace function sb_stat_negative(p_city text, p_from timestamptz, p_to timestamptz)
returns table(hides bigint, hide_topic bigint, hide_user bigint, hide_far bigint, reports bigint, deleted bigint, photos_blurred bigint) language sql stable security definer set search_path = public as $$
  select (select count(*) from sb_hides h join sb_posts p on p.id = h.post_id where p.scene is null and (p_city is null or p.city = p_city) and h.created_at >= p_from and h.created_at < p_to),
         (select count(*) from sb_hides h join sb_posts p on p.id = h.post_id where p.scene is null and (p_city is null or p.city = p_city) and h.reason = 'topic' and h.created_at >= p_from and h.created_at < p_to),
         (select count(*) from sb_hides h join sb_posts p on p.id = h.post_id where p.scene is null and (p_city is null or p.city = p_city) and h.reason = 'user' and h.created_at >= p_from and h.created_at < p_to),
         (select count(*) from sb_hides h join sb_posts p on p.id = h.post_id where p.scene is null and (p_city is null or p.city = p_city) and h.reason = 'far' and h.created_at >= p_from and h.created_at < p_to),
         (select count(*) from reports r where r.target_type in ('sb_post','sb_reply') and r.created_at >= p_from and r.created_at < p_to
             and exists (select 1 from sb_posts p where p.scene is null and (p_city is null or p.city = p_city) and (p.id::text = r.target_id or exists (select 1 from sb_replies x where x.id::text = r.target_id and x.post_id = p.id)))),
         (select count(*) from sb_posts p where p.scene is null and (p_city is null or p.city = p_city) and p.deleted_at >= p_from and p.deleted_at < p_to),
         (select count(*) from sb_photos f join sb_posts p on p.id = f.post_id where p.scene is null and (p_city is null or p.city = p_city) and f.review = 'blurred')
$$;

insert into schema_migrations(version) values ('20261219_watch_stats_filter') on conflict do nothing;
