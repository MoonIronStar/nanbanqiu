// 网页端「我的」页（ADR 0027 §3，P3，NBQ_ME2_ON 开）：左边完整球员卡当主角，右边球场 / UTR / 球拍 / 球友直接铺开
// 设置、场边缩成卡下的小链接；「注销账号」收进设置弹层。内容少，不再要中间那列清单
function me2On(){return typeof NBQ_ME2_ON!=='undefined'&&NBQ_ME2_ON}
const me2Invite=(title,text,btn,attr)=>`<div class="card me2w-inv"><div><b>${title}</b><p>${text}</p></div><button class="btn btn-o btn-sm" ${attr}>${btn}</button></div>`;
function me2Rackets(){const L=NBQ_RACKETS_ON?rkList():null;
  return L&&!L.length?me2Invite('放上你的球拍','球友点开你的球员卡就能看到。','添加球拍','data-a="rkSlot" data-i="0"'):rkSectionHTML('web')}
function me2Pals(){return partnersHTML()||me2Invite(NBQ_BUDDIES_ON?'还没有球友':'还没有常一起打的人','多约几场，熟面孔会出现在这里。','去发现球局','data-a="explore"')}
function me2WebHTML(){const s=stats(ME.id);
  return `<div class="me2w"><aside class="me2w-l">${flipCard(ME.id)}
    ${s.streak>1?`<p class="me2w-streak">连续 <b class="num">${s.streak}</b> 周都在打球</p>`:''}
    <div class="me2w-btns"><button class="btn btn-p btn-sm" data-a="saveCard" data-u="${ME.id}"><svg><use href="#i-share"/></svg>分享球员卡</button><button class="btn btn-o btn-sm" data-a="myCard">换卡面 · 看徽章</button></div>
    <div class="me2w-links"><button data-a="settings">设置</button><button data-a="sbAlbum">我发布的场边</button></div></aside>
    <div class="me2w-r">${meClubsCardHTML()}${utSectionHTML('web')}${me2Rackets()}${me2Pals()}</div></div>`}
