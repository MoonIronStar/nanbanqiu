"""3D 墨尔本：打开存好的场景换机位出图，不用重新建模（540 宽小图约 10 秒）。用法、机位小图、坑见 3D场景复用.md。
跑：python3 -B 场景.py 输出.png [宽 540] [采样 12] [--机位=西门大桥] [--天气=晨雾|晴空|日落|阴雨|夜晚] [--cam=x,y,z] [--at=x,y,z] [--lens=41] [--size=16:9]
    [--city=.45 城区缩放] [--fog=起,止,最浓,地面雾] [--court=.2 球场长] [--extra=0 不加配件] [--sun=x,y,z 太阳方向] [--list]
每张图自动记下机位、天气、参数、脚本提交号（图里一份，旁边 输出.json 一份）；原样重出：python3 -B 场景.py 新图.png --重出=旧图.png（或 旧图.json）
坐标：原点市中心，x 东、y 北、z 上。郊外 1 单位 = 5 公里，城区原样是 1 单位 = 1 公里（比郊外大 5 倍），楼高再夸张 2.75 倍。
画面要署名：地图 © OpenStreetMap contributors；地形 Terrain Tiles, © Geoscience Australia"""
import hashlib, json, os, subprocess, sys, time
HERE = os.path.dirname(os.path.abspath(__file__))
# 机位：cam 站哪 / at 看哪 / lens 焦距 / size 宽高比 / city 城区缩放 / fog 雾 / court 球场长 / sun 太阳。没写 city 的 = 原海报场景，不加配件
VIEWS = {
    '海报': dict(cam='-3.45,-1.0,2.35', at='2,.02,.85', lens=41, size='4:5'),
    '城南': dict(cam='-1.6,-4.2,1.5', at='.3,-.4,.4', lens=38, size='5:4'),
    '丹德农望城': dict(cam='9.0,-1.25,1.12', at='0,.05,.02', lens=50, size='4:5', city=.8, fog='4.5,17,.55,.5', court=.26),
    '西门大桥': dict(cam='.36,.50,.52', at='-1.02,-.40,.10', lens=40, size='4:5', city=.45, fog='1.6,7,.7,.22', court=.15),
    '圣基尔达': dict(cam='.72,-.50,.36', at='-.02,-1.42,.10', lens=34, size='4:5', city=.45, fog='1.8,8,.65,.08', court=.15),
    '海湾回望': dict(cam='-.75,-3.1,.55', at='.10,-.5,.20', lens=44, size='4:5', city=.45, fog='2.6,9,.6,.1', court=.15, sun='-6,-2.2,4'),
    '望海口': dict(cam='.9,2.6,2.3', at='-.4,-4,.0', lens=36, size='4:5', city=.45, fog='3,17,.66,.12', court=.18),
    '俯瞰': dict(cam='.5,-.8,30', at='.5,-.79,0', lens=150, size='4:5', city=.45, fog='90,99,.05,0', court=.2),
}

USED = ('场景.py', '场景_配件.py', '场景_天气.py', '素材/墨尔本3D.blend', '素材/海面.png', '素材/球场位置_1229.json', '../digest/osm_melb.json')      # 会影响画面的文件


def sha(*f): return hashlib.sha256(open(os.path.join(HERE, *f), 'rb').read()).hexdigest()[:16]


def stamp():
    """这张图是用哪一版脚本、哪一份素材出的。"""
    git = lambda *a: subprocess.run(['git', '-c', 'core.quotepath=off', *a], cwd=HERE, capture_output=True, text=True).stdout
    dirty = [l[3:] for l in git('status', '--porcelain', '--', *USED).splitlines()]
    return dict(脚本提交=git('rev-parse', 'HEAD').strip() or '不在 git 里', 没提交的改动=dirty, 场景=sha('素材', '墨尔本3D.blend'), 海面=sha('素材', '海面.png'))


