# 网球墙地图上线海报（12-19 定稿，3 张）

所有者 9 轮后说「非常非常棒」。方法和口味见技能 `nanbanqiu-poster/案例_网球墙地图.md`。这里只讲怎么重出图。

| 文件 | 海报 | 画面 |
|---|---|---|
| `p1_打飞了.py` | 打飞了，不用说不好意思。 | 正面红砖墙、球网白线、叶影、虚线弧轨迹的球；下方绿底三行居中 + logo + 网址 |
| `p2_球搭子难觅.py` | 球搭子难觅，墙还不好找吗？ | 透视：CBD 街区立起来折成一面红砖墙，前景是绿色墨尔本地图地面 |
| `p3_从不爽约.py` | 这些球友，从不爽约。约不到人的那天，它们都在。 | 压淡的墨尔本地图上，8 面不同材质的练习墙沿一条线由远到近，右下一面主角墙 |

## 第二期上线（草稿中，未定稿）
- `p8_雅拉江山.py`「江山多娇，去打一场。」：江 = 雅拉河，山 = 墨尔本天际线，球场平躺着浮在河上。草稿 `草稿/雅拉江山_v1.jpg`。
- 跑：`pip install bpy resvg_py scipy numpy pillow`；`python3 -B p8_雅拉江山.py yarra 输出.png 1080 28`（约 1 分钟；改底图或 `COURTS` 加 `--tex`，草稿可设 `NBQ_PX=450`）。
- 路网、河道、地标位置取自真实地图；河加宽、楼加高、车站和尖塔放大并略转向，是示意。角落的 OSM 和地形署名必须留。

## 跑
```
pip install resvg_py scipy numpy pillow   # Linux 另需 apt fonts-noto-cjk
cd marketing/wallmap && python3 p1_打飞了.py /tmp/twm/p1.png
```
- 输出 2160×2700 PNG（SVG 坐标按 1080×1350 写，zoom 2）。中间缓存放 `/tmp/twm/`（p2 的墙面纹理 `T_red.png` 第一次会生成）。
- 地图数据：`marketing/digest/osm_melb.json`（OSM）。p2、p3 的画面上必须留「地图 © OpenStreetMap contributors」。
- logo 用官方 M-03（`el.use`），不要自己画。

## 部件
- `compose.py`：SVG 文字层（resvg）+ 栅格底图合成；`logo()`；字体和颜色常量。
- `persp.py`：针孔相机把纹理投到「地面 + 折起的墙」，`project()` 把矢量点放到透视画面上。
- `brickcity.py`：OSM 街区画成带倒角的砖块（p2 的城市墙）。
- p3 的 `STYLES`：8 种墙材质（水泥、砂岩、白漆、老砖、绿漆、蓝漆、熟砖、新砖），带污渍、掉漆、苔藓、球印；远处的墙降饱和。
