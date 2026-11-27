# 地图海报 261 · 设计草稿库

> 「附近有局，随时开打。」——用**真实的墨尔本地图**做的宣传海报，9 轮设计探索的全部草稿、脚本和所有者反馈。
> 页面：预览站「专题」tab →「地图海报 261 · 设计草稿库」（`materials.html`，推送到 main 后自动出现）。
> 本文件由 `build_drafts.py` 生成（改表后重跑），不要手改下面两张表。

## 怎么找、怎么继续
- **编号规则**：`R<轮>-<序>`，如 `R8-03` = 第 8 轮第 3 张（鼠尾草）；`R9-F1..F3` = 定稿上线的 261 / 262 / 263；`-00` = 该轮总览拼图；字母序号（`R2-Y`）= 方案名。**编号用了就不改**，被取代的标「被取代」，不删。
- **文件名**：`topics/map-poster-drafts/r8_03.webp`（编号小写、`-` 换 `_`），720 宽；总览 1500 宽。
- **复现某一张**：看下表「脚本」列，`python3 marketing/digest/proto/map_poster/<脚本>.py <输出目录> [配色名…]`，输出 1080×1350 PNG + 总览 jpg。脚本之间的依赖：`r3_colorways`（地图渲染内核 `mapl()`）← `r4_bold` ← `r7_ball_racket` / `r8_ball_colorways`；`r5_clean` 也用 `r3`。
- **新开一轮**：写 `r9_xxx.py`（先 import 现有内核），在 `build_drafts.py` 的 `ROUNDS` / `ITEMS` 追加行，重跑 `python3 marketing/digest/proto/map_poster/build_drafts.py`。
- **定稿成正式海报**：把选中的那张照 `marketing/posters/p261_map_ping.py` 的写法落成 `pNN_*.py`（`demo=True`），`python3 marketing/build.py --only NN`，收尾 `bash marketing/poster_ship.sh <批次名>`。现行 261 号仍是 R0-01（红土方板），尚未换成新方向。

## 数据
- 底图：OpenFreeMap 矢量瓦片（OSM 数据，**© OpenStreetMap contributors，ODbL**，海报上要标注）→ `marketing/osm_base.py` 生成 `marketing/digest/osm_melb.json`（海洋 / 水面 / 公园 / 草地 / 树林 / 场地 / 河道 / 铁路 / 六级道路 / 郊区名），出图时不联网。重新生成需放行 `tiles.openfreemap.org`。
- 球场位置、局数、空位、「周六 08:00 · 缺 2 位」都是**示意数据**（来自 `digest/treasure.py` 的 DEMO），一律 `demo=True`。

## 设计经验（所有者 11-26 / 11-27 的口味，已验证的）
1. **要干净、自然、有力量**，不要「为了设计而设计」；美感第一，其次才是创意。「局」字取景被明确否决。
2. **不要重色渐变、不要黑色上下底**（压抑）；用纯色平涂，靠明暗层次和留白出高级感。
3. **窗口之外不要被纯色完全遮住**：用同一张地图的同色系雾化影子（半透明 / 低对比），窗内清晰浓烈、两层严丝合缝（R7）。
4. **半透明比实心更自然**：球缝用宽带 + 细线（R7 v2）。
5. 跳出「四方地图在正中」：地图出血、透视铺成大地（R6），或透过球 / 拍这样的实物窗口看（R7）。
6. 荧光黄绿只给球；整张只有一个主角、一处标注；句号换成一颗球是好细节。

## 轮次
| 轮 | 脚本 | 内容 | 所有者反馈 |
|---|---|---|---|
{{ROUNDS}}

## 全部草稿
| 编号 | 名称 | 图 | 脚本 | 状态 |
|---|---|---|---|---|
{{ITEMS}}
