# 专题设计（materials.html 的「专题」tab）

成套的设计图（如「每日球局总结」「黑板报」）放这里，一个专题一个文件夹：

```
marketing/topics/<专题名>/topic.json
marketing/topics/<专题名>/xx.webp   （png / jpg 也行）
```

`topic.json`：`{"title":"专题名","desc":"一句话","items":[{"f":"xx.webp","title":"图名","lines":"图上文案","concept":"画面说明","use":"用途","demo":false}]}`

推送后预览站「专题」tab 自动出现，专题名即筛选标签；编号从 2001 起，链接 `materials.html#2001` 可直达。
