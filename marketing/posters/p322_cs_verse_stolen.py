"""成图海报：画面在 img/ 里（脚本见 marketing/digest/club_social_aerial/：poem.js / verse.js）。改画面改脚本后重新导出。"""
import base64, os

META = dict(id=322, slug='cs-verse-stolen', title='偷得浮生一局闲', lines=['下班了，', '偷得浮生一局闲'], style=['Club Social', '古句'], tone='深色', demo=False, concept='楼里下班了，场上的灯亮着', use='Club Social 正式站有场次后发；草稿，待继续优化', size='3:4')


def svg():
    p = os.path.join(os.path.dirname(__file__), '..', 'img', '322-cs-verse-stolen.webp')
    d = base64.b64encode(open(p, 'rb').read()).decode()
    return f'<svg xmlns="http://www.w3.org/2000/svg" width="1080" height="1440"><image width="1080" height="1440" href="data:image/webp;base64,{d}"/></svg>'
