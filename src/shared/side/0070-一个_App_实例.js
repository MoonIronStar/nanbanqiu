/* ===== 一个 App 实例：手机或电脑 ===== */
function App(el,init){
  const S=Object.assign({near:true,place:0,qi:0,photo:false,court:null,view:null,open:null,k:1},init||{});
  S.real=init&&init.real!==undefined?!!init.real:sbReal();if(S.real)sbEnterReal();const sbfx=!S.real&&typeof window!=='undefined'&&window.NBQ_SB_FIXTURE,fh={R,NOW,M,H,CITY,norm};S.L=sbfx?sbfx.seed(fh):[];S.A=sbfx&&sbfx.album?sbfx.album(fh):[];S.rid=0;S.bl=new Set();S.gone=new Set();S.T=JSON.parse(JSON.stringify(TOPICS));el.classList.toggle('real',S.real);
  S.at=(init&&init.at)||null;S.loc=S.at||'';S.homes=(init&&init.home!==undefined)?(init.home?init.home.split(','):[]):['Kooyong','Glen Iris'];S.home=S.homes[0]||null;
  const desk=!!S.desk;el.classList.toggle('desk',desk);el.classList.toggle('embed',!!S.embed);el.classList.toggle('tap',!!S.embed||desk);const AE=()=>{const r=el.getRootNode();return r.activeElement||document.activeElement};
  el.innerHTML=`${desk||S.embed?'':`<div class="island"></div><div class="sbar"><span>${hm(Date.now())}</span><svg width="68" height="12" viewBox="0 0 68 12" fill="currentColor"><rect x="0" y="7" width="3" height="5" rx="1"/><rect x="5" y="5" width="3" height="7" rx="1"/><rect x="10" y="3" width="3" height="9" rx="1"/><rect x="15" y="1" width="3" height="11" rx="1"/><rect x="42" y="1" width="22" height="11" rx="3.2" fill="none" stroke="currentColor" stroke-opacity=".4"/><rect x="44" y="3" width="16" height="7" rx="1.6"/><rect x="65" y="4.5" width="2" height="4" rx="1" fill-opacity=".4"/></svg></div>`}
    <div class="view home"><div class="hd"><div><h3 data-gohome role="button" tabindex="0" aria-label="回到场边主页">场边</h3><div class="sub"><span class="dot"></span><span data-cnt></span></div></div><span class="sp"></span><button class="mine-t" data-mine><i></i>只看我的球场</button>${S.bell?`<button class="bell" data-bell aria-label="消息">${ic('i-bell')}<b data-bn hidden></b></button>`:''}</div>
      <div class="scroll" data-sc="home"><div data-s="home"></div></div><button class="more" data-more></button>${desk?'<aside class="rail"></aside>':''}<div class="remind"></div><div class="undo"></div>
      <div class="bar"><div class="qtp" data-qtp></div><div class="box"><span data-att></span><span class="hint hh" data-hint></span>${S.embed||desk?'<button class="open" data-open aria-label="写一条场边"></button>':''}<input data-in${S.embed||desk?' class="ghost" tabindex="-1" aria-hidden="true" autocomplete="off"':''} maxlength="${CFG.settings.post_max_len}"><button class="where" data-place></button><button class="cam" data-cam>${ic('cam')}</button><button class="send" data-send disabled>${ic('up')}</button><div class="lp" data-lp></div></div>
      ${desk?'':S.embed?'<div class="tabsp"></div>':`<div class="tabs"><span>${ic('i-compass')}发现</span><span>${ic('i-cal')}球局</span><span class="on">${ic('i-side')}场边</span><span data-me>${ic('i-user')}我的</span></div>`}</div></div>
    <div class="view court"></div><div class="view wall"></div><div class="view album"></div><div class="scrim" data-shut></div><div class="sheet"></div>
    <div class="cscrim"></div><div class="compose"></div><div class="share"></div><div class="viewer"></div><div class="acts"><div class="g"><button data-act="hide">不看这条</button><button class="warn" data-act="report">举报</button></div><div class="g g2"><button data-act="cancel">取消</button></div></div><div class="toast"></div>`;
  const $=s=>el.querySelector(s),inp=$('[data-in]'),sendB=$('[data-send]'),hint=$('[data-hint]'),list=$('[data-s="home"]'),sc=$('[data-sc="home"]');
  const toast=m=>{const t=$('.toast');t.textContent=m;t.classList.add('show');clearTimeout(t._t);t._t=setTimeout(()=>t.classList.remove('show'),1600)};
  // 写操作（F1b）：宿主页面的 gate 负责「没登录先登录、账号状态不允许的拦下」，通过后再做；登录后接着做（草稿还在）
  const need=(k,fn)=>S.gate?S.gate(k,fn):fn(),again=t=>{S.gok=1;try{t.click()}finally{S.gok=0}};
  const say=c=>toast(S.err?S.err(c):c);   // 错误码 → 给用户看的话（接口文档 §1）
  const rcnt=x=>x.rl?x.r.length:x.rn!=null?x.rn:x.r.length;
  const find=id=>S.L.find(y=>String(y.id)===String(id))||S.A.find(y=>String(y.id)===String(id));
  const pass=x=>!x.ed,recent=x=>pass(x)&&Date.now()-x.t<24*H;   // pass = 能显示（不看时间，到期与否由接口决定）；recent = 算进「今天」的统计
  // 顶上：今天 113 条
  const setCnt=()=>{const n=S.L.filter(recent).length+(S.real?0:96),old=S._n,c=$('[data-cnt]');
    if(!n){c.textContent='今天还没有新动态';S._n=n;return}
    if(old==null||!c.querySelector('.n'))c.innerHTML=`今天 <span class="n"><b>${n}</b></span> 条`;
    else if(n!==old){const o=c.querySelector('.n'),up=n>old;o.innerHTML=`<span class="roll"><b>${up?old:n}</b><b>${up?n:old}</b></span>`;
      o.firstChild.animate(up?[{transform:'translateY(0)'},{transform:'translateY(-50%)'}]:[{transform:'translateY(-50%)'},{transform:'translateY(0)'}],{duration:560,easing:'cubic-bezier(.3,1.3,.5,1)',fill:'forwards'}).onfinish=()=>{o.innerHTML=`<b>${n}</b>`}}
    S._n=n};
  S.lc={};S.lu={};S.lf=false;
  const LH=(x,o={})=>lineHTML(x,Object.assign({my:S.homes},o));
  const LHL=()=>{let n=0;return x=>LH(x,{lazy:!!(x.pic&&x.pic.ph)&&n++>=2})};   // 主列表（#488）：前 2 张带图卡片立即加载（首屏，原生 lazy 会让首屏图晚一拍），其余屏外延迟；文字帖不占名额
  const mycHTML=()=>S.homes.length?`<div class="myc"><span class="lb">我的球场</span><button data-myc="" class="${!S.filt?'on':''}">全部</button>${S.homes.map(h=>{const n=S.L.filter(x=>x.w===h&&!x.area&&Date.now()-x.t<3*H).length;return `<button data-myc="${h}" class="${S.filt===h?'on':''}">${esc(COURTS[h].n)}${n?`<b>${n}</b>`:''}</button>`}).join('')}</div>`:'';
  const rank=x=>score(x)+Math.log((S.homes.includes(x.w)&&!x.area?1.6:1)*(S.lc[catOf(x)]?.3:1)*(S.lu[U(x).n]?.3:1)*(S.lf&&(x.km||0)>2.5?.35:1));
  // 一条流，最多一个筛选：只看我的球场 / 某个球场 / 某个话题
  const tpId=id=>id&&S.T[id]&&S.T[id].moved||id;   // 新话题换号后临时项留着：面板旧行、草稿、延迟回调手里还是临时编号，读的时候换算
  const fOk=x=>S.mineOnly&&S.homes.length?(S.homes.includes(x.w)&&!x.area):!S.f?true:S.f.k==='court'?(x.w===S.f.v&&!x.area):x.topic===S.f.v;
  const fbarHTML=n=>{if(!S.f)return '';const tp=S.f.k==='topic',lab=tp?'#'+esc(S.T[S.f.v].t):esc(COURTS[S.f.v].n);
    return `<div class="fbar"><button class="fchip" data-fx>${lab}${ic('x')}</button><span data-fn>${cntTxt(n,homeKey())}</span>${tp?`<button class="fsh" data-tshare title="分享这个话题">${ic('share')}</button><span class="vw"><button data-vw="list" class="${S.vw!=='grid'?'on':''}" title="列表">${ic('i-list')}</button><button data-vw="grid" class="${S.vw==='grid'?'on':''}" title="照片墙">${ic('i-grid')}</button></span>`:''}</div>${tp?`<p class="fq">${esc(S.T[S.f.v].q)}</p>`:''}${tp&&sbMapTopic(S.f.v)?`<button class="fmap" data-mapopen="${SB_MAP_TOPICS[S.f.v]}">${ic('pin')}<span><b>打开${esc(sbMapName(SB_MAP_TOPICS[S.f.v]))}地图</b><small>看球友标的位置和感受，也可以标一个</small></span>${ic('chev')}</button>`:''}`};
  const gridHTML=L=>`<div class="it itg"><div class="wg">${L.map((x,i)=>`<div class="wt${x.pic?'':' tx2'}" data-ln="${x.id}"${x.pic?` style="aspect-ratio:${isPt(x.pic)?'4/5':'1/1'}"`:''}>${x.pic?PIC(x.pic,'hero',x.tone,{sz:'min(338px,calc((100vw - 36px)/2))',am:0,lazy:i>=4}):`<p>${esc(x.x)}</p>`}<span class="fl">${x.floor?'No.'+x.floor:''}</span></div>`).join('')}</div></div>`;
  // 手机：信息流里的引导
  const DAYN=()=>{const Cn={},Tn={};S.L.forEach(x=>{if(!recent(x))return;if(x.w&&!x.area&&COURTS[x.w])Cn[x.w]=(Cn[x.w]||0)+1;if(x.topic)Tn[x.topic]=(Tn[x.topic]||0)+1});return {Cn,Tn}};
  const hotHTML=()=>{const top=Object.entries(DAYN().Cn).sort((a,b)=>b[1]-a[1]).slice(0,6);if(top.length<2)return '';
    return `<div class="it itm"><div class="mh3"><span class="dot"></span>此刻热闹的球场</div><div class="hs3">${top.map(([k,n])=>`<button class="hc2" data-court="${k}"><b>${S.homes.includes(k)?'<i class="mdot"></i>':''}${esc(COURTS[k].n)}</b><small>今天 ${n} 条</small></button>`).join('')}</div></div>`};
  const talkHTML=()=>{const t=Object.entries(DAYN().Tn).sort((a,b)=>b[1]-a[1]);if(!t.length)return '';
    return `<div class="it itm"><div class="mh3">大家在聊</div><div class="hs3">${t.map(([k,n])=>`<button class="ht3" data-topic="${k}"><b>#${esc(S.T[k].t)}</b><small>今天 ${n} 条</small></button>`).join('')}</div></div>`};
  // 攒着的新动态（S.pend）：已经在 S.L 里，但还没画进列表。任何重画都要把它们排除、胶囊数跟着当前筛选走，否则重画会提前画出来、回顶后又放一次（重复）
  const held=x=>!!S.pend&&S.pend.includes(x);
  const pillSync=()=>{const n=(S.pend||[]).filter(x=>S.L.includes(x)&&pass(x)&&fOk(x)).length,m=$('[data-more]');S.qn=n;if(!m)return;if(n){m.textContent=`↑ ${n} 条新动态`;m.classList.add('show')}else m.classList.remove('show')};
  // 球场页 / 话题墙同规则（#344 PR3）：别人的新动态先攒在各自页面的列表（S.cpend / S.wpend，不混进首页的 S.pend），只亮自己的胶囊；点胶囊才放进来
  const heldC=x=>!!S.cpend&&S.cpend.includes(x),heldW=x=>!!S.wpend&&S.wpend.includes(x);
  const pill2=(sel,q,ok)=>{const n=(q||[]).filter(x=>S.L.includes(x)&&ok(x)).length,m=$(sel);if(!m)return n;if(n){m.textContent=`↑ ${n} 条新动态`;m.classList.add('show')}else m.classList.remove('show');return n};
  const cpillSync=()=>pill2('[data-cmore]',S.cpend,x=>x.w===S.court&&!x.area),wpillSync=()=>pill2('[data-wmore]',S.wpend,x=>x.topic===S.wall);
  // ---- 分页（取消 24 小时时效，20261208）：S.cur[视图] = 下一页游标（undefined 还没读过 · null 到底了）。视图 '' 首页 · 't:话题' · 'v:球场 id' · 'mine' 相册
  S.cur={};S.busy={};S.perr={};S.paged={};S.batch=0;S.dry=0;
  const courtKey=c=>{const v=c&&COURTS[c]&&COURTS[c].vid;return v?'v:'+v:''},homeKey=()=>S.f?(S.f.k==='topic'?'t:'+S.f.v:courtKey(S.f.v)):'';
  const cntTxt=(n,k)=>n+(S.real&&S.cur['']!==null&&S.cur[k]!==null?'+':'')+' 条';   // 还没翻到底：带 +
  const pgHTML=k=>{if(!S.real||!S.loaded)return '';const c=S.cur[k],own=k===''||k==='mine';
    if(c===null)return S.paged[k]?'<div class="sbpg">没有更早的了</div>':'';
    if(own?c===undefined:S.cur['']===null)return '';   // 首页还没读完；或全站都读完了（按话题 / 球场不用再单独取）
    if(S.perr[k]||S.dry>=5)return `<button class="sbpg" data-pg="${k}" data-pgre>${S.perr[k]?'没读到更早的 · 点这里重试':'看更早的'}</button>`;
    return `<div class="sbpg" data-pg="${k}"></div>`};
  const pgIO=window.IntersectionObserver?new IntersectionObserver(es=>es.forEach(e=>{if(e.isIntersecting)loadMore(e.target.dataset.pg)}),{rootMargin:'0px 0px 400px'}):null;
  const pgWatch=()=>el.querySelectorAll('.sbpg[data-pg]:not([data-pgre])').forEach(n=>{if(n._w)return;n._w=1;if(pgIO)pgIO.observe(n)});
  // 只换底部那一行；新一批插在它前面，看过的卡片一张不动
  const pgDraw=(k,add)=>{const put=(box,cards,opt)=>{if(!box)return;const old=box.querySelector(':scope>.sbpg');if(cards.length){box.querySelector(':scope>.empty')?.remove();const h=cards.map(x=>LH(x,opt)).join('');if(old)old.insertAdjacentHTML('beforebegin',h);else box.insertAdjacentHTML('beforeend',h)}if(old)old.remove()};
    const tail=box=>{if(box)box.insertAdjacentHTML('beforeend',pgHTML(k))},byT=a=>a.slice().sort((x,y)=>y.t-x.t);
    if(k==='mine'){const s=el.querySelector('.album .scroll'),t=s?s.scrollTop:0;if(S.album){drawAlbum();el.querySelector('.album .scroll').scrollTop=t}return}
    if(S.wall&&k==='t:'+S.wall)drawWall();
    if(S.court&&k===courtKey(S.court)){const b=el.querySelector('[data-s="court"]');if(b){const m=b.parentNode;m.querySelector(':scope>.sbpg')?.remove();put(b,byT(add.filter(x=>courtRows().includes(x))),{court:1});tail(m);const n=m.querySelector('[data-ccnt]');if(n)n.textContent=cntTxt(courtRows().length,k)}}
    if(k===homeKey()){const xs=add.filter(x=>pass(x)&&fOk(x));
      if(homeStale()||(S.f&&S.f.k==='topic'&&S.vw==='grid')){const t=sc.scrollTop;drawHome();sc.scrollTop=t}else{put(list,S.f?byT(xs):xs.slice().sort((a,b)=>rank(b)-rank(a)));tail(list);const n=list.querySelector('[data-fn]');if(n)n.textContent=cntTxt(S.L.filter(x=>pass(x)&&fOk(x)&&!held(x)).length,k)}}
    setCnt();if(desk)drawRail();pgWatch()};
  const loadMore=async(k,tap)=>{const net=rlNet();if(!net||!S.loaded||S.busy[k]||S.cur[k]===null||((k===''||k==='mine')&&S.cur[k]===undefined)||(S.perr[k]&&!tap))return;
    if(tap)S.dry=0;S.busy[k]=1;delete S.perr[k];const ep=S.ep,q={};if(S.cur[k])q.before=S.cur[k];if(k[0]==='t')q.topic=k.slice(2);if(k[0]==='v')q.venue=k.slice(2);
    const r=await net.get(k==='mine'?'/api/sideline/mine':'/api/sideline/feed',q,k==='mine'?undefined:{anon:true});delete S.busy[k];if(ep!==S.ep||!rlNet())return;
    if(!r.ok){S.perr[k]=1;pgDraw(k,[]);return}
    const posts=r.data.posts||[];rlTopics(r.data,posts);const c=rlCtx(r.data.profiles||{}),batch=k===''?++S.batch:0,add=[],pool=k==='mine'?S.A:S.L;
    posts.forEach(p=>{if(S.gone.has(String(p.id)))return;
      if(k==='mine'){if(S.A.some(y=>String(y.id)===String(p.id)))return;const x=sbFromPost(p,c);x.mine=true;x.album=1;x.priv=p.public===false;if(p.status==='hidden')x.hid=1;pool.push(x);add.push(x);return}
      let x=S.L.find(y=>String(y.id)===String(p.id));if(x){if(k===''&&x.side){x.side=0;x.pg=batch;add.push(x)}return}
      x=sbFromPost(p,c);if(k==='')x.pg=batch;else x.side=1;pool.push(x);add.push(x)});
    S.cur[k]=r.data.next||null;S.paged[k]=1;S.dry=add.some(x=>k==='mine'||fOk(x))?0:S.dry+1;recount();pgDraw(k,add)};
  el.addEventListener('click',e=>{const b=e.target.closest&&e.target.closest('[data-pgre]');if(b)loadMore(b.dataset.pg,true)});
  const drawHome=()=>{setCnt();const mine=!!(S.mineOnly&&S.homes.length),fil=mine||!!S.f;
    const L=S.L.filter(x=>pass(x)&&fOk(x)&&!held(x)&&(S.f||!x.side)).sort((a,b)=>fil?b.t-a.t:(a.pg||0)-(b.pg||0)||rank(b)-rank(a)),grid=S.f&&S.f.k==='topic'&&S.vw==='grid',rows=grid?[gridHTML(L)]:L.map(LHL());
    if(!fil&&!desk&&L.length){rows.splice(2,0,`<div class="it itc">${topicCard()}</div>`);if(rows.length>8)rows.splice(7,0,hotHTML());if(rows.length>14)rows.splice(13,0,talkHTML())}
    if(S.real&&!fil&&!L.length)rows.push(S.loaded?emptyCard():`<div class="empty">${S.loadErr?'没连上网络，稍后会自动重试':'正在读取场边…'}</div>`);
    if(fil&&!rows.length)rows.push(`<div class="empty">${mine?'你的球场还很安静':'这里还很安静'}</div>`);
    list.innerHTML=fbarHTML(L.length)+(!fil&&!desk?sbMapEntry():'')+rows.join('')+pgHTML(homeKey());pgWatch();list.classList.toggle('emp',!!(S.real&&S.loaded&&!fil&&!L.length));   // 一条都没有：只留一张邀请，居中（不再叠一张重复的「今日推荐」卡，11-24）
    {const sub=$('.hd .sub');if(sub)sub.classList.toggle('quiet',!S.L.filter(recent).length)}
    const mt=$('[data-mine]');if(mt){mt.classList.toggle('on',mine);mt.style.display=S.homes.length?'':'none'}
    pillSync();if(desk)drawRail()};
  const swap=(after,keep)=>{el.querySelectorAll('.xfade').forEach(n=>n.remove());const c=sc.cloneNode(true),top=sc.scrollTop;c.classList.add('xfade');c.removeAttribute('data-sc');c.querySelectorAll('.typing,.fxb,.fxsh,.ring,.bsh,.xfade').forEach(n=>n.remove());
    c.style.top=sc.offsetTop+'px';c.style.height=sc.offsetHeight+'px';sc.after(c);c.scrollTop=top;
    drawHome();if(!keep)sc.scrollTop=0;
    list.querySelectorAll(':scope>.it,:scope>.empty').forEach(e=>e.animate([{opacity:0,transform:'translateY(5px)'},{opacity:1,transform:'none'}],{duration:240,delay:40,easing:'cubic-bezier(.2,.8,.3,1)',fill:'backwards'}));
    c.animate([{opacity:1},{opacity:0}],{duration:170,easing:'cubic-bezier(.3,0,.6,1)',fill:'forwards'}).onfinish=()=>c.remove();if(after)after()};
  const setF=f=>{const pf=S.f;S.f=f;if(f&&(!pf||pf.k!==f.k||pf.v!==f.v)){if(f.k==='topic')track('sb_topic_view',{topic:S.T[f.v]&&S.T[f.v].user?'user':f.v});else if(f.k==='court')track('sb_court_view',{venue:f.v,via:'filter'})}S.vw=f&&f.k==='topic'?'grid':'list';if(S.rehint)S.rehint();setLoc(f&&f.k==='court'?f.v:(S.at||''));if(f)S.mineOnly=false;S.open=null;S.court=null;S.wall=null;state();if(desk)drawRail();const mt=$('[data-mine]');if(mt)mt.classList.toggle('on',!!(S.mineOnly&&S.homes.length));
    swap(()=>{const fb=list.querySelector('.fbar');if(!fb||!f)return;
      if(!pf)fb.animate([{opacity:0,transform:'scale(.96)'},{opacity:1,transform:'none'}],{duration:260,delay:60,easing:'cubic-bezier(.2,.8,.3,1)',fill:'backwards'});
      else{const ch=fb.querySelector('.fchip');if(ch)ch.animate([{opacity:.35},{opacity:1}],{duration:200,easing:'ease-out'})}})};
  // 电脑：右边一列「此刻」
  const drawRail=()=>{const r=$('.rail');if(!r)return;const since=Date.now()-24*H,Cn={},Tn={};
    S.L.forEach(x=>{if(x.w&&!x.area&&x.t>since&&COURTS[x.w])Cn[x.w]=(Cn[x.w]||0)+1;if(x.topic&&recent(x))Tn[x.topic]=(Tn[x.topic]||0)+1});
    const top=Object.entries(Cn).sort((a,b)=>b[1]-a[1]).slice(0,5),mx=top.length?top[0][1]:1,tags=Object.entries(Tn).filter(([k])=>k!==TODAY).sort((a,b)=>b[1]-a[1]);
    const on=(k,v)=>S.f&&S.f.k===k&&S.f.v===v?' on':'';
    const bare=S.real&&!S.L.filter(pass).length&&!S.f&&!S.mineOnly;el.classList.toggle('norail',bare);if(bare){r.innerHTML='';return}   // 一条都没有：右栏整个收起，空页面只留中间的邀请
    r.innerHTML=`${sbMapEntry()}<div class="rs1">${topicCard()}</div>
      ${top.length?`<div class="rh2">此刻热闹的球场<small>今天</small></div>`:''}${top.map(([k,n])=>`<button class="rc${on('court',k)}" data-court="${k}"><span class="rn2">${S.homes.includes(k)?'<i class="mdot"></i>':''}${esc(COURTS[k].n)}</span><span class="rb2"><i style="width:${(n/mx*100).toFixed(0)}%"></i></span><b>${n}</b></button>`).join('')}
      ${tags.length?`<div class="rh2">大家在聊<small>今天</small></div>${tags.map(([k,n])=>`<button class="rt2${on('topic',k)}" data-topic="${k}"><span>#${esc(S.T[k].t)}</span><b>${n}</b></button>`).join('')}`:''}
      ${top.length||tags.length?`<p class="rf">点一个球场或话题，左边只看它；再点一次回到全部。</p>`:''}`};
  const prep=h=>{const ref=list.querySelector(':scope>.it,:scope>.slot'),t=document.createElement('div');t.innerHTML=h;const n=t.firstElementChild;ref?list.insertBefore(n,ref):list.append(n);return n.querySelector('.ln')};
  // 球场：只回答「这条和哪块场有关」
  // 球场数据（#335 B2）：app 页里有全局 VEN / LOC → 真实球场 + 真实距离；独立原型页没有 → 退回演示球场
  const real=()=>typeof VEN!=='undefined'&&typeof LOC!=='undefined'&&Object.keys(VEN).length>0;
  const hereOK=()=>real()&&!!LOC.source&&LOC.source!=='default'&&LOC.lat!=null;
  const meV=()=>{const m=S.getMe?S.getMe():(typeof ME!=='undefined'?ME:null);return m&&typeof m==='object'?m:{home_club_ids:[]}};
  const pool=()=>Object.values(VEN).filter(v=>!v.custom||(v.owner===meV().id&&!sbReal()));   // 真实模式：自己在本机添加的球场服务器不认（发帖会带 venue_id），不放进可选（12-01 全局排查）
  // 真实球场用「简称」当键（帖子 / 提示 / 标签直接显示键，不能是内部编号）；和演示球场或别的球场重名时加区名
  const clash=(k,v)=>COURTS[k]&&COURTS[k].vid&&COURTS[k].vid!==v.id;   // 只有「别的真实球场」才算撞名；内置演示球场（无 vid）不算，真实球场直接接管那个键（#963）
  const courtOf=v=>{let k=v.short;if(clash(k,v))k=v.short+' · '+v.suburb;if(clash(k,v))k+=' #'+v.id;if(!COURTS[k]||!COURTS[k].vid)COURTS[k]={n:v.short,area:v.suburb,f:[],games:'',v:1,vid:v.id};if(hereOK())KM[k]=km(LOC,v);return k};
  const locSub=(k,g)=>g==='here'?'你在这里':COURTS[k].v?(KM[k]!=null&&hereOK()?fkm(KM[k]):''):fkm(KM[k]);   // 真实球场只留距离，不标区（区会把球场名挤成省略号）
  const locGroups=cur=>{const seen=new Set(),G=[];const take=(ks,g,l,n)=>{let a=ks.filter(k=>k&&COURTS[k]&&!seen.has(k));if(n)a=a.slice(0,n);a.forEach(k=>seen.add(k));if(a.length)G.push({g,l,a})};
    if(real()){take((meV().home_club_ids||[]).filter(i=>VEN[i]).map(i=>courtOf(VEN[i])),'mine','我的球场');
      if(hereOK())take(pool().sort((a,b)=>km(LOC,a)-km(LOC,b)).slice(0,5).map(courtOf),'near','附近');take([cur],'cur','已选');return G}
    take([S.at],'here','你在这里');take(S.homes||[],'mine','我的球场');take(Object.keys(KM).sort((a,b)=>KM[a]-KM[b]),'near','附近',3);return G};
  const found=q=>{q=q.trim().toLowerCase();return real()?pool().filter(v=>(v.name+' '+v.short+' '+v.suburb+' '+(v.pc||'')).toLowerCase().includes(q)).sort((a,b)=>hereOK()?km(LOC,a)-km(LOC,b):a.short.localeCompare(b.short)).slice(0,10).map(courtOf):Object.keys(COURTS).filter(k=>(k+' '+COURTS[k].n).toLowerCase().includes(q))};
  const locBtn=cls=>{const old=typeof nbqLocOld==='function'&&nbqLocOld();if(real()&&(LOC.source!=='gps'||old)&&typeof vpLocate==='function'){const t=hereOK()?'现按 '+esc(LOC.label)+(old?'（'+nbqLocAgeTxt()+'）':''):'看离你最近的球场';return cls==='pi'?`<button class="pi" data-clocate><span class="pin2">${ic('pin')}</span><div><b>使用当前位置</b><small>${t}</small></div></button>`:`<button class="${cls}" data-clocate><span class="dt"></span><b>使用当前位置</b><small>${t}</small></button>`}return''};
  const locRefresh=()=>{const lp=$('[data-lp]');if(S.lpOn&&lp)lp.innerHTML=lpHTML();const b=$('.pick .pk-b');if(S.cmp&&S.cmp.pick&&b)b.innerHTML=pkBody(S.cmp,($('.pick [data-cq]')||{}).value||'')};
  const lpHTML=()=>`<div class="lp-h">这条和哪块场有关？</div>${locGroups(S.loc).map(G=>`<div class="lp-l">${G.l}</div>${G.a.map(k=>`<button class="lq${G.g==='here'?' here':''}${S.loc===k?' on':''}" data-lq="${esc(k)}"><span class="dt"></span><b>${esc(COURTS[k].n)}</b><small>${G.g==='here'?'':locSub(k,G.g)}</small>${ic('check','ck')}</button>`).join('')}`).join('')}
    ${locBtn('lq no')}<button class="lq no${!S.loc?' on':''}" data-lq="none" style="margin-top:6px"><span class="dt"></span><b>不选</b>${ic('check','ck')}</button>`;
  const openLp=()=>{const lp=$('[data-lp]');if(!lp)return;lp.innerHTML=lpHTML();S.lpOn=true;lp.classList.add('on');$('[data-place]').classList.add('open')};
  const closeLp=()=>{const lp=$('[data-lp]');S.lpOn=false;if(lp)lp.classList.remove('on');const pl=$('[data-place]');if(pl)pl.classList.remove('open')};
  const locTxt=k=>k?k.toUpperCase():'球场';
  const setLoc=k=>{if(k===S.loc)return;const pl=$('[data-place]');S.loc=k;if(S.rehint)S.rehint();if(!pl)return;
    const old=pl.querySelector('.plv');if(!old){drawComposer();return}
    const w0=pl.offsetWidth,pr=pl.getBoundingClientRect(),r0=old.getBoundingClientRect();
    pl.querySelectorAll('.plv-out').forEach(n=>n.remove());
    old.className='plv-out';old.style.cssText=`position:absolute;left:${(r0.left-pr.left).toFixed(1)}px;top:${(r0.top-pr.top).toFixed(1)}px;white-space:nowrap`;
    const ns=document.createElement('span');ns.className='plv';ns.textContent=locTxt(k);pl.append(ns);pl.classList.toggle('set',!!k);
    const w1=pl.offsetWidth;
    pl.animate([{width:w0+'px'},{width:w1+'px'}],{duration:300,easing:'cubic-bezier(.2,.8,.3,1)'});
    old.animate([{opacity:1,transform:'none'},{opacity:0,transform:'translateY(-6px)'}],{duration:170,easing:'ease-in',fill:'forwards'}).onfinish=()=>old.remove();
    ns.animate([{opacity:0,transform:'translateY(6px)'},{opacity:1,transform:'none'}],{duration:240,delay:50,easing:'cubic-bezier(.2,.8,.3,1)',fill:'backwards'})};
  const drawComposer=()=>{const k=S.loc;
    const pl=$('[data-place]');if(!pl.querySelector('.plv')){pl.innerHTML=`${ic('pin')}<span class="plv"></span>`}const pv=pl.querySelector('.plv');if(pv.textContent!==locTxt(k))pv.textContent=locTxt(k);pl.classList.toggle('set',!!k);
    $('[data-cam]').classList.toggle('on',S.photo);
    $('[data-att]').innerHTML=S.photo?`<span class="att">${PIC('sunset','band')}</span>`:'';
    hint.style.display=inp.value?'none':'block';
    sendB.disabled=!(inp.value.trim()||S.photo)};
  const courtRows=()=>S.L.filter(x=>x.w===S.court&&!x.area&&!heldC(x)).sort((a,b)=>b.t-a.t);
  const drawCourt=()=>{const c=COURTS[S.court];if(!c)return;const L=courtRows(),v=$('.court');
    const mine=S.homes&&S.homes.includes(S.court);
    v.innerHTML=`<div class="cnav"><button class="ib" data-back>${ic('back')}</button><button class="bkh" data-gohome>场边</button></div>${desk?`<div class="dnav"><button class="backto" data-back>${ic('back')}<span>关闭</span></button></div>`:''}
      <div class="scroll" style="padding-top:0"><div class="ch"><div class="k">${mine?'我的球场 · '+esc(c.area.split(' · ').pop()):esc(c.area)}</div><h3>${esc(c.n)}</h3></div>
      
      <div class="mod"><div class="mh"><span class="dot"></span><b>大家发的</b><small data-ccnt>${cntTxt(L.length,courtKey(S.court))}</small></div>
        <div data-s="court">${L.map(x=>LH(x,{court:1})).join('')||'<div class="empty">这块场还没有动态</div>'}</div>${pgHTML(courtKey(S.court))}</div>
      </div>
      <div class="bar"><div class="box"><span class="hint" style="right:60px">在 ${esc(S.court)} 发一条…</span><input maxlength="${CFG.settings.post_max_len}" data-cin><button class="send" data-csend disabled>${ic('up')}</button></div></div><button class="more" data-cmore></button>`;
    cpillSync();pgWatch();
    const ci=v.querySelector('[data-cin]'),cs=v.querySelector('[data-csend]'),ch=v.querySelector('.hint');
    ci.oninput=()=>{cs.disabled=!ci.value.trim();ch.style.display=ci.value?'none':'block'};ci.onkeydown=e=>{if(e.key==='Enter'&&!nbqImeEnter(e)&&!cs.disabled)cs.click()}};
  const drawSheet=()=>{const x=find(S.open);if(!x)return;const a=ago(x.t),ps=x.pics||[];
    $('.sheet').innerHTML=`<div class="grab"></div><button class="bkh" data-gohome>场边</button>
      <div class="sh-top">${av(U(x),34)}<div class="who">${unb(U(x)).replace('class="un"','')}<small>${x.w?(x.area?`<span class="pl ar">${esc(x.w)} 附近</span>`:`<span class="pl" data-court="${esc(x.w)}">${esc(x.w)}</span>`)+'<i>·</i>':''}<span>${a}</span></small></div><span class="sp"></span>${x.mine&&x.pic?`<button class="ib2" data-share title="分享图片">${ic('share')}</button>`:''}<button class="ib2" data-menu>${ic('dots')}</button><button class="ib2 shx" data-shut>${ic('x')}</button></div>
      <div class="sh-sc">${ps.length?`<div class="hero${isPt(ps[0])?' pt':''}"><div class="hs">${ps.map((p,i)=>`<div class="hp" data-pic="${x.id}" data-pi="${i}">${PIC(p,'hero',x.tone)}</div>`).join('')}</div>${ps.length>1?`<div class="hd2">${ps.map((_,i)=>`<i${i?'':' class="on"'}></i>`).join('')}</div>`:''}</div>`:''}
        <div class="sh-t${[...x.x].length>80?' lg':''}">${esc(x.x)}</div>${x.topic?`<div class="floorbar"><button class="fb1" data-topic="${x.topic}"><b>#${esc(S.T[x.topic].t)}</b><span>No.${x.floor}</span>${ic('chev','')}</button>${x.real?'':`<button class="fb2" data-jie="${x.topic}">${ic('cam')}我也发一张</button>`}</div>`:''}
        
        <div class="life">${x.mine&&!x.real?`<div class="seen">${ic('eye')}<b data-views>0</b> 人看过<span>仅你可见</span></div>`:'<span></span>'}${ballBtn(x,true)}</div>
        <div class="rh" data-rh>${x.closed?'回复已关闭':rcnt(x)?rcnt(x)+' 条回复':'还没有回复'}</div>
        ${x.mine&&x.pend&&x.pend.length?`<div class="scr"><div class="scr-h">${ic('lock')}<b>${x.pend.length} 条回复等你确认</b><span>来自第一次和你说话的人，只有你看得到</span></div>${x.pend.map((r,i)=>{const u=uOf('s'+r.x);return `<div class="scr-r">${av(u,28)}<div><b>${esc(u.n)}</b><p>${esc(r.x)}</p></div><button data-scok="${i}">显示</button><button data-scno="${i}">忽略</button></div>`}).join('')}</div>`:''}<div class="rs">${x.r.map(r=>replyHTML(r,x)).join('')}</div></div>
      ${x.closed?'':`<div class="bar"><div class="box"><span class="hint" style="right:60px">回复…</span><input maxlength="${CFG.settings.reply_max_len}" data-rin><button class="send" data-rsend disabled>${ic('up')}</button></div></div>`}`;
    const hs=$('.sheet .hs');if(hs)hs.onscroll=()=>{const k=Math.round(hs.scrollLeft/hs.clientWidth);el.querySelectorAll('.sheet .hd2 i').forEach((d,i)=>d.classList.toggle('on',i===k))};
    if(x.mine&&!x.real){const v=$('[data-views]'),t0=performance.now();const f=t=>{const p=Math.min(1,(t-t0)/1100),e=1-Math.pow(1-p,3);v.textContent=Math.round(x.views*e);if(p<1)requestAnimationFrame(f)};setTimeout(()=>requestAnimationFrame(f),350)}
    const ri=$('[data-rin]'),rb=$('[data-rsend]'),rh=$('.sheet .hint');
    if(ri){S.rto=null;ri.oninput=()=>{rb.disabled=!ri.value.trim();rh.style.display=ri.value?'none':'block'};ri.onkeydown=e=>{if(e.key==='Enter'&&!nbqImeEnter(e)&&!rb.disabled)rb.click()};
      ri.onblur=()=>setTimeout(()=>{if(S.rto&&!ri.value&&AE()!==ri)clearRto()},220)}};
  const rtoHint=v=>{const h=$('.sheet .hint');if(!h)return;h.textContent=v;h.animate([{opacity:0,transform:'translateY(4px)'},{opacity:1,transform:'none'}],{duration:220,easing:'ease-out'})};
  const setRto=(n,row)=>{S.rto=n;el.querySelectorAll('.sheet .rr.tgt').forEach(r=>r.classList.remove('tgt'));row.classList.add('tgt');rtoHint(`回复 ${n}…`);const ri=$('[data-rin]');if(ri)ri.focus({preventScroll:true})};
  const clearRto=()=>{if(!S.rto)return;S.rto=null;el.querySelectorAll('.sheet .rr.tgt').forEach(r=>r.classList.remove('tgt'));rtoHint('回复…')};
  const drawViewer=()=>{const x=find(S.view);if(!x)return;
    $('.viewer').innerHTML=`<button class="x" data-close>${ic('x')}</button>${x.pics&&x.pics.length>1?`<button class="vn l" data-vnav="-1" aria-label="上一张">${ic('back')}</button><button class="vn r" data-vnav="1" aria-label="下一张">${ic('back')}</button>`:''}<div class="img">${(x.pics&&x.pics.length?x.pics:[x.pic]).map(p=>`<div>${PIC(p,'full',x.tone)}</div>`).join('')}</div>${x.pics&&x.pics.length>1?`<div class="hd2 vd">${x.pics.map((_,i)=>`<i${i===(S.viewI||0)?' class="on"':''}></i>`).join('')}</div>`:''}
      <div class="cap"><div class="t"><span class="tx">${esc(x.x)}</span></div><div class="m">${x.w?`<span class="pl">${esc(x.w)}</span><i>·</i>`:''}${String(x.id)[0]==='a'?`<span>${nbqYMD(x.t).m}.${nbqYMD(x.t).d} · 仅自己可见</span>`:`<span>${ago(x.t)}</span><span class="sp"></span>${ballBtn(x)}`}</div></div>`;
    const im=$('.viewer .img');if(im&&im.children.length>1){im.scrollLeft=(S.viewI||0)*im.clientWidth;const sy=()=>{const k=Math.round(im.scrollLeft/im.clientWidth),n=im.children.length;S.viewI=k;el.querySelectorAll('.viewer .vd i').forEach((d,i)=>d.classList.toggle('on',i===k));const l=$('.viewer .vn.l'),r=$('.viewer .vn.r');if(l)l.classList.toggle('off',k<=0);if(r)r.classList.toggle('off',k>=n-1)};im.onscroll=sy;sy()}};
  const vGo=d=>{const im=$('.viewer .img');if(!S.view||!im||im.children.length<2)return;const k=Math.max(0,Math.min(im.children.length-1,(S.viewI||0)+d));im.scrollTo({left:k*im.clientWidth,behavior:'smooth'})};
  if(desk)document.addEventListener('keydown',e=>{if(!S.view||!el.isConnected)return;if(e.key==='ArrowLeft')vGo(-1);else if(e.key==='ArrowRight')vGo(1);else if(e.key==='Escape'){S.view=null;state()}});
  const state=()=>{el.classList.toggle('incourt',!!S.court);el.classList.toggle('sheeting',!!S.open);el.classList.toggle('viewing',!!S.view);el.classList.toggle('composing',!!S.cmp);el.classList.toggle('sharing',!!S.share);el.classList.toggle('inwall',!!S.wall);el.classList.toggle('inalbum',!!S.album)};
  // 发图页：预览就是它在场边里的样子
  // 地点：发布时定位一次，从球场库里找附近的球场
  const scFills=(k,C)=>{const c=C.loc||'';if(c&&(k==='court'||k==='lost'))return (CFG.starters[k]||[]).map(s=>s.split('{球场}').join(c));return k==='court'?[`${c?c+' ':'这边'}现在有空场，`,c?`${c} 风好大，`:'今天风好大，',`刚下过雨，${c?c+' 的':''}场地`]:k==='lost'?[c?`在 ${c} 捡到一个`:'在球场捡到一个',c?`有没有人在 ${c} 看到一个`:'有没有人在球场看到一个']:[]};
  const sugTopics=C=>[...new Set([PSUG[C.pics[0]],TODAY,...SLOTT[slotNow()]].filter(Boolean))].slice(0,3);
  const stHTML=C=>{if(!SB_FILLS_ON())return '';const hide=C.text?' style="display:none"':'',F=C.topic?S.T[C.topic].fills:C.sc?scFills(C.sc,C):[];
    if(F.length)return `<div class="sts"${hide}>${F.map(f=>`<button class="st" data-fill="${esc(f)}">${esc(f)}<i>…</i></button>`).join('')}</div>`;
    if(C.topic)return '';
    return `<div class="sts"${hide}><div class="tsg">${sugTopics(C).map(id=>`<button data-tp="${id}"><b>#${esc(S.T[id].t)}</b><span>${esc(S.T[id].ask)}</span></button>`).join('')}<button class="more" data-ctp>看看别的话题${ic('chev','cv')}</button></div></div>`};
  const pkBody=(C,q)=>{const row=(k,g)=>`<button class="pi${g==='here'?' here':''}${C.loc===k?' on':''}" data-loc="${esc(k)}"><span class="pin2">${ic('pin')}</span><div><b>${esc(COURTS[k].n)}</b>${(()=>{const t=g==='here'?'你在这里':[g==='mine'?'我的球场':'',locSub(k,g)].filter(Boolean).join(' · ');return t?`<small>${t}</small>`:''})()}</div>${ic('check')}</button>`;
    if(q.trim()){const a=found(q);return a.length?`<div class="pk-g" style="margin-top:12px">${a.map(k=>row(k,'')).join('')}</div>`:'<p class="pk-f">未搜到球场，换一个试试</p>'}
    const lb=locBtn('pi');return `${lb?`<div class="pk-g" style="margin-top:12px">${lb}</div>`:''}${locGroups(C.loc).map(G=>`<div class="pk-l">${G.l}</div><div class="pk-g">${G.a.map(k=>row(k,G.g)).join('')}</div>`).join('')}
      <div class="pk-g" style="margin-top:18px"><button class="pi${!C.loc?' on':''}" data-loc="none"><span class="pin2">${ic('nopin')}</span><div><b>不选</b></div>${ic('check')}</button></div>`};
  const pickHTML=C=>`<div class="pk-h"><span style="width:28px"></span><b>这条和哪块场有关？</b><button data-pkx>完成</button></div><label class="pk-s">${ic('search')}<input data-cq placeholder="搜索球场" autocomplete="off"></label><div class="pk-b">${pkBody(C,'')}</div>`;
  const TONES=[['','原片'],['warm','暖阳'],['film','胶片'],['dawn','清晨']];
  const shHTML=k=>{const C=S.cmp,pic=C.pics[0];
    if(k==='topic')return `<p class="csh-t">选个话题</p><label class="tq"><span>#</span><input data-tq maxlength="${CFG.settings.name_max}" placeholder="搜索话题，或输入新话题"></label><div class="tl">${tRows('')}</div>`;
    return `<p class="csh-t">发布设置</p>${S.real&&!SB_LATER_ON()?'':`<div class="op" data-tg="later"><div><b>2 小时后再公开</b><p>打完球再让大家看到</p></div><span class="tg${C.later?' on':''}"></span></div>`}<div class="op" data-tg="replyOn"><div><b>允许回复</b></div><span class="tg${C.replyOn?' on':''}"></span></div>`};
  const GEN=CFG.generic;   // 太宽的词：后台配置
  const SIM=SB_ALIAS();   // 相似词：后台配置
  const tRows=q=>{const C=S.cmp,pic=C.pics[0],ids=Object.keys(S.T).filter(id=>!S.T[id].moved),lq=q.toLowerCase(),sim=Object.keys(SIM).filter(w=>lq.includes(w)).map(w=>SIM[w]),m=id=>!q||S.T[id].t.toLowerCase().includes(lq)||sim.includes(id),used=new Set(),G=[];
    const add=(l,a)=>{a=a.filter(id=>m(id)&&!used.has(id));a.forEach(id=>used.add(id));if(a.length)G.push([l,a])};
    add('今日推荐',[TODAY]);if(PSUG[pic])add('和你的照片很配',[PSUG[pic]]);add('常驻',ids.filter(id=>!S.T[id].user));add('大家发起的',ids.filter(id=>S.T[id].user).sort((a,b)=>S.T[b].n-S.T[a].n));
    const sub=id=>{const T=S.T[id];return id===TODAY?'今日推荐 · 已有 '+T.n+' 张':T.mine?'你刚发起的':T.user?`${T.by?`由 ${esc(T.by)} `:'大家'}发起 · ${T.n} 人发过`:T.n+' 条'};
    let h=G.map(([l,a])=>`<div class="pk-l">${l}</div>${a.map(id=>`<button class="pi${C.topic===id?' on':''}" data-tp="${id}"><span class="pin2">#</span><div><b>${esc(S.T[id].t)}</b><small>${S.T[id].ask?esc(S.T[id].ask)+' · ':''}${sub(id)}</small></div>${ic('check')}</button>`).join('')}`).join('');
    const exact=ids.some(id=>S.T[id].t.toLowerCase()===lq)||!!(SIM[lq]&&S.T[SIM[lq]]);
    if(q&&!exact&&!(S.real&&!SB_NEWTOPIC_ON())){const nw=sbGeneric(lq)?`<div class="tnew no"><b>#${esc(q)}</b> 话题过于宽泛，请写得更具体，例如 #反手终于开窍了</div>`:[...q].length<2?'':`<button class="pi tnew" data-tnew="${esc(q)}"><span class="pin2">+</span><div><b>新建 #${esc(q)}</b><small>发出后，别人也能用这个话题</small></div></button>`;
      h=sbGeneric(lq)?nw+(G.length?`<div class="pk-l">试试这些</div>`+h.replace(/<div class="pk-l">[^<]*<\/div>/g,''):''):(G.length?`<div class="pk-l">已有相似的</div>`+h.replace(/<div class="pk-l">[^<]*<\/div>/g,''):'')+nw}
    return h+(q?'':`<button class="pi${!C.topic?' on':''}" data-tp="" style="margin-top:8px"><span class="pin2">–</span><div><b>不加话题</b></div>${ic('check')}</button>`)};
  // 弹层 / 选球场从底部滑入前，先让键盘收完：键盘还在时页面被缩成「键盘上方那一小块」（.device.kb），弹层在小块里滑入会顶到最上面，键盘收起后再落回底部（11-17 真机）
  const kbDown=cb=>{const dev=document.querySelector('.device'),a=el.getRootNode().activeElement;
    if(a&&/^(INPUT|TEXTAREA)$/.test(a.tagName))a.blur();
    if(!dev||!dev.classList.contains('kb')){cb();return}
    let done=false;const go=()=>{if(done)return;done=true;mo.disconnect();clearTimeout(t);requestAnimationFrame(()=>requestAnimationFrame(cb))};
    const mo=new MutationObserver(()=>{if(!dev.classList.contains('kb'))go()}),t=setTimeout(go,600);mo.observe(dev,{attributes:true,attributeFilter:['class']})};
  const openSh=k=>{S.cmp.sh=k;$('.csh-p').innerHTML=shHTML(k);kbDown(()=>{if(S.cmp&&S.cmp.sh===k)$('.csh').classList.add('on')})};
  const closeSh=()=>{const was=S.cmp.sh;S.cmp.sh=null;$('.csh').classList.remove('on');setTimeout(()=>{drawCompose();if(was==='topic')topicIn()},380)};
  const topicIn=()=>{const h=$('.compose .ctop'),st=$('.compose .sts');if(h)h.animate([{opacity:0,transform:'translateY(-4px)'},{opacity:1,transform:'none'}],{duration:260,easing:'cubic-bezier(.2,.8,.3,1)'});
    if(st)[...st.children].forEach((n,i)=>n.animate([{opacity:0,transform:'translateY(5px)'},{opacity:1,transform:'none'}],{duration:260,delay:60+i*45,easing:'cubic-bezier(.2,.8,.3,1)',fill:'backwards'}))};
  // ---- 发布页真选图（#393 P4b）：选 → 压缩（逐张）→ 三变体入上传队列 → 格子里显示缩略图 + 进度 / 重试 / 移除；全部传完才能发布 ----
  const phReal=()=>S.real&&SB_PHOTOS_ON()&&SB_PHOTO_POST();
  const phPend=C=>C.ups.filter(u=>u.st!=='ok').length,phFail=C=>C.ups.some(u=>u.st==='fail');
  const phStIn=u=>u.st==='fail'?'':u.st==='proc'?'处理中':`<i style="width:${Math.round((u.p||0)*100)}%"></i>`;
  const phStC=u=>u.st==='fail'?'phst bad':u.st==='proc'?'phst':'phst up';
  // ④b：失败 = 卡片角上一个红点 + 照片行下面一行「N 张未上传 · 重试」；发布按钮不变样
  const phFl=C=>{const n=C.ups.filter(u=>u.st==='fail').length;return n?`<button data-prall>${n} 张未上传 · 重试</button>`:''};
  const phOne=(C,u)=>`<div class="ph1 pt${C.ups[0]===u&&C.ups.length>1?' cov':''}" data-u="${u.id}"><div class="tn${C.tone?' t-'+C.tone:''}"><img src="${u.url}" alt="" draggable="false" style="width:100%;height:100%;object-fit:cover;display:block"></div><button class="phx" data-pu="${u.id}" aria-label="移除">${ic('x')}</button>${u.st==='ok'?'':`<div class="${phStC(u)}">${phStIn(u)}</div>`}</div>`;
  const phsHTML=C=>C.ups.map(u=>phOne(C,u)).join('');
  const phOff=()=>phReal()&&S.phOff===true;
  const phAddBtn=C=>phOff()?'':phReal()&&!C.ups.length?'':`<button class="phadd" data-lib aria-label="添加照片">${ic('plus')}</button>`;
  const phGo=C=>{const g=$('.compose [data-cgo]');if(!g||!phReal())return;g.textContent=C.queued?'发布中，传完自动发':C.later?'稍后公开':'发布'};
  // 进度 / 状态变化只改变化的那一小块：整排重写会让每张图重播入场动画并重载图片，真机上 33% / 67% 时闪三下（#443）
  const phPatch=(h,C)=>{const old=new Map([...h.querySelectorAll('.ph1[data-u]')].map(n=>[n.dataset.u,n])),add=h.querySelector('.phadd');
    C.ups.forEach(u=>{const n=old.get(u.id);old.delete(u.id);
      if(!n){const t=document.createElement('template');t.innerHTML=phOne(C,u);h.insertBefore(t.content.firstElementChild,add);return}
      const im=n.querySelector('img');if(im&&im.getAttribute('src')!==u.url)im.setAttribute('src',u.url);
      const tn=n.querySelector('.tn');if(tn)tn.className='tn'+(C.tone?' t-'+C.tone:'');
      let st=n.querySelector('.phst');if(u.st==='ok'){if(st)st.remove()}else{const h2=phStIn(u);if(!st)n.insertAdjacentHTML('beforeend',`<div class="${phStC(u)}">${h2}</div>`);else{if(st.className!==phStC(u))st.className=phStC(u);if(st.innerHTML!==h2)st.innerHTML=h2}}});
    old.forEach(n=>n.remove());
    {const ns=C.ups.map(u=>h.querySelector('.ph1[data-u="'+u.id+'"]')).filter(Boolean),cur=[...h.querySelectorAll('.ph1[data-u]')];
      if(ns.some((n,i)=>n!==cur[i]))ns.forEach(n=>h.insertBefore(n,h.querySelector('.phadd')));
      ns.forEach((n,i)=>n.classList.toggle('cov',i===0&&ns.length>1))}
    const want=C.ups.length<3?phAddBtn(C):'',cur=h.querySelector('.phadd');
    if(!want){if(cur)cur.remove()}else{const t=document.createElement('template');t.innerHTML=want;const nb=t.content.firstElementChild;if(!cur)h.appendChild(nb);else if(cur.outerHTML!==nb.outerHTML)cur.replaceWith(nb)}};
  const phPaint=C=>{if(S.cmp!==C)return;phDraftSave(C);const h=$('.compose .phs');if(!h)return;phPatch(h,C);{const w=$('.compose .phfw');if(w){const f=phFl(C);if(w.innerHTML!==f)w.innerHTML=f}}
    if(C.queued){if(phFail(C))C.queued=false;else if(!phPend(C)){C.queued=false;phGo(C);const g=$('.compose [data-cgo]');if(g){S.gok=1;try{g.click()}finally{S.gok=0}}return}}
    phGo(C);const t=$('.compose .tones2');if(SB_TONES_ON()&&!t&&C.ups.length)drawCompose()};
  const phUpMsg=c=>c==='login_required'?'登录过期了，重新登录后点「重试」':c==='photos_unavailable'?'照片服务还没开通，稍后再试':c==='photos_paused'?'照片功能暂时关闭了':c==='photo_net'?'网络不稳，点「重试」再传一次':'没传上去（'+(c||'未知')+'），点「重试」';
  const phQueue=C=>C.q||(C.q=sbPhQueue({put:sbPhPutMake(rlNet()),on:it=>{const u=C.ups.find(x=>x.name===it.name);if(u){const was=u.st;u.st=it.st==='wait'?'up':it.st;u.p=it.p||0;u.code=it.code;if(u.st==='fail'&&was!=='fail')toast(phUpMsg(u.code));phPaint(C)}}}));
  const phMsg=c=>c==='photo_not_image'||c==='photo_decode'||c==='photo_empty'?'这张格式暂时不支持，换一张或截图再发':c==='photo_too_big'?'这张图太大了，换一张试试':'这张图没处理好，换一张试试';
  const phAdd=async files=>{const C=S.cmp;if(!C)return;const k=sbPhPick(files,C.ups.length);if(k.skip)toast('最多三张');
    for(const f of k.take){const u={id:'u'+(++UID),st:'proc',p:0,url:URL.createObjectURL(f)};C.ups.push(u);phPaint(C);
      try{const r=await sbPhRun(f,sbPhEnv());if(S.cmp!==C||!C.ups.includes(u)){continue}u.name=r.name;u.w=r.w;u.h=r.h;URL.revokeObjectURL(u.url);u.url=URL.createObjectURL(r.parts.t);u.fu=URL.createObjectURL(r.parts.full);phQueue(C).add(r.name,r.parts);sbPhThumb(r.parts.t).then(th=>{if(th&&C.ups.includes(u)){u.th=th;phDraftSave(C)}})}
      catch(e){const i=C.ups.indexOf(u);if(i>=0)C.ups.splice(i,1);URL.revokeObjectURL(u.url);toast(phMsg(e&&e.code));phPaint(C)}}};
  // 拖拽排序（P4c）：长按某张图 0.35 秒后在图之间拖动换位，第一张 = 封面；没长按就动 = 横向滚动（不抢滚动）
  let PG=null;const pgEnd=()=>{if(!PG)return;clearTimeout(PG.t);if(PG.mv)phDraftSave(S.cmp);PG.n.classList.remove('drag');PG=null};
  el.addEventListener('pointerdown',e=>{const n=e.target.closest&&e.target.closest('.compose .ph1[data-u]');if(!n||e.target.closest('button')||!S.cmp||S.cmp.ups.length<2)return;pgEnd();
    PG={n,id:n.dataset.u,x:e.clientX,y:e.clientY,on:0,pid:e.pointerId,t:setTimeout(()=>{if(!PG||PG.n!==n)return;PG.on=1;n.classList.add('drag');try{n.setPointerCapture(PG.pid)}catch(_){}if(navigator.vibrate)try{navigator.vibrate(8)}catch(_){}},350)}});
  el.addEventListener('pointermove',e=>{if(!PG)return;if(!PG.on){if(Math.hypot(e.clientX-PG.x,e.clientY-PG.y)>10)pgEnd();return}
    const C=S.cmp;if(!C)return pgEnd();const from=C.ups.findIndex(u=>u.id===PG.id);let to=from;
    PG.n.parentNode.querySelectorAll('.ph1[data-u]').forEach(m=>{if(m===PG.n)return;const r=m.getBoundingClientRect();if(e.clientX>r.left&&e.clientX<r.right)to=C.ups.findIndex(u=>u.id===m.dataset.u)});
    if(to!==from&&to>=0){C.ups=sbPhMove(C.ups,from,to);const p=PG.n.parentNode,ms=[...p.querySelectorAll('.ph1[data-u]')],tg=ms[to];p.insertBefore(PG.n,to>from?tg.nextSibling:tg);[...p.querySelectorAll('.ph1[data-u]')].forEach((n,i)=>n.classList.toggle('cov',i===0&&ms.length>1));PG.mv=1}});
  el.addEventListener('touchmove',e=>{if(PG&&PG.on)e.preventDefault()},{passive:false});
  ['pointerup','pointercancel'].forEach(k=>el.addEventListener(k,pgEnd));
  // 草稿（P4c）：每步写本机，微信 / iOS 杀页重进能恢复文字和已传的图；丢弃 / 发出去 / 换账号（sbPhDraftGet 比对 uid）都会清
  const phDraftSave=C=>{if(!C||S.cmp!==C||!phReal()||C.redo)return;const me=meUser().id;if(!me)return;const d=sbPhDraftOf(C);if(d)sbPhDraftSet(me,d);else sbPhDraftClear()};
  const phRelease=C=>{if(!C)return;C.ups.forEach(u=>{URL.revokeObjectURL(u.url);if(u.fu)URL.revokeObjectURL(u.fu);if(C.q&&u.name)C.q.cancel(u.name)})};
  const phDrop=C=>{sbPhDraftClear();phRelease(C)};
  const phBlk=C=>`<div class="phs">${phReal()?phsHTML(C):''}${phReal()?'':C.pics.map(q=>`<div class="ph1${isPt(q)?' pt':''}">${PIC(q,'hero',C.tone)}<button class="phx" data-pk="${q}">${ic('x')}</button></div>`).join('')}${(phReal()?C.ups.length:C.pics.length)<3?phAddBtn(C):''}</div><div class="phfw">${phReal()?phFl(C):''}</div>`;
  // 球场就地选：键盘上方一行芯片，不收键盘、不弹浮层；搜索更多才进完整选择页
  const cqHTML=C=>{const ks=[];locGroups(C.loc).forEach(G=>G.a.forEach(k=>{if(!ks.includes(k))ks.push(k)}));
    return ks.slice(0,6).map(k=>`<button class="cq${C.loc===k?' on':''}" data-ql="${esc(k)}">${esc(COURTS[k].n)}</button>`).join('')+`<button class="cq${C.loc?'':' on'}" data-ql="none">不选</button><button class="cq" data-cpl2>搜索…</button>`};
  const cqPatch=()=>{const C=S.cmp,q=$('.cqk'),b=$('[data-cpl]'),n=C.loc&&COURTS[C.loc]?COURTS[C.loc].n:'';
    if(q){q.innerHTML=cqHTML(C);q.classList.toggle('on',!!C.cq)}if(b){b.classList.toggle('set',!!n);const sp=b.querySelector('span');if(sp)sp.textContent=n||'球场'}};
  // 正文框随字数长高（上限在 CSS：.cmp-sc textarea 的 max-height，再长框内滚动）；字数放宽到 300 后不能再固定两三行
  const grow=t=>{t.style.height='auto';t.style.height=Math.max(t.scrollHeight,64)+'px'};
  const drawCompose=()=>{const C=S.cmp,pic=C.pics[0],plab=C.loc&&COURTS[C.loc]?COURTS[C.loc].n:'',ph=C.topic?(S.T[C.topic].ask||`说说 #${S.T[C.topic].t}`):(C.ph&&C.sc?C.ph:C.sc==='lost'?'捡到东西了？':'今天打得怎么样？'),old=$('.cmp-sc'),top=old?old.scrollTop:0,ae=$('[data-ctext]'),had=!!ae&&el.getRootNode().activeElement===ae,ss=had?ae.selectionStart:0,se=had?ae.selectionEnd:0;
    const keepF=$('.compose [data-cfile]');   // 文件框跨重画保留同一个：系统选图开着时换掉它，选完的图会丢（iOS）
    $('.compose').innerHTML=`<div class="cmp-top"><button data-cx>取消</button><button class="bkh" data-gohome>场边</button><button class="go" data-cgo>${C.later?'稍后公开':'发布'}</button></div>
      <div class="cmp-sc">
        <button class="ctop${C.topic?' on':''}" data-ctp><em>#</em><b>${C.topic?esc(S.T[C.topic].t):'加个话题'}</b>${ic('chev','cv')}</button>
        <textarea data-ctext maxlength="${CFG.settings.post_max_len}" rows="2" placeholder="${esc(ph)}">${esc(C.text)}</textarea>
        ${stHTML(C)}
        <p class="cnote"${C.text?' style="display:none"':''}>${C.later?'2 小时后公开':'所有人可见'}${C.replyOn?'':' · 不允许回复'}，一直保留，可随时删除</p>
        ${phBlk(C)}
        ${C.lib?`<div class="lib">${['outfit','shoes','gear','shadow','sunset'].map(q=>{const i=C.pics.indexOf(q);return `<button class="pkb${i>=0?' on':''}" data-pk="${q}">${C.libReady?PIC(q,'band'):''}<i>${i>=0?i+1:''}</i></button>`}).join('')}</div>`:''}
        ${SB_TONES_ON()&&(pic||C.ups.length)?`<div class="tones2">${TONES.map(t=>`<button class="${C.tone===t[0]?'on':''}" data-tone="${t[0]||'none'}">${t[1]}</button>`).join('')}</div>`:''}
        <div class="ctool">${phOff()?'':`<button class="chip ico${(phReal()?C.ups.length:C.pics.length)?' set':' pri'}" data-lib aria-label="添加照片">${ic('cam')}<span>${(phReal()?C.ups.length:C.pics.length)?(phReal()?C.ups.length:C.pics.length)+'/3':'照片'}</span></button>`}<button class="chip${plab?' set':''}" data-cpl aria-label="选择球场">${ic('pin')}<span>${esc(plab||'球场')}</span></button><span class="sp"></span><button class="chip ico${C.later||!C.replyOn?' set':''}" data-cset title="发布设置">${ic('sliders')}</button></div>
        <div class="cqk${C.cq?' on':''}">${cqHTML(C)}</div>
      </div>
      <input type="file" accept="image/*" multiple hidden data-cfile>
      <div class="pick${C.pick?' on':''}">${pickHTML(C)}</div>
      <div class="csh${C.sh?' on':''}"><div class="csh-b" data-cshx></div><div class="csh-p">${C.sh?shHTML(C.sh):''}</div></div>`;
    $('.cmp-sc').scrollTop=top;
    let cf=$('[data-cfile]');if(cf&&keepF){cf.replaceWith(keepF);cf=keepF}if(cf)cf.onchange=()=>{const fs=[...cf.files];cf.value='';phAdd(fs)};phGo(C);
    const cp=$('.compose');cp.classList.remove('cmp-ty');
    const ct=$('[data-ctext]'),fl=$('.compose .sts'),cn=$('.compose .cnote');ct.onfocus=()=>cp.classList.add('cmp-ty');ct.onblur=()=>cp.classList.remove('cmp-ty');ct.oninput=()=>{grow(ct);C.text=ct.value;clearTimeout(C.dt);C.dt=setTimeout(()=>phDraftSave(C),300);if(fl)fl.style.display=C.text?'none':'';if(cn)cn.style.display=C.text?'none':''};
    grow(ct);
    if(had){ct.focus({preventScroll:true});try{ct.setSelectionRange(ss,se)}catch(e){}}};
  // 取消：键盘还在时页面被缩成「键盘上方一小块」，卡片在小块里下滑、键盘收完又整体回弹 = 卡顿 + 重影（11-24 真机）。
  // 所以和 openSh 一样先让键盘收完再下滑；收的这一小会儿 .cmpclosing 立刻给反馈并挡住二次点击（防重复取消 / 误点发布）。
  // 草稿立刻清、照片地址等下滑结束再释放（否则下滑途中照片会先变空白）。
  const closeCmp=()=>{const C=S.cmp;if(!C||C.closing)return;C.closing=true;el.classList.add('cmpclosing');
    kbDown(()=>{el.classList.remove('cmpclosing');if(S.cmp!==C)return;sbPhDraftClear();S.cmp=null;state();setTimeout(()=>phRelease(C),520)})};
  const phChk=()=>{if(!phReal())return;const C=S.cmp;sbPhotosPaused((u,o)=>fetch(u,o)).then(v=>{const was=S.phOff===true;S.phOff=v;if(was!==v&&S.cmp===C&&C)drawCompose()})};
  const openCompose=o=>{clearTimeout(S.libT);S.cmp=Object.assign({pics:[],tone:'',text:'',loc:S.loc,ph:'',sc:null,sig:false,later:false,reply:'all',topic:null,keep:false,anon:false,replyOn:true,pick:false,lib:false,libReady:false,sh:null,ups:[]},o);
    if(phReal()&&!o.redo&&!(o.text||'').trim()&&!(o.ups&&o.ups.length)){const d=sbPhDraftGet(meUser().id);if(d){const C=S.cmp;C.text=d.text||'';C.tone=d.tone||'';if(!C.topic&&d.topic&&S.T[d.topic])C.topic=d.topic;if(d.loc&&COURTS[d.loc])C.loc=d.loc;
      C.ups=(d.ups||[]).slice(0,3).map(x=>({id:'u'+(++UID),st:'ok',p:1,url:x.th,name:x.name,w:x.w,h:x.h,th:x.th}));if(C.ups.length||C.text.trim())setTimeout(()=>toast('已恢复上次没发完的内容'),600)}}
    // 先把整页排好（在屏幕外），下一帧再滑上来：滑动时只动一整张卡片，没有任何东西在里面陆续出现
    S.cmp.topic=tpId(S.cmp.topic);phChk();drawCompose();void $('.compose').offsetHeight;requestAnimationFrame(()=>requestAnimationFrame(state));
    // 打开即聚焦（要在点击这一下的调用栈里，iOS 才肯弹键盘）；选照片进来时不聚焦，免得键盘盖住照片格
    if(!S.cmp.lib&&!S.cmp.sh&&!S.cmp.pickPh){const t=$('[data-ctext]');if(t)try{t.focus({preventScroll:true})}catch(e){}}
    // 照片最重，等卡片到位后再放进已经留好的格子里
    if(S.cmp.lib)S.libT=setTimeout(libFill,440)};
  const libFill=()=>{const C=S.cmp;if(!C||C.libReady)return;C.libReady=true;el.querySelectorAll('.compose .pkb').forEach(b=>{const q=b.dataset.pk;b.insertAdjacentHTML('afterbegin',PIC(q,'band'));const v=b.firstElementChild;if(v)v.animate([{opacity:0},{opacity:1}],{duration:180,easing:'ease-out'})})};
  // 带走一张图：9:16
  const dt=t=>{const d=cwOf(t,CITY.tz,true),y=d.getFullYear(),p=n=>String(n).padStart(2,'0');return `${y===nbqYMD(Date.now()).y?'':y+'.'}${d.getMonth()+1}.${p(d.getDate())}  ${p(d.getHours())}:${p(d.getMinutes())}`};   // 分享图：城市时间、绝对日期（#997）
  const MK=`<svg viewBox="0 0 100 100"><use href="#ballR"/></svg>场边`;
  const card0=(x,T)=>T==='photo'
    ?`<div class="fill">${PIC(x.pic,'full',x.tone)}</div><div class="scg"></div><div class="mk">${MK}<span>${esc(CITY.en.toUpperCase())}</span></div><div class="scb"><div class="s1">${esc(x.x)}</div><div class="s2">${x.w?esc(x.w)+'  ·  ':''}${dt(x.t)}</div>${U(x).anon?'':`<div class="s3">${esc(U(x).n)}</div>`}</div>`
    :`<div class="mk">${MK}<span>${esc(CITY.en.toUpperCase())}</span></div><div class="ph2">${PIC(x.pic,'full',x.tone)}</div><div class="s1">${esc(x.x)}</div><div class="s2">${x.w?esc(x.w)+'  ·  ':''}${dt(x.t)}</div><div class="ft"><span>${U(x).anon?'':esc(U(x).n)}</span><span>nanbanqiu.app</span></div>`;
  const floorCard=x=>{const T=S.T[x.topic];return `<div class="mk">${MK}<span>${esc(CITY.en.toUpperCase())}</span></div><div class="flh"><b>#${esc(T.t)}</b><span>NO.<em>${x.floor}</em></span></div><div class="ph2">${PIC(x.pic,'hero',x.tone)}</div><div class="s1">${esc(x.x)}</div><div class="ft2"><span>${x.w?esc(x.w).toUpperCase()+' · ':''}${dt(x.t).split('  ')[0]}</span><span>你也来一张 →</span></div>`};
  const card=(x,T)=>T==='floor'?floorCard(x):card0(x,T);
  const wallCard=id=>{const T=S.T[id],P=S.L.filter(x=>x.topic===id&&x.pic).sort((a,b)=>b.floor-a.floor).slice(0,9);
    return `<div class="mk">${MK}<span>${esc(CITY.en.toUpperCase())}</span></div><div class="wtt"><b>#${esc(T.t)}</b><small>${T.daily?CITY.zh+'的'+WD[melNow().dow]:CITY.zh} · ${T.n} 张</small></div><div class="wgr">${P.map(x=>`<i>${PIC(x.pic,'hero',x.tone)}<em>${x.floor}</em></i>`).join('')}</div><div class="ft"><span>nanbanqiu.app</span><span>你也来一张 →</span></div>`};
  const drawShare=()=>{const T=S.share,isW=T==='wall',x=isW?null:find(S.open);if(!isW&&!x)return;
    const tpls=isW?[]:x.topic?[['floor','编号'],['photo','照片'],['paper','留白'],['night','夜']]:[['photo','照片'],['paper','留白'],['night','夜']];
    $('.share').innerHTML=`<div class="sh2-top"><button class="ib3" data-sx>${ic('x')}</button><b>${isW?'分享这个话题':'分享图片'}</b><span style="width:34px"></span></div>
      <div class="stage2"><div class="sc t-${T}">${isW?wallCard(S.shTopic||S.wall):card(x,T)}</div></div>
      ${tpls.length?`<div class="tpls">${tpls.map(t=>`<button data-tpl="${t[0]}" class="${T===t[0]?'on':''}">${t[1]}</button>`).join('')}</div>`:''}
      <div class="outs"><button data-sv="存到相册了">${ic('down')}<span>存到相册</span></button><button data-sv="打开 Instagram 快拍…">${ic('story')}<span>Instagram 快拍</span></button><button data-sv="打开小红书…">${ic('book')}<span>小红书</span></button></div>
      <p class="snote">${isW?'图上只有照片和编号，没有名字。':'只能分享自己发的，图上不含回复。'}</p>`};
  // 留给自己
  const drawAlbum=()=>{const mineA=S.A.filter(x=>!S.gone.has(String(x.id))),y0=nbqYMD(Date.now()).y,md=t=>{const d=nbqYMD(t);return `${d.m}.${d.d}`};
    $('.album').innerHTML=`<div class="cnav"><button class="ib" data-aback>${ic('back')}</button><button class="bkh" data-gohome>场边</button></div>
      <div class="scroll" style="padding-top:0"><div class="ah"><h3>我发布的场边</h3><p>${!mineA.length&&(!S.real||S.mineRead)&&typeof NBQ_ME2_ON!=='undefined'&&NBQ_ME2_ON?'你发过的场边，会收在这里':'你发的每一条都在这里。'}</p></div>
      ${nbqByMonth(mineA).map(({y,m,items})=>`<div class="mon">${y===y0?['','一','二','三','四','五','六','七','八','九','十','十一','十二'][m]+'月':y+'年'+m+'月'}</div><div class="ag">${items.map(x=>x.pic?`<div class="at" data-pic="${x.id}">${PIC(x.pic,'hero',x.tone,{sz:ALSZ,lazy:true})}<em>${md(x.t)}${x.priv?' · 仅自己':''}</em></div>`:`<div class="at tx3"><p>${esc(x.x)}</p><em>${md(x.t)}${x.priv?' · 仅自己':''}</em></div>`).join('')}</div>`).join('')}${pgHTML('mine')}</div>`;pgWatch()};
  let undoT;
  // 真实模式没有「撤回」按钮：加 .solo，左右留白对称。这里别用块注释：上面的 accept="image/*" 会让静态守卫把中间整段当注释
  const showUndo=msg=>{const u=$('.undo'),D=S.undoHold?6e5:8000;u.classList.toggle('solo',!!S.real);u.innerHTML=S.real?`<span>已发布</span><i></i>`:`<span>${msg}</span><button data-undo>撤回</button><i></i>`;u.classList.add('show');
    u.querySelector('i').animate([{transform:'scaleX(1)'},{transform:'scaleX(0)'}],{duration:D,easing:'linear',fill:'forwards'});clearTimeout(undoT);undoT=setTimeout(()=>u.classList.remove('show'),D)};
  const collapse=row=>{const n=row.closest('.slot')||row.closest('.it')||row,h=n.offsetHeight;n.style.overflow='hidden';
    n.animate([{height:h+'px',opacity:1},{height:'0px',opacity:0,marginTop:'0px',marginBottom:'0px'}],{duration:440,easing:'cubic-bezier(.4,0,.2,1)'}).onfinish=()=>n.remove()};
  // 话题卡：叠起来的三张 + 楼数
  const topicCard=()=>{const T=S.T[TODAY],th=S.L.filter(x=>x.topic===TODAY&&x.pic).sort((a,b)=>b.floor-a.floor).slice(0,3).reverse();
    return `<div class="tpc" data-topic="${TODAY}"><div><span class="k">${T.k}</span><span class="tt">#${esc(T.t)}</span><small>已有 <span class="n"><b>${T.n}</b></span> ${S.real?'条 · 说一句':'张 · 我也发一张'}</small></div><div class="stk">${th.map(x=>`<i>${PIC(x.pic,'band',x.tone)}</i>`).join('')}</div></div>`};
  // 空状态 = 邀请（不造假）：今日话题 + 一句提问 + 3 个一点即填 + 说一句 / 发照片（照片开关关时只有「说一句」；电脑端右栏此时整个收起）
  function emptyCard(){const T=S.T[TODAY];if(!T)return '<div class="empty">今天还没有人说话 · 来说第一句吧</div>';
    const F=(T.fills||[]).slice(0,3),ph=SB_PHOTOS_ON()&&(!S.real||SB_PHOTO_POST()&&S.phOff!==true);   // 真实模式下发图被紧急关 / 后台暂停时不摆「发照片」（点进去是死路）
    return `<div class="empty sbe"><span class="k">${esc(T.k||'今日话题')}</span><b>#${esc(T.t)}</b><p>${esc(T.ask||'今天还没有人说话 · 来说第一句吧')}</p>${F.length?`<div class="sts">${F.map(f=>`<button class="st" data-efill="${esc(f)}">${esc(f)}…</button>`).join('')}</div>`:''}<div class="ebt"><button class="go" data-esay>说一句</button>${ph?'<button data-esay="pic">发照片</button>':''}</div></div>`}
  const refreshTopic=x=>{const old=list.querySelector('.tpc');
    if(old&&x.topic===TODAY){const n=S.T[TODAY].n,tmp=document.createElement('div');tmp.innerHTML=topicCard();const nc=tmp.firstElementChild;
      const o=nc.querySelector('.n');o.innerHTML=`<span class="roll"><b>${n-1}</b><b>${n}</b></span>`;old.replaceWith(nc);
      o.firstChild.animate([{transform:'translateY(0)'},{transform:'translateY(-50%)'}],{duration:560,delay:900,easing:'cubic-bezier(.3,1.3,.5,1)',fill:'forwards'}).onfinish=()=>{o.innerHTML=`<b>${n}</b>`};
      const nt=nc.querySelector('.stk i:last-child');if(nt&&x.pic)nt.animate([{transform:'translateY(-30px) rotate(20deg) scale(.6)',opacity:0},{transform:'rotate(8deg)',opacity:1}],{duration:700,delay:700,easing:'cubic-bezier(.3,1.4,.5,1)',fill:'backwards'})}
    if(S.wall===x.topic){if(x.mine){drawWall();const t=$(`.wall [data-ln="${x.id}"]`);if(t)t.classList.add('nw')}else{(S.wpend=S.wpend||[]).push(x);wpillSync()}}};
  // 话题墙：一栋楼
  const drawWall=()=>{const T=S.T[S.wall];if(!T)return;const P=S.L.filter(x=>x.topic===S.wall&&!heldW(x)).sort((a,b)=>b.floor-a.floor),v=$('.wall'),old=v.querySelector('.scroll'),top=old?old.scrollTop:0;
    v.innerHTML=`<div class="cnav"><button class="ib" data-wback>${ic('back')}</button><button class="bkh" data-gohome>场边</button><button class="ib" data-wshare title="分享这个话题">${ic('share')}</button></div>
      <div class="scroll" style="padding-top:0"><div class="wh"><div class="k">${T.k}</div><h3>#${esc(T.t)}</h3><p>${esc(T.q)}</p><div class="ws"><span class="dot"></span><b>${T.n}</b> 张 · 最新在前</div></div>
      <div class="wg">${P.map(x=>`<div class="wt${x.ed?' ed tx2':x.pic?'':' tx2'}"${x.ed?'':` data-ln="${x.id}"`}${x.pic?` style="aspect-ratio:${isPt(x.pic)?'4/5':'1/1'}"`:''}>${x.pic?PIC(x.pic,'hero',x.tone):`<p>${esc(x.x)}</p>`}<span class="fl">${x.ed?'No.1 · 场边出题':'No.'+x.floor}</span></div>`).join('')}</div>${pgHTML('t:'+S.wall)}</div>
      <button class="wfab" data-wgo>${ic('cam')}我也发一张</button><button class="more" data-wmore></button>`;
    v.querySelector('.scroll').scrollTop=top;wpillSync();pgWatch()};
  // 重画开着的详情时带上没发出去的回复（换账号 / 登录失效重读首页、读回详情都会走到，#906）
  const redrawSheet=()=>{const ri=$('[data-rin]'),v=ri&&ri.value;drawSheet();const n=v&&$('[data-rin]');if(n){n.value=v;if(n.oninput)n.oninput()}};
  const render=()=>{drawHome();drawComposer();if(S.court)drawCourt();if(S.open)redrawSheet();if(S.view)drawViewer();if(S.wall)drawWall();if(S.album)drawAlbum();if(S.cmp)drawCompose();if(S.share)drawShare();state()};

  // 滚动状态：手指在屏幕上，或 250ms 内还在滚（惯性）
  // 把攒着的新动态放进列表：只在用户点了「↑ N 条新动态」胶囊时（#344：新动态一律先攒着，不自己冒出来）。
  // 直接放、没有让高度增长的出现动画；网格视图整块重画（drawHome 不再排除它们）。
  // 新帖动线（#504）：胶囊收起 → 平缓回顶 → 新帖组腾位置（高度 0→实高一次）→ 依次亮起 + 新帖强调（约 6.5s 后褪去）
  const easeIO=t=>t<.5?4*t*t*t:1-Math.pow(-2*t+2,3)/2,reduced=()=>matchMedia('(prefers-reduced-motion:reduce)').matches;
  const entTop=done=>{const from=sc.scrollTop;if(from<6||reduced()){sc.scrollTop=0;done();return}
    const dur=Math.min(1000,Math.max(520,380+from*.35))*entK(),t0=performance.now();let stop=0;sc.addEventListener('touchstart',()=>{stop=1},{once:true,passive:true});
    (function step(now){if(stop){sc.scrollTop=0;done();return}const p=Math.min(1,(now-t0)/dur);sc.scrollTop=from*(1-easeIO(p));p<1?requestAnimationFrame(step):done()})(t0)};
  const entNew=xs=>{if(!xs.length)return;const k=entK(),tmp=document.createElement('div');tmp.innerHTML=xs.map(x=>LH(x)).join('');const its=[...tmp.children];xs.forEach(x=>sbEntSeen(String(x.id)));
    const ref=list.querySelector(':scope>.it,:scope>.slot'),grp=document.createElement('div');grp.className='slot';its.forEach(e=>grp.append(e));ref?list.insertBefore(grp,ref):list.append(grp);
    if(reduced()){grp.replaceWith(...its);return}
    entEnd();const h=grp.offsetHeight,dv=document.createElement('div');dv.className='nwdiv';dv.textContent='刚到 '+xs.length+' 条';grp.after(dv);
    its.forEach(e=>e.classList.add('fresh'));grp.style.overflow='hidden';
    grp.animate([{height:'0px'},{height:h+'px'}],{duration:SB_TEMPO.dur*700*k,easing:'cubic-bezier(.19,1,.22,1)'}).onfinish=()=>grp.replaceWith(...grp.children);
    entRun(its,true,0);setTimeout(()=>dv.classList.add('on'),(SB_TEMPO.start*.6+800)*k);
    setTimeout(()=>{its.forEach(e=>e.classList.add('settle'));dv.classList.remove('on');setTimeout(()=>{its.forEach(e=>e.classList.remove('fresh','settle'));dv.remove()},3300*k)},6500*k)};
  // 首页「空状态」与数据是否一致：空 ⟺ 邀请（.sbe）+ list.emp。增量改 DOM（发布 / 点胶囊 / 到期 / 撤回）会跨过这条边界，对不上就整页重画（11-27：发第一条后邀请还在 #811；点胶囊 / 最后一条消失同类）
  const homeStale=()=>{const mine=!!(S.mineOnly&&S.homes.length),fil=mine||!!S.f;return !!(S.real&&S.loaded&&!fil&&!S.L.some(x=>pass(x)&&fOk(x)&&!held(x)))!==list.classList.contains('emp')};
  const homeSync=(ms=0)=>setTimeout(()=>{if(homeStale()){drawHome();sc.scrollTop=0}},ms);   // 删除类要等收起动画（440ms）走完再看
  const flushNew=()=>{const q=S.pend;S.pend=null;S.qn=0;const m=$('[data-more]');if(m)m.classList.remove('show');
    if(S.f&&S.f.k==='topic'&&S.vw==='grid'){drawHome();return}
    const xs=q?q.filter(x=>S.L.includes(x)&&pass(x)&&fOk(x)).sort((a,b)=>b.t-a.t):[];   // 最新的在最上
    if(xs.length&&homeStale()){drawHome();sc.scrollTop=0;return}   // 空首页点胶囊：整页重画，邀请去掉
    // 回顶最长约 1s：这期间可能切了话题 / 球场（整页重画，S.pend 已空，这几条可能已经画出来了）→ 放进去之前按现在的筛选再挑一遍（#1280）
    entTop(()=>entNew(xs.filter(x=>S.L.includes(x)&&pass(x)&&fOk(x)&&!held(x)&&!list.querySelector(`[data-ln="${x.id}"]`))))};
  // 球场页 / 话题墙的胶囊：点了才放进来，直接放、不做增高动画，回顶、收起
  const flushCourt=()=>{const q=S.cpend;S.cpend=null;const cl=$('[data-s="court"]');
    if(cl&&q&&q.length){cl.querySelector('.empty')?.remove();q.filter(x=>S.L.includes(x)&&x.w===S.court&&!x.area).sort((a,b)=>a.t-b.t).forEach(x=>cl.insertAdjacentHTML('afterbegin',LH(x,{court:1})));$('[data-ccnt]').textContent=cntTxt(courtRows().length,courtKey(S.court))}
    const m=$('[data-cmore]');if(m)m.classList.remove('show');const c=$('.court .scroll');if(c)c.scrollTop=0};
  const flushWall=()=>{S.wpend=null;drawWall();const w=$('.wall .scroll');if(w)w.scrollTop=0};
  // 新的一句
  const insertPost0=(x,mine)=>{S.L.unshift(x);setCnt();
    if(desk)setTimeout(drawRail,50);
    // 别人的新动态（列表 / 网格都一样）：不论用户在不在顶部，一律先攒着、只亮「↑ N 条新动态」，不碰页面；点胶囊才放进来（#344）。
    // 自己刚发的照旧立刻出现。
    if(!mine&&pass(x)&&fOk(x)){(S.pend=S.pend||[]).push(x);pillSync()}
    else if(S.f&&S.f.k==='topic'&&S.vw==='grid'){if(fOk(x))setTimeout(drawHome,30)}
    else if(mine&&pass(x)&&fOk(x)&&homeStale()){drawHome();sc.scrollTop=0}   // 一条都没有时发的第一条：空状态邀请要换成有内容的列表（11-27 用户：发完上面还停着「说一句 / 发照片」）
    else if(pass(x)&&fOk(x))birth(prep(LH(x)),{k:S.k,typing:!mine});
    if(S.court&&S.court===x.w&&!x.area){const cl=$('[data-s="court"]');if(cl){
      if(mine){cl.querySelector('.empty')?.remove();cl.insertAdjacentHTML('afterbegin',LH(x,{court:1}));birth(cl.firstElementChild.querySelector('.ln'),{k:S.k,typing:false});$('[data-ccnt]').textContent=cntTxt(courtRows().length,courtKey(S.court))}
      else{(S.cpend=S.cpend||[]).push(x);cpillSync()}}}};
  // 新的回应
  const insertPost=(x,mine)=>{if(mine)S.lastMine=x;if(x.topic&&!x.floor)x.floor=++S.T[x.topic].n;insertPost0(x,mine);if(x.topic)refreshTopic(x)};
  const addReply=(id,text,f={})=>{const x=find(id);if(!x)return;const r={x:text,t:Date.now(),id:++S.rid,...f};x.r.push(r);if(f.me&&x.rn!=null)x.rn++;
    if(!f.me){const k=x.mine?'sb_reply':f.to===ME_U.n?'sb_reply_to':null;if(k)ntf({kind:k,post:x,reply:r,actor:RU(r,x)})}
    el.querySelectorAll(`[data-s] [data-ln="${x.id}"]`).forEach(row=>{const h0=row.offsetHeight,tmp=document.createElement('div');tmp.innerHTML=LH(x,{court:!!row.closest('[data-s="court"]')});const nr=tmp.querySelector('.ln');row.replaceWith(nr);replyIn(nr,h0,{k:S.k,typing:!f.me})});
    if(String(S.open)===String(x.id)){const rs=$('.sheet .rs');rs.insertAdjacentHTML('beforeend',replyHTML(r,x));$('[data-rh]').textContent=x.r.length+' 条回复';
      const s=$('.sh-sc');s.scrollTo({top:s.scrollHeight,behavior:'smooth'});bubbleIn(rs.lastElementChild.querySelector('.tx'),{k:S.k,typing:!f.me,perm:true,right:false,delay:120})}};
  // 点网球
  const tapBall=(id,opt={})=>{const x=find(id),a=x.b+(x.my?1:0);x.my=!x.my;if(S.real&&!opt.noNet)ballNet(x);const b=x.b+(x.my?1:0),up=b>a;
    el.querySelectorAll(`[data-ball="${x.id}"]`).forEach(btn=>{btn.classList.toggle('on',x.my);btn.querySelector('use').setAttribute('href',x.my?'#ball':'#ball0');
      const o=btn.querySelector('.odo');o.innerHTML=`<span class="roll"><b>${F99(up?a:b)||'&nbsp;'}</b><b>${F99(up?b:a)||'&nbsp;'}</b></span>`;
      o.firstChild.animate(up?[{transform:'translateY(0)'},{transform:'translateY(-50%)'}]:[{transform:'translateY(-50%)'},{transform:'translateY(0)'}],{duration:420,delay:x.my?ANI.L1-20:0,easing:'cubic-bezier(.3,1.3,.5,1)',fill:'both'}).onfinish=()=>{const v=x.b+(x.my?1:0);o.innerHTML=v?`<b>${F99(v)}</b>`:''};
      const sv=btn.querySelector('svg'),bw=btn.querySelector('.bw');
      if(!x.my){sv.getAnimations().forEach(a=>a.cancel());bw.querySelectorAll('.bsh,.ring').forEach(n=>n.remove())}
      if(x.my)tossSync(sv,bw);
      else if(false){sv.animate([{transform:'none',easing:'cubic-bezier(.2,.7,.4,1)'},{transform:'translateY(-17px) rotate(-200deg) scale(1.1)',offset:.42,easing:'cubic-bezier(.6,0,.9,.5)'},{transform:'translateY(0) rotate(-330deg) scale(1.24,.76)',offset:.76},{transform:'translateY(-2px) rotate(-350deg) scale(.96,1.04)',offset:.88},{transform:'rotate(-360deg)'}],{duration:720});
        const sh=document.createElement('span');sh.className='bsh';bw.append(sh);sh.animate([{transform:'scale(1)',opacity:.3},{transform:'scale(.35)',opacity:.08,offset:.42},{transform:'scale(1.35)',opacity:.42,offset:.76},{transform:'scale(1)',opacity:0}],{duration:720}).onfinish=()=>sh.remove();
        const ring=document.createElement('span');ring.className='ring';bw.append(ring);ring.animate([{transform:'scale(.5)',opacity:.9},{transform:'scale(2.4)',opacity:0}],{duration:620,delay:540,easing:'ease-out',fill:'both'}).onfinish=()=>ring.remove()}
      else sv.animate([{transform:'scale(1)'},{transform:'scale(.72,.8)',offset:.4},{transform:'scale(1)'}],{duration:320,easing:'ease-out'})})};
  // 双击：一个大网球从上面弹下来
  const catchFx=(sv,bw)=>{sv.animate([{transform:'scale(1)'},{transform:'scale(1.65)',offset:.26},{transform:'scale(.8)',offset:.56},{transform:'scale(1.08)',offset:.8},{transform:'scale(1)'}],{duration:500,easing:'ease-out'});
    const rg=document.createElement('span');rg.className='ring';bw.append(rg);rg.animate([{transform:'scale(.6)',opacity:1},{transform:'scale(2.7)',opacity:0}],{duration:560,easing:'cubic-bezier(.2,.8,.3,1)'}).onfinish=()=>rg.remove()};
  const bump=id=>el.querySelectorAll(`[data-ball="${id}"]`).forEach(b=>catchFx(b.querySelector('svg'),b.querySelector('.bw')));
  const ntf=o=>{try{S.ntf&&S.ntf(o)}catch(e){console.error(e)}};
  // 别人点 / 取消网球（演示和测试用；正式版由接口推过来）
  const otherBall=(id,n,on=true)=>{const x=find(id);if(!x||!n)return;const L=x.bu||(x.bu=[]),i=L.findIndex(b=>b.n===n);
    if(on&&i<0){L.push({n,c:uOf('b'+n).c,t:Date.now()});x.b++}else if(!on&&i>=0){L.splice(i,1);x.b=Math.max(0,x.b-1)}else return;
    el.querySelectorAll(`[data-ball="${x.id}"] .odo`).forEach(o=>{const v=x.b+(x.my?1:0);o.innerHTML=v?`<b>${F99(v)}</b>`:''});if(on)bump(x.id);
    if(x.mine)ntf({kind:'sb_ball',post:x,on,actor:{n,c:uOf('b'+n).c}})};
  const fx=(c,x,y,h)=>{const e=document.createElement('span');e.className=c;e.style.left=x+'px';e.style.top=y+'px';if(h)e.innerHTML=h;el.append(e);return e};
  // 一条轨迹：上升一路减速，到顶速度为零，再从零加速下落；落地压扁、泛圈；轻弹一次；停稳；落进涟漪
  // 网球抛起：方案 E″
  // 起：上升越来越慢地靠近最高点；停：顶上停约 0.12 秒，只轻轻浮一下；落：从静止慢慢起步，越落越快。
  // 转：转速跟着球速走，最高点仍在慢慢转，下落时越转越快；着地一瞬间转速被地面吃掉一大半，之后每弹一次更低、更慢，停下时回到原来的角度。
  const EF=1100,ET1=190,ET2=105;
  const ANI={L1:EF,RB:EF+ET1,L2:EF+2*ET1,R2:EF+2*ET1+ET2,L3:EF+2*ET1+2*ET2,ST:EF+2*ET1+2*ET2+50,T:EF+2*ET1+2*ET2+470};
  const flight=(t,H)=>{if(t<520)return -H*(1-Math.pow(1-t/520,3));if(t<640)return -H-H/100*(1-Math.cos(2*Math.PI*(t-520)/120));if(t<EF)return -H*(1-Math.pow((t-640)/460,2.6));
    const d=t-EF;if(d<2*ET1){const u=(d-ET1)/ET1;return -.13*H*(1-u*u)}if(d<2*ET1+2*ET2){const u=(d-2*ET1-ET2)/ET2;return -.03*H*(1-u*u)}return 0};
  const {SPD,ANG}=(()=>{const T=ANI.T,Y=new Float32Array(T+1),S=new Float32Array(T+1),G=new Float32Array(T+1);for(let t=0;t<=T;t++)Y[t]=flight(t,1);
    let vm=0;for(let t=1;t<EF;t++)vm=Math.max(vm,Math.abs(Y[t]-Y[t-1]));let a=0,wL=0;
    for(let t=0;t<=T;t++){G[t]=a;let w;if(t<EF){const sp=t>0?Math.abs(Y[t]-Y[t-1])/vm:1;S[t]=sp;w=.2+.81*sp*(t>640?1.3:1);wL=w}
      else{const d=t-EF,s=Math.min(1,d/(2*ET1+2*ET2+80));w=wL*(.4+.6*Math.exp(-d/22))*Math.pow(1-s,1.6)}a-=w}
    const k=Math.round(G[T]/360)*360/G[T];for(let t=0;t<=T;t++)G[t]*=k;return {SPD:S,ANG:G}})();
  const squash=t=>{let q=0,st=0;const g=(d,w)=>Math.exp(-(d/w)*(d/w));[[ANI.L1,1],[ANI.L2,.36],[ANI.L3,.1]].forEach(([c,a])=>{const d=t-c;q+=a*(g(d,30)-.26*g(d-64,26));st+=a*g(d+24,16)});return [1+.24*q-.05*st,1-.28*q+.08*st]};
  const trajectory=(H,hb,Rr)=>{const K=[],T=ANI.T;for(let t=0;t<T;t+=12){const [sx,sy]=squash(t),y=flight(t,H)+(1-sy)*Rr;
      K.push({offset:+(t/T).toFixed(5),transform:`translateY(${y.toFixed(2)}px) scale(${sx.toFixed(4)},${sy.toFixed(4)}) rotate(${ANG[t].toFixed(2)}deg)`})}
    K.push({offset:1,transform:`translateY(0px) scale(1,1) rotate(${ANG[T].toFixed(0)}deg)`});return K};
  const shadowK=(k=1,C='translate(-50%,-50%) ')=>{const K=[],T=ANI.T;for(let t=0;t<T;t+=24){const h=-flight(t,1),[sx]=squash(t),fin=Math.min(1,t/120),fout=t>ANI.ST?Math.max(0,1-(t-ANI.ST)/(T-ANI.ST)):1;
      K.push({offset:+(t/T).toFixed(5),opacity:+(k*(.46-.34*h)*fin*fout).toFixed(3),transform:C+`scale(${((1.15-.6*h)*(1+.5*(sx-1))).toFixed(3)})`})}
    K.push({offset:1,opacity:0,transform:C+'scale(.7)'});return K};
  // 拖影：只在快的时候出现，最高点没有
  const ghostK=k=>{const K=[],T=ANI.T;for(let t=0;t<T;t+=24)K.push({offset:+(t/T).toFixed(5),opacity:+(t<EF?k*SPD[t]:0).toFixed(3)});K.push({offset:1,opacity:0});return K};
  const tossSync=(sv,bw)=>{sv.animate(trajectory(17,3,5.6),{duration:ANI.T});
    const sh=document.createElement('span');sh.className='bsh';bw.append(sh);sh.animate(shadowK(.85,''),{duration:ANI.T}).onfinish=()=>sh.remove();
    [[ANI.L1,640,2.6,.95],[ANI.L2,420,1.6,.45]].forEach(([d,du,to,op])=>{const rg=document.createElement('span');rg.className='ring';rg.style.opacity=0;bw.append(rg);rg.animate([{transform:'scale(.5)',opacity:op},{transform:`scale(${to})`,opacity:0}],{duration:du,delay:d,easing:'cubic-bezier(.2,.8,.3,1)',fill:'forwards'}).onfinish=()=>rg.remove()})};
  const bigBall=(host,ev,id)=>{const box=host.closest('.it')||host.closest('.sh-sc')||el,R=box.getBoundingClientRect(),hr=host.getBoundingClientRect(),
      scr=(host.closest('.sh-sc,[data-sc],.scroll')||el).getBoundingClientRect(),hd=host.closest('.home')?el.querySelector('.home .hd'):null,top=Math.max(scr.top,hd?hd.getBoundingClientRect().bottom:scr.top),
      bar=host.closest('.sheet')?el.querySelector('.sheet .bar'):el.querySelector('.home .bar'),bot=Math.min(scr.bottom,bar?bar.getBoundingClientRect().top+20:scr.bottom),
      vt=Math.max(hr.top,top),vb=Math.min(hr.bottom,bot),cy=(vt+vb)/2,Hh=Math.round(Math.max(40,Math.min(104,(cy-top-38)*.9))),
      x0=hr.left+hr.width/2-R.left+(box.scrollLeft||0),y0=cy-R.top+(box.scrollTop||0),fx=(c,x,y,h)=>{const e=document.createElement('span');e.className=c;e.style.left=x+'px';e.style.top=y+'px';if(h)e.innerHTML=h;box.append(e);return e},C='translate(-50%,-50%) ',x=find(id),was=x&&x.my,A=ANI;
    const sh=fx('fxsh',x0,y0+26),b=fx('fxb',x0,y0,'<svg viewBox="0 0 100 100"><use href="#ball"/></svg>'),sv=b.firstChild;
    const TJ=trajectory(Hh,0,24);b.animate(TJ,{duration:A.T,fill:'forwards'});
    [[26,.2],[52,.1]].forEach(([d,k])=>{const gb=fx('fxb fxg',x0,y0,'<svg viewBox="0 0 100 100"><use href="#ball"/></svg>');gb.style.opacity=0;b.before(gb);gb.animate(TJ,{duration:A.T,delay:d});gb.animate(ghostK(k),{duration:A.T,delay:d}).onfinish=()=>gb.remove()});
    sv.animate([{transform:'scale(.4)',opacity:0},{transform:'scale(1)',opacity:1}],{duration:200,easing:'cubic-bezier(.2,.7,.3,1)'});
    sv.animate([{transform:'translateY(0px) scale(1)',opacity:1},{transform:'translateY(7px) scale(.5)',opacity:0}],{duration:A.T-A.ST,delay:A.ST,easing:'cubic-bezier(.4,0,.2,1)',fill:'forwards'}).onfinish=()=>b.remove();
    sh.animate(shadowK(),{duration:A.T,fill:'forwards'}).onfinish=()=>sh.remove();
    const ring=(c,delay,dur,to,op)=>{const r=fx(c,x0,y0+25);r.animate([{transform:C+'scale(.3)',opacity:op},{transform:C+`scale(${to})`,opacity:0}],{duration:dur,delay,easing:'cubic-bezier(.2,.75,.3,1)',fill:'forwards'}).onfinish=()=>r.remove()};
    ring('fxr',A.L1,840,2.6,1);ring('fxr',A.L2,520,1.5,.45);ring('fxr w',A.ST-20,900,2.2,.75);
    for(let i=0;i<6;i++){const dir=i%2?1:-1,dx=dir*(16+Math.random()*26),dy=-(3+Math.random()*10),d=fx('fxd'+(i%3?'':' w'),x0+dir*10,y0+24);
      d.animate([{transform:C+'scale(1)',opacity:1},{transform:`translate(calc(-50% + ${dx.toFixed(1)}px),calc(-50% + ${dy.toFixed(1)}px)) scale(.3)`,opacity:0}],{duration:460+Math.random()*120,delay:A.L1,easing:'cubic-bezier(.1,.7,.3,1)',fill:'forwards'}).onfinish=()=>d.remove()}
    host.animate([{transform:'scale(1)'},{transform:'scale(.99)',offset:.35},{transform:'scale(1)'}],{duration:340,delay:A.L1,easing:'ease-out'});
    if(ev&&ev.isTrusted)setTimeout(()=>{try{navigator.vibrate&&navigator.vibrate(10)}catch(e){}},A.L1);
    if(x&&!was){tapBall(id);track('sb_ball',{post_id:x.id,on:true,via:'double'})}else setTimeout(()=>bump(id),A.L1)};
  const dbl=(host,id,e)=>bigBall(host,e,id);
  const flyArrow=b=>b.querySelector('svg').animate([{transform:'none'},{transform:'translateY(-22px)',opacity:0,offset:.45},{transform:'translateY(20px)',opacity:0,offset:.46},{transform:'none',opacity:1}],{duration:560,easing:'ease-in-out'});
  const openSheet=(id,via)=>{S.open=id;drawSheet();requestAnimationFrame(state);const x=find(id),ld=x&&S.real?loadPost(x):null;
    if(x)track('sb_post_view',{post_id:x.id,own:!!x.mine,via:via||(S.album?'album':S.court?'court':S.wall||(S.f&&S.f.k==='topic')?'topic':'feed')});return ld};   // 返回真实模式读详情的那一下（点开通知要等回复读进来再定位）
  const shut=()=>{S.open=null;el.classList.remove('acting');state()};
  // 左上「场边」：任何一层一点就回主页（收掉所有盖着的层、清筛选）；发布页有没发出的内容先确认（#460 第 1 步）
  const goHome=()=>{const C=S.cmp;if(C&&((C.text||'').trim()||C.pics.length||(C.ups&&C.ups.length))&&!window.confirm('发布页还有没发出的内容，回主页会丢掉。要回去吗？'))return false;
    if(S.homing)return true;S.homing=true;if(C)C.closing=true;el.classList.add('cmpclosing');
    // 键盘还在时先让它收完再收层，免得在缩小的页面里滑完又回弹（同 closeCmp，11-24）；没键盘时 kbDown 同步执行，行为不变
    kbDown(()=>{S.homing=false;el.classList.remove('cmpclosing');homeNow()});return true};
  const homeNow=()=>{
    clearTimeout(S.libT);const oc=S.cmp;sbPhDraftClear();if(oc)setTimeout(()=>phRelease(oc),520);S.cmp=null;S.view=null;S.open=null;S.court=null;S.cpend=null;S.wall=null;S.wpend=null;S.album=false;S.share=null;S.shTopic=null;S.rto=null;el.classList.remove('acting');
    if(S.f||S.mineOnly){S.mineOnly=false;setF(null)}else{state();if(desk)drawRail()}
    drawHome();sc.scrollTop=0};
  // 帖子卡片：手机上可以从顶部条往下拖，或内容已经在最上面时往下拉关闭（跟手；松手超过 110px 或甩得够快就收起，否则弹回）
  if(!desk){const sh=$('.sheet'),scrim=$('.scrim');let g=null;
    const drop=()=>{sh.classList.remove('dragging');sh.style.transform='';scrim.style.opacity='';scrim.style.transition=''};
    sh.addEventListener('touchstart',e=>{g=null;if(!S.open||e.touches.length!==1||e.target.closest('input,textarea'))return;
      const zone=e.target.closest('.grab,.sh-top'),sc=e.target.closest('.sh-sc');if(!zone&&!(sc&&sc.scrollTop<=0))return;
      g={x:e.touches[0].clientX,y:e.touches[0].clientY,t:performance.now(),dy:0,drag:!!zone,sc}},{passive:true});
    sh.addEventListener('touchmove',e=>{if(!g)return;const t=e.touches[0],dy=t.clientY-g.y,dx=t.clientX-g.x;
      if(!g.drag){if(Math.abs(dx)>Math.abs(dy)&&Math.abs(dx)>6||dy<-4||(g.sc&&g.sc.scrollTop>0)){g=null;return}if(dy<8)return;g.drag=true;g.y=t.clientY;return}
      if(e.cancelable)e.preventDefault();g.dy=Math.max(0,dy);g.last=performance.now();
      sh.classList.add('dragging');sh.style.transform=`translateY(${g.dy>0?g.dy:0}px)`;scrim.style.transition='none';scrim.style.opacity=String(Math.max(.15,1-g.dy/420))},{passive:false});
    const end=()=>{if(!g||!g.drag){g=null;return}const dy=g.dy,v=dy/Math.max(60,performance.now()-g.t);g=null;
      if(dy>110||(v>.55&&dy>40)){sh.classList.remove('dragging');shut();sh.style.transform='';scrim.style.transition='';scrim.style.opacity=''}
      else{sh.classList.remove('dragging');sh.style.transition='transform .38s var(--spring)';sh.style.transform='';scrim.style.transition='';scrim.style.opacity='';setTimeout(()=>{sh.style.transition=''},400)}};
    sh.addEventListener('touchend',end,{passive:true});sh.addEventListener('touchcancel',()=>{g=null;drop()},{passive:true})}

  // 发布成功（F2 埋点）：话题是官方的、大家发起的，还是这次新建的
  const tkind=tp=>{const T=tp&&S.T[tp];return !T?'none':T.fresh?'new':T.user?'user':'official'};
  const tcode=tp=>tp&&S.T[tp]&&S.T[tp].user?'user':tp||null;
  const subEv=(id,photos,tk,court,later,via)=>track('sb_post_submit',{post_id:id,photos,topic_kind:tk,court:!!court,later:!!later,via});
  const fromBar=(o={})=>{const q=S.hq||{};openCompose(Object.assign({ph:q.t,topic:q.tp,sc:q.sc},o))};
  inp.oninput=drawComposer;inp.onkeydown=e=>{if(e.key==='Enter'&&!nbqImeEnter(e)&&!sendB.disabled)sendB.click()};
  const qtp=$('[data-qtp]');
  const drawQ=()=>{const T=S.qtp&&S.T[S.qtp];qtp.innerHTML=`${T?`<span class="qt">#${esc(T.t)}<button data-qtx aria-label="不带这个话题">${ic('x')}</button></span>`:''}<span class="sp"></span><button class="qx" data-qx>展开${ic('chev','cv')}</button>`};
  const qOpen=()=>{if(el.classList.contains('qing'))return;S.qhq=S.hq;S.qtp=S.hq&&S.hq.tp||null;drawQ();el.classList.add('qing');closeLp()};
  const qClose=()=>{el.classList.remove('qing')};
  qtp.addEventListener('pointerdown',e=>e.preventDefault());
  inp.addEventListener('focus',qOpen);
  inp.addEventListener('blur',()=>setTimeout(()=>{if(AE()!==inp&&!inp.value.trim())qClose()},150));
  el.addEventListener('pointerdown',e=>{const r=e.target.closest('.lr');if(r){r.classList.add('tip');setTimeout(()=>r.classList.remove('tip'),1800)}});
  el.addEventListener('mousedown',e=>{if(e.target.closest&&e.target.closest('.compose .ctool button:not([data-cset]),.compose .cqk button'))e.preventDefault()});
  el.addEventListener('click',e=>{const vn=e.target.closest('[data-vnav]');if(vn){vGo(+vn.dataset.vnav);return}if(S.view&&e.target.classList&&e.target.classList.contains('img')&&e.target.closest('.viewer')){S.view=null;state();return}
    const t=e.target.closest('[data-efill],[data-esay],[data-ball],[data-pic],[data-court],[data-ln],[data-send],[data-csend],[data-rsend],[data-place],[data-lq],[data-clocate],[data-qtx],[data-qx],[data-near],[data-cam],[data-open],[data-back],[data-close],[data-more],[data-cmore],[data-wmore],[data-shut],[data-menu],[data-act],[data-share],[data-tpl],[data-sx],[data-sv],[data-cx],[data-cgo],[data-pk],[data-pu],[data-pr],[data-prall],[data-tone],[data-cpl],[data-cpl2],[data-ql],[data-tg],[data-rp],[data-topic],[data-wback],[data-wshare],[data-wgo],[data-jie],[data-tp],[data-tnew],[data-tshare],[data-mapopen],[data-fill],[data-bell],[data-me],[data-aback],[data-user],[data-rto],[data-scok],[data-scno],[data-loc],[data-pkx],[data-rtox],[data-home2],[data-gohome],[data-myc],[data-mine],[data-fx],[data-vw],[data-cmt],[data-ctp],[data-cset],[data-cshx],[data-lib],[data-undo]');if(!t)return;const d=t.dataset;
    if(d.ball){e.stopPropagation();const id=d.ball;need('ball',()=>{const c=sbRate(S,'sb_ball');if(c)return say(c);tapBall(id);const x=find(id);track('sb_ball',{post_id:x.id,on:!!x.my,via:'tap'})});return}
    if(d.pic&&t.closest('.hero')){const k='p'+d.pic,now=Date.now();if(S._tap&&S._tap.k===k&&now-S._tap.t<300){clearTimeout(S._tap.h);S._tap=null;const h=t.closest('.hero'),id=d.pic;need('ball',()=>{const x=find(id),c=x&&!x.my&&sbRate(S,'sb_ball');if(c)return say(c);dbl(h,id,e)});return}const id=d.pic,pi=+d.pi||0;S._tap={k,t:now,h:setTimeout(()=>{S._tap=null;S.view=id;S.viewI=pi;drawViewer();state();track('sb_photo_view',{post_id:id})},280)};return}
    if(d.pic){S.view=d.pic;S.viewI=+((t.closest('[data-pi]')||{dataset:{}}).dataset.pi)||0;drawViewer();state();track('sb_photo_view',{post_id:d.pic});return}
    if('close' in d){S.view=null;state();return}
    if('gohome' in d){goHome();return}
        if(d.court){if(COURTS[d.court])setF(S.f&&S.f.k==='court'&&S.f.v===d.court?null:{k:'court',v:d.court});return}
    if('back' in d){S.court=null;S.cpend=null;state();return}
    if(d.near){S.near=d.near==='1';drawHome();return}
    if('shut' in d){shut();return}
    if('menu' in d){const x=find(S.open),u=U(x);
      $('.acts .g').innerHTML=x.mine?`<p class="ah2">你发的</p>${x.pic?'<button data-act="share">分享图片</button>':''}<button data-act="mute">${x.closed?'允许回复':'关闭回复'}</button><button data-act="redo">重新发布</button><button class="warn" data-act="del">删除</button>`
        :`<p class="ah2">${u.anon?'一位球友发的':esc(u.n)+' 发的'}</p><button data-act="less">不感兴趣<small>以后少给你看类似的</small></button>${u.anon||u.off?'':`<button data-act="block" data-un="${esc(u.n)}"${u.real&&u.id?` data-uid="${esc(u.id)}"`:''}>屏蔽 ${esc(u.n)}<small>互相看不到对方发的内容</small></button>`}<button class="warn" data-act="report">举报</button>`;
      el.classList.add('acting');return}
    if(d.act&&['less','block','report','r'].includes(d.act)&&!S.gok){need(d.act==='less'?'less':d.act==='block'?'block':'report',()=>again(t));return}
    if(d.act){const A=d.act,drop=f=>{S.L.filter(f).forEach(y=>S.gone.add(String(y.id)));S.L=S.L.filter(y=>!f(y));if(S.open&&!find(S.open))shut();drawHome();if(S.court)drawCourt()};
      if(A==='report'){$('.acts .g').innerHTML=`<p class="ah2">举报的原因</p><button data-act="r" data-rr="harass">骚扰或冒犯</button><button data-act="r" data-rr="photo">不当照片</button><button data-act="r" data-rr="fraud">虚假交易</button><button data-act="r" data-rr="other">其他</button>`;
        track('report_open',{target_type:'sb_post',via:'sideline'});return}
      el.classList.remove('acting');
      if(A==='r'){const id=S.open,R=S.rep||(S.rep=new Set());if(R.has(String(id))){say('report_duplicate');return}const c=sbRate(S,'sb_report');if(c){say(c);return}R.add(String(id));track('report_submit',{target_type:'sb_post',reason:d.rr||'other',has_note:false,via:'sideline'});toast('已收到，我们会尽快处理');
        rlSafe('/api/reports',{target_type:'sb_post',target_id:String(id),reason:d.rr||'other',via:'sideline'},()=>R.delete(String(id)))}
      if(A==='less'){const x=find(S.open),c=catOf(x),n=U(x).n;S._lx={id:x.id,c,n};track('sb_hide',{post_id:x.id,reason:'none'});shut();drop(y=>String(y.id)===String(x.id));rlSafe('/api/sideline/posts/'+x.id+'/hide',{reason:'none'},()=>{S.gone.delete(String(x.id));loadFeed()});el.classList.add('acting');
        $('.acts .g').innerHTML=`<p class="ah2">这一条已隐藏。想告诉我们原因吗？</p><button data-act="lc">少看「${esc(c)}」<small>同类内容会排得更靠后</small></button><button data-act="lu">少看 ${esc(n)} 的<small>${esc(n)} 发的会排得更靠后</small></button><button data-act="lf">离我太远<small>远处的内容会排得更靠后</small></button><button data-act="l0">只是这一条</button>`;return}
      if(['lc','lu','lf','l0'].includes(A)){const L=S._lx;if(A!=='l0'){const rs={lc:'topic',lu:'user',lf:'far'}[A];track('sb_hide',{post_id:L.id,reason:rs});rlSafe('/api/sideline/posts/'+L.id+'/hide',{reason:rs})}if(A==='lc')S.lc[L.c]=1;if(A==='lu')S.lu[L.n]=1;if(A==='lf')S.lf=true;shut();drop(y=>String(y.id)===String(L.id));
        toast(A==='lc'?`好的，会少给你看「${L.c}」`:A==='lu'?`好的，会少给你看 ${L.n} 的`:A==='lf'?'好的，会多给你看近处的':'好的，这一条不会再出现')}
      if(A==='block'){const n=d.un,uid=d.uid;S.bl.add(n);track('user_block',{target_uid:'sb:'+hsh(n)});shut();drop(y=>(uid?y.uid===uid:U(y).n===n)&&!y.mine);toast('已屏蔽 '+n);
        if(uid)rlSafe('/api/blocks',{user_id:uid},()=>{S.bl.delete(n);loadFeed()})}
      if(A==='redo'){const x=find(S.open);if(!x)return;shut();setTimeout(()=>{openCompose({text:x.x==='（一张照片）'?'':x.x,loc:x.w&&!x.area?x.w:S.loc,topic:x.topic||null,redo:x.id});if(x.pics&&x.pics.length)toast('照片要重新选')},260);return}
      if(A==='del'){const id=S.open,dx=find(id);track('sb_post_delete',{post_id:id});shut();drop(y=>String(y.id)===String(id));toast('已删除');if(S.real&&dx)sendDelete(dx)}
      if(A==='mute'){const x=find(S.open);x.closed=!x.closed;track('sb_replies_toggle',{post_id:x.id,open:!x.closed});drawSheet();toast(x.closed?'已关闭回复':'已允许回复')}
      if(A==='share'){S.share='photo';drawShare();state()}
      return}
    if('efill' in d||'esay' in d){const pic=d.esay==='pic';openCompose({topic:TODAY,text:d.efill||'',ph:S.T[TODAY]&&S.T[TODAY].ask,lib:pic&&!phReal(),pickPh:pic&&phReal()&&!phOff()});if(pic&&phReal()&&!phOff()){const cf=$('[data-cfile]');if(cf)cf.click()}return}   // 发照片：真实模式直接弹系统选图（同相机按钮）；不展开旧示意图相册（它不再内置图片，只剩 5 个空格 · 11-30）
    if('qtx' in d){S.qtp=null;drawQ();return}
    if('qx' in d){const q=S.qhq||{};const v=inp.value.trim();inp.value='';drawComposer();qClose();inp.blur();openCompose({text:v,ph:q.t,topic:S.qtp,sc:q.sc});return}
    if('place' in d){S.lpOn?closeLp():openLp();return}
    if('clocate' in d){vpLocate(locRefresh);return}
    if(d.lq!==undefined){const k=d.lq==='none'?'':d.lq;el.querySelectorAll('[data-lq]').forEach(b=>b.classList.toggle('on',b===t));setTimeout(()=>{closeLp();setLoc(k)},140);return}
    if('open' in d){closeLp();const v=inp.value.trim(),q=S.hq||{};if(v){inp.value='';drawComposer();openCompose({ph:q.t,sc:q.sc,...S.back,text:v})}else fromBar();S.back=null;return}   // 首页输入框不再弹键盘：点一下直接进写动态页（带着当前提示的话题），和点相机一样；里面还有发失败放回来的草稿就带进去（#906）
    if('cam' in d){closeLp();if(el.classList.contains('qing')||inp.value.trim()){const q=S.qhq||S.hq||{},v=inp.value.trim();inp.value='';drawComposer();qClose();inp.blur();openCompose({text:v,ph:q.t,topic:S.qtp,sc:q.sc,lib:!phReal()})}else fromBar({lib:!phReal()});if(phReal()){const cf=$('[data-cfile]');if(cf)cf.click()}return}
    if('more' in d){flushNew();return}
    if('cmore' in d){flushCourt();return}
    if('wmore' in d){flushWall();return}
    if('send' in d){if(!S.gok){need('post',()=>again(t));return}const v=inp.value.trim(),lk=S.loc,tp=el.classList.contains('qing')?tpId(S.qtp):null;if(S.real&&!v){toast('写一句再发吧');return}
      {const c=SB_LINK.test(v)?'message_link':sbRate(S,'sb_post');if(c){say(c);return}}flyArrow(t);sc.scrollTop=0;const tk=tkind(tp);
      const nx={id:S.real?'t'+(++UID):++UID,t:Date.now(),x:v||'（一张照片）',w:lk,km:lk?(KM[lk]??null):null,b:0,r:[],pic:S.real?undefined:S.photo?'sunset':null,topic:tp||undefined,mine:true,views:0,...(S.real?{u:meUser(),real:1,tmp:1}:{})};insertPost(nx,true);subEv(S.lastMine.id,S.photo?1:0,tk,lk,false,'bar');if(S.real)realSend(nx,realBody(v,tp,lk),()=>{inp.value=v;drawComposer()});
      S.photo=false;inp.value='';drawComposer();qClose();inp.blur();S.qtp=null;showUndo(tp?`已发布 · No.${S.T[tp].n}`:'已发布');return}
    if('csend' in d){if(!S.gok){need('post',()=>again(t));return}const ci=$('[data-cin]'),v=ci.value.trim();if(!v)return;{const c=SB_LINK.test(v)?'message_link':sbRate(S,'sb_post');if(c){say(c);return}}flyArrow(t);const nx={id:S.real?'t'+(++UID):++UID,t:Date.now(),x:v,w:S.court,km:S.real?(KM[S.court]??null):1.2,b:0,r:[],mine:true,views:0,...(S.real?{u:meUser(),real:1,tmp:1}:{})};insertPost(nx,true);subEv(S.lastMine.id,0,'none',S.court,false,'court');if(S.real)realSend(nx,realBody(v,null,S.court),()=>{ci.value=v;ci.oninput()});ci.value='';ci.oninput();toast('已发布到 '+S.court);return}
    if('rsend' in d){if(!S.gok){need('reply',()=>again(t));return}const ri=$('[data-rin]'),v=ri.value.trim(),x=find(S.open);if(!v||!x)return;{const c=x.closed&&!x.mine?'replies_closed':SB_LINK.test(v)?'message_link':sbRate(S,'sb_reply');if(c){say(c);return}}flyArrow(t);const rto=S.rto||undefined;addReply(S.open,v,{me:1,to:rto,...(S.real?{u:meUser(),uid:rlMe(),tmp:1,op:!!x.mine}:{})});if(S.real){const r0=x.r[x.r.length-1],tu=rto&&[x.u,...x.r.map(q=>q.u)].find(u=>u&&u.n===rto&&u.id);sendReply(x,r0,v,tu?tu.id:null,()=>{const n=$('[data-rin]');if(n){n.value=v;if(n.oninput)n.oninput()}})}track('sb_reply_send',{post_id:x.id,own_post:!!x.mine,to_someone:!!S.rto});ri.value='';ri.oninput();clearRto();return}
    if('share' in d){S.share='photo';drawShare();state();return}
    if(d.tpl){S.share=d.tpl;const c=$('.sc');c.className='sc t-'+d.tpl;c.innerHTML=card(find(S.open),d.tpl);c.animate([{transform:'scale(.96)',opacity:.6},{transform:'none',opacity:1}],{duration:420,easing:'cubic-bezier(.3,1.3,.5,1)'});el.querySelectorAll('[data-tpl]').forEach(b=>b.classList.toggle('on',b===t));return}
    if('sx' in d){S.share=null;S.shTopic=null;state();return}
    if('mapopen' in d){sbMapOpen(d.mapopen);return}
    if('tshare' in d){if(!S.f||S.f.k!=='topic')return;S.shTopic=S.f.v;S.share='wall';drawShare();state();return}
    if(d.sv){const w=S.share==='wall';track('sb_share',{post_id:w?null:S.open,topic:w?tcode(S.shTopic||S.wall):null,what:w?'topic':'photo',to:/相册/.test(d.sv)?'save':/Instagram/.test(d.sv)?'instagram':'xhs'});toast(d.sv);return}
    if('cx' in d){closeCmp();return}
    if(d.pu){const C=S.cmp,i=C.ups.findIndex(u=>u.id===d.pu);if(i>=0){const u=C.ups.splice(i,1)[0];URL.revokeObjectURL(u.url);if(u.fu)URL.revokeObjectURL(u.fu);if(C.q&&u.name)C.q.cancel(u.name)}phPaint(C);if(!C.ups.length)drawCompose();return}
    if(d.pr){const C=S.cmp,u=C.ups.find(x=>x.id===d.pr);if(u&&C.q)C.q.retry(u.name);return}
    if('prall' in d){const C=S.cmp;if(C&&C.q)C.ups.filter(u=>u.st==='fail').forEach(u=>C.q.retry(u.name));return}
    if(d.pk){const C=S.cmp,i=C.pics.indexOf(d.pk);if(i>=0)C.pics.splice(i,1);else if(C.pics.length<3)C.pics.push(d.pk);else{toast('最多三张');return}drawCompose();return}
    if(d.tone){S.cmp.tone=d.tone==='none'?'':d.tone;phDraftSave(S.cmp);el.querySelectorAll('.ph1 .tn').forEach(pv=>pv.className='tn'+(S.cmp.tone?' t-'+S.cmp.tone:''));el.querySelectorAll('[data-tone]').forEach(b=>b.classList.toggle('on',b===t));return}
    if('cpl' in d){S.cmp.cq=!S.cmp.cq;cqPatch();return}
    if('cpl2' in d){S.cmp.cq=false;cqPatch();S.cmp.pick=true;kbDown(()=>{if(S.cmp&&S.cmp.pick)$('.pick').classList.add('on')});return}
    if(d.ql!==undefined){S.cmp.loc=d.ql==='none'?'':d.ql;setLoc(S.cmp.loc);S.cmp.cq=false;cqPatch();return}
    if(d.loc!==undefined){S.cmp.loc=d.loc==='none'?'':d.loc;setLoc(S.cmp.loc);el.querySelectorAll('[data-loc]').forEach(b=>b.classList.toggle('on',b===t));setTimeout(()=>{S.cmp.pick=false;$('.pick').classList.remove('on');setTimeout(drawCompose,450)},260);return}
    if('pkx' in d){S.cmp.pick=false;$('.pick').classList.remove('on');setTimeout(drawCompose,450);return}
    if(d.tg){const C=S.cmp;C[d.tg]=!C[d.tg];t.querySelector('.tg').classList.toggle('on',C[d.tg]);return}
    if(d.rp){S.cmp.reply=d.rp;el.querySelectorAll('[data-rp]').forEach(b=>b.classList.toggle('on',b===t));return}
    if('cgo' in d){const C=S.cmp,np=C.ups.length;if(!C.text.trim()&&!C.pics.length&&!np){toast('写点什么，或者选一张照片');return}if(S.real&&!C.text.trim()&&!np){toast('写一句再发吧');return}
      if(C.queued)return;
      if(!S.gok){need('post',()=>again(t));return}
      if(np&&phPend(C)){if(phFail(C)){toast('有图没传上去，点「重试」或移除它');return}C.queued=true;phGo(C);return}
      const tk=tkind(C.topic);
      {const nt=C.topic&&S.T[C.topic]&&S.T[C.topic].fresh,c=SB_LINK.test(C.text)?'message_link':(nt&&sbRate(S,'sb_topic',true))||sbRate(S,'sb_post',true);if(c){say(c);return}sbRate(S,'sb_post');if(nt){sbRate(S,'sb_topic');S.T[C.topic].fresh=0}}
      const lk=C.loc,redo=C.redo,after=()=>{if(redo)redoDel(redo)};if(redo&&!S.real)redoDel(redo);S.cmp=null;sbPhDraftClear();state();const pid=S.real?'t'+(++UID):++UID,txt=C.text.trim();subEv(pid,C.pics.length+np,tk,lk,C.later,'compose');
      if(C.later){if(S.real)realSend(null,realBody(txt,C.topic,lk,{later:true,closed:!C.replyOn,tone:C.tone,ups:C.ups}),()=>{},after);toast('好的，2 小时后公开');return}
      sc.scrollTop=0;const co={tone:C.tone,closed:!C.replyOn,ups:C.ups};setTimeout(()=>{const tp=tpId(C.topic),nx=norm([{id:pid,t:Date.now(),x:C.text.trim()||'（一张照片）',w:lk,km:lk?(KM[lk]??null):null,b:0,r:[],pics:C.pics.length?C.pics.slice():undefined,tone:C.tone,area:false,anon:C.anon,mine:true,views:0,closed:!C.replyOn,topic:tp||undefined,keep:C.keep,...(S.real?{u:meUser(),real:1,tmp:1,pics:co.ups.length?co.ups.map(u=>({ph:1,t:u.url,u:u.fu||u.url,w:u.w,h:u.h})):undefined,pic:undefined}:{})}])[0];insertPost(nx,true);if(S.real)realSend(nx,realBody(txt,tp,lk,co),()=>{inp.value=txt;drawComposer();S.back={topic:C.topic,loc:lk,replyOn:C.replyOn}},after)},420);
      inp.value='';drawComposer();const tn=C.topic&&S.T[C.topic];setTimeout(()=>showUndo(tn?`已发布 · No.${tn.n}`:'已发布'),480);return}
    if(d.user){const u=UREG[d.user];if(!u)return;$('.acts .g').innerHTML=`<div class="uc">${av(u,56)}<b>${esc(u.n)}</b><p>${u.me?'这是你':u.real?'':`水平 ${u.lv} · 常在 ${esc(u.area)} 一带 · 打过 ${u.g} 场球局`}</p><small>场边没有私信。想一起打，可以在「球局」里约。</small></div>${u.me?'':`<button data-act="block" data-un="${esc(u.n)}">屏蔽 ${esc(u.n)}<small>互相看不到对方发的内容</small></button><button class="warn" data-act="report">举报</button>`}`;el.classList.add('acting');return}
    if(d.rto!==undefined&&t.matches('.rr')){if(!d.rto)return;if(S.rto===d.rto){clearRto();return}setRto(d.rto,t);return}
    if('rtox' in d){S.rto=null;const c=$('.sheet .rtc');if(c)c.innerHTML='';return}
    if(d.scok!==undefined||d.scno!==undefined){const x=find(S.open),i=+(d.scok??d.scno),r=x.pend.splice(i,1)[0];if(d.scok!==undefined){r.u=uOf('s'+r.x);x.r.push(r);toast('已显示')}else toast('已忽略，对方不会知道');drawSheet();return}
    if('mine' in d){S.mineOnly=!S.mineOnly;S.f=null;t.classList.toggle('on',S.mineOnly);if(desk)drawRail();swap();return}
    if(d.myc!==undefined){S.filt=d.myc||null;S.open=null;state();drawHome();sc.scrollTop=0;return}
    if(d.cmt){openSheet(d.cmt);setTimeout(()=>{const r=$('.sheet [data-rh]'),c=$('.sh-sc');if(r&&c)c.scrollTo({top:r.offsetTop-12,behavior:'smooth'})},380);return}
    if(d.home2){S.court=S.home=d.home2;S.cpend=null;drawCourt();track('sb_court_view',{venue:d.home2,via:'page'});return}
    if('bell' in d){S.bell&&S.bell();return}
    if('me' in d){S.album=true;drawAlbum();state();if(S.real)loadMine();return}
    if('aback' in d){S.album=false;state();return}
    if('undo' in d){const x=S.lastMine;if(!x)return;if(S.real)sendDelete(x);$('.undo').classList.remove('show');el.querySelectorAll(`[data-s] [data-ln="${x.id}"],.wall [data-ln="${x.id}"]`).forEach(collapse);
      S.L=S.L.filter(y=>y!==x);if(x.topic&&S.T[x.topic].n===x.floor){S.T[x.topic].n--;const c=list.querySelector('.tpc');if(c)c.outerHTML=topicCard()}setCnt();S.lastMine=null;homeSync(480);toast('已撤回');return}
    if(d.topic){const v=tpId(d.topic);if(t.closest('.sheet,.tpc,.wg')){setF({k:'topic',v});return}setF(S.f&&S.f.k==='topic'&&S.f.v===v?null:{k:'topic',v});return}
    if('fx' in d){setF(null);return}
    if(d.vw){if(S.vw===d.vw)return;S.vw=d.vw;el.querySelectorAll('[data-vw]').forEach(b=>b.classList.toggle('on',b===t));swap(null,true);return}
    if('wback' in d){S.wall=null;S.wpend=null;state();return}
    if('wshare' in d){S.share='wall';drawShare();state();return}
    if('wgo' in d){openCompose({topic:S.wall});return}
    if(d.jie){openCompose({topic:d.jie});return}
    if(d.tnew){const r=sbTopicResolve(d.tnew,S.T);if(r.err){say(r.err);return}if(r.id){S.cmp.topic=r.id;S.cmp.sc=null;setTimeout(closeSh,120);return}
      const id='c'+(++UID);S.T[id]={fresh:1,nw:1,t:r.title,k:'由 你 发起',q:'',ask:'',fills:[],n:0,user:1,by:'你',mine:1};TOPICS[id]=S.T[id];S.cmp.topic=id;S.cmp.sc=null;setTimeout(closeSh,120);return}
    if(d.tp!==undefined){const C=S.cmp;C.topic=tpId(d.tp)||null;C.sc=null;if(C.sh){el.querySelectorAll('[data-tp]').forEach(b=>b.classList.toggle('on',b===t));setTimeout(closeSh,160)}else{drawCompose();topicIn()}return}
    if('ctp' in d){openSh('topic');return}
    if('cset' in d){openSh('set');return}
    if('cshx' in d){closeSh();return}
    if('lib' in d&&phReal()){if(S.cmp.ups.length>=3){toast('最多三张');return}const ta=$('[data-ctext]');if(ta)ta.blur();$('[data-cfile]').click();return}
    if('lib' in d){S.cmp.lib=!S.cmp.lib;S.cmp.libReady=true;drawCompose();return}
    if(d.fill){S.cmp.text=d.fill;drawCompose();const ct=$('[data-ctext]');ct.focus({preventScroll:true});ct.setSelectionRange(ct.value.length,ct.value.length);return}
    if(d.ln&&!t.classList.contains('pc')){openSheet(d.ln);return}
    if(d.ln&&t.matches('.rr')===false){const now=Date.now();if(S._tap&&S._tap.k===d.ln&&now-S._tap.t<300){clearTimeout(S._tap.h);S._tap=null;const h=t,id=d.ln;need('ball',()=>{const x=find(id),c=x&&!x.my&&sbRate(S,'sb_ball');if(c)return say(c);dbl(h,id,e)});return}
      const id=d.ln;S._tap={k:id,t:now,h:setTimeout(()=>{S._tap=null;openSheet(id)},240)};return}});
  if(S.typed)inp.value=S.typed;
  if(S.compose)S.cmp=Object.assign({pics:[],tone:'',text:'',loc:S.loc,ph:'',sc:null,sig:false,later:false,reply:'all',topic:null,keep:false,anon:false,replyOn:true,pick:false,lib:false,libReady:true,sh:null},S.compose);
  render();
  if(S.menu)setTimeout(()=>{const m=$('.sheet [data-menu]');if(m)m.click();if(S.less)setTimeout(()=>{const l=$('[data-act="less"]');if(l)l.click()},400)},700);
  if(S.rtoDemo)setTimeout(()=>{const r=$(`.sheet .rr[data-rto="${S.rtoDemo}"]`)||$('.sheet .rr[data-rto]:not([data-rto=""])');if(r)r.click()},900);
  if(S.dblDemo)setTimeout(()=>{const go=()=>{const h=S.dblDemo==='feed'?list.querySelector('[data-ln="20"]'):$('.sheet .hero');if(h&&!S.view&&!S.open===(S.dblDemo==='feed')){const r=h.getBoundingClientRect();bigBall(h,{clientX:r.left+r.width*.55,clientY:r.top+Math.min(r.height*.42,160)},S.dblDemo==='feed'?20:S.open)}};go();setInterval(go,3600)},1300);
  if(S.sheetScroll)setTimeout(()=>{const c=$('.sh-sc');if(c)c.scrollTop=S.sheetScroll},60);
  if(S.undoDemo){S.undoHold=true;setTimeout(()=>{insertPost({id:++UID,t:Date.now(),x:'今天第一次发球直接得分',w:'Glen Iris',km:.8,b:0,r:[],mine:true,views:0},true);setTimeout(()=>showUndo('已发布'),300)},700)}
  if(S.fInit){S.f=S.fInit;S.vw=S.vwInit||(S.fInit.k==='topic'?'grid':'list');drawHome()}
  if(S.toMod)setTimeout(()=>{const m=list.querySelector('.itm');if(m)sc.scrollTop=m.offsetTop-110},50);
  if(S.cmp&&S.shOpen)setTimeout(()=>openSh(S.shOpen),700);
  if(S.cmpScroll){const c=$('.cmp-sc');if(c)c.scrollTop=S.cmpScroll}
  if(S.scrollToId){const r=list.querySelector(`[data-ln="${S.scrollToId}"]`);if(r)sc.scrollTop=(r.closest('.it')||r).offsetTop-96}
  const HQ=(t,tp,sc)=>({t,tp:tp||null,sc:sc||null});
  const hintsFor=()=>{
    if(S.f&&S.f.k==='topic'){const T=S.T[S.f.v];return [HQ(T.ask||`说说 #${T.t}`,S.f.v)]}
    const k=S.loc||(S.f&&S.f.k==='court'?S.f.v:''),tops=[...new Set([TODAY,...SLOTT[slotNow()]])].filter(id=>S.T[id]&&S.T[id].ask).map(id=>HQ(S.T[id].ask,id)),lost=sbHints('lost')[0]||HQ('捡到东西了？',null,'lost');
    if(k){const cq=sbHints('court',k);return [cq[0],...tops,...cq.slice(1),lost]}
    return [...sbHints('general'),...tops,lost]};
  let hi=0;const showHint=o=>{S.hq=o;S.hintAt=Date.now();if(hint.textContent===o.t)return;hint.classList.add('out');setTimeout(()=>{hint.textContent=S.hq.t;hint.classList.remove('out')},300)};
  S.hq=hintsFor()[0];hint.textContent=S.hq.t;S.rehint=()=>{hi=0;showHint(hintsFor()[0])};
  setInterval(()=>{if(inp.value||AE()===inp||S.lpOn||S.cmp||Date.now()-(S.hintAt||0)<CFG.settings.hint_hold*1000-200||!el.getClientRects().length)return;const L=hintsFor();showHint(L[++hi%L.length])},CFG.settings.hint_every*1000);
  // 输入法：拼音没确认（e.isComposing）不搜；compositionend 时补搜一次（Chromium 最后一次 input 仍带 isComposing，先于 compositionend）。场边是独立 shadow bundle，用不了 0156，这里手写同一规则
  const qin=e=>{if(e.type==='input'&&e.isComposing)return;if(e.target.matches('[data-cq]')){const b=$('.pick .pk-b');if(b&&S.cmp)b.innerHTML=pkBody(S.cmp,e.target.value)}if(e.target.matches('[data-tq]')){const tl=$('.csh-p .tl');if(tl)tl.innerHTML=tRows(e.target.value.trim().replace(/^#+/,''))}};
  el.addEventListener('input',qin);el.addEventListener('compositionend',qin);
  el.addEventListener('click',e=>{if(S.lpOn&&!e.target.closest('.lp,[data-place]'))closeLp()},true);
  if(S.lpDemo)setTimeout(openLp,900);
  if(S.qDemo)setTimeout(()=>{S.hq=HQ(S.T.ootd.ask,'ootd');hint.textContent=S.hq.t;S.qhq=S.hq;S.qtp='ootd';drawQ();el.classList.add('qing');inp.value='第一次穿网球裙上场，有点紧张';drawComposer()},700);
  // ===== 接真后端（#369 PR-B）：真实模式读写 /api/sideline/*；演示模式（S.real 为假）不走这里，PR-D 删演示代码 =====
  //   读：进页先画本机缓存（刷新不闪、断网还能看），后台读最新；新动态每 30 秒读一次，别人的先攒着（S.pend + 胶囊），点了才放进来
  //   写：先画再发，失败回滚并提示（错误码走 API_ERR）；发布 / 回复带 Idempotency-Key；网球失败翻回去
  const rlNet=()=>S.real&&typeof NBQ_NET!=='undefined'?NBQ_NET:null;
  // 注意：本文件里有一个演示用的 const ME='nana.court'，盖住了页面的 ME；真实模式的当前用户一律走宿主传进来的 getMe
  const rlMe=()=>{const m=S.getMe&&S.getMe();return(m&&m.id)||''};
  const meUser=()=>{const m=(S.getMe&&S.getMe())||{};return {id:m.id||'',n:m.name||m.nickname||'我',c:m.color||'#F4EFE3',real:1,me:1}};
  const sigNow=()=>rlMe()+'|'+(real()?1:0);
  const rlVk=vid=>{const v=real()&&VEN[vid];return v?courtOf(v):''};
  const rlCtx=prof=>({prof,me:rlMe(),vk:rlVk,km:k=>KM[k]??null});
  const rlTopics=(d,posts)=>{const t=(d&&d.topics)||{};(posts||[]).forEach(p=>{if(p&&p.topic_id){sbTopicEnsure(TOPICS,p.topic_id,t[p.topic_id]);sbTopicEnsure(S.T,p.topic_id,t[p.topic_id])}})};
  const recount=()=>{S.L.forEach(x=>{if(x.topic&&S.T[x.topic]&&x.floor>S.T[x.topic].n)S.T[x.topic].n=x.floor})};
  const paintBall=x=>el.querySelectorAll(`[data-ball="${x.id}"] .odo`).forEach(o=>{if(o.querySelector('.roll'))return;const v=x.b+(x.my?1:0);o.innerHTML=v?`<b>${F99(v)}</b>`:''});
  const refreshRow=(x,old)=>el.querySelectorAll(`[data-s] [data-ln="${old==null?x.id:old}"]`).forEach(row=>{const tmp=document.createElement('div');tmp.innerHTML=LH(x,{court:!!row.closest('[data-s="court"]')});const nr=tmp.querySelector('.ln');if(nr)row.replaceWith(nr)});
  const useFeed=d=>{const posts=d.posts||[];rlTopics(d,posts);const c=rlCtx(d.profiles||{});
    const was=new Map(S.L.map(x=>[String(x.id),x]));
    S.L=S.L.filter(x=>x.tmp).concat(posts.map(p=>sbFromPost(p,c)).filter(x=>!S.gone.has(String(x.id))));   // 还在发送中的留着
    S.L.forEach(n=>{const o=was.get(String(n.id));if(o&&o!==n&&o._bn>0){n._bn=o._bn;n._bq=o._bq;n.my=o.my;n.b=o.b}});   // 网球还在路上：新读回来的不能盖掉刚点的
    S.pend=null;S.loaded=true;S.loadErr=null;recount();render();entFirst()};
  const loadFeed=async()=>{const net=rlNet();if(!net)return false;const ep=S.ep=(S.ep||0)+1,all=[],prof={},tops={};let before=null;
    for(let i=0;i<5;i++){const r=await net.get('/api/sideline/feed',before?{before}:{},{anon:true});
      if(ep!==S.ep)return false;
      if(!r.ok){if(!S.loaded){S.loadErr=r.code;drawHome()}return false}
      all.push(...(r.data.posts||[]));Object.assign(prof,r.data.profiles||{});Object.assign(tops,r.data.topics||{});before=r.data.next;const last=all[all.length-1];if(!before||sbTs(last.publish_at)<Date.now()-24*H)break}
    S.cur={'':before||null};S.busy={};S.perr={};S.paged={};S.batch=0;S.dry=0;
    const d={posts:all,profiles:prof,topics:tops};sbLS(SB_FEED_KEY,{u:rlMe(),at:Date.now(),d});S.lastPoll=Date.now();useFeed(d);return true};
  // 配置：读最新版；只往前（内置 v1 / 旧缓存都不会盖掉后台发布的 v2）
  const cfgDone=()=>{TODAY=sbToday();sbApplyTopics(TOPICS);sbApplyTopics(S.T);S.L.forEach(x=>{if(x.topic){sbTopicEnsure(S.T,x.topic);sbTopicEnsure(TOPICS,x.topic)}});recount();if(S.rehint)S.rehint();render()};
  const cfgLoad=async()=>{const net=rlNet();if(!net)return;const r=await net.get('/api/sideline/config',{v:SB_VER.v},{anon:true});
    if(r.ok&&r.data&&r.data.config&&sbCfgUse(r.data.config,r.data.version)){sbLS(SB_CFG_KEY,{version:r.data.version,config:r.data.config});cfgDone()}};
  // 新动态：别人的先攒着（insertPost0 → S.pend + 胶囊）；已有的只更新数字；这一页覆盖范围内不见了的（删除 / 隐藏 / 屏蔽）拿掉
  const poll=async()=>{const net=rlNet();if(!net||!S.loaded||S.polling)return;S.polling=true;S.lastPoll=Date.now();
    try{const r=await net.get('/api/sideline/feed',{limit:20},{anon:true});if(!r.ok||!rlNet())return;
      const posts=r.data.posts||[];rlTopics(r.data,posts);const c=rlCtx(r.data.profiles||{}),seen=new Set(posts.map(p=>String(p.id))),minT=r.data.next?Math.min(...posts.map(p=>sbTs(p.publish_at))):0;
      const dead=S.L.filter(x=>!x.tmp&&!seen.has(String(x.id))&&x.t>=minT);
      if(dead.length){dead.forEach(x=>el.querySelectorAll(`[data-s] [data-ln="${x.id}"]`).forEach(collapse));S.L=S.L.filter(x=>!dead.includes(x));S.pend=(S.pend||[]).filter(x=>S.L.includes(x));homeSync(480);
        if(S.open&&!find(S.open)){shut();toast('这条已经不在了')}pillSync();setCnt()}
      posts.slice().reverse().forEach(p=>{const x=find(p.id);
        if(x){if(x.side){x.side=0;x.pg=0}if(!x._bn){x.b=Math.max(0,(+p.balls||0)-(p.my_ball?1:0));x.my=!!p.my_ball}x.rn=+p.replies||0;paintBall(x)}
        else if(!S.gone.has(String(p.id)))insertPost0(sbFromPost(p,c),false)});
      recount();setCnt()}
    finally{S.polling=false}};
  // 详情：读回复（点开才读）
  const loadPost=async x=>{const net=rlNet();if(!net||!x||x.tmp)return;const r=await net.get('/api/sideline/posts/'+x.id,undefined,{anon:true});
    if(!find(x.id))return;
    if(!r.ok){if(r.status===404){const was=String(S.open)===String(x.id);S.L=S.L.filter(y=>y!==x);S.gone.add(String(x.id));if(was)shut();drawHome();toast('这条已经不在了')}return}
    const d=r.data,c=rlCtx(d.profiles||{});rlTopics(d,[d.post]);
    const srv=(d.replies||[]).filter(q=>!q.hidden||q.mine).map(q=>sbFromReply(q,d.post,c)),mineN=new Map();srv.filter(q=>q.me).forEach(q=>mineN.set(q.x,(mineN.get(q.x)||0)+1));
    // 刚发出去、接口已收下但还没拿到编号的回复（同一句话）：以接口读回来的为准，不画两遍
    x.r=srv.concat(x.r.filter(q=>q.tmp&&!(q.sent&&mineN.get(q.x)>0&&(mineN.set(q.x,mineN.get(q.x)-1),1))));x.rl=1;x.rn=x.r.length;
    if(!x._bn){x.b=Math.max(0,(+d.post.balls||0)-(d.post.my_ball?1:0));x.my=!!d.post.my_ball}
    x.closed=d.post.replies_open===false;refreshRow(x);paintBall(x);
    if(String(S.open)===String(x.id))redrawSheet()};
  // 发布：topic_title = 大家发起的新话题（临时编号只在本机，不发给服务器）
  const realBody=(v,tp,lk,o={})=>{const b={body:v,forever:true};   // 界面已说明长期保留的版本才带（旧版页面发的仍 24 小时）
    tp=tpId(tp);if(tp){const T=S.T[tp];if(T&&T.nw)b.topic_title=T.t;else b.topic_id=tp}const c=lk&&COURTS[lk];if(c&&c.vid&&!(VEN[c.vid]&&VEN[c.vid].custom))b.venue_id=c.vid;   // 本机球场不发给服务器（同 nbqNoCustom）
  if(o.later)b.later=true;if(o.closed)b.replies_open=false;if(o.tone)b.tone=o.tone;if(o.ups&&o.ups.length)b.photos=o.ups.map(u=>({key:'sb/'+rlMe()+'/'+u.name+'.jpg',w:u.w,h:u.h}));return b};
  // 举报 / 不感兴趣 / 屏蔽：画面先动，接口失败再回滚并说人话（#369 PR-C）
  const rlSafe=async(path,b,undo)=>{const net=rlNet();if(!net)return;const r=await net.post(path,b);if(!r.ok){if(undo)undo();if(r.code!=='login_required')say(r.code)}};
  const redoDel=id=>{const ox=find(id);if(!ox)return;S.gone.add(String(id));S.L=S.L.filter(y=>y!==ox);drawHome();if(S.court)drawCourt();if(S.real)sendDelete(ox)};
  const sendDelete=async x=>{const net=rlNet();if(!net||!x)return;if(x.tmp){x.cancel=1;return}S.gone.add(String(x.id));const r=await net.del('/api/sideline/posts/'+x.id);
    if(!r.ok&&r.status!==404){S.gone.delete(String(x.id));if(r.code!=='login_required')say(r.code);loadFeed()}};
  const realSend=async(x,b,restore,after)=>{const net=rlNet();if(!net)return;const slot='sbpost',k=NBQ_IDEM.key(slot,b),r=await net.post('/api/sideline/posts',b,{idem:k});NBQ_IDEM.done(slot,r);
    if(!r.ok){if(x){const old=x.id;S.L=S.L.filter(y=>y!==x);S.pend=(S.pend||[]).filter(y=>y!==x);el.querySelectorAll(`[data-s] [data-ln="${old}"],.wall [data-ln="${old}"]`).forEach(collapse);S.lastMine=null;$('.undo').classList.remove('show');setCnt();pillSync();homeSync(480)}
      if(r.code!=='login_required')say(r.code);if(restore)restore();return}
    if(after)after();if(!x)return;const old=x.id;x.id=r.data.id;x.floor=+r.data.floor||x.floor;x.t=sbTs(r.data.publish_at);delete x.tmp;
    if(r.data.topic_id&&r.data.topic_id!==x.topic){const tmp=S.T[x.topic],info=tmp&&tmp.nw?{title:tmp.t,kind:'user'}:null;const tid=x.topic;x.topic=r.data.topic_id;sbTopicEnsure(S.T,x.topic,info);sbTopicEnsure(TOPICS,x.topic,info);   // 新发起的话题：临时编号换成服务器的，名字带过去
      if(info){S.L.concat(S.pend||[]).forEach(y=>{if(y.topic===tid)y.topic=x.topic});if(S.cmp&&S.cmp.topic===tid)S.cmp.topic=x.topic;if(S.f&&S.f.v===tid)S.f.v=x.topic;if(S.wall===tid)S.wall=x.topic;[S.T,TOPICS].forEach(m=>{if(m[tid])m[tid].moved=x.topic})}}   // 同名话题的第二条草稿 / 乐观帖也改指向服务器编号，临时项只记别名、不删（复核发现的竞态）
    refreshRow(x,old);recount();if(x.cancel){x.cancel=0;sendDelete(x)}};
  const sendReply=async(x,r0,v,toId,restore)=>{const net=rlNet();if(!net)return;r0.sent=1;const b={body:v};if(toId)b.to=toId;const slot='sbr'+x.id,k=NBQ_IDEM.key(slot,b),r=await net.post('/api/sideline/posts/'+x.id+'/replies',b,{idem:k});NBQ_IDEM.done(slot,r);
    if(!r.ok){x.r=x.r.filter(q=>q!==r0);x.rn=Math.max(0,(x.rn||1)-1);if(String(S.open)===String(x.id))drawSheet();refreshRow(x);if(r.code!=='login_required')say(r.code);if(restore)restore();return}
    if(x.r.some(q=>q!==r0&&String(q.id)===String(r.data.id))){x.r=x.r.filter(q=>q!==r0);if(String(S.open)===String(x.id))drawSheet();refreshRow(x);return}   // 详情已先读回来了
    r0.id=r.data.id;delete r0.tmp};
  const ballNet=x0=>{const id=x0.id,cur=()=>find(id)||x0,on=x0.my;x0._bn=(x0._bn||0)+1;x0._bq=(x0._bq||Promise.resolve()).then(async()=>{const net=rlNet();
    try{if(!net||!find(id))return;const r=await net[on?'put':'del']('/api/sideline/posts/'+id+'/ball');const x=cur();
      if(!r.ok){if(x.my===on)tapBall(id,{noNet:1});if(r.code!=='login_required')say(r.code);return}
      x.b=Math.max(0,(+r.data.balls||0)-(x.my?1:0));paintBall(x)}
    finally{const x=cur();x._bn--;if(x!==x0)x0._bn--}})};
  // 我发过的（#369 PR-C）：相册读 /api/sideline/mine，含已过 24 小时、被隐藏、还没公开的；进相册时读一次
  const loadMine=async()=>{const net=rlNet();if(!net||!rlMe())return;const all=[],prof={};let before=null;
    for(let i=0;i<4;i++){const r=await net.get('/api/sideline/mine',before?{before}:{});if(!r.ok||!rlNet())return;all.push(...(r.data.posts||[]));Object.assign(prof,r.data.profiles||{});rlTopics(r.data,r.data.posts);before=r.data.next;if(!before)break}
    S.cur.mine=before||null;S.mineRead=true;
    const c=rlCtx(prof);
    S.A=all.filter(p=>!S.gone.has(String(p.id))).map(p=>{const x=sbFromPost(p,c);x.mine=true;x.album=1;x.priv=p.public===false;if(p.status==='hidden')x.hid=1;return x});
    if(S.album)drawAlbum()};
  // 图片地址只有 15–30 分钟有效（#488）：页面久放后再画 / 懒加载才请求的图会 410。图出错 → 读这一条（/posts/:id 带新签名地址）→ 把页面里这条的图地址换成新的，让浏览器重试；同一条 2 分钟内只读一次（失败也不循环）
  const phFix=async img=>{const n=img.closest('[data-ln],[data-pic]'),vw=img.closest('.viewer');const id=n?n.dataset.ln||n.dataset.pic:vw&&S.view;if(!id)return;const x=find(id),net=rlNet();
    if(!x||x.tmp||!x.pics||!net)return;const F=S.phFix||(S.phFix={}),now=Date.now();if(now-(F[id]||0)<12e4)return;F[id]=now;
    const r=await net.get('/api/sideline/posts/'+id,undefined,{anon:true});if(!r.ok||!rlNet()||!r.data.post)return;
    const f=sbFromPost(r.data.post,rlCtx(r.data.profiles||{})),m=[];if(!f.pics)return;
    x.pics.forEach((p,i)=>{const q=f.pics[i];if(q)['t','u','b'].forEach(k=>{if(p[k]&&q[k]&&p[k]!==q[k])m.push([p[k],q[k]]);if(q[k])p[k]=q[k]})});
    if(vw&&String(S.view)===String(id)){const cs=[...el.querySelectorAll('.viewer .img>div')];cs.forEach((c,i)=>{if(x.pics[i])c.innerHTML=PIC(x.pics[i],'full',x.tone)})}  // 大图弹层：按已更新的 x.pics 整格重画（读回前别处可能已换过地址，不能只靠新旧对照）
    const sw=s=>s&&m.reduce((a,[o,v])=>a.split(o).join(v),s);
    [...el.querySelectorAll('[data-ln],[data-pic]')].filter(c=>(c.dataset.ln||c.dataset.pic)===id).forEach(c=>c.querySelectorAll('img').forEach(i=>{['src','srcset'].forEach(k=>{const a=i.getAttribute(k),b=sw(a);if(a&&b!==a)i.setAttribute(k,b)})}))};
  // 列表入场编排（#504 静光）：首屏卡片自上而下依次亮起（--d 一次写好，时间交给 CSS）；图片显影晚于自己的卡片、按上下顺序；
  // 任何触摸 / 滚动立刻让路，6 秒兜底；开「减少动态效果」直接终态。屏外的卡片滚进视口时单张柔和上升。
  const ENT={els:[],pics:[],last:0,t0:0,tm:null,io:null,run:null};
  const entK=()=>+window.NBQ_SB_K||S.k||1;
  const entDrain=()=>{const k=entK(),n=performance.now();for(const p of ENT.pics){if(p.shown)continue;if(!p.done&&!p.skip)break;p.shown=1;const t=p.skip?n:Math.max(ENT.t0+p.at*k,ENT.last+260*k,n);ENT.last=t;p.i.style.transitionDelay=(t-n)+'ms';p.i.classList.add('ld')}};
  const entEnd=()=>{clearTimeout(ENT.tm);ENT.pics.forEach(p=>{p.skip=1});entDrain();ENT.pics=[];ENT.els.forEach(e=>{e.classList.remove('pre','ent-go','lit');e.style.removeProperty('--d')});ENT.els=[];if(ENT.run)ENT.run.done=1};
  el.addEventListener('load',e=>{const i=e.target;if(!(i&&i.tagName==='IMG'&&i.classList.contains('mi')))return;sbRevSeen(i.getAttribute('src'));const p=ENT.pics.find(q=>q.i===i);if(p){p.done=1;entDrain()}else i.classList.add('ld')},true);
  const entRun=(its,fresh,off)=>{const k=entK(),ds=sbEnterPlan(its.length,fresh),pics=its.map(e=>e.querySelector('img.mi:not(.ld)')),rv=sbRevealPlan(ds,pics.map(Boolean));
    el.style.setProperty('--k',k);ENT.pics=[];if(!off)ENT.t0=performance.now();
    its.forEach((e,i)=>{e.classList.add('pre');e.style.setProperty('--d',(ds[i]-off)+'ms');if(pics[i])ENT.pics.push({i:pics[i],at:rv[i]})});
    ENT.els=its;its[0]&&its[0].offsetWidth;its.forEach(e=>{e.classList.remove('pre');e.classList.add('ent-go','lit')});   // 先画出 pre 一帧再切 go：强制重排即可
    clearTimeout(ENT.tm);ENT.tm=setTimeout(entEnd,Math.max(6000*k-off*k,0));
    ['touchstart','wheel','mousedown'].forEach(t=>sc.addEventListener(t,entEnd,{passive:true,once:true}))};
  // 首屏入场：useFeed 画完首页后调用；每条帖子只入场一次（SB_ENT）；网络读回重画时接着原来的进度往下走（负延迟），不重头来
  const entFirst=()=>{const ing=ENT.run&&!ENT.run.done;if(S.ent1&&!ing)return;
    const ids=ing?ENT.run.ids:new Set(),its=[...list.querySelectorAll(':scope>.it')].filter(e=>{const l=e.querySelector('.ln[data-ln]');return l&&(ids.has(l.dataset.ln)||!SB_ENT.has(l.dataset.ln))});
    if(!its.length||document.hidden||!sc.clientHeight)return;S.ent1=1;   // 页面还没显示：不记「已入场」，下一次读回再来
    const mark=()=>{ENT.run=ENT.run&&!ENT.run.done?ENT.run:{ids:new Set(),done:0};its.forEach(e=>{const id=e.querySelector('.ln').dataset.ln;ENT.run.ids.add(id);sbEntSeen(id)})};
    if(matchMedia('(prefers-reduced-motion:reduce)').matches){mark();ENT.run.done=1;return}
    const off=ing?(performance.now()-ENT.t0)/entK():0;mark();
    const H=sc.clientHeight,top=sc.getBoundingClientRect().top,first=its.filter(e=>e.getBoundingClientRect().top-top<H-40),rest=its.filter(e=>!first.includes(e));
    if(ENT.io)ENT.io.disconnect();
    if(rest.length&&window.IntersectionObserver){const k=entK();rest.forEach(e=>{e.classList.add('pre');e.style.setProperty('--d','0ms')});
      ENT.io=new IntersectionObserver(es=>es.forEach(x=>{if(!x.isIntersecting)return;const t=x.target;ENT.io.unobserve(t);t.classList.remove('pre');t.classList.add('ent-go');setTimeout(()=>t.classList.remove('ent-go'),3000*k)}),{root:sc,threshold:.12});rest.forEach(e=>ENT.io.observe(e))}
    if(first.length)entRun(first,false,off)};
  el.addEventListener('error',e=>{const i=e.target;if(i&&i.tagName==='IMG'&&i.closest('.tn'))phFix(i)},true);
  // 通知点开：那条不在已读的列表里（超过读的页数 / 已过 24 小时）→ 单独读一条放进去再打开；读不到 = 已经不在了
  const ensurePost=async id=>{if(find(id))return true;const net=rlNet();if(!net)return false;const r=await net.get('/api/sideline/posts/'+id,undefined,{anon:true});if(!r.ok||find(id))return !!find(id);
    const c=rlCtx(r.data.profiles||{});rlTopics(r.data,[r.data.post]);const x=sbFromPost(r.data.post,c);
    if(r.data.post.public===false){x.album=1;x.priv=true;S.A.push(x)}else{x.side=1;S.L.push(x)}return true};
  const rlBoot=()=>{S.sig=sigNow();const c=sbLS(SB_FEED_KEY);
    if(c&&c.u===rlMe()&&c.d&&Date.now()-c.at<24*H){try{useFeed(c.d)}catch(e){}}
    loadFeed();cfgLoad();
    setInterval(()=>{const vis=el.getClientRects().length>0&&document.visibilityState==='visible';
      if(sigNow()!==S.sig){S.sig=sigNow();S.L=S.L.filter(x=>!x.tmp);loadFeed();return}   // 换账号：上一个账号还在发送中的临时块（含本地图）不留给新账号
      if(vis&&(!S.wasVis||Date.now()-(S.lastPoll||0)>=SB_POLL_MS))poll();S.wasVis=vis},3000);
    document.addEventListener('visibilitychange',()=>{if(document.visibilityState==='visible')S.wasVis=false})};
  const INCOMING=sbfx&&sbfx.incoming;
  if(S.live&&INCOMING&&INCOMING.length){const tick=()=>{if(!S.open&&!S.view&&el.getClientRects().length&&AE()!==inp&&!el.matches(':hover')){const e=INCOMING[S.qi++%INCOMING.length];
      if(e.ball)otherBall(e.ball,e.by);else if(e.reply)addReply(e.reply,e.x,e.to?{to:e.to}:{});else insertPost(norm([{id:++UID,t:Date.now(),x:e.x,w:e.w,km:e.km,b:0,r:[],pic:e.pic,tone:e.tone,topic:e.topic}])[0],false)}
    setTimeout(tick,S.every||5600)};setTimeout(tick,S.first||1800)}
  // ---- 第八批 F2：别人对「我」的互动交给宿主的消息列表（合并、提醒、点开在宿主那边，数据库 sb_notify_ball / sb_notify_reply 同一套） ----
  //   网球：x.bu = 别人点的（名字 + 时间），x.b = 别人点的总数；回复：r.id；屏蔽了的人 S.bl（不再提醒）
  const gone=x=>!x||!S.L.includes(x)&&!S.A.includes(x);
  S.api={hint:id=>{const T=S.T[id];if(!T)return null;showHint(HQ(T.ask||`说说 #${T.t}`,id));return S.hq.t},get:id=>{const x=find(id);if(gone(x))return null;const ps=x.pics||(x.pic?[x.pic]:[]);
      return {id:x.id,mine:!!x.mine,body:x.x==='（一张照片）'?'':x.x,photos:ps.length,balls:(x.bu||[]).slice(),reply:rid=>x.r.find(r=>r.id===rid)||null,
        replies:x.r.map(r=>{const u=RU(r,x);return {id:r.id,t:r.t,me:!!r.me,to:r.to||null,n:u.n,c:u.c}})}},
    home:goHome,me:ME_U.n,real:()=>!!S.real,ensure:id=>ensurePost(id),
    // 从通知打开：盖在上面的先收起，打开那条；回复类滚到那条回复并闪一下
    open:(id,rid)=>{const x=find(id);if(gone(x))return false;S.view=null;S.court=null;S.wall=null;S.album=false;S.share=null;el.classList.remove('acting');const ld=openSheet(x.id,'notif');
      // 定位那条回复：等弹层出来（380ms）且真实模式的详情读完（回复才在 x.r 里）再按 id 找；期间换了别的帖子 / 关了就不动（12-12：原来先算下标，真实模式下回复还没读进来，永远找不到）
      Promise.all([ld,new Promise(r=>setTimeout(r,380))]).then(()=>{const y=find(id),c=$('.sh-sc');if(!y||!c||String(S.open)!==String(y.id))return;
        const i=rid==null?-1:y.r.findIndex(r=>r.id===rid),row=i>=0?$('.sheet .rs').children[i]:null;
        if(row){c.scrollTo({top:Math.max(0,row.offsetTop-c.clientHeight/3),behavior:'smooth'});row.animate([{background:'rgba(198,234,61,.35)'},{background:'transparent'}],{duration:1600,easing:'ease-out'})}});return true},
    others:{ball:(id,n,on)=>otherBall(id,n,on),reply:(id,text,f)=>addReply(id,text,f||{})},
    album:()=>{S.open=null;S.court=null;S.wall=null;S.album=true;drawAlbum();state();if(S.real)loadMine();track('sb_album_open',{})},badge:n=>{const b=$('[data-bn]');if(b){b.hidden=!n;b.textContent=n||''}},setHome:h=>{S.homes=h?h.split(','):[];S.home=S.homes[0]||null;S.filt=null;drawHome();S.open=null;if(S.court)drawCourt();state()}};
  el.addEventListener('keydown',e=>{if(e.isComposing||e.keyCode===229)return;const h=e.target.closest&&e.target.closest('h3[data-gohome]');if(h&&(e.key==='Enter'||e.key===' ')){e.preventDefault();goHome()}});
  sc.addEventListener('scroll',()=>{el.classList.toggle('cond',sc.scrollTop>14);},{passive:true});
  if(S.real)rlBoot();
  setInterval(setCnt,30000);
  return S;
}

return {App,CFG,pic:PIC,enter:{plan:sbEnterPlan,rev:sbRevealPlan,seen:SB_ENT},flags:{photos:SB_PHOTOS_ON,later:SB_LATER_ON,newTopic:SB_NEWTOPIC_ON},rules:{rate:sbRate,topic:sbTopicResolve,link:SB_LINK},today:sbToday,topics:()=>TOPICS,hints:sbHints,slot:()=>slotNow(),
  photo:{env:sbPhEnv,run:sbPhRun,pick:sbPhPick,queue:sbPhQueue,put:sbPhPutMake,thumb:sbPhThumb,draft:{get:sbPhDraftGet,set:sbPhDraftSet,clear:sbPhDraftClear},limits:SB_PH}};   // 照片管线（P3）：P4 发布页接线用；测试也从这里取
})();

