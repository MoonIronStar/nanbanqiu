# 84 打完球，看会儿天（对照 posters/p84_mao_rong_sunset.py）
SPEC = dict(seed=84, layers=[
    ('sunset_hill', {}),
    ('tag', dict(text='SUNSET · MELBOURNE', color='#0B3B2A', rule='#0B3B2A', op=.8, weight=700)),
    ('headline', dict(lines=['打完球，', '看会儿天。'], y=330, size=104, colors=('#0B3B2A', '#C2410C'), ls=4)),
    ('mao_rong_pair', {}),
    ('sunset_foreground', {}),
    ('wordmark', dict(cy=1272, color='#F3E6CC', sub=False, op=.95)),
    ('grain', dict(op=.16, light=True)),
])
VARIANTS = {'小绒靠近': {3: dict(xr=680)}, '标题放大': {2: dict(size=116)}}
