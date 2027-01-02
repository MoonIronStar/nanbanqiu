// 比赛数据校验器（ADR 0041）：每条规则一个坏样本必须报错；没人看过的日期 / 费用 / 参赛条件发布不出去。样本全是虚构的。
import fs from 'fs'; import path from 'path'; import { fileURLToPath, pathToFileURL } from 'url';
const HERE = path.dirname(fileURLToPath(import.meta.url)), DIR = process.env.NBQ_DIR || path.join(HERE, '..', '..'), at = p => pathToFileURL(path.join(DIR, p)).href;
const { validate, publish, load, DIR: DATA } = await import(at('server/compete/data.mjs')), { base } = await import(at('tests/fixtures/compete/base.mjs'));
let pass = 0, fail = 0; const T = (n, ok, x) => { ok ? pass++ : fail++; if (!ok) console.log('FAIL ' + n + (x !== undefined ? ' ' + JSON.stringify(x).slice(0, 400) : '')) };
const bad = (n, re, edit) => { const d = base(); edit(d); const e = validate(d); T('拦：' + n, e.some(x => re.test(x)), e) };
T('好样本没有错', validate(base()).length === 0, validate(base()));

const C = d => d.competitions[0], S = d => d.seasons[0], W = d => S(d).windows[0];
bad('id 重复', /id 重复/, d => d.terms.push(d.terms[0]));
bad('id 写法', /id 不合规/, d => { d.terms[0].id = 'La Dder' });
bad('登记过的 id 消失', /不能删或改名/, d => { d.terms = [] });
bad('新 id 没登记', /没登记到 ids/, d => { d.ids.terms = [] });
bad('引用不存在', /competitions 不存在/, d => { S(d).competition = 'nope' });
bad('主办方不存在', /organisers 不存在/, d => { C(d).organiser = 'nope' });
bad('多余字段', /没有这个字段/, d => { C(d).facts.status = { value: 'open', ev: 'p' } });
bad('枚举', /值不合规/, d => { C(d).facts.entry.value = 'anyone' });
bad('没写在不在办', /running/, d => { delete C(d).facts.running });
bad('假日期', /值不合规/, d => { S(d).facts.starts.value = '2027-02-30' });
bad('没有年份的日期', /值不合规/, d => { S(d).facts.starts.value = '04-17' });
bad('开放晚于截止', /开放晚于截止/, d => { W(d).facts.opens.value = '2027-03-26' });
bad('截止晚于开赛', /截止晚于开赛/, d => { W(d).facts.closes.value = '2027-04-18' });
bad('起止颠倒', /赛季起止/, d => { S(d).facts.ends.value = '2027-04-01' });
bad('赛季超过 9 个月', /9 个月/, d => { S(d).facts.ends.value = '2028-02-01' });
bad('时间窗没写对谁', /audience/, d => { delete W(d).audience });
bad('空的时间窗', /都没有/, d => { W(d).facts = {} });
bad('时间窗备注写成空的', /note/, d => { W(d).note = '' });
bad('费用没写按什么收', /值不合规/, d => { delete C(d).facts.fee.value.per });
bad('http 网址', /https/, d => { C(d).link = 'http://a.example.org/' });
bad('没登记的域名', /没在来源表登记/, d => { C(d).link = 'https://z.example.org/' });
bad('链到只当线索的站', /没在来源表登记/, d => { C(d).link = 'https://c.example.org/' });
bad('来源页面不在自己域名', /自己的域名/, d => { d.sources[0].pages[0].url = 'https://b.example.org/' });
bad('只由人看的来源写了 program', /只由人看/, d => { d.types[0].evidence.p.source = 'demo-b' });
bad('人看过没写是谁', /checked_by/, d => { C(d).evidence.h.checked_by = null });
bad('没人看过却写了人名', /要空着/, d => { C(d).evidence.p.checked_by = 'tester' });
bad('没写在页面哪一行', /where/, d => { delete C(d).evidence.p.where });
bad('没有出处', /没有出处/, d => { C(d).facts.days.ev = 'x' });
bad('核对日期不存在', /checked_on/, d => { C(d).evidence.p.checked_on = '2027-13-01' });
bad('common 用在事实上', /common 只给/, d => { d.types[0].facts.when.ev = 'c' });
bad('人工日程写法', /人工日程/, d => { d.sources[1].look[0].on = '1-20' });
bad('某一层不是数组', /要是数组/, d => { d.terms = {}; d.ids.terms = [] });
bad('origin 写错', /origin 取值/, d => { C(d).evidence.p.origin = 'offical' });
bad('read_by 写错', /read_by 取值/, d => { C(d).evidence.p.read_by = 'bot' });
bad('来源没写为什么', /why/, d => { delete d.sources[0].why });
bad('来源没写域名', /没写域名/, d => { d.sources[2].hosts = [] });
bad('程序来源没写页面', /没写页面/, d => { d.sources[0].pages = [] });
bad('手机号', /手机号/, d => { C(d).name += ' 0412 345 678' });
bad('邮箱', /邮箱/, d => { C(d).name += ' a@b.org' });

