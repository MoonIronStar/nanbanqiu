"""成图海报：画面在 img/ 里（脚本见 marketing/digest/club_social_aerial/：aerial.js / hero.js）。改画面改脚本后重新导出。"""
import base64, os

META = dict(id=302, slug='cs-night-bounce', title='一颗球点亮一座城', lines=['一颗球，', '点亮一座城'], style=['Club Social', '夜航'], tone='彩色', demo=False, concept='一颗球在城里逐个球场弹跳（大球，反馈不要放大网球）', use='Club Social 正式站有场次后发；草稿，待继续优化', size='3:4')


def svg():
    p = os.path.join(os.path.dirname(__file__), '..', 'img', '302-cs-night-bounce.webp')
    d = base64.b64encode(open(p, 'rb').read()).decode()
    return f'<svg xmlns="http://www.w3.org/2000/svg" width="1080" height="1440"><image width="1080" height="1440" href="data:image/webp;base64,{d}"/></svg>'
