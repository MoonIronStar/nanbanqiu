"""配置渲染器：海报 = 约十几行数据。spec = dict(seed, layers=[{a:资产名, id:可选, ...参数}, ...])。
参数值写 "@图层id.锚点" 引用前面图层的锚点（如 "@scene.light"）；headline 不写 lines 时取 META['lines']。
cache_key(spec) = 配置 + 全部资产源码的哈希，没变就不重画（build.py 用）。
"""
import copy, glob, hashlib, json, os, random
from lib import page
from assets import REGISTRY

HERE = os.path.dirname(os.path.abspath(__file__))


def _sources():
    fs = sorted(glob.glob(os.path.join(HERE, 'assets', '*.py'))) + [os.path.join(HERE, '..', 'icons', 'icon.svg')] + [os.path.join(HERE, f) for f in ('lib.py', 'mao2.py', 'mao3.py', 'render.py')]
    return b''.join(open(f, 'rb').read() for f in fs)


def cache_key(spec, extra=b''):
    return hashlib.sha1(json.dumps(spec, sort_keys=True, ensure_ascii=False).encode() + _sources() + extra).hexdigest()[:16]


def apply_variant(spec, diff):
    """变体 = 基础配置 + 差异：diff = {图层id: {参数: 新值}}，只覆盖写到的字段。"""
    s = copy.deepcopy(spec)
    for lid, kv in diff.items():
        hit = [l for l in s['layers'] if l.get('id') == lid]
        if not hit: raise KeyError(f'变体里的图层 {lid} 不在配置里')
        hit[0].update(kv)
    return s


def _resolve(v, anchors):
    if isinstance(v, str) and v.startswith('@'):
        lid, name = v[1:].split('.'); return anchors[lid][name]
    if isinstance(v, list): return [_resolve(x, anchors) for x in v]
    return v


def compose(spec, meta=None):
    random.seed(spec.get('seed', 0))
    out, anchors, tops = [], {}, []
    for l in spec['layers']:
        kw = {k: _resolve(v, anchors) for k, v in l.items() if k not in ('a', 'id')}
        if l['a'] == 'headline' and 'lines' not in kw and meta: kw['lines'] = meta['lines']
        asset = REGISTRY[l['a']](**kw)
        out.append(asset.svg)
        if 'top' in asset.anchors: tops.append(asset.anchors['top'])  # 场景顶部色：高于 4:5 的预设用它补上方
        if 'id' in l: anchors[l['id']] = asset.anchors
    return page('\n'.join(out), spec.get('bg', '#000'), (meta or {}).get('size') or spec.get('size', '4:5'), spec.get('top') or (tops[0] if tops else None))
