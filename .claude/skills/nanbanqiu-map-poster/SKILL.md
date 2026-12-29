---
name: nanbanqiu-map-poster
description: 给一批球局数据要「出一张地图图 / 寻宝图」、公共球场纸地图，或做「用真实地图当主视觉」的南伴球海报时使用（附近球局、地图找局、墨尔本/悉尼地图宣传图、地图海报改配色/改窗口）：5 行出图的引擎 mapkit、OpenFreeMap 真实矢量瓦片管线、已验证的设计口味、60 张草稿的索引（9 轮）。不用重新取数据、不用通读草稿代码。
---

# 地图海报（真实 OSM 底图）

**一句话做法**：取真实矢量瓦片 → 转成本地紧凑 JSON → 用自己的调色重新渲染。不要找现成地图截图（版权、风格不可控、不精确）。数据真实（海岸 / 河道 / 道路 / 公园 / 网球场地块），颜色和线宽完全自己控制，才有「设计过的地图」的质感。

## 快速路径（新海报约 5 行，省 token）
1. `python3 marketing/mapkit.py ball 鼠尾草 /tmp/a.png`（或 `racket` / `ground`）→ 只读 `/tmp/a.png` 的缩略（`PIL thumbnail((540,720))` 存 `/tmp/看.jpg` 再 Read，别读原图）。
2. 选定后写 `marketing/posters/pNN_xxx.py`：`from lib import *; import mapkit`，`META` 照 `posters/p261_map_ping.py` 抄，`def svg(): return mapkit.poster('ball', '鼠尾草')`（文案换：`head=('前半句，','后半句','。')`）。
3. `python3 marketing/build.py --only NN` → `node tests/frontend/site.js` → `bash marketing/poster_ship.sh <批次名>`。
4. **改色**：复制 `mapkit.PALETTES` 里一项改色值（别改函数）；**换窗口**：`kind` 三选一；**要对比**：一次出 3–8 张拼成 sheet 只读一张。

| kind | 画面 | 适合 |
|---|---|---|
| `ball` | 一颗大网球当窗口，窗内清晰地图，窗外同一张地图雾化，球缝半透明 | 最简洁有力（所有者倾向） |
| `racket` | 倾斜球拍当窗口，拍线淡淡笼着 | 更有动势 |
| `ground` | 地图像大地一样出血、透视向海湾缩进，球立在地面上 | 纵深、冲击力 |

配色（`PALETTES`，球 / 拍共用）：红土 · 澳网蓝 · 鼠尾草 · 纸本米 · 夜玉 · 雾蓝 · 蜜桃 · 芥黄（最克制：鼠尾草、纸本米；最有冲击力：红土）。大地版 `GROUND_PALETTES`：clay / blue / jade。

## 给数据就出「寻宝图」（任意区域，12-16；一条命令 12-18）
所有者贴**原始 JSON**（`{"city","games":[…]}`）→ 原样存临时文件 → `python3 marketing/digest/make_map.py 那个.json`。
日期、去掉已开场的、小红书文案（图旁同名 `.txt`，终端也打印）全自动：**文案照打印的给，不要重写**；不用读代码。
自己跑（不花 token）：复制数据后 `pbpaste | python3 marketing/digest/make_map.py -`。
别的格式 → 整理成文本（`日期:` 行 + 每行 `球场或区名, 局数, 缺位数`）同样喂给脚本。
取景 / 缩放 / 底图全自动，**不要手调坐标或另写脚本**；球场名认不准会报候选，问人，别猜；输出里「没地方写名字」要转告。版式在 `treasure_map.py`。
出图后整张和上一版定稿对照（河、海岸、路、标签都看，不只看这次改的地方）；河只画 `yarra_main.json`，别换成瓦片河线（会断）。
已上线的地图海报 261–263：改 `mapkit.PALETTES` 后 `build.py --only NN --force`。

## 球拍的画法（所有者 11-27 定，别再重画成蛋形）
按他给的线稿参考图：**大圆（椭圆）拍头、短闭合三角拍喉、短握把（深色缠带斜纹 + 顶部收口 + 尾帽）、稀疏粗拍线 6×7**；整支外轮廓有深色线；窗内道路调淡（`ro=.48`）拍线才分明。代码：`racket_parts()`（拍头 `egg(n=2,k=0)` = 椭圆），部件用路径并集的 mask 取外轮廓。

## 不要做
- 不要为寻宝图 / mapkit 重新下瓦片、不要读 `osm_melb.json`（5MB）、不要通读 `marketing/digest/proto/map_poster/r*.py`（草稿脚本，要找某张的做法看 README 表里的编号和脚本名，再只读那个函数）。
- 不要把地图放成画面正中的四方块、不要叠雷达环 / 扫描扇、不要重色渐变和黑色上下底、不要「局」字取景（均被所有者否决）。
- 不要把球拍头画成蛋形 / 上宽下窄（11-27 否决）；大地版地图别在地平线一刀切（要对角 + 顶部双层蒙版渐隐，见 `POSTER` 的 `gfade`）。
- 球场位置、局数、「周六 08:00 · 缺 2 位」是示意数据：`META.demo=True`。底图要标 **© OpenStreetMap contributors**（落款区小字）。

## 数据（要换城市 / 更新时才碰）
`python3 marketing/osm_base.py`：OpenFreeMap（`tiles.openfreemap.org/planet` 的 TileJSON → z12 瓦片，gzip pbf）→ 解码 → 合并裁剪 → `marketing/digest/osm_melb.json`。换悉尼：改 `BB`/`KEEP` 两个范围。需要环境放行 `tiles.openfreemap.org`（`update_environment`，所有者已授权）；`pip install mapbox-vector-tile shapely`。

## 纸地图海报（公共球场 286）
做法、重出：`纸地图海报.md`。3D 远眺：`../nanbanqiu-poster/案例_远眺公共球场.md`。

## 详细经验和坑
`经验教训.md`（本目录）：技术坑、流程坑、设计决策、改进清单。草稿库索引：`marketing/digest/proto/map_poster/README.md`（编号 R<轮>-<序>，预览站「专题」tab）。
