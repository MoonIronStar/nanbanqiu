// 南伴球 · 通知发送的运行入口（5g-3 第 4 步）。Cloudflare 定时 Worker（worker/notify.mjs）每分钟调用一次；本地 / 测试也能直接调。
//   一次调用 = 几轮 dispatch（每轮隔 15 秒，推送最多晚 15 秒）+ 一次 flushEmail。以 nbq_api 连库，sender 里 set local role nbq_service。
//   没配的渠道直接跳过：没有数据库连接 → 全跳；没有 VAPID → 不推送；没有 RESEND_KEY → 不发邮件（通知留在队列里，配好后自动补发）。
//   环境变量 / 密钥：DB_URL（或 HYPERDRIVE）· VAPID_PUBLIC · VAPID_PRIVATE · VAPID_SUBJECT · RESEND_KEY · MAIL_FROM · BASE_URL · DIGEST_ENABLED（=1 才跑每日海报）· DIGEST_CITIES · MONITOR_MAIL（=1 才给超级管理员发报警邮件，默认关）· NBQ_PUSH_DAILY_CAP（主动类推送每人每天上限，不配 = 不限） · AO_PLAYER_PUSH（=1 才写看球关注球员上场提醒）
import { connectFromEnv } from '../api/connect.mjs';
import { dispatch, flushEmail, aoPlayerNotify } from './sender.mjs';
import { webPush } from './webpush.mjs';
import { resend } from './resend.mjs';
import { CANONICAL_ORIGIN } from '../site_route.mjs';
import { runDigest, r2Store } from './digest.mjs';
import { mailAlerts } from '../ops/monitor.mjs';

const sleep = ms => new Promise(r => setTimeout(r, ms));
// 日志里的出错原因：数据库报错（5 位代码，如 42501）带上原文（「permission denied for table x」这类，不含地址和密码）；连不上之类只记代码，避免把地址写进日志
export const errWhy = e => !e ? 'unknown' : /^[0-9A-Z]{5}$/.test(String(e.code || '')) ? `${e.code} ${String(e.message || '').slice(0, 160)}` : (e.code || e.name || 'error');

export async function runNotify(env, { connect = connectFromEnv(env), fetch: f = fetch, passes = 4, gapMs = 15000, log = console, now = () => Date.now() } = {}) {
  const out = { passes: 0, delivered: 0, deferred: 0, stale: 0, merged: 0, emailQueued: 0, errors: 0, retried: 0, sent: 0, skipped: 0, failed: 0 };
  if (!connect) return { ...out, skipped_all: 'db_not_configured' };
  const pool = { connect: async () => { const c = await connect(); c.release = () => c.end().catch(() => { }); return c } };
  let push = null, mail = null;
  if (env.VAPID_PUBLIC && env.VAPID_PRIVATE) push = webPush({ publicKey: env.VAPID_PUBLIC, privateKey: env.VAPID_PRIVATE, subject: env.VAPID_SUBJECT || 'mailto:hello@nanbanqiu.app', fetch: f });
  if (env.RESEND_KEY) { mail = resend({ apiKey: env.RESEND_KEY, from: env.MAIL_FROM || '南伴球 <notify@nanbanqiu.app>' }); }
  if (!push && !mail) return { ...out, skipped_all: 'push_and_mail_not_configured' };
  if (env.AO_PLAYER_PUSH === '1') try { out.aoPlayer = await aoPlayerNotify(pool, { now: now() }) } catch (e) { log.error?.('ao_player_error', errWhy(e)) }   // 看球（E4）关注球员上场推送：变量 AO_PLAYER_PUSH=1 才写通知（notify-worker/wrangler.jsonc，正式默认不开）
  if (push) for (let i = 0; i < passes; i++) {
    if (i) await sleep(gapMs);
    try { const s = await dispatch(pool, { push, now: now(), version: env.NBQ_VERSION, proactiveCap: Number(env.NBQ_PUSH_DAILY_CAP) || 0 }); out.passes++; for (const k of ['delivered', 'deferred', 'stale', 'merged', 'emailQueued', 'errors', 'retried']) out[k] += s[k] || 0 }
    catch (e) { log.error?.('dispatch_error', errWhy(e)); break }          // 下一分钟再来；细节不外露
  }
  if (mail) try { const s = await flushEmail(pool, { mail, now: now(), baseUrl: env.BASE_URL || CANONICAL_ORIGIN }); for (const k of ['sent', 'skipped', 'failed']) out[k] += s[k] || 0 }
  catch (e) { log.error?.('email_error', errWhy(e)) }
  if (mail && env.MONITOR_MAIL === '1') try { out.monitor = await mailAlerts(pool, { mail, now: now(), baseUrl: env.BASE_URL || CANONICAL_ORIGIN }) } catch (e) { log.error?.('monitor_mail_error', errWhy(e)) }
  if (env.DIGEST_ENABLED === '1') try { const s = await runDigest(pool, { now: now(), mail, env, log, store: env.DIGESTS ? r2Store(env.DIGESTS) : null }); out.digest = s } catch (e) { log.error?.('digest_error', errWhy(e)) }   // 每日球局海报（ADR 0018）：9:00 冻结快照 + 9:45 提醒；默认关
  return out;
}
