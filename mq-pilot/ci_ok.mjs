// 阶段 0 试验（ADR 0038 §2 必过检查 1）：汇总判定。只在 mq-pilot 分支。
export function verdict({ draft, scope, needs, shard }) {
  if (draft) return { ok: false, why: '草稿' };
  if (scope !== 'success') return { ok: false, why: `分类作业 ${scope}` };
  if (needs === 'false') return { ok: true, why: '只改文档 / 海报' };
  if (needs !== 'true') return { ok: false, why: '分类没有结论' };
  return shard === 'success' ? { ok: true, why: '分片全过' } : { ok: false, why: `分片 ${shard}` };
}
if (process.argv[1]?.endsWith('ci_ok.mjs')) {
  const e = process.env, v = verdict({ draft: e.DRAFT === 'true', scope: e.SCOPE, needs: e.NEEDS, shard: e.SHARD });
  console.log(`${v.ok ? '✅' : '❌'} ci-ok：${v.why}`); process.exit(v.ok ? 0 : 1);
}
