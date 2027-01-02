#!/usr/bin/env python3
"""元素 B-02 毛毡网球（逐像素渲染，实拍感）。只需 numpy。用法与取向见 .claude/skills/nanbanqiu-poster/小球_毛毡.md
  python3 marketing/assets/ball_felt.py ball  输出.png [直径像素]     透明底单球（定稿角度）
  python3 marketing/assets/ball_felt.py scene 目录                    空状态场景图（2 倍图 560×300）
定稿不原地改：要改外观另起 B-02-v2。"""
import numpy as np, sys, zlib, struct
def save(path,a):
    h,w,c=a.shape
    raw=b''.join(b'\x00'+a[y].tobytes() for y in range(h))
    ch=lambda t,d:struct.pack('>I',len(d))+t+d+struct.pack('>I',zlib.crc32(t+d)&0xffffffff)
    open(path,'wb').write(b'\x89PNG\r\n\x1a\n'+ch(b'IHDR',struct.pack('>IIBBBBB',w,h,8,6 if c==4 else 2,0,0,0))+ch(b'IDAT',zlib.compress(raw,9))+ch(b'IEND',b''))
def down(a,ss):
    n=a.shape[0]//ss; b=a.reshape(n,ss,n,ss,4); al=b[...,3:4]/255.
    A=al.mean((1,3)); C=(b[...,:3]*al).mean((1,3))/np.maximum(A,1e-6)
    return np.dstack([C,A*255]).clip(0,255).astype(np.uint8)
rng=np.random.default_rng(11)
G=rng.random((64,64,64)).astype(np.float32)
def noise(p,f):
    q=p*f; i=np.floor(q).astype(np.int32); t=q-i; t=t*t*(3-2*t)
    def g(a,b,c): return G[(i[...,0]+a)&63,(i[...,1]+b)&63,(i[...,2]+c)&63]
    x=t[...,0];y=t[...,1];z=t[...,2]
    return ((g(0,0,0)*(1-x)+g(1,0,0)*x)*(1-y)+(g(0,1,0)*(1-x)+g(1,1,0)*x)*y)*(1-z)+((g(0,0,1)*(1-x)+g(1,0,1)*x)*(1-y)+(g(0,1,1)*(1-x)+g(1,1,1)*x)*y)*z
def R(ax,ay,az):
    c,s=np.cos,np.sin
    X=np.array([[1,0,0],[0,c(ax),-s(ax)],[0,s(ax),c(ax)]]);Y=np.array([[c(ay),0,s(ay)],[0,1,0],[-s(ay),0,c(ay)]]);Z=np.array([[c(az),-s(az),0],[s(az),c(az),0],[0,0,1]])
    return Z@Y@X
def curve(M):
    a=.69;b=.31;c=2*np.sqrt(a*b);t=np.linspace(0,2*np.pi,1400,endpoint=False)
    p=np.stack([a*np.cos(t)+b*np.cos(3*t),a*np.sin(t)-b*np.sin(3*t),c*np.sin(2*t)],1)
    p/=np.linalg.norm(p,axis=1,keepdims=True);return (p@M.T).astype(np.float32)
def smooth(a,b,x):
    t=np.clip((x-a)/(b-a),0,1);return t*t*(3-2*t)
def render(N,ang,ss=2):
    n=N*ss; pad=1.07
    u=(np.arange(n)+.5)/n*2*pad-pad
    X,Y=np.meshgrid(u,u); X=X.astype(np.float32);Y=Y.astype(np.float32)
    r=np.sqrt(X*X+Y*Y)
    z=np.sqrt(np.clip(1-r*r,0,1))
    nx=np.where(r>1,X/np.maximum(r,1e-6),X);ny=np.where(r>1,Y/np.maximum(r,1e-6),Y)
    P=np.stack([nx,ny,z],-1)
    C=curve(R(*ang))
    front=C[C[:,2]>-.3]
    d=np.full((n,n),-1,np.float32)
    flat=P.reshape(-1,3); best=np.full(flat.shape[0],-1,np.float32)
    inside=np.where(r.reshape(-1)<=pad)[0]
    for k in range(0,len(inside),40000):
        j=inside[k:k+40000]; best[j]=(flat[j]@front.T).max(1)
    d=np.arccos(np.clip(best,-1,1)).reshape(n,n)          # 到缝线的球面角距离
    wob=(noise(P+2.3,23)-.5)*.012
    d=d+wob
    W=.052
    seam=1-smooth(W*.72,W*1.12,d)
    groove=np.exp(-((d-W*1.35)/(W*.55))**2)
    lip=np.exp(-((d-W*2.6)/(W*1.0))**2)
    fib=noise(P,46)*.5+noise(P+7,88)*.32+noise(P+3,19)*.18
    fine=noise(P+11,120)
    # 颜色：黄绿毛毡 + 米白缝线
    felt=np.array([204,222,62],np.float32)
    col=np.ones((n,n,3),np.float32)*felt
    col*=(1+(fib-.5)*.34)[...,None]
    col+=((fine-.62).clip(0)*150)[...,None]*np.array([.8,1,.45],np.float32)
    sc=np.array([243,244,226],np.float32)*(1+(fib-.5)*.16)[...,None]
    col=col*(1-seam[...,None])+sc*seam[...,None]
    col*=(1-.30*groove*(1-seam))[...,None]
    # 法线：缝线凹下 + 毛面起伏
    e=2*pad/n
    h=-.020*(1-smooth(W*.6,W*2.1,d))+.006*(fib-.5)*2
    gy,gx=np.gradient(h,e)
    Nn=np.stack([nx-gx*z*.55,ny-gy*z*.55,z],-1);Nn/=np.linalg.norm(Nn,axis=-1,keepdims=True)
    L=np.array([-.48,-.66,.58],np.float32);L/=np.linalg.norm(L)
    nl=Nn@L
    diff=np.clip((nl+.35)/1.35,0,1)**1.25
    amb=np.array([.54,.58,.50],np.float32)
    sun=np.array([.62,.59,.52],np.float32)
    shade=amb+sun*diff[...,None]
    shade+=np.clip(Nn[...,1],0,1)[...,None]**1.6*np.array([-.02,.14,.07],np.float32)   # 地面反上来的绿光
    col=col*shade
    col+=((1-z)**3*np.clip(-X*.5-Y*.8+.3,0,1)*80)[...,None]*np.array([1,1,.7],np.float32)   # 绒毛逆光
    # 轮廓：绒毛
    fz=noise(np.stack([nx*3,ny*3,z],-1),21)*.6+noise(np.stack([nx,ny,z],-1)+5,57)*.4
    edge=1.0+(fz-.55)*.04
    alpha=np.clip((edge-r)/(2.4*e)+.5,0,1)
    halo=np.clip((edge+.022-r)/.022,0,1)*smooth(.45,.8,noise(np.stack([X,Y,z],-1),60))*.4
    alpha=np.maximum(alpha,halo*(r>.97))
    rgba=np.dstack([np.clip(col,0,255),alpha*255]).astype(np.uint8)
    return down(rgba.astype(np.float32),ss)
