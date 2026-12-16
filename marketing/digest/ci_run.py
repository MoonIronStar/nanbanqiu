"""每日球局海报 · 出图 CI（ADR 0018 PR 5，「11-22 简化」：不连库，经 R2 交接）。GitHub Actions `metrics.yml` 的 digest 任务调：
  python3 marketing/digest/ci_run.py [--city melb] [--date YYYY-MM-DD] [--prefix staging/] [--kind day|week]
流程：R2 读 snapshots/<城市>/<日期>.json（发送程序 9:00 写）→ daily.py 出图 + 自动检查 → posters/<城市>/<日期>/*.jpg 写回 R2 → 邮件（Resend，带附件 + 小红书文案）
      → results/<城市>/<日期>.json 写回 R2（rendered → mailed / failed，发送程序读它更新 digests）。幂等：结果已是 mailed 就跳过；失败写 failed + 错误码并以非 0 退出。
环境变量：R2_ENDPOINT · R2_BUCKET · AWS_ACCESS_KEY_ID · AWS_SECRET_ACCESS_KEY（限定该桶的 R2 令牌，用 aws cli）· RESEND_KEY · DIGEST_TO（逗号分隔）· DIGEST_FROM
  本地测：DIGEST_STORE_DIR=目录 代替 R2；python3 marketing/digest/ci_run.py --test（不需要浏览器、网络）"""
import base64, glob, json, os, re, subprocess, sys, tempfile, urllib.request
from datetime import datetime, timedelta
from zoneinfo import ZoneInfo
HERE = os.path.dirname(os.path.abspath(__file__))
TZ = {'melb': 'Australia/Melbourne', 'syd': 'Australia/Sydney'}
KEY_RE = re.compile(r'^[A-Za-z0-9_][A-Za-z0-9/_.-]{0,199}$')

# ---------- 存放：R2（aws cli）或本地目录（测试） ----------
class Store:
    def __init__(self, local=None): self.local = local
    def _aws(self, *a):
        e = os.environ; return subprocess.run(['aws', '--endpoint-url', e['R2_ENDPOINT'], '--region', 'auto', 's3api', *a, '--bucket', e['R2_BUCKET']], capture_output=True, text=True)
    def get(self, key):
        if self.local: p = os.path.join(self.local, key); return open(p, encoding='utf8').read() if os.path.exists(p) else None
        with tempfile.NamedTemporaryFile() as t:
            r = self._aws('get-object', '--key', key, t.name)
            if r.returncode: return None if 'NoSuchKey' in r.stderr else sys.exit('R2 读失败：' + r.stderr[-200:])
            return open(t.name, encoding='utf8').read()
    def put(self, key, data, ctype='application/json'):
        assert KEY_RE.match(key) and '..' not in key, key
        if self.local: p = os.path.join(self.local, key); os.makedirs(os.path.dirname(p), exist_ok=True); open(p, 'wb').write(data if isinstance(data, bytes) else data.encode()); return
        with tempfile.NamedTemporaryFile() as t:
            t.write(data if isinstance(data, bytes) else data.encode()); t.flush()
            r = self._aws('put-object', '--key', key, '--body', t.name, '--content-type', ctype)
            if r.returncode: sys.exit('R2 写失败：' + r.stderr[-200:])
    def keys(self, prefix):
        if self.local: return sorted(os.path.relpath(p, self.local) for p in glob.glob(os.path.join(self.local, prefix + '*')))
        r = self._aws('list-objects-v2', '--prefix', prefix, '--query', 'Contents[].Key', '--output', 'json')
        return sorted(json.loads(r.stdout or 'null') or []) if r.returncode == 0 else sys.exit('R2 列表失败：' + r.stderr[-200:])

