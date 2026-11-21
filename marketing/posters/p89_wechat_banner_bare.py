from render import compose
META = dict(
    id=89, slug="wechat-banner-bare", title='南伴球头图（无底 logo）', lines=['南伴球', '墨尔本，找个球搭子。'],
    style=['排版', '极简'], tone='深色', demo=False, size='2.35:1',
    concept='88 的无底版：logo 去掉图标底板，只留双球直接融进画面；深绿暮色里，logo + 品牌名并排居中（微信列表里被裁成 1:1 基本完整），两侧各一颗球',
    use='微信公众号文章封面 / 头图；品牌露出，不讲具体功能',
)

SPEC = dict(seed=89, layers=[
    dict(a='wide_court', id='scene'),
    dict(a='ball', bid='l', cx=130, cy=300, r=64, rot=-30),
    dict(a='ball', bid='r', cx=950, cy=300, r=64, rot=20),
    dict(a='note', text='NANBANQIU · MELBOURNE', x=540, y=96, size=17, ls=9, op=.7, color='#C6EA3D'),
    dict(a='logo', x=286, y=122, size=156, bare=True),
    dict(a='headline', lines=['南伴球'], x=458, y=232, size=88, colors=['#F7EBD6'], ls=20),
    dict(a='note', text='墨尔本，找个球搭子。', x=540, y=316, size=30, ls=10, op=.9),
    dict(a='grain', op=.16),
])


def svg(spec=None):
    return compose(spec or SPEC, META)
