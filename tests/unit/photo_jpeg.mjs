// 场边照片上传的 JPEG 校验（#393 P1，server/api/photo_jpeg.mjs）：结构 / 完整像素解码 / EXIF·XMP·IPTC / 宽高与像素 / 大小。
//   用可解码的 JPEG 与保留首尾标记但损坏扫描数据的 JPEG；每条「拒绝」用例对应一类误传或截断。
import path from 'path'; import { fileURLToPath } from 'url';
import { createRequire } from 'node:module';
const jpegJs = createRequire(import.meta.url)('jpeg-js');
const HERE = path.dirname(fileURLToPath(import.meta.url)), DIR = process.argv[2] || process.env.NBQ_DIR || path.join(HERE, '..', '..');
const { checkJpeg, PHOTO_MAX_PIXELS, PHOTO_VARIANTS } = await import(path.join(DIR, 'server/api/photo_jpeg.mjs'));
const { seg, asc, jpeg } = await import(path.join(HERE, '..', 'lib', 'jpeg_sample.mjs'));
let pass = 0, fail = 0; const T = (n, ok, x) => { ok ? pass++ : fail++; if (!ok) console.log('FAIL ' + n + (x !== undefined ? ' ' + JSON.stringify(x).slice(0, 300) : '')) };

const ok = (u, v = 'f') => checkJpeg(u, v), code = (u, v = 'f') => ok(u, v).code;
// #1395 回归：模拟 Pages/Workers 打包环境（import.meta.url 为空、require 由打包器提供），模块必须能加载。旧写法这里直接抛错。
{
  const fs = await import('fs'), os = await import('os');
  const tmp = path.join(os.tmpdir(), 'nbq_photo_jpeg_worker_' + process.pid + '.mjs');
  fs.writeFileSync(tmp, fs.readFileSync(path.join(DIR, 'server/api/photo_jpeg.mjs'), 'utf8').replaceAll('import.meta.url', 'undefined'));
  globalThis.require = createRequire(import.meta.url);
  try { const m = await import(tmp); T('打包环境能加载并能校验', m.checkJpeg(jpeg(), 'f').ok === true) }
  catch (e) { T('打包环境能加载并能校验', false, e.message) }
  finally { delete globalThis.require; fs.rmSync(tmp, { force: true }) }
}
const scanDataAt = u => {
  for (let i = 2; i + 4 < u.length;) {
    if (u[i] !== 0xFF) return -1;
    const marker = u[i + 1], length = (u[i + 2] << 8) | u[i + 3];
    if (marker === 0xDA) return i + 2 + length;
    i += 2 + length;
  }
  return -1;
};
const encoded = new Uint8Array(jpegJs.encode({ width: 16, height: 16, data: new Uint8Array(16 * 16 * 4).fill(255) }, 75).data);
const scanStart = scanDataAt(encoded);
const brokenScan = Uint8Array.from([...encoded.subarray(0, scanStart), 0xFF, 0xD9]);
T('可解码 JPEG 放行', ok(encoded).ok);
T('SOI/SOF/SOS/EOI 完整但熵编码扫描为空 → photo_bad_format', code(brokenScan) === 'photo_bad_format', code(brokenScan));
const noise = new Uint8Array(128 * 128 * 4); let seed = 0x12345678;
for (let i = 0; i < noise.length; i += 4) {
  seed = (seed * 1664525 + 1013904223) >>> 0; noise[i] = seed >>> 24;
  seed = (seed * 1664525 + 1013904223) >>> 0; noise[i + 1] = seed >>> 24;
  seed = (seed * 1664525 + 1013904223) >>> 0; noise[i + 2] = seed >>> 24; noise[i + 3] = 255;
}
const stuffed = new Uint8Array(jpegJs.encode({ width: 128, height: 128, data: noise }, 85).data);
T('含真实 FF00 转义字节的扫描数据完整解码', stuffed.some((x, i) => x === 0xFF && stuffed[i + 1] === 0) && ok(stuffed).ok);
const noisyScanStart = scanDataAt(stuffed), cutAt = noisyScanStart + Math.floor((stuffed.length - noisyScanStart - 2) / 2);
const partialScan = Uint8Array.from([...stuffed.subarray(0, cutAt), 0xFF, 0xD9]);
T('在扫描中段补齐 EOI（只含部分像素行）→ photo_bad_format', code(partialScan) === 'photo_bad_format', code(partialScan));

