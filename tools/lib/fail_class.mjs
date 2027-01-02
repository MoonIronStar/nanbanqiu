// 测试失败按原因归类（复盘 12-24 §11 T7，台账 R041：本机测试代跑失败 19%，失败没有原因）。
//   偶发 = 首跑红、重跑绿（run_all 本机重跑 #1695 记在 note「偶发：…」；tests.yml 的重跑另有「偶发失败（重跑通过）」警告）
//   环境 = 失败输出命中环境特征（缺浏览器、连不上 / 超时、被拒 403 / 限流、资源耗尽……），不是代码问题
//   真红 = 其余失败：要修代码或测试
// 只记账、写注解，不改任何测试的通过与否，不跳过、不隔离测试。
//   node tools/lib/fail_class.mjs <报告目录>     打印一行 ::notice title=失败分类::…（各测试工作流的「结果注解」步骤调用）
import fs from 'node:fs'; import path from 'node:path'; import { fileURLToPath } from 'node:url';
export const ENV_SIGNS = [
  /浏览器启动不了|Executable doesn't exist|找不到 playwright|browserType\.launch/i,
  /\b(ECONNREFUSED|ECONNRESET|ETIMEDOUT|ENOTFOUND|EAI_AGAIN|EHOSTUNREACH)\b|socket hang up|net::ERR_[A-Z_]+/,
  /\b(HTTP|status|状态码)\s*:?\s*(403|429|502|503|504)\b|\b(403 Forbidden|429 Too Many Requests|502 Bad Gateway|503 Service Unavailable|504 Gateway Time-?out)\b|rate limit/i,
  /\b(ENFILE|EMFILE|ENOSPC)\b|Too many open files|资源耗尽|环境不满足/,
  /连不上(预览站|数据库)|could not connect to server|the database system is starting up/i,
];
const ASSERT = /^\s*(FAIL|PASS|ok|not ok)\b/;   // 断言名一行（「FAIL 网络断开时提示 ECONNREFUSED」）说的是测什么，不是环境——同 tests/lib/env_error.mjs envIn
const textOf = r => [...(r.why || []), ...(r.fails || []).filter(l => !ASSERT.test(l)), r.env || ''].join('\n');
export const envSign = text => { for (const re of ENV_SIGNS) { const m = re.exec(String(text)); if (m) return m[0] } return '' };
export function classify(r, log = '') {
  if (r.ok) return /^偶发/.test(r.note || '') ? 'flaky' : null;
  if (r.env) return 'env';
  return envSign(textOf(r) + '\n' + String(log).split('\n').filter(l => !ASSERT.test(l)).join('\n')) ? 'env' : 'real';
}
export function summarize(results, logOf = () => '') {
  const s = { env: [], flaky: [], real: [] };
  for (const r of results || []) { const c = classify(r, logOf(r)); if (c) s[c].push(r.id) }
  return s;
}
export const noticeLine = s => `环境 ${s.env.length} · 偶发 ${s.flaky.length} · 真红 ${s.real.length}` + [['环境', s.env], ['偶发', s.flaky], ['真红', s.real]].filter(([, a]) => a.length).map(([k, a]) => `｜${k}：${a.slice(0, 10).join('、')}`).join('');
// 周报用：从注解里读回三类次数（title「失败分类」的 notice）
export const parseNotice = msg => { const m = /环境 (\d+) · 偶发 (\d+) · 真红 (\d+)/.exec(String(msg)); return m ? { env: +m[1], flaky: +m[2], real: +m[3] } : null };
if (process.argv[1] && fs.realpathSync(path.resolve(process.argv[1])) === fs.realpathSync(fileURLToPath(import.meta.url))) {
  const R = process.argv[2]; let rs = [];
  try { rs = JSON.parse(fs.readFileSync(path.join(R, 'results.json'), 'utf8')).results } catch { process.exit(0) }   // 没有报告：前面的步骤已经报「测试没跑起来」
  const logOf = r => { try { return fs.readFileSync(path.join(R, 'logs', r.id.replace(/\//g, '__') + '.log'), 'utf8').split('\n').slice(-40).join('\n') } catch { return '' } };
  const s = summarize(rs, logOf);
  if (s.env.length + s.flaky.length + s.real.length) console.log('::notice title=失败分类::' + noticeLine(s).replace(/%/g, '%25').replace(/\r?\n/g, ' '));
}
