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
| R0 | `posters/p261_map_ping.py` | 已提交的 261 号：红土方板地图版 | 后续要求跳出「四方在正中」 |
| R1 | `r1_directions.py` | 四种风格思路：纸本 / 玉绿 / 荧光 / 红土，真实 OSM 底图，纯色平涂 | 「不错」；不要重色渐变；红土为主推 |
| R2 | `r2_layouts.py` | 三种版式：X 竖排栏 / Y 巨字+出血地图 / Z 标题即图例 | 「都非常不错」；推荐 Y |
| R3 | `r3_colorways.py` | 版式 Y 的七种配色 | 「有点中规中矩」，要更大胆 |
| R4 | `r4_bold.py` | 三个大胆概念：局 / 球场城 / 孔版套印 | 「局」字不要；要干净、简单、有力量、自然好看 |
| R5 | `r5_clean.py` | 简化版：只留海岸 / 河道 / 主干道，7 个球场，一处标注 | 要跳出方板 |
| R6 | `r6_ground.py` | 大地透视：地图从下沿左右出血，海岸线即地平线 | 「不错」 |
| R7 | `r7_ball_racket.py` | 大网球 / 网球拍当窗口，地图透过它显现（窗外为同色系雾化地图） | 窗外别完全遮住；球缝别实心；要自然和谐、克制 |
| R8 | `r8_ball_colorways.py` | 球版八种配色（鼠尾草、纸本米最克制，红土最有冲击力） | 选定鼠尾草；三种窗口（球 / 拍 / 大地）都要，细节要到位 |
| R9 | `marketing/mapkit.py` | 定稿精修：球 / 拍 / 大地三窗口落成正式 261 / 262 / 263（引擎 mapkit，手工迭代稿，无独立脚本） | 球拍别画蛋形、按参考图（大圆头、短拍喉、短握把、稀疏拍线）；轮廓要清楚；大地要向右上延伸、渐隐、不被一刀切；「图没问题，合并吧」 |

