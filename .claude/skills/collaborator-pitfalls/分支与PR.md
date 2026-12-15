# 协作者踩坑清单 · 分支与PR（按需读；入口见 SKILL.md）

## 十二、叠加 PR 被 squash 后的残枝（11-20，#443/#451/#453→#456；#358→#357）
- 叠加链里后一个 PR 被 squash 合并，前面的分支就成了「内容已在 main、历史不在」的残枝：再 sync_main 只会冲突，还可能把已被否掉的取向倒灌回来。**接手旧 PR 先做三步**：`git rev-list --count origin/main..origin/<分支>` 看领先数 → `git merge-tree --write-tree origin/main origin/<分支>` 看合进去净改多少 → 只剩几行就挑出自己的那个提交到新分支重放，或直接关并留说明。
- 超长单行源码（`src/shared/side/*.js`）冲突：取 main 版本 + 脚本重放分支的小改动，别手解冲突标记；重放后必须 `node tools/lint.mjs`（漏一行会少个 `}`，lint 报 scopeManager 空）。
- **11-20 #475/#478/#485 补充**：① 命令链 `A && B; pr_say …` 里 A 失败后面照跑，交接 / 留言必须放在提交推送成功之后（`sed` 模式含 `#` 时别用 `#` 作分隔符，改 python）；② 图糊先查 `phSrc` 取哪一档（列表卡片曾取 `t` 480 档拉大，改成取原图档）；③ 用旧开关验新功能会把已下线 UI 带回来（`NBQ_SB_FILLS_ON` 带回二级话题），验收前先确认开关范围，价值不明就先问所有者再做；④ main 一动 workflow / gate，放宽无效，`sync_main` 后 tests 必须重跑；叠加 PR 冲突取「两边都留」，再 build + lint + 跑相关单测；⑤ 拖动类交互换位只挪 DOM（`insertBefore`），草稿等松手再存。
- 前台「草稿」判断要覆盖所有存放处（`text` / 旧图 `pics` / 真上传 `ups`），丢弃统一走 `phDrop`（#462）。沙盒全量 run_all 会被代理拦超时：只跑相关套件 + 交 CI；并行跑偶发 e2e_admin_ops / sb_login 失败，单独重跑再判（浏览器测单跑 `node -r ./tests/lib/preload.js tests/frontend/x.js`（缺 `-r` 会报 `pg.settle is not a function`；`run_all.mjs <名>` 会跑全套，沙盒里超时），单元 `node tests/unit/x.mjs $PWD`，先 `node tools/build.mjs`）。
- **按字面读约束、卡住前先查数**（11-20，#480）：「在制品 ≤3」只算非草稿 PR（当时为 0），误读成 5 个草稿差点把两行修复挂 24h；本地存储草稿恢复（#472）要注意：服务器若将来清孤儿图，保留时长须 ≥ 草稿窗口 24h，恢复时要重校签名地址（二期）。
- 列表图 srcset / 懒加载（#488/#489/#490，11-20）：①**懒加载前先有过期地址恢复**：签名地址只有 15–30 分钟，`poll` 不刷新已有帖子的图片地址，页面久放后懒加载 / 重画 / 开详情会 410，恢复 = 图出错 → 读 `/posts/:id` 新地址 → 换 `src`/`srcset`（`phFix`，同条 2 分钟一次）；②`sizes` 只写 CSS 宽（浏览器自己乘 DPR）、**宁宽勿窄**，测试断言「渲染宽 ≤ 声明宽」，`w` 描述符 = 变体真实宽（长边 960 / 1600，不放大，缺宽高不出 srcset）；③「前 N 张不懒加载」按带图卡片计数，列表是按热度排序的；④测试造帖子的时间用 `Date.now()`（`NOW` 常量是 10-14，帖子会被当过期不画）；⑤`gh issue comment` 走 GraphQL 会 403，用 `gh api repos/…/issues/N/comments -F body=@文件`；⑥改完先做变异自检（临时去掉改动，新测试必须红）。⑦叠加 PR 链（A←B←C）上游被压缩合并后下游必冲突：`git merge origin/main`，冲突文件取 main 版再重放自己的小改动；⑧场边阴影种类有预算（design_tokens），新阴影用 `var(--gs)`；⑨列表多请求 `b` 小图，410 断言只数 `-t`/`-f`。
- 发布页图片交互（#475/#478，11-20）：`<img>` 默认可拖，会打断 pointer 排序，要 `draggable="false"`；新增 CSS 圆角会撞「场边 radii 预算」，用已有值（12px）；话题建议整块受 `NBQ_SB_FILLS_ON` 管，测试里发布页自带话题，浏览器测要先清话题才看得到建议块；`pr_state ready` 只认分支所属会话，被拦就 `git checkout -B <分支> origin/<分支>` 再重跑。

