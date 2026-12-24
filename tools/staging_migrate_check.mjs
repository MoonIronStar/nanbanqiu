#!/usr/bin/env node
// 测试库迁移的第二道检查（#95 staging-migrate，11-07）：migration_audit 管「向后兼容」，这里管「超出改表结构的操作」。
// 为什么：staging-migrate 用测试库的 postgres 账号执行分支里的迁移。迁移审批将来如果不只所有者一人，下面这些操作仍只能所有者看过后手动执行：
//   人工放行的破坏性语句（audit-allow）· 角色 / 权限 / 所有者变更 · 读写文件、外联网络 · 碰 Supabase 内部 schema（auth / storage / vault …）
//   · 扩展 / 库级设置 · 动态 SQL（execute 拼字符串，静态检查看不见里面）· 关掉行级安全。
// 这是纵深防御，不是沙箱：动态 SQL 一律拦，就是因为它能藏任何东西。真正的边界仍是「测试库只有测试数据」和数据库账号本身的权限。
// 三层：① psql 元命令（反斜杠）② 顶层语句白名单 ③ 黑名单扫去掉注释后的全文（保留字符串和 $$ 体，危险调用常藏在 do / 函数体里）；audit-allow 只在注释里，单独查原文。
// #95 独立复核（11-09）后补：元命令、白名单、带引号 / 空格的内部 schema、系统表、set_config、库级对象、非 sql/plpgsql 语言、事务外语句。
// 用法：node tools/staging_migrate_check.mjs <迁移文件…>   有命中 → 打印「文件:行 规则 —— 说明」，退出码 1
import fs from 'fs'; import path from 'path'; import { fileURLToPath } from 'url'; import { execFileSync } from 'child_process';

// 词法：把注释（-- 与 /* */，含嵌套）换成空格；opts.strings / opts.bodies 为 true 时把字符串 / $tag$ 体的内容也换成空格（引号保留）。
// 保留换行，行号不变。E'..' 里的 \' 按转义处理（和 psql / 服务器一致，避免词法对不上而漏看）。
const ID = /[A-Za-z0-9_$\u0080-\uffff]/;   // 标识符字符：和服务器一致，含 $ 和非 ASCII（11-10 再查：a$e'\' 不是 E 字符串）
export function lex(sql, opts = {}) {
  let out = '', i = 0; const n = sql.length, blank = s => s.replace(/[^\n]/g, ' ');
  while (i < n) {
    const c = sql[i], c2 = sql.slice(i, i + 2);
    if (c2 === '--') { let j = sql.indexOf('\n', i); if (j < 0) j = n; out += blank(sql.slice(i, j)); i = j; continue }
    if (c2 === '/*') { let j = i + 2, d = 1; while (j < n && d) { if (sql.startsWith('/*', j)) { d++; j += 2 } else if (sql.startsWith('*/', j)) { d--; j += 2 } else j++ } out += blank(sql.slice(i, j)); i = j; continue }
    if (c === "'" || c === '"') {
      const esc = c === "'" && /[eE]/.test(sql[i - 1] || '') && !ID.test(sql[i - 2] || '');
      let j = i + 1; while (j < n) { if (esc && sql[j] === '\\') { j += 2; continue } if (sql[j] === c && sql[j + 1] === c) { j += 2; continue } if (sql[j] === c) break; j++ }
      j = Math.min(n, j + 1); const body = sql.slice(i, j);
      out += c === "'" && opts.strings ? c + blank(body.slice(1, -1)) + (body.length > 1 ? c : '') : body; i = j; continue
    }
    const d = /^\$([A-Za-z_\u0080-\uffff][A-Za-z0-9_\u0080-\uffff]*)?\$/.exec(sql.slice(i, i + 64));
    if (d && !ID.test(sql[i - 1] || '')) { const t = d[0]; let j = sql.indexOf(t, i + t.length); j = j < 0 ? n : j + t.length; out += opts.bodies ? t + blank(sql.slice(i + t.length, j - t.length)) + t : sql.slice(i, j); i = j; continue }
    out += c; i++;
  }
  return out;
}
export const stripComments = sql => lex(sql);

