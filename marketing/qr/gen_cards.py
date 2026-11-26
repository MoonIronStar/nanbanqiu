"""四张海报卡（只放二维码，中心不放球）：python3 marketing/qr/gen_cards.py，先跑 gen_qr.py"""
import os
from PIL import Image, ImageDraw, ImageFont
HERE=os.path.dirname(os.path.abspath(__file__)); S=3
INK=(14,81,57); LIME=(207,236,69); CREAM=(251,253,243); PAPER=(244,248,228); LIMEBG=(238,247,200)
G1,G2=(30,126,89),(14,81,57)
FP=next(p for p in ["/usr/share/fonts/opentype/noto/NotoSansCJK-Bold.ttc","/usr/share/fonts/truetype/noto/NotoSansCJK-Bold.ttc","/usr/share/fonts/truetype/wqy/wqy-zenhei.ttc"] if os.path.exists(p))
W,H=1200,1540
def font(n): return ImageFont.truetype(FP,n)
def grad(w,h):
    im=Image.new("RGB",(w,h)); px=im.load()
    for y in range(h):
        for x in range(w):
            t=(x/w+y/h)/2; px[x,y]=tuple(int(G1[i]+(G2[i]-G1[i])*t) for i in range(3))
    return im
def rounded(im,r):
    m=Image.new("L",(im.width*S,im.height*S),0); ImageDraw.Draw(m).rounded_rectangle([0,0,im.width*S-1,im.height*S-1],radius=r*S,fill=255)
    im=im.convert("RGBA"); im.putalpha(m.resize(im.size,Image.LANCZOS)); return im
def qr(name,size): return Image.open(f"{HERE}/qr_{name}.png").convert("RGB").resize((size,size),Image.LANCZOS)
def ctext(d,y,t,f,fill):
    w=d.textlength(t,font=f); d.text(((W-w)/2,y),t,font=f,fill=fill)
def make(bg,qname,qsize,qy,radius,title_col,sub_col,url_col,out,title_y=110,frame=None):
    im=bg.copy().convert("RGB"); d=ImageDraw.Draw(im)
    ctext(d,title_y,"南伴球",font(150),title_col)
    ctext(d,title_y+190,"墨尔本华人网球约局",font(46),sub_col)
    q=rounded(qr(qname,qsize),radius)
    if frame:
        f=rounded(Image.new("RGB",(qsize+40,qsize+40),frame),radius+20); im.paste(f,((W-qsize-40)//2,qy-20),f)
    im.paste(q,((W-qsize)//2,qy),q)
    d=ImageDraw.Draw(im)
    ctext(d,qy+qsize+70,"扫码打开",font(60),sub_col)
    ctext(d,qy+qsize+160,"www.banbanqiu.app",font(46),url_col)
    im.save(f"{HERE}/{out}"); print(out)
# A 深绿渐变底 · 液态渐变码（奶白框）
make(grad(W,H),"2-渐变液态-无中心",900,420,60,CREAM,LIME,CREAM,"海报卡A-深绿底液态.png",frame=CREAM)
# B 浅米底 · 深绿圆点码，整张偏清爽
make(Image.new("RGB",(W,H),PAPER),"5-深绿圆点-无中心",900,420,60,INK,(30,126,89),INK,"海报卡B-浅米底圆点.png")
# C 荧光浅底 · 深绿底圆点码做成圆角深色块
make(Image.new("RGB",(W,H),LIMEBG),"14-深绿底圆点-无中心",900,420,70,INK,(30,126,89),INK,"海报卡C-荧光底深绿块.png")
# D 深绿渐变整张 · 奶白圆点 + 荧光文案
make(grad(W,H),"20-液态深绿底-无中心",900,420,60,LIME,CREAM,LIME,"海报卡D-深绿底奶白液态.png",frame=LIME)