## 十三、串着合 PR / 接手别人分支 / 先查现状（11-20，#499/#500/#503，#501/#502）
- **动手前先查「主线上是不是已经有了」**：#372 二期清单里的①乐观图块（#450）、③草稿带顺序（#475 `pgEnd`）主线早有，差点重复做；先 grep 现状，只补缺的（测试 / 边界），省一个 PR。
- **解冲突别用「替换第一个匹配」的脚本**（12-09 #1123：`=======` 先匹配到 `schema.sql` 第 1 行注释横线，CI 库测试全红）：合 main 先 `bash tools/sync_main.sh`，它解不了的逐处 Edit；`precommit.sh` 0b 项会拦残留标记和「删掉两边都有的行」。
- **同改一个文件的 PR 要串行**：先合一个，另一个 `bash tools/sync_main.sh`；冲突手解时两边都留（`0070` / `side_real.js` 两个并列测试块、同一行的 `sz` / `lazy` 参数取并集）；推完 CI 重跑约 5 分钟，别在对话里等，`ci_wait.sh` 一次。
- **草稿 PR 不跑 `tests`**：`pr_merge --check` 报「tests 还没有运行记录」多半是草稿；真机通过后才 `pr_state.sh <号> ready`。
- **较大风险 PR 卡在真机时先缩范围**（11-25，#716/#723）：真机勾选只有所有者能勾，别替勾；能拆就把「接口 / 纯展示」和「登录账号」分开合（接口只加不改、成功页按钮样式 = 小修小补，自助合并）。产品上「同意约定」放在**第一次申请 / 发局**（意图时刻），不放注册页（注册已够长）。注册页里再开弹层（`UF_OPEN`）会顶掉填了一半的资料，要就地展开。`land_pr` 报 tests-fast 无记录，直接 `pr_merge.sh <号>` 会自动触发并等待。命令里别写裸 `cat > 文件`（卡在 stdin）。
- **勾 PR 描述里的真机项**（所有者在对话里说「真机通过」后）：`gh api repos/MoonIronStar/nanbanqiu/pulls/<号> --jq .body | sed 's/- \[ \] 前台改动：真机/- [x] 前台改动：真机/'` 写临时文件，再 `gh api -X PATCH … -F body=@文件`。
- **本地单跑测试**：`node -r ./tests/lib/preload.js tests/frontend/side_real.js`（要 `./`，否则缺 `pg.settle`）；全量 `node tests/run_all.mjs --changed=origin/main` 超 10 分钟会转后台，等通知再推。**全量里偶发红先单跑**：`node tests/run_all.mjs --grep=<测试名>`（`--only` 是按套件名，写测试名会跑 0 项还报「全部通过」）；单跑过 + CI 绿 = 并发偶发，同一个测试第二次再出才开提案（#504：`e2e_admin_ops`、`sb_login` 各一次，没开）。
- **行尾 `//` 注释会吞掉同一行后面的代码**：#504 里 `pg.on('pageerror')` 被吞，「全程没有页面报错」成空测试；写完用 `node --check` 之外，凡改「监听 / 断言」顺手把它故意弄坏一次看测试会不会红。
- **交接说「未开 PR」不等于没开**：先 `list_pull_requests head=<分支>`（#504 其实已有草稿 #506）；PR 描述门禁：较大风险的 PR 必须有「刷新后还在」「换设备登录还在」两项，纯动效写「不涉及用户数据」并勾上，别硬造真机步骤。
- **GitHub 工具别混用**：关 PR 用 `update_pull_request`，`issue_write update` 会覆盖**整个正文**（#504 误覆盖，靠正文右上角「Last edited by ▾」→ 最早一版找回；粘贴会带 `[+]` / `[/+]` diff 标记，要清掉）。动手前先 `get` 一次看它是 Issue 还是 PR；改正文前先把原文存到临时文件。
- **动效 PR 必须出真实截图**：`overflow:hidden` 的 flex 子项被压扁、浅色主题下暖白不可见，计时和读代码都发现不了（见 `docs/design/列表入场编排.md` §七）。
- **接到交接文档先对一遍 main 再动手**（11-21，#369 PR-D2）：交接写「PR-C 待做」其实早已合；写「删演示代码」实际牵连 App 演示模式、`PIC` 还渲染真照片；正式站开关默认值（如 `SB_PHOTO_POST`）是上线决定，没有所有者确认不替改——先在 Issue 开「提案」写默认方案，别空开分支。

