// L 档 · 后台小改轻流程（提案 #2161，共同所有者 MDD1102 12-31 同意）：判定一个 PR 能不能走轻流程。
//   能走 → tests 的浏览器测试只跑名字含 admin 的那些（1 台机器）；描述里「截图：」+ 图片可以代替「前台改动：真机在预览站看过画面」的勾。
//   判定只看改动文件和 diff，不看作者自报；CI 用 main 上的这份（tests.yml scope、pr-checklist 都从 main / base 取），PR 改不了自己的判定。
//   任何一条不满足 → 完整流程（宁可多跑不漏测）。
// 用法：node tools/lib/admin_lite.mjs <文件列表.json|.ndjson>（gh api pulls/N/files 的输出）→ 打印 {ok, why}；--gh 再写 admin=1|0 到 $GITHUB_OUTPUT
import { readFileSync, appendFileSync, realpathSync } from 'fs'; import { fileURLToPath } from 'url';
export const LITE_MAX = 50;   // src/ 下增删行合计上限
export const LITE_ALLOW = /^(src\/admin\/(script|style)\/[^/]+\.(js|css)|tests\/unit\/admin_[^/]+\.mjs|tests\/admin\/[^/]+\.js|tests\/e2e\/admin_ops\.mjs)$/;
// 真登录与真模式、管理员与日志（权限）、内部账号：碰到就回完整流程
export const LITE_DENY_FILE = /^src\/admin\/script\/(0290|0330|0366)-/;
// src/ 改动行里出现登录 / 权限 / 令牌 / 推送 / 名单导出 / 开关：回完整流程
export const LITE_DENY_WORD = /perm|login|toLogin|token|password|secret|cookie|localStorage|sessionStorage|webpush|push_|推送|with_ids|exportids|名单|NBQ_[A-Z0-9_]+|admApi\(\s*['"](POST|PUT|PATCH|DELETE)/i;
const changed = patch => String(patch || '').split('\n').filter(l => /^[+-]/.test(l) && !/^(\+\+\+|---)/.test(l)).map(l => l.slice(1));
export function adminLite(files) {
  const fl = (files || []).filter(Boolean);
  if (!fl.length) return { ok: false, why: '查不到改动文件' };
  let n = 0;
  for (const f of fl) {
    const name = f.filename || '';
    for (const p of [name, f.previous_filename].filter(Boolean)) {
      if (!LITE_ALLOW.test(p)) return { ok: false, why: `${p} 不在后台白名单里` };
      if (LITE_DENY_FILE.test(p)) return { ok: false, why: `${p} 涉及登录 / 权限 / 内部账号` };
    }
    if (f.status === 'removed') return { ok: false, why: `${name} 被删除` };
    if (!/^src\//.test(name)) continue;
    if (!f.patch) return { ok: false, why: `${name} 没有 diff（过大或二进制）` };
    const lines = changed(f.patch), hit = lines.find(l => LITE_DENY_WORD.test(l));
    if (hit) return { ok: false, why: `${name} 的改动行碰到登录 / 权限 / 推送 / 开关类关键词：${hit.trim().slice(0, 60)}` };
    n += lines.filter(l => l.trim()).length;
  }
  if (n > LITE_MAX) return { ok: false, why: `src/ 改动 ${n} 行，超过 ${LITE_MAX}` };
  return { ok: true, why: `只改后台页面 / 后台测试，src/ 改动 ${n} 行` };
}
// 描述里「截图：」一行带图片（Markdown 图片、<img>、或 png/jpg/webp / GitHub 附件链接）
export const shotLine = b => { const m = /^[ \t>*-]*截图\s*[:：][ \t]*(.+)$/m.exec(b || ''); return !!m && /!\[[^\]]*\]\(\S+\)|<img\s[^>]*src=|https:\/\/\S+\.(png|jpe?g|webp)\b|https:\/\/github\.com\/user-attachments\/\S+/i.test(m[1]); };
const parse = t => { t = String(t || '').trim(); if (!t) return []; if (t.startsWith('[')) return JSON.parse(t); return t.split('\n').filter(l => l.trim()).flatMap(l => { const v = JSON.parse(l); return Array.isArray(v) ? v : [v] }) };
if (process.argv[1] && realpathSync(process.argv[1]) === realpathSync(fileURLToPath(import.meta.url))) {
  let r; try { r = adminLite(parse(readFileSync(process.argv[2], 'utf8'))) } catch (e) { r = { ok: false, why: '读不了文件列表：' + String(e.message).slice(0, 80) } }
  console.log(JSON.stringify(r));
  if (process.argv.includes('--gh') && process.env.GITHUB_OUTPUT) appendFileSync(process.env.GITHUB_OUTPUT, `admin=${r.ok ? 1 : 0}\n`);
}
