/* ===== 一月看球：开关、地址、页面（#1006 §9 #5）=====
 * 开关：测试库预览站默认开、正式站默认关（方案 §8.2）；关着时不插任何节点、不认 #/ao。单机 localStorage nbq_ff_ao=1 开 / =0 关；后台远程熄灭 off_ao。
 * 地址 #/ao（下层 #/ao/… 以后加）：进页压一层历史记录，手机返回键 / 右滑一层层退。两端只有外壳（放哪、入口长什么样）不同。 */
const NBQ_AO_ON=nbqFF('NBQ_AO_ON',(()=>{try{const v=localStorage.getItem('nbq_ff_ao');if(v==='1'||v==='0')return v==='1'}catch(_){}return true})());
const aoAt=()=>/^#\/ao(\/|$)/.test(location.hash||'');
let AO_PUSHED=false;   // 这一层是不是从站内入口进来的：是 → 返回 = 浏览器后退；直接打开链接进来的 → 换成首页地址，不退出站
const aoPageHTML=icon=>`<div class="ao-top"><button class="ao-back" data-ao="back" aria-label="返回"><svg><use href="#${icon}"/></svg></button><b>一起看澳网</b></div>
<div class="ao-body"><p class="ao-note">${CITIES[0].zh} · 南伴球整理，非赛事官方</p><div id="aoMain"></div></div>`;
function aoSync(){const p=document.getElementById('aoPage');if(!p)return;const was=p.hidden;p.hidden=!aoAt();if(p.hidden)AO_PUSHED=false;else if(was&&typeof aoLoad==='function')aoLoad();   // 刚显示才去读，页内换下层地址不重画
  const b=document.querySelector('[data-ao="open"]');if(b)b.classList.toggle('on',!p.hidden)}
function aoDrop(){try{history.replaceState(null,'',location.pathname+location.search+'#/')}catch(_){}aoSync()}
function aoLeave(){if(typeof aoSub==='function'&&aoSub())return;if(AO_PUSHED)history.back();else aoDrop()}
/* 分享链接 /a/<码>（E5，码同 server/og/card.mjs aoKeyOf）→ # 地址 */
const aoCode=k=>String(k).replace(/[-:]/g,'');
function aoFromPath(){try{const c=((location.pathname||'').match(/^\/a\/(\w+)\/?$/)||[])[1]||'',s=/^(\d{4})(\d\d)(\d\d)([dn])$/.exec(c),t=/^([0-9a-f]{8})([0-9a-f]{4})([0-9a-f]{4})([0-9a-f]{4})([0-9a-f]{12})$/.exec(c);
  if(s||t)history.replaceState(null,'','/'+CITIES[0].slug+'/'+location.search+'#/ao/'+(s?'s/'+s[1]+'-'+s[2]+'-'+s[3]+':'+s[4]:'t/'+t.slice(1).join('-')))}catch(_){}}
/* 外壳调用：host 挂载点、icon 返回图标、addEntry 放入口。出错不能挡首页。 */
function aoStart(host,icon,addEntry){if(!NBQ_AO_ON)return;
  try{aoFromPath();const p=document.createElement('div');p.id='aoPage';p.className='ao-page';p.hidden=true;p.innerHTML=aoPageHTML(icon);host.appendChild(p);addEntry();
    document.addEventListener('click',e=>{const b=e.target.closest('[data-ao]');if(!b)return;
      if(b.dataset.ao==='open'&&!aoAt()){location.hash='#/ao';AO_PUSHED=true;aoSync()}else if(b.dataset.ao==='back')aoLeave();else if(typeof aoClick==='function')aoClick(e)});
    addEventListener('hashchange',aoSync);aoSync()}catch(e){console.error(e)}}
