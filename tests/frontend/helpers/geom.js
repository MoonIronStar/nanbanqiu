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
// latestShown：连记 / 聊天这类「自己滚的列表」，量最新一条是否整条在列表可视区内（12-27 手帐连记逃逸后抽出）。
// 用法：const r = await page.evaluate(latestShown, '.sz-wp .sz-nls');  → { ok, text, rows（整条可见的条数） }
// 每条提交路径（回车、按钮）和键盘开 / 合后各量一次；只查「输入框看得见」或内存条数查不出这类问题。
function latestShown(list) {
  const l = document.querySelector(list), a = l.getBoundingClientRect();
  const inside = x => { const r = x.getBoundingClientRect(); return r.top >= a.top - 1 && r.bottom <= a.bottom + 1 };
  const e = l.lastElementChild;
  return { ok: !!e && inside(e), text: e ? e.innerText : '', rows: [...l.children].filter(inside).length, cls: e ? e.className : '' };
}
module.exports = { reach, latestShown };
