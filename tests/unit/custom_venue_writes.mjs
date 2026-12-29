// 本机球场（自己在「添加球场」里建的 c<N>，服务器不认）不能被发给服务器——守卫（12-01 全局排查，方案 P1）。
// 为什么要守：真实模式没有「用户提交球场」的接口，球场只在本机；任何把 venue_id / venue_ids 写给服务器的地方，遇到它都会被拒。
//   这次排查发现两处：发布 / 编辑 / 我的 Club（0495，已有闸门）和场边发帖（0070，原来漏了）。以后新增写入点会漏在同一个地方，所以这里按「写服务器 + 带球场」扫描源码：
//   ①凡是往服务器 post / put / patch 且带 venue_id / venue_ids 的行，必须在白名单里（白名单每项说明为什么安全）；②白名单里的几处各自的闸门还在。
import fs from 'fs'; import path from 'path'; import { fileURLToPath } from 'url';
const HERE = path.dirname(fileURLToPath(import.meta.url)), DIR = process.argv[2] || process.env.NBQ_DIR || path.join(HERE, '..', '..');
let pass = 0, fail = 0; const T = (n, ok, x) => { ok ? pass++ : fail++; console.log((ok ? '  ✓ ' : 'FAIL ') + n + (ok || x === undefined ? '' : ' ' + JSON.stringify(x).slice(0, 500))) };
const walk = d => fs.readdirSync(d, { withFileTypes: true }).flatMap(e => e.isDirectory() ? walk(path.join(d, e.name)) : e.name.endsWith('.js') ? [path.join(d, e.name)] : []);
const files = walk(path.join(DIR, 'src')).filter(f => !f.includes(path.sep + 'admin' + path.sep));
const lines = files.flatMap(f => fs.readFileSync(f, 'utf8').split('\n').map((t, i) => ({ f: path.relative(DIR, f), i: i + 1, t })));
// 往服务器写：NBQ_NET.post / put / patch，或 nbqWrite(...) 里的 n.post / n.put / n.patch
const WRITE = /\b(?:NBQ_NET|n)\.(?:post|put|patch)\(/;
const CARRY = /\bvenue_ids?\b/;
// 白名单：每一项都要说清楚为什么这里不会把本机球场发出去
const OK = [
  [/nbqSetClubs=/, '我的 Club：函数开头 nbqNoCustom(ids) 拦住'],
  [/nbqEdit=/, '编辑球局：nbqNoCustom 拦住'],
  [/\.\.\.nbqInvVen\(/, '约 TA：自填球场只传 venue_name，不传 venue_id'],
  [/NP\.clubs.*nbqIsCustom|nbqIsCustom.*NP\.clubs/, '新用户引导选 Club：发出前再过滤一次本机球场'],
];
const hits = lines.filter(l => WRITE.test(l.t) && CARRY.test(l.t));
const bad = hits.filter(l => !OK.some(([re]) => re.test(l.t)));
T('所有「写服务器且带球场」的行都在白名单里（新增写入点要先想本机球场怎么处理）', bad.length === 0, bad.map(l => l.f + ':' + l.i + ' ' + l.t.trim().slice(0, 120)));
T('扫到了写入点（防止正则失效后守卫变成空集合上的 every）', hits.length >= 2, hits.length);
// 单行扫描看不到「函数里拼好 body 再发」和「拆成多行」的写法，所以对发布 / 编辑再按结构查一遍：
//   ①建球局的写入（post /api/games）只出现一次，且在 nbqCreate 里；②body 构造函数只被有闸门的调用方用
const nbqSrc = fs.readFileSync(path.join(DIR, 'src/shared/script/0495-接口调用.js'), 'utf8');
const fnBody = (name) => { const i = nbqSrc.indexOf('async function ' + name); if (i < 0) return ''; const j = nbqSrc.indexOf('\n', nbqSrc.indexOf('\n', i) + 1); return nbqSrc.slice(i, j) };
const postGames = lines.filter(l => /\.post\(\s*'\/api\/games'\s*,/.test(l.t));
T('建球局的写入（post /api/games）只有一处，且在 nbqCreate 里（有闸门）', postGames.length === 1 && /nbqNoCustom/.test(fnBody('nbqCreate')) && /'\/api\/games'/.test(fnBody('nbqCreate')), postGames.map(l => l.f + ':' + l.i));
const useCreateBody = lines.filter(l => /nbqCreateBody\(/.test(l.t) && !/function nbqCreateBody/.test(l.t));
T('nbqCreateBody 只被 nbqCreate / nbqCreateBatch 调用（那里有闸门）', useCreateBody.length === 2 && useCreateBody.every(l => /async function nbqCreate(Batch)?\(f(,days)?\)\{if\(nbqNoCustom/.test(l.t)), useCreateBody.map(l => l.f + ':' + l.i));
const useEditBody = lines.filter(l => /nbqEditBody\(/.test(l.t) && !/function nbqEditBody/.test(l.t));
T('nbqEditBody 的结果只传给 nbqEdit（有闸门）', useEditBody.length >= 1 && useEditBody.every(l => /nbqEdit\([^)]*nbqEditBody\(/.test(l.t)), useEditBody.map(l => l.f + ':' + l.i + ' ' + l.t.trim().slice(0, 100)));
const text = f => fs.readFileSync(path.join(DIR, f), 'utf8');
const api = text('src/shared/script/0495-接口调用.js');
T('发布：nbqCreate 开头有 nbqNoCustom', /async function nbqCreate\(f\)\{if\(nbqNoCustom\(\[f\.venue_id\]\)\)return null;/.test(api));
T('编辑：nbqEdit 有 nbqNoCustom', /const nbqEdit=async\(id,body\)=>nbqNoCustom\(/.test(api));
T('我的 Club：nbqSetClubs 有 nbqNoCustom', /const nbqSetClubs=async ids=>nbqNoCustom\(ids\)/.test(api));
T('约 TA：自填球场只传名字', /const nbqInvVen=id=>\{const v=VEN\[id\];return v&&v\.custom\?\{venue_name:v\.name\}:\{venue_id:id\}\}/.test(api));
const side = text('src/shared/side/0070-一个_App_实例.js');
T('场边发帖：realBody 不带本机球场的 venue_id', /if\(c&&c\.vid&&!\(VEN\[c\.vid\]&&VEN\[c\.vid\]\.custom\)\)b\.venue_id=c\.vid/.test(side));
T('场边选球场：真实模式球场池不含本机球场', /const pool=\(\)=>Object\.values\(VEN\)\.filter\(v=>!v\.custom\|\|\(v\.owner===meV\(\)\.id&&!sbReal\(\)\)\)/.test(side));
// P6：clubRows 搬进 shared（0180）：过滤从「端内 3 处」变成「端内 1 处 + shared 2 处」，合计仍是 3 处
const noCus = f => (text(f).match(/filter\(v=>!\(NBQ_NET&&v\.custom\)\)/g) || []).length, G0180 = 'src/shared/script/0180-固定球局_双打缺几人_常一起打_女生局_新手友好.js';
for (const f of ['src/web/script/0260-分享球员卡.js', 'src/pwa/script/0260-分享球员卡.js'])
  T(`${f.split('/')[1]} 端我的 Club 列表与新用户选 Club 在真实模式不含本机球场（演示模式不变）`, noCus(f) + noCus(G0180) === 3, [noCus(f), noCus(G0180)]);
const g = text('src/shared/script/0180-固定球局_双打缺几人_常一起打_女生局_新手友好.js');
T('发球局（真实模式）：球场列表不含本机球场、不给添加入口', /const noAdd=NBQ_NET&&a==='ng'/.test(g) && /pool=Object\.values\(VEN\)\.filter\(v=>!v\.custom\|\|\(v\.owner===ME\.id&&!noAdd\)\)/.test(g) && /addRow=noAdd\?'':/.test(g));
console.log(`${pass} passed, ${fail} failed`); process.exit(fail ? 1 : 0);
