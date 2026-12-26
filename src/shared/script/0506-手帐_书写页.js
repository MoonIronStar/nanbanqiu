/* ===== 手帐：整屏书写页（#1223 方向 A，ADR 0025 D7 修订）=====
 * 开关 NBQ_GRWRITE_ON：默认开（12-11 所有者真机通过，#1288）；localStorage nbq_ff_grwrite=1/0 单机开关；后台 off_grwrite 远程熄灭。只在手机窄屏外壳上生效。
 * 开着时：卡片 / 弹层 / 赛后第二步里的笔记框只读，点一下进整屏页（记下、输入框、标签都在键盘上面）。
 * 不另起一套状态：页里画的就是同一个 szNbox(key)，成条 / 打标签 / 组字回车沿用书写区；没写完的字放 SZ.nb[key].t，关页时放回原框。 */
const NBQ_GRWRITE_ON=nbqFF('NBQ_GRWRITE_ON',(()=>{try{const v=localStorage.getItem('nbq_ff_grwrite');if(v)return v==='1'}catch(_){}return true})());
const szWrOn=()=>NBQ_GRWRITE_ON&&typeof document!=='undefined'&&!!document.querySelector('.device')&&matchMedia('(max-width:560px)').matches;
let SZW=null;
/* 已写的几条停在最新：列表是自己滚的，键盘弹出 / 收起会把它改高矮，不跟就只露出最早几条，像没记上。点选旧条目时不跟。 */
function szWrFollow(box,fresh){const l=box.querySelector('.sz-nls');if(szNbOf(box.dataset.nb).e>=0)return;l.scrollTop=l.scrollHeight;l.classList.toggle('more',l.scrollTop>1);
  const row=fresh&&l.lastElementChild;if(row){row.classList.add('new');setTimeout(()=>row.classList.remove('new'),1200)}}
const szWrSrc=key=>[...document.querySelectorAll(`.sz-nb[data-nb="${key}"]`)].find(b=>!b.closest('.sz-wp'));
function szWrTitle(from,src){const g=from==='card'?SZ.pg:from==='rc'?rcGame(src.closest('.rc2').dataset.g):null,h=src.closest('.sz-sh');
  if(g)return grMd(g.on)+(g.place?' · '+g.place:'');return h?h.querySelector('h3').textContent:''}
function szWrOpen(src){if(SZW)return;const key=src.dataset.nb,from=src.closest('.sz-cd')?'card':src.closest('.rc2')?'rc':'sheet',n=szNbOf(key),el=document.createElement('div');
  n.t=src.querySelector('.sz-ci').value||n.t||'';n.e=-1;el.className='sz-wp';
  el.innerHTML=`<div class="sz-wh"><button type="button" data-zw="back">取消</button><b>${esc(szWrTitle(from,src))}</b><button type="button" class="sz-wok" data-zw="ok">${from==='sheet'?'好了':'记下'}</button></div><div class="sz-wb" data-kb-scroller>${szNbox(key)}</div>`;
  const box=el.querySelector('.sz-nb'),ta=box.querySelector('.sz-ci');box.classList.remove('sz-went');ta.removeAttribute('readonly');ta.value=n.t;
  ta.insertAdjacentHTML('afterend','<div class="sz-wx"><span class="sz-wc"></span><button type="button" data-zw="next">下一条</button></div>');
  el.addEventListener('mousedown',e=>{if(e.target.closest('.sz-wb button'))e.preventDefault()});   // 点标签 / 下一条不抢焦点，键盘不收
  el.addEventListener('input',()=>{n.t=ta.value});
  document.querySelector('.device').appendChild(el);SZW={el,key,from,n,me:ME&&ME.id};szNbDraw(box);
  const ls=box.querySelector('.sz-nls');ls.addEventListener('scroll',()=>ls.classList.toggle('more',ls.scrollTop>1));
  if(typeof ResizeObserver!=='undefined'){SZW.ro=new ResizeObserver(()=>szWrFollow(box));SZW.ro.observe(ls)}ta.focus({preventScroll:true})}   // 聚焦要在点击里同步做，iOS 才弹键盘
function szWrClose(){const w=SZW;if(!w)return null;SZW=null;if(w.ro)w.ro.disconnect();const ta=w.el.querySelector('.sz-ci');ta.blur();w.el.remove();
  if((ME&&ME.id)!==w.me)return null;   // 开着页时换了账号：不把字带给别人
  w.n.t=ta.value;w.n.e=-1;const src=szWrSrc(w.key);if(src){src.querySelector('.sz-ci').value=w.n.t;szNbDraw(src);if(src.closest('.sz-sh'))szKeepDraft()}return src}   // 弹层里的字在页外打的：关页时补存草稿
if(typeof document!=='undefined'){document.addEventListener('click',e=>{const t=e.target;if(!t.closest)return;
  const act=t.closest('[data-zw]');if(act&&SZW){const a=act.dataset.zw,box=SZW.el.querySelector('.sz-nb'),ta=box.querySelector('.sz-ci');
    if(a==='next'){szNbEnter(box);SZW.n.t=ta.value;ta.focus({preventScroll:true});return}
    const from=SZW.from,src=szWrClose();if(a==='ok'&&src&&from!=='sheet'&&szNbAll(src).length){const b=src.closest('.sz-cd,.rc2').querySelector('[data-a=szPenSave],[data-z2=save]');if(b)b.click()}return}
  if(!szWrOn()||t.closest('.sz-wp'))return;
  let box=t.closest('.sz-nb');const save=t.closest('.sz-cd [data-a=szPenSave],.rc2 [data-z2=save]');   // 一个字没写就点「记下」：直接进书写页
  if(save){box=save.closest('.sz-cd,.rc2').querySelector('.sz-nb');if(!box||szNbAll(box).length)return}
  if(box){e.preventDefault();e.stopPropagation();szWrOpen(box)}},true)}
