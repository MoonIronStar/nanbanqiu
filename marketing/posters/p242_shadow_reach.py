from lib import *
import footer
import people
from people import person

META = dict(
    id=242, slug='shadow-reach', title='影子够得着', lines=['一个人练，', '不如两个人打。'],
    style=['排版', '风景', '意境'], tone='亮色', demo=False,
    concept='傍晚的球场，太阳在右边很低。对面球友的影子被拉得很长，一直伸到这边球友的脚边；一颗荧光球正飞过球网。没有脸，没有口号，影子够得着，就是搭子。',
    use='小红书上线引导；南伴球「找搭子」的气质海报',
)

people.POSES['swing'] = dict(hip=(0, -160), neck=(-8, -282), head=(-10, -314), fk=(40, -80), ff=(70, 0), bk=(-34, -80), bf=(-60, -4),
                             fs=(4, -272), fe=(40, -300), fh=(70, -330), bs=(-14, -272), be=(-44, -240), bh=(-60, -210))
people.POSES['ready'] = dict(hip=(0, -140), neck=(6, -260), head=(8, -292), fk=(40, -70), ff=(56, 0), bk=(-34, -70), bf=(-52, 0),
                             fs=(14, -252), fe=(40, -210), fh=(60, -190), bs=(-4, -252), be=(20, -206), bh=(48, -192))


def svg():
    random.seed(242)
    HZ = 800
    SC = .6
    # 右边球友（脚在 880,1062），影子向左伸到左边球友脚边
    shadow = f'<g transform="translate(880 1062) matrix(1 0 3.3 .26 0 0)" opacity=".4" stroke="#0B3B2A" stroke-width="9" stroke-linejoin="round" filter="url(#bl6)">{person(0, 0, SC, "swing", flip=-1, skin=1, hair=0, top="#0B3B2A", bottom="#0B3B2A", shoe="#0B3B2A", racket_hand="fh", mono="#0B3B2A")}</g>'
    left = person(250, 1062, SC, "ready", flip=1, skin=0, hair=1, top="#FFF3DA", bottom="#2E4A7A", racket_hand="fh", hairstyle="cap")
    right = person(880, 1062, SC, "swing", flip=-1, skin=1, hair=0, top="#F7A04A", bottom="#2E3A34", racket_hand="fh")
    lines = ''.join(f'<path d="{d}" stroke="#F7EBD6" stroke-width="3" fill="none" opacity=".75"/>' for d in [
        'M150 920 L950 920', 'M60 1140 L1020 1140', 'M150 920 L60 1140', 'M950 920 L1020 1140',
        'M330 920 L300 1140', 'M750 920 L780 1140', 'M330 1030 L750 1030'])
    body = f'''
<defs>
<linearGradient id="sk242" x1="0" y1="0" x2="0" y2="1"><stop offset="0" stop-color="#F6EEDA"/><stop offset=".6" stop-color="#F8E3BD"/><stop offset="1" stop-color="#F6C99A"/></linearGradient>
<radialGradient id="sun242" cx=".5" cy=".5" r=".5"><stop offset="0" stop-color="#FFF6DC" stop-opacity="1"/><stop offset=".3" stop-color="#FFE3A8" stop-opacity=".7"/><stop offset="1" stop-color="#FFD48A" stop-opacity="0"/></radialGradient>
<linearGradient id="gr242" x1="0" y1="0" x2="0" y2="1"><stop offset="0" stop-color="#4DB27F"/><stop offset=".45" stop-color="#2F8A6E"/><stop offset="1" stop-color="#0B3B2A"/></linearGradient>
<linearGradient id="ct242" x1="0" y1="0" x2="0" y2="1"><stop offset="0" stop-color="#5CC08A"/><stop offset="1" stop-color="#2F8A6E"/></linearGradient>
<radialGradient id="wm242" cx="85%" cy="40%" r="75%"><stop offset="0" stop-color="#FFE2A0" stop-opacity=".5"/><stop offset="1" stop-color="#FFE2A0" stop-opacity="0"/></radialGradient></defs>
<rect width="{W}" height="{H}" fill="url(#sk242)"/>
<circle cx="900" cy="640" r="380" fill="url(#sun242)"/>
<circle cx="900" cy="660" r="62" fill="#FFF8E4"/>
<path d="M0 720 Q140 650 290 706 Q430 660 560 712 Q700 664 840 714 Q960 676 1080 706 V{HZ} H0Z" fill="#CFE3C2" opacity=".85"/>
<path d="M0 760 Q180 706 340 750 Q520 716 700 756 Q880 720 1080 752 V{HZ+10} H0Z" fill="#9BD0A8"/>
<rect y="{HZ}" width="{W}" height="{H-HZ}" fill="url(#gr242)"/>
<path d="M150 920 L950 920 L1020 1140 L60 1140 Z" fill="url(#ct242)"/>
{lines}
<path d="M540 920 L540 1140" stroke="#F7EBD6" stroke-width="3" opacity=".5"/>
<path d="M536 918 L546 918 L550 1128 L530 1128 Z" fill="#FFFFFF" opacity=".28"/><rect x="528" y="1062" width="24" height="5" fill="#FFFFFF" opacity=".9"/>
<path d="M538 918 V1128" stroke="#FFFFFF" stroke-width="3"/>
<path d="M150 920 L950 920 L1020 1140 L60 1140 Z" fill="url(#wm242)"/>
{shadow}
<ellipse cx="256" cy="1066" rx="60" ry="9" fill="#0B3B2A" opacity=".35"/>
{left}
{right}
<ellipse cx="540" cy="1112" rx="16" ry="4" fill="#0B3B2A" opacity=".35" filter="url(#bl6)"/>
<path d="M300 880 Q540 700 830 890" fill="none" stroke="#FFFFFF" stroke-width="3" stroke-dasharray="2 12" stroke-linecap="round" opacity=".7"/>
<circle cx="540" cy="796" r="46" fill="#FFF6C8" opacity=".38" filter="url(#bl14)"/>
{ball('b', 540, 790, 22, -24)}
{tag('MELBOURNE · 18:40', 84, 120, '#0B3B2A', '#176B4D', .6)}
<text x="84" y="250" font-family="{SERIF}" font-weight="900" font-size="84" fill="#0B3B2A" opacity=".5" letter-spacing="2">一个人练，</text>
<text x="84" y="356" font-family="{SERIF}" font-weight="900" font-size="84" fill="#0B3B2A" letter-spacing="2">不如两个人打。</text>
{sub('影子够得着，才叫搭子。' if False else '在墨尔本，找一个水平差不多的球搭子。', 86, 424, 24, '#0B3B2A', .68, 5)}
{footer.mark(1274, '#fff')}
{grain(.14, True)}'''
    return page(body)
