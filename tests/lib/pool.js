// 把 items 分给最多 n 个并行 worker：worker 空下来就领下一项。fn(item, worker序号)。给「时间几乎全在固定等待」的浏览器测试用。
module.exports = async (items, n, fn) => {
  const it = items[Symbol.iterator]();
  await Promise.all(Array.from({ length: Math.min(n, items.length) }, async (_, w) => { for (let s = it.next(); !s.done; s = it.next()) await fn(s.value, w) }));
};