## 十四、叠在未合并 PR 上的本地分支（11-29，#900 → #905）
- **别让它跟踪父分支**：从 `origin/<父分支>` 切出时用 `git checkout --no-track -b <名> origin/<父分支>`（已经跟踪了就 `git branch --unset-upstream <名>`），否则 `status` 报的是对父分支的领先 / 落后，`git pull` 会把父分支后续提交并进来。
- **交接写死分叉点**：命令写成 `git rebase --onto origin/main <分叉提交号> <分支>`，父 PR 之后再加提交也照样成立；没推送就注明「唯一副本在哪台机器」。
- **父 PR 复核改了写法，叠加分支的同类入口跟着查**：先补用例证实，红了再按同样写法改（#900 复核后链接入口改为先收弹层，推送入口待验）。
- **说「要等某个 PR」之前看它实际改了哪些文件**（`gh api repos/MoonIronStar/nanbanqiu/pulls/<号>/files --jq '.[].filename'`）：不重叠的项先做（12-10 #1230 期间另几项照常开了 PR）。
- **做闸门 / 钩子（12-05 #1037；12-14 #1387）**：① worktree 里 `.git` 是文件，git 目录用 `git rev-parse --git-dir`；② macOS Bash 3.2 + UTF-8 下 `$变量` 紧挨中文要写 `${变量}`；`tests/unit/shell_unicode_variables` 扫描所有已跟踪 `.sh` 防回归；③ 钩子里的告警要有“假命令只认正确参数”的单测（`gh api"…` 少空格，提醒两周多从未生效）；④ 要求“本地全绿”前先在各人电脑上实跑一遍：Mac 缺 PostgreSQL 时 `frontend/e2e_*` 必红，盖不了戳。

## 十五、文档 / 技能 PR 的落地小坑（12-08，#1115 撞 #1118）
- **开工前查有没有人刚改同一批文件**：`git fetch && git log --oneline -5 origin/main -- <文件>` + 开着的 PR 标题。并行会话 30 分钟内各做了一份同名原型模板，后合的冲突；处理：`git merge origin/main -X theirs` 以先合的为准，只补对方没有的那一栏，PR 标题改成「接 #号」。
- **`land_pr.sh` 三个前置**：① 要在 PR 自己的分支上跑（不在就 `git checkout -B <分支> origin/<分支>`）；② 工作区要干净，别人留下的未提交改动只按路径暂存 `git stash push -u -- <路径>`，合完回 main `git stash pop`，不顺手提交；③ 改了技能 / 经验的 PR 描述要 @ 所有者或共同所有者一句话说明并勾风险类别（模板 `.github/pull_request_template.md`），否则转 Ready 被拦。
- **自助合并被权限分类器拒**：第一次拒了就停下，一行说清要做什么、给可复制命令；所有者在对话里明确说「你来做 / 授权」后再跑同一条，别换写法绕。

