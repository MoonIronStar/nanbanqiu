# 85 输的请
SPEC = dict(seed=85, layers=[
    ('dusk_green_glow', {}), ('can_pair', {}),
    ('tag', dict(text='AFTER THE MATCH')),
    ('headline', dict(lines=['打完球，', '输的请。'], y=290, size=66, colors=('#F7EBD6', '#C6EA3D'), ls=3, lh=82)),
    ('caption', dict(text='（其实谁请都行。）')),
    ('wordmark', dict(cy=1268, color='#F7EBD6', sub=False, op=.95)),
    ('grain', dict(op=.18)),
])
VARIANTS = {'罐更斜': {1: dict(a=22)}, '罐靠拢': {1: dict(xs=(350, 730))}}
