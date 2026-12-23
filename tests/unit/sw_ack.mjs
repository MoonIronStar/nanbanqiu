// Service Worker 推送回执（触达监控）：真的跑 sw.js，弹通知 / 点通知时向 /api/push/ack 回报；没订阅、接口出错都不能挡住通知本身。
import fs from 'fs'; import vm from 'vm'; import path from 'path'; import { fileURLToPath } from 'url';
const DIR = process.env.NBQ_DIR || path.join(path.dirname(fileURLToPath(import.meta.url)), '..', '..'), SRC = fs.readFileSync(path.join(DIR, 'sw.js'), 'utf8');
let pass = 0, fail = 0; const T = (n, ok, x) => { ok ? pass++ : fail++; console.log((ok ? 'PASS ' : 'FAIL ') + n + (!ok && x !== undefined ? ' ' + JSON.stringify(x) : '')) };
async function run({ sub = { endpoint: 'https://push.example/1' }, fetchFails = false, type = 'push', data } = {}) {
  const on = {}, calls = [], shown = [];
  const self = { addEventListener: (k, f) => { on[k] = f }, location: { origin: 'https://nanbanqiu.app' },
    registration: { pushManager: { getSubscription: async () => sub }, showNotification: async t => { shown.push(t) } } };
  const clients = { matchAll: async () => [], openWindow: async () => {} };
  vm.runInContext(SRC, vm.createContext({ self, clients, caches: {}, URL, console, fetch: async (u, o) => { calls.push({ u, body: JSON.parse(o.body) }); if (fetchFails) throw new Error('offline'); return {} } }));
  const waits = [], ev = { waitUntil: p => waits.push(p), data: { json: () => data }, notification: { close() {}, data } };
  on[type === 'push' ? 'push' : 'notificationclick'](ev);
  let ok = true; try { await Promise.all(waits) } catch (_) { ok = false }
  return { calls, shown, ok };
}
let r = await run({ data: { title: 't', data: { notif_id: 7 } } });
T('弹出通知时回报 shown（带订阅地址和通知号）', r.calls.length === 1 && r.calls[0].u === '/api/push/ack' && r.calls[0].body.event === 'shown' && r.calls[0].body.notif_id === 7 && r.calls[0].body.endpoint === 'https://push.example/1' && r.shown.length === 1, r);
r = await run({ type: 'click', data: { notif_id: 7, url: '/g/a' } });
T('点通知时回报 click', r.calls.length === 1 && r.calls[0].body.event === 'click', r.calls);
r = await run({ sub: null, data: { title: 't', data: { notif_id: 7 } } });
T('没有订阅：不回报，通知照弹', r.calls.length === 0 && r.shown.length === 1 && r.ok, r);
r = await run({ fetchFails: true, data: { title: 't', data: { notif_id: 7 } } });
T('回执发不出去：通知照弹、不抛错', r.shown.length === 1 && r.ok, r);
r = await run({ data: { title: 't' } });
T('没有通知号（演练 / 合并类）：不回报', r.calls.length === 0 && r.shown.length === 1, r);
console.log(`sw_ack: ${pass} passed, ${fail} failed`); process.exit(fail ? 1 : 0);
