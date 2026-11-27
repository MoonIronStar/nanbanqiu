/* 新用户资料页 v3 的共用部分（#778；手机端整页 + 网页端弹窗共用一份，两端只各管自己的壳、同意小字和回车）：
 * 字段（昵称 + 姓同一行）→ 实时预览（头像首字母 + 名字，球友以后看到的样子）→ 水平三档 + 说明；姓必填（只存英文首字母）。
 * 还没输入昵称时预览显示示例 N / Nan Ban Qiu（南伴球拼音），一输入就换成自己的。点档位 / 打字只改局部，不重画（输入框节点不变：中文输入法组合期、焦点、已输入的都不丢）。 */
const NP_PV_EX={ini:'N',text:'Nan Ban Qiu'};
function npPreview(name,last){const n=String(name||'').trim();if(!n)return{ini:NP_PV_EX.ini,text:NP_PV_EX.text,ghost:true};
  const l=npLastInitial(last);return{ini:(Array.from(n)[0]||'?').toUpperCase(),text:l?n+' '+l+'.':n,ghost:false}}
function npProfileFields(){const p=npPreview(NP.name,NP.last);
  return `<div class="np-row"><div><div class="lab">昵称</div><input class="inp" id="npName" maxlength="20" autocomplete="nickname" enterkeyhint="next" placeholder="比如 Jason" value="${esc(NP.name||'')}"></div><div><div class="lab">姓</div><input class="inp" id="npLast" data-keep maxlength="20" autocomplete="off" autocapitalize="words" enterkeyhint="go" placeholder="比如 Zhang" value="${esc(NP.last||'')}"></div></div>
  <div class="np-pv${p.ghost?' ghost':''}" id="npPv" aria-hidden="true"><span class="np-av">${esc(p.ini)}</span><b>${esc(p.text)}</b></div>
  <div class="lab">水平</div><div class="opt eq np-lv" role="radiogroup" aria-label="水平">${NP_LV.map(([l,v])=>`<button type="button" role="radio" aria-checked="${NP.ntrp===v}" data-nplv="${v}" class="${NP.ntrp===v?'on':''}">${l}</button>`).join('')}</div><div class="np-lvh" id="npLvHint" aria-live="polite">${esc(npLvHint(NP.ntrp))}</div>`}
function npProfileBind(root){const g=root.querySelector('.np-lv'),n=root.querySelector('#npName'),l=root.querySelector('#npLast'),pv=root.querySelector('#npPv'),
    draw=()=>{const p=npPreview(n.value,l.value);pv.className='np-pv'+(p.ghost?' ghost':'');pv.firstChild.textContent=p.ini;pv.lastChild.textContent=p.text};
  n.addEventListener('input',draw);l.addEventListener('input',draw);
  g.addEventListener('click',e=>{const b=e.target.closest('[data-nplv]');if(!b)return;NP.ntrp=+b.dataset.nplv;g.querySelectorAll('button').forEach(x=>{const on=x===b;x.classList.toggle('on',on);x.setAttribute('aria-checked',String(on))});const h=root.querySelector('#npLvHint');if(h)h.textContent=npLvHint(NP.ntrp)})}
/* 提交前校验（两端共用）：返回提示文字，空串 = 通过。姓必填且要有英文字母（服务端只收 [A-Za-z]，#778 问题 A）；中文姓当场提示，不静默当没填 */
function npProfileCheck(){const n=$('#npName').value.trim();if(!n)return'请填写昵称';const b=NICK_BAD(n);if(b)return b;return npLastInitial($('#npLast').value)?'':'请用英文填写姓，比如 Zhang'}
