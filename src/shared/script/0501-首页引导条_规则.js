/* ===== 首页引导条：显示规则（纯函数，不碰页面；tests/unit/intro_rules.mjs 在空沙盒里测）=====
 * 11-19 起：每天每端（pwa / web 各算一次）最多显示一次，所有人都看（含已登录、从主屏幕打开）；
 *   从分享 / 推送 / 球局链接进来这次不显示，也不占当天额度。
 *   on 开关 · force 测试用（网址带 ?intro=1，仅预览 / 本地，正式站无效）：无视当天额度、也不占额度 · deep 从分享 / 推送 / 球局链接进来 · surface 'pwa'|'web' · today 本机日期 · days 本机各端最后一次显示的日期
 *   audience 'all' 所有人｜'new' 只给新用户（本机第一次显示起 14 天内，或没有记录）；isNew 由 nbqIntroIsNew 算
 * 曝光够了要收窄：把 0502 里的 NBQ_INTRO_AUDIENCE 从 'all' 改成 'new' 即可（一行）。 */
const NBQ_INTRO_NEW_DAYS=14;
// 澳网期间暂停（12-22 所有者拍板）：到 NBQ_INTRO_RESUME_AT 之前引导条不显示，到点自动恢复（2027-02-01 00:00 墨尔本时间 = 01-31 13:00 UTC）。想改恢复时间只改这一个值。
// 只管「按环境默认开」；本机 nbq_ff_intro=1 仍可强制打开（预览 / 测试用），后台 off_intro 仍可远程熄灭。
const NBQ_INTRO_RESUME_AT=1801400400000;   // = Date.parse('2027-01-31T13:00:00Z')；写成数字，沙盒里没有 Date.parse 也能载入
function nbqIntroPaused(now){return (now||Date.now())<NBQ_INTRO_RESUME_AT}
function nbqIntroDay(d){d=d||new Date();const p=n=>String(n).padStart(2,'0');return d.getFullYear()+'-'+p(d.getMonth()+1)+'-'+p(d.getDate())}
function nbqIntroIsNew(rec,now){return !rec||!rec.first||(now||Date.now())-rec.first<NBQ_INTRO_NEW_DAYS*864e5}
function nbqIntroDecide(c){c=c||{};const days=c.days||{};
  return c.on&&!c.deep&&(c.surface==='pwa'||c.surface==='web')&&(c.force||days[c.surface]!==c.today)&&(c.audience!=='new'||c.isNew)?'show':'off'}