## 十六、带迁移的 PR 落地一次走完（12-09，#1123 / #1124 / #1127）
- **所有者要做的一次问齐**：正式库迁移批准 + 无前台 PR 的真机两项（「刷新后还在 / 换设备还在」AI 不能自己勾，分类器会拦；描述里先写「无前台，以 `tests/pg/*` 读回替代，请所有者认可」，未勾）。两件放同一个问题里，省一个回合。
- **批准后先实查再 land**：`gh api repos/MoonIronStar/nanbanqiu/actions/runs/<id> --jq .status` 是 `waiting` = 批准没生效；迁移跑完自动 db-parity。之后**分支再改 `schema.sql`（含合 main）就要补跑核对**：`gh workflow run db-parity.yml --ref main -f confirm=production`，不用重跑迁移。
- **合 main 用 `sync_main.sh`**，别手写替换去冲突标记（误删到别处，CI 白红一轮；`precommit.sh` 0b 已拦，#1127）。
- **Mac 本机 `--changed` 不可能全绿**（基点有红、缺 Playwright）：纯函数 / 钩子 / 库 PR 直接 `NBQ_UNTESTED="原因" bash tools/land_pr.sh <号>`，别先白跑 10 分钟补测。
- **新 shared 脚本**要同时进 `src/pwa.list` 和 `src/web.list`（build 报「没写进 list」）；**改钩子 / 技能的 PR** 描述第一行就 @ 人（否则转 Ready 被拦）。
- **跨会话草稿别放 /tmp**：重启即丢；放 `~/Documents/nbq-drafts/` 或直接推草稿分支。

## 十七、开关后面的前台入口与本机浏览器测试（12-09，#1135）
- **开关关着 = 页面零差异**：新入口（顶栏标签、列表行）开关开 + 登录时才**插进 DOM**，不要写死在页面里再 `hidden`——老测试数「顶栏正好 3 个」（`web_me` / `web_side` / `site`）会红，白等一轮 CI（约 35 分钟）。
- **本机没装 Playwright 也能跑浏览器测试**：`NBQ_CHROMIUM="/Applications/Google Chrome.app/Contents/MacOS/Google Chrome" node tests/run_all.mjs --changed=origin/main --skip=visual`；改了顶栏 / 页签 / 公共层先跑再推，别直接 `NBQ_UNTESTED` 交给 CI。
- **新前台功能的登记一次补齐**（静态检查会逐个拦）：`pend_verbs.json`（新 nbqWrite，max 跟着调）· `actions.json`（新 data-a）· `inputs.json`（新输入框；模板 id 进「无id输入」）· `release_contract.json`（开关 + `nbq_ff_*` 存储键）· 后台 `RSW_FF` 加 `off_*` · `run_all.mjs` 加测试 · CSS 注释别写 `#数字`（被当颜色）· 日期用 `cwDayStart` 不直接 `getFullYear`。

## 十八、转 Ready / 合并一次过的清单（12-10，#992 P1 / #1194 走了三轮）
- **先写描述再 `land_pr`**：模板的「入口清单」「风险类别」两项不全会直接拦；只读 / 开关关的 PR 写 `入口清单：无（理由）`，勾「小修小补」。描述改用 `gh pr edit <号> --body-file`（文件放 scratchpad）。
- **先 `bash tools/sync_main.sh` 再 `land_pr`**：落后 main 会让补测白跑；同步后补测要重来。
- **本机补测红先分类**：`club_search` / `wx_share` 类 300s 超时 = 环境；其余红（如 `kb_native`）先**单跑**（`run_all --only=frontend --grep=名`），单跑绿就带 `NBQ_UNTESTED="原因"` 交 CI。
- **`land_pr` 一律后台跑**（常 >10 分钟）；Mac 没有 `timeout` 命令。查 PR 状态只用 `pr_state.sh <号> status`（钩子会拦 gh 的 GraphQL 子命令，命令文本里带这几个词也会被拦）。
- **CSS / JS 注释里别写 `#992`**：`design_tokens` 把 3 位十六进制当新颜色，种类超预算。只给 PWA 用的样式放 `src/pwa/style/`，放 `shared/` 会被「两端都用到」静态检查拦。
- **提交被拦会留下已暂存内容**：修好后重新 `git add` 再提交。

