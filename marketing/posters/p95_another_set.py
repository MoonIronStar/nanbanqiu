from lib import *

META = dict(id=95, slug='another-set', title='天还没黑，再打一局吧', lines=['天还没黑，', '再打一局吧。'],
    style=['插画'], tone='暖色', demo=False,
    concept='夏天傍晚的长椅，冰饮料凝着水珠，旁边一颗球，天还亮着', use='生活瞬间系列（第二批，原型）')

def svg():
    random.seed(95)
    body = f'''
<defs><linearGradient id="g95" x1="0" y1="0" x2="0" y2="1"><stop offset="0" stop-color="#F2A65A"/><stop offset="1" stop-color="#7A3E2B"/></linearGradient></defs><rect width="{W}" height="{H}" fill="url(#g95)"/>
{tag('SUMMER, 7 PM')}
{headline(META['lines'], y=290, size=60, lh=80, colors=(C['cream'], C['lime']))}
<rect y="1000" width="{W}" height="210" fill="#176B4D"/><rect y="1000" width="{W}" height="14" fill="#F7EBD6" opacity=".8"/>
<rect x="150" y="840" width="520" height="30" fill="#5A3A28"/><rect x="170" y="870" width="24" height="130" fill="#3A2418"/><rect x="630" y="870" width="24" height="130" fill="#3A2418"/><rect x="150" y="760" width="520" height="22" fill="#5A3A28"/>
<path d="M740 800L760 1000H860L880 800Z" fill="#F7EBD6" opacity=".35" stroke="#F7EBD6" stroke-width="4"/>
<rect x="745" y="880" width="130" height="70" fill="#E8643C" opacity=".6"/><rect x="800" y="740" width="12" height="80" fill="#F7EBD6"/>
<g fill="#fff" opacity=".7"><circle cx="775" cy="860" r="5"/><circle cx="840" cy="900" r="6"/><circle cx="860" cy="840" r="4"/></g>
<ellipse cx="520" cy="1040" rx="80" ry="14" fill="#04120C" opacity=".4"/>{ball('g',520,990,50)}
<rect y="1210" width="{W}" height="140" fill="#04120C" opacity=".85"/>
{wordmark(1268, '#fff', sub=False)}
{grain(.14)}'''
    return page(body)
