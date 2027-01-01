// #52：接口返回字段的登记表。两处共用：tests/pg/xss_fields.mjs 拿真接口的返回和它两边对齐；tests/frontend/xss.js 按它投毒。
//   接口新增字段时二选一：用户 / 运营能写的文字 → text（'接口字段': '前台里的字段名'，前台字段会自动进投毒清单）；编号、时间、数字、开关、固定取值 → safe。
//   这套对照抓不到两种（#1977 复核），登记时自己核对：① 前台字段名填错、但指到另一个已有的名字（两边只对键和字段名，不分对象）；
//   ② 新增文字字段在造数据里是空值又记成 safe → 加文字列时在 tests/pg/xss_fields.mjs 造数据处塞 XM。
const OBJECTS = {
  top: { safe: 'registered user venues games anon game participants profiles invites player profile notifications blocks buddies incoming outgoing prefs feels impressions noshows appeals optouts badges rackets reports threads messages' },
  user: { text: { nickname: 'name', last_initial: 'last', wechat_id: 'wechat' }, safe: 'id member_no utr utr_estimated avatar_kind avatar_animal avatar_color card_theme created_at seal_roll invite_from mail_set mail_prefs gender pact_accepted_at installed a2hs club_ids played hosted kudos level stats' },
  stats: { safe: 'played hosted night early surfaces clubs top_venue_id partner mates streak kudos noshow noshow_recent late level' },   // 游戏化 P0b：只给本人的成就数字
  a2hs: { safe: 'confirmed dismiss_count passive_count' },
  venues: { text: { name: 'name', short_name: 'short', suburb: 'suburb', booking_url: 'booking_url' }, safe: 'id surfaces courts lights indoor aliases lat lng' },
  aliases: { text: { t: 't' }, safe: 'k' },
  game: { text: { host_nickname: 'host_nickname', venue_name: 'venue_name', short_name: 'short_name', note: 'note' }, safe: 'id share_code host_id host_utr venue_id starts_at duration_min game_type capacity utr_min utr_max status tags visibility filled join_mode city postponed_at original_start time_set_at approved_count pending_count spots_left' },
  participants: { text: { message: 'message', decline_note: 'note' }, safe: 'game_id user_id role status created_at approved_at left_at eta_min decline_reason change_ack' },
  card: { text: { nickname: 'name', last_initial: 'last' }, safe: 'id member_no utr utr_estimated avatar_kind avatar_animal avatar_color seal_roll card_theme card_venue_id played hosted kudos level gone rackets' },
  rackets: { text: { brand: 'brand', series: 'series', other_text: 'other_text', other_brand_text: 'other_brand_text', nickname: 'nickname' }, safe: 'slot catalog_id brand_id series_id' },
  invites: { text: { venue_name: 'name', counter_venue_name: 'name', note: 'note', decline_note: 'noNote' }, safe: 'id from_user to_user starts_at ends_at venue_id game_type status counter_starts_at counter_ends_at counter_venue_id countered_at game_id created_at expires_at responded_at decline_reason' },
  notifications: { text: { sb_post_body: 'pb', sb_reply_body: 'rb' }, safe: 'id kind game_id invite_id actor_id read_at created_at sb_post_id sb_reply_id sb_count social_no sb_scene sb_photos sb_gone ao_players' },
  ao_players: { text: { n: 'n' }, safe: 'k s' },   // 看球（E4）：关注球员有比赛；n = 球员名（运营写的赛程文字），前台存在通知的 aop 里
  blocks: { safe: 'user_id created_at' },
  incoming: { safe: 'id from_user created_at expires_at' },
  outgoing: { safe: 'id to_user created_at expires_at' },
  prefs: { safe: 'target_id pref game_id updated_at reason mute_dm' },   // reason 是原因代码（level / uncomfortable …），不是用户写的字
  feels: { safe: 'game_id feel closed_at' },
  impressions: { safe: 'game_id to_id kinds' },
  noshows: { safe: 'game_id target_id' },
  appeals: { safe: 'game_id reason status created_at' },
  badges: { safe: 'code earned_at seen_at' },
  reports: { safe: 'target_type target_id reason created_at' },
  threads: { text: { last_body: 'text' }, safe: 'id kind game_id other_id last_at last_sender unread' },
  messages: { text: { body: 'text' }, safe: 'id sender_id created_at sys_kind sys_user' },
};
// 接口字段在前台的名字：xss.js 要求每个都真的投到过（演示数据里没有的，在 xss.js 里补一条假数据）
const FRONT = [...new Set(Object.values(OBJECTS).flatMap(o => Object.values(o.text || {})))];
// 另外照旧投毒：只在演示数据里有的前台字段名；an = 场边通知里回复人的昵称
const KEYS = [...new Set([...FRONT, 'body', 'decline_note', 'reason_note', 'counter_venue_name', 'msg', 'detail', 'an'])];

