// 浏览器类型识别（src/pwa/script/0262 nbqA2hsKindOf，纯函数）：UA 表。放进空沙盒载入（不依赖 navigator / 页面）。
import fs from 'fs'; import path from 'path'; import vm from 'vm'; import { fileURLToPath } from 'url';
const HERE = path.dirname(fileURLToPath(import.meta.url)), DIR = process.argv[2] || process.env.NBQ_DIR || path.join(HERE, '..', '..');
let pass = 0, fail = 0; const T = (n, ok, x) => { ok ? pass++ : fail++; console.log((ok ? '  ✓ ' : 'FAIL ') + n + (ok || x === undefined ? '' : ' ' + JSON.stringify(x))); };
const src = fs.readFileSync(path.join(DIR, 'src/pwa/script/0262-添加到桌面_提示规则.js'), 'utf8');
const ctx = vm.createContext({ Date, Math, Object, Number, Array, String, isFinite }); vm.runInContext(src + '\n;this.X={nbqA2hsKindOf,nbqA2hsDecide,NBQ_A2HS_REASONS};', ctx);
const K = ctx.X.nbqA2hsKindOf;

const IOS = 'Mozilla/5.0 (iPhone; CPU iPhone OS 17_4 like Mac OS X) AppleWebKit/605.1.15 (KHTML, like Gecko)';
const AND = 'Mozilla/5.0 (Linux; Android 14; Pixel 8) AppleWebKit/537.36 (KHTML, like Gecko)';
const rows = [
  // [说明, UA, 触点数, 期望]
  ['iPhone Safari', IOS + ' Version/17.4 Mobile/15E148 Safari/604.1', 5, 'ios_safari'],
  ['iPad Safari（手机式 UA）', 'Mozilla/5.0 (iPad; CPU OS 17_4 like Mac OS X) AppleWebKit/605.1.15 (KHTML, like Gecko) Version/17.4 Mobile/15E148 Safari/604.1', 5, 'ios_safari'],
  ['iPad Safari 桌面 UA（自称 Mac，5 个触点）', 'Mozilla/5.0 (Macintosh; Intel Mac OS X 10_15_7) AppleWebKit/605.1.15 (KHTML, like Gecko) Version/17.4 Safari/605.1.15', 5, 'ios_safari'],
  ['真 Mac Safari（0 触点）', 'Mozilla/5.0 (Macintosh; Intel Mac OS X 10_15_7) AppleWebKit/605.1.15 (KHTML, like Gecko) Version/17.4 Safari/605.1.15', 0, 'desktop'],
  ['iPhone Chrome', IOS + ' CriOS/124.0.6367.111 Mobile/15E148 Safari/604.1', 5, 'ios_other'],
  ['iPhone Firefox', IOS + ' FxiOS/125.0 Mobile/15E148 Safari/605.1.15', 5, 'ios_other'],
  ['iPhone Edge', IOS + ' EdgiOS/124.0 Version/17.0 Mobile/15E148 Safari/605.1.15', 5, 'ios_other'],
  ['iPhone DuckDuckGo', IOS + ' Version/17.4 Mobile/15E148 DuckDuckGo/7 Safari/605.1.15', 5, 'ios_other'],
  ['iPhone QQ 浏览器', IOS + ' Version/17.4 Mobile/15E148 MQQBrowser/14.2 Safari/604.1', 5, 'ios_other'],
  ['iPhone 夸克', IOS + ' Version/17.4 Mobile/15E148 Quark/6.5.0 Safari/604.1', 5, 'ios_other'],
  ['iPhone UC', IOS + ' Version/17.4 Mobile/15E148 UCBrowser/13.5 Safari/604.1', 5, 'ios_other'],
  ['iPhone 百度', IOS + ' Version/17.4 Mobile/15E148 baiduboxapp/13.5 Safari/604.1', 5, 'ios_other'],
  ['iPhone 搜狗', IOS + ' Version/17.4 Mobile/15E148 SogouMobile/5.1 Safari/604.1', 5, 'ios_other'],
  ['iPhone 微信', IOS + ' Mobile/15E148 MicroMessenger/8.0.47(0x18002f2c) NetType/WIFI Language/zh_CN', 5, 'inapp'],
  ['iPhone 微信（带 Safari 标记也算内置）', IOS + ' Mobile/15E148 Safari/604.1 MicroMessenger/8.0.47', 5, 'inapp'],
  ['iPhone 小红书', IOS + ' Mobile/15E148 xhsdiscover/8.2', 5, 'inapp'],
  ['iPhone Instagram', IOS + ' Mobile/15E148 Instagram 320.0', 5, 'inapp'],
  ['iPhone 支付宝（无 Safari 标记）', IOS + ' Mobile/15E148 AlipayClient/10.5', 5, 'ios_other'],
  ['iPhone 钉钉', IOS + ' Mobile/15E148 DingTalk/7.5', 5, 'ios_other'],
  ['iPhone 微博', IOS + ' Mobile/15E148 Weibo (iPhone14,2)', 5, 'ios_other'],
  ['iPhone 抖音', IOS + ' Mobile/15E148 aweme_26.0', 5, 'ios_other'],
  ['iPhone 未知 App 的 WebView（无 Safari 标记）', IOS + ' Mobile/15E148', 5, 'inapp'],
  ['安卓 Chrome', AND + ' Chrome/124.0.0.0 Mobile Safari/537.36', 5, 'android'],
  ['安卓 Firefox', 'Mozilla/5.0 (Android 14; Mobile; rv:125.0) Gecko/125.0 Firefox/125.0', 5, 'android'],
  ['安卓 Edge', AND + ' Chrome/124.0.0.0 Mobile Safari/537.36 EdgA/124.0', 5, 'android'],
  ['安卓 三星浏览器', AND + ' SamsungBrowser/24.0 Chrome/117.0.0.0 Mobile Safari/537.36', 5, 'android'],
  ['安卓 夸克', AND + ' Chrome/100.0 Mobile Safari/537.36 Quark/6.5.0', 5, 'inapp'],
  ['安卓 QQ 浏览器', AND + ' Chrome/100.0 MQQBrowser/14.2 Mobile Safari/537.36', 5, 'inapp'],
  ['安卓 UC', AND + ' Chrome/100.0 UCBrowser/13.5 Mobile Safari/537.36', 5, 'inapp'],
  ['安卓 百度', AND + ' Chrome/100.0 Mobile Safari/537.36 baiduboxapp/13.5', 5, 'inapp'],
  ['安卓 小米浏览器', AND + ' Chrome/100.0 Mobile Safari/537.36 XiaoMi/MiuiBrowser/17.0', 5, 'inapp'],
  ['安卓 华为浏览器', AND + ' Chrome/100.0 Mobile Safari/537.36 HuaweiBrowser/14.0', 5, 'inapp'],
  ['安卓 微信', AND + ' Chrome/100.0 Mobile Safari/537.36 MicroMessenger/8.0.47', 5, 'inapp'],
  ['安卓 支付宝', AND + ' Chrome/100.0 Mobile Safari/537.36 AlipayClient/10.5', 5, 'inapp'],
  ['安卓 钉钉', AND + ' Chrome/100.0 Mobile Safari/537.36 DingTalk/7.5', 5, 'inapp'],
  ['安卓 微博', AND + ' Chrome/100.0 Mobile Safari/537.36 Weibo (Pixel)', 5, 'inapp'],
  ['安卓 抖音', AND + ' Chrome/100.0 Mobile Safari/537.36 aweme_26.0', 5, 'inapp'],
  ['安卓 小红书', AND + ' Chrome/100.0 Mobile Safari/537.36 XiaoHongShu/8.2', 5, 'inapp'],
  ['安卓 WebView（; wv)）', 'Mozilla/5.0 (Linux; Android 13; SM-S908B; wv) AppleWebKit/537.36 (KHTML, like Gecko) Version/4.0 Chrome/100.0 Mobile Safari/537.36', 5, 'inapp'],
  ['鸿蒙 浏览器', 'Mozilla/5.0 (Linux; Android 12; HarmonyOS; ALN-AL00) AppleWebKit/537.36 Chrome/100.0 Mobile Safari/537.36', 5, 'android'],
  ['Windows Chrome', 'Mozilla/5.0 (Windows NT 10.0; Win64; x64) AppleWebKit/537.36 (KHTML, like Gecko) Chrome/124.0.0.0 Safari/537.36', 0, 'desktop'],
  ['Windows Edge（触屏本）', 'Mozilla/5.0 (Windows NT 10.0; Win64; x64) AppleWebKit/537.36 Chrome/124.0.0.0 Safari/537.36 Edg/124.0', 10, 'desktop'],
  ['Linux Firefox', 'Mozilla/5.0 (X11; Linux x86_64; rv:125.0) Gecko/20100101 Firefox/125.0', 0, 'desktop'],
  ['Windows 微信内置（电脑版）', 'Mozilla/5.0 (Windows NT 10.0; WOW64) AppleWebKit/537.36 Chrome/98.0 Safari/537.36 MicroMessenger/3.8.0 NetType/WIFI', 0, 'inapp'],
  ['空 UA', '', 0, 'desktop'],
  ['缺 UA（undefined）', undefined, undefined, 'desktop'],
];
for (const [n, ua, tp, want] of rows) { const got = K(ua, tp); T(`${n} → ${want}`, got === want, got); }
T('UA 表 ≥ 25 行', rows.length >= 25, rows.length);
T('iPad 桌面 UA：触点 1 个以下不当 iPad（真 Mac）', K('Mozilla/5.0 (Macintosh; Intel Mac OS X 10_15_7) AppleWebKit/605.1.15 Version/17.4 Safari/605.1.15', 1) === 'desktop');
T('只会返回 5 种取值', rows.every(r => ['ios_safari', 'ios_other', 'inapp', 'android', 'desktop'].includes(K(r[1], r[2]))));

// desktop 接入决策函数：被动入口不提示，设置页（显式）照给
const D = ctx.X.nbqA2hsDecide, base = { entry: 'card', env: 'safari', kind: 'desktop', standalone: false, hasInstallEvent: false, st: {}, now: Date.UTC(2026, 10, 27), sessionShown: false };
T('desktop 被动入口：不提示，原因 desktop', D(base).show === false && D(base).reason === 'desktop');
T('desktop 设置页（显式）：仍可看步骤', D({ ...base, entry: 'settings' }).show === true);
T('desktop 原因登记在 REASONS', ctx.X.NBQ_A2HS_REASONS.includes('desktop'));
console.log(`a2hs_kind: ${pass} passed, ${fail} failed`); process.exit(fail ? 1 : 0);
