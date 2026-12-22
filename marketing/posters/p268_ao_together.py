import os, base64
from lib import *  # 品牌常量和绘图工具，用法见 .claude/skills/nanbanqiu-poster/SKILL.md
import el          # 官方标志 M-04

# 「外部画面 + 品牌排版」型：画面是外部生图工具出的底图（assets/img/ao_together_base.webp），
# 本文件只负责叠官方标志 + 一行副文案，不重画画面。流程见 .claude/skills/nanbanqiu-poster/外部画面+品牌排版.md
META = dict(
    id=268, slug='ao-together', title='一起看澳网', lines=['一起看澳网'],
    style=['插画', '看球'], tone='亮色', demo=False, size='2:3',
    concept='澳网看台：小狗和小猫并排看球，云写成 AO，网球划过天空；底部居中落款 官方横式标志 + 查日程·看球星·找搭子',
    use='「一起看澳网」活动 / 看球功能推广；朋友圈、小红书竖图（原图 2:3，导出 4K 另见 hires）',
)
BASE = os.path.join(os.path.dirname(os.path.abspath(__file__)), '..', 'assets', 'img', 'ao_together_base_clean.webp')   # 已抹掉原画死的标题（天空渐变补齐）
DY = 270   # 2:3 画布 1620 − 4:5 画布 1350：lib.page 会把内容下移 DY，这里用负偏移让底图顶到真实顶部


# 标题：所有者给的蓝色粗笔刷手写字（assets/img/ao_title_brush.png，已抠底；不加硬描边，用柔和白光晕托字，和天空融在一起）
TITLE_IMG = os.path.join(os.path.dirname(os.path.abspath(__file__)), '..', 'assets', 'img', 'ao_title_brush.png')


def title_svg():
    from PIL import Image
    w0, h0 = Image.open(TITLE_IMG).size
    w = 560; h = w * h0 / w0
    cx, cy = 535, 640                      # 真实画布坐标，中心
    b64 = base64.b64encode(open(TITLE_IMG, 'rb').read()).decode()
    return (f'<g transform="rotate(-3 {cx} {cy - DY})">'
            f'<image href="data:image/png;base64,{b64}" x="{cx - w/2}" y="{cy - DY - h/2:.0f}" width="{w}" height="{h:.0f}" '
            f'style="filter:drop-shadow(0 0 5px rgba(255,255,255,.85)) drop-shadow(0 0 14px rgba(255,255,255,.55))"/></g>')


def svg():
    b64 = base64.b64encode(open(BASE, 'rb').read()).decode()
    # 画布 1080×1620，底图 1024×1536 等比放大到铺满（×1.0547）；下面坐标是真实坐标，减 DY 抵消 page 的下移
    logo_w = 188                      # 官方横式 M-04，宽 188（高约 40），定稿口味：小而克制
    ytag = 1620 - 65 - DY             # 副文案基线
    ylogo = 1620 - 65 - 26 - 40 / 2 - DY - 14
    body = f'''
<image href="data:image/webp;base64,{b64}" x="0" y="{-DY}" width="1080" height="1620" preserveAspectRatio="xMidYMid slice"/>
<defs><linearGradient id="aoft" x1="0" y1="0" x2="0" y2="1"><stop offset="0" stop-color="#081C50" stop-opacity="0"/><stop offset="1" stop-color="#081C50" stop-opacity=".5"/></linearGradient></defs>
<rect x="0" y="{1620 - 274 - DY}" width="1080" height="274" fill="url(#aoft)"/>
{title_svg()}
{el.use('M-04', 540, ylogo, logo_w)}
<text x="545" y="{ytag}" text-anchor="middle" font-family="{SANS}" font-size="17" letter-spacing="10.5" fill="#fff" opacity=".9">查日程 · 看球星 · 找搭子</text>'''
    return page(body, size='2:3')
