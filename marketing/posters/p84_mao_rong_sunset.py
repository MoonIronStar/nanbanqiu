from render import compose
META = dict(
    id=84, slug='mao-rong-sunset', title='打完球，看会儿天', lines=['打完球，', '看会儿天。'],
    style=['插画', '角色', '意境', '暖色'], tone='暖色', demo=False,
    concept='36 号范式：角色放进有光的场景。傍晚的草坡上，小毛和小绒牵着手一起看日落；渐变天空 + 光芒 + 三层平涂山丘，立体球 + 黑色细线手脚',
    use='傍晚场 / 打完球的小红书配图；小毛小绒首张场景海报',
)

SPEC = dict(seed=84, layers=[
    dict(a='sunset_hills', id='scene'),
    dict(a='tag', text='SUNSET · MELBOURNE', color='#0B3B2A', rule='#0B3B2A', op=.8, weight=700),
    dict(a='headline', y=330, size=104, colors=['#0B3B2A', '#C2410C'], ls=4),
    dict(a='hand_pair', gy='@scene.ground'),
    dict(a='sunset_front'),
    dict(a='wordmark', cy=1272, color='#F3E6CC', sub=False, op=.95),
    dict(a='grain', op=.16, light=True),
])


def svg(spec=None):
    return compose(spec or SPEC, META)
