"""成图海报：画面在 img/ 里（脚本见 marketing/digest/club_social_aerial/：calm.js）。改画面改脚本后重新导出。"""
import base64, os

META = dict(id=307, slug='cs-calm-dusk', title='人约黄昏后初稿', lines=['人约', '黄昏后'], style=['Club Social', '意境'], tone='深色', demo=False, concept='一颗球当月亮，地平线上一片球场；方向获认可', use='Club Social 正式站有场次后发；草稿，待继续优化', size='3:4')


def svg():
    p = os.path.join(os.path.dirname(__file__), '..', 'img', '307-cs-calm-dusk.webp')
    d = base64.b64encode(open(p, 'rb').read()).decode()
    return f'<svg xmlns="http://www.w3.org/2000/svg" width="1080" height="1440"><image width="1080" height="1440" href="data:image/webp;base64,{d}"/></svg>'
