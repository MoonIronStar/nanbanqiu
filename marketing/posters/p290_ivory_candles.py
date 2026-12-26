from lib import *
from xmas_candles import poster

META = dict(
    id=290, slug='ivory-candles', title='有你在，真好（象牙白）', lines=['有你在，', '真好。'],
    style=['圣诞', '烛光', '陪伴', '暖心'], tone='浅色', demo=False, size='3:4',
    concept='两支象牙白蜡烛和一颗网球（象牙白版）；讲陪伴和温暖',
    use='圣诞节小红书 / 朋友圈祝福图',
)


def svg():
    html = page(poster('象牙白', False))
    old, new = f'height="{H}" viewBox="0 0 {W} {H}"', f'height="1440" viewBox="0 0 {W} 1440"'
    assert old in html
    return html.replace(old, new)
