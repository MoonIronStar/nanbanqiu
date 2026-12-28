# 每日球局海报 · 原型 v2（ADR 0018 待定）

**首选查看入口**：预览站「宣传物料 → 专题」：本分支 https://claude-amazing-edison-fgroiv.nanbanqiu-preview.pages.dev/materials ，合并进 main 后在 https://nanbanqiu-preview.pages.dev/materials （三个专题：每日球局推广图 D01–D28 = 站内 2001–2028 · 总览 S01–S12 = 2029–2040 · 过程稿 P001–P125 = 2041–2165；所有者不用另开权限）。

**看样稿**：`样稿/编号.md`（D01–D28、S01–S12，含出图命令和评价）· 在线画廊 https://claude.ai/artifact/6zvyM1W2M33dcDLhTAWRBu

用**演示数据**画的样稿（小红书 3:4，1080×1440，2 倍渲染），只给所有者看效果，**还没接数据库、定时任务和后台**。

| 文件 | 内容 |
|---|---|
| `timetable.py` | 明日时刻表，**HTML/CSS 排版**（换行、截断、对齐交给浏览器），`dark` / `light` 两套主题 |
| `chalk.py` | **时刻表「黑板」版**：「明天，有体育课。」——球局表写成黑板上的课程表（第一节…、午休、晚自习），右上角老师写的日期天气和「值日：南伴球」；空位是黄绿粉笔圈、已有人是涂满的白圈；粉笔颗粒用 SVG 滤镜，黑板有擦痕和上节课残影（15·30·40、Deuce），底部金属粉笔槽。字体霞鹜文楷（OFL），`DIGEST_FONTS` 指向 lxgw-wenkai-webfont 解压目录 |
| **模板系统** | 黑板报 = **皮肤（每周一换）× 创意（每天轮换）**。皮肤在 `chalkframe.SKINS`：赶集 fair · 春日 meadow · 夜场 night · 花园 garden · 线描 doodle · 国风 guofeng，各自定板色、边框、顶部 / 底部 / 两侧装饰、标题字效（排线 / 多色 / 霓虹 / 空心 / 朱红金边）、信息框样式；装饰只放顶部、底部、四角和边框内侧，标 `class="art"`。创意在 `chalk4.py`：roll / notes / seats。`chalkframe.pick(日期)` → (皮肤, 创意)：皮肤按 ISO 周轮换，创意按星期。出图写法 `chalk4:创意@皮肤`，如 `chalk4:notes@night` |
| `bigboard.py` | 放大版黑板内容（anime / angle 共用）：上方标题区，下方点名册整宽、字号放大，手机上好读 |
| `angle.py` | **「斜角」版（聚焦黑板）**：只留后墙、标语、挂钟、黑板——前墙轻转 9°（`ROT`），黑板约 1000×1070 占画面主体，内容用 `bigboard.py`（标题一行、点名册整宽、字号放大）；马卡龙青绿墙 |
| `anime.py` | **「动画」版（聚焦黑板）**：暖色墙、「好好打球 天天向上」+ 挂钟、木框大黑板（`bigboard.py` 内容）、右上角白窗帘；去掉地板、课桌椅、储物柜等无关元素 |
| `cinema.py` | **「电影镜头」版（按所有者给的教室参考）**：标语 + 挂钟（4:50）；粗实木框黑板（线脚、木粉笔槽、擦痕、粉笔灰）；竖条木墙裙，挂钩上一个书包露出拍头；一束很淡、虚边的窗光斜扫过墙；画面底部是清晰的木课桌桌面。字幕「放学别走，球场见。」 |
| **教室墙场景**（`+wall`） | 黑板缩到 0.86 倍挂在教室墙中间（0.86：最小 14 号字缩放后仍 ≥ 12 号，Chromium 中文最小字号会把更小的字撑大而压行）。上方红字标语卡片 + 挂钟（指针 = 明天第一局时间），下方仿「轻声细语是一种素养」的彩色墙贴 + 书架。标语 / 墙贴每周轮换（`SLOGANS` 13 句、`STICKERS` 5 组，见 `样稿/教室墙-标语库.jpg`；卡片按字数自动缩放、以挂钟为中心对称），`+wall0` 等可指定第几句。例：`chalk4:roll@fair+wall0` |
| `chalkframe.py` · `chalk4.py` | **立式小黑板三版（最新推荐）**，共用挂板底子（原木框、彩旗、粉笔槽）：`chalk4:roll`「还有谁没到？」点名册（「到」字笔迹各不相同、举手、晚场叫「放学别走」）· `chalk4:notes`「传纸条。」（磁铁吸在黑板上的真纸条：去吗？□去 □当然去）· `chalk4:seats`「这里有人吗？」（讲台 + 座位表，有人的桌上放着书包，空座是黄绿虚线） |
| `chalk3.py` | **黑板报「挂板」版（最新）**：墙上挂一块带原木框和粉笔槽的墨绿黑板，顶部粉笔三角彩旗；大标题「体育课。」白描边 + 黄绿排线填色；右上彩色粉笔画的球拍和网球（排线上色、高光、速度线、星星）；下半「明日课表」框分上午 / 下午两栏，日期像标签嵌在框线上 |
| `chalkbase.py` · `chalk2.py` | **黑板报另外四版**（共用黑板底子）：`chalk2:quiz` 应用题（问：你去哪一局？解：…答：我去第 __ 局）· `chalk2:roll` 点名册（「到」和等你喊到的空格）· `chalk2:count` 倒计时（距明天第一局开打还有 N 小时）· `chalk2:tactic` 战术板（先报名，再上网。球场上 ①→⑧ 压向网前） |
| `invite.py` | **时刻表「邀请函」版（最新推荐）**：借鉴发布会邀请函的做法——一个有材质的主角（多彩光泽缎带一笔绕成的网球，带入场尾巴）+ 大留白 + 居中短句「一拍即合。」；`spring` 亮白底缎带（SVG 高光滤镜做出管状光泽）· `dusk` 黄昏山水 + 霓虹光圈 + 水面倒影 |
| `rally.py` | **时刻表「Rally」版（多巴胺 / 运动感）**：一条斜线像挥拍把画面劈开——上半深绿夜场、下半满版荧光黄绿；超粗前倾的空位数、穿过斜线的网球和速度线；唯一爆点色（热红 #E8381A，在黄绿上对比度 3.0，只用于大号数字）只给「还缺几位」 |
| `editorial.py` | **时刻表编辑排版版（推荐）**：减法——不用卡片、色块、标签、图标，只靠字号、字重、留白和细线；`noir` 纯黑 + 侧光大网球，荧光黄绿只给空位数；`atelier` 象牙纸 + 衬线大数字，一颗小网球当「13」的句号 |
| `dayline.py` | **时刻表「一天」版**（推荐做封面）：背景是明天从清晨到夜里的天色，卡片沿时间轴排开（日出 / 太阳 / 月亮），空位画成小网球，空位数用超大数字，一颗球带轨迹飞入 |
| `treasure.py` · `base_melb.json` · `build_base.py` | 明日寻宝图（SVG，PR 4）：真实墨尔本底图（海岸线 / 菲利普港湾 / 雅拉河 / CBD 格网 / 郊区细纹 / 等深线，`build_base.py` 一次生成、出图不联网）+ 球场钉（聚合、标签 8 向避让、离群球场贴边箭头、>40 局按区聚合）+ 最热闹处手绘圈；两套皮肤 `treasure:paper / night`（D29、D30，所有者定为默认；D31 球场地已否决；9 个备选方向在 `proto/README.md`，待深化）；单测 `treasure_test.py` |
| `join.py` | 怎么加入（固定页，每期最后一张）：三步、水平怎么看、小提示 |
| `common.py` | 尺寸、日期、二维码、期号 / 天气 / 上一期成局（演示值）、水平叫法、测宽 |
| `render.py` | 出图 + 自动检查（任何一项不过，退出码非 0） |
| 输出 | 每张出 `名字.jpg`（1080×1440）和 `名字-上传1440.jpg`（1440×1920，小红书上传用）|
| `样稿/` | 出好的图；`信息流对比.jpg` 是缩到小红书双列信息流大小（约 540 宽）的并排对比 |

