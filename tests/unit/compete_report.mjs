// 比赛数据每周报告（server/compete/report.mjs）：到期、没人看过、人工日程、该出下一季、状态注释、失联。全用虚构样本，不联网。
import fs from 'fs'; import path from 'path'; import { fileURLToPath, pathToFileURL } from 'url'; import { spawnSync } from 'child_process';
const HERE = path.dirname(fileURLToPath(import.meta.url)), DIR = process.env.NBQ_DIR || path.join(HERE, '..', '..'), at = p => pathToFileURL(path.join(DIR, p)).href;
const R = await import(at('server/compete/report.mjs')), { base } = await import(at('tests/fixtures/compete/base.mjs')), { load } = await import(at('server/compete/data.mjs'));
let pass = 0, fail = 0; const T = (n, ok, x) => { ok ? pass++ : fail++; if (!ok) console.log('FAIL ' + n + (x !== undefined ? ' ' + JSON.stringify(x).slice(0, 500) : '')) };
const rep = (today, edit = () => { }, prev) => { const d = base(); edit(d); return R.report(d, today, prev) }, find = (r, id) => r.todo.find(g => g.id === id);
const unread = d => { const e = d.competitions[0].evidence.h; e.read_by = 'none'; e.checked_by = null };

T('刚核对过：没有待办', rep('2027-01-03').todo.length === 0 && /## 待核对（按急的排）\n- 没有/.test(rep('2027-01-03').text));
T('没人看过的：进待办，写明没有显示', find(rep('2027-01-03', unread), 'competitions/demo-weekend')?.state === 'need' && /还没有人打开看过，相关的值没有显示/.test(rep('2027-01-03', unread).text));
T('30 天内到期：第 89 天不提醒，第 90 天提醒', !find(rep('2027-04-01'), 'competitions/demo-weekend') && find(rep('2027-04-02'), 'competitions/demo-weekend')?.state === 'due');
T('过了 14 天宽限：写成已经不显示', find(rep('2027-05-17'), 'competitions/demo-weekend')?.state === 'gone' && find(rep('2027-05-16'), 'competitions/demo-weekend')?.state === 'due' && /已经不显示/.test(rep('2027-05-17').text));
T('临近开放 45 天起按 30 天算', !find(rep('2027-01-29'), 'seasons/demo-weekend-2027-winter') && find(rep('2027-01-30'), 'seasons/demo-weekend-2027-winter')?.state === 'due');
T('开放后离截止还很远的长时间窗照样按 30 天算（和页面同判据，页面已经不显示的要提醒）', find(rep('2027-03-20', d => { const s = d.seasons[0]; s.facts.starts.value = '2027-06-10'; s.windows[0].facts.closes.value = '2027-05-30' }), 'seasons/demo-weekend-2027-winter')?.state === 'gone');
T('每条四样：链接、看哪一行、我们写的、为什么', /- \[ \] \[演示周末赛\]\(https:\/\/a\.example\.org\/dates\) · 看「日期表第一行」\n  - 我们写的：.*费用 \$55\/team\n  - /.test(rep('2027-01-03', unread).text), rep('2027-01-03', unread).text);
T('俱乐部的日子写明是俱乐部交队', /俱乐部交队截止 2027-03-25/.test(rep('2027-03-10').text));
T('每个字段都有中文名', !/undefined/.test(rep('2027-03-10', unread).text));
T('离日子近的排前面', rep('2027-03-10', unread).todo[0].id === 'seasons/demo-weekend-2027-winter');
{ const many = d => { unread(d); for (let i = 0; i < 14; i++) d.competitions.push({ ...d.competitions[0], id: 'x-' + i }) }, r = rep('2027-01-03', many);
  T('一次最多 10 条，其余写个数', (r.text.match(/^- \[ \]/gm) || []).length === 10 && /另有 5 组/.test(r.text)) }
T('自己的说明（common）不催人核对', !rep('2027-09-01').todo.some(g => g.id.startsWith('terms/')));

const look = t => rep(t).look.map(x => x.on);
T('人工日程：提前 7 天内出现，过了就没有', look('2027-01-14')[0] === '2027-01-20' && !look('2027-01-13').length && look('2027-01-20').length === 1 && !look('2027-01-21').length);
T('人工日程跨年', rep('2026-12-30', d => { d.sources[1].look[0].on = '01-02' }).look[0]?.on === '2027-01-02');
{ const noSeason = d => { d.seasons = [] };
  T('往年 4 月开季、到 6 月还没有这一季：提醒；有了就不提', !rep('2027-05-30', noSeason).miss.length && rep('2027-05-31', noSeason).miss.length === 1 && !rep('2027-05-31').miss.length);
  T('停办的不提', !rep('2027-05-31', d => { noSeason(d); d.competitions[0].facts.running.value = 'stopped' }).miss.length) }

const s1 = rep('2027-01-11').state, back = R.readState(rep('2027-01-11').text);
T('状态写进隐藏注释，读得回来', JSON.stringify(back) === JSON.stringify(s1) && back.last === '2027-01-11' && back.weeks === 1);
T('状态被改坏 / 没有：当第一次跑', R.readState('<!-- compete-state:{bad} -->').last === null && R.readState(null).weeks === 0);
T('状态里的怪值丢掉', (s => s.last === null && !Object.keys(s.fail).length && s.weeks === 0)(R.readState('<!-- compete-state:{"last":"<b>","fail":{"javascript:x":3,"https://a.org/":"9"},"weeks":-1} -->')));
T('失联：第 10 天不报，第 11 天报；没跑过不报', R.beat({ last: '2027-01-01' }, '2027-01-11') === '' && /11 天没更新/.test(R.beat({ last: '2027-01-01' }, '2027-01-12')) && R.beat(R.blank(), '2027-01-12') === '');
T('今天按墨尔本算', R.melbToday(Date.parse('2027-01-03T20:00:00Z')) === '2027-01-04');

const calls = [], gh = R.github({ repo: 'o/r', token: 't', fetchImpl: async (u, o) => { calls.push([o.method, u, o.body]); return { ok: true, json: async () => o.method === 'GET' ? [{ number: 1, title: R.TITLE, pull_request: {} }, { number: 5, title: R.TITLE }] : {} } } });
const hit = await gh.find(); await gh.save(hit, 'x'); await gh.save(null, 'y');
T('固定一个 Issue：有就改它，没有才开；只认机器人开的、不认 PR', hit.number === 5 && /creator=github-actions%5Bbot%5D/.test(calls[0][1]) && calls[1][0] === 'PATCH' && /\/issues\/5$/.test(calls[1][1]) && calls[2][0] === 'POST', calls);
T('接口失败要抛错，不当成没有 Issue', await R.github({ fetchImpl: async () => ({ ok: false, status: 502 }) }).find().then(() => false, e => /502/.test(e.message)));

const real = R.report(load(path.join(DIR, 'data/compete')), '2027-01-04');
T('真数据跑得通：Pennant 排在最前三条里，没有手机号和邮箱', real.todo.slice(0, 4).some(g => g.id === 'seasons/pennant-2027') && real.text.length < 30000 && !/@|undefined|NaN/.test(real.text), real.todo.slice(0, 4).map(g => g.id));
{ const r = spawnSync(process.execPath, [path.join(DIR, 'server/compete/report.mjs'), '--dry', '--no-web'], { encoding: 'utf8', timeout: 20000 }); T('命令行真的跑得完（scan 和 report 互相引用，顶层 await 会卡死）', r.status === 0 && /## 待核对/.test(r.stdout), [r.status, r.stderr.slice(0, 200)]) }
const wf = fs.readFileSync(path.join(DIR, '.github/workflows/metrics.yml'), 'utf8'), job = /\n  compete-watch:\n([\s\S]*?)(?=\n  [a-z#]|$)/.exec(wf)?.[1] || '';
T('工作流：每周一跑、只在 main、只多 issues 写权限、不碰密钥和数据库', /'23 21 \* \* 0'/.test(job) && /refs\/heads\/main/.test(job) && /permissions: \{ contents: read, issues: write \}/.test(job) && !/secrets\.|environment:/.test(job), job.slice(0, 200));
T('失联检查放在另一个作业里（自己坏了也有人报）', /server\/compete\/report\.mjs --beat/.test(wf.replace(job, '')));
console.log(`compete_report: ${pass} passed, ${fail} failed`); process.exit(fail ? 1 : 0);
