/* ===== 现场墙：开关与纯规则（ADR 0035；测试 tests/unit/ao_wall.mjs）=====
 * 开关默认关（上线那天改这里的默认值，同时后台关掉 off_ao_wall）。真机预览：地址带 ?aowall=1 记到本机。
 * 时间一律按墨尔本算（用 0600 的 aoClock），不读手机时区。 */
const NBQ_AO_WALL_ON=nbqFF('NBQ_AO_WALL_ON',(()=>{try{if(/[?&]aowall=1\b/.test(location.search))localStorage.setItem('nbq_ff_ao_wall','1');return localStorage.getItem('nbq_ff_ao_wall')==='1'}catch(_){return false}})());
const aoSky=hm=>hm>='06:00'&&hm<'17:00'?'day':hm>='17:00'&&hm<'19:00'?'dusk':'night';
const aoEventDay=day=>day>=AO_ENTRY_EV.start&&day<=AO_ENTRY_EV.end;
function aoSkyText(day,hm){if(!aoEventDay(day))return '';
  return hm>='11:00'&&hm<'17:00'?'日场进行中':hm>='17:00'&&hm<'19:00'?'日场收尾 · 夜场将开':hm>='19:00'||hm<'01:30'?'夜场进行中':''}
const AO_WALL_PROMPTS={day:'现在的天空是什么颜色？',dusk:'进场前，你在吃什么？',night:'此刻你的视角是什么样？'};
const aoWallPrompt=(doc,sky)=>{const p=doc&&doc.prompts&&doc.prompts[sky];return typeof p==='string'&&p.trim()?p.trim().slice(0,30):AO_WALL_PROMPTS[sky]};
function aoAgo(t,now){if(now-t<36e5)return nbqAgo(t,now);
  const a=aoClock(t).day,b=aoClock(now).day;return a===b?nbqAgo(t,now):+a.slice(5,7)+'月'+ +a.slice(8)+'日'}
/* 按「刚刚这一小时 / 今天早些时候 / 更早」分段；空段不出 */
function aoWallGroups(posts,now){const today=aoClock(now).day,g=[['刚刚这一小时',[]],['今天早些时候',[]],['更早',[]]];
  posts.forEach(p=>{const t=Date.parse(p.publish_at);g[now-t<36e5?0:aoClock(t).day===today?1:2][1].push(p)});return g.filter(x=>x[1].length)}
/* 轮询拿到第一页 fresh 后和手上的比：added = 新帖（先攒着不插队）；keep = 去掉在这一页时间范围里却没了的（被删 / 举报下墙），顺带更新网球数 */
function aoWallMerge(cur,fresh,full){const by=new Map(fresh.map(p=>[p.id,p])),oldest=full&&fresh.length?Date.parse(fresh[fresh.length-1].publish_at):0;
  const have=new Set(cur.map(p=>p.id));
  return{added:fresh.filter(p=>!have.has(p.id)),keep:cur.filter(p=>by.has(p.id)||Date.parse(p.publish_at)<oldest).map(p=>by.get(p.id)||p)}}
/* 下次问 head 隔多久：开赛时段 20 秒、其余 60 秒，出错按次数翻倍（封顶 16 倍），±20% 抖动（r = 0~1）免得大家同时问 */
const aoPollMs=(live,errs,r)=>Math.round((live?2e4:6e4)*2**Math.min(errs,4)*(.8+.4*r));
const aoShotEarly=(taken,now)=>taken>0&&now-taken>3*36e5;
/* JPEG 里的拍摄时间（EXIF DateTimeOriginal，按墨尔本一月时间理解）；读不到 = 0。只在本机读，不上传 */
function aoExifTime(u){if(!u||u.length<20||u[0]!==0xFF||u[1]!==0xD8)return 0;let i=2;
  while(i+4<=u.length&&u[i]===0xFF){const m=u[i+1],L=(u[i+2]<<8)|u[i+3];
    if(m===0xE1&&L>8){let s='';for(let j=i+4;j<Math.min(u.length,i+2+L);j++)s+=String.fromCharCode(u[j]);
      const x=s.match(/(\d{4}):(\d\d):(\d\d) (\d\d):(\d\d):(\d\d)/);if(x)return Date.parse(`${x[1]}-${x[2]}-${x[3]}T${x[4]}:${x[5]}:${x[6]}+11:00`)||0}
    if(m===0xDA)break;i+=2+L}
  return 0}
