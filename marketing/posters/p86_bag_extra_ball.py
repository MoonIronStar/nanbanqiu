from render import compose
META = dict(
    id=86, slug='bag-extra-ball', title='球包里的东西', lines=['球包里，总有一颗', '不是自己的球。'],
    style=['信息图', '幽默', '细节'], tone='深色', demo=False,
    concept='球包里的东西平铺俯拍：半瓶水、一只红袜子、用过一张的创可贴、一年没换的握把带，和一颗不知道谁的球',
    use='球友会心一笑的日常；球包系列',
)

SPEC = dict(seed=86, layers=[
    dict(a='flat_tray'),
    dict(a='shadow', cx=690, cy=640, rx=190, ry=26, op=.35),
    dict(a='bottle', x=200, y=720, rot=-8),
    dict(a='ball', bid='x', cx=700, cy=620, r=165, rot=-30),
    dict(a='sock', x=420, y=985, rot=14),
    dict(a='grip', x=720, y=1010),
    dict(a='plaster', x=930, y=850, rot=-24),
    dict(a='label', x=200, y=960, t='半瓶水', s='上周的'),
    dict(a='label', x=700, y=840, t='不知道谁的球', s='一直没还'),
    dict(a='label', x=420, y=1150, t='一只袜子', s='另一只在车上'),
    dict(a='label', x=720, y=1130, t='握把带', s='买来没缠'),
    dict(a='label', x=930, y=960, t='创可贴', s='用过一张'),
    dict(a='tag', text='IN THE BAG'),
    dict(a='headline', y=290, size=60, colors=['#F7EBD6', '#C6EA3D'], ls=3, lh=80),
    dict(a='wordmark', cy=1268, color='#F7EBD6'),
    dict(a='grain', op=.18),
])


def svg(spec=None):
    return compose(spec or SPEC, META)