// 逐个调用的 GET 接口（:game / :thread / :user / :venue / :no 由测试换成造好的数据）
const COVERED = {
  'GET /api/me': ['/api/me'], 'GET /api/venues': ['/api/venues'], 'GET /api/games': ['/api/games', 'anon /api/games'], 'GET /api/game': ['/api/game?code=Xm01'],
  'GET /api/games/mine': ['/api/games/mine'], 'GET /api/invites': ['/api/invites'], 'GET /api/profiles': ['/api/profiles?ids=:user'], 'GET /api/profile': ['/api/profile?id=:user'],
  'GET /api/players/:id': ['/api/players/:user'], 'GET /api/players/no/:no': ['/api/players/no/:no'], 'GET /api/notifications': ['/api/notifications'],
  'GET /api/blocks': ['/api/blocks'], 'GET /api/buddies': ['/api/buddies'], 'GET /api/me/after': ['/api/me/after'], 'GET /api/me/badges': ['/api/me/badges'], 'GET /api/me/rackets': ['/api/me/rackets'],
  'GET /api/reports/mine': ['/api/reports/mine'], 'GET /api/threads': ['/api/threads'], 'GET /api/threads/:id/messages': ['/api/threads/:thread/messages?sys=1'],
};
// 不在这张表里对照的 GET 接口和理由（xss.js 的投毒走不到这些模块；它们要投毒是另一件事）
const NOT_USER_TEXT = '只回状态 / 配置 / 版本号，不带用户写的文字', OTHER = m => m + '是独立模块，页面数据不在 xss.js 投毒的对象里，本表暂不覆盖（#52 遗留）';
const SKIPPED = {
  ...Object.fromEntries(['manifest', 'health', 'version', 'switches', 'push/key', 'me/utr', 'rackets/catalog', 'rackets/lib', 'sideline/photo/:uid/:name'].map(p => ['GET /api/' + p, NOT_USER_TEXT])),
  ...Object.fromEntries(['sideline/feed', 'sideline/mine', 'sideline/posts/:id', 'sideline/config'].map(p => ['GET /api/' + p, OTHER('场边')])),
  ...Object.fromEntries(['watch/content', 'watch/summary', 'watch/wall', 'watch/wall/head', 'watch/posts', 'watch/posts/:id'].map(p => ['GET /api/' + p, OTHER('看球')])),
  ...Object.fromEntries(['map/:layer', 'map/:layer/:no'].map(p => ['GET /api/' + p, OTHER('地图')])),
  ...Object.fromEntries(['social', 'social/:no', 'venues/:id/social'].map(p => ['GET /api/' + p, OTHER('社交夜')])),
  'GET /api/growth': OTHER('手帐'),
  'GET /api/names': '名单页只在真实模式 /b/<码> 渲染，xss.js 的演示数据投不到；名字 / 昵称 / 球场名的注入用例在 tests/frontend/names.js',
  'GET /api/board': '清单页只在真实模式 /b/<码> 渲染，xss.js 的演示数据投不到；昵称 / 球场名的注入用例在 tests/frontend/board.js',
  ...Object.fromEntries(['me/moments', 'me/kindness'].map(p => ['GET /api/' + p, OTHER('游戏化时刻')])),
  'GET /api/avail': '留个时间只在真实模式渲染，xss.js 的演示数据投不到；对方昵称 / 区名的注入用例在 tests/frontend/avail.js',
};
module.exports = { OBJECTS, FRONT, KEYS, COVERED, SKIPPED };
