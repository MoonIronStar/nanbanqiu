from lib import *
from social_concept import wrap, title, foot

META = dict(id=294, slug='social-gate', title='门里正好缺一个', lines=['门里，正好缺一个。'],
            style=['Club Social', '树篱门', '暖光'], tone='亮色', demo=False, size='3:4',
            concept='树篱里的白色拱门半开着，门里是被夕阳照亮的球场和三个人', use='Club Social 正式站开启后发')

ARCH = 'M300 1200V640C300 510 408 420 540 420S780 510 780 640V1200Z'


def leaves(n, seed):
    rnd = random.Random(seed); o = ''
    cols = ('#176B4D', '#1F7D58', '#2F8A6E', '#3FA474', '#135C41')
    for _ in range(n):
        x, y = rnd.uniform(-20, 1100), rnd.uniform(330, 1215)
        if 268 < x < 812 and y > 392 and (y > 640 or (x - 540) ** 2 + (y - 640) ** 2 < 272 ** 2): continue
        light = max(0, 1 - ((x - 80) ** 2 + (y - 340) ** 2) ** .5 / 1100)
        c = cols[min(4, max(0, int(rnd.random() * 3 + light * 2.4)))] if y < 1100 else '#135C41'
        o += f'<path d="M-17 0Q0 -12 17 0Q0 12 -17 0" fill="{c}" transform="translate({x:.0f} {y:.0f}) rotate({rnd.uniform(0, 360):.0f}) scale({rnd.uniform(.8, 1.35):.2f})"/>'
    return o


def figure(x, y, s, shirt):
    return (f'<g transform="translate({x} {y}) scale({s})"><path d="M0 0L150 26" stroke="#1F6B4E" stroke-width="16" stroke-linecap="round" opacity=".35"/>'
            f'<path d="M-10 -52L-16 0M10 -52L20 -2" stroke="#8A5A40" stroke-width="10" stroke-linecap="round"/><path d="M-22 -112Q0 -126 22 -112L18 -50H-18Z" fill="{shirt}"/>'
            f'<circle cy="-140" r="19" fill="#8A5A40"/><path d="M-19 -142Q0 -172 19 -142Z" fill="#3A2A22"/><path d="M20 -106L44 -76" stroke="#8A5A40" stroke-width="8" stroke-linecap="round"/><ellipse cx="56" cy="-60" rx="13" ry="20" transform="rotate(-38 56 -60)" fill="none" stroke="#FFF8E2" stroke-width="5"/></g>')


def svg():
    o = (f'<defs><clipPath id="door"><path d="{ARCH}"/></clipPath><linearGradient id="sk" x1="0" y1="0" x2="0" y2="1"><stop offset="0" stop-color="#FFD9A0"/><stop offset="1" stop-color="#FFF3D6"/></linearGradient>'
         '<linearGradient id="ct" x1="0" y1="0" x2="0" y2="1"><stop offset="0" stop-color="#8CCB7E"/><stop offset="1" stop-color="#3FA474"/></linearGradient></defs>')
    o += '<rect width="1080" height="1440" fill="#FBF3E2"/><path d="M0 372Q90 330 190 362T410 340Q540 318 660 344T900 356T1080 340V1215H0Z" fill="#176B4D"/>'
    o += leaves(2300, 294)
    # 门里的球场
    o += f'<g clip-path="url(#door)"><rect x="280" y="400" width="520" height="820" fill="url(#sk)"/><circle cx="650" cy="640" r="66" fill="#FFF9E8"/><circle cx="650" cy="640" r="120" fill="#FFF4D0" opacity=".45"/>'
    o += ''.join(f'<circle cx="{x}" cy="{y}" r="{r}" fill="#6CB58A"/>' for x, y, r in ((320, 752, 62), (392, 772, 46), (470, 784, 34), (712, 770, 54), (786, 742, 70)))
    o += '<rect x="280" y="790" width="520" height="430" fill="url(#ct)"/>'
    o += '<g stroke="#FFFDF2" stroke-width="5" fill="none"><path d="M392 826H688M236 1200L392 826M844 1200L688 826M338 1032H742M540 826V1032"/></g>'
    o += '<path d="M330 930H750" stroke="#FFFDF2" stroke-width="7"/><path d="M330 946H750M330 962H750" stroke="#FFFDF2" stroke-width="1.5" opacity=".6"/>' + ''.join(f'<path d="M{x} 930V970" stroke="#FFFDF2" stroke-width="1.5" opacity=".6"/>' for x in range(336, 750, 18))
    o += figure(486, 884, .66, '#F7F4EA') + figure(628, 884, .66, '#9AD0F0') + figure(668, 1052, 1.0, '#E8643C')
    o += '</g>'
    # 门框与半开的铁丝门
    o += f'<path d="{ARCH}" fill="none" stroke="#FFF8E6" stroke-width="18"/><path d="M308 1200V642C308 520 410 430 540 430" fill="none" stroke="#D9CFB4" stroke-width="4"/>'
    leaf = 'M300 640C314 578 340 535 380 500L430 540V1155L300 1200Z'
    o += f'<clipPath id="gl"><path d="{leaf}"/></clipPath><g clip-path="url(#gl)" stroke="#FFF8E6" stroke-width="2.2" opacity=".75">' + ''.join(f'<path d="M{150 + i * 34} 480l500 760M{650 + i * 34 - 250} 480l-500 760"/>' for i in range(-14, 22)) + '</g>'
    o += f'<path d="{leaf}" fill="none" stroke="#FFF8E6" stroke-width="11" stroke-linejoin="round"/><path d="M302 880L430 866" stroke="#FFF8E6" stroke-width="9"/><circle cx="414" cy="884" r="9" fill="#E8B04C"/>'
    # 门口的地面与滚到门外的球
    o += '<rect y="1200" width="1080" height="240" fill="#0E5139"/><path d="M300 1200H780L900 1300H180Z" fill="#FFE6AE" opacity=".3"/><path d="M0 1200H1080" stroke="#0B3B2A" stroke-width="6"/>'
    o += '<ellipse cx="728" cy="1246" rx="40" ry="9" fill="#04180F" opacity=".4" filter="url(#bl6)"/>' + ball('gb', 718, 1214, 34)
    o += title('门里，正好缺一个。', '查查哪家俱乐部今天开 Social', '#0B3B2A', '#3F6B57', y=205, size=70)
    o += foot()
    o += grain(.12, light=True)
    return wrap(o, '#FBF3E2')
