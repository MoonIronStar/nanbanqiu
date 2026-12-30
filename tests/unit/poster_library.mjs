// 海报图库（ADR 0040）：去重、挑图规则、登记信息、搜索、不动原文件。只用 python3 标准库，临时目录里跑。
import { spawnSync } from 'child_process'; import fs from 'fs'; import os from 'os'; import path from 'path'; import zlib from 'zlib'; import { fileURLToPath } from 'url';
const ROOT = path.join(path.dirname(fileURLToPath(import.meta.url)), '..', '..'), LIBPY = path.join(ROOT, 'marketing', 'library', 'library.py');
let pass = 0, fail = 0; const T = (n, ok, x) => { ok ? pass++ : fail++; console.log((ok ? 'PASS ' : 'FAIL ') + n + (!ok && x !== undefined ? ' ' + String(x).slice(0, 300) : '')) };
const tmp = fs.mkdtempSync(path.join(os.tmpdir(), 'nbq-poster-')), src = path.join(tmp, 'nbq-a'), lib = path.join(tmp, 'lib');
const png = (rel, w, h, mark = 0) => {
  const chunk = (t, d) => { const b = Buffer.concat([Buffer.from(t), d]), n = Buffer.alloc(4), c = Buffer.alloc(4); n.writeUInt32BE(d.length); c.writeUInt32BE(zlib.crc32(b)); return Buffer.concat([n, b, c]) };
  const ih = Buffer.alloc(13); ih.writeUInt32BE(w, 0); ih.writeUInt32BE(h, 4); ih[8] = 8;
  const raw = Buffer.alloc((w + 1) * h); raw[1] = mark;
  const f = path.join(src, rel); fs.mkdirSync(path.dirname(f), { recursive: true });
  fs.writeFileSync(f, Buffer.concat([Buffer.from('89504e470d0a1a0a', 'hex'), chunk('IHDR', ih), chunk('IDAT', zlib.deflateSync(raw)), chunk('IEND', Buffer.alloc(0))]));
};
png('网球墙/成图.png', 800, 1000, 1); png('网球墙/成图-看.png', 700, 900, 2); png('副本/成图.png', 800, 1000, 1);
png('tests/截图.png', 800, 1000, 3); png('横图.png', 1400, 800, 4); png('小图.png', 300, 400, 5); png('docs/x/原型.png', 800, 1000, 6);
png('marketing/img/07-demo.png', 360, 450, 7);
fs.writeFileSync(path.join(src, 'marketing', 'posters.json'), JSON.stringify([{ id: 7, slug: 'demo', title: '示例', lines: ['球场见'], style: [], tone: '深色' }]));
fs.renameSync(path.join(src, 'marketing/img/07-demo.png'), path.join(src, 'marketing/img/07-demo.webp'));
const run = (...a) => spawnSync('python3', [LIBPY, ...a], { encoding: 'utf8', env: { ...process.env, NBQ_POSTER_ROOTS: src, NBQ_POSTER_LIB: lib } });
const first = run('scan'), items = () => JSON.parse(fs.readFileSync(path.join(lib, '目录.json'), 'utf8'));
T('扫描成功', first.status === 0, first.stderr);
T('同内容只收一份，素材 / 横图 / 小图 / 预览图不收，登记过的小图照收', items().map(i => i.name).sort().join() === '07-demo,成图', items().map(i => i.name));
T('复制进库且原文件还在', items().every(i => fs.existsSync(path.join(lib, i.file))) && fs.existsSync(path.join(src, '副本/成图.png')));
T('页面里带上数据', fs.readFileSync(path.join(lib, '图库.html'), 'utf8').includes('球场见'));
T('按图上的字找到', /07-demo/.test(run('find', '球场见').stdout));
T('多个词都要包含', /共 1 张/.test(run('find', '网球墙 成图').stdout) && /共 0 张/.test(run('find', '网球墙', '示例').stdout));
T('再扫不重复', /本次新增 0/.test(run('scan').stdout) && items().length === 2);
fs.rmSync(tmp, { recursive: true, force: true });
console.log(`poster_library: ${pass} passed, ${fail} failed`); process.exit(fail ? 1 : 0);