## 十九、纯文档 / 记忆类小改的最短路径（12-10，#1204 走了 4 轮才合）
- **共同所有者 + 只改 `.md`（无钩子 / 技能规则变更）= 小修，直接推 main**，不开分支不开 PR：`git worktree add --detach ../wt-doc origin/main` → 改 → `node tools/lint.mjs` → 提交 → `git push origin HEAD:main`（pre-push 对只改文档的 diff 不跑浏览器测试）→ `git worktree remove ../wt-doc`。主检出目录常有别的会话未提交的改动，别在那里切分支。
- **必须走 PR 时**（协作者、或改了技能 / 钩子）：用 `bash tools/new_branch.sh <名>`（在干净检出里），别手写 `git worktree add -b … origin/main`——后者默认跟踪 main，`git push` 被 `pre_push` 拦；补救 `git push -u origin 名:名`。
- **PR 描述一次写对**：开 PR 前先抄 `.github/pull_request_template.md` 全部小节，改了技能 / 钩子 / ADR 的第一行写 `@MDD1102 一句话说改了什么、为什么`；先 `node tools/pr_body_check.mjs <号>` 自查再 `land_pr.sh`，不要靠 land 的红叉一条条试（#1204 因此多两轮）。
- **只读核对类请求（「更新到第几版了吗」）**先查本机目录 + Issue 最后三条评论 + `git log origin/main`，一次说清；旧 `docs/*` 分支多半已 squash 合并，不要拿它们的 diff 当「未合并内容」。

## 二十、接手别的会话的草稿 PR 一路合完（12-10，#1201 → #1199 → #1200）
- **顺序固定**：`sync_main.sh` → `run_all --changed=origin/main` → `pr_state.sh <号> ready` → `land_pr.sh`（后台）。先转 Ready 会因「没有测试戳」被拒，白跑一轮。
- **`sync_main.sh` 之后别紧接着 `&&` 跑 `land_pr.sh`**：刚推完时 GitHub 的 PR 头还是旧提交，报「本地 HEAD 不是 PR 头」；隔几秒重跑即过（12-10 #992 合并）。
- **合一批开关后的 PR 前先整体试合一次**：游离 HEAD 合入全部分支，和 main 各构建一份，开关关时手机 + 网页整页截图逐字节比，一次查出冲突和漏到关开关页面的改动（12-10 #1235–#1242）。
- **一批小 PR 共用一个测试文件时，各自把断言插在自己功能段旁边**，别都插在末尾总断言前：后合的必冲突（12-10 #1235–#1242 六个 PR 都插在 `pwa_me.js` 同一处；已冲突的两边都保留）。
- **提交钩子红且像与本次无关**：先在干净的 `origin/main` 上跑同一项确认归属；main 本来红就先修 main 再 `sync_main.sh`，不用 `--no-verify` 带过（12-10 `design_tokens`，#1233 修）。
- **PR 分支还检出在别的工作树**：本地另起名字跟踪它能推送，但 `pr_state.sh` 只认同名分支。交接已明确把 PR 交给你、且那个工作树是干净的 → 进那个目录 `git pull --ff-only` 后跑。
- **单项「失败 · 退出码 null」且单跑秒过**（本次 `static/xss_static`，单跑 0.4s、上限 60s）= 本机负载造成的超时，整批重跑一次即可，不用查代码。
- **同一项浏览器测试偶发红，先单跑 3 次、在超时处打印页面状态，别按「负载」整批重跑**（一轮约 1 小时）。12-10 `venue_add_real`：先当并发超时重跑了几轮，实际是验证码框的 `oninput` 在弹层打开 350ms 后才挂、测试填早了；填之前 `waitForFunction(() => document.querySelector('#otp')?.oninput)`。
- **同一开关、同一页的几行小修合成一个 PR**：本机每个 PR 要各跑一轮 30–60 分钟测试，前一个合了后一个还要解冲突重测；六个 PR 光落地就要大半天（12-10 #1235–#1242）。「一个 PR 一件事」的「件」按「同一页的点查修复」算，不按每一行。
- **视觉基准类交接**别信「已核对」：打开图看版面本身（按钮位置、等高），基准必须晚于它依赖的界面 PR。
- **交接写「勾掉 X」前确认 Issue 里真有复选框**；没有就写「发收尾评论列出完成项」。
- **发评论的正文较长或含命令名**：写进文件用 `gh api … -F body=@文件`，避免钩子按命令文本误拦。

