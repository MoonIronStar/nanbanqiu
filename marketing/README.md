# marketing/ 宣传物料

海报源文件（`posters/pNN_*.py`）、绘图工具（`lib.py`）、出图脚本（`build.py`）、出图结果（`img/` 大图、`thumb/` 缩略图，webp）和清单（`posters.json`，由 build.py 登记）。

- 预览站页面：https://nanbanqiu-preview.pages.dev/materials.html（手机能看，能存大图）
- 怎么做新海报 / 球局推广图：**读 `.claude/skills/nanbanqiu-poster/SKILL.md`**（开头有导航表：设计总纲、风格库、诗人打球系列、球局推广图、角色；不用通读本目录的代码）
- **找任何出过的图**（含没登记的高清散图）：桌面「海报图库」或 `python3 marketing/library/library.py find 词`（`library/README.md`）
- 常用：`python3 marketing/build.py --list` 看已有的；`--only 21` 只画一张；`--check` 核对一致性
- 高清 PNG（1620×2025）不进仓库：`build.py --hires <文件夹>`；**所有者选定 / 发布过的高清版**存成 WebP 放 `hires/`（有对比表），头像在 `avatar/`

## 哪种图走哪个流程（各自独立，别混用）

| 要出的图 | 流程（skill） | 工具 / 入口 |
|---|---|---|
| 单张宣传海报（4:5，朋友圈、小红书单图、系列海报、二维码海报、实屏功能图） | `nanbanqiu-poster` | `posters/pNN_*.py` + `build.py` |
| **信息图卡片组**（小红书多张 3:4 干货卡：攻略、手册） | `nanbanqiu-info-cards` | `cards/make.py` + 内容 YAML，见 `信息图卡片流程.md` |
| 每日球局海报（黑板报） | `nanbanqiu-daily-digest` | `digest/` |
| 真实地图当主视觉、公共球场纸地图 | `nanbanqiu-map-poster` | `mapkit.py`；墙 / 透视场景见 `wallmap/` |
| 水墨山水海报、官方 logo / 落款 | 账号 skill `nanbanqiu-ink-poster-and-brand-assets` | `brand/`、`资源索引.md` |
| App 界面效果图（给所有者挑方案） | 账号 skill `nanbanqiu-design-canvas-preview-craft` | 设计画布 |
| App 空状态、报错、通知的图标和文案 | `nanbanqiu-empty-state-ux` | `icons/` |
