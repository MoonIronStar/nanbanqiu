// 场边话题新版（迁移 20261202_sb_topics_v2）的写法规矩：话题名 2–10 字、提问 ≤14、简介 ≤24、开头句 3 句 ≤14；
// 不用感叹号 / 波浪号 / 省略号 / 语气词、不用网络腔和英文缩写；周历 / 时段 / 相似词指向的话题都在、都启用；编号和现有话题一致。
import fs from 'fs'; import path from 'path'; import { fileURLToPath } from 'url';
const DIR = process.argv[2] || path.join(path.dirname(fileURLToPath(import.meta.url)), '../..');
let pass = 0, fail = 0; const T = (n, ok, d) => { if (ok) pass++; else { fail++; console.log('  ❌ ' + n, d === undefined ? '' : JSON.stringify(d)); } };
const sql = fs.readFileSync(path.join(DIR, 'server/migrations/20261202_sb_topics_v2.sql'), 'utf8');
const m = /\$cfg\$([\s\S]*?)\$cfg\$/.exec(sql); T('迁移里有配置 JSON', !!m);
const c = JSON.parse(m[1].replaceAll('‹', '"')); const n = s => [...s].length; const ids = c.topics.map(t => t.id);
T('26 个话题、编号不重复', c.topics.length === 26 && new Set(ids).size === 26, ids.length);
T('原有 12 个编号都还在（旧帖不丢）', ['ootd','brain','dopa','pet','trip','gear','spot','good','sunset','love','ao','rain'].every(x => ids.includes(x)));
const bad = []; const ban = /[！!~～啦哦嘛…]|宝藏|神仙|爽|绝了|封神|yyds|OOTD|\bAO\b/i;
for (const t of c.topics) {
  const p = [];
  if (n(t.title) < 2 || n(t.title) > 10) p.push('话题名');
  if (n(t.ask) > 14 || !/[？]$/.test(t.ask)) p.push('提问');
  if (n(t.intro) > 24 || !t.intro) p.push('简介');
  if (t.starters.length !== 3 || t.starters.some(s => n(s) > 14 || !s)) p.push('开头句');
  if (ban.test([t.title, t.ask, t.intro, ...t.starters].join(''))) p.push('禁用词');
  if (p.length) bad.push(t.id + ':' + p.join('/'));
}
T('每个话题的长度 / 标点 / 用词都合规', bad.length === 0, bad);
const act = new Set(c.topics.filter(t => t.active).map(t => t.id));
const refs = [...c.week.flatMap(w => [w.topic_id, w.alt_topic_id]), ...c.slots.flatMap(s => s.topics)].filter(Boolean);
T('周历 / 时段指向的话题都在、都启用', refs.every(x => act.has(x)), refs.filter(x => !act.has(x)));
T('周历 7 天、时段 4 个', c.week.length === 7 && c.slots.length === 4);
T('相似词指向的话题都在、词不重复', c.alias.every(a => ids.includes(a[1])) && new Set(c.alias.map(a => a[0])).size === c.alias.length);
T('澳网和春节的特别安排：启用、日期在话题时间内', ['ao','cny'].every(id => { const s = c.specials.find(x => x.topic_id === id), t = c.topics.find(x => x.id === id); return s && s.active && t.active && t.kind === 'limited' && new Date(s.starts_at) >= new Date(t.starts_at.replace(' ', 'T').replace('+11', '+11:00')) - 864e5; }));
T('迁移可重复执行（已有就跳过）并登记自己', /if exists \(select 1 from sb_topics where id = 'spot' and title = '好球场推荐'\) then return/.test(sql) && /insert into schema_migrations\(version\) values \('20261202_sb_topics_v2'\)/.test(sql));
console.log(`sb_topics_v2: ${pass} passed, ${fail} failed`); process.exit(fail ? 1 : 0);
