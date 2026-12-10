// #1212 B2：记「没写超时、却超过 5 秒」的页面 / 定位器动作。只记录，不改行为；一周后看数据再决定默认动作超时能不能缩到约 5 秒。
const SLOW = [], SEEN = new WeakSet();
// 定位器记它自己的选择器（args[0] 是输入的值）；页面方法记第一个参数（选择器）
const label = (self, a) => { const s = String(self); return (s.startsWith('[object') ? (typeof a === 'string' ? a : '') : s).replace(/\s+/g, ' ').slice(0, 80) };
function watchSlow(obj, names, clock = Date.now) {
  if (SEEN.has(obj)) return; SEEN.add(obj);
  for (const name of names) {
    const orig = obj[name]; if (typeof orig !== 'function') continue;
    obj[name] = async function (...args) {
      if (args.some(a => a && typeof a === 'object' && 'timeout' in a)) return orig.apply(this, args);
      const t0 = clock();
      try { return await orig.apply(this, args) }
      finally { const ms = clock() - t0; if (ms > 5000) SLOW.push(`${name} ${(ms / 1000).toFixed(1)}s ${label(this, args[0])}`) }
    };
  }
}
process.on('exit', () => { for (const s of SLOW) console.log('[slow-action] ' + s) });
module.exports = { watchSlow, SLOW };