const SUPA = 'auth|storage|vault|realtime|supabase_functions|supabase_migrations|pgsodium|graphql|graphql_public|extensions|cron|net|pgbouncer';
// 这两条扫「去掉注释和字符串、保留 $$ 体」的文本（字符串里的 JSON 双引号不算；函数体里的 "set_config"( 要算）
export const QUOTE_RULES = [
  ['带引号的标识符', /"/, '双引号标识符（"set_config"(、"auth".users、U&"…" 都靠它绕过）'],
  ['Unicode 转义', /\bu&'/, "U&'…' 字符串"],
];
export const RULES = [
  ['角色', /\b(create|alter|drop)\s+(role|user|group)\b/, '建 / 改 / 删数据库角色'],
  ['切换身份', /\bset\s+(local\s+|session\s+)?role\b|\bsession\s+authorization\b/, '切换执行身份'],
  ['所有者', /\bowner\s+to\b|\balter\s+default\s+privileges\b/, '改对象所有者 / 默认权限'],
  ['读写文件', /\bcopy\s+[^;]*\b(from|to)\b|\b(pg_read_file|pg_read_binary_file|pg_ls_dir|pg_stat_file|lo_import|lo_export)\b/, '读写服务器文件 / copy'],
  ['外联', /\b(dblink\w*|pg_net|http_(get|post|put|patch|delete|head|request)|pg_terminate_backend|pg_cancel_backend)\b/, '连外部网络 / 其他库 / 结束别的连接'],
  ['内部 schema', new RegExp(`(^|[^a-z0-9_$])"?(${SUPA})"?\\s*\\.\\s*"?[a-z_]`), '碰 Supabase 内部 schema（登录、存储、密钥…；含带引号 / 空格的写法）'],
  ['系统表', /\b(update|insert\s+into|delete\s+from|alter\s+table|truncate)\s+("?pg_catalog"?\s*\.\s*)?"?pg_[a-z_]+|\bpg_(authid|shadow|auth_members|hba_file_rules|file_settings)\b/, '改系统表 / 读口令表'],
  ['改服务器设置', /\b(set_config|pg_reload_conf|pg_rotate_logfile|pg_promote)\s*\(/, 'set_config（可切身份）/ 重载配置'],
  ['执行字符串 SQL', /\b(query_to_xml\w*|table_to_xml\w*|schema_to_xml\w*|database_to_xml\w*|cursor_to_xml\w*)\b/, '这些函数会执行传进去的 SQL 文本（等同动态 SQL）'],
  ['库级对象', /\b(create|alter|drop)\s+(language|server|subscription|publication|database|event\s+trigger|foreign\s+data\s+wrapper|user\s+mapping|tablespace|conversion|access\s+method)\b|\b(drop|reassign)\s+owned\b|\bsecurity\s+label\b|\bload\s+'/, '语言 / 外部服务器 / 订阅发布 / 事件触发器 / owned / 安全标签 / load'],
  ['函数语言', /\blanguage\s+['"]?(?!(sql|plpgsql)['"]?(\s|;|$))/, '只允许 sql / plpgsql 函数'],
  ['不能进事务', /\bconcurrently\b|\bvacuum\b|\balter\s+type\b[^;]*\badd\s+value\b(?![^;]*\bif\s+not\s+exists)/, '必须在事务外执行的语句（concurrently / vacuum），请所有者手动执行'],
  ['扩展与库级', /\b(create|alter|drop)\s+extension\b|\balter\s+(system|database)\b|\bdrop\s+(database|schema)\b|\bcreate\s+schema\b/, '扩展 / 库级设置 / schema'],
  // 11-10 再查后改成硬规则（正则追不上 SQL 写法，宁可多拦、由所有者手动执行）：
  ['动态 SQL', /(?<!\b(grant|revoke)\s+([a-z_]+\s*,\s*)*)\bexecute\b(?!\s+(function|procedure)\s)/, 'execute 一律拦（只放行 grant/revoke execute on、触发器的 execute function）'],
  ['改 schema', /\bset\s+schema\b|\b(grant|revoke)\b[^;]*\bon\s+(all\s+[a-z]+\s+in\s+)?schema\b|\bon\s+database\b/, '对象换 schema / 整个 schema 或库的授权与收回'],
  ['字符串设置', /\b(standard_conforming_strings|backslash_quote)\b/, '改字符串转义规则会让检查和执行看到不同的内容'],
  ['规则 / 锁', /\bcreate\s+(or\s+replace\s+)?rule\b|\block\s+(table\s+)?(only\s+)?[a-z_]/, 'create rule / lock'],
  ['关闭行级安全', /\b(disable|no\s+force)\s+row\s+level\s+security\b/, '关掉行级安全'],
];

// search_path 只许 public / pg_temp / pg_catalog / ''：set search_path = auth 之后不带点号就能碰内部表（11-10 再查第 4 条）
function searchPathIssues(text) {
  const out = [];
  for (const m of text.matchAll(/\bsearch_path\b\s*(=|\bto\b)?\s*([^;\n]*)/g)) {
    const v = m[2].replace(/\s+as\s+[\s\S]*$/, '').split(',').map(x => x.trim()).filter(Boolean);
    if (!m[1] || !v.length || v.some(x => !/^(public|pg_temp|pg_catalog|''|"")$/.test(x))) out.push([m.index, 'search_path', `search_path 只许 public / pg_temp / pg_catalog：${m[0].slice(0, 50)}`]);
  }
  return out;
}

// revoke：收回角色成员关系（revoke 角色 from 角色）一律手动执行；对象权限的收回只会更严，放行
function revokeIssues(text) {
  return [...text.matchAll(/\brevoke\b([^;]*?)\bfrom\b[^;]*;/g)].filter(m => !/\bon\b/.test(m[1])).map(m => [m.index, '权限', '收回角色成员关系（revoke 角色 from 角色）']);
}

// grant：只允许把对象权限给 nbq_ 开头的角色；角色成员（grant 角色 to 角色）和 with grant / admin option 一律拦
function grantIssues(text) {
  const out = [];
  for (const m of text.matchAll(/\bgrant\b([^;]*?)\bto\b([^;]*);/g)) {
    const what = m[1], to = m[2].replace(/\bwith\s+(grant|admin|inherit|set)\s+option\b.*$/, ''), opt = /\bwith\s+(grant|admin)\s+option\b/.test(m[2]);
    const roles = to.split(',').map(s => s.trim().replace(/^"|"$/g, '')).filter(Boolean);
    if (!/\bon\b/.test(what)) out.push([m.index, '权限', '把角色授予别的角色（成员关系可能提权）']);
    else if (opt) out.push([m.index, '权限', 'with grant / admin option']);
    else if (roles.some(r => !/^nbq_[a-z0-9_]+$/.test(r))) out.push([m.index, '权限', `授权给 nbq_ 以外的角色：${roles.filter(r => !/^nbq_[a-z0-9_]+$/.test(r)).join(', ')}`]);
  }
  return out;
}

// 顶层语句白名单（#95 复核第 2 条）：只放行「改表结构 + 数据」这几类，其余（set / reset / lock / call / security label…）一律手动执行。
// do 块和函数体里的内容不受白名单约束（plpgsql 什么都能写），由上面的黑名单 + 动态 SQL 全拦兜底。
export const ALLOW = /^(create\s+(or\s+replace\s+)?(unique\s+)?(table|index|function|view|trigger|type|sequence|policy)\b|alter\s+(table|type|function|index|sequence|view|policy)\b|drop\s+(table|function|policy|index|trigger|view|type|sequence)\b|grant\b|revoke\b|insert\s+into\b|update\b|delete\s+from\b|select\b|with\b|do\b|comment\s+on\b)/;
function statementIssues(code) {   // code：注释、字符串、$$ 体都已换成空格
  const out = [], parts = code.split(';'); let off = 0;
  const stmts = parts.map(p => { const lead = p.length - p.trimStart().length, r = { at: off + lead, s: p.trim().replace(/\s+/g, ' ') }; off += p.length + 1; return r }).filter(x => x.s);
  stmts.forEach((x, k) => {
    // 旧迁移有 begin … commit：只许 begin 在第一句、commit/end 在最后一句；中间的 commit 会让 psql -1 失效，前半截留下（11-10 再查第 5 条）
    if (/^(begin|start transaction)$/.test(x.s)) { if (k !== 0) out.push([x.at, '事务控制', 'begin 只能是第一句']); return }
    if (/^(commit|end)$/.test(x.s)) { if (k !== stmts.length - 1) out.push([x.at, '事务控制', 'commit / end 只能是最后一句']); return }
    if (/^(rollback|savepoint|release|abort)\b/.test(x.s)) { out.push([x.at, '事务控制', '事务控制语句']); return }
    if (!ALLOW.test(x.s)) out.push([x.at, '白名单外', `顶层语句「${x.s.slice(0, 40)}」不在白名单里`]);
  });
  return out;
}

// 文件本身（11-10 再查第 1、9 条）：检查和 psql 必须看到同一份字节。NUL（bash 的 $(cat) 会丢掉）、\r、非法 UTF-8（readFileSync 会替换成 U+FFFD）、软链接 → 一律拒绝
export function checkFile(file) {
  const st = fs.lstatSync(file);
  if (st.isSymbolicLink() || !st.isFile()) return [{ line: 1, rule: '文件', why: '不是普通文件（软链接等）' }];
  const buf = fs.readFileSync(file), text = buf.toString('utf8'), bad = [];
  if (buf.includes(0)) bad.push({ line: 1, rule: '文件', why: '含 NUL 字节' });
  if (buf.includes(13)) bad.push({ line: 1, rule: '文件', why: '含 \\r（只许 \\n 换行）' });
  if (!Buffer.from(text, 'utf8').equals(buf)) bad.push({ line: 1, rule: '文件', why: '不是合法 UTF-8' });
  return bad.length ? bad : check(text);
}

// 返回 [{line, rule, why}]
export function check(sql) {
  const issues = [], lineOf = (s, i) => s.slice(0, i).split('\n').length;
  for (const m of sql.matchAll(/--\s*audit-allow\b/gi)) issues.push({ line: lineOf(sql, m.index), rule: 'audit-allow', why: '人工放行的破坏性语句，要所有者看过后手动执行' });
  const code = lex(sql, { strings: true, bodies: true }).toLowerCase();
  // psql 元命令（\! \i \o \gexec \copy …）：注释 / 字符串 / $$ 体以外出现反斜杠一律拦（#95 复核第 1 条）。
  // 工作流还用 psql -c 执行（不经 psql 词法，元命令在服务器端只是语法错误），这里是第二道。
  for (const m of code.matchAll(/\\/g)) issues.push({ line: lineOf(code, m.index), rule: '元命令', why: 'psql 元命令（\\! \\i \\o \\gexec…）会在 runner 上执行' });
  for (const [i, rule, why] of statementIssues(code)) issues.push({ line: lineOf(code, i), rule, why });
  // 黑名单扫描「去掉注释、保留字符串和 $$ 体」的全文：危险调用常藏在 do / 函数体里；字符串里的危险词宁可误拦（手动执行即可）
  // 12-23 例外：参数全是字面量的 select map_import(…) 一句，字符串是交给 jsonb 的数据、不会被执行（球场名「J.K Grant Reserve」+ 网址「Things-to-do」被当成 grant … to 拦下）→ 这一句的字符串内容不扫。
  //   这一句本身能不能自动执行仍由下面 irreversibleIssues 判（本批改了 map_import 就不认）；别处的字符串照旧扫
  const t = importDataBlank(lex(sql).toLowerCase(), lex(sql, { strings: true }).toLowerCase(), code);
  for (const [rule, re, why] of RULES) for (const m of t.matchAll(new RegExp(re.source, 'g'))) issues.push({ line: lineOf(t, m.index), rule, why });
  const q = lex(sql, { strings: true }).toLowerCase();
  for (const [rule, re, why] of QUOTE_RULES) { const m = q.match(re); if (m) issues.push({ line: lineOf(q, m.index), rule, why }) }   // 每条只报一次
  for (const fn of [grantIssues, revokeIssues, searchPathIssues]) for (const [i, rule, why] of fn(t)) issues.push({ line: lineOf(t, i), rule, why });
  return issues.sort((a, b) => a.line - b.line);
}

// —— 正式库自动执行的「纯新增」口径（#614，12-08 所有者同意）：在上面全部规则之上再收窄；拿不准一律返回问题 = 仍走手动。
// prior = 这次推送之前的 schema.sql + 全部迁移原文：名字在里面出现过的表 / 函数不算「新的」（替换旧函数、给旧表改权限都不自动）。
const NAME = '(?:public\\.)?([a-z_][a-z0-9_]*)';
// 对象名到此为止：「public . users」不能只匹配到 public
const END = '(?![a-z0-9_$]| ?\\.)';
const SAFE_DEFAULT = /^(null|true|false|-?\d+(\.\d+)?|' *'(::[a-z_]+(\[\])?)?|now\(\)|current_date|gen_random_uuid\(\))$/;
// 整句必须在第一个括号组闭合处结束：create table … (…) as select / inherits 之类一律不算
const endsAtParen = s => { let d = 0; for (let i = s.indexOf('('); i >= 0 && i < s.length; i++) { if (s[i] === '(') d++; else if (s[i] === ')' && !--d) return i === s.length - 1 } return false };
// 索引只许普通列：表达式 / where 里能调函数，会在旧表每一行上执行
const PLAIN_INDEX = /^create index if not exists [a-z0-9_]+ on (public\.)?[a-z0-9_]+ ?(using [a-z]+ ?)?\([a-z0-9_]+( (asc|desc))?( nulls (first|last))?(, ?[a-z0-9_]+( (asc|desc))?( nulls (first|last))?)*\)$/;
const splitTop = s => { const out = []; let d = 0, cur = ''; for (const c of s) { if (c === '(') d++; else if (c === ')') d--; if (c === ',' && !d) { out.push(cur); cur = '' } else cur += c } return [...out, cur].map(x => x.trim()) };
const safeColumn = c => {
  const m = /^add column if not exists [a-z_][a-z0-9_]* [a-z0-9_ ]+?(\(\d+(, ?\d+)?\))?(\[\])?( not null| null)?( default (.+?))?( not null| null)?$/.exec(c);
  if (!m || /\b(primary|unique|references|check|constraint|generated|\w*serial\w*)\b/.test(c)) return false;
  return m[6] ? SAFE_DEFAULT.test(m[6]) : !/ not null/.test(c);
};
export function additiveIssues(sql, prior = '') {
  const issues = check(sql); if (issues.length) return issues;
  const old = lex(prior).toLowerCase(), code = lex(sql, { strings: true, bodies: true }).toLowerCase();
  const known = (kinds, n) => new RegExp(`\\b(${kinds})\\s+(if\\s+not\\s+exists\\s+)?(public\\.)?${n}\\b`).test(old);
  const tables = new Set(), funcs = new Set(), definer = new Set(), revoked = new Set();
  const bad = (why, s) => issues.push({ line: 1, rule: '非纯新增', why: `${why}：${s.slice(0, 60)}` });
  // 函数头与体分开看：security definer 写在体外，体内容已被抹掉
  for (const raw of code.split(';')) {
    const s = raw.trim().replace(/\s+/g, ' '); let m;
    if (!s || /^(begin|commit|end|start transaction)$/.test(s) || /^comment on /.test(s)) continue;
    if ((m = new RegExp(`^create table if not exists ${NAME} ?\\(`).exec(s))) { if (known('table|view|sequence|type', m[1])) bad('同名对象以前就有', s); else if (!endsAtParen(s)) bad('建表语句后面还有东西', s); else tables.add(m[1]); continue }
    if (PLAIN_INDEX.test(s)) continue;
    if ((m = new RegExp(`^create (or replace )?function ${NAME} ?\\(`).exec(s))) { if (known('function', m[2]) || funcs.has(m[2])) bad('替换或重载函数', s);
      else { funcs.add(m[2]); if (/\bsecurity definer\b/.test(s)) { definer.add(m[2]); if (!/\bset search_path ?(=| to ) ?(public|pg_)/.test(s)) bad('security definer 没固定 search_path', s) } } continue }
    if ((m = new RegExp(`^alter table (?:if exists )?${NAME} (.+)$`).exec(s))) {
      if (m[2] === 'enable row level security' && tables.has(m[1])) continue;
      if (!splitTop(m[2]).every(safeColumn)) bad('只允许加可空或带常量默认值的列', s); continue }
    if ((m = new RegExp(`^create policy [a-z0-9_]+ on ${NAME}${END}`).exec(s))) { if (!tables.has(m[1])) bad('给旧表加策略', s); continue }
    if ((m = new RegExp(`^(grant|revoke) [a-z, ]+ on (table |function )?${NAME}${END}`).exec(s))) {
      const mine = m[2] === 'function ' ? funcs.has(m[3]) : tables.has(m[3]);
      if (!mine || / on (table |function )?[^ ]+ ?,/.test(s.replace(/\([^()]*\)/g, ''))) bad('改旧对象的权限', s);
      else if (m[1] === 'revoke' && /\bfrom\b.*\bpublic\b/.test(s)) revoked.add(m[3]);
      continue }
    if (/^insert into (public\.)?schema_migrations ?\( ?version ?\) values ?\( ?' *' ?\)( on conflict( ?\( ?version ?\))? do nothing)?$/.test(s)) continue;
    bad('不在纯新增清单里', s);
  }
  for (const f of definer) if (!revoked.has(f)) bad('security definer 函数没有 revoke … from public', f);
  return issues;
}

// —— 撤不回 / 改写数据判定（执行前要备份什么就靠它；ADR 0012 补充 15：不人工批）：
//   撤不回 = 丢数据或改坏数据：删表 / 删列 / 删 schema、类型、序列、物化视图，改列类型，update / delete、insert … do update，
//   以及执行时能藏任何东西的 do 块、顶层 select / with（可能调用删数据的函数）。
//   能撤回的不算：新建或替换函数 / 视图 / 策略 / 触发器、删函数 / 策略 / 索引 / 触发器 / 视图、grant / revoke、加列、建表、insert（旧定义都在 git 里，重跑即可恢复）。
//   「改写数据」（update、insert … do update、do 块里只改写不删）issue 带 auto:true，只在运行页醒目列出；事件字典 event_definitions 的幂等 upsert 不算。
const DO_RISK = /\b(update|delete|truncate|drop|execute|perform|call|merge)\b|\bon conflict\b.*\bdo update\b|\btype\b/;
const DROP_KEEP = /^drop (constraint|default|not null|identity|expression)\b/;   // alter table … drop 这几种不丢数据
//   例外（12-22 所有者「这一类迁移一定要改成自动」）：数据导入 select map_import(…)，四个参数全是字面量。它只新增 / 更新没人动过的待审核点、不删数据，有 map_import_undo。
//   本批迁移里有人重定义 map_import（函数内容就不是审过的那个了）→ 不认这个例外。
const IMPORT_CALL = /^select (public\.)?map_import ?\( ?' *' ?, ?' *' ?, ?' *' ?, ?' *' ?:: ?jsonb ?\)$/;
const REDEFINES_IMPORT = /\bfunction\s+(if\s+exists\s+)?("?public"?\s*\.\s*)?"?map_import\b/;
// t（留字符串）里，凡是顶层整句是参数全字面量 map_import 调用的，换成 q（字符串内容已抹）那一段；三份等长、位置对得上
function importDataBlank(t, q, code) {
  let out = t, off = 0;
  for (const raw of code.split(';')) { const at = off; off += raw.length + 1;
    if (IMPORT_CALL.test(raw.trim().replace(/\s+/g, ' '))) out = out.slice(0, at) + q.slice(at, at + raw.length) + out.slice(at + raw.length) }
  return out;
}
export const redefinesImport = sql => REDEFINES_IMPORT.test(lex(sql, { strings: true }).toLowerCase());
// 12-22（所有者「不需要人工 approve，一定要做到自动化流程」）：撤不回 / 改写数据不再等人批，执行前先把涉及的表整表备份到正式库 nbq_backup（tools/lib/migrate_backup.mjs）。
//   这里给每条 issue 标出要备份哪些表：语句里点名的表（update / delete / truncate / insert / alter table / drop table，含 do 块里的）；
//   点不出名字（顶层 select / with 调函数、do 块里 perform / execute、删 schema / 类型 / 序列 / 扩展）= '*' 整个 public 都备份。
const TBL = /(?<!\bdo\s+)\b(?:update|delete\s+from|truncate(?:\s+table)?|insert\s+into|alter\s+table|drop\s+(?:table|materialized\s+view))(?:\s+if\s+exists)?(?:\s+only)?\s+((?:"?public"?\s*\.\s*)?"?[a-z_][a-z0-9_]*"?(?:\s*,\s*(?:"?public"?\s*\.\s*)?"?[a-z_][a-z0-9_]*"?)*)/g;
export function touchedTables(stmt) {
  const s = stmt.toLowerCase();
  if (/^(select|with)\b/.test(s) && !/^with\b[\s\S]*\b(update|delete|insert)\b/.test(s)) return ['*'];
  if (/^drop (schema|type|domain|sequence|extension)\b/.test(s) || (/^do\b/.test(s) && /\b(perform|execute|call|type|merge)\b/.test(s))) return ['*'];
  const out = new Set();
  for (const m of s.matchAll(TBL)) for (const x of m[1].split(',')) out.add(x.replace(/"/g, '').replace(/^\s*public\s*\.\s*/, '').trim());
  return out.size ? [...out].sort() : ['*'];
}
export function backupPlan(issues) {
  const t = new Set(issues.flatMap(x => x.tables || ['*']));
  return t.has('*') ? { all: true, tables: [] } : { all: false, tables: [...t].sort() };
}
// 一批迁移的备份计划（执行前算一次）。calls = 动数据的语句里出现的「名字(」，库里核对是不是会改数据的 public 函数。
//   库里现在还没有的东西（本批新建的级联外键、触发器、函数）库端查不到：本批既有要备份的语句、又建这些东西 → 整库。
const DATA_STMT = /^(select|with|insert|update|delete|do|alter table|create (unique )?index|create (?:(?:global |local )?(?:temp |temporary |unlogged ))?table [^(]* as)\b/;
// create table … as 查询：表名后可以带 (列名)、with (…)，查询也可以套括号
const CTAS = /^create\b[^(]*\btable\b(?:[^(]*\bas\b|[\s\S]*\bas[\s(]+(?:with|select|table|values|execute)\b)/;
const NEW_EFFECT = /\bon\s+(delete|update)\s+(cascade|set)\b|\bcreate\s+(or\s+replace\s+)?(constraint\s+)?trigger\b/;
export function batchPlan(sqls, issues) {
  const code = sqls.map(q => lex(q, { strings: true }).toLowerCase()), tops = sqls.map(q => lex(q, { strings: true, bodies: true }).toLowerCase());
  const calls = new Set(), importChanged = sqls.some(redefinesImport);
  tops.forEach((top, k) => { let off = 0; for (const raw of top.split(';')) { const at = off; off += raw.length + 1;
    const head = raw.trim().replace(/\s+/g, ' '); if (!DATA_STMT.test(head) && !CTAS.test(head)) continue;
    // 12-24（所有者选 1）：参数全字面量的 map_import 一句，和 irreversibleIssues 同一个例外（只新增 / 更新没人审过的待审核点、不删数据、有 map_import_undo），
    //   不记进 calls。记了库端判成「调了改数据的函数」→ 整库备份（12-23 那次 205MB，正式库 + 备份超 450MB 就停，二期 5 处改免费卡在这）。
    //   只备份球场表做不到：map_places 上有 attrs 校验触发器，备份规则见到触发器一律整库。本批重定义 map_import 就不认这个例外。
    if (!importChanged && IMPORT_CALL.test(head)) continue;
    for (const m of code[k].slice(at, at + raw.length).matchAll(/\b([a-z_][a-z0-9_]*)\s*\(/g)) calls.add(m[1]) } });
  let plan = issues.length ? backupPlan(issues) : { all: false, tables: [] };
  const made = new Set(sqls.flatMap(definedFunctions));
  if ([...calls].some(f => made.has(f)) || (issues.length && code.some(c => NEW_EFFECT.test(c)))) plan = { all: true, tables: [] };
  return plan.all || !calls.size ? plan : { ...plan, calls: [...calls].sort() };
}
export function irreversibleIssues(sql, { importChanged = redefinesImport(sql) } = {}) {
  const issues = check(sql); if (issues.length) return issues;
  const code = lex(sql, { strings: true, bodies: true }).toLowerCase(), full = lex(sql, { strings: true }).toLowerCase();   // 两份等长，位置对得上
  const bad = (why, s, auto = false) => issues.push({ line: 1, rule: auto ? '改写数据（自动执行）' : '撤不回', why: `${why}：${s.slice(0, 60)}`, auto, tables: touchedTables(s) });
  let off = 0;
  for (const raw of code.split(';')) {
    const at = off; off += raw.length + 1;
    const s = raw.trim().replace(/\s+/g, ' '); let m;
    if (!s) continue;
    if (/^drop (table|schema|type|domain|sequence|materialized view|extension)\b/.test(s)) { bad('删除带数据的对象', s); continue }
    if ((m = /^alter (table|type) (?:if exists )?(?:only )?[^ ]+ (.+)$/.exec(s))) {
      for (const c of splitTop(m[2])) {
        if (/^drop\b/.test(c) && !DROP_KEEP.test(c)) bad('删列或删属性', s);
        else if (/^alter (column |attribute )?[^ ]+ (set data )?type\b/.test(c)) bad('改列类型', s);
      }
      continue }
    // create table … as with d as (delete …) / 语句中间的删改：顶层第一个词看不出，一律按删数据、整库备份
    if (CTAS.test(s) && /\b(delete\s+from|update|merge)\b/.test(s)) { bad('建表语句里删改数据', s); issues.at(-1).tables = ['*']; continue }
    if (/^delete\b/.test(s) || /^truncate\b/.test(s)) { bad('删除数据', s); continue }
    if (/^update\b/.test(s)) { bad('改写数据', s, true); continue }
    if (/^insert into (public\.)?event_definitions\b/.test(s)) continue;   // 事件字典：幂等 upsert，重跑即恢复
    if (/^insert\b/.test(s) && /\bon conflict\b.*\bdo update\b/.test(s)) { bad('insert 覆盖已有数据', s, true); continue }
    if (/^do\b/.test(s)) {   // do 块执行时就跑：看块内容，有改写 / 删除 / 调用 / 动态 SQL 就算要批（块内的 ; 已被 $$ 抹掉，这里取到的是整块）
      const body = full.slice(at, at + raw.length).replace(/\s+/g, ' ');
      const b2 = body.replace(/\bdrop (policy|trigger|index|function|view|constraint) /g, ' ');
      if (DO_RISK.test(b2)) bad('do 块里改写或删除数据', body.trim(), !/\b(delete|truncate|drop|execute|perform|call|type|merge)\b/.test(b2));
      continue }
    if (!importChanged && IMPORT_CALL.test(s)) continue;
    if (/^(select|with)\b/.test(s)) { bad('执行时可能改数据，判断不了', s); continue }
  }
  return issues;
}

// —— 合并进 main 后正式库要不要动（12-11）：prod-check（不要审批）和 auto-prod（执行前再核一次）共用这一份。
//   skip = 这次的迁移正式库都记过了（正常流程：合并前已跑），什么都不做；run = 还没记且全是纯新增；manual = 要人处理。
//   以前先判「纯新增」后查记录，已经执行过的也报红、还要先批一次（12-08 起带迁移的合并 5 次没有一次绿）。
export const MIG_NAME = /^20\d{6}_[a-z0-9_]+\.sql$/;
const AUDIT_FROM = '20261204';   // 这天以前的存量不逐个核对
export function autoProdDecision({ changes, all, prod, issuesOf, final = false }) {
  const done = f => prod.has(f.replace(/\.sql$/, '')), out = (action, reasons = [], pending = []) => ({ action, reasons, pending });
  if (!changes.length) return out('skip');
  const touched = changes.filter(c => c.status !== 'A');
  if (touched.length) return out('manual', touched.map(c => `改动或删除了已有迁移 ${c.file}：记过的版本不会再执行，要改结构请新增迁移文件`));
  const added = changes.map(c => c.file).sort(), odd = added.filter(f => !MIG_NAME.test(f));
  if (odd.length) return out('manual', odd.map(f => `文件名不合规：${f}`));
  const pending = added.filter(f => !done(f));
  const older = all.filter(f => MIG_NAME.test(f) && f >= AUDIT_FROM && !added.includes(f) && !done(f)).map(f => `更早的 ${f} 还没进正式库`);
  const blocked = pending.flatMap(f => issuesOf(f).map(x => `${f} ${x.rule}：${x.why}`));
  if (blocked.length) return out('manual', [...blocked, ...older], pending);
  // 还要执行时，「更早的没进」只在拿到正式库锁以后算（final）：前一个运行可能正在等审批
  if (older.length && (final || !pending.length)) return out('manual', older, pending);
  return out(pending.length ? 'run' : 'skip', [], pending);
}
const MANUAL_HOW = '合并后 target=production 跑不了（分支和 main 没有差异）：请所有者在正式库 SQL Editor 执行还没记录的文件全文，再跑 db-parity';
function autoProdCli(opt) {
  const git = (...a) => execFileSync('git', ['-c', 'core.quotepath=off', ...a], { encoding: 'utf8', maxBuffer: 64 << 20 });
  const D = 'server/migrations', base = n => n.slice(D.length + 1), ls = rev => git('ls-tree', '-r', '--name-only', rev, D).split('\n').filter(p => p.endsWith('.sql') && base(p) !== '_bundle.sql');
  const prod = new Set(fs.readFileSync(opt.prod, 'utf8').split('\n').map(x => x.trim()).filter(Boolean));
  if (!prod.size) throw new Error('正式库迁移记录读到 0 条，不当成「都没执行过」');
  git('cat-file', '-e', `${opt.before}^{commit}`);
  const changes = git('diff', '--no-renames', '--name-status', opt.before, 'HEAD', '--', D, `:!${D}/_bundle.sql`).split('\n').filter(Boolean).map(l => { const [status, p] = l.split('\t'); return { status, file: base(p) } });
  let prior; const priorSql = () => prior ??= [git('show', `${opt.before}:schema.sql`), ...ls(opt.before).map(p => git('show', `${opt.before}:${p}`))].join('\n');
  const issuesOf = f => { const p = path.join(D, f), x = checkFile(p); return x.length ? x : additiveIssues(fs.readFileSync(p, 'utf8'), priorSql()) };
  const r = autoProdDecision({ changes, all: ls('HEAD').map(base), prod, issuesOf, final: opt.final });
  const head = { skip: '正式库已经记过这次的迁移（或没有迁移改动），不用执行', run: `要自动执行 ${r.pending.length} 个纯新增迁移`, manual: '要人处理，没有执行任何 SQL' }[r.action];
  console.log(head); for (const f of r.pending) console.log('  待执行 ' + f);
  for (const w of r.reasons) console.log('::error::' + w.replace(/[\r\n]+/g, ' '));
  if (r.action === 'manual') console.log('::error::' + MANUAL_HOW);
  if (opt.out) fs.writeFileSync(opt.out, r.action === 'run' ? r.pending.map(f => f + '\n').join('') : '');
  if (process.env.GITHUB_OUTPUT) fs.appendFileSync(process.env.GITHUB_OUTPUT, `action=${r.action}\n`);
  if (process.env.GITHUB_STEP_SUMMARY) fs.appendFileSync(process.env.GITHUB_STEP_SUMMARY, [`## 正式库：${head}`, ...r.reasons.map(w => '- ' + w), ...(r.action === 'manual' ? ['', MANUAL_HOW] : [])].join('\n') + '\n');
  return r.action === 'manual' ? 1 : 0;
}

// —— 执行过的迁移又改了内容（#1274）。runs = staging-migrate 手动成功运行；最早一次带这个文件的正式库运行 = 真正执行的那版
//   （之后再跑会因为版本已记录而跳过）。只比语句：注释和空白不算。旧运行名、取不到的提交不拦。
export function ranChanged({ runs, files, show, head }) {
  const prod = runs.map(r => ({ at: r.created_at, sha: /^staging-migrate production \S+@([0-9a-f]{7,40})$/.exec(r.display_title || '')?.[1] })).filter(r => r.sha).sort((a, b) => a.at < b.at ? -1 : 1);
  const norm = s => stripComments(s).replace(/\s+/g, ' ').trim();
  return files.filter(f => { for (const r of prod) { const ran = show(r.sha, f); if (ran !== null) return norm(ran) !== norm(show(head, f) ?? '') } return false });
}
function ranSameCli({ base, head }) {
  const git = (...a) => execFileSync('git', ['-c', 'core.quotepath=off', ...a], { encoding: 'utf8', maxBuffer: 64 << 20, stdio: ['ignore', 'pipe', 'ignore'] });
  const runs = JSON.parse(fs.readFileSync(0, 'utf8')).workflow_runs; if (!Array.isArray(runs)) throw new Error('没有 workflow_runs');
  const files = git('diff', '--name-only', '--diff-filter=A', base, head, '--', 'server/migrations').split('\n').filter(p => MIG_NAME.test(path.basename(p)));
  const show = (rev, f) => { try { return git('show', `${rev}:${f}`) } catch { return null } };
  const bad = ranChanged({ runs, files, show, head });
  if (bad.length) console.log(bad.map(f => path.basename(f)).join(','));
  return bad.length ? 1 : 0;
}

// —— 编号旧的迁移晚执行，会把编号新的迁移改过的函数盖回旧版（12-21：20261226_pref_v2 在 20261228_map_api 之后才进正式库，
//   api_export_me 退回没有地图的版本，正式站导出少了网球墙）。只认 create [or replace] function / procedure 的名字（不看参数，宁可多拦）；
//   todo = 这次要执行的文件（都还没记录，按编号顺序执行，彼此之间不会盖错）；applied = 目标库已记录的版本；fileOf(版本) 取得到文件内容才核对，取不到的列为「无法核对」。
export function definedFunctions(sql) {
  const t = lex(sql, { strings: true, bodies: true }).toLowerCase();
  return [...new Set([...t.matchAll(/\bcreate\s+(?:or\s+replace\s+)?(?:function|procedure)\s+(?:"?public"?\s*\.\s*)?"?([a-z_][a-z0-9_$]*)"?\s*\(/g)].map(m => m[1]))];
}
export function overwriteIssues({ todo, applied, fileOf }) {
  const issues = [], unknown = new Set(), v = f => path.basename(f).replace(/\.sql$/, '');
  for (const f of todo) {
    const fns = definedFunctions(fileOf(v(f)) ?? ''), later = [...applied].filter(x => x > v(f)).sort();
    for (const x of later) {
      const sql = fileOf(x); if (sql === null || sql === undefined) { unknown.add(x); continue }
      const both = definedFunctions(sql).filter(n => fns.includes(n));
      if (both.length) issues.push({ file: path.basename(f), by: x, fns: both });
    }
  }
  return { issues, unknown: [...unknown].sort() };
}
const OVERWRITE_HOW = '按编号顺序它应该先于后面那个迁移执行；现在补跑会把函数换回旧版本。请新增一个编号更新的迁移，把两边对这个函数的改动合成一版（例：20270105_pref_export_merge），或由所有者确认后手动执行';
function overwriteCli({ applied, dir, files }) {
  const set = new Set(fs.readFileSync(applied, 'utf8').split('\n').map(x => x.trim()).filter(Boolean));
  const fileOf = ver => { const p = path.join(dir, ver + '.sql'); try { return fs.readFileSync(p, 'utf8') } catch { return null } };
  const { issues, unknown } = overwriteIssues({ todo: files, applied: set, fileOf });
  for (const x of issues) console.log(`::error::${x.file} 会盖掉 ${x.by} 改过的函数 ${x.fns.join('、')}：${OVERWRITE_HOW}`);
  if (unknown.length) console.log(`ℹ️ 目标库记过、这里没有文件、无法核对的版本：${unknown.join(' ')}`);
  console.log(issues.length ? `staging_migrate_check --overwrite: ${issues.length} 处会盖掉更新的函数，没有执行` : `staging_migrate_check --overwrite: ${files.length} 个文件，不会盖掉更新迁移的函数`);
  if (process.env.GITHUB_STEP_SUMMARY && issues.length) fs.appendFileSync(process.env.GITHUB_STEP_SUMMARY, ['### 旧编号迁移会盖掉新函数，没有执行', ...issues.map(x => `- ${x.file} ↔ ${x.by}：${x.fns.join('、')}`), '', OVERWRITE_HOW].join('\n') + '\n');
  return issues.length ? 1 : 0;
}

if (process.argv[1] && path.resolve(process.argv[1]) === fileURLToPath(import.meta.url)) {
  const args = process.argv.slice(2), val = k => args.find(a => a.startsWith(`--${k}=`))?.slice(k.length + 3), files = args.filter(a => !a.startsWith('--')); let bad = 0;
  if (args.includes('--ran-same')) {
    try { process.exit(ranSameCli({ base: val('base'), head: val('head') })) } catch { process.exit(2) }
  }
  if (args.includes('--overwrite')) {
    try { process.exit(overwriteCli({ applied: val('applied'), dir: val('dir') || 'server/migrations', files })) }
    catch (e) { console.log('::error::判断不了旧编号迁移会不会盖掉新函数：' + String(e.message).split('\n')[0]); process.exit(2) }
  }
  if (args.includes('--auto-prod')) {
    try { process.exit(autoProdCli({ before: val('before'), prod: val('prod'), out: val('out'), final: args.includes('--final') })) }
    catch (e) { console.log('::error::判断不了正式库要不要动：' + String(e.message).split('\n')[0]); process.exit(2) }
  }
  if (!files.length) { console.error('用法：node tools/staging_migrate_check.mjs <迁移文件…>'); process.exit(2) }
  const importChanged = files.some(f => fs.existsSync(f) && redefinesImport(fs.readFileSync(f, 'utf8')));
  if (args.includes('--backup-plan')) {   // 执行前要备份哪些表：输出一行 JSON {all, tables}；没有撤不回 / 改写数据的语句 = 不用备份
    const iss = files.flatMap(f => { const x = checkFile(f); return x.length ? x.map(i => ({ ...i, tables: ['*'] })) : irreversibleIssues(fs.readFileSync(f, 'utf8'), { importChanged }) });
    const sqls = files.filter(f => !checkFile(f).length).map(f => fs.readFileSync(f, 'utf8'));
    console.log(JSON.stringify(batchPlan(sqls, iss))); process.exit(0)
  }
  const pf = val('additive'), irr = args.includes('--irreversible'), run = f => { const x = checkFile(f); return x.length ? x : irr ? irreversibleIssues(fs.readFileSync(f, 'utf8'), { importChanged }) : pf ? additiveIssues(fs.readFileSync(f, 'utf8'), fs.readFileSync(pf, 'utf8')) : x };
  let auto = 0;
  for (const f of files) for (const x of run(f)) { if (x.auto) auto++; else bad++; console.log(`${path.basename(f)}:${x.line}  ${x.rule} —— ${x.why}`) }
  if (auto) console.log(`staging_migrate_check: ${auto} 处改写数据，自动执行（所有者 12-22 授权），请在运行页 / PR 评论里核对`);
  console.log(bad ? `staging_migrate_check: ${files.length} 个文件，${bad} 处${irr ? '撤不回（正式库执行前自动备份涉及的表，12-22 起不用人批）' : '需要所有者手动执行'}` : `staging_migrate_check: ${files.length} 个文件，没有${irr ? '撤不回的' : ''}问题`);
  process.exit(bad ? 1 : 0);
}
