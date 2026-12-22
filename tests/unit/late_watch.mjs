// 0494「异步回来不抢画面」：调用处只用 lateWatch / lateBusy，页签切换（含切回首页）由公共层认（#1147，原来三个调用处各自比 UI.tab）
import fs from 'fs'; import path from 'path'; import vm from 'vm'; import { fileURLToPath } from 'url';
const DIR = process.argv[2] || process.env.NBQ_DIR || path.join(path.dirname(fileURLToPath(import.meta.url)), '..', '..');
let pass = 0, fail = 0; const T = (n, ok, x) => { ok ? pass++ : fail++; console.log((ok ? '  ✓ ' : 'FAIL ') + n + (ok || x === undefined ? '' : ' ' + JSON.stringify(x))); };
const UI = { tab: 'disc' }, clicks = [];
const ctx = vm.createContext({ UI, ME: { id: 1 }, AN_BUILD: 'pwa', setTimeout: f => f(), document: { querySelector: () => null, querySelectorAll: () => [], addEventListener: (_, f) => clicks.push(f) } });
vm.runInContext(fs.readFileSync(path.join(DIR, 'src/shared/script/0494-异步不抢画面.js'), 'utf8') + '\n;this.X={lateWatch,lateBusy,lateReset};', ctx);
const { lateWatch, lateBusy, lateReset } = ctx.X;
const from = (tab, o) => { UI.tab = tab; return lateWatch(o) };
let w = from('mine'); T('没动 → 照旧打开', !lateBusy(w));
w = from('mine'); UI.tab = 'disc'; T('别的页签 → 切回首页：算离开', lateBusy(w));
w = from('disc'); UI.tab = 'mine'; T('首页 → 别的页签：算离开', lateBusy(w));
w = from('mine'); UI.tab = 'disc'; clicks.forEach(f => f()); UI.tab = 'mine'; T('换走又换回来也算', lateBusy(w));
w = from('mine', { own: v => v === 'notif' }); UI.tab = 'notif'; T('自己走到本流程的目标页签 → 不算离开', !lateBusy(w));
w = from('notif', { own: v => v === 'notif' }); UI.tab = 'disc'; T('从目标页签回首页 → 算离开', lateBusy(w));
w = from('mine'); UI.tab = 'disc'; lateReset(w); T('重新定起点后，以现在停的页签为准', !lateBusy(w));
console.log(`\nlate_watch: ${pass} passed, ${fail} failed`); process.exit(fail ? 1 : 0);
