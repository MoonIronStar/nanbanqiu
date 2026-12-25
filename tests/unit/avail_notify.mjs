// 「留个时间」的提醒规则（Issue #1676；方案 §5）：哪些夜里顺延、哪些发出前作废、文字怎么写。规则在 server/notify/rules.mjs（纯函数）。
import path from 'path'; import { pathToFileURL } from 'url';
const DIR = process.argv.slice(2).find(a => !a.startsWith('--')) || process.cwd();
const R = await import(pathToFileURL(path.join(DIR, 'server/notify/rules.mjs')));
let pass = 0, fail = 0; const T = (n, a, b) => { const ok = JSON.stringify(a) === JSON.stringify(b); ok ? pass++ : fail++; if (!ok) console.log('FAIL', n, JSON.stringify(a), '≠', JSON.stringify(b)) };
const now = Date.parse('2026-12-26T12:00:00Z');   // 墨尔本 23:00（夏令时 UTC+11）
const n = kind => ({ kind, created_at: new Date(now).toISOString() }), user = { status: 'active' };
const game = o => ({ status: 'open', starts_at: new Date(now + 48 * 36e5).toISOString(), ...o });
const why = (kind, ctx) => R.staleReason(n(kind), { user, ...ctx }, now);
for (const k of ['avail_intro', 'avail_hit']) T(`${k} 不紧急`, R.priority(n(k), null, now), 2);
T('夜里顺延到当地 8 点', new Date(R.quietUntil(now)).toISOString(), '2026-12-26T21:00:00.000Z');
T('约好了是两人同意的结果：立刻发', R.priority(n('avail_game'), null, now), 0);
T('引荐还在：照发', why('avail_intro', { avail: { stale: false } }), null);
T('引荐结束 / 过期 / 本人已答：作废', why('avail_intro', { avail: { stale: true } }), 'intro_ended');
T('现成局还有空位：照发', why('avail_hit', { game: game(), spotsLeft: 1 }), null);
for (const [name, ctx] of [['没空位', { game: game(), spotsLeft: 0 }], ['不再招人', { game: game({ status: 'full' }), spotsLeft: 1 }], ['本人已申请', { game: game(), spotsLeft: 1, myStatus: 'pending' }], ['本人已加入', { game: game(), spotsLeft: 1, myStatus: 'approved' }]])
  T(`现成局不发：${name}`, why('avail_hit', ctx), 'full_or_joined');
T('现成局取消了不发', why('avail_hit', { game: game({ status: 'cancelled' }), spotsLeft: 1 }), 'cancelled');
T('现成局开打了不发', why('avail_hit', { game: game({ starts_at: new Date(now - 6e4).toISOString() }), spotsLeft: 1 }), 'started');
T('时段叫法和前台一致', [0, 1, 2, 3, 4].map(p => R.availWhen('2026-12-26', p)), ['周六清早', '周六上午', '周六下午', '周六傍晚', '周六晚上']);
const txt = (kind, ctx) => R.pushText(n(kind), { actorName: '阿明', ...ctx });
T('引荐文字：时间与水平', (({ title, body }) => [title, body])(txt('avail_intro', { avail: { when: '周六上午', utr: 5.5 } })), ['匹配到一位球友 · 周六上午', '阿明这个时间有空 · UTR 5.5']);
T('引荐文字里没有距离', /km|公里/.test(JSON.stringify(txt('avail_intro', { avail: { when: '周六上午' } }))), false);
for (const k of ['avail_intro', 'avail_hit']) T(`${k} 熄灭 / 关了提醒：排着队的不推`, why(k, { avail: { muted: true, stale: false }, ...(k === 'avail_hit' ? { game: game(), spotsLeft: 1 } : {}) }), 'avail_off');
const mailUser = { email: 'a@x.test', email_status: 'ok', email_prefs: { result: true } };
T('约好了：开了「申请结果」邮件的人推不到手机时补一封', R.emailPlan({ ...n('avail_game'), user_id: 'u', game_id: 'g' }, mailUser, game(), null, now)?.kind, 'result');
T('没开邮件的不发', R.emailPlan(n('avail_game'), { ...mailUser, email_prefs: {} }, game(), null, now), null);
T('引荐不发邮件', R.emailPlan(n('avail_intro'), mailUser, null, null, now), null);
T('约好了的邮件标题', /^已约好：/.test(R.emailSubject('result', [n('avail_game')], { game: game(), actorName: '阿明' })), true);
console.log(`avail_notify: ${pass} passed, ${fail} failed`); process.exit(fail ? 1 : 0);
