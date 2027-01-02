---
name: nanbanqiu-info-cards
description: 做南伴球小红书「信息图卡片组」（一期多张 3:4 干货卡：攻略、手册、清单，如澳网现场非官方手册）时使用：只改内容 YAML，一条命令出总览、高清和自查。单张海报、每日球局、地图海报、水墨海报不用这个，各有各的 skill（见 marketing/README.md 的表）。
---

# 信息图卡片组

1. 读 `marketing/信息图卡片流程.md`（一页：步骤、版式、HAN 说过的、教训、省 token）。够用就不读别的。
2. 块的写法读 `marketing/cards/README.md`；复制 `marketing/cards/content/` 里最像的一期改字。
3. 命令：
```bash
bash marketing/cards/get_fonts.sh                      # 新会话先装字体（云端会话重启就没）
python3 marketing/cards/make.py <内容.yaml>             # 低清 + 0_总览.jpg + 自查
python3 marketing/cards/make.py <内容.yaml> --only 3    # 只重出一张
python3 marketing/cards/make.py <内容.yaml> --hires     # 定稿：2160×2880
```
4. 看图只读 `低清预览/0_总览.jpg`；自查有「错」先改内容再看图。
5. 不改模板代码，除非新版式用了第二次（收成 `blocks.py` 的块）；同一种错第二次出现，加进 `make.py` 的 `check`。