ANGLE=(0.55,0.5,-0.5)   # 定稿角度：两道相对的弧
W,Hh=280,150; SS=3; BR=.0335; Z0=.45; rpx=33
F=rpx*Z0/BR; HOR=-128; CY=98; CH=(CY-HOR)*Z0/F; CX=140
PAGE=np.array([242,244,242.])
def scene(out,name,lines):
    BALL=render(int(round(rpx*4*1.07)),ANGLE,3).astype(float)   # 2 倍图；1.07 = render 的留边
    S=2*SS; ys,xs=np.mgrid[0:Hh*S,0:W*S]; x=(xs+.5)/S; y=(ys+.5)/S
    Z=F*CH/(y-HOR); X=(x-CX)*Z/F
    img=np.ones(x.shape+(3,))*PAGE
    # 地面：同色系柔光圆台，四周融进页面底色
    fade=np.exp(-((((x-CX)/112.)**2+((y-CY+2)/42.)**2))**1.6)
    P=np.stack([X*14,Z*14,np.zeros_like(X)],-1).astype(np.float32)
    grain=noise(P,30)*.6+noise(P+3,70)*.4
    court=np.array([190,218,203.])*(1+(grain-.5)*.09)[...,None]
    img=img*(1-fade[...,None])+court*fade[...,None]
    ln=np.zeros_like(x)
    for x0,x1,z0,z1 in lines: ln=np.maximum(ln,((X>x0)&(X<x1)&(Z>z0)&(Z<z1)).astype(float))
    lc=np.array([253,254,251.])*(1+(grain-.5)*.05)[...,None]
    a=(ln*np.clip(fade*1.15,0,1)**1.3)[...,None]; img=img*(1-a)+lc*a
    # 影子：左上来光，落在右后方；贴地处最深
    soft=np.exp(-(((X-.020)/.040)**2+((Z-Z0-.006)/.038)**2)**1.2)*.34
    core=np.exp(-(((X-.004)/.014)**2+((Z-Z0)/.015)**2))*.55
    sh=1-(1-soft)*(1-core)
    img=img*(1-sh[...,None])+np.array([24,62,44.])*sh[...,None]
    img=img.reshape(Hh*2,SS,W*2,SS,3).mean((1,3))
    cy=HOR+F*(CH-BR)/Z0
    bh=BALL.shape[0]; ox=int(round(CX*2-bh/2)); oy=int(round(cy*2-bh/2))
    al=BALL[...,3:]/255.
    img[oy:oy+bh,ox:ox+bh]=BALL[...,:3]*al+img[oy:oy+bh,ox:ox+bh]*(1-al)
    save(f'{out}/ball_scene_{name}.png',img.clip(0,255).astype(np.uint8))
def scenes(out):
    w=.025                                     # 白线半宽（米）：线宽 5 厘米，球径 6.7 厘米
    scene(out,'baseline',[(-3,3,Z0-w,Z0+w)])   # 定稿首选：球压底线
    scene(out,'sideline',[(-w,w,.1,1.6)])
    scene(out,'corner',[(-w,w,.1,Z0+w),(-w,3,Z0-w,Z0+w)])
    scene(out,'plain',[])
if __name__=='__main__':
    kind,out=sys.argv[1],sys.argv[2]
    if kind=='scene': scenes(out)
    else: save(out,render(int(sys.argv[3]) if len(sys.argv)>3 else 800,ANGLE,2))
