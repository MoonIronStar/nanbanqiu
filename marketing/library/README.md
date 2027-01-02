# 海报图库（本机）

任何生成过的海报，10 秒内找到。库在 `~/Pictures/南伴球海报库/`（不进 git），决定见 `docs/adr/0040`。

- **看**：双击桌面「海报图库」→ 搜字、编号、主题、日期 → 点图放大 →「在访达显示高清图」。
- **问 AI**：`python3 marketing/library/library.py find 网球墙`（词都要包含；`--reveal` 在访达显示，`--open` 打开）。
- **版本**：同一张的高清 / webp / 各版只显示最新的和定稿、已发布的；页面勾「旧版本」、命令加 `--all` 看全部。
- **标状态**：`python3 marketing/library/library.py mark 网球墙 定稿`（定稿 / 已发布 / 停用 / 草稿），记在 `库/标记.json`。
- **手机**：预览站物料页 `materials.html` 顶部可搜（只含进了仓库的图）。
- **扫描**：`python3 marketing/library/library.py scan`（扫 `~/Documents/` 下的 `nanbanqiu`、`nanbanqiu-wt-*`、`nbq-*`；首次约 6 分钟，之后约半分钟）。
- **装 / 更新**：`python3 marketing/library/library.py install`（仅 macOS；装桌面入口、编译文字识别。
  程序复制到 `库/.程序/`，钩子只跑这份副本，**改了代码要重装**）。
- **自动入库**：`.claude/settings.json` 的 Stop 钩子。每天第一次做全量扫描（捡漏），其余只补扫当前目录和 `nbq-drafts`
  （每个目录 10 分钟最多一次），记下会话号和同目录脚本；日志 `库/scan.log`。没装库的电脑上不做任何事。
  不用系统定时任务：后台任务没有读「文稿」的权限（12-30 实测 `Operation not permitted`）。
- **图上的字**：macOS 自带 Vision 识别，可直接按图上文案搜（首次约半小时）。

收哪些图：登记过的（`posters.json`、`topic.json`）全收；没登记的只收竖版 / 方图且短边 ≥ 600，
跳过素材、截图、过程稿、对比拼版目录；`docs/` 下只收 `小红书/`。漏了的图放进 `~/Documents/nbq-drafts/` 再扫一次。
只复制不移动、不删除；相同内容只存一份。
