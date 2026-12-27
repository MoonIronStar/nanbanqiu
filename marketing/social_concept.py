"""Club Social 概念海报（292–295）公共部分：3:4 画布直接用 1080×1440 坐标。"""
from lib import *
import footer


def wrap(body, bg):
    # page() 会把内容整体下移 90（按 4:5 贴底），这里抵消，直接按 1440 高作画
    return page(f'<g transform="translate(0 -90)">{body}</g>', bg=bg, size='3:4')


def title(text, sub_text, color, sub_color, y=190, size=66):
    return (f'<text x="543" y="100" text-anchor="middle" font-family="{SANS}" font-weight="600" font-size="19" letter-spacing="7" fill="{sub_color}">CLUB SOCIAL</text>'
            f'<text x="543" y="{y}" text-anchor="middle" font-family="{SERIF}" font-weight="700" font-size="{size}" letter-spacing="6" fill="{color}">{text}</text>'
            f'<text x="541" y="{y + 62}" text-anchor="middle" font-family="{SANS}" font-size="25" letter-spacing="3" fill="{sub_color}">{sub_text}</text>')


def foot(color='#F7EBD6', ring='#0B3B2A'):
    return (footer.mark(1358, color, size=.8, ring=ring, shadow=False)
            + f'<text x="542" y="1402" text-anchor="middle" font-family="{SANS}" font-size="17" letter-spacing="3" fill="{color}" opacity=".78">www.NanBanQiu.app</text>')
