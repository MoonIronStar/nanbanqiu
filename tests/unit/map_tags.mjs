// 网球墙「写感受」下面的标签（HAN 12-20）：点一下把短语接到感受后面，再点一下拿掉；选中与否只看感受框里有没有这个短语。
import fs from 'node:fs'; import path from 'node:path'; import vm from 'node:vm'; import { fileURLToPath } from 'node:url';
const DIR = process.argv[2] || process.env.NBQ_DIR || path.join(path.dirname(fileURLToPath(import.meta.url)), '..', '..');
let pass = 0, fail = 0; const T = (n, ok, x) => { ok ? pass++ : fail++; if (!ok) console.log('FAIL ' + n + (x !== undefined ? ' ' + JSON.stringify(x) : '')) };
const L = fs.readFileSync(path.join(DIR, 'src/shared/script/0621-地图_标点.js'), 'utf8').split('\n');
const from = L.findIndex(l => l.startsWith('const MP_TAG_SEP=')), to = L.findIndex(l => l.startsWith('function mpTagSync('));
const { has, tog } = vm.runInNewContext(L.slice(from, to).join('\n') + '\n;({has:mpTagHas,tog:mpTagToggle})', { RegExp });
const tags = fs.readFileSync(path.join(DIR, 'src/shared/script/0620-地图_页面.js'), 'utf8').match(/tags:\[([^\]]*)\]/)[1].split(',').map(x => x.replace(/'/g, ''));

T('标签 6–8 个、每个不超过 4 个字、不重复', tags.length >= 6 && tags.length <= 8 && tags.every(t => t.length <= 4) && new Set(tags).size === tags.length, tags);
T('空框点一下 = 只有这个短语', tog('', '回弹稳') === '回弹稳');
T('再点一个接在后面，用中文逗号', tog('回弹稳', '晚上有灯') === '回弹稳，晚上有灯');
T('自己写了一句没标点：先补逗号', tog('早上七点前没人', '好停车') === '早上七点前没人，好停车');
T('结尾已经有标点：不再补', tog('早上七点前没人。', '好停车') === '早上七点前没人。好停车' && tog('墙很好，', '好停车') === '墙很好，好停车');
T('再点一下拿掉：在开头', tog('回弹稳，晚上有灯，好停车', '回弹稳') === '晚上有灯，好停车');
T('再点一下拿掉：在中间', tog('回弹稳，晚上有灯，好停车', '晚上有灯') === '回弹稳，好停车');
T('再点一下拿掉：在结尾', tog('回弹稳，晚上有灯，好停车', '好停车') === '回弹稳，晚上有灯');
T('再点一下拿掉：只剩它 → 空', tog('回弹稳', '回弹稳') === '');
T('拿掉时不动用户自己写的话', tog('周末人多，回弹稳，下午有阴凉', '回弹稳') === '周末人多，下午有阴凉');
T('选中看整段：短语是别的话的一部分不算选中', !has('回弹稳不稳要看天气', '回弹稳') && has('今天去了，回弹稳', '回弹稳') && has('回弹稳 好停车', '好停车'));
T('不算选中时点它 = 加上，不误删别的话', tog('回弹稳不稳要看天气', '回弹稳') === '回弹稳不稳要看天气，回弹稳');
T('来回点两次回到原样', tags.every(t => tog(tog('周末人多', t), t) === '周末人多'));
T('点一遍全部标签：每个都选中', (() => { let v = ''; for (const t of tags) v = tog(v, t); return tags.every(t => has(v, t)) })());
console.log(`${pass} passed, ${fail} failed`); process.exit(fail ? 1 : 0);
