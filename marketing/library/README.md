# 海报图库（本机）

任何生成过的海报，10 秒内找到。库在 `~/Pictures/南伴球海报库/`（不进 git），决定见 `docs/adr/0040`。

- **看**：双击桌面「海报图库」→ 搜字、编号、主题、日期 → 点图放大 →「在访达显示高清图」。
- **问 AI**：`python3 marketing/library/library.py find 网球墙`（词都要包含；`--reveal` 在访达显示，`--open` 打开）。
- **扫描**：`python3 marketing/library/library.py scan`（扫 `~/Documents/` 下的 `nanbanqiu`、`nanbanqiu-wt-*`、`nbq-*`；首次约 6 分钟，之后约半分钟）。
- **装桌面入口**：`python3 marketing/library/library.py install`（仅 macOS）。

收哪些图：登记过的（`posters.json`、`topic.json`）全收；没登记的只收竖版 / 方图且短边 ≥ 600，
跳过素材、截图、过程稿、对比拼版目录；`docs/` 下只收 `小红书/`。漏了的图放进 `~/Documents/nbq-drafts/` 再扫一次。
只复制不移动、不删除；相同内容只存一份。