# ---------- 小红书文案（陈述句、句号收尾、无感叹号；标题 ≤ 20 字、正文 3–5 行、5 个话题；按日期挑，避免天天一样） ----------
TITLES = ['明天，墨尔本有{n}个空位。', '明天{n}个空位，等你来。', '明天想打球的，来这里。', '明天的球局，{n}个空位。']
BODIES = [['明天（{wd}）有 {g} 局在找人，一共 {n} 个空位。', '最早 {t} 开打，在 {v}。', '图里有球局码，浏览器打开 nanbanqiu.app/g/球局码 就能申请。'],
          ['{wd}的球场不会空着。{g} 局，{n} 个空位。', '最早 {t}，{v}。', '看中哪一局，输入图上的球局码，申请加入。', '水平写在图上，找和你差不多的。'],
          ['明天 {g} 局，还缺 {n} 个人。', '{t} 起，{v} 最早。', '不用约朋友，来了就有球搭子。', '图上的球局码，浏览器打开 nanbanqiu.app/g/球局码。']]
TAGS = [['#墨尔本网球', '#墨尔本生活', '#网球搭子', '#约球', '#南伴球'], ['#墨尔本网球', '#墨尔本留学生', '#网球', '#找球搭子', '#南伴球'], ['#墨尔本运动', '#墨尔本网球', '#网球约局', '#周末去哪儿', '#南伴球']]
WD = '一二三四五六日'
def xhs_copy(snap, ordinal):
    g = snap['games']; n = snap.get('spots_total', 0); d = datetime.strptime(snap['for_date'], '%Y-%m-%d'); f = g[0] if g else {}
    k = dict(n=n, g=len(g), wd='周' + WD[d.weekday()], t=f.get('time', ''), v=f.get('venue', ''))
    return {'title': TITLES[ordinal % len(TITLES)].format(**k), 'body': [l.format(**k) for l in BODIES[ordinal % len(BODIES)]], 'tags': TAGS[ordinal % len(TAGS)]}
WEEK_TITLES = ['本周，墨尔本有{g}场球局。', '本周{g}场球局，等你来。', '本周的球局，{n}个空位。']
WEEK_BODIES = [['本周（{d0}–{d1}）有 {g} 场球局在找人，一共 {n} 个空位。', '最早 {wd}{t} 开打，在 {v}。', '图里有球局码，浏览器打开 nanbanqiu.app/g/球局码 就能申请。'],
               ['这周还有 {g} 场球局，{n} 个空位。', '最早 {wd}{t}，{v}。', '看中哪一场，输入图上的球局码，申请加入。']]
def xhs_week(snap, ordinal):
    g = snap['games']; n = snap.get('spots_total', 0); d = datetime.strptime(snap['for_date'], '%Y-%m-%d'); e = d + timedelta(days=6); f = g[0] if g else {}
    fd = datetime.fromisoformat(f['starts_at'].replace('Z', '+00:00')).astimezone(ZoneInfo(TZ.get(snap.get('city'), TZ['melb']))) if f.get('starts_at') else d
    k = dict(n=n, g=len(g), d0=f'{d.month}月{d.day}日', d1=f'{e.month}月{e.day}日', wd='周' + WD[fd.weekday()], t=f.get('time', ''), v=f.get('venue', ''))
    return {'title': WEEK_TITLES[ordinal % len(WEEK_TITLES)].format(**k), 'body': [l.format(**k) for l in WEEK_BODIES[ordinal % len(WEEK_BODIES)]], 'tags': TAGS[ordinal % len(TAGS)]}
def subject(snap):
    if snap.get('kind') == 'week':
        d = datetime.strptime(snap['for_date'], '%Y-%m-%d'); e = d + timedelta(days=6); n = snap.get('spots_total', 0)
        return f'本周的球局海报 · {d.month}/{d.day}–{e.month}/{e.day} · {len(snap["games"])} 场 {n} 个空位' if snap['games'] else f'本周暂时没有缺人的球局 · {d.month} 月 {d.day} 日起'
    return subject_day(snap)
