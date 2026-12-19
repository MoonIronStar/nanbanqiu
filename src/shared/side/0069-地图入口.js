// 地图入口（ADR 0033）：① 场边首页固定一行「墨尔本网球墙」（手机在信息流最上面、电脑在右栏，地图开着就有，不等话题上线）；
//   ② 场边的「网球墙」常驻话题 = 地图图层的话题（map_layers.topic_id），话题筛选条下多一个「打开网球墙地图」。
//   地图页在主页面（0620，不在场边的独立层里）：开关 NBQ_MAP_ON 关着、或主页面没有地图（旧版本缓存）就不出入口。
const SB_MAP_TOPICS={walls:'wall'};
const sbMapOn=()=>typeof NBQ_MAP_ON!=='undefined'&&NBQ_MAP_ON&&typeof mpOpen==='function';
const sbMapTopic=id=>!!SB_MAP_TOPICS[id]&&sbMapOn();
const sbMapOpen=()=>{if(sbMapOn())mpOpen()};
const sbMapEntry=()=>sbMapOn()?`<button class="fmap fmap0" data-mapopen>${typeof mpIcon==='function'?mpIcon('i mpi'):ic('pin')}<span><b>${esc(typeof MP_LAYERS!=='undefined'&&MP_LAYERS.wall?MP_LAYERS.wall.title:'网球墙地图')}</b><small>球友标的对墙练习好地方 · 看地图、写感受、标一个</small></span>${ic('chev')}</button>`:'';
