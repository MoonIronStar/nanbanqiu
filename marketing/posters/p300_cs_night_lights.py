"""成图海报：画面在 img/ 里（脚本见 marketing/digest/club_social_aerial/：aerial.js / hero.js）。改画面改脚本后重新导出。"""
import base64, os

META = dict(id=300, slug='cs-night-lights', title='万家灯火里有几盏是球场', lines=['万家灯火里，', '有几盏是球场'], style=['Club Social', '夜航'], tone='深色', demo=False, concept='航拍夜景重排版：亮灯的球场讲故事', use='Club Social 正式站有场次后发；草稿，待继续优化', size='3:4')


def svg():
    p = os.path.join(os.path.dirname(__file__), '..', 'img', '300-cs-night-lights.webp')
    d = base64.b64encode(open(p, 'rb').read()).decode()
    return f'<svg xmlns="http://www.w3.org/2000/svg" width="1080" height="1440"><image width="1080" height="1440" href="data:image/webp;base64,{d}"/></svg>'