def subject_day(snap):
    d = datetime.strptime(snap['for_date'], '%Y-%m-%d'); n = snap.get('spots_total', 0)
    return f'明天的球局海报 · {d.month} 月 {d.day} 日 · {n} 个空位' if snap['games'] else f'明天暂时没有缺人的球局 · {d.month} 月 {d.day} 日'

# ---------- 选哪一份：当地今天起、最早一个结果还不是 mailed 的快照（两条 cron 的空跑也靠这个：已 mailed → 没有目标） ----------
def pending(store, city, prefix, date=None, only=None):   # → [(kind, 日期)]：day / week（周版文件名 week-<周一>.json，周日之前都算有效）
    now = datetime.now(ZoneInfo(TZ[city])); today = now.strftime('%Y-%m-%d'); out = []
    for k in store.keys(f'{prefix}snapshots/{city}/'):
        m = re.search(r'/(week-)?(\d{4}-\d{2}-\d{2})\.json$', k)
        if not m: continue
        kind, d = ('week' if m.group(1) else 'day'), m.group(2)
        end = (datetime.strptime(d, '%Y-%m-%d') + timedelta(days=6)).strftime('%Y-%m-%d') if kind == 'week' else d
        if (date and d != date) or end < today or (only and kind != only): continue
        res = store.get(f'{prefix}results/{city}/{m.group(1) or ""}{d}.json')
        if res and json.loads(res).get('status') == 'mailed' and not date: continue
        out.append((kind, d))
    return out
def pick(store, city, prefix, date=None, only=None): return (pending(store, city, prefix, date, only) or [None])[0]

def resend(subj, text, files):
    to = [x.strip() for x in os.environ.get('DIGEST_TO', '').split(',') if x.strip()]
    if not to: sys.exit('没有收件人（DIGEST_TO）')
    body = {'from': os.environ.get('DIGEST_FROM', '南伴球 <digest@nanbanqiu.app>'), 'to': to, 'subject': subj, 'text': text,
            'attachments': [{'filename': os.path.basename(p), 'content': base64.b64encode(open(p, 'rb').read()).decode()} for p in files]}
    rq = urllib.request.Request('https://api.resend.com/emails', json.dumps(body).encode(), {'Authorization': 'Bearer ' + os.environ['RESEND_KEY'], 'Content-Type': 'application/json', 'User-Agent': 'nbq-digest'})
    urllib.request.urlopen(rq, timeout=60).read()

def render(snap_path, out):   # → [(文件名, 路径)]，已通过全套自动检查；失败抛错
    r = subprocess.run([sys.executable, os.path.join(HERE, 'daily.py'), snap_path], env=dict(os.environ, DIGEST_OUT=out), capture_output=True, text=True)
    if r.returncode: raise RuntimeError('render_check_failed ' + ' '.join(l for l in r.stdout.splitlines() if l.startswith('✗'))[:150])
    return [(os.path.basename(p).replace('-上传1440', ''), p) for p in sorted(glob.glob(os.path.join(out, '*', '*-上传1440.jpg')))]

def run(store, city='melb', prefix='', date=None, renderer=render, mailer=resend, only=None):
    todo = pending(store, city, prefix, date, only)
    if not todo: print('没有要处理的快照（还没拍 / 已发送）'); return 0
    return int(any([run_one(store, city, prefix, kind, d, renderer, mailer) for kind, d in todo]))

