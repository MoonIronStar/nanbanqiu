"""南伴球二维码多样式生成：python3 marketing/qr/gen_qr.py  （依赖 qrcode、Pillow）"""
import math, os, qrcode
from PIL import Image, ImageDraw, ImageChops
URL = "https://www.banbanqiu.app"
HERE = os.path.dirname(os.path.abspath(__file__))
ICON = os.path.join(HERE, "../../icons/icon-512.png")
G1, G2 = (30,126,89), (14,81,57)   # logo 渐变深绿
INK = (14,81,57); LIME=(207,236,69); CREAM=(251,253,243); PAPER=(244,248,228)
S = 4  # 超采样
def matrix():
    q = qrcode.QRCode(error_correction=qrcode.constants.ERROR_CORRECT_H, border=0)
    q.add_data(URL); q.make(fit=True); return q.get_matrix()
M = matrix(); N = len(M)
def is_finder(r,c): return (r<7 and c<7) or (r<7 and c>=N-7) or (r>=N-7 and c<7)
def grad(size, a=G1, b=G2):
    g = Image.linear_gradient("L").resize((size,size)).rotate(45, expand=False)
    return Image.composite(Image.new("RGB",(size,size),b), Image.new("RGB",(size,size),a), g)
def diag_grad(size, a, b):
    im = Image.new("RGB",(size,size)); px = im.load()
    for y in range(size):
        for x in range(size):
            t=(x+y)/(2*size-2); px[x,y]=tuple(int(a[i]+(b[i]-a[i])*t) for i in range(3))
    return im
def ball(d, cx, cy, r, rot=0):
    d.ellipse([cx-r,cy-r,cx+r,cy+r], fill=LIME)
def seam_ball(im, cx, cy, r, rot):
    """网球：荧光绿球 + 两道奶白缝线"""
    sz=int(r*2)+2; layer=Image.new("RGBA",(sz*S,sz*S),(0,0,0,0)); d=ImageDraw.Draw(layer)
    R=r*S; c=sz*S/2
    d.ellipse([c-R,c-R,c+R,c+R], fill=LIME+(255,))
    seam=Image.new("RGBA",layer.size,(0,0,0,0)); sd=ImageDraw.Draw(seam)
    w=max(2,int(R*0.12))
    for sgn in (-1,1):
        pts=[]
        for i in range(41):
            t=-1+2*i/40; y=t*R*0.74; x=sgn*(R*0.66-R*0.42*(1-t*t)*1.0)
            x=sgn*(R*0.70 - R*0.40*(1-t*t))
            pts.append((c+x,c+y))
        sd.line(pts, fill=CREAM+(255,), width=w, joint="curve")
        for p in (pts[0],pts[-1]): sd.ellipse([p[0]-w/2,p[1]-w/2,p[0]+w/2,p[1]+w/2], fill=CREAM+(255,))
    seam=seam.rotate(rot, resample=Image.BICUBIC)
    mask=Image.new("L",layer.size,0); ImageDraw.Draw(mask).ellipse([c-R,c-R,c+R,c+R], fill=255)
    seam.putalpha(ImageChops.multiply(seam.getchannel("A"), mask))
    layer.alpha_composite(seam)
    layer=layer.resize((sz,sz), Image.LANCZOS)
    im.paste(layer,(int(cx-sz/2),int(cy-sz/2)),layer)
def logo(px):
    ic=Image.open(ICON).convert("RGBA").resize((px,px), Image.LANCZOS)
    m=Image.new("L",(px*S,px*S),0); ImageDraw.Draw(m).rounded_rectangle([0,0,px*S-1,px*S-1], radius=px*S*0.22, fill=255)
    m=m.resize((px,px), Image.LANCZOS); ic.putalpha(m); return ic
