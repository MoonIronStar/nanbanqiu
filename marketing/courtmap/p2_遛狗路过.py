"""B「遛狗路过好几次，才发现是球场。」——下午的公园俯拍：一条弯的小路引到树林边的一片公共球场，
一棵树压住球场一角；路上一个人牵着狗，正从球场边走过。"""
import sys, os
sys.path.insert(0, os.path.dirname(os.path.abspath(__file__)))
import common as C, flat
OUT = sys.argv[1] if len(sys.argv) > 1 else '/tmp/pc/p2.jpg'
o = flat.build()
img = C.grain(flat.day(o), 2.5)
body = f'''{C.eyebrow('新上线 · 墨尔本公共网球场', 84, 150, C.GREEN)}
{C.title(['遛狗路过好几次，', '才发现是球场。'], 80, 250, 74, C.DEEP)}
<rect x="0" y="1196" width="1080" height="154" fill="{C.DEEP}"/>
{C.logo(540, 1250, 150)}
<text x="540" y="1318" text-anchor="middle" font-family="{C.SANS}" font-size="13" fill="#FFFFFF" opacity=".55" letter-spacing="4">WWW.NANBANQIU.APP</text>'''
C.compose(img, body, OUT)
print(OUT)
