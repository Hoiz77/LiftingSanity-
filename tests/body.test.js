// the body in the muscle pictures: every muscle the app knows has an outline on both builds, front or back; pictures
// paint the worked muscles with soft edges; a man's or a woman's build (picked for you by women's rank standards);
// Y2K tints the body; the big pictures zoom to what's worked; cards carry the body inside them; the rank pictures
// and the rank-up screen
const { open, report } = require('./lib');
(async () => {
  const r = report('Body pictures and rank visuals');
  const t = await open({ settings: { theme: 'dark', keypad: 'app', view: 'focus' } });
  const p = t.p;

  // the outlines
  const data = await t.ev(`(() => {
    const keys = new Set();
    for (const e of LIB) for (const m of [e.m, ...e.sec]) if (!['fullbody', 'cardio', 'mobility'].includes(m)) keys.add(m);
    const miss = [];
    for (const sex of ['male', 'female']) for (const k of keys) if (!BD[sex].front[k] && !BD[sex].back[k]) miss.push(sex + ':' + k);
    const both = v => ['male', 'female'].every(s => !!BD[s][v[0]][v[1]]);
    return { n: keys.size, miss, erectors: both(['back', 'lowerback']), soleusFront: both(['front', 'calves']), calvesBack: both(['back', 'calves']), abductorsFront: both(['front', 'abductors']), adductorsFront: both(['front', 'adductors']), outerThigh: both(['back', 'quads']), size: [BD.w, BD.h] };
  })()`);
  r.ok(data.n >= 20 && !data.miss.length, `every muscle the exercises use (${data.n}) has an outline on both builds`, data.miss);
  r.ok(data.erectors && data.soleusFront && data.calvesBack && data.abductorsFront && data.adductorsFront && data.outerThigh, 'including the erectors, the soleus from the front, the outer hip and thigh, and the adductors', data);

  // the shared drawing: the light render in Clean, with its filters
  const sp = await p.evaluate(() => { const s = document.querySelector('#bd-sprite'); return s && { front: s.querySelector('#bd-front').getAttribute('href'), back: s.querySelector('#bd-back').getAttribute('href'), lit: s.querySelector('#bl-front').getAttribute('href'), halo: !!s.querySelector('#bd-halo'), hit: !!s.querySelector('#bd-hit'), outlines: s.querySelectorAll('path[id^="bm-"]').length }; });
  r.ok(sp && sp.front === 'art/body/man-front-light.webp' && sp.back === 'art/body/man-back-light.webp' && sp.lit === 'art/body/man-front-lit.webp' && sp.halo && sp.hit && sp.outlines > 25, 'the body is drawn once and shared: the shaded render, every outline and the colour filters', sp);
  const img = await p.evaluate(() => Promise.all(['man-front-light', 'man-back-lit', 'female-back-dark'].map(n => new Promise(res => { const i = new Image(); i.onload = () => res(i.naturalWidth + '×' + i.naturalHeight); i.onerror = () => res('failed'); i.src = `art/body/${n}.webp`; }))));
  r.ok(img.every(v => v === '513×986'), 'the body pictures load', img);

  // an exercise's thumbnail: the body with the main muscle lit, melting out at its edge (an outline with the soft light render in it)
  await t.tab('library'); await p.fill('#libQ', 'larsen press'); await p.waitForTimeout(400);
  const th = await p.evaluate(() => { const s = document.querySelector('#libList .ex-row .thumb svg'); if (!s) return null; const cs = [...s.querySelectorAll('[clip-path]')].map(g => document.querySelector(g.getAttribute('clip-path').slice(4, -1))); return { clips: cs.length, found: cs.every(Boolean), lit: s.querySelectorAll('use[href="#bl-front"]').length, chest: cs.some(c => c && c.querySelector('use[href="#bm-front-chest"]')), view: s.getAttribute('viewBox') }; });
  r.ok(th && th.clips >= 1 && th.found && th.lit === th.clips && th.chest && th.view === '31 8 451 451', 'an exercise’s thumbnail: the chest lit, framed on the upper body', th);
  const gl = await t.ev(`(() => { const d = document.createElement('div'); d.innerHTML = thumb('frog-pump'); return d.querySelector('svg').getAttribute('viewBox'); })()`);
  r.ok(gl === await t.ev("CROPS.male.hips"), 'the glutes get a frame of their own, so the whole muscle shows', gl);

  // an exercise with no movement picture: the details and the workout picture show the body front and back, the main muscle glowing
  await t.ev(`exerciseSheet('svend-press')`); await p.waitForTimeout(700);
  const dm = await p.evaluate(() => { const w = [...document.querySelectorAll('#sheets .sheet-wrap.in')].pop(); const m = w && w.querySelector('.exd-map'); return m && { svgs: m.querySelectorAll('svg').length, glow: m.querySelectorAll('g[filter="url(#bd-halo)"]').length }; });
  r.ok(dm && dm.svgs === 2 && dm.glow >= 1, 'an exercise’s details: the body front and back, the main muscle glowing', dm);
  await t.ev('closeAllSheets()'); await p.waitForTimeout(400);
  await t.ev(`(() => { startEmpty(); A().ex.push(wexFresh('svend-press')); A().cur = 0; save(); renderWorkout(true); })()`); await p.waitForTimeout(700);
  const hero = await p.evaluate(() => [...document.querySelectorAll('#workout .exc-hero.maps .hero-maps svg')].map(s => s.getAttribute('viewBox')));
  r.ok(hero.length === 2 && hero.every(v => v === '31 8 451 451'), 'in a workout, the picture zooms to the part of the body that’s worked, front and back', hero);

  // a woman's build: chosen in Settings, or picked by women's rank standards
  await t.ev(`(() => { state.settings.figure = 'female'; save(); bodySprite(); renderWorkout(true); })()`); await p.waitForTimeout(300);
  const fem = await p.evaluate(() => ({ href: document.querySelector('#bd-front').getAttribute('href'), hero: document.querySelector('#workout .exc-hero.maps svg').getAttribute('viewBox') }));
  r.ok(fem.href === 'art/body/female-front-light.webp' && fem.hero === '61 36 391 391', 'with a woman’s build the pictures switch body, with framing to fit it', fem);
  await t.ev(`(() => { delete state.settings.figure; state.body = { sex: 'F', bw: 60, age: null, at: Date.now(), log: [] }; save(); bodySprite(); })()`);
  r.ok(await t.ev('figSex()') === 'female', 'with no choice made, women’s rank standards pick a woman’s build');
  await t.ev(`(() => { state.body = null; save(); bodySprite(); render(); })()`);
  await t.tab('settings');
  const seg = await p.evaluate(() => [...document.querySelectorAll('[data-a="setFigure"]')].map(b => b.textContent.trim() + (b.classList.contains('on') ? '*' : '')));
  r.ok(seg.join('|') === 'Man*|Woman', 'Settings → Look → Body in pictures: Man or Woman', seg);
  await t.click('[data-a="setFigure"][data-v="female"]', 400);
  r.ok((await t.state()).settings.figure === 'female' && await p.evaluate(() => document.querySelector('#bd-back').getAttribute('href')) === 'art/body/female-back-light.webp', 'picking Woman switches every picture and is kept');
  await t.click('[data-a="setFigure"][data-v="male"]', 400);

  // Y2K: the dark render, tinted in its own colours
  await t.click('[data-a="setStyle"][data-v="y2k"]', 600);
  const y = await p.evaluate(() => ({ href: document.querySelector('#bd-front').getAttribute('href'), base: !!document.querySelector('#bd-base'), tinted: !!document.querySelector('.thumb svg use[filter="url(#bd-base)"], .exc-hero svg use[filter="url(#bd-base)"]') }));
  r.ok(y.href === 'art/body/man-front-dark.webp' && y.base && y.tinted, 'Y2K tints the body in its own colours', y);
  await t.click('[data-a="setStyle"][data-v="clean"]', 600);

  // a card carries the body inside it, so the shared picture has it
  const card = await t.ev(`(async () => { const c = cardCtx('muscles', 'x'), svg = cardFrame(c, cardBody(c, 'front', { chest: 1, frontdelts: .5 }, 40, 80, 280)); const out = await inlineArt(svg); return { clips: (svg.match(/<clipPath /g) || []).length, inlined: /data-body="1" href="data:image\\/webp;base64,/.test(out), left: /data-body="1" href="art\\//.test(out) }; })()`);
  r.ok(card.clips >= 2 && card.inlined && !card.left, 'a card carries the body picture inside it, so sharing it as a picture keeps the body', card);

  // the ranks: nine pictures of the 3D ones, big and small, and a movement's two pictures for every exercise that has one
  const em = await t.ev(`(async () => { const size = u => new Promise(res => { const i = new Image(); i.onload = () => res(i.naturalWidth); i.onerror = () => res(0); i.src = u; });
    const big = await Promise.all(RK.TIERS.map((x, i) => size(rankImg(i)))), small = await Promise.all(RK.TIERS.map((x, i) => size(rankImg(i, true))));
    const pics = [...new Set(LIB.flatMap(e => artOf(e.id) || []))], bad = []; for (const u of pics) if (!(await size(u))) bad.push(u);
    return { big: big.every(w => w >= 300), small: small.every((w, i) => w && w < big[i]), pics: pics.length, bad, drawn: LIB.filter(e => artOf(e.id)).length, all: LIB.length }; })()`);
  r.ok(em.big && em.small, 'every rank has its picture, and a small one for lists', em);
  r.ok(em.pics >= 150 && !em.bad.length && em.drawn > em.all * .6, 'exercises show the 3D body doing the movement: every picture is there', em);

  // the rank-up screen without live 3D: the old rank, the new one, rings of light and sparks
  await t.ev(`rankTakeover([3, 4], getEx('barbell-bench-press'))`); await p.waitForTimeout(200);
  const fx = await p.evaluate(() => { const f = document.querySelector('#rankfx:not([hidden])'); return f && { old: !!f.querySelector('.rkfx-old .rank-e img[alt="Gold"]'), now: !!f.querySelector('.rkfx-new .rank-e img[alt="Platinum"]'), rings: f.querySelectorAll('.rkfx-ring').length, sparks: f.querySelectorAll('.rkfx-sparks i').length, text: f.textContent.replace(/\s+/g, ' ') }; });
  r.ok(fx && fx.old && fx.now && fx.rings === 2 && fx.sparks === 16 && /Rank up/.test(fx.text) && /Platinum/.test(fx.text), 'a rank-up: the old rank breaks, the new one lands with rings of light and sparks', fx);
  await t.ev('rankfxHide()'); await p.waitForTimeout(500);

  // the key under the details' map: the main muscle first, each one lights up on the body when tapped
  await t.ev(`exerciseSheet('lever-shoulder-press')`); await p.waitForTimeout(800);
  const key = await p.evaluate(() => { const s = document.querySelector('.sheet-wrap.in'); return { chips: [...s.querySelectorAll('.mkey .mchip')].map(c => c.textContent.trim()), main: (s.querySelector('.mchip.main') || {}).dataset?.m, layers: [...new Set([...s.querySelectorAll('.exd-map g[data-m]')].map(g => g.dataset.m))] }; });
  r.ok(key.main === 'frontdelts' && /^Front delts\s*main$/i.test(key.chips[0]) && key.chips.includes('Triceps') && key.layers.includes('triceps') && key.layers.includes('frontdelts'), 'the details’ key: the main muscle first, then its helpers, each with its own layer on the map', key);
  await t.inSheet('[data-a="hlMuscle"][data-m="triceps"]', 250);
  const lit = await p.evaluate(() => { const m = document.querySelector('.sheet-wrap.in .exd-map'); return { hl: m.dataset.hl, lit: [...m.querySelectorAll('g.lit')].map(g => g.dataset.m), dim: +getComputedStyle(m.querySelector('g[data-m="frontdelts"]')).opacity, on: document.querySelector('.sheet-wrap.in [data-m="triceps"][aria-pressed="true"]') !== null }; });
  r.ok(lit.hl === 'triceps' && lit.lit.length && lit.lit.every(x => x === 'triceps') && lit.dim < 0.3 && lit.on, 'tapping Triceps lights them on the body and dims the rest', lit);
  await t.inSheet('[data-a="hlMuscle"][data-m="triceps"]', 250);
  r.ok(await p.evaluate(() => !document.querySelector('.sheet-wrap.in .exd-map').dataset.hl), 'a second tap puts it back');
  await t.ev('closeAllSheets()'); await p.waitForTimeout(400);
  const fb = await t.ev(`(LIB.find(e => e.m === 'fullbody') || {}).id`);
  await t.ev(`exerciseSheet(${JSON.stringify(fb)})`); await p.waitForTimeout(800);
  const fk = await p.evaluate(() => { const s = document.querySelector('.sheet-wrap.in'); const ids = [...s.querySelectorAll('.mkey [data-a="hlMuscle"]')].map(c => c.dataset.m); const layers = new Set([...s.querySelectorAll('.exd-map g[data-m]')].map(g => g.dataset.m)); return { plain: !!s.querySelector('.mkey .mchip.plain'), ids, all: ids.every(m => layers.has(m)) }; });
  r.ok(fk.plain && fk.ids.length >= 4 && fk.all, 'a full-body exercise: “Full body” as a label, and a chip for every muscle painted on the map', { fb, ...fk });
  await t.ev('closeAllSheets()'); await p.waitForTimeout(300);
  await r.done(t);
})();
