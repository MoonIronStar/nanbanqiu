// 球场地图链接 venMapURL（src/shared/script/0186-球场搜索.js）：纯函数，空沙盒载入。
// 要证明的事：①同名不同区的球场（St James 在 Brighton 和 Coburg North 各一家）链接不同；②名字里已有区名不重复拼；
// ③格式与旧链接一致（dir = daddr，pin = q），已有用户习惯的跳转方式不变。
import fs from 'fs'; import path from 'path'; import vm from 'vm'; import { fileURLToPath } from 'url';
const HERE = path.dirname(fileURLToPath(import.meta.url)), DIR = process.argv[2] || process.env.NBQ_DIR || path.join(HERE, '..', '..');
let pass = 0, fail = 0; const T = (n, ok, x) => { ok ? pass++ : fail++; console.log((ok ? '  ✓ ' : 'FAIL ') + n + (ok || x === undefined ? '' : ' ' + JSON.stringify(x).slice(0, 500))); };
const ctx = vm.createContext({});
for (const f of ['0080-数据.js', '0185-球场别名.js', '0186-球场搜索.js']) vm.runInContext(fs.readFileSync(path.join(DIR, 'src/shared/script', f), 'utf8'), ctx, { filename: f });
const POOL = vm.runInContext('Object.values(VEN)', ctx);
const url = vm.runInContext('typeof venMapURL==="function"?venMapURL:null', ctx);
T('venMapURL 存在', typeof url === 'function');
if (url) {
  const SJ = POOL.filter(v => v.name === 'St James Tennis Club');
  T('库里 St James 有两家（Brighton、Coburg North）', SJ.length === 2 && new Set(SJ.map(v => v.suburb)).size === 2, SJ.map(v => v.suburb));
  T('St James 两家的导航链接不同', SJ.length === 2 && url(SJ[0], 'dir') !== url(SJ[1], 'dir'), SJ.map(v => url(v, 'dir')));
  T('St James 两家的地图定位链接不同', SJ.length === 2 && url(SJ[0], 'pin') !== url(SJ[1], 'pin'));
  const v = { name: 'St James Tennis Club', suburb: 'Brighton' };
  T('导航：daddr=名字 区 VIC', url(v, 'dir') === 'https://maps.google.com/?daddr=' + encodeURIComponent('St James Tennis Club Brighton VIC'), url(v, 'dir'));
  T('地图定位：q=名字 区 VIC（与旧链接一致）', url({ name: 'Albert Reserve TC', suburb: 'Albert Park' }, 'pin') === 'https://maps.google.com/?q=' + encodeURIComponent('Albert Reserve TC Albert Park VIC'));
  T('名字里已有区名不重复拼（Box Hill Tennis Club + Box Hill）', url({ name: 'Box Hill Tennis Club', suburb: 'Box Hill' }, 'dir') === 'https://maps.google.com/?daddr=' + encodeURIComponent('Box Hill Tennis Club VIC'), url({ name: 'Box Hill Tennis Club', suburb: 'Box Hill' }, 'dir'));
  T('没有区名也不出错（只拼名字 + VIC）', url({ name: 'Foo Courts' }, 'dir') === 'https://maps.google.com/?daddr=' + encodeURIComponent('Foo Courts VIC'));
  // 地图图层（网球墙）：点是用户在地图上标的坐标，导航用坐标，不拼名字和 VIC；球场照旧按名字
  T('带 at 坐标：daddr=纬度,经度（不加 VIC）', url({ name: '练习墙', suburb: 'Carlton', at: [-37.7835, 144.9615] }, 'dir') === 'https://maps.google.com/?daddr=' + encodeURIComponent('-37.783500,144.961500'));
  T('at 不是两个数字就当没有（照旧按名字）', url({ name: 'Foo Courts', at: [-37.7, 'x'] }, 'dir') === 'https://maps.google.com/?daddr=' + encodeURIComponent('Foo Courts VIC') && url({ name: 'Foo Courts', at: [1] }, 'dir').endsWith(encodeURIComponent('Foo Courts VIC')));
  T('球场对象自带 lat/lng 不受影响（不看 lat/lng，只看 at）', url({ name: 'Foo Courts', lat: -37.7, lng: 144.9 }, 'dir') === 'https://maps.google.com/?daddr=' + encodeURIComponent('Foo Courts VIC'));
  T('没有球场对象返回空串，不抛错', url(null, 'dir') === '' && url(undefined, 'pin') === '');
  T('名字里的特殊字符被编码（& # 空格）', !/[&# ]/.test(url({ name: 'A&B #1', suburb: 'X' }, 'dir').split('daddr=')[1]));
  T('库里 290 家：同名不同区的，链接都互不相同', (() => { const seen = new Map(); return POOL.every(x => { const u = url(x, 'dir'); const k = seen.get(u); seen.set(u, x); return !k || k.id === x.id || (k.name !== x.name); }); })());
}
console.log(`${pass} passed, ${fail} failed`); process.exit(fail ? 1 : 0);
