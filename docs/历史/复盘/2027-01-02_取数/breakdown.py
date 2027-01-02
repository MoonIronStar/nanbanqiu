"""近 7 天本机会话记录拆解：时间、工具类别、错误、重复、用户消息。只输出聚合数与短摘录。"""
import glob, json, os, re, sys, collections as C, datetime as dt

SINCE = dt.datetime.fromisoformat(sys.argv[1] + '+11:00')
T = lambda s: dt.datetime.fromisoformat(s.replace('Z', '+00:00'))

def cat(name, inp):
    if name == 'Bash':
        c = inp.get('command', '')
        for k, p in [('等CI/部署', r'ci_wait|gate\.sh|gh run watch|sleep \d{2,}|actions/runs'),
                     ('本机测试', r'run_all|node tests/|playwright|tests/unit|tests/frontend|tests/pg'),
                     ('合并/同步', r'land_pr|sync_main|git (merge|rebase|cherry-pick)|pr_merge|git checkout --(theirs|ours)'),
                     ('PR/评论/状态', r'pr_state|pr_say|handoff_check|gh (api|pr|issue)'),
                     ('提交推送', r'git (add|commit|push|switch|worktree|branch|checkout)|new_branch'),
                     ('构建/lint', r'build\.mjs|lint\.mjs|persist_audit|pr_body_check|doc_budget'),
                     ('生成图/海报', r'poster\.py|\.py\b.*(海报|poster)|marketing/|sips|ffmpeg|qlmanage'),
                     ('读代码/查历史', r'(^|[;&|] *)(grep|rg|cat|sed -n|head|tail|ls|find|wc|git (log|show|diff|status|blame))')]:
            if re.search(p, c):
                return k
        return '其他命令'
    if name in ('Read', 'Grep', 'Glob'):
        p = str(inp.get('file_path', ''))
        return '看图' if re.search(r'\.(png|jpe?g|webp)$', p, re.I) else '读代码/查历史'
    if name in ('Edit', 'Write', 'NotebookEdit'):
        return '写代码/文档'
    if 'Browser' in name or 'chrome' in name or 'computer-use' in name or 'Simulator' in name:
        return '浏览器/真机验证'
    if name in ('Agent', 'Task', 'SendMessage') or 'ccd_session' in name:
        return '子任务/会话'
    if name in ('AskUserQuestion', 'ExitPlanMode'):
        return '问用户'
    return '其他工具'

