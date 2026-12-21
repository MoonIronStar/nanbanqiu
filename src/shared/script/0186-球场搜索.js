/* 球场搜索引擎（ADR 0022）：纯函数，不碰页面、不读全局状态，所以能放进空沙盒单测（tests/unit/venue_search.mjs）。
   数据：球场对象 {name, short, suburb, aliases?}；别名来自对象自带的 aliases（接口下发，PR2）和 0185 的种子（键 = 简称 + 区）。
   规则一句话：先把输入和球场的每个叫法都「抹平」（大小写 / 标点 / 空格 / center≈centre / 全角），再按「完全相等 > 前缀 > 词前缀 > 包含 > 拼错一点」分档。
   两条硬规矩：①缩写（NTC）只认完全相等和前缀，绝不模糊；②别名撞车（一个词指向多家）时全部列出，不替用户选。 */
const VEN_STOP=new Set(['tennis','centre','club','courts','court','the','and','of','tc','ltc','lawn','inc','association']);   // 没有区分度的词：不单独决定命中
const VEN_SPELL={center:'centre',ctr:'centre'};
const VEN_KIND_RANK={short:0,alias:1,zh:1,former:2,name:3};
const venTokens=s=>{const m=String(s==null?'':s).normalize('NFKD').replace(/[̀-ͯ]/g,'').toLowerCase().replace(/&/g,' and ').replace(/['’`]/g,'').match(/[a-z0-9]+|[㐀-鿿]+/g)||[];
  return m.map(t=>VEN_SPELL[t]||t)};
const venCompact=s=>venTokens(s).join('');
// 括号里的内容（National Tennis Centre (Tennis World)）：整名、去括号两种写法都算球场的名字
const venNoParen=n=>String(n||'').replace(/\([^)]*\)/g,' ').replace(/\s+/g,' ').trim();
// 地图链接（导航 dir / 定位 pin）：名字 + 区 + VIC。名字里已含区名就不重复拼；同名不同区（St James 在 Brighton 和 Coburg North 各一家）靠区分开。
function venMapURL(v,mode){if(!v||!v.name)return '';const n=String(v.name),sb=String(v.suburb||''),at=Array.isArray(v.at)&&v.at.length===2&&v.at.every(Number.isFinite)?v.at.map(x=>x.toFixed(6)).join(','):'',q=at||(sb&&!venCompact(n).includes(venCompact(sb))?n+' '+sb:n);
  return 'https://maps.google.com/?'+(mode==='pin'?'q':'daddr')+'='+encodeURIComponent(at?q:q+' VIC')}
const VEN_ALIAS_IX=(()=>{const m=new Map();(typeof VEN_ALIAS!=='undefined'?VEN_ALIAS:[]).forEach(e=>m.set(venCompact(e.short)+'|'+venCompact(e.suburb),e.aliases));return m})();
const VEN_FULL_IX=new Set((typeof VEN_SHOW_FULL!=='undefined'?VEN_SHOW_FULL:[]).map(k=>k.split('|').map(venCompact).join('|')));
// 选球场列表里一行的球场名：NTC / Tennis World 显示全名，其余显示简称
function venLabel(v){return v.name&&VEN_FULL_IX.has(venCompact(v.short)+'|'+venCompact(v.suburb))?v.name:v.short||v.name}
const VEN_CACHE=new WeakMap();
// 一个球场的所有叫法（变体）+ 词表；按 名字 / 简称 / 区 / 别名 的内容做缓存键，改名后自动重算
function venEntry(v){
  const own=Array.isArray(v.aliases)?v.aliases.map(a=>typeof a==='string'?{t:a,k:'alias'}:a):[];
  const seed=VEN_ALIAS_IX.get(venCompact(v.short)+'|'+venCompact(v.suburb))||[];
  const key=[v.name,v.short,v.suburb,own.map(a=>a.t).join('/'),seed.length].join('|'),hit=VEN_CACHE.get(v);
  if(hit&&hit.key===key)return hit;
  const raw=[{t:v.short,k:'short'},{t:v.name,k:'name'},{t:venNoParen(v.name),k:'name'},...seed,...own],seen=new Set(),vs=[];
  raw.forEach(x=>{const ts=venTokens(x.t),c=ts.join('');if(!c)return;const id=c+'|'+x.k;if(seen.has(id))return;seen.add(id);vs.push({c,ts,k:x.k,r:(VEN_KIND_RANK[x.k]!=null?VEN_KIND_RANK[x.k]:3),txt:x.t})});
  const u=[...new Set([...vs.flatMap(x=>x.ts),...venTokens(v.suburb)])];
  const e={key,vs,u};VEN_CACHE.set(v,e);return e}
// 编辑距离（超过 max 就放弃，省时间）
function venLev(a,b,max){if(Math.abs(a.length-b.length)>max)return max+1;
  let prev=Array.from({length:b.length+1},(_,i)=>i);
  for(let i=1;i<=a.length;i++){const cur=[i];let lo=i;
    for(let j=1;j<=b.length;j++){const x=Math.min(prev[j]+1,cur[j-1]+1,prev[j-1]+(a[i-1]===b[j-1]?0:1));cur[j]=x;if(x<lo)lo=x}
    if(lo>max)return max+1;prev=cur}
  return prev[b.length]}
const venTokHit=(u,t)=>/[㐀-鿿]/.test(t)?u.includes(t):u===t||(t.length>=3&&u.startsWith(t));
/* venSearch(pool, q, {km, limit}) → [{v, tier, via, amb}]
   tier 0 完全相等 · 1 前缀 / 中文包含 · 2 每个有区分度的词都命中（词前缀，不分先后）· 3 包含（≥4 个字符）或只有泛词 · 4 拼错一点（只在前面全空时）
   via：命中的是简称以外的叫法时，给出那个叫法（界面用来写「又名 …」）；amb：同档有 ≥2 家，用户必须看清区再点。 */
function venSearch(pool,q,opt){opt=opt||{};
  const qt=venTokens(q),qc=qt.join('');if(qc.length<2)return [];
  const cjk=/[㐀-鿿]/.test(qc),sig=qt.filter(t=>!VEN_STOP.has(t)),generic=!sig.length,toks=generic?qt:sig;
  const run=fuzzy=>{const out=[];
    pool.forEach(v=>{const E=venEntry(v);let best=null;
      const hit=(tier,x)=>{if(!best||tier<best.tier||tier===best.tier&&x.r<best.r)best={tier,r:x.r,via:x.k==='short'?null:x.txt}};
      if(!fuzzy){
        E.vs.forEach(x=>{if(x.c===qc)hit(0,x);else if(x.c.startsWith(qc)||cjk&&x.c.includes(qc))hit(1,x)});
        if(!best&&!generic&&toks.every(t=>E.u.some(u=>venTokHit(u,t))))hit(2,{r:9,k:'name',txt:null});
        if(!best&&qc.length>=4&&E.vs.some(x=>x.c.includes(qc)))hit(3,E.vs.find(x=>x.c.includes(qc)));
        if(!best&&generic&&toks.every(t=>E.u.some(u=>venTokHit(u,t))))hit(3,{r:9,k:'name',txt:null})}
      else if(!cjk&&qc.length>=5&&toks.length&&toks.every(t=>t.length>=5)&&toks.every(t=>E.u.some(u=>venLev(t,u,t.length>=8?2:1)<=(t.length>=8?2:1))))hit(4,{r:9,k:'name',txt:null});
      if(best)out.push({v,tier:best.tier,r:best.r,via:best.via})});
    return out};
  let res=run(false);if(!res.length)res=run(true);
  const d=x=>{const k=opt.km?opt.km(x.v):null;return k==null?1e9:k};
  res.sort((a,b)=>a.tier-b.tier||a.r-b.r||d(a)-d(b)||String(a.v.short).localeCompare(String(b.v.short)));
  const top=res.filter(x=>x.tier<=1).length;
  return res.slice(0,opt.limit||8).map(x=>({v:x.v,tier:x.tier,via:x.via,amb:x.tier<=1&&top>=2}))}
/* 去重：这个名字（和简称）是不是已经收录了？—— 用于「添加球场」「地图结果」。
   名字抹平后相等 = 同一家；只有简称相等时，区也得一致（St James TC 在 Brighton 和 Coburg North 是两家）；
   全称也撞车时靠区分，还分不出就返回 null（不替用户合并）。 */
function venFind(pool,d){const nc=venCompact(d.name),np=venCompact(venNoParen(d.name)),sc=venCompact(d.short),uc=venCompact(d.suburb);
  let m=pool.filter(v=>{const E=venEntry(v);
    if(nc&&E.vs.some(x=>x.k!=='short'&&(x.c===nc||x.c===np)))return true;
    return !!sc&&E.vs.some(x=>x.k==='short'&&x.c===sc)&&(!uc||venCompact(v.suburb)===uc)});
  if(m.length>1&&uc){const s=m.filter(v=>venCompact(v.suburb)===uc);if(s.length)m=s}   // 全称也撞车（St James Tennis Club）：用区分
  return m.length===1?m[0]:null}   // 仍有多家 → 不替用户合并
/* 地图结果 → 库里已有的球场。同一个坐标上可能有好几家（NTC 和 Tennis World 是两家，坐标相同）：
   place_id 相同 → 就是它；名字对得上 → 就是它；附近只有一家 → 就是它；附近有几家而名字对不上 → 返回 null，宁可让用户走「添加」也不替他合并成错的那家。 */
function venPlaceDup(pool,p,near){const byId=pool.find(v=>v.place_id&&v.place_id===p.pid);if(byId)return byId;
  const byName=venFind(pool,{name:p.name,short:'',suburb:''});if(byName)return byName;
  const n=pool.filter(v=>near(p,v));return n.length===1?n[0]:null}
/* 前台入口：venSearch + 邮编直搜（输入 3 到 4 位数字时按邮编找）。三处搜索框（发布球局 / 约 TA / 我的 Club）都走这一个，别各写各的。 */
// 邮编：优先用球场自带的；真实模式从服务器读来的球场没有 pc，按所在区查 SUBURBS（12-01 真机：搜 3163 搜不到）
function venPc(v){if(v.pc)return v.pc;const s=typeof SUBURBS!=='undefined'?SUBURBS.find(x=>x.name===v.suburb):null;return s?s.pc:''}
function venQuery(pool,q,opt){const s=String(q||'').trim(),r=venSearch(pool,s,opt);if(!/^\d{3,4}$/.test(s))return r;
  // 邮编命中的球场：有距离就近的在前（12-01 真机：按球场库原顺序排，2.0 / 2.1 km 排在 1.5 / 1.6 km 前面），没距离按简称；给了 limit 就截断
  const have=new Set(r.map(x=>x.v)),d=v=>{const k=opt&&opt.km?opt.km(v):null;return k==null?1e9:k};
  const more=pool.filter(v=>!have.has(v)&&String(venPc(v)).includes(s)).sort((a,b)=>d(a)-d(b)||String(a.short).localeCompare(String(b.short))).map(v=>({v,tier:3,via:null,amb:false})),all=[...r,...more];
  return opt&&opt.limit?all.slice(0,opt.limit):all}