## 全部草稿
| 编号 | 名称 | 图 | 脚本 | 状态 |
|---|---|---|---|---|
| R0-01 | 261 现行版 · 红土方板地图 | `topics/map-poster-drafts/r0_01.webp` | `posters/p261_map_ping.py` | 现行（待换新方向） |
| R1-00 | 总览 | `topics/map-poster-drafts/r1_00.webp` | `r1_directions.py` | 被取代 |
| R1-A | 纸本印刷 | `topics/map-poster-drafts/r1_a.webp` | `r1_directions.py` | 候选 |
| R1-B | 玉绿线稿 | `topics/map-poster-drafts/r1_b.webp` | `r1_directions.py` | 候选 |
| R1-C | 荧光负形 | `topics/map-poster-drafts/r1_c.webp` | `r1_directions.py` | 候选（海湾偏重） |
| R1-D | 红土球场 | `topics/map-poster-drafts/r1_d.webp` | `r1_directions.py` | 采用为主色 |
| R2-00 | 总览 | `topics/map-poster-drafts/r2_00.webp` | `r2_layouts.py` | 被取代 |
| R2-X | 版式 X 竖排栏 | `topics/map-poster-drafts/r2_x.webp` | `r2_layouts.py` | 候选 |
| R2-Y | 版式 Y 巨字+出血地图 | `topics/map-poster-drafts/r2_y.webp` | `r2_layouts.py` | 候选（推荐） |
| R2-Z | 版式 Z 标题即图例 | `topics/map-poster-drafts/r2_z.webp` | `r2_layouts.py` | 候选 |
| R3-00 | 总览（含 261 现行版） | `topics/map-poster-drafts/r3_00.webp` | `r3_colorways.py` | 被取代 |
| R3-01 | 配色 · 红土 | `topics/map-poster-drafts/r3_01.webp` | `r3_colorways.py` | 被取代 |
| R3-02 | 配色 · 澳网蓝 | `topics/map-poster-drafts/r3_02.webp` | `r3_colorways.py` | 被取代 |
| R3-03 | 配色 · 草地 | `topics/map-poster-drafts/r3_03.webp` | `r3_colorways.py` | 被取代 |
| R3-04 | 配色 · 蜜桃 | `topics/map-poster-drafts/r3_04.webp` | `r3_colorways.py` | 被取代 |
| R3-05 | 配色 · 玉绿 | `topics/map-poster-drafts/r3_05.webp` | `r3_colorways.py` | 被取代 |
| R3-06 | 配色 · 荧光 | `topics/map-poster-drafts/r3_06.webp` | `r3_colorways.py` | 被取代 |
| R3-07 | 配色 · 纸本 | `topics/map-poster-drafts/r3_07.webp` | `r3_colorways.py` | 被取代 |
| R4-00 | 总览 | `topics/map-poster-drafts/r4_00.webp` | `r4_bold.py` | 被取代 |
| R4-A | 局（已否决） | `topics/map-poster-drafts/r4_a.webp` | `r4_bold.py` | 已否决 |
| R4-B | 球场城 | `topics/map-poster-drafts/r4_b.webp` | `r4_bold.py` | 候选（未选） |
| R4-C | 孔版套印 | `topics/map-poster-drafts/r4_c.webp` | `r4_bold.py` | 候选（质感最强） |
| R5-00 | 总览 | `topics/map-poster-drafts/r5_00.webp` | `r5_clean.py` | 被取代 |
| R5-01 | 简化 · 红土 | `topics/map-poster-drafts/r5_01.webp` | `r5_clean.py` | 被取代 |
| R5-02 | 简化 · 澳网蓝 | `topics/map-poster-drafts/r5_02.webp` | `r5_clean.py` | 被取代 |
| R5-03 | 简化 · 纸本 | `topics/map-poster-drafts/r5_03.webp` | `r5_clean.py` | 被取代 |
| R6-00 | 总览 | `topics/map-poster-drafts/r6_00.webp` | `r6_ground.py` | 候选 |
| R6-01 | 大地 · 红土 | `topics/map-poster-drafts/r6_01.webp` | `r6_ground.py` | 候选 |
| R6-02 | 大地 · 澳网蓝 | `topics/map-poster-drafts/r6_02.webp` | `r6_ground.py` | 候选 |
| R6-03 | 大地 · 草地绿 | `topics/map-poster-drafts/r6_03.webp` | `r6_ground.py` | 候选 |
| R7-00 | 总览（v2） | `topics/map-poster-drafts/r7_00.webp` | `r7_ball_racket.py` | 当前主线 |
| R7-01 | 球 / 球拍 v1（窗外纯色，球缝实心） | `topics/map-poster-drafts/r7_01.webp` | `r7_ball_racket.py` | 被取代 |
| R7-A | 网球 v2 | `topics/map-poster-drafts/r7_a.webp` | `r7_ball_racket.py` | 当前主线 |
| R7-B | 球拍 v2 | `topics/map-poster-drafts/r7_b.webp` | `r7_ball_racket.py` | 当前主线 |
| R8-00 | 总览 | `topics/map-poster-drafts/r8_00.webp` | `r8_ball_colorways.py` | 当前主线 |
| R8-01 | 球版 · 红土 | `topics/map-poster-drafts/r8_01.webp` | `r8_ball_colorways.py` | 候选 |
| R8-02 | 球版 · 澳网蓝 | `topics/map-poster-drafts/r8_02.webp` | `r8_ball_colorways.py` | 候选 |
| R8-03 | 球版 · 鼠尾草 | `topics/map-poster-drafts/r8_03.webp` | `r8_ball_colorways.py` | 候选（最克制） |
| R8-04 | 球版 · 纸本米 | `topics/map-poster-drafts/r8_04.webp` | `r8_ball_colorways.py` | 候选（最克制） |
| R8-05 | 球版 · 夜玉 | `topics/map-poster-drafts/r8_05.webp` | `r8_ball_colorways.py` | 候选 |
| R8-06 | 球版 · 雾蓝 | `topics/map-poster-drafts/r8_06.webp` | `r8_ball_colorways.py` | 候选 |
| R8-07 | 球版 · 蜜桃 | `topics/map-poster-drafts/r8_07.webp` | `r8_ball_colorways.py` | 候选 |
| R8-08 | 球版 · 芥黄 | `topics/map-poster-drafts/r8_08.webp` | `r8_ball_colorways.py` | 候选 |
| R9-00 | 总览（上：精修前 / 下：定稿 261 262 263） | `topics/map-poster-drafts/r9_00.webp` | `marketing/mapkit.py` | 当前主线 |
| R9-01 | 球 · 精修前基线 | `topics/map-poster-drafts/r9_01.webp` | `marketing/mapkit.py` | 被取代 |
| R9-02 | 拍 · 精修前基线 | `topics/map-poster-drafts/r9_02.webp` | `marketing/mapkit.py` | 被取代 |
| R9-03 | 大地 · 精修前基线 | `topics/map-poster-drafts/r9_03.webp` | `marketing/mapkit.py` | 被取代 |
| R9-04 | 拍 · 蛋形拍头 v1 | `topics/map-poster-drafts/r9_04.webp` | `marketing/mapkit.py` | 已否决（蛋形） |
| R9-05 | 拍 · 蛋形拍头 v2 | `topics/map-poster-drafts/r9_05.webp` | `marketing/mapkit.py` | 已否决（蛋形） |
| R9-06 | 拍 · 圆形拍头首版 | `topics/map-poster-drafts/r9_06.webp` | `marketing/mapkit.py` | 被取代 |
| R9-07 | 拍 · 握把半边丢失（bug） | `topics/map-poster-drafts/r9_07.webp` | `marketing/mapkit.py` | 被取代（含 bug） |
| R9-08 | 拍 · 握把细节版 | `topics/map-poster-drafts/r9_08.webp` | `marketing/mapkit.py` | 被取代 |
| R9-09 | 拍 · 参考图版（定稿） | `topics/map-poster-drafts/r9_09.webp` | `marketing/mapkit.py` | 定稿（262） |
| R9-10 | 大地 · 加版权落款 | `topics/map-poster-drafts/r9_10.webp` | `marketing/mapkit.py` | 被取代 |
| R9-11 | 大地 · 首版渐隐 | `topics/map-poster-drafts/r9_11.webp` | `marketing/mapkit.py` | 被取代 |
| R9-12 | 大地 · 向右上延伸 | `topics/map-poster-drafts/r9_12.webp` | `marketing/mapkit.py` | 被取代 |
| R9-13 | 大地 · 双层蒙版（定稿） | `topics/map-poster-drafts/r9_13.webp` | `marketing/mapkit.py` | 定稿（263） |
| R9-F1 | 正式 261 · 球窗口 · 鼠尾草 | `topics/map-poster-drafts/r9_f1.webp` | `marketing/mapkit.py` | 正式上线（261） |
| R9-F2 | 正式 262 · 球拍窗口 · 鼠尾草 | `topics/map-poster-drafts/r9_f2.webp` | `marketing/mapkit.py` | 正式上线（262） |
| R9-F3 | 正式 263 · 大地 · 玉绿 | `topics/map-poster-drafts/r9_f3.webp` | `marketing/mapkit.py` | 正式上线（263） |