// ---- 正常的 ----
let r = ok(jpeg());
T('干净的 JPEG（480×320）→ ok，宽高读对', r.ok && r.w === 480 && r.h === 320, r);
T('结构完整的多 SOS JPEG 若扫描数据不完整仍拒绝', code(jpeg({ scan: [0x11, ...seg(0xC4, [0x10, ...Array(16).fill(0), 0]), ...seg(0xDA, [1, 1, 0, 1, 5, 0]), 0x22] })) === 'photo_bad_format');
const largest = ok(jpeg({ w: 1600, h: 1600 }), 'f');
T('最大原图 1600×1600 与其余变体边长上限均放行', largest.ok && largest.w === 1600 && largest.h === 1600 && ok(jpeg({ w: 960, h: 720 }), 't').ok && ok(jpeg({ w: 36, h: 48 }), 'b').ok);
T('带 ICC 配置文件（APP2）和注释（COM）的放行（客户端重绘不会有，但它们不含位置）', ok(jpeg({ extra: [...seg(0xE2, [...asc('ICC_PROFILE\0'), 1, 1, 9, 9]), ...seg(0xFE, asc('hello'))] })).ok);
T('APP13 但不是 Photoshop 资源块 → 放行', ok(jpeg({ extra: seg(0xED, asc('NotPhotoshop')) })).ok);

// ---- 不是 JPEG / 拼接 ----
const text = s => new TextEncoder().encode(s);
for (const [n, u] of [['PNG', Uint8Array.from([0x89, 0x50, 0x4E, 0x47, 0x0D, 0x0A, 0x1A, 0x0A, 0, 0, 0, 0xD, ...asc('IHDR')])], ['GIF', text('GIF89a\x01\0\x01\0\0\0\0;')], ['SVG', text('<svg xmlns="http://www.w3.org/2000/svg"><script>alert(1)</script></svg>')],
  ['HEIC（ftyp）', Uint8Array.from([0, 0, 0, 0x18, ...asc('ftypheic'), 0, 0, 0, 0, ...asc('mif1heic')])], ['WebP', text('RIFF\x24\0\0\0WEBPVP8 ')], ['改了后缀的文本', text('这不是图片，只是一段文字')], ['空文件', new Uint8Array(0)], ['只有 SOI', Uint8Array.from([0xFF, 0xD8])], ['3 字节', Uint8Array.from([0xFF, 0xD8, 0xFF])]])
  T(`${n} → photo_bad_format`, code(u) === 'photo_bad_format', code(u));
const good = jpeg();
T('JPEG 后面拼了别的数据（zip 头）→ photo_bad_format（结尾不是 FFD9）', code(Uint8Array.from([...good, 0x50, 0x4B, 3, 4, 0, 0])) === 'photo_bad_format');
T('两张 JPEG 首尾拼接（结尾仍是 FFD9）→ photo_bad_format', code(Uint8Array.from([...good, ...jpeg()])) === 'photo_bad_format');
T('缺 EOI（被截断）→ photo_bad_format', code(good.slice(0, good.length - 2)) === 'photo_bad_format');
T('没有帧头 SOF → photo_bad_format', code(jpeg({ sof: false })) === 'photo_bad_format');
T('两个帧头 → photo_bad_format', code(jpeg({ extra: seg(0xC0, [8, 0, 8, 0, 8, 1, 1, 0x11, 0]) })) === 'photo_bad_format');
T('宽或高为 0 → photo_bad_format', code(jpeg({ w: 0 })) === 'photo_bad_format' && code(jpeg({ h: 0 })) === 'photo_bad_format');
T('段长度超出文件 → photo_bad_format', code(Uint8Array.from([0xFF, 0xD8, 0xFF, 0xE0, 0x7F, 0xFF, 1, 2, 3, 0xFF, 0xD9])) === 'photo_bad_format');
T('段长度小于 2 → photo_bad_format', code(Uint8Array.from([0xFF, 0xD8, 0xFF, 0xE0, 0, 1, 0xFF, 0xD9])) === 'photo_bad_format');
T('未知变体 → photo_bad_format', code(good, 'x') === 'photo_bad_format');

