// 后台地图审核卡片（src/admin/script/0326-真数据_地图审核.js）的来源说明：公共球场二期（handoff/public-courts-collector/方案_二期.md §11）
//   导入理由的中文说明（B 档、交叉验证把握、人工核对日期）、Vicmap 来源名、区政府链接只认 *.vic.gov.au、卫星图链接（只打开看，不存数据）。
import fs from 'node:fs'; import path from 'node:path'; import vm from 'node:vm'; import { fileURLToPath } from 'node:url';
const DIR = process.env.NBQ_DIR || path.join(path.dirname(fileURLToPath(import.meta.url)), '..', '..');
let pass = 0, fail = 0; const T = (n, ok, x) => { ok ? pass++ : fail++; if (!ok) console.log('FAIL ' + n + (x !== undefined ? ' ' + JSON.stringify(x) : '')) };
const src = fs.readFileSync(path.join(DIR, 'src/admin/script/0326-真数据_地图审核.js'), 'utf8');
const defs = src.split('\n').filter(l => /^const (MPR_SRC|mprWhy|mprSrc)=/.test(l)).join('\n');
const C = vm.createContext({ esc: s => String(s ?? '').replace(/[&<>"']/g, c => '&#' + c.charCodeAt(0) + ';') });
vm.runInContext(defs + '\n;globalThis.x={mprWhy,mprSrc}', C);
const { mprWhy, mprSrc } = C.x;
T('B 档理由有中文说明（费用留空）', /没写免费/.test(mprWhy('council_public')));
T('交叉验证把握：高 / 中 都有中文', /交叉验证：高/.test(mprWhy('check:high')) && /交叉验证：中/.test(mprWhy('check:mid')));
T('人工核对日期显示成中文', mprWhy('manual:2026-12-23') === '人工逐字核对 2026-12-23');
T('区政府 PDF（*.vic.gov.au）显示成可点的链接', /^<a href="https:\/\/greaterdandenong\.vic\.gov\.au\/_flysystem\/filerepo\/A3746075"/.test(mprWhy('https://greaterdandenong.vic.gov.au/_flysystem/filerepo/A3746075')));
T('别的网址不当链接、原样转义', !/<a /.test(mprWhy('https://evil.example.com/x')) && !/<script/.test(mprWhy('<script>')));
T('不认识的理由原样显示（转义）', mprWhy('zone_park') === 'zone_park');
const h = mprSrc({ source: 'vicmap', tier: 'B', refs: ['vicmap:foi/44810'], reasons: ['council_public', 'https://www.melton.vic.gov.au/x', 'check:mid'] });
T('Vicmap 来源写成「Vicmap（州政府）」、带档和理由', /Vicmap（州政府）/.test(h) && /B 档/.test(h) && /交叉验证：中/.test(h) && /区政府页面/.test(h), h);
T('没有来源 = 球友提交，不显示来源行', mprSrc(null) === '');
T('卫星图链接：谷歌地图网址打开卫星底图、19 级、坐标转成数字（不拼字符串）', /sat=`https:\/\/www\.google\.com\/maps\/@\?api=1&map_action=map&center=\$\{\+x\.lat\},\$\{\+x\.lng\}&zoom=19&basemap=satellite`/.test(src) && /href="\$\{esc\(sat\)\}"[^>]*>看卫星图<\/a>/.test(src));
console.log(`admin_map_review: ${pass} passed, ${fail} failed`); process.exit(fail ? 1 : 0);
