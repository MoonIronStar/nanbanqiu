// 动物头像缩减迁移（20261129_avatar_animal_trim）在真实数据库上：只清掉 5 种下线动物，其余不动；可重复执行。
import fs from 'fs'; import path from 'path';
import { adminKit } from './admin_kit.mjs';
const K = await adminKit('avatar_animal_trim'), { T, one, q, user, su, dir } = K;
try {
  const REMOVED = ['turtle', 'hedgehog', 'roo', 'swallow', 'bee'], KEEP = ['cat', 'ant', 'koala'];
  const rows = {};
  for (const k of [...REMOVED, ...KEEP]) { const u = await user('球友' + k); await q(`update users set avatar_kind='animal', avatar_animal=$2, avatar_color='red', seal_roll=3, card_theme='clay' where id=$1`, [u.id, k]); rows[k] = u.id }
  const stale = await user('字母残留'); await q(`update users set avatar_kind='letter', avatar_animal='turtle' where id=$1`, [stale.id]);   // 字母头像但残留旧动物值
  const mig = fs.readFileSync(path.join(dir, 'server/migrations/20261129_avatar_animal_trim.sql'), 'utf8');
  for (let round = 1; round <= 2; round++) {   // 跑两遍：可重复运行
    await q(mig);
    for (const k of REMOVED) { const r = await one(`select avatar_kind, avatar_animal, avatar_color, seal_roll, card_theme from users where id=$1`, [rows[k]]);
      T(`第 ${round} 遍：${k} → 字母头像，印色 / 印型 / 主题不动`, r.avatar_kind === 'letter' && r.avatar_animal === null && r.avatar_color === 'red' && r.seal_roll === 3 && r.card_theme === 'clay', r) }
    for (const k of KEEP) { const r = await one(`select avatar_kind, avatar_animal from users where id=$1`, [rows[k]]); T(`第 ${round} 遍：${k} 原样保留`, r.avatar_kind === 'animal' && r.avatar_animal === k, r) }
    T(`第 ${round} 遍：字母头像上残留的旧动物值也清掉`, (await one(`select avatar_animal from users where id=$1`, [stale.id])).avatar_animal === null);
  }
  T('迁移登记在 schema_migrations 且只有一行', (await one(`select count(*)::int n from schema_migrations where version='20261129_avatar_animal_trim'`)).n === 1);
  await K.done();
} catch (e) { await K.done(e) }