// ---- 位置信息 ----
const gps = [...asc('Exif\0\0'), 0x4D, 0x4D, 0, 0x2A, 0, 0, 0, 8, 0, 1, 0x88, 0x25, 0, 4, 0, 0, 0, 1, 0, 0, 0, 0x1A];   // 含 GPS 标签指针（0x8825）的 EXIF
T('EXIF（APP1，含 GPS 指针）→ photo_exif', code(jpeg({ extra: seg(0xE1, gps) })) === 'photo_exif');
T('只有 EXIF 头的空 APP1 也拒', code(jpeg({ extra: seg(0xE1, asc('Exif\0\0')) })) === 'photo_exif');
T('XMP（APP1，http://ns.adobe.com/xap/1.0/）→ photo_exif', code(jpeg({ extra: seg(0xE1, asc('http://ns.adobe.com/xap/1.0/\0<x:xmpmeta/>')) })) === 'photo_exif');
T('扩展 XMP（APP1）→ photo_exif', code(jpeg({ extra: seg(0xE1, asc('http://ns.adobe.com/xmp/extension/\0abc')) })) === 'photo_exif');
T('IPTC（APP13 Photoshop 3.0 + 8BIM）→ photo_exif', code(jpeg({ extra: seg(0xED, [...asc('Photoshop 3.0\0'), ...asc('8BIM'), 4, 4, 0, 0]) })) === 'photo_exif');
T('EXIF 放在帧头之后也查得到', code(Uint8Array.from([...jpeg({ scan: [0x12] }).slice(0, -2), ...seg(0xE1, gps), 0xFF, 0xD9])) === 'photo_exif');

// ---- 尺寸与大小 ----
T('长边超限：原图 1601 / 缩略 961 / 极小图 49 → photo_too_big', code(jpeg({ w: 1601, h: 10 }), 'f') === 'photo_too_big' && code(jpeg({ w: 10, h: 961 }), 't') === 'photo_too_big' && code(jpeg({ w: 49, h: 10 }), 'b') === 'photo_too_big');
T('像素炸弹（65535×65535）→ photo_too_big', code(jpeg({ w: 65535, h: 65535 })) === 'photo_too_big');
T(`像素上限 ${PHOTO_MAX_PIXELS} 不依赖边长上限：2001×2000 在原图变体本来就超边长`, code(jpeg({ w: 2001, h: 2000 })) === 'photo_too_big');
T('字节超限：原图 > 1.5 MB / 缩略 > 250 KB / 极小图 > 4 KB → photo_too_big（先于解析）', code(jpeg({ scan: new Array(PHOTO_VARIANTS.f.bytes).fill(1) }), 'f') === 'photo_too_big' && code(jpeg({ w: 960, h: 720, scan: new Array(PHOTO_VARIANTS.t.bytes).fill(1) }), 't') === 'photo_too_big' && code(jpeg({ w: 48, h: 36, scan: new Array(PHOTO_VARIANTS.b.bytes).fill(1) }), 'b') === 'photo_too_big');
const tiny = jpeg({ w: 48, h: 36 }), padding = PHOTO_VARIANTS.b.bytes - tiny.length - 4;
const exactLimit = jpeg({ w: 48, h: 36, extra: seg(0xE2, new Array(padding).fill(0)) });
T('恰好在字节上限内的完整 JPEG 放行', exactLimit.length === PHOTO_VARIANTS.b.bytes && ok(exactLimit, 'b').ok, [exactLimit.length, PHOTO_VARIANTS.b.bytes]);
T('不是 JPEG 的超大文件先报 photo_too_big（不读内容）', code(new Uint8Array(PHOTO_VARIANTS.b.bytes + 1).fill(0x41), 'b') === 'photo_too_big');
T('1.4 MB 扫描数据解码校验耗时小于 500ms', (() => { const big = jpeg({ scan: new Array(1_400_000).fill(0x55) }), t0 = Date.now(); ok(big); return Date.now() - t0 < 500 })());

console.log(`photo_jpeg: ${pass} passed, ${fail} failed`); process.exit(fail ? 1 : 0);