tool_s, tool_n, tool_chars, tool_err = C.Counter(), C.Counter(), C.Counter(), C.Counter()
model_s = human_s = 0.0
errs, reads, cmds, usr = C.Counter(), C.Counter(), C.Counter(), []
sessions = 0
seen = set()
per = []
reread = total_read = 0
compacts = 0
hourly = C.Counter()
for f in glob.glob(os.path.expanduser('~/.claude/projects/*nanbanqiu*/*.jsonl')):
    if os.path.getmtime(f) < SINCE.timestamp():
        continue
    pend, last, last_type, n, sreads = {}, None, None, 0, C.Counter()
    st = C.Counter()
    for line in open(f, errors='replace'):
        try:
            o = json.loads(line)
        except ValueError:
            continue
        if o.get('type') == 'system' and o.get('subtype') == 'compact_boundary' and T(o['timestamp']) >= SINCE:
            compacts += 1
        if o.get('type') not in ('user', 'assistant') or o.get('isSidechain') or 'timestamp' not in o:
            continue
        ts = T(o['timestamp'])
        if ts < SINCE or o.get('uuid') in seen:
            last = ts
            continue
        seen.add(o.get('uuid'))
        n += 1
        m = o.get('message') or {}
        co = m.get('content')
        if o['type'] == 'assistant':
            if last:
                d = (ts - last).total_seconds()
                if 0 < d < 900:
                    model_s += d; st['model'] += d
            for b in co if isinstance(co, list) else []:
                if b.get('type') == 'tool_use':
                    inp = b.get('input') or {}
                    k = cat(b['name'], inp)
                    pend[b['id']] = (k, ts, b['name'], inp)
                    tool_n[k] += 1
                    if b['name'] == 'Read':
                        total_read += 1
                        key = inp.get('file_path', '')
                        if sreads[(key, inp.get('offset'))]:
                            reread += 1
                        sreads[(key, inp.get('offset'))] += 1
                        reads[re.sub(r'.*/(nanbanqiu|worktrees/[^/]+)/', '', key)] += 1
        else:
            results = [b for b in co if isinstance(b, dict) and b.get('type') == 'tool_result'] if isinstance(co, list) else []
            for b in results:
                p = pend.pop(b.get('tool_use_id'), None)
                if not p:
                    continue
                k, t0, name, inp = p
                d = (ts - t0).total_seconds()
                if 0 <= d < 3600:
                    tool_s[k] += d; st['tool'] += d
                txt = b.get('content')
                txt = txt if isinstance(txt, str) else ' '.join(x.get('text', '') for x in txt or [] if isinstance(x, dict))
                tool_chars[k] += len(txt)
                if b.get('is_error'):
                    tool_err[k] += 1
                    g = re.search(r'\[nbq:(\w+)\]', txt)
                    if g: errs['护栏 ' + g.group(1)] += 1
                    elif 'has not been read' in txt or 'modified since' in txt: errs['编辑前未读/文件已变'] += 1
                    elif 'String to replace not found' in txt or 'matches of the string' in txt: errs['Edit 匹配失败'] += 1
                    elif re.search(r'auto mode|permission|denied|classifier', txt, re.I): errs['权限/自动模式拒绝'] += 1
                    elif re.search(r'timed out|timeout', txt, re.I): errs['超时'] += 1
                    elif 'CONFLICT' in txt: errs['合并冲突'] += 1
                    elif re.search(r'✗|FAIL|failed|AssertionError', txt): errs['测试/脚本失败'] += 1
                    elif re.search(r'command not found|No such file|not a git', txt): errs['路径/命令不存在'] += 1
                    else: errs['其他非零退出'] += 1
            if not results and not o.get('isMeta') and (o.get('origin') or {}).get('kind') in (None, 'human') and o.get('turnOrigin') in (None, 'human', 'user'):
                s = co if isinstance(co, str) else ' '.join(x.get('text', '') for x in co or [] if isinstance(x, dict) and x.get('type') == 'text')
                s = re.sub(r'<(system-reminder|task-notification|command-\w+|local-command-\w+|ci-monitor-event|side-sessions-event)[\s\S]*?</\1>', '', s).strip()
                if s and not s.startswith(('<', '[SYSTEM', '[Request', 'This session is being continued', 'Base directory', 'Stop hook')):
                    usr.append((ts.isoformat()[:16], os.path.basename(f)[:8], len(s), s[:160].replace('\n', ' ')))
                    st['user'] += 1
                    if last:
                        d = (ts - last).total_seconds()
                        if 0 < d < 1800:
                            human_s += d
        last = ts
    if n:
        sessions += 1
        per.append((st['tool'] + st['model'], st['tool'], st['model'], st['user'], os.path.basename(f)[:8]))

print('sessions', sessions, 'compacts', compacts, 'user msgs', len(usr))
print('active hours: model %.1f tool %.1f human-gap(<30m) %.1f' % (model_s / 3600, sum(tool_s.values()) / 3600, human_s / 3600))
print('%-14s %6s %7s %7s %6s' % ('类别', '次数', '小时', '返回MB', '报错'))
for k, v in tool_s.most_common():
    print('%-14s %6d %7.1f %7.2f %6d' % (k, tool_n[k], v / 3600, tool_chars[k] / 1e6, tool_err[k]))
print('errors', errs.most_common(30))
print('Read 总数', total_read, '同会话重复读同一段', reread)
print('most read', reads.most_common(25))
lens = sorted(u[2] for u in usr)
print('user len p50/p90', lens[len(lens) // 2], lens[int(len(lens) * .9)])
per.sort(reverse=True)
tot = sum(p[0] for p in per)
print('top10 会话占活跃时间 %.0f%%' % (100 * sum(p[0] for p in per[:10]) / tot))
json.dump(usr, open(os.environ['S']+'/usr.json', 'w'), ensure_ascii=False)
