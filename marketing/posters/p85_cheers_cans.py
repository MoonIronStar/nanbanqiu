from render import compose
META = dict(
    id=85, slug='cheers-cans', title='输的请', lines=['打完球，', '输的请。'],
    style=['写实光影', '幽默', '暖色'], tone='深色', demo=False,
    concept='两只球罐在暮色里碰杯，碰出一点火花；底下一行小字：其实谁请都行',
    use='打完球的朋友圈 / 小红书配图；约球之后的那点温暖',
)

SPEC = dict(seed=85, layers=[
    dict(a='night_glow', id='scene'),
    dict(a='can', i=1, x=310, y=1050, ang=15),
    dict(a='can', i=2, x=770, y=1050, ang=-15),
    dict(a='sparks', at=[540, 640], rays=[[-1.9, 90], [-1.45, 120], [-1.0, 90], [-2.3, 60], [-.7, 60]]),
    dict(a='tag', text='AFTER THE MATCH'),
    dict(a='headline', y=290, size=66, colors=['#F7EBD6', '#C6EA3D'], ls=3, lh=82),
    dict(a='note', text='（其实谁请都行。）', x=540, y=1178),
    dict(a='wordmark', cy=1268, color='#F7EBD6'),
    dict(a='grain', op=.18),
])

VARIANTS = {'暖红暮色': {'scene': dict(top='#4A1D28', mid='#8A3B35', bot='#2A0E14')}, '深夜蓝': {'scene': dict(top='#10243F', mid='#1E4A6B', bot='#08131F')}}


def svg(spec=None):
    return compose(spec or SPEC, META)