**环境**：`bash marketing/digest/setup.sh`（只装缺的）。**流程与口味**：技能 `nanbanqiu-daily-digest`。**看效果只读** 输出目录的 `_看全部.jpg` 或 `*-看.jpg`（原图很大，钩子会拒绝）。改了检查后跑 `python3 marketing/digest/selftest.py`。

出图：`python3 marketing/digest/render.py [angle anime cinema chalk4:roll chalk4:notes chalk4:seats chalk3 chalk chalk2:quiz chalk2:roll chalk2:count chalk2:tactic invite:spring invite:dusk rally editorial:noir editorial:atelier dayline timetable:dark timetable:light treasure join]`（输出到 `$DIGEST_OUT`，默认 `/tmp/digest_out`）

**自动检查**：① 文字出界 / 互相压住（按真实笔画上下沿算，HTML 和 SVG 都查）/ 被省略号截断 / 内容溢出有边框的框（如点名册）/ 被插画压住（标 `class="art"` 的图形；HTML 和 SVG 文字都查，按真实墨迹算；`data-fx` 是有意叠在正文上的光晕 / 影子层，不查） ② 自动出图的版式（发小红书）不许有二维码、球局码、网址、搜索引导（所有者 12-28） ③ 数字核对两层：页面上排出的文字里逐字有「13 个空位」「8 局在找人」等；标题里的空位数按它在页面上的位置截出来做 OCR，读出来必须**完全等于**数据（已验证：把期望改成 31 会报错）。

**依赖**（新增的要随 ADR 0018 一起批）：Playwright（Python）+ Noto CJK（同 `build.py`）；新：`segno`（画二维码）、`zxing-cpp`（解码校验）、Tesseract + chi_sim（OCR）、Inter 字体（数字，OFL 开源）、霞鹜文楷（黑板版手写字，OFL 开源，npm `lxgw-wenkai-webfont`）。

**待定 / 示意**：水平叫法（新手 / 进阶 / 中级 / 中高 / 高手 的 UTR 分档）是提议；天气、期号、「上一期成了几局」是演示值；底图海岸线是手描近似，正式版从 OpenStreetMap 简化生成。

## 正式出图（ADR 0018 PR 3）
`python3 marketing/digest/daily.py fixtures/*.json`：快照（`digest_snapshot` 的 JSON）→ 按局数选版式（1–3 `featured.py` 精选 · 4–10 `timetable.py`；≥11 寻宝图，0 局不出图）→ `render.py` 全套检查。`--test` 测版式边界。`DIGEST_SNAPSHOT=文件` 时模板用真数据（隐藏示意标 / 天气 / 期号）；球场名按真实字宽截断加「…」。fixtures：normal8 · few1 · few3 · longname · allnight · allnewbie · many41（41 局，按区聚合）· outlier12（含吉朗，贴边箭头）。寻宝图单测：`python3 marketing/digest/treasure_test.py`。
