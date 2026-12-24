// the parts that make it yours: a greeting and a line from your own training, the week as a barbell that loads up, how
// each workout felt, and your story on Progress; and what they stand on: repeating a session moves the split on,
// samples never count as yours, and what's next is always the thing in front of you
const { open, report, ENGINE } = require('./lib');
(async () => {
  const r = report('Yours: the greeting, the week’s barbell, how it felt, your story');
  const at = h => new Date(2026, 4, 13, h, 0).getTime();   // a Wednesday
  const base = { keypad: 'app', installHint: false };
  let t = await open({ width: 393, height: 852, clock: at(8), settings: base }), p = t.p;
  // n workouts of the template, days ago given, each with a lift a little heavier than the last
  const log = (t, days, more = '') => t.ev(`(() => { const tp = state.templates.find(x => x.name === 'Full Body'); state.workouts = ${JSON.stringify(days)}.map((d, i) => { const start = Date.now() - d * DAY - 3600e3; return { id: 'w' + i, name: tp.name, tplId: tp.id, start, end: start + 3000e3, prs: [], ex: [{ id: 'x' + i, exId: 'barbell-bench-press', rest: 90, uni: false, ss: null, note: '', sets: [{ id: 's' + i, t: 'N', w: 60 + i * 2.5, r: 8, rir: 2, done: true }] }] }; }); ${more} recalcPRs(); save(true); render(); })()`);
  const plates = () => p.evaluate(() => { const b = document.querySelector('.barbell'); return b && { on: b.querySelectorAll('.pl:not(.ghost)').length, ghost: b.querySelectorAll('.ghost').length, clips: b.querySelectorAll('.clip').length, hit: b.classList.contains('hit'), lands: b.classList.contains('lands') }; });
  const finish = async () => { await t.click('#workout [data-a="woFinish"]', 600); await t.inSheet('[data-a="ok"]', 1500); };
  const doOne = () => t.ev(`(() => { const x = A().ex[0]; for (const s of x.sets) { s.w = s.w ?? 20; s.r = s.r ?? 8; s.sec = s.sec ?? 30; s.done = true; } save(); renderWorkout(true); })()`);

  /* ---------- the greeting ---------- */
  await t.tab('train');
  const h1 = await t.text('.hello h1'), v0 = await t.text('.voice');
  r.ok(h1 === 'Good morning' && /first workout is ready/.test(v0), 'Train says good morning, and that your first workout is ready', { h1, v0 });
  await t.tab('settings'); await t.click('[data-a="setName"]', 500);
  await p.evaluate(() => { const i = document.querySelector('.sheet-wrap.in input'); i.value = '  Sam <b>  '; i.dispatchEvent(new Event('input', { bubbles: true })); });
  await t.inSheet('[data-a="ok"]', 500); await t.tab('train');
  r.ok(await t.text('.hello h1') === 'Good morning, Sam <b>' && !(await p.evaluate(() => document.querySelector('.hello h1 b'))), 'with a name in Settings it says it (as text, whatever is typed)', await t.text('.hello h1'));
  await log(t, [6, 4, 2]);
  const v1 = await t.text('.voice'); await t.tab('history'); await t.tab('train');
  r.ok(v1 && v1 === await t.text('.voice'), 'the line under it comes from your history and stays the same all day', v1);
  await log(t, [30, 16, 14]);
  r.ok(/been 14 days/.test(await t.text('.voice')), 'after two weeks away it welcomes you back and says to start lighter', await t.text('.voice'));
  await log(t, [4, 2, 0]);
  r.ok(/^Done for today, with a new best on 1 lift/.test(await t.text('.voice')), 'after today’s workout it says so, records and all', await t.text('.voice'));
  // nothing it says is a sample's
  await t.ev('(() => { state.workouts = []; loadSamples(); render(); })()'); await p.waitForTimeout(300);
  r.ok(/first workout is ready/.test(await t.text('.voice')), 'sample workouts don’t speak for you', await t.text('.voice'));

  /* ---------- samples step aside for your first workout ---------- */
  await t.click('[data-a="startDay"]', 800);
  r.ok(/sample workouts/.test(await t.text('#toast.in') || '') && /Session #10\/\d+ sets/.test(await t.text('#workout .wo-h')), 'your first workout is Session #1, and it says last time’s weights are the samples’', { toast: await t.text('#toast.in'), head: await t.text('#workout .wo-h') });
  await doOne(); await finish();
  r.ok(await t.ev('state.workouts.length === 1 && !state.workouts[0].demo') && /cleared/.test(await t.text('#toast') || ''), 'finishing it clears the samples: from there everything is yours', await t.text('#toast'));
  const title = await t.text('.fin-title');
  r.ok(!/#\d\d/.test(title), 'and it isn’t called your 25th', title);

  /* ---------- how it felt ---------- */
  await t.inSheet('[data-a="feel"][data-v="2"]', 400);
  const bad = await p.evaluate(() => [...document.querySelectorAll('.fin-words .chip')].map(b => b.textContent));
  await t.inSheet('[data-a="feel"][data-v="5"]', 400);
  const good = await p.evaluate(() => [...document.querySelectorAll('.fin-words .chip')].map(b => b.textContent));
  r.ok(bad.includes('Slept badly') && !bad.includes('Felt strong') && good.includes('Felt strong') && !good.includes('Slept badly') && bad.length <= 8 && good.length <= 8, 'one tap says how it felt, and the words offered fit it', { bad, good });
  await t.inSheet('[data-a="wnoteChip"]', 300);
  r.ok(await t.ev('state.workouts[0].feel === 5 && !!state.workouts[0].note'), 'the feeling and the word are saved with the workout');
  // back to Train: today's plate slides onto the bar, once
  await t.inSheet('[data-a="sheetClose"]', 350);
  const land = await plates();
  await t.tab('history'); await t.tab('train');
  const later = await plates();
  r.ok(land.lands && land.on === 2 && !later.lands && later.on === 2, 'closing the finish slides its plate onto the week’s bar, and only then', { land, later });
  await t.tab('history');
  r.ok(await p.evaluate(() => !!document.querySelector('.hist-card .hist-day .feel') && !!document.querySelector('.hist-card .hist-note') && /felt: Great/.test(document.querySelector('.hist-card').textContent)), 'History shows the day, the face and your note');
  r.ok(await t.ev(`csvText().split('\\r\\n').length > 1 ? csvText().includes('Felt (1 to 5)') && /,5(\\r?\\n|$)/.test(csvText()) : csvText().includes('Felt (1 to 5)')`), 'and the spreadsheet has it in its last column');
  await t.click('.hist-card', 600); await t.inSheet('[data-a="feel"][data-v="5"]', 400);
  r.ok(await t.ev('state.workouts[0].feel === undefined'), 'in the workout’s details, tapping the face again takes it back');
  await t.inSheet('[data-a="feel"][data-v="4"]', 400);
  await t.ev('closeAllSheets()'); await p.waitForTimeout(400);
  r.ok(await t.ev(`(() => { const o = JSON.parse(JSON.stringify(state)); o.workouts[0].feel = 9; o.settings.name = 'x'.repeat(80); const m = migrate(o); return m.workouts[0].feel === undefined && m.settings.name.length === 24; })()`), 'a feeling or a name from a damaged file is put right');
  r.ok(await t.ev('(() => { const c = copyOfWorkout(state.workouts[0]); return c.feel === undefined; })()'), 'starting it again doesn’t copy how it felt');

  /* ---------- the barbell ---------- */
  await t.tab('train');
  await log(t, []); const b0 = await plates();
  await log(t, [2, 1]); const b2 = await plates();
  await log(t, [2, 1, 0]); const b3 = await plates();
  r.ok(b0.on === 0 && b0.ghost === 6 && b2.on === 4 && b2.ghost === 2 && !b2.hit && b3.on === 6 && b3.ghost === 0 && b3.hit && b3.clips === 2, 'the week’s bar: a plate a side for each workout, outlines for what’s left, collars on when the goal is reached', { b0, b2, b3 });

  /* ---------- today first ---------- */
  await log(t, [6, 4, 2]);
  const order = await p.evaluate(() => { const y = s => { const e = document.querySelector('#view ' + s); return e ? Math.round(e.getBoundingClientRect().top + scrollY) : null; }; return { week: y('.week'), start: y('[data-a="startDay"]'), last: y('.repeat-last'), split: y('.split'), plans: y('.plans-row') }; });
  r.ok(order.week < order.start && order.start < order.last && order.last < order.split && order.split < order.plans, 'Train goes: the week, today’s workout, your last session, your split, other plans', order);
  // on iPhones, with the room the notch and the home bar take: all of Start is above the tabs before any scrolling
  if (ENGINE === 'chromium') {
    const cdp = await t.ctx.newCDPSession(p), at = p.viewportSize(), seen = {};
    await t.ev(`state.settings.name = ''; save(); render()`);
    for (const style of ['clean', 'y2k']) {
      await t.ev(`state.settings.style = '${style}'; save(); applyTheme(); render()`); await p.waitForTimeout(400);
      for (const [w, h, top, bottom] of style === 'clean' ? [[393, 852, 59, 34], [390, 844, 47, 34], [402, 874, 62, 34], [375, 812, 50, 34], [430, 932, 59, 34]] : [[393, 852, 59, 34], [430, 932, 59, 34]]) {
        await p.setViewportSize({ width: w, height: h });
        await cdp.send('Emulation.setSafeAreaInsetsOverride', { insets: { top, topMax: top, bottom, bottomMax: bottom } });
        await p.evaluate(() => scrollTo(0, 0)); await p.waitForTimeout(150);
        seen[`${style} ${w}×${h}`] = await p.evaluate(() => Math.round(document.querySelector('#tabs').getBoundingClientRect().top - document.querySelector('#view [data-a="startDay"]').getBoundingClientRect().bottom));
      }
    }
    r.ok(Object.values(seen).every(n => n >= 0), 'on an iPhone, notch and home bar included, the whole Start button is on the screen without scrolling', seen);
    await cdp.send('Emulation.setSafeAreaInsetsOverride', { insets: {} }); await p.setViewportSize(at);
    await t.ev(`state.settings.style = 'clean'; save(); applyTheme(); render()`); await p.waitForTimeout(300);
  }
  r.ok(!(await p.evaluate(() => document.querySelector('.prog'))), 'the ready-made plans are folded away while you have a split');
  await t.click('.plans-row', 700);
  r.ok(await p.evaluate(() => document.querySelectorAll('.prog').length > 5), 'one tap opens them');
  await t.ev('ui.plansOpen = false; render()');

  /* ---------- repeating a session moves the split on ---------- */
  const i0 = await t.ev('splitToday(activeSplit()).idx');
  await t.click('[data-a="repeatLast"]', 800); await doOne(); await finish();
  const after = await t.ev('(() => { const s = splitToday(activeSplit()); return { idx: s.idx, state: s.state }; })()');
  r.ok(after.state !== 'due', 'starting from your last session counts as the split’s day: it isn’t still up next afterwards', { i0, after });
  // that session did something the template doesn't have: the finish screen can add it, and what you skipped stays
  const was = await t.ev(`state.templates.find(x => x.name === 'Full Body').ex.map(e => e.exId)`);
  await t.inSheet('[data-a="updTpl"]', 500);
  const now = await t.ev(`state.templates.find(x => x.name === 'Full Body').ex.map(e => e.exId)`);
  r.ok(was.length > 10 && now.length === was.length + 1 && was.every(id => now.includes(id)) && now.includes('barbell-bench-press'), '“Update to match” on the finish screen adds what you did and keeps the exercises you skipped', { was: was.length, now: now.length });
  await t.ev('closeAllSheets()'); await p.waitForTimeout(400);

  /* ---------- in the workout ---------- */
  await log(t, [3], `state.workouts[0].ex[0].sets = [['W', 40, 10], ['W', 60, 5], ['N', 102.5, 10], ['N', 102.5, 10]].map(([t, w, r], i) => ({ id: 'q' + i, t, w, r, rir: t === 'W' ? null : 2, done: true }));`);
  await t.click('[data-a="repeatLast"]', 900);
  const wide = await p.evaluate(() => [...document.querySelectorAll('#workout .prev .last')].filter(e => e.offsetParent).map(e => [e.textContent.trim(), Math.max(...[...e.querySelectorAll('span, small'), e].map(x => x.scrollWidth - x.clientWidth))]));
  r.ok(wide.length >= 4 && wide.every(([, o]) => o <= 0) && wide.some(([s]) => /102\.5 × 10/.test(s) && /2 RIR/.test(s)), 'last time’s set fits its column whole: weight, reps, and the effort under them', wide);
  await t.click('#workout [data-a="check"]', 500).catch(() => {});
  if (!(await t.ev('A().ex[0].sets[0].done'))) { await t.ev('toggleSet(0, 0)'); await p.waitForTimeout(400); }
  r.ok(await t.ev('setAbove(A().ex[0], 1) === null'), 'a warm-up with its own numbers isn’t offered the lighter one above it');
  await t.ev('toggleSet(0, 1)'); await p.waitForTimeout(500);
  r.ok(/Next: 102\.5 × 10/.test(await t.text('#restbar') || ''), 'the rest timer says the next set’s weight and reps', await t.text('#restbar'));

  /* ---------- the library and your story ---------- */
  const day = t;
  t = await open({ width: 393, height: 852, clock: at(20), settings: base }); p = t.p;
  r.ok(/^Good evening/.test(await t.text('.hello h1') || ''), 'in the evening it says good evening', await t.text('.hello h1'));
  await t.tab('progress');
  r.ok(/It starts with the first set/.test(await t.text('.story')), 'before your first workout, Progress says what will grow there');
  await log(t, [20, 15, 10, 5, 2], 'state.workouts.forEach((w, i) => { w.feel = [2, 4, 5, 4, 3][i]; });');
  await t.tab('progress');
  const pg = await p.evaluate(() => { const y = s => { const e = document.querySelector('#view ' + s); return e ? Math.round(e.getBoundingClientRect().top + scrollY) : null; }; return { story: y('.story'), feel: y('.feel-card'), lifts: y('.lift'), charts: y('.chart-card'), term: y('.term'), reset: y('.block-card'), text: document.querySelector('.story').textContent.replace(/\s+/g, ' '), feelText: document.querySelector('.feel-card p').textContent, faces: document.querySelectorAll('.feel-line button').length }; });
  r.ok(pg.story < pg.feel && pg.feel < pg.lifts && pg.lifts < pg.charts && pg.charts < pg.term && pg.term < pg.reset, 'Progress opens with your story, then how it feels, your lifts and charts; starting over is last', pg);
  const vol = await t.ev('sum(state.workouts, workoutVolume)');
  r.ok(pg.text.includes(vol.toLocaleString('en-US')) && /5 ?workouts|workouts ?5/.test(pg.text) && /Biggest climb: Barbell Bench Press ?Est\. 1RM/.test(pg.text), 'the story adds up: weight, workouts and the lift that climbed the most', pg.text);
  r.ok(pg.faces === 5 && pg.feelText === 'You finished 3 of your last 5 feeling good or great.', 'and says how they felt, from what you tapped', pg.feelText);
  const recs = await p.evaluate(() => [...document.querySelectorAll('.pr-item')].map(e => e.textContent.replace(/\s+/g, ' ').trim()));
  r.ok(recs.length === new Set(recs.map(s => s.replace(/ · [A-Z][a-z]+ \d+.*/, '') + s.match(/[A-Z][a-z]{2} \d+/))).size && recs.some(s => /Est\. 1RM · Heaviest|Heaviest · Est\. 1RM/.test(s)), 'a lift’s records of one day are one line', recs);
  r.ok(await t.ev(`!document.querySelector('.lift-reset') && !!document.querySelector('.block-card [data-a="resetAny"]')`), 'resetting one exercise sits with starting a new block, not on every lift');
  await t.tab('library');
  const first = await p.evaluate(() => [document.querySelector('.list-h').textContent, document.querySelector('.list-h + *').textContent.replace(/\s+/g, ' ')]);
  await p.evaluate(() => { const i = document.querySelector('#libQ'); i.value = 'curl'; i.dispatchEvent(new Event('input', { bubbles: true })); }); await p.waitForTimeout(500);
  r.ok(/Yours/.test(first[0]) && /Bench Press/.test(first[1]) && !/Yours/.test(await t.text('.list-h')), 'Exercises opens with the ones you do; searching looks through all of them', { first, search: await t.text('.list-h') });
  await r.done(day, t);
})();