const drop = (n, edit, get) => { const d = base(); edit(d); T('不发布：' + n, validate(d).length === 0 && get(publish(d)) === undefined, [validate(d), publish(d).competitions]) };
const P = publish(base());
T('发布：可发布的都在，带核对日和谁看的', P.competitions[0].facts.fee.by === 'h' && P.competitions[0].facts.days.by === 'p' && P.seasons[0].windows[0].facts.closes.v === '2027-03-25', P);
{ const d = base(); W(d).note = 'Grade 1'; d.terms[0].identity = true; const p = publish(d); T('发布：时间窗备注、身份标记带出去', p.seasons[0].windows[0].note === 'Grade 1' && p.terms[0].identity === true) }
T('发布：不带出处、行号、核对人、来源表', !/where|checked_by|tester|日期表第一行|"sources"|evidence/.test(JSON.stringify(P)));
drop('「常见误解」多半在讲条件，也要人看过', d => { d.types[0].facts.myths = { value: ['不用先有队'], ev: 'p' } }, p => p.types[0].facts.myths);
for (const k of ['entry', 'fee']) drop(`程序读到的 ${k} 没人看过`, d => { C(d).facts[k].ev = 'p' }, p => p.competitions[0].facts[k]);
drop('程序读到的截止日没人看过', d => { S(d).evidence.h.read_by = 'program'; S(d).evidence.h.checked_by = null }, p => p.seasons[0].windows[0]);
drop('自相矛盾的值', d => { C(d).facts.fee.issue = '标题和正文不一致' }, p => p.competitions[0].facts.fee);
for (const o of ['excerpt', 'third_party']) drop(`${o} 来源`, d => { C(d).evidence.h.origin = o }, p => p.competitions[0].facts.fee);
drop('只当线索的来源', d => { C(d).evidence.h.source = 'demo-c' }, p => p.competitions[0].facts.fee);
for (const r of ['unsure', 'paused', 'stopped']) drop(`running=${r} 整条`, d => { C(d).facts.running.value = r }, p => p.competitions[0] || p.seasons[0] || p.organisers[0]);
drop('没人确认在不在办', d => { C(d).evidence.p.read_by = 'none' }, p => p.competitions[0]);

// 真数据：只查结构，不看今天几号
if (fs.existsSync(path.join(DIR, 'data/compete'))) { const e = validate(load(path.join(DIR, 'data/compete'))); T('仓库里的比赛数据没有错', e.length === 0, e) }
T('校验器不读时钟（否则到日子所有 PR 一起红）', !/Date\.now|new Date\(\)/.test(fs.readFileSync(path.join(DIR, 'server/compete/data.mjs'), 'utf8')));
console.log(`compete_data: ${pass} passed, ${fail} failed`); process.exit(fail ? 1 : 0);