## 二十一、PR 停在「等所有者回答」时被另一个会话接手（12-11，#1251）
- **先查 PR 归哪个会话**（`list_sessions` 看 `prNumber`）。它停在提问框上时，发给它的消息要排队到提问框答完才处理：别指望转话能推动它；所有者说「你来接手」就进它的工作树做，在 PR 评论写明已接手，并告诉所有者那个提问框不用再答。
- **合完查描述里的「依赖 PR」是否还开着**：它的改动常随本 PR 一起进了 main。`git merge-tree --write-tree origin/main origin/<分支>` 的输出等于 `git rev-parse origin/main^{tree}` = 已全部包含，可以关。
- **较大风险 PR 描述删掉模板的「合并前」两项真机行，到合并当口才被拦**（同类多次，见本技能 `日常.md`）：开 PR 时就带上，请所有者真机看时把两项一起问掉。

## 二十二、同改一个页面的几个小 PR 在慢机器上串着落地（12-11，#1290 → #1292 → #1293，2 核云机）
- **时间账**：前台改动 `--changed` ≈ 287 项、45–60 分钟一次。下一个分支把上一个**合进来再跑**（上一个快进合并后树不变，戳还有效）；上一个等 CI 时跑下一个的本地测试（CI 在远端，不抢 CPU）。两套 `run_all` 别同时跑。
- **测试跑完后别再合 main**：树一变戳作废、整套重跑；只多不重叠的文件时 `land_pr` 自己会放过。
- **`land_pr` 缺戳会在里面补跑整套**：后台时限给足（云会话默认 30 分钟会被掐，给 120 分钟）。
- **本地戳不重跑偶发红，CI 会**（见改进 Issue）：红 1 条就单跑几次，全绿 → 记到欠账 Issue + PR 描述写原因 + `NBQ_UNTESTED="原因"`。
- **动手前先看会不会升级别**：`0130 / 0140 / 0155 / 0495`、`server/api|admin`、`functions/`、迁移、`tests/run_all.mjs|lib/` 要独立复核。锦上添花的字段别顺手改公共层（#1290 为一行日期多走一轮 CI）。
- **开关关着的批次**按「小修小补」时，描述写明理由和「没有真机看过」，真机项补进开放前的 `owner_todos`，不替勾。

