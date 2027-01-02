-- 20270217 俱乐部活动：Tennis Australia / ClubSpark 网址不能当发布依据（#1988）。平台拒绝自动访问、条款限制复制建库，
--   据搜索缓存起的草稿不能在后台一键「核对过，上线」。电话 / 邮件 / 实地来源和俱乐部 / 市政自己的网页照旧。
-- 例外（docs/design/ClubSocial_收尾方案.md 处置段）：核对人声明自己打开过原页 → 走六参 admin_social_verify，先写一条操作记录、只放行这一笔事务。
--   库里没有「来自缓存」的标记，所以不改表：每次核对都要重新声明。
-- 只改 social_source_ok：social_url_official 不动（补来源、20270193 / 20270194 的登记和核对仍照旧收这类网址）。
-- 可重复运行；不改已有数据。已上线的活动不会被下掉，下次「核对」时要换一条别的来源。
-- 回退：social_source_ok 换回 20270171 的定义；六参函数留着无害。
create or replace function social_source_ok(p uuid) returns boolean language sql stable security definer set search_path = public as $$
  select exists (select 1 from venue_sources x where x.id = p
    and (case when x.url is null then x.kind in ('phone', 'email', 'visit')
         else social_url_official(x.url) and (x.url !~* '^https?://([^/?#]*[.@])?(tennis\.com\.au|clubspark\.[a-z.]+)\.?(:[0-9]*)?([/?#]|$)'
           -- 声明 = 本事务里写下的那条操作记录（at 默认 now() = 事务开始时间）；上一次的声明不算
           or exists (select 1 from admin_audit_log a where a.at = now() and a.action = 'venue.review'
                       and a.detail->>'action' = 'social_seen_source' and a.detail->>'source' = x.id::text)) end))
$$;

create or replace function admin_social_verify(p_no bigint, p_status text, p_next date, p_rev int, p_force boolean, p_seen boolean) returns jsonb
language plpgsql security definer set search_path = public as $$
begin
  -- 先记声明（要 venue.review 权限），再走五参：版本、闸门、留痕都在那里；五参报错则这条记录一起回滚
  if coalesce(p_seen, false) and p_status = 'active' then
    perform nbq_admin_act('venue.review', s.venue_id::text, null, jsonb_build_object('action', 'social_seen_source', 'session', p_no, 'source', x.id, 'url', x.url))
      from venue_sessions s join venue_sources x on x.id = s.source_id where s.no = p_no;
  end if;
  return admin_social_verify(p_no, p_status, p_next, p_rev, p_force);
end $$;
revoke execute on function admin_social_verify(bigint, text, date, int, boolean, boolean) from public, anon, authenticated, nbq_user, nbq_service, nbq_viewer;
grant execute on function admin_social_verify(bigint, text, date, int, boolean, boolean) to nbq_admin;

insert into schema_migrations(version) values ('20270217_social_source_no_ta') on conflict do nothing;
