/* 老版画书封 */
const P='#EFE3C6',G='#173F33',V='#C0442B',O='#D69A38';
x.fillStyle=P;x.fillRect(0,0,W,H);
x.save();x.beginPath();x.rect(72,72,936,1040);x.clip();
x.fillStyle='#E9D6A8';x.fillRect(72,72,936,1040);
x.save();x.translate(540,680);for(let i=0;i<72;i++){x.rotate(TAU/72);poly([[0,0],[900,-13],[900,13]],i%2?'rgba(214,154,56,.34)':'rgba(214,154,56,0)')}x.restore();
dot(540,680,292,P);dot(540,680,270,V);
x.save();x.beginPath();x.arc(540,680,270,0,TAU);x.clip();for(let j=420;j<690;j+=13){x.fillStyle=P;x.fillRect(260,j,560,Math.max(.6,(j-420)/55))}x.restore();
/* 海与波纹 */
x.fillStyle=G;x.fillRect(72,690,936,430);
for(let j=704;j<840;j+=10){const k=(j-690)/150;for(let a=72;a<1008;a+=R(26,80)){const near=Math.abs(a-540)<260*(1-k*.5);line([[a,j],[a+R(10,44),j]],near?O:'rgba(239,227,198,.4)',near?3.5:1.8)}}
/* 岬角与桉树 */
poly([[72,830],[200,808],[330,840],[540,862],[760,838],[900,800],[1008,815],[1008,1120],[72,1120]],'#0F2E25');
poly([[150,1120],[540,868],[930,1120]],O);
line([[540,884],[238,1100],[842,1100],[540,884]],P,4);line([[540,884],[540,1100]],P,3);line([[398,985],[682,985]],P,3);
for(let a=352;a<730;a+=13)line([[a,934],[a,976]],P,1.2);line([[345,932],[735,932]],P,7);for(const a of[345,735])line([[a,920],[a,985]],P,8);
function gum(a,b,s){x.save();x.translate(a,b);x.scale(s,1);line([[0,0],[10,-150],[-4,-300],[22,-450]],'#0B231C',17);line([[6,-180],[70,-290],[120,-330]],'#0B231C',8);line([[0,-270],[-62,-360],[-74,-420]],'#0B231C',8);
 for(const[cx,cy]of[[22,-470],[120,-345],[-76,-430],[70,-420],[-20,-520]])for(let i=0;i<150;i++){const t=R(TAU),q=Math.sqrt(R())*80;const u=cx+Math.cos(t)*q,v=cy+Math.sin(t)*q*.62;line([[u,v],[u+R(-7,7),v+R(10,28)]],i%5?'#12382C':'#2C6650',4.5)}x.restore()}
gum(150,900,1);gum(945,890,-.85);
/* 远处两个人 */
for(const[a,h,d]of[[432,66,1],[650,60,-1]]){x.fillStyle='#0B231C';x.beginPath();x.roundRect(a-10,1000-h+18,20,30,8);x.fill();dot(a,1000-h+8,9,'#0B231C');line([[a-5,1030-h+16],[a-8,1000]],'#0B231C',7);line([[a+5,1030-h+16],[a+9,1000]],'#0B231C',7);
 line([[a,968],[a+d*24,975]],'#0B231C',5);x.strokeStyle='#0B231C';x.lineWidth=3.5;x.beginPath();x.ellipse(a+d*34,972,11,14,d*1.1,0,TAU);x.stroke()}
x.fillStyle='rgba(11,35,28,.35)';x.beginPath();x.ellipse(434,1002,30,5,0,0,TAU);x.ellipse(650,1002,30,5,0,0,TAU);x.fill();ball(548,948,8);
/* 天上的星 */
for(const[a,b,r]of[[190,190,24],[330,130,11],[860,220,17],[760,135,9],[540,190,38]]){const s=[];for(let i=0;i<8;i++){const q=i%2?r*.28:r,t=i*Math.PI/4-Math.PI/2;s.push([a+Math.cos(t)*q,b+Math.sin(t)*q])}poly(s,i=G)}
x.restore();
x.strokeStyle=G;x.lineWidth=6;x.strokeRect(58,58,964,1068);x.lineWidth=1.5;x.strokeRect(72,72,936,1040);
txt('南半球的圣诞',540,1234,80,G,SONG,900,14);line([[390,1268],[505,1268]],V,3);ball(540,1268,13);line([[575,1268],[690,1268]],V,3);
txt('太阳很好，有人陪你打到天黑。',540,1320,32,G,SONG,400,6);
brand(G,1392);
for(let i=0;i<2600;i++){x.fillStyle=`rgba(239,227,198,${R(.2,.7)})`;x.fillRect(R(58,1022),R(58,1126),R(1,2.6),R(1,2.6))}grain(.09);
