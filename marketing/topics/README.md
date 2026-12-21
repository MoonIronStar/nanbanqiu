# 专题设计（materials.html 的「专题」tab）

成套的设计图（如「每日球局总结」「黑板报」）放这里，一个专题一个文件夹：

```
marketing/topics/<专题名>/topic.json
marketing/topics/<专题名>/xx.webp   （png / jpg 也行）
```

`topic.json`：`{"title":"专题名","desc":"一句话","items":[{"f":"xx.webp","title":"图名","lines":"图上文案","concept":"画面说明","use":"用途","demo":false}]}`

`xhs-*` 目录是小红书推广稿，每项多 `code`（编号）、`status`、`note`、`source`，用 `python3 marketing/promo.py add …` 登记，规则见 `../资源索引.md` 第五节。

推送后预览站「专题」tab 自动出现，专题名即筛选标签；编号从 2001 起，链接 `materials.html#2001` 可直达。


## 找别的会话的成果（从 poster SKILL.md 搬来，11-27）
被「移到当前会话下」的子会话在 `list_sessions` 里不显示、`cshk_` 链接打不开，翻会话列表很费 token；直接让用户说**分支名**，再 `git fetch` + `git ls-tree` 取图（不合并无共同历史的分支，只取文件）。专题 tab 见 `marketing/topics/README.md`。
