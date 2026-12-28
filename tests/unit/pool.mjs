// tests/lib/pool.js：慢的浏览器测试用它把互不相关的用例分给几个页面同时跑。守：每项恰好跑一次、同时在跑的不超过上限、一项抛错整体失败。
import { createRequire } from 'module';
const pool = createRequire(import.meta.url)('../lib/pool.js');
let pass = 0, fail = 0; const T = (n, ok, x) => { ok ? pass++ : fail++; if (!ok) console.log('FAIL ' + n + (x !== undefined ? ' ' + JSON.stringify(x) : '')) };
const seen = []; let now = 0, peak = 0; const workers = new Set();
await pool([...Array(11).keys()], 3, async (x, w) => { workers.add(w); peak = Math.max(peak, ++now); await new Promise(r => setTimeout(r, 5 + (x % 3) * 5)); now--; seen.push(x) });
T('每项恰好跑一次', JSON.stringify([...seen].sort((a, b) => a - b)) === JSON.stringify([...Array(11).keys()]), seen);
T('同时在跑的正好到上限 3', peak === 3 && workers.size === 3, { peak, workers: workers.size });
let made = 0; await pool([1], 4, async () => { made++ }); T('项数少于上限：不多开', made === 1, made);
let thrown = false; try { await pool([1, 2, 3], 2, async x => { if (x === 2) throw new Error('boom') }) } catch { thrown = true }
T('一项抛错整体失败', thrown);
console.log(`pool: ${pass} passed, ${fail} failed`); process.exit(fail ? 1 : 0);