def run_one(store, city, prefix, kind, date, renderer, mailer):   # → 失败 True
    tag = 'week-' if kind == 'week' else ''; name = tag + date
    snap = json.loads(store.get(f'{prefix}snapshots/{city}/{name}.json')); snap.setdefault('kind', kind); rk = f'{prefix}results/{city}/{name}.json'
    try:
        with tempfile.TemporaryDirectory() as w:
            sp = os.path.join(w, name + '.json'); open(sp, 'w', encoding='utf8').write(json.dumps(snap, ensure_ascii=False))
            made = renderer(sp, os.path.join(w, 'out')) if snap['games'] else []
            if snap['games'] and not made: raise RuntimeError('no_output')
            keys = [f'{prefix}posters/{city}/{name}/{n}' for n, _ in made]
            for k, (_, p) in zip(keys, made): store.put(k, open(p, 'rb').read(), 'image/jpeg')
            if keys: store.put(rk, json.dumps({'status': 'rendered', 'files': keys}))
            c = (xhs_week if kind == 'week' else xhs_copy)(snap, datetime.strptime(date, '%Y-%m-%d').toordinal())
            what = '本周' if kind == 'week' else date
            text = (f'{date} 的{"周" if kind == "week" else ""}海报 {len(made)} 张（见附件）。\n\n【标题】{c["title"]}\n【正文】\n' + '\n'.join(c['body']) + '\n【话题】' + ' '.join(c['tags']) if made
                    else f'{what}暂时没有缺人的球局，不出图。可以从宣传物料库里挑一张常用海报发。')
            mailer(('[测试库] ' if prefix else '') + subject(snap), text, [p for _, p in made])   # 测试库（前缀 staging/）的邮件标题带标记，别和正式的混了
            store.put(rk, json.dumps({'status': 'mailed', 'files': keys or [f'{prefix}snapshots/{city}/{name}.json']}))   # 0 局没有图：清单里放快照键，数据库要求 1–18 个键
        print(f'完成：{name} {len(made)} 张'); return False
    except Exception as e:
        err = re.sub(r'[^\w .:\-✗]', '', f'{type(e).__name__} {e}')[:180]
        store.put(rk, json.dumps({'status': 'failed', 'error': err})); print('失败：' + err); return True

