"""3D 墨尔本自检：改 场景*.py / p6 / p8 前后各跑一次。4 核约 1 分钟，全过退出码 0，任何一项不过退出码 1。
跑：python3 -B 场景_自检.py                     素材齐、场景能打开、每个机位出小图并和基准比、记录能原样重出
    python3 -B 场景_自检.py --重建              另外断网、只用仓库数据重建整座城，和存着的场景逐项比（动了 p6 / p8 / 素材 时跑，约多 1 分钟）
    python3 -B 场景_自检.py --更新基准=西门大桥  画面是故意改的：看过新图再更新，多个用逗号隔开；「海报」是定稿机位，所有者没点头不要更新"""
import os, shutil, subprocess, sys, tempfile
from concurrent.futures import ThreadPoolExecutor
import numpy as np
from PIL import Image
from 场景 import HERE, VIEWS
SRC = os.path.join(HERE, '素材'); BASE = os.path.join(SRC, '自检基准')
WX = {'丹德农望城': '晴空', '西门大桥': '夜晚', '圣基尔达': '日落', '海湾回望': '阴雨', '望海口': '晨雾', '俯瞰': '晴空'}      # 五种天气都轮到；海报、城南不套天气，保持原样
W, SPP, LIMIT = '270', '4', 200                      # 小图宽、采样、每张限时（秒）
MEAN, SPOT = 1., .005                                # 平均差（0~255）、明显变色的像素占比：换机器有细微噪点，超过才算画面变了
bad = []


def say(ok, what, why=''):
    print('✅' if ok else '❌', what, why, flush=True)
    if not ok: bad.append(what)
    return ok


def run(*a, env=None, limit=LIMIT):
    """跑一个脚本，返回出错说明；没出错返回空。"""
    try: r = subprocess.run([sys.executable, '-B', *a], cwd=HERE, capture_output=True, text=True, timeout=limit, env=env)
    except subprocess.TimeoutExpired: return f'超过 {limit} 秒'
    return '' if r.returncode == 0 else (r.stderr or r.stdout).strip()[-400:] or f'退出码 {r.returncode}'


def diff(a, b):
    a, b = (np.asarray(Image.open(f).convert('RGB')).astype(int) for f in (a, b))
    if a.shape != b.shape: return 255., 1.
    d = abs(a - b); return d.mean(), (d.max(2) > 16).mean()


def shoot(tmp, new):
    def one(n):
        f = os.path.join(tmp, n + '.png'); e = run('场景.py', f, W, SPP, f'--机位={n}', *([f'--天气={WX[n]}'] if n in WX else []))
        return n, f, e or ('' if os.path.exists(f) else '没有输出文件')
    with ThreadPoolExecutor(4) as ex: R = list(ex.map(one, VIEWS))
    for n, f, e in R:
        b = os.path.join(BASE, n + '.png')
        if not say(not e, f'机位「{n}」能出图', e): continue
        if n in new: os.makedirs(BASE, exist_ok=True); shutil.copyfile(f, b); print('   基准已更新，提交前看一眼：', b); continue
        if not say(os.path.exists(b), f'机位「{n}」有基准图', '' if os.path.exists(b) else f'看过图没问题就 --更新基准={n}'): continue
        m, s = diff(f, b); say(m <= MEAN and s <= SPOT, f'机位「{n}」和基准一致', f'平均差 {m:.2f}，变色 {s:.2%}')
    f = os.path.join(tmp, '西门大桥.png')
    if os.path.exists(f):
        g = os.path.join(tmp, '重出.png'); e = run('场景.py', g, f'--重出={f}'); m, s = (255, 1) if e else diff(f, g); say(m <= .1, '按图里的记录能原样重出', e or f'平均差 {m:.2f}')


def city(f):
    """一个场景文件里的所有形状、位置、材质数值、贴图。"""
    import bpy, io
    bpy.ops.wm.open_mainfile(filepath=f); O, M, I = {}, {}, {}
    for o in bpy.data.objects:
        v = np.empty(len(o.data.vertices) * 3 if o.type == 'MESH' else 0, np.float32)
        if len(v): o.data.vertices.foreach_get('co', v)
        O[o.name] = np.r_[np.array(o.matrix_world).ravel(), v]
    for m in bpy.data.materials: M[m.name] = np.array([x for n in m.node_tree.nodes for i in n.inputs if hasattr(i, 'default_value') and not isinstance(i.default_value, str) for x in np.ravel(i.default_value)], np.float32)
    for i in bpy.data.images: I[i.name] = np.asarray(Image.open(io.BytesIO(i.packed_file.data)).convert('RGBA')).astype(np.int16)
    return O, M, I


def rebuild(tmp):
    f = os.path.join(tmp, 're.blend'); off = {k: 'http://127.0.0.1:9' for k in ('https_proxy', 'HTTPS_PROXY', 'http_proxy', 'HTTP_PROXY')}      # 代理指向不存在的端口 = 断网
    e = run('p8_雅拉江山.py', 'far', os.path.join(tmp, 'x.png'), '540', '4', '--tex', '--save=' + f, env={**os.environ, **off, 'no_proxy': '', 'NO_PROXY': ''})
    if not say(not e, '断网也能用仓库数据重建', e): return
    new, old = city(f), city(os.path.join(SRC, '墨尔本3D.blend'))
    for what, a, b, tol in zip(('物体', '材质', '贴图'), new, old, (1e-3, 1e-3, None)):
        d = [k for k in a.keys() | b.keys() if k not in a or k not in b or a[k].shape != b[k].shape or (not np.allclose(a[k], b[k], atol=tol) if tol else abs(a[k] - b[k]).mean() > MEAN)]
        say(not d, f'重建的{what}和存着的场景相同', f'共 {len(b)} 个' if not d else f'{len(d)} 个不同，如 {sorted(d)[:4]}')
    import 场景_天气 as Y                            # 这时打开着的是存着的场景
    m = abs(np.asarray(Y.mask()).astype(int) - np.asarray(Image.open(os.path.join(SRC, '海面.png')).convert('RGB'))).mean(); say(m <= .1, '海面掩膜和底图对得上', f'平均差 {m:.2f}')


if __name__ == '__main__':
    K = dict((a[2:] + '=1').split('=')[:2] for a in sys.argv[1:]); new = [n for n in K.pop('更新基准', '').split(',') if n]; re = K.pop('重建', None)
    if K or set(new) - set(VIEWS): sys.exit(f'不认识：{[*K, *(set(new) - set(VIEWS))]}\n{__doc__}')
    need = ['墨尔本3D.blend', '海面.png', '球场位置_1229.json'] + [f'地形/e_10_{x}_{y}.png' for x in range(922, 927) for y in range(626, 631)]
    lost = [f for f in need if not os.path.exists(os.path.join(SRC, f))]; say(not lost, f'素材齐（{len(need)} 个）', '缺 ' + '、'.join(lost) if lost else '')
    untracked = subprocess.run(['git', '-c', 'core.quotepath=off', 'ls-files', '--others', '--', '素材'], cwd=HERE, capture_output=True, text=True).stdout.split('\n')[:-1]
    say(not untracked, '素材都进了仓库', '还没 git add：' + '、'.join(untracked[:4]) if untracked else '')      # 12-29 海面.png 被 .gitignore 挡在外面，换台机器 6 个机位都出不了图
    with tempfile.TemporaryDirectory() as tmp:
        shoot(tmp, new)
        if re: rebuild(tmp)
    sys.exit(f'❌ {len(bad)} 项没过' if bad else print('✅ 自检全过'))
