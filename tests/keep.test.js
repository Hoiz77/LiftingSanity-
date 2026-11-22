// what you change in a workout from a template is kept: one question when you finish lists the changes (exercises
// swapped, added, taken out, moved; sets added or taken out) and keeps them in the template, or Settings keeps them
// every time or never; your last session starts again in one tap, filled in to build on; and when your last session
// did more than its template, Train suggests taking that into the template
const { open, report } = require('./lib');
(async () => {
  const r = report('Keep your changes, start from your last session, and a template that catches up');
  const t = await open({ width: 393, height: 852, settings: { keypad: 'app', installHint: false } }), p = t.p;
  const tpl = () => t.ev('state.templates.find(x => x.name === "Full Body").ex.map(e => e.exId + ":" + e.sets.length)');
  const wo = () => t.ev('A().ex.map(x => x.exId + ":" + x.sets.length)');
  const toastText = () => t.text('#toast.in');
  const finish = async () => { await t.click('#workout [data-a="woFinish"]', 700); return (await t.sheetText()).replace(/\s+/g, ' '); };
  const doAll = n => t.ev(`(() => { for (const x of A().ex.slice(0, ${n})) for (const s of x.sets) { s.done = true; s.w = s.w ?? 20; s.r = s.r ?? 8; s.sec = s.sec ?? 30; } save(); renderWorkout(true); })()`);
  const closeFinish = async () => { await t.inSheet('[data-a="sheetClose"]', 700).catch(() => {}); await p.keyboard.press('Escape'); await p.waitForTimeout(400); };

  await t.start(); await p.waitForTimeout(400);
  const t0 = await tpl();
  const names = await t.ev('A().ex.map(x => getEx(x.exId).name)');
  // swap the first, take out the second, a set more on the third, a set fewer on the fourth (with the delete button),
  // one added, and the fifth moved up to second
  await t.ev('exMenu(0)'); await p.waitForTimeout(500); await t.menu('Replace exercise', 700);
  const neu = await p.evaluate(old => { const b = [...document.querySelectorAll('.sheet-wrap.in [data-a="tog"]')].find(x => x.dataset.id !== old); b.click(); return b.dataset.id; }, (await wo())[0].split(':')[0]);
  await p.waitForTimeout(700);
  await t.ev('exMenu(1)'); await p.waitForTimeout(500); await t.menu('Remove exercise', 600);
  await t.ev('A().cur = 1; renderWorkout(true)'); await p.waitForTimeout(300);
  await t.click('#workout [data-a="addSet"][data-e="1"]', 300);
  await t.ev('A().cur = 2; renderWorkout(true)'); await p.waitForTimeout(300);
  await t.click('#workout [data-a="delMode"][data-e="2"]', 300);
  await t.click('#workout [data-a="rowDel"][data-e="2"]', 400);
  await t.click('#workout .wo-nav [data-a="woAddEx"]', 700);
  const added = await p.evaluate(() => { const b = [...document.querySelectorAll('.sheet-wrap.in [data-a="tog"]')][3]; b.click(); return b.dataset.id; });
  await p.waitForTimeout(250); await t.inSheet('[data-a="done"]', 700);
  await t.ev(`(() => { const w = A(), x = w.ex.splice(3, 1)[0]; w.ex.splice(1, 0, x); save(); renderWorkout(true); })()`);
  const plan = await wo();
  r.ok(plan[0].startsWith(neu) && plan[plan.length - 1].startsWith(added) && (await tpl()).join() === t0.join(), 'during the workout the changes are in the workout only, and nothing is asked', plan.slice(0, 5));
  // only the first two are done: the rest are skipped today, not taken out
  await doAll(2);
  const ask = await finish();
  const lines = await p.evaluate(() => [...document.querySelectorAll('.sheet-wrap.in .keep-tpl li')].map(li => li.textContent));
  const sw = await p.evaluate(() => { const b = document.querySelector('.sheet-wrap.in [data-f="keepTpl"]'); return b && b.getAttribute('aria-checked'); });
  const neuName = await t.ev(`getEx('${neu}').name`), addName = await t.ev(`getEx('${added}').name`);
  r.ok(lines.includes(`${names[0]} → ${neuName}`) && lines.includes(`Took out ${names[1]}`) && lines.some(l => /^.+: \d → \d sets?$/.test(l)) && lines.includes(`Added ${addName}`) && lines.includes('New order') && sw === 'true',
    'finishing lists what you changed (swapped, taken out, sets, added, new order) with “Keep them in the template” on', lines);
  r.ok(/Keep them in “Full Body”/.test(ask), 'and names the template', ask.slice(0, 200));
  await t.inSheet('[data-a="ok"]', 1500);
  const t1 = await tpl(), said = await toastText();
  r.ok(t1.join() === plan.join() && /“Full Body” now has today’s changes\.Undo/.test(said || ''), 'kept: the template is the workout as you changed it, skipped exercises and all', { t1: t1.slice(0, 6), said });
  r.ok(!(await p.evaluate(() => document.querySelector('.sheet-wrap.in [data-a="updTpl"]'))), 'and the end screen doesn’t offer to update the template again');
  await closeFinish();
  // next time, it's there
  await t.ev(`startFromTemplate(state.templates.find(x => x.name === "Full Body").id)`); await p.waitForTimeout(600);
  r.ok((await wo()).join() === plan.join(), 'and the next workout from it starts the way you left it');
  // nothing changed: nothing to keep
  await doAll(1);
  await finish();
  r.ok(!(await p.evaluate(() => document.querySelector('.sheet-wrap.in .keep-tpl'))), 'with nothing changed, the finish question has no list');
  await t.inSheet('[data-a="ok"]', 1500); await closeFinish();
  // Undo puts it back
  await t.ev(`startFromTemplate(state.templates.find(x => x.name === "Full Body").id)`); await p.waitForTimeout(600);
  await t.click('#workout [data-a="addSet"][data-e="0"]', 300);
  await doAll(1);
  await finish(); await t.inSheet('[data-a="ok"]', 1500);
  const withSet = await tpl();
  await p.evaluate(() => document.querySelector('#toast [data-a="toastAct"]').click()); await p.waitForTimeout(400);
  r.ok(withSet[0] !== plan[0] && (await tpl()).join() === plan.join(), 'Undo after finishing puts the template back as it was', { withSet: withSet[0], back: (await tpl())[0] });
  await closeFinish();
  // switch it off: just that day
  await t.ev(`startFromTemplate(state.templates.find(x => x.name === "Full Body").id)`); await p.waitForTimeout(600);
  await t.click('#workout [data-a="addSet"][data-e="0"]', 300);
  await doAll(1);
  await finish();
  await t.inSheet('[data-a="keepTog"]', 200);
  await t.inSheet('[data-a="ok"]', 1500);
  r.ok((await tpl()).join() === plan.join(), 'switched off on the finish question, the template stays as it was');
  await closeFinish();

  // a swap after some sets are done: the done sets stay under the old one, and the template gets the new one in its place
  await t.ev(`startFromTemplate(state.templates.find(x => x.name === "Full Body").id)`); await p.waitForTimeout(600);
  const firstN = await t.ev('liftSets(A().ex[1].sets).length');
  await t.ev(`(() => { const x = A().ex[1], s = x.sets.find(s => s.t !== 'W'); for (const o of [s, partnerOf(x, s)].filter(Boolean)) { o.done = true; o.w = 20; o.r = 8; } save(); renderWorkout(true); })()`);
  await t.ev('exMenu(1)'); await p.waitForTimeout(500); await t.menu('Replace exercise', 700);
  const sw2 = await p.evaluate(() => { const b = [...document.querySelectorAll('.sheet-wrap.in [data-a="tog"]')][5]; b.click(); return b.dataset.id; });
  await p.waitForTimeout(700);
  const split2 = await wo();
  await finish(); await t.inSheet('[data-a="ok"]', 1500);
  const t3 = await tpl(), n3 = await t.ev('liftSets(state.templates.find(x => x.name === "Full Body").ex[1].sets).length');
  r.ok(split2[2].startsWith(sw2) && t3[1].startsWith(sw2 + ':') && n3 === firstN && t3.length === plan.length, 'swapped after a set was done: the template takes the new one in its place, with all its sets', { split2: split2.slice(0, 3), t3: t3.slice(0, 3), firstN, n3 });
  await closeFinish();

  // Settings: always keep (said, not asked) and just that day (nothing)
  await t.ev(`(() => { state.settings.tplKeep = 'always'; save(true); })()`);
  await t.ev(`startFromTemplate(state.templates.find(x => x.name === "Full Body").id)`); await p.waitForTimeout(600);
  const before4 = await tpl();
  await t.click('#workout [data-a="addSet"][data-e="0"]', 300); await doAll(1);
  const ask4 = await finish();
  r.ok(/They go into “Full Body”/.test(ask4) && !(await p.evaluate(() => document.querySelector('.sheet-wrap.in [data-a="keepTog"]'))), 'with “Always keep”, the finish question says the changes go in, without a switch', ask4.slice(0, 220));
  await t.inSheet('[data-a="ok"]', 1500);
  r.ok((await tpl())[0] !== before4[0], 'and they do');
  await closeFinish();
  await t.ev(`(() => { state.settings.tplKeep = 'never'; save(true); })()`);
  await t.ev(`startFromTemplate(state.templates.find(x => x.name === "Full Body").id)`); await p.waitForTimeout(600);
  const before5 = await tpl();
  await t.click('#workout [data-a="addSet"][data-e="0"]', 300); await doAll(1);
  await finish();
  r.ok(!(await p.evaluate(() => document.querySelector('.sheet-wrap.in .keep-tpl'))), 'with “Just that day”, nothing about the template is asked');
  await t.inSheet('[data-a="ok"]', 1500);
  r.ok((await tpl()).join() === before5.join(), 'and it stays as it was');
  await closeFinish();
  await t.tab('settings');
  r.ok(await p.evaluate(() => { const b = document.querySelector('[data-a="setTplKeep"].on'); return b && /Just that day/.test(b.textContent) && document.querySelectorAll('[data-a="setTplKeep"]').length === 3; }), 'Settings shows the three choices, with the one picked');
  await t.click('[data-a="setTplKeep"][data-v="ask"]', 300);
  r.ok(await t.ev('state.settings.tplKeep') === 'ask', 'and changes it');

  // your last session, one tap from Train: the same exercises, sets, weights and reps, to build on
  await t.tab('train');
  const last = await t.ev('(() => { const w = mine(state.workouts).slice(-1)[0]; return { n: state.workouts.length, name: w.name, sets: w.ex.map(x => x.exId + " " + x.sets.map(s => s.t + (s.w ?? "") + "x" + (s.r ?? "") + (s.sec ?? "")).join(",")) }; })()');
  const card = await t.text('.repeat-last');
  r.ok(/Your last session/.test(card) && card.includes(last.name) && /Start/.test(card), 'Train shows your last session by name, with Start', card);
  await t.click('[data-a="repeatLast"]', 900);
  const again = await t.ev('A().ex.map(x => x.exId + " " + x.sets.map(s => s.t + (s.w ?? "") + "x" + (s.r ?? "") + (s.sec ?? "")).join(","))');
  const none = await t.ev('A().ex.every(x => x.sets.every(s => !s.done))');
  r.ok(again.join('|') === last.sets.join('|') && none && !(await p.evaluate(() => document.querySelector('.sheet-wrap.in'))), 'one tap starts it: the same exercises, sets, weights and reps, ready to check off', { again: again.slice(0, 2), last: last.sets.slice(0, 2) });
  await t.ev('discardActive()'); await p.waitForTimeout(400);
  // from History too
  await t.ev(`workoutSheet(state.workouts[state.workouts.length - 1].id)`); await p.waitForTimeout(600);
  await t.inSheet('[data-a="repeat"]', 900);
  r.ok(await t.ev('!!A() && A().ex.length') === last.sets.length && !(await p.evaluate(() => document.querySelector('.sheet-wrap.in'))), 'Do it again in History starts it straight away too');
  await t.ev('discardActive()'); await p.waitForTimeout(400);

  // a last session that did more than its template: Train suggests taking it in
  const ft = () => t.ev('state.templates.find(x => x.name === "Full Body").ex.map(e => e.exId + ":" + workSets(e.sets))');
  const lastFrom = id => t.ev(`(() => { const tp = state.templates.find(x => x.name === 'Full Body'); const s = Date.now() - 600e3;
    const ex = tp.ex.filter((e, i) => i !== 1).slice(0, 3).map((e, i) => ({ id: 'x' + i, exId: e.exId, uni: !!e.uni, sets: e.sets.filter(o => o.t !== 'W').map((o, j) => ({ id: 's' + i + j, t: o.t, side: o.side, pair: o.pair, w: 20, r: 8, done: true })) }));
    ex[0].sets.push({ id: 'extra', t: 'N', w: 20, r: 8, done: true });
    ex.push({ id: 'new', exId: 'cable-crossover', uni: false, sets: [{ id: 'n1', t: 'N', w: 15, r: 12, done: true }] });
    state.workouts.push({ id: '${id}', name: tp.name, tplId: tp.id, start: s, end: s + 1800e3, prs: [], ex }); save(true); render(); })()`);
  const f0 = await ft();
  await lastFrom('S1'); await p.waitForTimeout(300);
  const sug = await t.text('.tpl-sug');
  const firstName = await t.ev('getEx(state.templates.find(x => x.name === "Full Body").ex[0].exId).name');
  r.ok(/Update “Full Body” to match your last session\?/.test(sug || '') && sug.includes(`${firstName}: ${f0[0].split(':')[1]} → ${+f0[0].split(':')[1] + 1} sets`) && /Added Cable Crossover/.test(sug) && !/Took out/.test(sug), 'it lists what the session did more (a set, an exercise), never what it skipped', sug);
  await t.click('[data-a="sugApply"]', 500);
  const f1 = await ft(), said2 = await toastText();
  r.ok(f1[0] === `${f0[0].split(':')[0]}:${+f0[0].split(':')[1] + 1}` && f1.includes(f0[1]) && f1[f1.length - 1] === 'cable-crossover:1' && f1.length === f0.length + 1 && /now matches your last session\.Undo/.test(said2 || '') && !(await p.$('.tpl-sug')),
    'Update template: the set and the exercise go in, the skipped exercise stays where it was', { f0: f0.slice(0, 3), f1: f1.slice(0, 3), said2 });
  await p.evaluate(() => document.querySelector('#toast [data-a="toastAct"]').click()); await p.waitForTimeout(400);
  r.ok((await ft()).join() === f0.join(), 'and Undo puts the template back');
  await t.click('[data-a="sugSkip"]', 400);
  await t.tab('progress'); await t.tab('train');
  r.ok(!(await p.$('.tpl-sug')) && (await ft()).join() === f0.join(), 'Not now puts it away for that session, and the template stays');
  await lastFrom('S2'); await p.waitForTimeout(300);
  r.ok(!!(await p.$('.tpl-sug')), 'a later session that does more brings it back');
  await t.ev(`(() => { state.settings.tplKeep = 'never'; save(true); render(); })()`); await p.waitForTimeout(200);
  r.ok(!(await p.$('.tpl-sug')), 'with “Just that day” in Settings, nothing is suggested');
  await t.ev(`(() => { state.settings.tplKeep = 'ask'; save(true); render(); })()`);
  // said no at the finish: not suggested afterwards
  await t.ev(`startFromTemplate(state.templates.find(x => x.name === "Full Body").id)`); await p.waitForTimeout(600);
  await t.click('#workout .wo-nav [data-a="woAddEx"]', 700);
  await p.evaluate(() => [...document.querySelectorAll('.sheet-wrap.in [data-a="tog"]')][7].click()); await p.waitForTimeout(250); await t.inSheet('[data-a="done"]', 700);
  await t.ev(`(() => { const w = A(); for (const x of [w.ex[0], w.ex[w.ex.length - 1]]) for (const s of x.sets) { s.done = true; s.w = 20; s.r = 8; } save(); renderWorkout(true); })()`);
  await finish(); await t.inSheet('[data-a="keepTog"]', 200); await t.inSheet('[data-a="ok"]', 1500);
  await closeFinish(); await t.tab('train');
  r.ok(!(await p.$('.tpl-sug')), 'switched off on the finish question: Train doesn’t suggest it again afterwards');

  // the old question setting goes away on loading
  r.ok(await t.ev(`(() => { const d = migrate({ settings: { tplAsk: false } }); return !('tplAsk' in d.settings) && d.settings.tplKeep === 'ask'; })()`), 'an old “ask during the workout” setting is replaced by the question at the end');
  await r.done(t);
})();
