"""成图海报：画面在 img/ 里（脚本见 marketing/digest/club_social_aerial/：moon.js）。改画面改脚本后重新导出。"""
import base64, os

META = dict(id=311, slug='cs-moon-rise', title='人约黄昏后月初升', lines=['人约', '黄昏后'], style=['Club Social', '黄昏'], tone='深色', demo=False, concept='巨球从球场尽头升起（大球）', use='Club Social 正式站有场次后发；草稿，待继续优化', size='3:4')


def svg():
    p = os.path.join(os.path.dirname(__file__), '..', 'img', '311-cs-moon-rise.webp')
    d = base64.b64encode(open(p, 'rb').read()).decode()
    return f'<svg xmlns="http://www.w3.org/2000/svg" width="1080" height="1440"><image width="1080" height="1440" href="data:image/webp;base64,{d}"/></svg>'
