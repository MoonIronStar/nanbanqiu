from lib import *
import footer
META = dict(id=281, slug='ao-gaze', title='一起看澳网 · 同一个方向', lines=['一起看澳网'], style=['澳网季','极简'], tone='深色', demo=False,
    concept='满屏小点，每个点伸出一小截线，全都指向中央那颗球', use='一起看澳网 概念海报：所有人看向同一处')
def svg():
    random.seed(281); cx, cy = 540, 700; g = ''
    for r in range(15):
        for c in range(15):
            x = 60 + c*68.5; y = 282 + r*68.5
            d = math.hypot(cx-x, cy-y)
            if d < 110: continue
            ux, uy = (cx-x)/d, (cy-y)/d
            hot = random.random() < .08
            col = '#D8F73F' if hot else '#fff'
            g += f'<line x1="{x:.1f}" y1="{y:.1f}" x2="{x+ux*22:.1f}" y2="{y+uy*22:.1f}" stroke="{col}" stroke-width="3" stroke-linecap="round" opacity="{.85 if hot else .35+.3*random.random():.2f}"/><circle cx="{x:.1f}" cy="{y:.1f}" r="6" fill="{col}" opacity="{.95 if hot else .6:.2f}"/>'
    body = f'''<defs><radialGradient id="bg281" cx="50%" cy="52%" r="70%"><stop offset="0" stop-color="#16399F"/><stop offset="1" stop-color="#050F36"/></radialGradient></defs>
<rect width="{W}" height="{H}" fill="url(#bg281)"/>{g}
<circle cx="{cx}" cy="{cy}" r="90" fill="#D8F73F" opacity=".35" filter="url(#bl14)"/>{ball('gz', cx, cy, 50, -20)}
<text x="84" y="150" font-family="{SERIF}" font-weight="900" font-size="60" letter-spacing="4" fill="#fff">一起看澳网</text>
<text x="86" y="204" font-family="{SANS}" font-size="26" letter-spacing="6" fill="#D8F73F">一月，都看向同一个地方</text>
{footer.mark(1274, "#fff")}{grain(.12)}'''
    return page(body)
