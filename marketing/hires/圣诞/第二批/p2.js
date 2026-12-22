/* 动画电影星夜 */
x.fillStyle=lg(0,0,0,1000,[[0,'#070B2E'],[.35,'#1B2A6B'],[.62,'#4D4E9E'],[.8,'#B5679B'],[.93,'#F49A77'],[1,'#FFD9A0']]);x.fillRect(0,0,W,H);
x.save();x.translate(640,330);x.rotate(-.7);for(let i=0;i<260;i++){const a=R(-700,700),b=(R()+R()+R()-1.5)*110;glow(a,b,R(20,70),['rgba(90,110,220,.07)','rgba(180,120,220,.06)','rgba(120,190,255,.06)'][i%3])}
for(let i=0;i<2600;i++)dot(R(-800,800),(R()+R()+R()-1.5)*130,R(.4,1.4),`rgba(235,240,255,${R(.2,.9)})`);x.restore();
for(let i=0;i<700;i++)dot(R(W),R(760),R(.5,1.6),`rgba(255,255,255,${R(.2,.9)})`);
for(const[a,b,s]of[[150,150,1],[880,120,1.3],[300,420,.7],[960,480,.8],[520,90,.6]]){glow(a,b,34*s,'rgba(190,215,255,.8)');line([[a-22*s,b],[a+22*s,b]],'rgba(255,255,255,.8)',1.3);line([[a,b-22*s],[a,b+22*s]],'rgba(255,255,255,.8)',1.3)}
x.strokeStyle=lg(960,200,650,400,[[0,'rgba(255,255,255,0)'],[1,'#fff']]);x.lineWidth=4;x.beginPath();x.moveTo(960,200);x.lineTo(650,400);x.stroke();glow(650,400,50,'rgba(200,230,255,1)');
for(let i=0;i<60;i++){const a=R(W),b=R(700,830);x.fillStyle=['rgba(255,170,140,.13)','rgba(120,80,160,.16)'][i%2];x.beginPath();x.ellipse(a,b,R(60,190),R(5,13),0,0,TAU);x.fill()}
for(const[col,base,n,wn]of[['#4A3A78',900,26,.25],['#25204F',935,20,.35]]){let a=-20;while(a<W){const w=R(34,92),h=R(40,wn<.3?190:120)*(a>300&&a<780?.6:1);x.fillStyle=col;x.fillRect(a,base-h,w,h+80);
 if(R()<.3)x.fillRect(a+w/2-2,base-h-28,4,28);for(let j=base-h+12;j<base;j+=17)for(let k=a+7;k<a+w-8;k+=14)if(R()<wn){x.fillStyle=R()<.8?'#FFD083':'#BFE3FF';x.fillRect(k,j,6,8)}a+=w+R(-4,8)}}
x.fillStyle=lg(0,960,0,1440,[[0,'#1F2455'],[1,'#0A0D26']]);x.fillRect(0,960,W,480);
poly([[235,985],[845,985],[1090,1300],[-10,1300]],lg(0,985,0,1300,[[0,'#2E5B8C'],[1,'#1C3A66']]));
glow(540,1090,470,'rgba(255,190,110,.42)');
const L='rgba(255,238,210,.8)';line([[262,1000],[818,1000],[1010,1260],[70,1260],[262,1000]],L,4);line([[344,1000],[238,1260]],L,3);line([[736,1000],[842,1260]],L,3);line([[300,1155],[780,1155]],L,3);line([[540,1045],[540,1155]],L,3);
x.fillStyle='rgba(10,14,40,.35)';x.fillRect(128,1045,824,55);for(let i=135;i<950;i+=13)line([[i,1048],[i,1100]],'rgba(255,230,200,.28)',1);for(let j=1062;j<1100;j+=13)line([[128,j],[952,j]],'rgba(255,230,200,.25)',1);
line([[128,1046],[540,1056],[952,1046]],'#FFF3DC',7);for(const a of[126,954])line([[a,1036],[a,1110]],'#DCE4FF',8);
/* 灯柱 */
function lamp(a,s){line([[a,1000],[a,610]],'#10122F',9);x.fillStyle='#10122F';x.fillRect(a-32,588,64,26);for(let k=-18;k<=18;k+=18){dot(a+k,612,8,'#FFF6D8');glow(a+k,612,60,'rgba(255,215,140,.55)')}
 x.save();x.globalCompositeOperation='lighter';poly([[a-20,615],[a+20,615],[a+s*330+110,1180],[a+s*330-190,1180]],lg(0,615,0,1180,[[0,'rgba(255,220,150,.2)'],[1,'rgba(255,200,130,0)']]));x.restore()}
lamp(150,1);lamp(930,-1);
/* 长椅、两杯水、球拍 */
x.fillStyle='#14102C';for(const b of[1205,1232]){x.beginPath();x.roundRect(620,b,300,17,6);x.fill()}for(const a of[645,885])x.fillRect(a,1245,12,62);
line([[622,1206],[918,1206]],'rgba(255,205,140,.9)',3);
for(const[a,col]of[[668,'#FF9B7A'],[716,'#7FD8E8']]){poly([[a,1163],[a+31,1163],[a+27,1205],[a+4,1205]],col);line([[a+19,1166],[a+31,1142]],'#FFF3DC',3);glow(a+15,1185,42,'rgba(255,200,140,.25)')}
racket(850,1225,.8,.5,'#FFB066','#FFF0D0');
glow(400,1228,90,'rgba(215,245,80,.5)');x.fillStyle='rgba(0,0,0,.35)';x.beginPath();x.ellipse(414,1256,38,8,0,0,TAU);x.fill();ball(400,1228,28);
for(let i=0;i<90;i++){const a=R(W),b=R(620,1180);glow(a,b,R(4,13),'rgba(255,225,150,.65)')}
txt('灯还亮着',540,250,100,'#FFF6E6',SONG,700,26);txt('忙了一年，来坐坐也好。',540,1350,36,'#FFE9C8',SONG,400,8);txt('MERRY CHRISTMAS',540,310,23,'#FFCF9A',HEI,500,13);
brand('#C9CCF0',1404);grain(.04);
