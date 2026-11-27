from lib import *
import mapkit

META = dict(
    id=261, slug='map-ping', title='附近有局', lines=['附近有局，', '随时开打。'],
    style=['信息图', '地图', '鼠尾草'], tone='亮色', demo=True,
    concept='一颗大网球当窗口：窗内是清晰的真实墨尔本地图（OSM），窗外同一张地图雾化成鼠尾草绿；球缝半透明，球场是荧光小球加涟漪，只标一处「周六 08:00 · 缺 2 位」',
    use='讲「地图找附近球局」；每日球局推广图 S14 热度地形的宣传版',
)
def svg(): return mapkit.poster('ball', '鼠尾草')
