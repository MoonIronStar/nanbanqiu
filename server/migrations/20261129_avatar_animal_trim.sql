-- 球员卡动物头像从 26 种缩减到 21 种：去掉 乌龟 turtle / 刺猬 hedgehog / 袋鼠 roo / 燕子 swallow / 蜜蜂 bee。可重复运行。
--   只做「数据」这一步：已选了这 5 种的用户回到字母头像（印色、印型、卡片主题都保留；他们之后可自己重新挑一只）。
--   不加 check 约束、不动表结构：avatar_animal 本来就是自由文字，动物清单只在前端（LA / LK）和后台（ANIMALS）各有一份，
--   前端遇到清单外的值本来就退回字母头像（0060-头像.js avContent），所以前端先合并 / 后合并、旧页面缓存都不会坏。
--   顺序：先在正式库跑本迁移，再合并前端（旧前端仍能显示字母；此刻若有人在旧页面挑了这 5 种，下一次跑本迁移或下次打开新前端时同样退回字母，无害）。
update users set avatar_kind = 'letter', avatar_animal = null
 where avatar_animal in ('turtle', 'hedgehog', 'roo', 'swallow', 'bee');
create table if not exists schema_migrations (version text primary key, applied_at timestamptz not null default now());
insert into schema_migrations(version) values ('20261129_avatar_animal_trim') on conflict do nothing;
