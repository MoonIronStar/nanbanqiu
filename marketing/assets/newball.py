"""【B-01 崭新网球】干净可爱的新网球：真实缝线球面曲线逐像素着色 + 细绒毛边。首用：286 公共球场地图右下角（所有者 12-22「设计的非常好」）。
海报（SVG）里：from assets.newball import new_ball  →  new_ball(968, 1130, 40)          # 球心 x, y, 半径；自带投影
画布（JS）海报：拼接 JS 字符串后调 tennisBall(g, cx, cy, r, ROT, D, rnd)                # 见 digest/court_map/make.py
换角度 / 更大尺寸重出透明图：python3 marketing/assets/newball.py 输出.webp [直径px] [rx ry rz]   （系统 Chrome，不装依赖）
取向与否决过的做法：.claude/skills/nanbanqiu-poster/小球_崭新网球.md"""
import base64, os, subprocess, sys, tempfile

HERE = os.path.dirname(os.path.abspath(__file__))
ASSET = os.path.join(HERE, '..', 'elements', 'B-01.webp')   # 直径 800px、无投影的透明底成图（画布边长 = 直径 × SPAN）
ROT = (.5, .5, .3)

JS = r'''function vnoise(x,y,z){const h=(i,j,k)=>{let n=(i*374761393+j*668265263+k*1442695041)|0;n=Math.imul(n^(n>>>13),1274126177);return((n^(n>>>16))>>>0)/4294967295};
 const i=Math.floor(x),j=Math.floor(y),k=Math.floor(z),s=t=>t*t*(3-2*t),u=s(x-i),v=s(y-j),w=s(z-k),l=(a,b,t)=>a+(b-a)*t;
 return l(l(l(h(i,j,k),h(i+1,j,k),u),l(h(i,j+1,k),h(i+1,j+1,k),u),v),l(l(h(i,j,k+1),h(i+1,j,k+1),u),l(h(i,j+1,k+1),h(i+1,j+1,k+1),u),v),w)}
// 网球：按真实缝线的球面曲线逐像素着色（绒面噪声 + 缝槽 + 毛边），光从左上，和纸地图投影一致
function tennisBall(g,cx,cy,r,rot,D,rnd,shadow=true){
 const a=.72,b=.28,c=2*Math.sqrt(a*b),seam=[];for(let i=0;i<900;i++){const t=i/900*2*Math.PI,p=[a*Math.cos(t)+b*Math.cos(3*t),a*Math.sin(t)-b*Math.sin(3*t),c*Math.sin(2*t)],n=Math.hypot(...p);seam.push([p[0]/n,p[1]/n,p[2]/n])}
 const[rx,ry,rz]=rot,R=p=>{let[X,Y,Z]=p,t;t=Y*Math.cos(rx)-Z*Math.sin(rx);Z=Y*Math.sin(rx)+Z*Math.cos(rx);Y=t;t=X*Math.cos(ry)+Z*Math.sin(ry);Z=-X*Math.sin(ry)+Z*Math.cos(ry);X=t;t=X*Math.cos(rz)-Y*Math.sin(rz);Y=X*Math.sin(rz)+Y*Math.cos(rz);X=t;return[X,Y,Z]};
 const sm=seam.map(R),P=r*D,pad=Math.ceil(P*.08),N=Math.ceil(2*(P+pad)),o=document.createElement('canvas');o.width=o.height=N;const q=o.getContext('2d'),im=q.createImageData(N,N),d=im.data;
 const L=(()=>{const v=[-.52,-.62,.59],n=Math.hypot(...v);return v.map(t=>t/n)})(),f=P/88;
 for(let py=0;py<N;py++)for(let px=0;px<N;px++){let u=(px-N/2)/P,v=(py-N/2)/P;
  const fz=(vnoise(px*.7/f,py*.7/f,3)-.5)*.018+(vnoise(px*1.6/f,py*1.6/f,9)-.5)*.012,rr=Math.hypot(u,v)-fz,al=Math.min(1,Math.max(0,(1.012-rr)*P/1.6));if(!al)continue;
  const m=Math.min(.999,Math.hypot(u,v)),k=Math.hypot(u,v)||1,nx=u/k*m,ny=v/k*m,nz=Math.sqrt(1-m*m);
  let best=-1;for(const s of sm){const t=s[0]*nx+s[1]*ny+s[2]*nz;if(t>best)best=t}
  let dist=Math.acos(Math.min(1,best));
  const F=38,n1=vnoise(nx*F,ny*F,nz*F),n2=vnoise(nx*F*2.3+7,ny*F*2.3,nz*F*2.3),n3=vnoise(nx*7,ny*7+4,nz*7),felt=(n1-.5)*.07+(n2-.5)*.07;
  dist+=(n2-.5)*.008;
  let col=[216,241,62].map(t=>t*(1+felt));
  const W=.072;const inS=Math.min(1,Math.max(0,(W-dist)/.018));
  const white=[255,255,248].map(t=>t*(1+felt*.45));col=col.map((t,i)=>t+(white[i]-t)*inS);
  const groove=Math.exp(-(((dist-W-.006)/.022)**2));col=col.map((t,i)=>t*(1-[.16,.12,.3][i]*groove));
  const nd=nx*L[0]+ny*L[1]+nz*L[2],dif=Math.max(0,(nd+.7)/1.7);
  let lit=.64+.44*dif;
  col=col.map(t=>t*lit);
  const bounce=Math.max(0,ny*.8+nx*.3)*(1-nz)*.55;col=[col[0]+10*bounce,col[1]+26*bounce,col[2]+22*bounce];
  const sheen=Math.pow(1-nz,2.2)*Math.max(0,.35+dif)*.55;col=col.map((t,i)=>t+([250,255,196][i]-t)*sheen*.5);const hl=Math.pow(Math.max(0,nd),7)*.34;col=col.map((t,i)=>t+([255,255,224][i]-t)*hl);
  const j=(py*N+px)*4;d[j]=col[0];d[j+1]=col[1];d[j+2]=col[2];d[j+3]=255*al}
 q.putImageData(im,0,0);
 // 毛边上的细绒
 const h=q;h.lineCap='round';for(let i=0;i<380;i++){const t=rnd()*2*Math.PI,r0=P*(.975+rnd()*.025),len=P*(.018+rnd()*.022),t2=t+(rnd()-.5)*.9,up=Math.cos(t)*L[0]+Math.sin(t)*L[1];
  const x0=N/2+Math.cos(t)*r0,y0=N/2+Math.sin(t)*r0;h.strokeStyle=up>.2?`rgba(240,255,150,${.4+rnd()*.3})`:`rgba(184,212,56,${.35+rnd()*.3})`;h.lineWidth=.8*f;h.beginPath();h.moveTo(x0,y0);h.lineTo(x0+Math.cos(t2)*len,y0+Math.sin(t2)*len);h.stroke()}
 // 投影：远处一层软影 + 贴地一层接触影
 if(shadow){g.save();for(const[dx,dy,sx,sy,al]of[[.3,.52,1.18,.9,.26],[.1,.84,.66,.26,.34]]){g.save();g.translate(cx+dx*r,cy+dy*r);g.scale(sx,sy);const s=g.createRadialGradient(0,0,0,0,0,r);s.addColorStop(0,`rgba(12,22,8,${al})`);s.addColorStop(.55,`rgba(12,22,8,${al*.7})`);s.addColorStop(1,'rgba(12,22,8,0)');g.fillStyle=s;g.beginPath();g.arc(0,0,r,0,7);g.fill();g.restore()}g.restore()}
 g.drawImage(o,cx-N/2/D,cy-N/2/D,N/D,N/D)}
'''


