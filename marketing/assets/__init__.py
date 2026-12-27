"""资产库：场景 / 角色 / 道具 / 文字层，一律是「参数 → Asset(svg, anchors)」的函数，用 @layer 登记。
锚点（anchors）：ground 地面线 y、light 光源 (x, y)、safe 文字安全区 (x0, y0, x1, y1)，海报配置用 "@图层id.锚点" 引用。
冻结规矩：定稿的资产不再改，要改就加 xxx_v2 另起一个名字（v+1），旧海报不受影响。
"""
from collections import namedtuple

Asset = namedtuple('Asset', 'svg anchors')
REGISTRY = {}


def layer(fn):
    REGISTRY[fn.__name__] = fn
    return fn


def A(svg, **anchors):
    return Asset(svg, anchors)


from . import scenes, characters, props, text, scenery, dusk, newball, court  # noqa: E402,F401  登记全部图层
