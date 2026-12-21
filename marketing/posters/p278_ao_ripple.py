from lib import *
import footer
META = dict(id=278, slug='ao-ripple', title='一起看澳网 · 第一时间', lines=['一起看澳网'], style=['澳网季','极简'], tone='深色', demo=False,
    concept='一颗球落下，涟漪一圈圈扩散，圈上落着收到消息的人', use='一起看澳网 概念海报：有更新，第一个告诉你')
def svg():
    random.seed(278); cx, cy = 540, 720; rings = ''; ppl = ''
    for k in range(1, 7):
        r = 80 + 80*k
        rings += f'<circle cx="{cx}" cy="{cy}" r="{r}" fill="none" stroke="#D8F73F" stroke-width="{3 if k<3 else 2}" opacity="{.9-.13*k:.2f}"/>'
        for _ in range(k+1):
            a = random.uniform(0, 6.28); ppl += f'<circle cx="{cx+r*math.cos(a):.0f}" cy="{cy+r*math.sin(a):.0f}" r="{7 if k<4 else 6}" fill="#fff" opacity="{.95-.1*k:.2f}"/>'
    body = f'''<defs><radialGradient id="bg278" cx="50%" cy="56%" r="70%"><stop offset="0" stop-color="#16399F"/><stop offset="1" stop-color="#050F36"/></radialGradient></defs>
<rect width="{W}" height="{H}" fill="url(#bg278)"/>{rings}{ppl}
<circle cx="{cx}" cy="{cy}" r="70" fill="#D8F73F" opacity=".4" filter="url(#bl14)"/>{ball('rp', cx, cy, 36, -20)}
<text x="84" y="150" font-family="{SERIF}" font-weight="900" font-size="60" letter-spacing="4" fill="#fff">一起看澳网</text>
<text x="86" y="204" font-family="{SANS}" font-size="26" letter-spacing="6" fill="#D8F73F">有更新，第一个告诉你</text>
{footer.mark(1274, "#fff")}{grain(.12)}'''
    return page(body)
