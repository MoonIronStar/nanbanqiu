from lib import *
from xmas_candles import poster

META = dict(
    id=291, slug='warm-candles-upright', title='有你在，真好（暖光直立）', lines=['有你在，', '真好。'],
    style=['圣诞', '烛光', '陪伴', '暖心'], tone='亮色', demo=False, size='3:4',
    concept='两支象牙白蜡烛和一颗网球（暖光直立版）；讲陪伴和温暖',
    use='圣诞节小红书 / 朋友圈祝福图',
)


def svg():
    html = page(poster('暖光', True))
    old, new = f'height="{H}" viewBox="0 0 {W} {H}"', f'height="1440" viewBox="0 0 {W} 1440"'
    assert old in html
    return html.replace(old, new)
