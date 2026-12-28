"""成图海报：画面在 img/ 里（脚本见 marketing/digest/club_social_aerial/：poem.js / verse.js）。改画面改脚本后重新导出。"""
import base64, os

META = dict(id=315, slug='cs-poem-lanshan', title='灯火阑珊处', lines=['灯火阑珊处', '蓦然回首，球场还亮着'], style=['Club Social', '古句'], tone='深色', demo=False, concept='暮色小路尽头一片亮着的场', use='Club Social 正式站有场次后发；草稿，待继续优化', size='3:4')


def svg():
    p = os.path.join(os.path.dirname(__file__), '..', 'img', '315-cs-poem-lanshan.webp')
    d = base64.b64encode(open(p, 'rb').read()).decode()
    return f'<svg xmlns="http://www.w3.org/2000/svg" width="1080" height="1440"><image width="1080" height="1440" href="data:image/webp;base64,{d}"/></svg>'
