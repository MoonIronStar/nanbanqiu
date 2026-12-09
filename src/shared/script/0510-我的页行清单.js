/* 「我的」页行清单 meRowsModel（ADR 0027 §3/§5/§6，#992 P1）：纯函数，无 DOM、不读全局。
 * 输入 i = {f:{growth,rackets,utr,buddies}, g:{loaded,pending,year,any}, venues:n, rackets:n|null, buddies:{n,pending}}
 * 输出 {card:{utrTap}, groups:[[行…],[行…]]}；行 = {id,a,t,val,sub,dot,hi,fill}，a = 点击 data-a（球友行用 act）。渲染只管画。 */
function meRowsModel(kind,i){
  i=i||{};const f=i.f||{},g=i.g||{},n=x=>Math.max(0,+x||0);
  const mine=[];
  if(f.growth){
    const sub=!g.loaded?'':g.pending?'有 '+n(g.pending)+' 条待记':g.any?'今年 '+n(g.year)+' 场':'这是你自己的网球手帐';
    if(kind!=='web')mine.push({id:'growth',a:'szGo',t:'网球手帐',sub,hi:true,fill:!!(g.loaded&&g.pending)});
  }
  const vn=n(i.venues);mine.push({id:'venues',a:'editClubs',t:'球场',val:vn?String(vn):'未添加'});
  if(f.rackets)mine.push({id:'rackets',a:'rkSlot',t:'球拍',val:i.rackets===null||i.rackets===undefined?'稍后再看':n(i.rackets)?n(i.rackets)+'/3':'未添加'});
  const b=i.buddies||{},bp=n(b.pending);
  mine.push(f.buddies?{id:'buddies',act:'bdList',t:'球友',val:bp?'':String(n(b.n)),dot:bp>0,sub:bp?bp+' 个待确认':''}:{id:'buddies',a:'partners',t:'常一起打',val:n(b.n)?String(n(b.n)):''});
  return{card:{utrTap:!!f.utr},groups:[mine,[{id:'album',a:'sbAlbum',t:'我发布的场边'},{id:'settings',a:'settings',t:'设置'}]]};
}
