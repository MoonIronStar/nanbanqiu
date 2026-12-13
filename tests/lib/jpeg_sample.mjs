// 造实际可解码的 JPEG 样张；可选项用于插入元数据、伪造坏尺寸或破坏扫描数据。
import { createRequire } from 'node:module';
const jpegJs = createRequire(import.meta.url)('jpeg-js');

export const seg = (m, d) => [0xFF, m, (d.length + 2) >> 8, (d.length + 2) & 255, ...d];
export const asc = s => [...s].map(c => c.charCodeAt(0));
const SOF = new Set([0xC0, 0xC1, 0xC2, 0xC3, 0xC5, 0xC6, 0xC7, 0xC9, 0xCA, 0xCB, 0xCD, 0xCE, 0xCF]);
const join = (...parts) => {
  const out = new Uint8Array(parts.reduce((n, p) => n + p.length, 0)); let at = 0;
  for (const p of parts) { out.set(p, at); at += p.length }
  return out;
};
const make = (w, h) => {
  const actualW = w > 0 && h > 0 && w * h <= 4_000_000 && Math.max(w, h) <= 1600 ? w : 8;
  const actualH = actualW === w ? h : 8, data = new Uint8Array(actualW * actualH * 4).fill(255);
  const u = new Uint8Array(jpegJs.encode({ data, width: actualW, height: actualH }, 70).data);
  if (actualW === w && actualH === h) return u;
  const out = u.slice();
  for (let i = 2; i + 8 < out.length && out[i] === 0xFF;) {
    const m = out[i + 1], L = (out[i + 2] << 8) | out[i + 3];
    if (m === 0xDA) break;
    if (SOF.has(m)) { out[i + 5] = h >> 8; out[i + 6] = h & 255; out[i + 7] = w >> 8; out[i + 8] = w & 255; break }
    i += 2 + L;
  }
  return out;
};
const scanStart = u => {
  for (let i = 2; i + 4 < u.length;) {
    if (u[i] !== 0xFF) return -1;
    const m = u[i + 1], L = (u[i + 2] << 8) | u[i + 3];
    if (m === 0xDA) return i + 2 + L;
    if (m === 0xD9 || L < 2 || i + 2 + L > u.length) return -1;
    i += 2 + L;
  }
  return -1;
};
const withoutSof = u => {
  for (let i = 2; i + 4 < u.length && u[i] === 0xFF;) {
    const m = u[i + 1], L = (u[i + 2] << 8) | u[i + 3];
    if (m === 0xDA || L < 2 || i + 2 + L > u.length) break;
    if (SOF.has(m)) return join(u.subarray(0, i), u.subarray(i + 2 + L));
    i += 2 + L;
  }
  return u;
};

// SOI · metadata · DQT · SOF · DHT · SOS · scan · EOI · optional tail
export const jpeg = ({ w = 480, h = 320, extra = [], scan, tail = [], sof = true } = {}) => {
  let u = make(w, h);
  if (extra.length) u = join(u.subarray(0, 2), Uint8Array.from(extra), u.subarray(2));
  if (!sof) u = withoutSof(u);
  if (scan !== undefined) {
    const at = scanStart(u);
    if (at >= 0) u = join(u.subarray(0, at), Uint8Array.from(scan), Uint8Array.from([0xFF, 0xD9]));
  }
  if (tail.length) u = join(u, Uint8Array.from(tail));
  return u;
};
