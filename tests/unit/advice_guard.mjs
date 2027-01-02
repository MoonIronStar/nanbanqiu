// 撤不回的建议之前先查现行决定（tools/lib/advice_guard.mjs；12-31 逃逸缺陷「照旧决定建议删数据」）
import path from 'path'; import fs from 'fs'; import os from 'os'; import { fileURLToPath, pathToFileURL } from 'url';
const HERE = path.dirname(fileURLToPath(import.meta.url)), DIR = process.env.NBQ_DIR || path.join(HERE, '..', '..');
const { lastTurn, riskyLines, decide, stopReason } = await import(pathToFileURL(path.join(DIR, 'tools/lib/advice_guard.mjs')).href);
let pass = 0, fail = 0; const T = (n, ok, x) => { ok ? pass++ : fail++; if (!ok) console.log('FAIL ' + n + (x !== undefined ? ' ' + JSON.stringify(x).slice(0, 600) : '')) };

const BAD = '既然不申请授权，这批永远不能发布，我建议清掉。删数据要你说一声「清」。';
T('原话（这次的逃逸）认得出', riskyLines(BAD).length === 1);
T('否定句和收回不算', !riskyLines('草稿不清，我不再建议清草稿。').length && !riskyLines('这一项我收回，不删数据').length);
T('「」里的引文不算', !riskyLines('你说「清」我才动').length);
T('和删除无关的「清楚」不算', !riskyLines('我把方案梳理清楚了，清单贴在 #1988').length);
T('没查过决定 → 退回，理由里带查法', /decision_refs\.mjs --find/.test(decide({ said: BAD, cmds: [] }) || ''));
T('这一轮跑过 --find → 放行', decide({ said: BAD, cmds: ['node tools/lib/decision_refs.mjs --find TA 草稿'] }) === null);
T('正文写了依据的决定编号 → 放行', decide({ said: BAD + '（依据 D:ta-program-read）', cmds: [] }) === null);
T('本机命令用 find | head 找仓库 → 退回；固定路径放行', /Documents\/nanbanqiu/.test(decide({ said: 'cd "$(dirname "$(find ~ -maxdepth 4 -type d -path \'*/nanbanqiu/.git\' | head -1)")" && bash tools/pr_merge.sh 1', cmds: [] }) || '') && decide({ said: 'cd ~/Documents/nanbanqiu && bash tools/pr_merge.sh 1', cmds: [] }) === null);
T('同一次停止不再拦（不卡死）', decide({ said: BAD, cmds: [], stopActive: true }) === null);

const row = (type, content, extra = {}) => JSON.stringify({ type, message: { content }, ...extra });
const J = [row('user', '上一轮的话'), row('assistant', [{ type: 'tool_use', name: 'mcp__hearthbot__reply', input: { text: '旧回复：建议清掉' } }]),
  row('user', '这批草稿怎么办'), row('user', [{ type: 'text', text: '<system-reminder>x</system-reminder>' }]),
  row('assistant', [{ type: 'text', text: '我看一下' }, { type: 'tool_use', name: 'Bash', input: { command: 'git log --oneline' } }]),
  row('assistant', [{ type: 'tool_use', name: 'mcp__hearthbot__reply', input: { text: BAD } }])].join('\n');
const t = lastTurn(J);
T('只取最后一轮：直接回复 + 回复工具正文 + 命令；系统提示不算人说的话', t.said.includes('我看一下') && t.said.includes('永远不能') && !t.said.includes('旧回复') && t.cmds.join() === 'git log --oneline', t);
const f = path.join(fs.mkdtempSync(path.join(os.tmpdir(), 'ag-')), 't.jsonl'); fs.writeFileSync(f, J);
T('钩子入口：读记录文件，没查过就退回', !!stopReason({ transcript_path: f }));
T('钩子入口：读不到记录放行', stopReason({ transcript_path: '/nonexistent' }) === null && stopReason({}) === null);
// 接进 role_guard 的 Stop 分支
T('role_guard 的 Stop 分支调用了它', /advice_guard\.mjs'\)\)\.stopReason\(input\)/.test(fs.readFileSync(path.join(DIR, 'tools/role_guard.mjs'), 'utf8')));
console.log(`advice_guard: ${pass} passed, ${fail} failed`); process.exit(fail ? 1 : 0);
