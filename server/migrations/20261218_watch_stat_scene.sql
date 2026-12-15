-- 一月看球 #13b（#1006，ADR 0028）：后台场边统计七个函数只算场边帖（scene is null），看球帖（scene='ao27'）不再混进场边数据页。
--   可重复运行，只重定义函数（create or replace 保留原授权）；返回列、参数、其余口径一字不动。
--   · top_posts 沿用 12-09「长期帖算仍公开」那版；negative 里的「举报」原先 p_city 为空时不看帖子，现在一律要求是场边帖
-- 回退：重新执行 20261209_sb_forever_feed 与 schema.sql 里原先那七个函数。
create or replace function sb_stat_kpis(p_city text, p_from timestamptz, p_to timestamptz)
returns table(posts bigint, posters bigint, balls bigint, replies bigint, with_photo numeric, views bigint) language sql stable security definer set search_path = public as $$
  with p as (select * from sb_posts where (p_city is null or city = p_city) and publish_at >= p_from and publish_at < p_to and deleted_at is null and scene is null)
  select count(*), count(distinct user_id),
         (select count(*) from sb_balls b join p on p.id = b.post_id),
         (select count(*) from sb_replies r join p on p.id = r.post_id where r.deleted_at is null),
         round(avg((photo_count > 0)::int), 4), coalesce(sum(views), 0)
  from p
$$;
create or replace function sb_stat_topics(p_city text, p_from timestamptz, p_to timestamptz)
returns table(topic_id text, title text, kind text, posts bigint, people bigint, balls bigint, replies bigint, views bigint, prev_posts bigint) language sql stable security definer set search_path = public as $$
  with cur as (select topic_id, count(*) posts, count(distinct user_id) people, sum(balls) balls, sum(replies) replies, sum(views) views
                 from sb_posts where topic_id is not null and (p_city is null or city = p_city) and publish_at >= p_from and publish_at < p_to and deleted_at is null and scene is null group by 1),
       prv as (select topic_id, count(*) posts from sb_posts where topic_id is not null and (p_city is null or city = p_city)
                 and publish_at >= p_from - (p_to - p_from) and publish_at < p_from and deleted_at is null and scene is null group by 1)
  select t.id, t.title, t.kind, coalesce(c.posts,0), coalesce(c.people,0), coalesce(c.balls,0), coalesce(c.replies,0), coalesce(c.views,0), coalesce(v.posts,0)
    from sb_topics t left join cur c on c.topic_id = t.id left join prv v on v.topic_id = t.id
   where t.merged_into is null and (c.posts is not null or t.active)
   order by coalesce(c.posts,0) desc, t.sort
$$;
create or replace function sb_stat_courts(p_city text, p_from timestamptz, p_to timestamptz)
returns table(venue_id uuid, name text, posts bigint, views bigint, interactions bigint) language sql stable security definer set search_path = public as $$
  select v.id, v.name, count(*), sum(p.views), sum(p.balls + p.replies)
    from sb_posts p join venues v on v.id = p.venue_id
   where (p_city is null or p.city = p_city) and p.publish_at >= p_from and p.publish_at < p_to and p.deleted_at is null and p.scene is null
   group by v.id, v.name order by 3 desc
$$;
create or replace function sb_stat_heat(p_city text, p_from timestamptz, p_to timestamptz)
returns table(dow int, hour int, posts bigint) language sql stable security definer set search_path = public as $$
  select extract(isodow from p.publish_at at time zone c.tz)::int, extract(hour from p.publish_at at time zone c.tz)::int, count(*)
    from sb_posts p join cities c on c.key = p.city
   where (p_city is null or p.city = p_city) and p.publish_at >= p_from and p.publish_at < p_to and p.deleted_at is null and p.scene is null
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
create or replace function sb_stat_top_posts(p_city text, p_from timestamptz, p_to timestamptz, p_limit int default 20)
returns table(post_id uuid, body text, topic_id text, venue text, author text, has_photo boolean, views int, balls int, replies int, shares int, still_public boolean, status text)
language sql stable security definer set search_path = public as $$
  select p.id, p.body, p.topic_id, v.short_name, u.nickname, p.photo_count > 0, p.views, p.balls, p.replies, p.shares,
         p.forever or now() < p.publish_at + interval '24 hours', p.status
    from sb_posts p join users u on u.id = p.user_id left join venues v on v.id = p.venue_id
   where (p_city is null or p.city = p_city) and p.publish_at >= p_from and p.publish_at < p_to and p.deleted_at is null and p.scene is null
   order by p.views desc, p.balls desc limit greatest(1, least(p_limit, 100))
$$;

insert into schema_migrations(version) values ('20261218_watch_stat_scene') on conflict do nothing;
