"""成图海报：画面在 img/ 里（脚本见 marketing/digest/club_social_aerial/：moon.js）。改画面改脚本后重新导出。"""
import base64, os

META = dict(id=312, slug='cs-moon-mirror', title='人约黄昏后雨后倒影', lines=['人约黄昏后', '雨停了，场子见'], style=['Club Social', '黄昏'], tone='深色', demo=False, concept='雨后场地映出球的倒影', use='Club Social 正式站有场次后发；草稿，待继续优化', size='3:4')


def svg():
    p = os.path.join(os.path.dirname(__file__), '..', 'img', '312-cs-moon-mirror.webp')
    d = base64.b64encode(open(p, 'rb').read()).decode()
    return f'<svg xmlns="http://www.w3.org/2000/svg" width="1080" height="1440"><image width="1080" height="1440" href="data:image/webp;base64,{d}"/></svg>'