def render(name, *, bg, fg, shape, finder, center, canvas_card=None, grad_fg=False, W=1200):
    cell=(W*0.78)/ (N)
    pad=(W-cell*N)/2
    big=W*S
    img=Image.new("RGB",(big,big),bg if not isinstance(bg,str) else CREAM)
    if bg=="grad": img=diag_grad(W,G1,G2).resize((big,big))
    d=ImageDraw.Draw(img)
    c=cell*S; p=pad*S
    # 前景层（单独画便于渐变着色）
    mask=Image.new("L",(big,big),0); md=ImageDraw.Draw(mask)
    clear = (int(N*0.24)|1) if center else 0
    lo=(N-clear)//2; hi=lo+clear
    for r in range(N):
        for k in range(N):
            if not M[r][k] or is_finder(r,k): continue
            if center and lo<=r<hi and lo<=k<hi: continue
            x=p+k*c; y=p+r*c
            if shape=="dot": md.ellipse([x+c*.08,y+c*.08,x+c*.92,y+c*.92], fill=255)
            elif shape=="round":
                md.rounded_rectangle([x+c*.04,y+c*.04,x+c*.96,y+c*.96], radius=c*.32, fill=255)
            elif shape=="sq": md.rectangle([x,y,x+c,y+c], fill=255)
            elif shape=="liquid":
                # 连成一体的圆角：邻居存在则该侧不圆
                def f(a,b): return 0<=a<N and 0<=b<N and M[a][b] and not is_finder(a,b)
                u,dn,l,rr=f(r-1,k),f(r+1,k),f(r,k-1),f(r,k+1)
                rad=c*.5; x0,y0,x1,y1=x,y,x+c,y+c
                md.rectangle([x0,y0,x1,y1], fill=255)
                for (cond,cx,cy,box) in [
                    (not(u or l),x0,y0,(x0,y0,x0+rad,y0+rad)),(not(u or rr),x1,y0,(x1-rad,y0,x1,y0+rad)),
                    (not(dn or l),x0,y1,(x0,y1-rad,x0+rad,y1)),(not(dn or rr),x1,y1,(x1-rad,y1-rad,x1,y1))]:
                    if cond:
                        md.rectangle(box, fill=0)
                        ccx = box[0]+rad if cx==x0 else box[0]
                        ccy = box[1]+rad if cy==y0 else box[1]
                        md.pieslice([ccx-rad,ccy-rad,ccx+rad,ccy+rad],0,360,fill=255)
    # 定位点
    fm=Image.new("L",(big,big),0); fd=ImageDraw.Draw(fm)
    for (r0,c0) in [(0,0),(0,N-7),(N-7,0)]:
        x=p+c0*c; y=p+r0*c
        if finder=="ring":      # 圆角方环 + 圆角实心
            fd.rounded_rectangle([x,y,x+7*c,y+7*c], radius=c*1.3, fill=255)
            fd.rounded_rectangle([x+c,y+c,x+6*c,y+6*c], radius=c*0.6, fill=0)
            fd.rounded_rectangle([x+2*c,y+2*c,x+5*c,y+5*c], radius=c*0.9, fill=255)
        elif finder=="circle":
            fd.rounded_rectangle([x,y,x+7*c,y+7*c], radius=c*1.8, fill=255); fd.rounded_rectangle([x+c,y+c,x+6*c,y+6*c], radius=c*0.9, fill=0)
            fd.ellipse([x+2*c,y+2*c,x+5*c,y+5*c], fill=255)
        elif finder=="square":
            fd.rectangle([x,y,x+7*c,y+7*c], fill=255); fd.rectangle([x+c,y+c,x+6*c,y+6*c], fill=0)
            fd.rectangle([x+2*c,y+2*c,x+5*c,y+5*c], fill=255)
    mask=ImageChops.lighter(mask,fm)
    if grad_fg: fgimg=diag_grad(W,G1,G2).resize((big,big))
    else: fgimg=Image.new("RGB",(big,big),fg)
    img.paste(fgimg,(0,0),mask)
    img=img.resize((W,W), Image.LANCZOS)
    # 中心：logo（带底色圆角托）
    if center:
        cs=clear*cell; lp=int(cs*0.94)
        cx=cy=W/2
        if center=="balls":   # 只放 logo 里的两颗球，无底框
            R=cs*0.50
            ring=INK if bg!="grad" else CREAM
            d2=ImageDraw.Draw(img)
            for (dx,dy,r,rot) in [(-.17,-.17,R*.62,-22),(.20,.19,R*.40,28)]:
                x,y=cx+dx*cs,cy+dy*cs
                # 先用背景色挖一圈留白，再画球，保证和码点不粘连
                d2.ellipse([x-r-6,y-r-6,x+r+6,y+r+6],fill=(bg if bg!="grad" else G2))
                if bg!="grad": d2.ellipse([x-r-3,y-r-3,x+r+3,y+r+3],fill=INK)
                seam_ball(img,x,y,r,rot)
    # 三个定位点中心放小网球（可选）
    return img
