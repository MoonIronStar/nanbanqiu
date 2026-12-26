import test from 'node:test'; import assert from 'node:assert/strict'; import { verdict } from './ci_ok.mjs';
const base = { draft: false, scope: 'success', needs: 'true', shard: 'success' };
for (const [name, over, ok] of [
  ['全过', {}, true], ['只改文档', { needs: 'false', shard: 'skipped' }, true], ['分片失败', { shard: 'failure' }, false],
  ['分片取消', { shard: 'cancelled' }, false], ['该跑没跑', { shard: 'skipped' }, false], ['草稿', { draft: true }, false],
  ['分类失败', { scope: 'failure', needs: '' }, false], ['分类取消', { scope: 'cancelled', needs: '' }, false], ['分类无结论', { needs: '' }, false],
]) test(name, () => assert.equal(verdict({ ...base, ...over }).ok, ok));
