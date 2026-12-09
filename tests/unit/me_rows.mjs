// 「我的」页行清单 meRowsModel（ADR 0027 §6/§7，#992）：P0 只放骨架。
// 每个 TODO 对应 ADR §3/§5 的一组断言；P1 实现 meRowsModel 时逐条改成真断言（先红后绿）。
// 骨架期 TODO 不计失败，免得挡其它 PR 的 run_all；P1 第一步把 PENDING 改成 false，未实现的就会红。
const PENDING = true;
let pass = 0, fail = 0;
const T = (n, ok, x) => { ok ? pass++ : fail++; console.log((ok ? '  ✓ ' : 'FAIL ') + n + (ok || x === undefined ? '' : ' ' + JSON.stringify(x))); };
const TODO = n => PENDING ? (pass++, console.log('  ○ 待实现 ' + n)) : T(n, false, 'meRowsModel 未实现');
TODO('行顺序：手帐 / 球场 / 球拍 / 球友 / 场边 / 设置');
TODO('开关 NBQ_GROWTH_ON / NBQ_RACKETS_ON / NBQ_UTR_ON / NBQ_BUDDIES_ON 各开关 × §5 状态矩阵：行的显隐与右值');
TODO('点击落点：每行 data-a 与二级页入口');
TODO('待记直开补记；球友待确认红点');
TODO('NBQ_ME2_ON 关 = 旧行清单（#meBody 逐字不变，由 tests/frontend/pwa_me.js 快照守）');
console.log(`me_rows: ${pass} passed, ${fail} failed`); process.exit(fail ? 1 : 0);