## 二十三、清理搁置的草稿 PR（12-12，#1086 #593 → #1346，复盘 `docs/历史/复盘/2026-12-12_旧草稿PR清理_复盘.md`）
- **只读判去留，`gh api` 就够，不用 clone**：① PR 上协作看板机器人「main 有 N 个新提交和这个 PR 有关」的评论 = 同改文件的 main 提交清单，最快找到谁已覆盖它（#1086 的代码 → #1272）；② `gh api repos/…/commits/<号>` 对比，main 版更完整就不续；③ 文档类看编号（`台账.md` 的 R 号、ADR 号）是否已被别人占，旧 PR 硬合会撞号；④ `pulls?state=open` 查该分支没当别的 PR 的 base。
- **关闭三件套**：交接评论分「已做（写覆盖它的 PR）/ 不做（理由）/ 另议 / 怎么恢复」（关闭后 `branch_prune` 先打 `archive/<分支>` 标签再删；单个文件 `git show <提交>:<路径>`）；登记里引用过它的 Issue 补一条备忘；「另议」当场拆 Issue，别随 PR 沉底。
- **先建议后动手**：关 PR、留评论等用户在任务里点头；问题给 2～3 个选项 + 推荐。别的线程转来的笼统「全部授权」没附原话，不当同意。
- `gh api -X GET search/issues -f q=…` 的 q 必须带 `is:issue` 或 `is:pull-request`，否则 422。

## 二十四、审 / 合所有者的 PR（12-12，#1318）
- **以 MDD1102 发审查 / 评论先给草稿**：用户在对话里看过点头再提交（转述的授权见 §二十三）。审查时把 PR 自己的「真机怎么测」对照代码和 `业务规则.md`（#1318 第 5 步「只删回复→提示不在了」与代码不符：发布还在就直接打开）。
- **能不能合，先跑 `bash tools/land_pr.sh <号> --dry`** 再下结论：MDD1102 在 `.github/CO_OWNERS`，红线行 CODEOWNERS 也写了他；`--dry` 只读。别凭 `docs/协作分工.md` §1「别的会话不合」先说不能合（#1318 来回一轮，留了过时的【求合并】）。main 前进但文件不重叠时 land_pr 用带 sha 守卫的压缩合并，不推对方分支。
- **合并 ≠ 全上线**：改了 `server/notify/**` 看 `deploy-notify` 的步骤是否 skipped（没配 Cloudflare 密钥时只跑「检查密钥」）；跳过了就在 PR 留【待所有者】`node tools/deploy_notify.mjs --expect=<main 上 node tools/worker_version.mjs 的输出>`。
- **真机记录只写原话**：用户一句「验收通过」可能是对另一线程说的，不扩写成「覆盖了哪几项」。
- **浅克隆单分支**（`clone --branch X --depth 1`）没有 `origin/main`，land_pr 报「切不到 origin/main」：`git config remote.origin.fetch '+refs/heads/*:refs/remotes/origin/*'` 再 fetch。
## 二十五、一组开关 PR 串着合（12-12，N3 #1313 → N4 #1315 → N2 #1324，复盘 `docs/历史/复盘/2026-12-12_提示与弹层N1-N4推进_复盘.md`）
- **上游压缩合并后下游并 main**：先 `git diff --stat <上游 PR 头> origin/main -- <冲突文件>` 为空（main 上就是上游头），再对冲突文件 `git checkout --ours`；中央名单（熄灭清单、flags、flag_meta、storage_known）两边各加一项的逐项保留两边，再 build + lint + `release_safety`。改基线：`gh api -X PATCH repos/…/pulls/<号> -f base=main`。
- **同轮真机、同改中央名单的小开关合成一个 PR**：分开就每层重跑一轮云端代跑（约 37 分钟）；真机过一个合一个，别攒。
- **真机通过不改正式站默认**：协作者真机待办只写看什么；正式站开不开另登记 who=owner 一条。
- **提示 / 通知类开关转正式站前要环境矩阵记录**（12-12 #1356：细条转正式默认 #1251 时只在桌面 App 看过）：`真机清单.md` §5d 四种环境各一句结果，写进那条 who=owner 待办或贴在 PR，所有者拍板时一起看；缺哪种就写「没看」，不替补。

