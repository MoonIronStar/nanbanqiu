import base64, os

META = dict(
    id=286, slug='court-map', title='免费的球场，其实挺多的', lines=['免费的球场，其实挺多的。', '墨尔本公共网球场地图 · 第一期上线'],
    style=['地图', '纸张质感', '球场绿'], tone='深色', demo=False, size='3:4',
    concept='一张轻折的墨尔本纸地图摊在绿色球场上，绿色小球场落在各自的区，底线下方是处数与落款',
    use='公共球场地图第一期上线（小红书竖图；高清见 hires/286-court-map_2160x2880.webp）',
)

# 定稿图由本机的 canvas 脚本生成（地图原始数据约 6MB，不进仓库），这里直接引用高清定稿；地图 © OpenStreetMap。
SRC = os.path.join(os.path.dirname(__file__), '..', 'hires', '286-court-map_2160x2880.webp')


def svg():
    data = base64.b64encode(open(SRC, 'rb').read()).decode()
    return ('<svg xmlns="http://www.w3.org/2000/svg" width="1080" height="1440" viewBox="0 0 1080 1440">'
            f'<image width="1080" height="1440" href="data:image/webp;base64,{data}"/></svg>')
