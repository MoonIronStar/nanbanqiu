from lib import *
from footer import mark  # 底部标准落款（元素库 T-02）
from assets.dusk import dusk_sky, ball_sunset, gulls, dusk_court, soft_net, net_posts  # 元素库 S-01…S-06

META = dict(
    id=29, slug='sunset-net', title='日落之前', lines=['日落之前，', '再打一局。'],
    style=['插画', '意境'], tone='暖色', demo=False,
    concept='落日是半沉的网球（带球缝），球网剪影横在前景，远处飞过几只鸟；黄昏的球场',
    use='傍晚约球、下班后打球的氛围图',
)


def svg():
    random.seed(29)
    body = f'''
{dusk_sky().svg}
{ball_sunset().svg}
{gulls().svg}
{dusk_court().svg}
{soft_net().svg}
{net_posts().svg}
{tag('BEFORE SUNSET', color='#F7EBD6')}
{headline(META['lines'], y=330, size=104, colors=(C['cream'], C['amber']), ls=4)}
{mark(1262, '#fff')}
{grain(.2)}'''
    return page(body)