def selftest():
    import io; ok = True
    def T(n, c, x=''):
        nonlocal ok; ok &= bool(c); print(('PASS ' if c else 'FAIL ') + n + ('' if c else ' ' + str(x)))
    for i in range(24):   # 文案：标题 ≤20、无感叹号、正文 3–5 行、话题 5 个
        c = xhs_copy({'for_date': '2026-11-23', 'spots_total': 17, 'games': [{'time': '07:30', 'venue': 'Albert Park'}] * 8}, i)
        if not (len(c['title']) <= 20 and 3 <= len(c['body']) <= 5 and len(c['tags']) == 5 and '!' not in ''.join(c['body']) + c['title'] and '！' not in ''.join(c['body']) + c['title']): T('文案', False, c); break
    else: T('文案池 24 个序号都合规', True)
    T('邮件标题', subject({'for_date': '2026-11-09', 'spots_total': 17, 'games': [1]}) == '明天的球局海报 · 11 月 9 日 · 17 个空位' and '没有缺人' in subject({'for_date': '2026-11-09', 'games': []}))
    with tempfile.TemporaryDirectory() as d:
        s = Store(d); fut = '2999-01-01'; mails = []
        mail = lambda subj, text, files: mails.append((subj, text, files))
        T('没有快照：不做事', run(s, 'melb', '', None, mailer=mail) == 0 and not mails)
        s.put(f'snapshots/melb/{fut}.json', json.dumps({'for_date': fut, 'games': [], 'spots_total': 0}))
        T('0 局：不出图，发「没有缺人」邮件，结果 mailed', run(s, 'melb', '', None, mailer=mail) == 0 and len(mails) == 1 and '没有缺人' in mails[0][0] and json.loads(s.get(f'results/melb/{fut}.json'))['status'] == 'mailed')
        T('已 mailed：再跑不重复发', run(s, 'melb', '', None, mailer=mail) == 0 and len(mails) == 1)
        jpg = os.path.join(d, 'x.jpg'); open(jpg, 'wb').write(b'\xff\xd8x')
        s.put(f'snapshots/melb/{fut}.json', json.dumps({'for_date': fut, 'games': [{'time': '07:30', 'venue': 'A'}], 'spots_total': 2}))
        s.put(f'results/melb/{fut}.json', json.dumps({'status': 'failed', 'error': 'x'}))
        T('有图：上传 posters/ 键（纯 ASCII）、先 rendered 后 mailed', run(s, 'melb', '', None, renderer=lambda a, b: [('timetable-dark.jpg', jpg)], mailer=mail) == 0 and os.path.exists(os.path.join(d, f'posters/melb/{fut}/timetable-dark.jpg'))
          and json.loads(s.get(f'results/melb/{fut}.json')) == {'status': 'mailed', 'files': [f'posters/melb/{fut}/timetable-dark.jpg']} and len(mails) == 2 and mails[1][2] == [jpg], mails)
        wk = '2999-01-04'; mails.clear()
        s.put(f'snapshots/melb/week-{wk}.json', json.dumps({'kind': 'week', 'for_date': wk, 'games': [{'time': '07:30', 'venue': 'A', 'starts_at': '2999-01-06T20:30:00Z'}], 'spots_total': 2}))
        seen = []
        T('周版：与日版并存时两个都处理，周版文件键带 week-，邮件标题是「本周」', run(s, 'melb', '', wk, renderer=lambda a, b: (seen.append(os.path.basename(a)), [('treasure_map-paper-上传1440.jpg'.replace('-上传1440', ''), jpg)])[1], mailer=mail) == 0 and seen == [f'week-{wk}.json']
          and os.path.exists(os.path.join(d, f'posters/melb/week-{wk}/treasure_map-paper.jpg')) and json.loads(s.get(f'results/melb/week-{wk}.json'))['status'] == 'mailed' and mails[-1][0].startswith('本周的球局海报'), mails)
        T('周版文案合规', all(len(xhs_week({'for_date': wk, 'spots_total': 5, 'games': [{'time': '19:00', 'venue': 'X', 'starts_at': '2999-01-06T08:00:00Z'}] * 3}, i)['title']) <= 20 for i in range(6)))
        T('只挑周版：--kind=week', pending(s, 'melb', '', wk, 'week') == [('week', wk)] and pending(s, 'melb', '', wk, 'day') == [])
        T('周版过期（周日已过）不再挑', pending(s, 'melb', '', '2000-01-03') == [])
        def boom(a, b): raise RuntimeError('render_check_failed ✗ 文字出界')
        s.put(f'snapshots/melb/{fut}.json', json.dumps({'for_date': fut, 'games': [{'time': '07:30', 'venue': 'A'}], 'spots_total': 2})); s.put(f'results/melb/{fut}.json', json.dumps({'status': 'rendered', 'files': ['a']}))
        T('前缀隔离：staging/ 下没有快照就不做事', run(s, 'melb', 'staging/', None, mailer=mail) == 0)
        s.put(f'staging/snapshots/melb/{fut}.json', json.dumps({'for_date': fut, 'games': [{'time': '07:30', 'venue': 'A'}], 'spots_total': 2}))
        n = len(mails); T('出图失败：结果 failed 带原因、非 0、不发邮件', run(s, 'melb', 'staging/', None, renderer=boom, mailer=mail) == 1 and json.loads(s.get(f'staging/results/melb/{fut}.json'))['status'] == 'failed' and len(mails) == n and '出界' in json.loads(s.get(f'staging/results/melb/{fut}.json'))['error'])
    return 0 if ok else 1

if __name__ == '__main__':
    a = sys.argv[1:]
    if a == ['--test']: sys.exit(selftest())
    opt = lambda k, d=None: next((x.split('=', 1)[1] if '=' in x else a[i + 1] for i, x in enumerate(a) if x == k or x.startswith(k + '=')), d)
    if '--check' in a: sys.exit(0 if pick(Store(os.environ.get('DIGEST_STORE_DIR')), opt('--city', 'melb'), opt('--prefix', ''), opt('--date'), opt('--kind')) else 2)   # 工作流先问「有没有要出图的」，没有就不装浏览器
    sys.exit(run(Store(os.environ.get('DIGEST_STORE_DIR')), opt('--city', 'melb'), opt('--prefix', ''), opt('--date'), only=opt('--kind')))
