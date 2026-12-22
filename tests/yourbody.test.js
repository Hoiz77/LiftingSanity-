// Your body, in Progress: the card, the sliders and typed numbers (kept as you change them), one muscle at a time, the tape
// measure's estimate, pounds and feet, and a woman's figure. And the live 3D body: only with a graphics chip, and it steps
// aside for pictures by itself on a phone it's too slow for
const { open, report } = require('./lib');
(async () => {
  const r = report('Your body and live 3D');
  const seed = `(() => { const D = 864e5, n = Date.now(), mk = (d, ex) => ({ id: 'w' + d, name: 'Full Body', start: n - d * D, end: n - d * D + 36e5, ex: ex.map(([id, w, r], i) => ({ id: 'x' + d + i, exId: id, sets: [0, 1, 2].map(j => ({ id: 's' + d + i + j, t: 'N', w, r, done: true })) })) }); state.body = { sex: 'M', bw: 80, age: 30, at: n, log: [{ at: 0, bw: 80 }] }; state.settings.ranks = true; state.workouts = [mk(9, [['barbell-bench-press', 110, 5], ['barbell-full-squat', 90, 5], ['barbell-curl', 30, 8]])]; save(); ui.tab = 'progress'; render(); })()`;
  const slide = (t, k, v) => t.p.evaluate(([k, v]) => { const e = document.querySelector(`[data-me="${k}"]`); e.value = v; e.dispatchEvent(new Event('input', { bubbles: true })); }, [k, v]);
  const type = (t, k, v) => t.p.evaluate(([k, v]) => { const e = document.querySelector(`[data-men="${k}"]`); e.value = v; e.dispatchEvent(new Event('change', { bubbles: true })); }, [k, v]);
  const txt = t => t.p.evaluate(() => document.querySelector('.sheet-wrap.in .me-body').textContent.replace(/\s+/g, ' '));

  let t = await open({ settings: { theme: 'dark' } }), p = t.p;
  // no graphics chip in a test browser: pictures everywhere, nothing big fetched, no switch for something that can't be on
  r.ok(!(await t.ev('b3Can()')) && !(await t.ev('r3Can()')), 'without a graphics chip the live body stays off');
  await t.ev(seed); await p.waitForTimeout(300);
  r.ok(/See yourself in 3D/.test(await t.text('.me-in')) && await p.evaluate(() => !!document.querySelector('.me-in .b3-stage svg')), 'Progress has a card for it, with the body on it');
  await t.click('[data-a="meOpen"]', 600);
  let s = await txt(t);
  r.ok(/only a guess from your height and weight/.test(s) && /Most people guess too low/.test(s), 'before you say, body fat is a guess and says so, with a warning that people guess too low', s.slice(0, 260));
  await slide(t, 'bf', 24); await slide(t, 'ht', 184); await slide(t, 'bw', 91);
  s = await txt(t); let b = (await t.state()).body;
  r.ok(b.bf === 24 && b.ht === 184 && b.bw === 91 && !/only a guess/.test(s) && /Lean mass/.test(s) && /69 kg/.test(s) && /22 kg/.test(s), 'the sliders set height, weight and body fat, and the lean mass and fat follow', { b, s: s.slice(0, 200) });
  await type(t, 'bf', '15,5'); await type(t, 'ht', '999'); b = (await t.state()).body;
  r.ok(b.bf === 15.5 && b.ht === 184, 'numbers can be typed too, and one that can’t be right changes nothing', b);
  const said = await p.evaluate(() => document.querySelector('.me-calc').textContent.replace(/\s+/g, ' '));
  r.ok(/Ahead in your lifts: .*Chest/.test(said) && !/Quads/.test(said.split('Behind')[0]), 'the lift you’re strongest on makes its muscles bigger', said);
  await p.reload(); await p.waitForFunction(() => window.LiftingSanity); await p.waitForTimeout(500); b = (await t.state()).body;
  r.ok(b.bf === 15.5 && b.ht === 184 && b.bw === 91, 'all of it is still there after the app is closed', b);
  // the tape measure
  await t.tab('progress'); r.ok(/91 kg · 184 cm · 15\.5% body fat/.test(await t.text('.me-in')), 'the card shows your numbers', await t.text('.me-in'));
  await t.click('[data-a="meOpen"]', 500); await t.inSheet('[data-a="meTape"]', 500);
  const tape = o => p.evaluate(o => { for (const k in o) { const e = document.querySelector(`.me-tape [data-f="${k}"]`); e.value = o[k]; e.dispatchEvent(new Event('input', { bubbles: true })); } const w = document.querySelector('.me-tape'); return { out: w.querySelector('.me-out').textContent, off: w.querySelector('[data-a="use"], .btn.primary').disabled, hips: !!w.querySelector('[data-f="hip"]') }; }, o);
  const t0 = await tape({ neck: '39' }), t1 = await tape({ waist: '92' });
  // US Navy: 495 / (1.0324 - 0.19077 log10(92 - 39) + 0.15456 log10(184)) - 450 = 19.9
  r.ok(t0.off && /Fill in/.test(t0.out) && !t1.off && /About 20%/.test(t1.out) && !t1.hips, 'the tape measure works body fat out from neck and waist', { t0, t1 });
  await p.evaluate(() => document.querySelector('.me-tape .btn.primary').click()); await p.waitForTimeout(500);
  r.ok((await t.state()).body.bf === 20, 'and uses it on a tap', (await t.state()).body);
  await t.ev('closeAllSheets()'); await p.waitForTimeout(500);
  // pounds, feet and inches, and a woman's figure
  await t.ev(`(() => { state.settings.unit = 'lb'; state.body.sex = 'F'; save(); bodySprite(); render(); })()`); await p.waitForTimeout(300);
  r.ok(/200\.6 lb/.test(await t.text('.me-in')) && /6′0″/.test(await t.text('.me-in')), 'in pounds, and feet and inches', await t.text('.me-in'));
  await t.click('[data-a="meOpen"]', 500); s = await txt(t);
  r.ok(/The 3D body is a man’s for now/.test(s) && /Lean mass/.test(s), 'for a woman it says the 3D body is a man’s for now, and works out her numbers', s.slice(0, 200));
  await t.inSheet('[data-a="meTape"]', 500);
  r.ok(await p.evaluate(() => !!document.querySelector('.me-tape [data-f="hip"]')), 'and the tape measure asks for the hips too');
  const errs = [...t.errors]; await t.ctx.close();
  r.ok(!errs.length, 'no page errors', errs);

  await r.done(await open({}));
})();
