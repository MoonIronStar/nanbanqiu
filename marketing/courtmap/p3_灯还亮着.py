"""C「下班了，灯还亮着。」——同一个公园的夜里：草地和树都沉下去，只有球场四盏灯把一块绿照亮，
一串路灯沿小路把人领过去。和 B 是同一个机位、同一个公园，一白一黑成对。"""
import sys, os
sys.path.insert(0, os.path.dirname(os.path.abspath(__file__)))
import common as C, flat
OUT = sys.argv[1] if len(sys.argv) > 1 else '/tmp/pc/p3.jpg'
o = flat.build()
img, _ = flat.night(o)
img = C.grain(img, 2.5)
body = f'''{C.eyebrow('新上线 · 墨尔本公共网球场', 84, 150, C.LIME)}
{C.title(['下班了，', '灯还亮着。'], 80, 250, 84, '#F3EFE4')}
{C.logo(540, 1250, 150)}
<text x="540" y="1318" text-anchor="middle" font-family="{C.SANS}" font-size="13" fill="#FFFFFF" opacity=".5" letter-spacing="4">WWW.NANBANQIU.APP</text>'''
C.compose(img, body, OUT)
print(OUT)
