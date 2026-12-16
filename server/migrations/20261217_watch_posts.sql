-- 一月看球 #13（#1006，ADR 0028）：发帖函数 api_watch_post。可重复运行，纯新增（不改旧函数、不改表）。
--   · 看球帖 = sb_posts（scene='ao27'、forever、城市 melb、无话题）+ watch_post 扩展行；标题即正文，限 60 字；回复沿用场边 api_sb_reply
--   · 开关：off_ao（整页）、off_ao_social（发帖回复）服务端都拦（watch_off）；约看（meet）第三批才做，现在带 meet 一律 invalid
--   · 禁链接（同场边正则）；「转票 / 出票 / 加价 / 收票」词拦截（watch_ticket_trade：走官方转售，维州反黄牛 + 门票条款）
--   · 限频：每小时 5 条、每天 20 条（watch_post_limit，与场边 sb_post 分开计）；球员 / 场次键必须在最新已发布配置里（watch_bad_key）
-- 回退：关 off_ao_social；函数可 drop。
create or replace function api_watch_post(p jsonb) returns jsonb language plpgsql security definer set search_path = public as $$
declare u uuid := nbq_sb_gate(); b text; pk text; sk text; doc jsonb; pid uuid; pub timestamptz;
begin
  perform watch_gate(true);
  if jsonb_typeof(p) is distinct from 'object' or (p ? 'meet' and jsonb_typeof(p -> 'meet') <> 'null') then perform nbq_err('invalid'); end if;
  if jsonb_typeof(p -> 'text') is distinct from 'string' then perform nbq_err('invalid', 'text'); end if;
  b := btrim(p ->> 'text'); pk := nullif(p ->> 'player', ''); sk := nullif(p ->> 'session', '');
  if char_length(b) not between 1 and 60 then perform nbq_err('invalid', 'text'); end if;
  if b ~* '(https?://|www\.|[a-z0-9-]+\.(com|net|org|au|cn|io|me|co)(\M|/))' then perform nbq_err('message_link'); end if;
  if b ~ '(转票|出票|加价|收票|转让.{0,3}票|票.{0,3}转让)' then perform nbq_err('watch_ticket_trade'); end if;
  doc := watch_doc('ao27');
  if pk is not null and not exists (select 1 from jsonb_array_elements(coalesce(doc -> 'players', '[]')) x where x ->> 'key' = pk) then perform nbq_err('watch_bad_key', 'player'); end if;
  if sk is not null and not exists (select 1 from jsonb_array_elements(coalesce(doc -> 'sessions', '[]')) x where x ->> 'key' = sk) then perform nbq_err('watch_bad_key', 'session'); end if;
  perform nbq_rate(u::text, 'watch_post');
  insert into sb_posts(user_id, city, body, forever, scene) values (u, 'melb', b, true, 'ao27') returning id, publish_at into pid, pub;
  insert into watch_post(post_id, event_id, player_key, session_key) values (pid, 'ao27', pk, sk);
  return jsonb_build_object('id', pid, 'publish_at', pub, 'player', pk, 'session', sk);
end $$;

insert into rate_rules(rule, grp, win, max_hits, per_key, code, note) values
 ('watch_post_hour', 'watch_post', '1 hour',   5, false, 'watch_post_limit', '看球：发帖每小时 5 条'),
 ('watch_post_day',  'watch_post', '24 hours', 20, false, 'watch_post_limit', '看球：发帖每天 20 条')
on conflict (rule) do nothing;

revoke execute on function api_watch_post(jsonb) from public, anon, authenticated, nbq_viewer, nbq_admin;
grant execute on function api_watch_post(jsonb) to nbq_user, nbq_service;
insert into schema_migrations(version) values ('20261217_watch_posts') on conflict do nothing;
