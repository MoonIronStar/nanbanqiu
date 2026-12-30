# marketing/cards：信息图卡片组出图工具（小红书多张 3:4）

内容文件（YAML）+ 模板 → 一条命令出整期。不用浏览器，只要 Python 3.9+、Pillow、pyyaml、字体。流程和规矩见 `marketing/信息图卡片流程.md`。

```bash
bash marketing/cards/get_fonts.sh                               # 一次：思源黑体 SC + Inter
python3 marketing/cards/make.py marketing/cards/content/ao-guide-2.yaml           # 低清 + 0_总览.jpg + 自查
python3 marketing/cards/make.py <内容> --only 3,5 | --hires | --check | --out 目录
```
输出默认：云端 `/mnt/project-files/info-cards/<内容名>/`，Mac `~/Desktop/南伴球信息图卡片/<内容名>/`。

**出新一期**：复制 `content/ao-guide-2.yaml` 改字。每张是 `type: cover` 或 `kicker + title + blocks + tip`。

| 块 | 写法 | 用途 |
|---|---|---|
| `rows` | `[日期, 星期, 中文, 英文, hi]` | 日程，hi 高亮 |
| `tiles` | `[[标签, 大字], …]` | 价格 / 数字，2–3 个 |
| `bullets` | `[短句, …]` | 小球列表 |
| `numbered` / `items` / `cards` | `[[小标题, 说明], …]` | 编号 / 不编号 / 底卡 |
| `big` | `{text, sub}` | 大日期 / 大数字 |
| `names` | `[名字, …]` | 两列名单 |
| `label` / `note` / `gap` | 字 / 字 / 像素 | 绿色小标题 / 一段小字 / 空行 |
| `custom` | `文件.py:函数` | 模板画不了的特殊页（文件放内容旁边） |

**自查**（自动，有「错」退出码 1）：字号 < 20、出界或离边 < 40、字压字、内容压到小贴士、内页缺来源行、`unofficial` 封面缺「非官方」、末张缺「以官网为准」、字太多、营销腔、`checked` 超 3 天。
加新块：在 `blocks.py` 写 `b_名字(画布, 值, y, 上下文) → 新 y`，自动登记。同一种错第二次出现，加进 `make.py` 的 `check`。
