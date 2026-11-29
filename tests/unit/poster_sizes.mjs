// 海报尺寸预设守卫（#518 第 3 步）：4:5 输出不变；3:4 / 9:16 画布尺寸对、内容贴底、上方补场景顶部色；未知预设报错；posters.json 的 size 选填。
import { spawnSync } from 'child_process'; import { readFileSync } from 'fs'; import path from 'path'; import { fileURLToPath } from 'url';
const ROOT = path.join(path.dirname(fileURLToPath(import.meta.url)), '..', '..');
let pass = 0, fail = 0; const T = (n, ok, x) => { ok ? pass++ : fail++; console.log((ok ? 'PASS ' : 'FAIL ') + n + (!ok && x !== undefined ? ' ' + String(x).slice(0, 300) : '')) };
const py = `
import sys, json; sys.path.insert(0, 'marketing')
import build, render, lib
P = build.load_posters(); m, mod = P[84]
a = render.compose(mod.SPEC, m); b = render.compose(mod.SPEC, dict(m, size='3:4')); c = render.compose(mod.SPEC, dict(m, size='9:16'))
print('DEFAULT', 'width="1080" height="1350"' in a and 'translate(0' not in a)
print('S34', 'height="1440"' in b and 'translate(0 90)' in b)
print('S916', 'height="1920"' in c and 'translate(0 570)' in c and 'fill="#1F5F66"' in c)
try: lib.size_of('1:1'); print('BAD', False)
except KeyError: print('BAD', True)
w = render.compose(mod.SPEC, dict(m, size='2.35:1'))
print('WIDE', 'width="1080" height="460"' in w and 'translate(0' not in w)
print('ROW', build.row(dict(m, size='9:16')).get('size') == '9:16' and 'size' not in build.row(m))
`;
const r = spawnSync('python3', ['-c', py], { cwd: ROOT, encoding: 'utf8' });
const why = (r.stderr || '').trim().split('\n');
if (r.status !== 0) console.log('SKIP 海报尺寸（python3 不可用或依赖缺失）：' + (why.find(l => l.startsWith('本机出图缺')) || why.slice(-1)[0]));
else for (const l of r.stdout.trim().split('\n')) T(`海报尺寸 ${l}`, l.endsWith('True'), l);
// 出图环境（11-30，#522 流程优化 3）：没装 Pillow 也能 import build（缺库才轮得到自检来说）；Mac 只给一次性安装说明、不自动下载；Linux 照旧自动补装。
//   这一段不依赖任何第三方库，Python 3.9 也跑，所以出错记 FAIL、不跳过。
const envPy = `
import sys, os, io, tempfile, subprocess, importlib.util; sys.path.insert(0, 'marketing')
sys.modules['PIL'] = None            # 模拟没装 Pillow
import build
print('IMPORT', True)
calls = []
def fake(*a, **k):
    calls.append(str(a[0])); return subprocess.CompletedProcess(a[0], 1, '', '')
subprocess.run = fake
def exit_msg(f):
    try: f()
    except SystemExit as e: return str(e.code)
    return ''
real_platform, real_version = sys.platform, sys.version_info
d = tempfile.mkdtemp(); build.MAC_FONT_DIRS = [d]; sys.platform = 'darwin'
m = exit_msg(build.ensure_render_deps)
print('MAC_HELP', all(x in m for x in ['Pillow', 'Noto Sans CJK', 'Noto Serif CJK', 'brew install python@3.12', 'brew install --cask font-noto-sans-cjk font-noto-serif-cjk', 'pip install playwright Pillow qrcode', 'playwright install chromium', 'bin/activate']))
print('MAC_NO_DOWNLOAD', calls == [])
for n in ('CJKSymbolsFallback.ttc', 'NotoSerifSC-Regular.otf'): open(os.path.join(d, n), 'w').close()
print('MAC_FONT_STRICT', len([x for x in build.mac_missing() if 'CJK' in x]) == 2)
for n in ('NotoSansCJK.ttc', 'NotoSerifCJKsc-Bold.otf'): open(os.path.join(d, n), 'w').close()
importlib.util.find_spec = lambda n, *a: object()
print('MAC_READY', exit_msg(build.ensure_render_deps) == '' and calls == [])
class NoBrowser:
    class chromium:
        @staticmethod
        def launch(**k): raise RuntimeError('Executable does not exist')
exists = os.path.exists; os.path.exists = lambda p: False
print('MAC_BROWSER', 'playwright install chromium' in exit_msg(lambda: build.launch(NoBrowser)))
os.path.exists = exists
h = tempfile.mkdtemp(); os.mkdir(os.path.join(h, 'posters')); open(os.path.join(h, 'posters', 'p01_a.py'), 'w').write('x = (')
build.HERE = h; sys.version_info = (3, 9, 6, 'final', 0)
m = exit_msg(build.load_posters)
print('OLD_PYTHON', all(x in m for x in ['3.12', '3.9.6', 'p01_a.py', 'brew install python@3.12']))
sys.version_info = real_version; sys.platform = 'linux'; calls.clear()
exit_msg(build.ensure_render_deps)
print('LINUX_AUTO', any('apt-get' in c for c in calls))
`;
const e = spawnSync('python3', ['-c', envPy], { cwd: ROOT, encoding: 'utf8' });
if (e.error) console.log('SKIP 出图环境（没有 python3）');
else { const got = Object.fromEntries(e.stdout.split('\n').map(l => l.split(' ')).filter(a => /^[A-Z_0-9]+$/.test(a[0]) && /^(True|False)$/.test(a[1])));
  for (const k of ['IMPORT', 'MAC_HELP', 'MAC_NO_DOWNLOAD', 'MAC_FONT_STRICT', 'MAC_READY', 'MAC_BROWSER', 'OLD_PYTHON', 'LINUX_AUTO']) T(`出图环境 ${k}`, got[k] === 'True', (e.stderr || '').trim().split('\n').slice(-1)[0]) }
// 收尾脚本（11-30，#522 流程优化 4）：提交说明和 PR 模板不写死某次会话链接、不固定 @ 某个人
const ship = readFileSync(path.join(ROOT, 'marketing', 'poster_ship.sh'), 'utf8');
T('poster_ship.sh 没有写死的会话链接', !/claude\.ai\/code\/session|Claude-Session/.test(ship));
T('poster_ship.sh 不固定 @ 某个账号', !/@(SMG562|MDD1102)\b/.test(ship));
console.log(`\n${pass} passed, ${fail} failed`); process.exit(fail ? 1 : 0);
