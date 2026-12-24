-- 「留个时间」（Issue #1676）第 7 步：改了球场就清掉「场地两人商量着定」这句占位说明。只加函数和触发器、顺手处理已有数据；可重复执行。
--   前台靠这句话把场名显示成「场地待定」（建局时填的是两人中点附近的场，不代表订到了）。
--   撤销：drop trigger trg_avail_venue_set on games; drop function nbq_avail_venue_set();

create or replace function nbq_avail_venue_set() returns trigger language plpgsql set search_path = public as $$
begin
  if new.venue_id is distinct from old.venue_id and new.note = '场地两人商量着定' then new.note := null; end if;
  return new;
end $$;

drop trigger if exists trg_avail_venue_set on games;
create trigger trg_avail_venue_set before update of venue_id on games for each row execute function nbq_avail_venue_set();

-- 已经改过球场、说明还停在占位话上的局
update games g set note = null
 where g.note = '场地两人商量着定'
   and exists (select 1 from game_changes c where c.game_id = g.id and c.fields ? 'venue_id');

insert into schema_migrations(version) values ('20270207_avail_venue_tbd') on conflict do nothing;