def card(qr, title, bg_card=G2, W=1200):
    """海报卡：深绿底 + 奶白圆角面板放二维码 + 文案"""
    H=int(W*1.28); im=Image.new("RGB",(W,H)); 
    base=diag_grad(W,G1,G2).resize((W,H)); im.paste(base)
    big=Image.new("RGBA",(W*S//2,H*S//2),(0,0,0,0))
    d=ImageDraw.Draw(im)
    # 两个装饰网球
    seam_ball(im, int(W*.12), int(H*.10), 110, -22); seam_ball(im, int(W*.90), int(H*.06), 60, 28)
    pw=int(W*.80); px=(W-pw)//2; py=int(H*.20)
    panel=Image.new("RGBA",(pw*S,pw*S),(0,0,0,0)); ImageDraw.Draw(panel).rounded_rectangle([0,0,pw*S-1,pw*S-1],radius=pw*S*.07,fill=CREAM+(255,))
    panel=panel.resize((pw,pw),Image.LANCZOS); im.paste(panel,(px,py),panel)
    q=qr.resize((int(pw*.9),int(pw*.9)),Image.LANCZOS); im.paste(q,(px+(pw-q.width)//2,py+(pw-q.height)//2))
    return im
def text_overlay(im):
    from PIL import ImageFont
    fp=None
    for c in ["/usr/share/fonts/opentype/noto/NotoSansCJK-Bold.ttc","/usr/share/fonts/truetype/noto/NotoSansCJK-Bold.ttc","/usr/share/fonts/truetype/wqy/wqy-zenhei.ttc","/usr/share/fonts/truetype/droid/DroidSansFallbackFull.ttf"]:
        if os.path.exists(c): fp=c;break
    if not fp: return im
    W,H=im.size; d=ImageDraw.Draw(im)
    f1=ImageFont.truetype(fp,int(W*.075)); f2=ImageFont.truetype(fp,int(W*.036))
    t="南伴球"; w=d.textlength(t,font=f1); d.text(((W-w)/2,int(H*.045)),t,font=f1,fill=CREAM)
    t2="扫码打开 · 墨尔本华人网球约局"; w=d.textlength(t2,font=f2); y=int(H*.20+W*.80+W*.05)
    d.text(((W-w)/2,y),t2,font=f2,fill=LIME)
    t3="www.banbanqiu.app"; f3=ImageFont.truetype(fp,int(W*.032)); w=d.textlength(t3,font=f3)
    d.text(((W-w)/2,y+int(W*.065)),t3,font=f3,fill=CREAM)
    return im
out=HERE
LIMEBG=(238,247,200); MINT=(226,240,229); SAND=(246,243,228)
styles={
 "1-深绿圆点-两球": dict(bg=CREAM,fg=INK,shape="dot",finder="circle",center="balls"),
 "2-渐变液态-无中心": dict(bg=CREAM,fg=None,shape="liquid",finder="ring",center=None,grad_fg=True),
 "3-圆角方块-两球": dict(bg=PAPER,fg=INK,shape="round",finder="ring",center="balls"),
 "4-球场绿底-两球": dict(bg="grad",fg=CREAM,shape="round",finder="ring",center="balls"),
 "5-深绿圆点-无中心": dict(bg=CREAM,fg=INK,shape="dot",finder="circle",center=None),
 "6-圆角方块-无中心": dict(bg=PAPER,fg=INK,shape="round",finder="ring",center=None),
 "7-圆角方块渐变-两球": dict(bg=PAPER,fg=None,shape="round",finder="ring",center="balls",grad_fg=True),
 "8-圆点渐变-无中心": dict(bg=CREAM,fg=None,shape="dot",finder="circle",center=None,grad_fg=True),
 "9-荧光浅底圆角-两球": dict(bg=LIMEBG,fg=INK,shape="round",finder="ring",center="balls"),
 "10-荧光浅底圆点-无中心": dict(bg=LIMEBG,fg=INK,shape="dot",finder="circle",center=None),
 "11-薄荷底圆角-两球": dict(bg=MINT,fg=INK,shape="round",finder="ring",center="balls"),
 "12-薄荷底圆点-无中心": dict(bg=MINT,fg=INK,shape="dot",finder="circle",center=None),
 "13-米沙底方点-两球": dict(bg=SAND,fg=INK,shape="sq",finder="square",center="balls"),
 "14-深绿底圆点-无中心": dict(bg="grad",fg=CREAM,shape="dot",finder="circle",center=None),
 "16-液态-两球": dict(bg=CREAM,fg=None,shape="liquid",finder="ring",center="balls",grad_fg=True),
 "17-液态纯深绿-无中心": dict(bg=CREAM,fg=INK,shape="liquid",finder="ring",center=None),
 "18-液态荧光浅底-无中心": dict(bg=LIMEBG,fg=None,shape="liquid",finder="ring",center=None,grad_fg=True),
 "19-液态薄荷底-两球": dict(bg=MINT,fg=None,shape="liquid",finder="ring",center="balls",grad_fg=True),
 "20-液态深绿底-无中心": dict(bg="grad",fg=CREAM,shape="liquid",finder="ring",center=None),
 "21-圆点方定位-无中心": dict(bg=CREAM,fg=INK,shape="dot",finder="ring",center=None),
 "22-圆点沙底渐变-无中心": dict(bg=SAND,fg=None,shape="dot",finder="circle",center=None,grad_fg=True),
 "15-深绿底圆点荧光-无中心": dict(bg="grad",fg=LIME,shape="dot",finder="circle",center=None),
}
for n,kw in styles.items():
    kw=dict(kw); im=render(n,**kw)
    if n.startswith("4"):  # 绿底反色：奶白模块，兼容性较弱，另给提示
        pass
    im.save(f"{out}/qr_{n}.png")
    print(n)
# 海报卡（用样式 1 / 2 的二维码）
for n in ("2-渐变液态-无中心","5-深绿圆点-无中心","16-液态-两球","8-圆点渐变-无中心"):
    q=Image.open(f"{out}/qr_{n}.png").convert("RGB")
    text_overlay(card(q,n)).save(f"{out}/卡片_{n}.png"); print("卡片",n)
