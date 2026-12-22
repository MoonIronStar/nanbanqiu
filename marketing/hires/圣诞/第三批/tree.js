/* 针叶一笔一笔画的圣诞树：top→base */
function tree(cx,top,base,hw){const H0=base-top;
 poly([[cx-hw*.07,base-20],[cx+hw*.07,base-20],[cx+hw*.08,base+34],[cx-hw*.08,base+34]],'#4A2E1C');
 const cols=['#0D3324','#14422C','#1B5236','#276843','#3A7F4E'];
 for(let t=11;t>=0;t--){const y=top+H0*(.14+t*.078),w=hw*(.16+.84*Math.pow((t+1)/12,.9));
  for(let i=0;i<w*2.6;i++){const u=R(-1,1),px=cx+u*w*R(.82,1),py=y+Math.abs(u)*H0*.035+R(-14,12),ax=cx+u*w*.15,ay=y-H0*.075*R(.4,1.3);
   const c0=cols[Math.min(4,Math.floor(R(3)+(R()<.25?2:0)))];line([[ax,ay],[(ax+px)/2,(ay+py)/2+8],[px,py]],c0,R(2.5,5));
   for(let k=0;k<5;k++){const q=R(.3,1),bx=ax+(px-ax)*q,by=ay+(py-ay)*q+8*Math.sin(q*3.14),g=u<0?R(2,3):R(.1,1.2);line([[bx,by],[bx+Math.cos(g)*R(9,18),by+Math.abs(Math.sin(g))*R(9,18)]],c0,1.7)}}}}
function lights(cx,top,base,hw){const H0=base-top;for(let k=0;k<5;k++){const y=top+H0*(.27+k*.15),w=hw*(.3+k*.15),p=[];for(let i=0;i<=24;i++){const u=i/12-1;p.push([cx+u*w,y+(1-u*u)*H0*.045+u*H0*.03])}
  line(p,'rgba(255,225,150,.28)',1.2);for(let i=1;i<24;i+=2){const[a,b]=p[i];glow(a,b+4,17,'rgba(255,196,90,.75)');dot(a,b+4,3.6,'#FFF3C8')}}}
function bauble(a,b,r,col){line([[a,b-r-14],[a,b-r]],'#D9B760',1.5);if(col==='ball')ball(a,b,r);else dot(a,b,r,rg(a-r*.35,b-r*.4,r*.1,r*1.3,[[0,col[0]],[1,col[1]]]));dot(a-r*.35,b-r*.4,r*.17,'rgba(255,255,255,.8)');x.fillStyle='#D9B760';x.fillRect(a-r*.22,b-r-4,r*.44,6)}
function star(a,b,r){glow(a,b,r*4,'rgba(255,205,100,.6)');const s=[];for(let i=0;i<10;i++){const q=i%2?r*.44:r,t=i*Math.PI/5-Math.PI/2;s.push([a+Math.cos(t)*q,b+Math.sin(t)*q])}poly(s,'#FFDE82')}
const RED=['#F0705A','#9E231C'],GOLD=['#FFE9A8','#B9862A'];
function decorate(cx,top,base,hw){const H0=base-top;
 [[0,.24,'ball'],[-.2,.37,RED],[.22,.4,GOLD],[.02,.5,'ball'],[-.4,.55,GOLD],[.42,.57,'ball'],[-.14,.65,RED],[.2,.68,RED],[-.55,.74,'ball'],[.6,.76,GOLD],[-.26,.82,GOLD],[.06,.86,'ball'],[.4,.88,RED],[-.68,.9,RED]]
  .forEach(([u,v,c0])=>bauble(cx+u*hw,top+H0*v,hw*.062,c0))}
function bow(a,b,s){for(const d of[-1,1]){x.fillStyle='#B52A22';x.beginPath();x.moveTo(a,b);x.bezierCurveTo(a+d*s*1.3,b-s*1.1,a+d*s*1.6,b+s*.6,a,b);x.fill();line([[a,b],[a+d*s*.55,b+s*1.2]],'#B52A22',s*.28)}dot(a,b,s*.24,'#D9483A')}
