# 87 擦网了，先举手
SPEC = dict(seed=87, layers=[
    ('night_net', {}), ('net_cord_ball', {}), ('racket_raised', {}),
    ('caption', dict(text='对不起，下一分认真打。', x=850, y=1170, size=24, ls=2, op=.85)),
    ('tag', dict(text='NET CORD')),
    ('headline', dict(lines=['擦网了，', '先举手。'], y=290, size=66, colors=('#F7EBD6', '#C6EA3D'), ls=3, lh=82)),
    ('wordmark', dict(cy=1268, color='#F7EBD6', sub=False, op=.95)),
    ('grain', dict(op=.18)),
])
