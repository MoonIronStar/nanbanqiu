from render import compose
META = dict(
    id=88, slug='wechat-banner', title='南伴球头图', lines=['南伴球', '墨尔本，找个球搭子。'],
    style=['排版', '极简'], tone='深色', demo=False, size='2.35:1',
    concept='公众号头图 2.35:1：深绿暮色里，logo + 品牌名并排居中（微信列表里被裁成 1:1 基本完整），留白干净，只留一组品牌',
    use='微信公众号文章封面 / 头图；品牌露出，不讲具体功能',
)

SPEC = dict(seed=88, layers=[
    dict(a='wide_court', id='scene', ground=424),
    dict(a='note', text='NANBANQIU · MELBOURNE', x=540, y=58, size=17, ls=9, op=.7, color='#C6EA3D'),
    dict(a='logo', x=261, y=118, size=150),
    dict(a='headline', lines=['南伴球'], x=441, y=222, size=104, colors=['#F7EBD6'], ls=22),
    dict(a='note', text='墨尔本，找个球搭子。', x=540, y=356, size=32, ls=10, op=.9),
    dict(a='grain', op=.16),
])


def svg(spec=None):
    return compose(spec or SPEC, META)
