"""成图海报：画面在 img/ 里（脚本见 marketing/digest/club_social_aerial/：一次性脚本（未入库））。改画面改脚本后重新导出。"""
import base64, os

META = dict(id=304, slug='cs-dir-modern', title='今晚上场', lines=['今晚', '上场'], style=['Club Social', '方向稿'], tone='彩色', demo=False, concept='现代主义：球场线就是版面', use='Club Social 正式站有场次后发；草稿，待继续优化', size='3:4')


def svg():
    p = os.path.join(os.path.dirname(__file__), '..', 'img', '304-cs-dir-modern.webp')
    d = base64.b64encode(open(p, 'rb').read()).decode()
    return f'<svg xmlns="http://www.w3.org/2000/svg" width="1080" height="1440"><image width="1080" height="1440" href="data:image/webp;base64,{d}"/></svg>'
