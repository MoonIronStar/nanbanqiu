// #52：拼进 HTML 的用户文字字段（昵称、备注、标题、正文……）要经过 esc()。
//   查法：src/ 里带 HTML 标签的行，`${…}` 里取了下面这些字段、又没有 esc() / encodeURIComponent() 的，必须在 ALLOW 里登记理由。
//   查不到：跨行模板里不带标签的行、先赋给变量再拼、嵌套反引号里的插值；那些靠 tests/frontend/xss.js 的投毒用例。
import fs from 'node:fs'; import path from 'node:path'; import { fileURLToPath } from 'node:url';
const DIR = process.argv[2] || path.join(path.dirname(fileURLToPath(import.meta.url)), '..', '..'), SRC = path.join(DIR, 'src');
let pass = 0, fail = 0; const T = (n, ok, x) => { ok ? pass++ : fail++; console.log((ok ? 'PASS ' : 'FAIL ') + n + (!ok && x !== undefined ? ' ' + JSON.stringify(x).slice(0, 700) : '')) };
const FIELD = /\.(nickname|host_nickname|nick|note|body|title|name|venue_name|short_name|last_initial|bio|text|msg|message|reason|court|suburb|address|label|caption|description|content)\b(?!\s*[(.?[])/;
const PICK = /\?\s*['"]/, RAW_ELSE = /:\s*\w+\.(nickname|note|body|title|name)/;   // ${a.note?'有':'无'} 只拿字段当条件
export const rawIn = line => !/<[a-z/]/i.test(line) ? [] : [...line.matchAll(/\$\{([^{}`]*)\}/g)].map(m => m[1])
  .filter(e => FIELD.test(e) && !/esc\(|encodeURIComponent\(/.test(e) && !(PICK.test(e) && !RAW_ELSE.test(e))).map(e => '${' + e + '}');

// [文件, 插值, 处数, 为什么不用 esc]
const ALLOW = [
  ["admin/script/0030-\u7b2c\u4e8c\u671f.js", "${s.name}", 2, "图表系列名，代码里写死"],
  ["admin/script/0220-\u7b2c\u4e94\u6279_5c.js", "${u.name}", 1, "后台记操作日志的文字，不拼进页面"],
  ["pwa/script/0220-\u7403\u5458\u8eab\u4efd.js", "${b.name}", 1, "内置常量（品牌 / 流程步骤 / 颜色 / 文案），不是用户输入"],
  ["pwa/script/0240-Sheets.js", "${b.name}", 1, "内置常量（品牌 / 流程步骤 / 颜色 / 文案），不是用户输入"],
  ["shared/script/0514-\u5fbd\u7ae0\u5899.js", "${b.name}", 1, "内置常量（徽章目录里的名字），不是用户输入"],
  ["pwa/script/0260-\u5206\u4eab\u7403\u5458\u5361.js", "${sbHL(s.name,q)}", 1, "函数返回值，函数内自己转义"],
  ["pwa/script/0261-NbqFlow.js", "${s.note}", 1, "内置常量（品牌 / 流程步骤 / 颜色 / 文案），不是用户输入"],
  ["pwa/script/0261-NbqFlow.js", "${s.title}", 1, "内置常量（品牌 / 流程步骤 / 颜色 / 文案），不是用户输入"],
  ["shared/script/0060-\u5934\u50cf.js", "${AV_INK[u.card_theme||'court']||AV_INK.court}", 1, "内置常量（品牌 / 流程步骤 / 颜色 / 文案），不是用户输入"],
  ["shared/script/0180-\u56fa\u5b9a\u7403\u5c40_\u53cc\u6253\u7f3a\u51e0\u4eba_\u5e38\u4e00\u8d77\u6253_\u5973\u751f\u5c40_\u65b0\u624b\u53cb\u597d.js", "${auSugg(a,d.suburb)}", 1, "函数返回值，函数内自己转义"],
  ["shared/script/0320-\u591a\u4eba\u7533\u8bf7.js", "${p.message?RQ_BTN.q(p.message):''}", 2, "接口文字已在 RQ_BTN.q 里 esc"],
  ["shared/script/0465-\u5206\u4eab\u6d6e\u5c42.js", "${c.label}", 1, "内置常量（品牌 / 流程步骤 / 颜色 / 文案），不是用户输入"],
  ["shared/script/0465-\u5206\u4eab\u6d6e\u5c42.js", "${cfg.title}", 1, "内置常量（品牌 / 流程步骤 / 颜色 / 文案），不是用户输入"],
  ["shared/script/0604-\u770b\u7403_\u5927\u5361.js", "${poll?poll.body:''}", 1, "函数返回值，函数内自己转义"],
  ["shared/script/0605-\u770b\u7403_\u7403\u5458.js", "${aoFollowBtn(k,p.name)}", 1, "函数返回值，函数内自己转义"],
  ["shared/side/0070-\u4e00\u4e2a_App_\u5b9e\u4f8b.js", "${cntTxt(L.length,courtKey(S.court))}", 1, "函数返回值，函数内自己转义"],
  ["shared/side/0070-\u4e00\u4e2a_App_\u5b9e\u4f8b.js", "${pgHTML(courtKey(S.court))}", 1, "函数返回值，函数内自己转义"],
  ["web/script/0220-\u7403\u5458\u8eab\u4efd.js", "${b.name}", 1, "内置常量（品牌 / 流程步骤 / 颜色 / 文案），不是用户输入"],
  ["web/script/0220-\u7403\u5458\u8eab\u4efd.js", "${sbHL(s.name,q)}", 1, "函数返回值，函数内自己转义"],
  ["web/script/0240-\u5f39\u7a97.js", "${b.name}", 1, "内置常量（品牌 / 流程步骤 / 颜色 / 文案），不是用户输入"],
];

// 守卫自测：规则写错（永远绿）比没有规则更糟
T('自测：没转义的昵称会被抓到', rawIn('h+=`<b>${u.nickname}</b>`').length === 1);
T('自测：转义过的、只当条件用的、不带标签的不算', !rawIn('`<b>${esc(u.nickname)}</b>${g.note?\'有\':\'\'}`').length && !rawIn('toast(`${u.nickname} 已加入`)').length);

const walk = d => fs.readdirSync(d, { withFileTypes: true }).flatMap(e => e.isDirectory() ? walk(path.join(d, e.name)) : [path.join(d, e.name)]);
const got = new Map();
for (const f of walk(SRC).filter(f => /\.(js|html)$/.test(f))) {
  const rel = path.relative(SRC, f).split(path.sep).join('/');
  for (const l of fs.readFileSync(f, 'utf8').split('\n')) for (const e of rawIn(l)) got.set(rel + ' ' + e, (got.get(rel + ' ' + e) || 0) + 1);
}
const allow = new Map(ALLOW.map(([f, e, n]) => [f + ' ' + e, n]));
const extra = [...got].filter(([k, n]) => n > (allow.get(k) || 0)).map(x => x[0]), stale = [...allow].filter(([k, n]) => (got.get(k) || 0) < n).map(x => x[0]);
T('用户文字字段拼进 HTML 都经过 esc（新增的：套 esc()；确实不是用户输入才在本文件登记理由）', !extra.length, extra);
T('登记表没有过期项（处数变少要同步改小）', !stale.length, stale);
console.log(`esc_user_text: ${pass} passed, ${fail} failed`); process.exit(fail ? 1 : 0);
