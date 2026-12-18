// 几何断言小工具（12-18 底栏盖住申请按钮后抽出，给「固定 / 浮动栏盖住内容」类测试复用，见 .claude/skills/frontend-state-ui-consistency/几何与遮挡.md）
// 用法：const r = await page.evaluate(reach, { scroll: '#dBody', bar: '#dAct', targets: '.req [data-a="approve"]' });
//   reach 会把 scroll 滚到底，量每个 target：矩形整体在 bar 顶部之上（bottom <= barTop）、中心点 elementFromPoint 命中自己（hit）。
// 注意：在页面里执行：测试里用 reach.toString() 传进去再 new Function 还原；量之前自己先把页面摆成要测的状态。
function reach({ scroll, bar, targets }) {
  const sc = document.querySelector(scroll), br = document.querySelector(bar);
  sc.scrollTop = sc.scrollHeight;
  const barTop = br.getBoundingClientRect().top, barH = br.getBoundingClientRect().height;
  const items = [...sc.querySelectorAll(targets)].map(x => {
    const q = x.getBoundingClientRect(), hit = document.elementFromPoint(q.left + q.width / 2, q.top + q.height / 2);
    return { label: (x.textContent || '').trim().slice(0, 12), bottom: Math.round(q.bottom), hit: !!hit && (hit === x || x.contains(hit)) };
  });
  return { n: items.length, barTop: Math.round(barTop), barH: Math.round(barH), items, ok: items.length > 0 && items.every(i => i.hit && i.bottom <= barTop) };
}
module.exports = { reach };
