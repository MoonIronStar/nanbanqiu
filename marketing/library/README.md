# 海报图库（本机）

任何生成过的海报，10 秒内找到。库在 `~/Pictures/南伴球海报库/`（不进 git），决定见 `docs/adr/0040`。

- **看**：双击桌面「海报图库」→ 搜字、编号、主题、日期 → 点图放大 →「在访达显示高清图」。
- **问 AI**：`python3 marketing/library/library.py find 网球墙`（词都要包含；`--reveal` 在访达显示，`--open` 打开）。
- **扫描**：`python3 marketing/library/library.py scan`（扫 `~/Documents/` 下的 `nanbanqiu`、`nanbanqiu-wt-*`、`nbq-*`；首次约 6 分钟，之后约半分钟）。
- **装 / 更新**：`python3 marketing/library/library.py install`（仅 macOS；装桌面入口、编译文字识别、排每日 9:30 扫描。
  程序复制到 `库/.程序/`，钩子和定时任务只跑这份副本，**改了代码要重装**；编译约 3 分钟）。
- **自动入库**：① `.claude/settings.json` 的 Stop 钩子（每个目录 10 分钟最多一次，后台补扫当前目录和 `nbq-drafts`，记下会话号、同目录脚本）；
  ② 每日扫描（`~/Library/LaunchAgents/app.nanbanqiu.posters.plist`，日志 `库/.程序/scan.log`）。没装库的电脑上两者都不做任何事。
  停用：`launchctl bootout gui/$(id -u) ~/Library/LaunchAgents/app.nanbanqiu.posters.plist`。
- **图上的字**：macOS 自带 Vision 识别，可直接按图上文案搜（首次约半小时）。

收哪些图：登记过的（`posters.json`、`topic.json`）全收；没登记的只收竖版 / 方图且短边 ≥ 600，
跳过素材、截图、过程稿、对比拼版目录；`docs/` 下只收 `小红书/`。漏了的图放进 `~/Documents/nbq-drafts/` 再扫一次。
只复制不移动、不删除；相同内容只存一份。
