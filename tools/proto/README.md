# tools/proto：整页单文件原型的派生、自测、对照、截图

来源：「我的网球手帐」#992 v1–v67 和「一月看球」v1–v25。做法与取舍见技能 `.claude/skills/nanbanqiu-motion-delight/页面原型迭代.md`，复盘见 `docs/历史/复盘/2026-12-08_网球手帐原型v1-v67复盘.md`。
原型本身在本机 `docs/prototypes/`（`.git/info/exclude`，不进 git）；这里只放通用工具。不占 `tools/` 顶层脚本名额（ADR 0012），只两份脚本，新功能并进去，不再加文件。

| 文件 | 干什么 |
|---|---|
| `derive.py` | 从上一版派生新版：断言式替换、区间替换、换版本号与存储键、合并覆盖层、`node --check` 每段脚本、体积护栏 |
| `proto.mjs` | `test` 自测 / `diff` 两页逐元素比计算样式（或原型 vs 预览站点名对照）/ `--shots` 截图 + 自动拼图 / `montage` 拼任意图 |
| `example_scenario.mjs` | 场景清单样例（手帐 v66）：复制一份改选择器 |

## 一版的完整流程（命令）
```bash
# 1 派生：写 mkNN.py（十几行，放会话笔记目录），见 derive.py 开头注释
python3 mk67.py
# 2 合并过样式就先验零差异（旧版 vs 新版，同一份场景清单）
node tools/proto/proto.mjs diff 场景.mjs docs/prototypes/网球日志_v66_书写.html docs/prototypes/网球日志_v67_合并.html
# 3 自测 + 只截点名的几张 + 拼一张图
node tools/proto/proto.mjs test 场景.mjs docs/prototypes/网球日志_v67_合并.html --shots=<scratchpad>/shots
```
跑一遍 3 宽 × 3 场景约 4 分钟：放后台跑（`run_in_background`），别手写轮询；调试先 `--only=375#`。

## 场景清单（一份写好，三处用）
放 `docs/prototypes/{系列}/场景.mjs`（跟原型走，本机不进 git）：`proto.mjs test 页.html` / `diff 旧.html 新.html` 不给清单就用它；`derive.py` 的 `bump()` 会提示同步。
`export default { widths, hashes, viewport(w), settle, wait, timeout, banned, shots, props, check(p), async *states(p,{w,h,W,fail}) }`
- `states`：做完一串动作就 `yield '标签'`；跑器在每个标签处等 `wait` 再查 / 比 / 截。`fail(msg)` 记一条自定义问题。
- `test` 每个标签自动查：页面报错、横向溢出、`undefined/NaN/[object`、`banned` 正则、`props` 点名的性质、`check()` 返回的问题。
- `shots` 写 `'375# card pending'` 这种「宽 + hash + 空格 + 标签」，只截这几张，自动拼成 `拼图.jpg`。
- `props`（性质断言，点名才查；写成 `({w,h,label}) => ({…})` 可按宽度 / 状态开关）：
  `align: [['.hi', '#top .yr'], …]` 每组顶部 ±1px ｜ `oneSolid: true|选择器` 看得见的实心按钮最多一个 ｜ `contrast: true|4.5` 文字对比度（大字按 3）｜ `tap: true|选择器`、`tapMin: 44` 点击区 ｜ `noDigit: '.hi small'` ｜ `dupClass: true` 同条件下重复的选择器 ｜ `rawColor: true` `--变量` 以外的颜色字面量。后两条只查一次；同一条问题只报第一次出现。被遮罩 / 关着的弹层盖住的元素不算；有背景图 / 渐变的底色算不准，跳过对比度。
- `diff` 两页各开一个上下文同步走，`reducedMotion: reduce`；悬停、按下态比不到，要看图。

## 原型 vs 正式页（#1116 第 8 条，进正式代码时用）
`node tools/proto/proto.mjs diff 场景.mjs 原型.html https://<预览站>/…`：第二页可以是 URL（本地文件、`http://localhost`、预览站都行），两边走同一份场景清单。两页 DOM 不同，所以清单加：
- `compare: { 名: '选择器' | ['原型选择器', '正式页选择器'] }`：只比点名元素（第一个有尺寸的）的位置尺寸（差 > `tol` 像素，默认 2）和 `compareKeys`（默认颜色、底色、字号字重行高字距、圆角、内边距、上边框、阴影、透明度）。一边找不到也报。
- `known: [/正则/]`：命中的算已知项，打 `·` 不计数；0 处不同为过。
- `states(p, { side, remote })`：`side` 0 原型 / 1 正式页，入口不同（登录、hash、按钮）在这里分叉；正式页要登录就先在预览站登好测试号再跑。
- 没写 `compare` 而对面是 URL：照旧整页逐元素比，会提示。
- 2026-12-09 实测：v68 本地文件 vs 同一份经 `http://127.0.0.1` → 0 处不同；对面加 `.hi{letter-spacing:3px}` → 报 1 条；点名一个原型里没有的元素写进 `known` → 只记已知。

## 设计令牌（#1116 第 4 条）
- `p.tokens()`：把 `docs/design/前端风格.md` §1 令牌表（手机版列）注入成 `<style id="nbq-tokens">@layer tokens{:root{…}}</style>`，放在第一段 `<style>` 前。原型自己的同名变量照样生效（画面不变）；新样式直接写 `var(--g)`，进正式代码零换算。会列出原型自定、与令牌不同的同名变量（风格漂移）。重复调用只换内容。
- `p.save()` 比上一版新增的裸色值（`--变量` 和 `var()` 兜底以外的颜色字面量，正则同 `props.rawColor`）只警告不拦。`python3 tools/proto/derive.py colors 页.html` 看全页存量。
- 2026-12-09 实测：v68 → v69（`bump + tokens + save`）新增裸色值 0 条，`diff` 375 宽 56 个状态 0 处不同；v68 存量 41 处 / 31 种；故意加 `#123456` 和 `rgba()` 各一处 → 警告 2 条，`var(--x,#fff)` 不误报。漂移：`--dim` 原型 `#8C948F` ≠ 令牌 `#7F8882`。

## 验证记录
2026-12-08 在 v66 上实跑：`derive.py` 合并样式 40016 → 33441 字符、删失效选择器 33 个；`diff` 与 `test` 结果见 PR 描述。
