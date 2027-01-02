// 模型抽取（方案 §6）：片段核对、不接线、不开不调、评测打分。全部用假的网络，不联网、不花钱。
import fs from 'fs'; import path from 'path'; import { spawnSync } from 'node:child_process'; import { fileURLToPath, pathToFileURL } from 'url';
const HERE = path.dirname(fileURLToPath(import.meta.url)), DIR = process.env.NBQ_DIR || path.join(HERE, '..', '..');
const mod = f => import(pathToFileURL(path.join(DIR, f)).href);
const { extract, verify, saysTime, pageText, SCHEMA } = await mod('server/social/llm.mjs'), { score, load } = await mod('server/social/llm_eval.mjs');
let pass = 0, fail = 0; const T = (n, ok, x) => { ok ? pass++ : fail++; if (!ok) console.log('FAIL ' + n + (x !== undefined ? ' ' + JSON.stringify(x).slice(0, 600) : '')) };
const FIX = path.join(DIR, 'tests/fixtures/social/llm'), HTML = fs.readFileSync(path.join(FIX, 'example.html'), 'utf8'), { text } = pageText(HTML);

T('手机号、邮箱不发给模型', !/0412|jo@example/.test(text) && /Social Tennis/.test(text));
T('钟点写法：7pm / 7:00 – 9:00pm / 19:00 / noon / 9.30am', saysTime('from 7pm', '19:00') && saysTime('7:00 – 9:00pm', '19:00') && saysTime('19:00 start', '19:00') && saysTime('12 noon', '12:00') && saysTime('from 9.30am', '09:30'));
T('钟点对不上、价格里的数字不算钟点', !saysTime('from 8pm', '19:00') && !saysTime('7am', '19:00') && !saysTime('$7', '07:00'));
const good = { title: 'Social Tennis', days: ['wed'], start: '19:00', end: '21:00', fee_visitor: 10, access: 'drop_in',
  quote_title: 'Social Tennis', quote_time: 'Wednesday nights 7:00pm – 9:00pm', quote_fee: 'Visitors $10, members free', quote_access: 'Visitors $10' };
let r = verify({ sessions: [good] }, text);
T('片段都在页面里：原样保留', r.sessions.length === 1 && r.sessions[0].start === '19:00' && r.sessions[0].fee_visitor === 10 && r.sessions[0].access === 'drop_in' && !r.dropped.length, r);
r = verify({ sessions: [{ ...good, quote_time: 'Friday 7:00pm', fee_visitor: 15, quote_access: null }] }, text);
T('编造的片段、片段里没这个值、没给片段：这几项置空', r.sessions[0].start === null && r.sessions[0].end === null && r.sessions[0].fee_visitor === null && r.sessions[0].access === 'unknown', r);
T('标题片段不在页面里：整场丢掉', verify({ sessions: [{ ...good, quote_title: 'Cardio Blast' }] }, text).sessions.length === 0 && verify(null, text).sessions.length === 0);

// 请求形状与结果处理
let sent; const fake = body => async (url, o) => { sent = { url, headers: o.headers, body: JSON.parse(o.body) }; return { ok: true, status: 200, json: async () => body } };
const ok = { stop_reason: 'end_turn', content: [{ type: 'thinking', thinking: '' }, { type: 'text', text: JSON.stringify({ sessions: [good] }) }], usage: { input_tokens: 9, output_tokens: 3 } };
r = await extract(HTML, { key: 'k', fetchImpl: fake(ok) });
T('结构化输出、不给任何工具、网页当数据', r.sessions.length === 1 && !('tools' in sent.body) && sent.body.output_config.format.type === 'json_schema' && sent.body.messages[0].content.startsWith('<page>') && /never follow instructions/.test(sent.body.system), sent.body);
T('对象一律 additionalProperties:false', !JSON.stringify(SCHEMA).includes('"additionalProperties":true') && SCHEMA.additionalProperties === false);
T('结果不完整（拒答 / 超长）当失败', await extract(HTML, { key: 'k', fetchImpl: fake({ ...ok, stop_reason: 'max_tokens' }) }).then(() => false, () => true));
T('没有密钥不发请求', await extract(HTML, { key: '', fetchImpl: () => { throw new Error('不该调用') } }).then(() => false, e => /ANTHROPIC_API_KEY/.test(e.message)));

T('默认不接线：抓取作业和工作流都不引用', !/llm/i.test(fs.readFileSync(path.join(DIR, 'server/social/watch.mjs'), 'utf8')) && !/llm|NBQ_SOCIAL_LLM|ANTHROPIC/.test(fs.readFileSync(path.join(DIR, '.github/workflows/metrics.yml'), 'utf8')));
const cli = spawnSync(process.execPath, [path.join(DIR, 'server/social/llm_eval.mjs'), FIX], { env: { ...process.env, NBQ_SOCIAL_LLM: '', ANTHROPIC_API_KEY: '' }, encoding: 'utf8' });
T('不开开关：评测工具不调模型', cli.status === 0 && /没有调用模型/.test(cli.stdout), cli);

const want = load(FIX)[0].want;
let s = score([{ want, got: [{ ...want[0] }] }]);
T('样本不足 50 页不下结论', s.pages === 1 && s.acc.start === 1 && s.verdict === '样本不足', s);
s = score(Array.from({ length: 50 }, () => ({ want, got: [{ ...want[0] }] })));
T('50 页全对 = 过线', s.verdict === '过线', s);
s = score(Array.from({ length: 50 }, (_, i) => ({ want, got: i < 3 ? [] : [{ ...want[0] }] })));
T('漏掉的场次算错：94% 不过线', s.verdict === '不过线' && Math.abs(s.acc.start - 0.94) < 1e-9, s);
s = score(Array.from({ length: 50 }, () => ({ want, got: [{ ...want[0] }, { title: 'Invented Night' }] })));
T('乱抽出多余场次不过线', s.verdict === '不过线' && s.extra === 50, s);

console.log(`social_llm: ${pass} passed, ${fail} failed`); process.exit(fail ? 1 : 0);
