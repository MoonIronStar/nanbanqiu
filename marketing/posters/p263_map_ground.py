from lib import *
import mapkit

META = dict(
    id=263, slug='map-ground', title='附近有局', lines=['附近有局，', '随时开打。'],
    style=['信息图', '地图', '玉绿'], tone='亮色', demo=True,
    concept='真实墨尔本地图像大地一样出血，透视向海湾缩进；球场是立在地面上的荧光网球，脚下涟漪，只标一处「周六 08:00 · 缺 2 位」',
    use='讲「地图找附近球局」，纵深、冲击力最强的一版',
)
def svg(): return mapkit.poster('ground', 'jade')
