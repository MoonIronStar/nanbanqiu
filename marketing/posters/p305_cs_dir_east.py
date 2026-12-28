"""成图海报：画面在 img/ 里（脚本见 marketing/digest/club_social_aerial/：一次性脚本（未入库））。改画面改脚本后重新导出。"""
import base64, os

META = dict(id=305, slug='cs-dir-east', title='以球会友', lines=['以球会友', '俱乐部灯下见'], style=['Club Social', '方向稿'], tone='浅色', demo=False, concept='东方留白，一笔弧线', use='Club Social 正式站有场次后发；草稿，待继续优化', size='3:4')


def svg():
    p = os.path.join(os.path.dirname(__file__), '..', 'img', '305-cs-dir-east.webp')
    d = base64.b64encode(open(p, 'rb').read()).decode()
    return f'<svg xmlns="http://www.w3.org/2000/svg" width="1080" height="1440"><image width="1080" height="1440" href="data:image/webp;base64,{d}"/></svg>'
