// today's card on Train: him flexing with the day's muscles lit, a light for each set; once you're done, gold, with what you did
// today (never the next workout's); a rest day by night, with what's next. And it holds up without signal
const { open, report } = require('./lib');
(async () => {
  const r = report('Today’s card: up next, done for today, rest day');
  const at = h => new Date(2026, 4, 13, h, 0).getTime();
  const base = { keypad: 'app', installHint: false };
  const t = await open({ width: 390, height: 844, clock: at(18), settings: base }), p = t.p;
  // two different days, so today's can't be taken for the next one's
  const setup = state => t.ev(`(() => {
    const sp = activeSplit(), ids = sp.days.filter(d => !isRest(d)), a = tplById(ids[0]);
    const pick = m => ({ chest: 'barbell-bench-press', quads: 'barbell-full-squat' })[m];
    const mk = (name, ms) => { const tp = JSON.parse(JSON.stringify(a)); tp.id = 'p-' + name; tp.name = name; tp.ex = ms.map((m, i) => ({ ...JSON.parse(JSON.stringify(a.ex[0])), exId: pick(m), sets: [1, 2, 3].map(() => ({ t: 'N' })) })); return tp; };
    state.templates = state.templates.filter(x => !/^p-/.test(x.id)).concat(mk('Chest day', ['chest']), mk('Leg day', ['quads']));
    sp.days = ['p-Chest day', 'p-Leg day']; state.workouts = [];
    const w = (d, tpl, day, m) => ({ id: 'w' + d, name: tpl, tplId: 'p-' + tpl, splitId: sp.id, day, start: Date.now() - d * DAY - 3600e3, end: Date.now() - d * DAY - 600e3, prs: [], ex: [{ id: 'x' + d, exId: pick(m), sets: [1, 2, 3, 4].map(i => ({ id: 's' + d + i, t: 'N', w: 100, r: 10, done: true })) }] });
    sp.pos = 0; if (${JSON.stringify(state)} === 'done') { state.workouts.push(w(0, 'Chest day', 0, 'chest')); sp.pos = 1; } // finishing a workout moves the split on
    ui.tab = 'train'; render();
  })()`);
  const look = async () => { await p.waitForTimeout(500); return p.evaluate(() => {
    const s = document.querySelector('.day-stage'); if (!s) return null; const im = [...s.querySelectorAll('.pose img')];
    return { cls: s.className, text: s.textContent, lit: im.filter(i => /-[rb]\.webp/.test(i.src)).map(i => i.getAttribute('src')), bases: im.filter(i => /-0\.webp/.test(i.src)).length, whole: im.every(i => i.complete && i.naturalWidth > 100), bars: [...s.querySelectorAll('li')].map(l => l.querySelectorAll('em i').length), next: document.querySelectorAll('.upnext .ds-next').length, card: document.querySelector('.upnext').textContent, title: s.querySelector('h3').getBoundingClientRect().height, wide: document.documentElement.scrollWidth <= innerWidth }; }); };

  await setup('due'); const a = await look();
  r.ok(a && !/gold|night/.test(a.cls) && a.bases === 2 && a.whole, 'up next: him flexing, front and back, every picture loaded', a);
  r.ok(/Chest day/.test(a.text) && /Sets today/.test(a.text) && a.lit.some(u => /fdb-chest-r/.test(u)) && !a.lit.some(u => /quads-r/.test(u)), 'with the muscles of the day lit, and no others', a.lit);
  r.ok(a.bars[0] === 3, 'and one light for each set', a.bars);

  await setup('done'); const b = await look();
  r.ok(b && /gold/.test(b.cls) && /Nice work/.test(b.text) && b.bases === 1 && b.whole, 'done for today: the golden stage', b && { cls: b.cls, text: b.text });
  r.ok(b.lit.some(u => /victory-chest-r/.test(u)) && !b.lit.some(u => /quads-r/.test(u)), 'the muscles lit are the ones you trained today, not the next workout’s', b.lit);
  r.ok(!/Sets today/.test(b.text) && /4,?000/.test(b.text) && b.next === 1 && /Next up: Leg day/.test(b.card), 'it says what you did, and what’s next, once', b);
  const grey = await p.evaluate(() => [getComputedStyle(document.querySelector('.ds-him')).filter, getComputedStyle(document.querySelector('.pose')).filter]);
  r.ok(grey.every(f => f === 'none'), 'and nothing is greyed out', grey);

  // no signal, and a picture never saved: the drawn body stands in, still lit
  await p.route(/art\/pose\//, x => x.abort()); await p.evaluate(() => caches && caches.keys().then(k => Promise.all(k.map(c => caches.delete(c)))).catch(() => {}));
  await p.evaluate(() => { for (const i of document.querySelectorAll('.pose img')) i.src = i.getAttribute('src') + '?gone'; }); await p.waitForTimeout(700);
  r.ok(await p.evaluate(() => { const s = document.querySelector('.ds-him'); return !!s.querySelector('.pose.plain svg') && !s.querySelector('.pose img[src*="art/pose"]'); }), 'a picture that can’t load gives way to the drawn body, never a broken one');
  await p.unroute(/art\/pose\//);

  // calm: nothing moves with animations off
  await t.ev("state.settings.motion = false; render()"); await p.waitForTimeout(300);
  r.ok(await p.evaluate(() => document.querySelector('.day-stage').getAnimations({ subtree: true }).filter(x => x.playState === 'running').length === 0), 'with animations off, the stage is still');
  r.ok(a.wide && b.wide && !t.errors.length, 'nothing runs off the side, no errors', t.errors);
  await r.done(t);
})().catch(e => { console.log('CRASH', e); process.exit(1); });