def render(out, diameter=800, rot=ROT):
    """无投影透明底 webp。返回画布边长 px。"""
    r = diameter / 2
    side = 2 * int(-(-r * 1.08 // 1))   # 与 JS 里 N = ceil(2 * (r + ceil(r * .08))) 一致
    page = ('<!doctype html><meta charset="utf-8"><body><script>' + JS +
            f"let seed=11;const rnd=()=>(seed=(seed*16807)%2147483647)/2147483647,c=document.createElement('canvas');"
            f"c.width=c.height={side};tennisBall(c.getContext('2d'),{side / 2},{side / 2},{r},{list(rot)},1,rnd,false);"
            "const o=document.createElement('pre');o.id='out';o.textContent=c.toDataURL('image/webp',0.95).split(',')[1];document.body.appendChild(o);</script>")
    with tempfile.TemporaryDirectory() as d:
        f = os.path.join(d, 'ball.html')
        open(f, 'w', encoding='utf-8').write(page)
        dom = subprocess.run(['/Applications/Google Chrome.app/Contents/MacOS/Google Chrome', '--headless=new', '--disable-gpu',
                              f'--user-data-dir={d}/chrome', '--dump-dom', 'file://' + f], check=True, capture_output=True, timeout=300).stdout.decode()
    i = dom.index('<pre id="out">') + 14
    open(out, 'wb').write(base64.b64decode(dom[i:dom.index('</pre>', i)]))
    return side


SPAN = 1.08   # 图片边长 / 球直径


def new_ball(cx, cy, r, shadow=True):
    """SVG 片段：球心 (cx, cy)、半径 r。投影与画布版一致（光从左上）：远处一层软影 + 贴地一层接触影。"""
    s = ''
    if shadow:
        s += '<defs>' + ''.join(f'<radialGradient id="nb{i}"><stop offset="0" stop-color="#0C1608" stop-opacity="{a}"/>'
                                f'<stop offset=".55" stop-color="#0C1608" stop-opacity="{a * .7:.3f}"/><stop offset="1" stop-color="#0C1608" stop-opacity="0"/></radialGradient>'
                                for i, a in enumerate((.26, .34))) + '</defs>'
        for i, (dx, dy, sx, sy) in enumerate(((.3, .52, 1.18, .9), (.1, .84, .66, .26))):
            s += f'<ellipse cx="{cx + dx * r:.1f}" cy="{cy + dy * r:.1f}" rx="{sx * r:.1f}" ry="{sy * r:.1f}" fill="url(#nb{i})"/>'
    w = 2 * r * SPAN
    data = base64.b64encode(open(ASSET, 'rb').read()).decode()
    return s + f'<image x="{cx - w / 2:.1f}" y="{cy - w / 2:.1f}" width="{w:.1f}" height="{w:.1f}" href="data:image/webp;base64,{data}"/>'


if __package__:   # 作为资产库图层登记（--props 能看到）；make.py 只取 JS 时单独导入本文件，不拉整个资产库
    from . import layer, A

    @layer
    def ball_new(cx=968, cy=1130, r=40, shadow=True):
        """【B-01 崭新网球】干净可爱的新网球 + 投影，球心 (cx, cy)。"""
        return A(new_ball(cx, cy, r, shadow), center=(cx, cy))


if __name__ == '__main__':
    a = sys.argv[1:]
    if not a: sys.exit('用法：python3 marketing/assets/newball.py 输出.webp [直径px] [rx ry rz]')
    n = render(os.path.abspath(a[0]), int(a[1]) if len(a) > 1 else 800, tuple(map(float, a[2:5])) if len(a) > 4 else ROT)
    print(a[0], f'{n}×{n}')
