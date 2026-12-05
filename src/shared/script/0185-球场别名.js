/* 球场别名种子（ADR 0022）。纯数据，没有逻辑；搜索引擎在 0186-球场搜索.js。
   只收「有依据」的叫法：官方 / 曾用名 / 同一个名字的另一种写法。拿不准的（微信群里的俗称、拼音首字母）不写在这里，
   先进「建议别名」由所有者核对后再加（见 ADR 0022 §别名从哪来）。
   键：简称 + 区（和库里的唯一约束 venues_short_name_suburb_pc_key 同一思路；不用 id，因为 id 每个库不一样）。
   k：former 曾用名 · alias 另一种叫法 · zh 中文名。
   大小写、空格、点、横线、center / centre、全角半角都不用写，引擎会统一处理（n.t.c = N T C = ntc）。 */
const VEN_ALIAS=[
  // 所有者 11-26：NTC 与 Tennis World Melbourne Olympic Park 是两家，NTC 官方名 National Tennis Centre (Tennis World)；
  // 11-27：官方名不变；Tennis World 那家的显示名带「(NTC)」；「Melbourne Park Tennis Centre (NTC)」是 NTC 的另一种叫法。
  {short:'NTC',suburb:'Melbourne CBD',aliases:[
    {t:'Melbourne Park Tennis Centre (NTC)',k:'former'},
    {t:'Melbourne Park Tennis Centre',k:'former'},
    {t:'National Tennis Centre',k:'alias'},
    {t:'国家网球中心',k:'zh'}]}
];
// 选球场列表里显示全名（不是简称）的球场，键同上（简称|区）。所有者 11-27：这两家名字太像，列表里必须一眼分清；其余球场仍显示简称。
const VEN_SHOW_FULL=['NTC|Melbourne CBD','Tennis World|Melbourne CBD'];