def record(f, rec):
    from PIL import Image, PngImagePlugin
    info = PngImagePlugin.PngInfo(); info.add_itxt('nbq', json.dumps(rec, ensure_ascii=False)); im = Image.open(f); im.load(); im.save(f, pnginfo=info)
    with open(os.path.splitext(f)[0] + '.json', 'w') as o: json.dump(rec, o, ensure_ascii=False, indent=1)
    if rec['没提交的改动']: print('注意：这些文件改了还没提交，光凭提交号重出不了这张图：', '、'.join(rec['没提交的改动']))


def recall(f):
    if f.endswith('.json'): return json.load(open(f))
    from PIL import Image
    t = Image.open(f).info.get('nbq')
    if not t: sys.exit(f'{f} 里没有出图记录（转存或压缩会丢），找同名的 .json')
    return json.loads(t)


def main():
    A = [a for a in sys.argv[1:] if not a.startswith('--')]; K = dict((a[2:] + '=1').split('=')[:2] for a in sys.argv[1:] if a.startswith('--'))
    if 'list' in K or not A:
        for n, v in VIEWS.items(): print(n, v)
        return
    old = recall(K['重出']) if '重出' in K else None; now = stamp()
    if old:                                          # 机位的数值也用当时记下的，之后改了预设不影响
        name, base, K = old['机位'], old['预设'], old['参数']; A = [A[0], old['宽'], old['采样']]
        for k in ('脚本提交', '场景', '海面', '没提交的改动'):
            if old[k] != now[k]: print(f'注意：{k} 和当时不同（当时 {old[k]}，现在 {now[k]}），画面可能不一样' + ('；要完全一样先 git checkout 那个提交' if k == '脚本提交' else ''))
    else:
        name = K.pop('机位', '海报')
        if name not in VIEWS: sys.exit(f'没有机位「{name}」，可选：{"、".join(VIEWS)}')
        base = VIEWS[name]
    P = {**base, **K}
    import bpy
    from mathutils import Vector
    V = lambda k: Vector([float(v) for v in P[k].split(',')])
    bpy.ops.wm.open_mainfile(filepath=os.path.join(HERE, '素材', '墨尔本3D.blend')); sc = bpy.context.scene; c = sc.camera
    c.location = V('cam'); c.rotation_euler = (V('at') - c.location).to_track_quat('-Z', 'Y').to_euler(); c.data.lens = float(P['lens'])
    if 'city' in P: c.data.shift_x = c.data.shift_y = 0
    import 场景_配件 as X
    if 'city' in P: X.city_scale(float(P['city']))
    if 'fog' in P: X.fog(*map(float, P['fog'].split(',')))
    if 'city' in P and P.get('extra') != '0': X.dress(c.location, float(P.get('court', .2)))
    w = P.get('天气', '晨雾')
    if 'city' in P or '天气' in P:
        import 场景_天气 as Y
        if w not in Y.SKY: sys.exit(f'没有天气「{w}」，可选：{"、".join(Y.SKY)}')
        Y.apply(w, c)
    if 'sun' in K or 'sun' in P and w != '日落':
        for o in sc.objects:
            if o.type == 'LIGHT': o.rotation_euler = V('sun').to_track_quat('Z', 'Y').to_euler()
    W = int(A[1]) if len(A) > 1 else 540; a, b = map(float, P['size'].split(':')); r = sc.render; r.engine = 'CYCLES'
    r.resolution_x, r.resolution_y, r.resolution_percentage = W, round(W * b / a), 100
    sc.cycles.device = 'CPU'; sc.cycles.samples = int(A[2]) if len(A) > 2 else 12; sc.cycles.use_denoising = True; sc.view_settings.view_transform = 'Standard'
    r.image_settings.file_format = 'PNG'; r.filepath = os.path.abspath(A[0]); bpy.ops.render.render(write_still=True)
    if w == '阴雨': Y.rain(r.filepath)
    record(r.filepath, dict(机位=name, 天气=w, 画风='3D 原图', 宽=W, 采样=sc.cycles.samples, 预设=base, 参数=K, **now, bpy=bpy.app.version_string, 时间=time.strftime('%Y-%m-%d %H:%M:%S %z')))


if __name__ == '__main__': main()
