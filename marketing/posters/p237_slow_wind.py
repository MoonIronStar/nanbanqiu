from lib import *
from mx import copy
from assets.scenery import wind_lines, sky_ground, dotted_arc

META = dict(
    id=237, slug='slow-wind', title='交给风。', lines=['球打出去以后，', '剩下的交给风。'],
    style=['慢球', '极简', '排版'], tone='亮色', demo=False,
    concept='很大的一片淡青天，几道长长的风线，一颗小小的球飞得很远，下面是一线绿地。人小天地大。',
    use='慢球系列 · 08；发球 / 放下结果',
)


def svg():
    wind = wind_lines(((-40, 520), (120, 640), (-80, 760), (260, 470), (40, 880)), q=(320, -70), e=(700, 20), op=.28).svg
    p = [sky_ground(237, sky=(('0', '#E6F2E6'), ('1', '#F7F1DD')), part='sky').svg, wind,
         dotted_arc('M260 960 Q540 600 840 560').svg,
         ball('a', 856, 556, 30),
         sky_ground(237, horizon=1010, part='ground').svg]
    copy(p, 8, META['lines'], ink='#14231B', sub_c='#2B3A3A', mark_c='#F7EBD6')
    return page(''.join(p))
