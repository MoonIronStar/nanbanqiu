// 地图入口（ADR 0033）：① 场边首页固定一行地图入口（手机在信息流最上面、电脑在右栏，地图开着就有，不等话题上线）：网球墙、公共网球场两格并排，以后再多一层也只占一行；
//   ② 场边的常驻话题 = 地图图层的话题（map_layers.topic_id），话题筛选条下多一个「打开…地图」。
//   地图页在主页面（0620，不在场边的独立层里）：开关 NBQ_MAP_ON 关着、或主页面没有地图（旧版本缓存）就不出入口；旧主页面没有的层也不出。
const SB_MAP_TOPICS={walls:'wall',courts:'court'};
const sbMapOn=()=>typeof NBQ_MAP_ON!=='undefined'&&NBQ_MAP_ON&&typeof mpOpen==='function';
const sbMapLayers=()=>sbMapOn()&&typeof MP_LAYERS!=='undefined'?['wall','court'].filter(k=>MP_LAYERS[k]):[];
const sbMapTopic=id=>!!SB_MAP_TOPICS[id]&&sbMapLayers().includes(SB_MAP_TOPICS[id]);
const sbMapOpen=l=>{if(sbMapOn())mpOpen(null,MP_LAYERS[l]?l:'wall')};
const sbMapName=l=>MP_LAYERS[l].title.replace(CITY.zh,'');
const sbMapEntry=()=>{const ls=sbMapLayers();return ls.length?`<div class="fmap2">${ls.map(l=>`<button class="fmap fmap0" data-mapopen="${l}">${mpIcon('i mpi',l)}<span><b>${esc(MP_LAYERS[l].title)}</b></span></button>`).join('')}</div>`:''};
// Club Social Night 入口（ADR 0034 S3，0631）：手机在地图那一行上面，电脑在右栏最上面；今晚没有能直接去的就是空的（slot 留着，数据回来 snFill 再画）
const sbSnEntry=rail=>typeof snSlot==='function'&&typeof NBQ_SOCIAL_ON!=='undefined'&&NBQ_SOCIAL_ON?snSlot(rail?'rail':'side'):'';
