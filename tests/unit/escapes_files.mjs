// 逃逸缺陷每条一个文件（12-21）：格式检查对真实目录通过，并且坏格式会被抓到
import assert from 'node:assert/strict'; import { load, check, parse } from '../../tools/lib/escapes.mjs';
const real = load(); assert.ok(real.length >= 11, '条目应已从共用表搬到 docs/escapes/');
assert.deepEqual(check(real), [], '真实目录格式应全部通过');
assert.deepEqual(parse('---\n日期: 2026-12-21\n根因类别: 流程\n---\nx'), { 日期: '2026-12-21', 根因类别: '流程' });
assert.equal(check([{ file: '2026-12-21_a.md', meta: { 日期: '2026-12-20', 根因类别: 'x' } }]).length, 1, '文件名日期不一致要报');
assert.equal(check([{ file: 'a.md', meta: {} }]).length, 2, '缺日期和类别要报');
console.log("5 passed, 0 failed");
