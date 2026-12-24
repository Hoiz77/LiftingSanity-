// The live 3D body, drawn in software here (far slower than a phone): it loads once, takes the place of the pictures in an
// exercise's details, and when it can't keep up it hands back to the pictures by itself; a second time it's switched off,
// and Settings turns it on again
const { open, report } = require('./lib');
(async () => {
  const r = report('Live 3D');
  const t = await open({ gl: true, settings: { theme: 'dark' } }), p = t.p;
  p.setDefaultTimeout(20000);
  r.ok(await t.ev('b3Can()') && await t.ev('r3Can()'), 'with a graphics chip the live body is on');
  const until = (code, ms) => (async () => { const t0 = Date.now(); while (Date.now() - t0 < ms) { if (await t.ev(code)) return Date.now() - t0; await p.waitForTimeout(250); } return 0; })();
  await t.ev(`exerciseSheet('barbell-bench-press')`);
  r.ok(await until(`!!document.querySelector('.sheet-wrap.in .b3.live, .sheet-wrap.in [data-b3].live')`, 25000), 'an exercise’s details: the model loads and takes the picture’s place', await t.ev('B3.st'));
  r.ok(await t.ev(`!!B3.E && B3.E.mo.name === 'bench'`), 'doing that exercise', await t.ev('B3.E && B3.E.mo.name'));
  // an iPhone goes on showing a picture whose wrapper has only been faded out: here every fade is ignored, and there must still be one of him
  const drawn = `[...B3.at.querySelectorAll('.b3-stage > svg, .mv-pic, .mv-pic img, .hero-pic img, .hero-maps svg')].filter(e => e.checkVisibility({ visibilityProperty: true })).length`;
  await p.addStyleTag({ content: '.mv-pic, .hero-pic, .hero-maps, .b3-stage > svg { opacity: 1 !important; }' });
  r.ok(await until(`B3.at && B3.at.classList.contains('live') && ${drawn} === 0`, 4000), 'and the still picture under him isn’t drawn at all', await t.ev(`B3.at && ${drawn}`));
  r.ok(await until(`B3.st === 'fail'`, 30000), 'too slow to be any use: it lets go by itself', await t.ev('B3.st'));
  const after = await t.ev(`({ cv: document.querySelectorAll('canvas.b3-cv').length, pic: [...document.querySelectorAll('.sheet-wrap.in [data-b3="mv"] .mv-pic img')].some(i => i.checkVisibility({ visibilityProperty: true })), on: state.settings.live3d !== false, n: localStorage.getItem(B3_SLOW) })`);
  r.ok(!after.cv && after.pic && after.on && after.n === '1', 'and the pictures are back, for this visit only', after);
  await t.ev(`b3Tired('body')`); await p.waitForTimeout(400);
  r.ok((await t.state()).settings.live3d === false && /slow on this phone/.test(await t.text('#toast') || ''), 'a second time, it’s switched off and says so', await t.text('#toast'));
  await t.ev('closeAllSheets()'); await p.waitForTimeout(500); await t.tab('settings');
  await t.ev(`[...document.querySelectorAll('[data-a="setLive"]')].find(b => b.dataset.v === 'on').click()`); await p.waitForTimeout(300);
  r.ok(await t.ev(`state.settings.live3d === true && b3Can() && localStorage.getItem(B3_SLOW) === null`), 'Settings turns it back on, counting from zero');
  await t.ev(`(() => { state.settings.live3d = false; save(); b3Drop(); r3Drop(); })()`);
  // a machine so slow that each picture takes seconds: the whole app waits for it, so it lets go after two, not never
  const s = await open({ gl: true, settings: { theme: 'dark' } });
  s.p.setDefaultTimeout(20000);
  await s.p.evaluate(() => { const raf = requestAnimationFrame.bind(window); let late = 0; window.requestAnimationFrame = f => raf(n => f(n + (late += 2600))); });
  await s.ev(`exerciseSheet('barbell-bench-press')`);
  let frozen = ''; for (let i = 0; i < 100 && frozen !== 'fail'; i++) { await s.p.waitForTimeout(200); frozen = await s.ev('B3.st'); }
  const left = await s.ev(`({ st: B3.st, cv: document.querySelectorAll('canvas.b3-cv').length, slow: localStorage.getItem(B3_SLOW) })`);
  r.ok(left.st === 'fail' && !left.cv && left.slow === '1', 'pictures that take seconds each: it lets go too, and doesn’t hold the app up', left);
  await r.done(t, s);
})();
