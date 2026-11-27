// 新用户资料页的测试小工具（#778 步骤 3 起：PWA 正式站默认整页 v3，旧弹层只留到观察期结束）。
//   pinOldProfile(ctx)：专测旧弹层功能的测试（Home Club / 性别 / 步进 / 草稿保留等）钉住旧弹层（localStorage nbq_ff_profile=0）。
//   fillProfile(pg, name)：只是「路过注册」的测试用——不管遇到的是整页（PWA 默认）、网页端 v3 弹窗（默认）还是旧弹层（钉旧），都填昵称并提交。
exports.pinOldProfile = ctx => ctx.addInitScript(() => { try { localStorage.setItem('nbq_ff_profile', '0') } catch (_) {} });
exports.fillProfile = async (pg, name) => {
  await pg.fill('#npName', name);
  if (await pg.$('#nbqflow, [data-v3]')) await pg.fill('#npLast', 'Tester');   // v3（整页 / 网页端弹窗）姓必填；旧弹层选填，不动
  if (await pg.$('#nbqflow')) await pg.click('#nbqflow .nf-cta');
  else { if (await pg.$('#npAdult')) await pg.check('#npAdult'); await pg.locator('[data-a="npDone"]').first().click() }   // 网页端 v3 弹窗没有复选框（小字同意），旧弹层有
};
