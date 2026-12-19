/* ===== 首页引导条：显示规则（纯函数，不碰页面；tests/unit/intro_rules.mjs 在空沙盒里测）=====
 * 11-19 起：每天每端（pwa / web 各算一次）最多显示一次，所有人都看（含已登录、从主屏幕打开）；
 *   从分享 / 推送 / 球局链接进来这次不显示，也不占当天额度。
 *   on 开关 · force 测试用（网址带 ?intro=1，仅预览 / 本地，正式站无效）：无视当天额度、也不占额度 · deep 从分享 / 推送 / 球局链接进来 · surface 'pwa'|'web' · today 本机日期 · days 本机各端最后一次显示的日期
 *   hush 让位（12-19）：这次让给别的首页入口，不显示、不占额度（见下面 nbqIntroAoHush）
 *   audience 'all' 所有人｜'new' 只给新用户（本机第一次显示起 14 天内，或没有记录）；isNew 由 nbqIntroIsNew 算
 * 曝光够了要收窄：把 0502 里的 NBQ_INTRO_AUDIENCE 从 'all' 改成 'new' 即可（一行）。 */
const NBQ_INTRO_NEW_DAYS=14;
function nbqIntroDay(d){d=d||new Date();const p=n=>String(n).padStart(2,'0');return d.getFullYear()+'-'+p(d.getMonth()+1)+'-'+p(d.getDate())}
function nbqIntroIsNew(rec,now){return !rec||!rec.first||(now||Date.now())-rec.first<NBQ_INTRO_NEW_DAYS*864e5}
function nbqIntroDecide(c){c=c||{};const days=c.days||{};
  return c.on&&!c.hush&&!c.deep&&(c.surface==='pwa'||c.surface==='web')&&(c.force||days[c.surface]!==c.today)&&(c.audience!=='new'||c.isNew)?'show':'off'}
/* 澳网期间让位（12-19，NBQ_INTRO_AOHUSH_ON）：手机端首页顶部已有「一起看澳网」落球入口，两段动画同时出现太挤 →
 *   到 end（墨尔本日期，默认 AO_ENTRY_EV.end = 2027-01-31 决赛日）为止手机端不放引导条；从 end 第二天起自动恢复。
 *   只在看澳网入口真的会出现时让位（看球开关 aoOn 开着、手机端）；网页端入口是顶栏一个字按钮、没有动画，引导条照常。
 *   day / end 都是 'YYYY-MM-DD' 字符串，直接比大小。延期 = 改 0502 里传进来的 end（一行）；提前恢复 = 后台开 off_intro_aohush。 */
function nbqIntroAoHush(c){c=c||{};return !!(c.on&&c.aoOn&&c.surface==='pwa'&&c.day&&c.end&&c.day<=c.end)}
