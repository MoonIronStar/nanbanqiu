/* 邀请图的手机入口：分享球局弹层里加一个按钮（NBQ_SHAREQR_ON） */
const openInvitePoster=id=>{const c=api.get(id);return NbqShare.open({key:'game',meta:{game_id:id},title:'带二维码的分享图',ratio:300/440,
  back:`<button type="button" class="btn-link" data-a="share" data-g="${id}" style="height:auto;margin-bottom:8px">‹ 返回</button>`,
  channels:[{k:'wx',label:'微信',cta:'发给朋友',app:'微信'}],
  make:()=>inviteBlob(c),preview:(k,M)=>M(300),text:()=>shareText(c),file:()=>`nanbanqiu-${c.share_code}.png`})};
if(NBQ_SHAREQR_ON){
  {const _o=openShare;openShare=function(id){const r=_o.apply(this,arguments),g=document.querySelector('#sheet .sgrid');
    if(g)g.insertAdjacentHTML('afterend',`<button class="btn btn-s" data-inv="${id}" style="margin:2px 0 8px"><svg><use href="#i-img"/></svg>带二维码的分享图</button>`);return r}}
  document.addEventListener('click',e=>{const b=e.target.closest&&e.target.closest('[data-inv]');if(b)openInvitePoster(b.dataset.inv)});
}