## 二十六、替所有者的 PR 做独立复核（12-12，#1317 → #1350，复盘 `docs/历史/复盘/2026-12-12_所有者PR独立复核_复盘.md`）
- **先读 PR 上所有者会话写的复核要求原话**，再 `bash tools/land_pr.sh <号> --dry` 看缺哪几项；复核结论里写清「合并前还差什么、谁做」（同步 main、合并归分支所属会话，复核会话不推对方分支、不代合）。
- **实测优先**：在 `git worktree add /tmp/r<号> origin/<分支>` 里改坏输入做变异（该红的红没红、该拦的拦没拦）；读 CI 原始日志找「第一次失败的项（只重跑这些一次）」，偶发也写进结论；`merge --no-commit --no-ff origin/main` 试合后 `--abort`，确认同步无冲突。
- **发法**：`pr_say.sh <号> "独立复核：通过" <头7位> "看了什么 / 结论 / 风险与建议 / 合并前 / 回退"`，发完 `--dry` 应显示「已有通过 <7位>」。不挡合并的建议当场拆 Issue，别只留在评论里。
- **沿用会断**：复核后 main 也改了 PR 的文件（常见是 `台账.md`），同步后 `review_carry` 不沿用，要在新头补「独立复核：通过 <新7位>，相对 <旧7位> 只多合并 main」（先核 PR 的代码文件逐字节不变）。代码 PR 别顺手改台账类热文件。
- **复核线程收不到 PR 事件**（动态只发给一个会话，订阅会失败）：由派活的频道在新头出现时叫醒它补那句。

## 二十七、做到一半被叫停，交给别人接（12-12，W2 #1329 → #1344）
- **开工先开草稿 PR 再写代码**：W2 写完测试和实现还没开 PR 就被所有者叫停，只能存补丁转交；先开草稿的话，接手方直接从 PR 接。
- **补丁从分叉点取**：`git diff $(git merge-base HEAD origin/main)`（没提交的新文件先 `git add -N`）。对 `origin/main` 取会把 main 上别人的新提交反着带进补丁（W2 第一次取成 6 个文件、删了别人 54 行）。
- **补丁贴进接手 Issue 正文**：写明基底提交号、`git apply --check` 过没过、先红后绿的数字（旧代码几项红、补丁后几项绿）、剩哪几步。W2 这样交，接手方 15 分钟就合并了，没有回头问。
- 接手方照常重跑先红后绿和 `run_all --changed`，别直接信补丁作者的数字。

## 二十八、云会话给浏览器测试拿「先红」证据（12-13，#1350 → #1364 #1366）
- **变异提交 + 回退提交一起推**：变异提交单独代跑 `gh api -X POST repos/<仓库>/actions/workflows/local-tests.yml/dispatches -f ref=main -f 'inputs[sha]=<变异完整提交号>'`，头提交照常 `ci_wait.sh --local <PR号>`，两个并行约 10 分钟。PR 描述写两次运行链接和数字（#1364：变异 305 过 / 2 红，红的恰是两条新断言；头提交全绿）。压缩合并后变异不进 main。
- **头提交代跑会把改过的浏览器测试跑两遍**（`input_visible` 约 2 × 369s），`ci_wait --local` 默认 540s 先到点退出 3：再调一次接着等，不是失败。**云会话落地带浏览器测试的 PR（#1480，12-15）：别在沙箱本机跑 `land_pr` / `run_all`（34 分钟没跑完，被杀）；直接 `ci_wait.sh --local <PR号>` 云端代跑，别给它套 `timeout 500`（自己杀掉自己），草稿 PR 的 tests skipped 不算通过；同一 PR 开工前先 `list_sessions` 看有没有别的会话也在 land，先发消息分工，免得两边重复跑。**
- **一个 Issue 里互不相干的几项拆两个分支并行**：第二个用 `git worktree add /tmp/wt<名> origin/main -b <分支>`，不切主目录；两个 `land_pr` 各自后台跑，main 前进但文件不重叠时不用重跑。
- **被打断后先实查再续**：会话重启会杀后台 `land_pr`；接着做前先看 PR `merged`、头提交和最新评论（#1317 是别的会话凭 PR 上的「交接」留言接着合并的）。
