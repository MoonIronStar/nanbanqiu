"""成图海报（定稿）：画面在 img/ 里，脚本 marketing/digest/club_social_aerial/solo.js。改画面改脚本后重新导出。
底图是对话里给的 1024×1536 生成稿，不进仓库：本机 marketing/hires/club-social/solo-source.webp，海报图库里也有一份（搜 solo-source）。"""
import base64, os

META = dict(id=323, slug='cs-solo', title='Club Social', lines=['一个人出门，一群人打球。', '不用凑人，不用组局。', '挑一场附近俱乐部的社交球。'], style=['Club Social', '插画'], tone='深色', demo=False, concept='一个人背着拍走向亮着灯的俱乐部球场', use='Club Social 定稿（01-01）；正式站开关打开后发', size='3:4')


def svg():
    p = os.path.join(os.path.dirname(__file__), '..', 'img', '323-cs-solo.webp')
    d = base64.b64encode(open(p, 'rb').read()).decode()
    return f'<svg xmlns="http://www.w3.org/2000/svg" width="1080" height="1440"><image width="1080" height="1440" href="data:image/webp;base64,{d}"/></svg>'
