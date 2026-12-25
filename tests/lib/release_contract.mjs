// 发布安全网登记表的读取入口（12-25，复盘 12-24 §11 T4，台账 R044）。
// 为什么：tests/spec/release_contract.json 一个文件被约四分之一开着的 PR 同时改（12-25 数：25 个），新开关都加在同几行附近，合并时互相冲突、重跑测试。
// 现在：新开关 / 新止血开关 / 新存储键 / 新接口，各写一个小文件放进 tests/spec/release_contract.d/（文件名用开关名或功能名，比如 NBQ_MAP_ON.json），
//   内容是同样的顶层键的一部分，比如 {"flags":{"NBQ_MAP_ON":false},"flag_meta":{"NBQ_MAP_ON":{"owner":"…","review_by":"…","remove_when":"…"}}}。
//   主文件照旧有效（已有条目不搬，开着的 PR 不用改）；读的人一律用本函数，得到合并后的整张表。
// 规则：对象按键合并，数组拼接；同一个键 / 同一个值在两处登记 → 报错（不知道该信哪个），不悄悄覆盖。
import fs from 'node:fs'; import path from 'node:path'; import { fileURLToPath } from 'node:url';
const ROOT = path.join(path.dirname(fileURLToPath(import.meta.url)), '..', '..');
export function mergeContract(base, parts) {
  const out = JSON.parse(JSON.stringify(base)), errs = [];
  for (const [name, part] of parts) for (const [k, v] of Object.entries(part)) {
    if (k === '说明') continue;
    if (Array.isArray(v)) { const cur = out[k] ?? (out[k] = []); if (!Array.isArray(cur)) { errs.push(`${name}: ${k} 在主文件不是数组`); continue }
      for (const x of v) { const key = JSON.stringify(x); if (cur.some(y => JSON.stringify(y) === key)) errs.push(`${name}: ${k} 里 ${key} 重复登记`); else cur.push(x) } }
    else if (v && typeof v === 'object') { const cur = out[k] ?? (out[k] = {}); if (Array.isArray(cur) || typeof cur !== 'object') { errs.push(`${name}: ${k} 在主文件不是对象`); continue }
      for (const [kk, vv] of Object.entries(v)) { if (kk in cur) errs.push(`${name}: ${k}.${kk} 重复登记`); else cur[kk] = vv } }
    else errs.push(`${name}: 顶层键 ${k} 只能是对象或数组`);
  }
  if (errs.length) throw new Error('release_contract.d 登记冲突：\n' + errs.join('\n'));
  return out;
}
// 12-25（#1885 复核 ①）：哪个文件 JSON 写坏、顶层不是对象，报错直接写出文件名（原来只有一句 JSON 报错，不知道是哪个小文件）
const kind = v => v === null ? 'null' : Array.isArray(v) ? '数组' : typeof v;
function readPart(file, label) {
  let v; try { v = JSON.parse(fs.readFileSync(file, 'utf8')) } catch (e) { throw new Error(`${label}：JSON 格式错（${e.message}）`) }
  if (!v || typeof v !== 'object' || Array.isArray(v)) throw new Error(`${label}：顶层不是对象（是${kind(v)}），要写成 {"flags":{…}} 这样`);
  return v;
}
export function loadReleaseContract(root = ROOT) {
  const spec = path.join(root, 'tests', 'spec'), dir = path.join(spec, 'release_contract.d');
  const base = readPart(path.join(spec, 'release_contract.json'), 'tests/spec/release_contract.json');
  const files = fs.existsSync(dir) ? fs.readdirSync(dir).filter(f => f.endsWith('.json')).sort() : [];
  return mergeContract(base, files.map(f => [f, readPart(path.join(dir, f), `tests/spec/release_contract.d/${f}`)]));
}
