from render import compose
META = dict(
    id=87, slug='net-cord', title='擦网了，先举手', lines=['擦网了，', '先举手。'],
    style=['写实光影', '幽默', '地域梗'], tone='深色', demo=False,
    concept='夜场灯下，球擦着网带翻了过去；球场另一头，一只球拍已经举起来致歉。网球人的默契：赢了这分，先说对不起',
    use='礼貌小常识的会心一笑；新手友好 / 球场默契',
)

SPEC = dict(seed=87, layers=[
    dict(a='night_court'),
    dict(a='trail', d='M120 560 Q300 440 470 600'),
    dict(a='trail', d='M610 680 Q700 700 760 790'),
    dict(a='shadow', cx=545, cy=758, rx=95, ry=14, op=.4),
    dict(a='ball', bid='n', cx=540, cy=668, r=78, rot=-40),
    dict(a='racket', x=850, y=1030, rot=18),
    dict(a='note', text='对不起，下一分认真打。', x=850, y=1170, size=24, ls=2, op=.85),
    dict(a='tag', text='NET CORD'),
    dict(a='headline', y=290, size=66, colors=['#F7EBD6', '#C6EA3D'], ls=3, lh=82),
    dict(a='wordmark', cy=1268, color='#F7EBD6'),
    dict(a='grain', op=.18),
])


def svg(spec=None):
    return compose(spec or SPEC, META)
