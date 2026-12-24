/* Lifting Sanity: a lifting log that lives on your device. */
'use strict';
(function () {

/* ============================== Reference data ============================== */

const KG_LB = 2.20462262;
const DAY = 864e5;

const MUSCLES = {
  chest: 'Chest', lats: 'Lats', upperback: 'Upper back', traps: 'Traps', lowerback: 'Lower back',
  frontdelts: 'Front delts', sidedelts: 'Side delts', reardelts: 'Rear delts',
  biceps: 'Biceps', triceps: 'Triceps', forearms: 'Forearms', abs: 'Abs', obliques: 'Obliques',
  quads: 'Quads', hamstrings: 'Hamstrings', glutes: 'Glutes', calves: 'Calves',
  adductors: 'Adductors', abductors: 'Abductors', neck: 'Neck', fullbody: 'Full body',
  cardio: 'Cardio', mobility: 'Mobility'
};
const GROUPS = [
  ['chest', 'Chest', ['chest']],
  ['back', 'Back', ['lats', 'upperback', 'traps', 'lowerback']],
  ['shoulders', 'Shoulders', ['frontdelts', 'sidedelts', 'reardelts']],
  ['arms', 'Arms', ['biceps', 'triceps', 'forearms']],
  ['core', 'Core', ['abs', 'obliques']],
  ['legs', 'Legs', ['quads', 'hamstrings', 'glutes', 'calves', 'adductors', 'abductors']],
  ['other', 'More', ['fullbody', 'cardio', 'mobility', 'neck']]
];
const EQUIP = {
  barbell: 'Barbell', dumbbell: 'Dumbbell', kettlebell: 'Kettlebell', cable: 'Cable', machine: 'Machine',
  smith: 'Smith machine', ezbar: 'EZ bar', trapbar: 'Trap bar', specialty: 'Specialty bar',
  bodyweight: 'Bodyweight', band: 'Band', plate: 'Plate', landmine: 'Landmine', medball: 'Medicine ball',
  suspension: 'Rings / TRX', sled: 'Sled', cardio: 'Cardio machine', other: 'Other'
};
const KINDS = {
  wr: 'Weight and reps', bw: 'Reps, optional added weight', aw: 'Reps with assistance',
  dur: 'Time', wdur: 'Weight and time', dist: 'Distance and time', wdist: 'Weight and distance'
};
const SET_TYPES = {
  N: { label: 'Working set', short: '', desc: 'A normal set. Counts toward volume, sets and records.' },
  W: { label: 'Warm-up', short: 'W', desc: 'Left out of volume, set counts and records.' },
  T: { label: 'Top set', short: 'T', desc: 'Your heaviest set of the day.' },
  B: { label: 'Back-off set', short: 'B', desc: 'Lighter sets after the top set.' },
  D: { label: 'Drop set', short: 'D', desc: 'Straight after a set, with less weight.' },
  F: { label: 'To failure', short: 'F', desc: 'Taken until no more reps are possible.' },
  A: { label: 'AMRAP', short: 'A', desc: 'As many reps as possible at a set weight.' },
  RP: { label: 'Rest-pause', short: 'RP', desc: 'Short pauses inside the set for extra reps.' },
  M: { label: 'Myo-reps', short: 'M', desc: 'An activation set, then mini-sets with brief rests.' },
  C: { label: 'Cluster set', short: 'C', desc: 'Reps split into small clusters with short rests.' },
  P: { label: 'Partial reps', short: 'P', desc: 'Partial range of motion. Not used for records.' },
  E: { label: 'Negatives', short: 'E', desc: 'Slow lowering only. Not used for records.' }
};
const TYPE_ORDER = ['N', 'W', 'T', 'B', 'D', 'F', 'A', 'RP', 'M', 'C', 'P', 'E'];
const NO_RECORD = new Set(['W', 'P', 'E']);
const BAR_EQUIP = new Set(['barbell', 'ezbar', 'trapbar', 'smith', 'specialty']);
const REST_PRESETS = [30, 45, 60, 75, 90, 120, 150, 180, 240, 300];
const PLATE_COLORS = { 25: 'red', 20: 'blue', 15: 'yellow', 10: 'green', 5: 'white', 2.5: 'red', 1.25: 'steel', 0.5: 'steel' };
// in Arabic, the names in these lists are shown translated (exercise names stay as they are)
for (const k in MUSCLES) MUSCLES[k] = T(MUSCLES[k]);
for (const g of GROUPS) g[1] = T(g[1]);
for (const k in EQUIP) EQUIP[k] = T(EQUIP[k]);
for (const k in KINDS) KINDS[k] = T(KINDS[k]);
for (const k in SET_TYPES) { SET_TYPES[k].label = T(SET_TYPES[k].label); SET_TYPES[k].desc = T(SET_TYPES[k].desc); }
// with Arabic terms, set letters are the first letter of the Arabic word (إحماء for a warm-up, فشل for failure…)
const AR_SHORT = { W: 'إ', T: 'ث', B: 'خ', D: 'ن', F: 'ف', A: 'ق', RP: 'ر', M: 'م', C: 'ع', P: 'ج', E: 'س' };
if (window.AR_TERMS) for (const k in AR_SHORT) SET_TYPES[k].short = AR_SHORT[k];

const slug = s => s.toLowerCase().replace(/['’]/g, '').replace(/[^a-z0-9]+/g, '-').replace(/^-+|-+$/g, '');
const parseLib = text => text.trim().split('\n').map(line => {
  const [name, m, eq, k, sec, fl] = line.split('|').map(x => (x || '').trim());
  return { id: slug(name), name, m, eq, k, sec: sec ? sec.split(',') : [], uni: (fl || '').includes('u') };
});
const LIB = parseLib(window.FORGE_LIBRARY);
const LIB_MAP = new Map(LIB.map(e => [e.id, e]));
// the open exercises-dataset adds ~1,200 more; names already in the curated list keep the curated entry
// the extra library lists squats, leg presses and lunges with the glutes as the main muscle; they're quads-first
// lifts (the core library has them that way), with the glutes helping. A few others are put right too
const uniq = a => [...new Set(a)];
const MUSCLE_FIX = { 'dumbbell-neutral-grip-bench-press': ['chest', ['triceps', 'frontdelts']], 'dumbbell-twisting-bench-press': ['chest', ['triceps', 'frontdelts']], 'chin-ups-narrow-parallel-grip': ['lats', ['biceps', 'upperback']] };
function fixMuscles(e) {
  const n = e.name.toLowerCase(), mixed = /curl|extension|press .*|row|twist|swing|pass through|bowling|stretch|jump|high knees|kick|calf|thrust/;
  if (e.m === 'glutes' && (/squat|leg press|lunge/.test(n)) && !mixed.test(n.replace(/leg press/, '')) && !/curtsy|\blateral|sumo|sissy/.test(n)) {
    e.m = 'quads';
    e.sec = uniq(['glutes', ...(/squat|leg press/.test(n) ? ['adductors'] : []), ...e.sec.filter(x => !['quads', 'glutes', 'hamstrings', 'calves'].includes(x))]);
  }
  if (MUSCLE_FIX[e.id]) [e.m, e.sec] = [MUSCLE_FIX[e.id][0], [...MUSCLE_FIX[e.id][1]]];
  return e;
}
for (const e of window.LS_EXTRA ? parseLib(window.LS_EXTRA) : []) if (!LIB_MAP.has(e.id)) { fixMuscles(e); LIB.push(e); LIB_MAP.set(e.id, e); }
// with Arabic names chosen, each exercise shows its Arabic name; the English one stays on it (e.en) for search,
// the science notes and video links
if (window.AR_NAMES && window.LS_AR_NAMES) for (const e of LIB) { e.en = e.name; e.name = window.LS_AR_NAMES[e.id] || e.name; }
// how-to steps are big and only shown in exercise details: fetched (or read from the page) the first time they're wanted
let STEPS = null, stepsLoading = null;
function loadSteps() {
  if (STEPS) return Promise.resolve(STEPS);
  if (!stepsLoading) {
    const inline = document.getElementById('ls-steps');
    stepsLoading = (inline ? Promise.resolve().then(() => JSON.parse(inline.textContent)) : fetch('steps.json').then(r => r.json()))
      .then(d => (STEPS = d)).catch(() => { stepsLoading = null; return null; });
  }
  return stepsLoading;
}
const PROGRAMS = window.FORGE_PROGRAMS;
// the machine version's swaps, by exercise id: barbell and dumbbell lifts for machines that do the same job
const MACHINE_SWAPS = new Map(Object.entries(window.FORGE_MACHINE_SWAPS || {}).map(([k, v]) => [slug(k), v.map(slug).filter(id => LIB_MAP.has(id))]));
const lineEx = line => slug(line.split('|')[0].trim());
// names the app gives things (a plan's name, note and days, a new workout's or split's name) are saved in the language
// of the moment; these are their English originals, so a saved one can be shown in the language chosen now
const NAMED = new Set(['Morning workout', 'Afternoon workout', 'Evening workout', 'Logged workout', 'New template', 'Template', 'My split']);
for (const p of PROGRAMS) { NAMED.add(p.name); if (p.note) NAMED.add(p.note); for (const d of p.days) if (Array.isArray(d)) NAMED.add(d[0]); }
// any language's version of one of those names → its English original (a version two names share is left alone)
const NAME_KEY = new Map();
for (const k of NAMED) for (const v of new Set([k, (window.LS_AR || {})[k], (window.LS_AR_FULL || {})[k]])) if (typeof v === 'string') NAME_KEY.set(v, NAME_KEY.has(v) && NAME_KEY.get(v) !== k ? null : k);
const relabel = s => { const k = typeof s === 'string' ? NAME_KEY.get(s) : null; return k ? T(k) : s; };
// ready-made plans in the chosen language: their names, notes and day names (the exercises keep their names)
for (const p of PROGRAMS) {
  p.name = T(p.name); p.about = T(p.about); p.freq = T(p.freq);
  for (const k of ['note', 'short', 'why']) if (p[k]) p[k] = T(p[k]);
  for (const d of p.days) if (Array.isArray(d)) d[0] = T(d[0]);
  // a machine version when the plan has lifts to swap (not the plan for home)
  p.machine = p.kit !== 'home' && p.days.some(d => Array.isArray(d) && typeof d[1] === 'string' && d[1].trim().split('\n').some(l => MACHINE_SWAPS.has(lineEx(l))));
}

/* ============================== Utilities ============================== */

const $ = (s, r = document) => r.querySelector(s);
const $$ = (s, r = document) => [...r.querySelectorAll(s)];
const esc = s => String(s ?? '').replace(/[&<>"']/g, c => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' }[c]));
const uid = () => Date.now().toString(36) + Math.random().toString(36).slice(2, 8);
const sum = (arr, f) => arr.reduce((a, x) => a + (f ? f(x) : x), 0);
const clone = o => JSON.parse(JSON.stringify(o));
const pad2 = n => String(n).padStart(2, '0');
const inFrame = (() => { try { return window.self !== window.top; } catch (e) { return true; } })();

function trimNum(v, d = 2) { const f = 10 ** d; return String(Math.round(v * f) / f); }
// a phone keyboard in Arabic (or Persian) can type ٨٢٫٥: the same number as 82.5
const latinDigits = str => String(str).replace(/[\u0660-\u0669]/g, d => d.charCodeAt(0) - 0x660).replace(/[\u06F0-\u06F9]/g, d => d.charCodeAt(0) - 0x6F0).replace(/\u066B/g, '.').replace(/\u066C/g, '');
function parseNum(str) {
  if (str == null || String(str).trim() === '') return null;
  // 62,5 is 62.5; with both marks the last one is the decimal point (1,000.5 or 1.000,5); 1,000 is a thousand
  let s = latinDigits(str).trim();
  if (s.includes(',') && s.includes('.')) s = s.lastIndexOf(',') > s.lastIndexOf('.') ? s.replace(/\./g, '').replace(',', '.') : s.replace(/,/g, '');
  else if (/^\d{1,3}(,\d{3})+$/.test(s)) s = s.replace(/,/g, '');
  else s = s.replace(',', '.');
  const v = parseFloat(s);
  return isFinite(v) ? v : null;
}
// units, effort scales and side letters as shown: in Arabic when Arabic terms are chosen; what's saved never changes
const TERMS = { kg: 'كغ', lb: 'رطل', km: 'كم', mi: 'ميل', m: 'م', yd: 'ياردة', RIR: 'احتياط', RPE: 'الجهد', L: 'يس', R: 'يم', k: ' ألف', M: ' مليون' };
const term = x => (window.AR_TERMS && TERMS[x]) || x;
const isLb = () => state.settings.unit === 'lb';
const U = () => term(state.settings.unit);
function dispW(kg) { if (kg == null) return ''; return trimNum(isLb() ? kg * KG_LB : kg, isLb() ? 1 : 2); }
function toKg(v) { return v == null ? null : (isLb() ? v / KG_LB : v); }
function fmtW(kg, d) { return (d == null ? dispW(kg) : trimNum(isLb() ? kg * KG_LB : kg, d)) + ' ' + U(); }
function compact(v) {
  if (v >= 1e6) return trimNum(v / 1e6, 1) + term('M');
  if (v >= 1e5) return trimNum(v / 1e3, 0) + term('k');
  if (v >= 1e4) return trimNum(v / 1e3, 1) + term('k');
  return Math.round(v).toLocaleString(LOC);
}
function fmtVol(kg) { return compact(isLb() ? kg * KG_LB : kg) + ' ' + U(); }
function distUnit(k) { return term(k === 'wdist' ? (isLb() ? 'yd' : 'm') : (isLb() ? 'mi' : 'km')); }
function dispDist(m, k) {
  if (m == null) return '';
  if (k === 'wdist') return trimNum(isLb() ? m * 1.0936133 : m, 0);
  return trimNum(isLb() ? m / 1609.344 : m / 1000, 2);
}
function toMeters(v, k) {
  if (v == null) return null;
  if (k === 'wdist') return isLb() ? v / 1.0936133 : v;
  return isLb() ? v * 1609.344 : v * 1000;
}
function fmtClock(sec) {
  sec = Math.max(0, Math.floor(sec));
  const h = Math.floor(sec / 3600), m = Math.floor(sec % 3600 / 60), s = sec % 60;
  return h ? `${h}:${pad2(m)}:${pad2(s)}` : `${m}:${pad2(s)}`;
}
// "45" is 45 s, "130" is 1:30, "1:30" is 1:30, like a microwave keypad
function parseTime(str) {
  if (str == null) return null;
  str = latinDigits(str).trim();
  if (!str) return null;
  if (str.includes(':')) {
    const parts = str.split(':').map(p => parseInt(p, 10) || 0);
    return parts.reduce((a, p) => a * 60 + p, 0);
  }
  const digits = str.replace(/\D/g, '');
  if (!digits) return null;
  if (digits.length <= 2) return +digits;
  const s = +digits.slice(-2), rest = digits.slice(0, -2);
  if (rest.length <= 2) return +rest * 60 + s;
  return +rest.slice(0, -2) * 3600 + +rest.slice(-2) * 60 + s;
}
function fmtRest(sec) { return sec < 60 ? (window.AR_TERMS ? `${sec} ث` : `${sec}s`) : fmtClock(sec); }
function fmtDuration(ms) {
  const min = Math.max(1, Math.round(ms / 60000));
  return min >= 60 ? T('{h}h {m}m', { h: Math.floor(min / 60), m: pad2(min % 60) }) : T('{n} min', { n: min });
}
const dfmt = (ts, o) => new Date(ts).toLocaleDateString(LOC, o);
const fmtDate = ts => dfmt(ts, { weekday: 'short', day: 'numeric', month: 'short' });
const fmtDateY = ts => dfmt(ts, { day: 'numeric', month: 'short', year: 'numeric' });
const fmtShort = ts => dfmt(ts, { day: 'numeric', month: 'short' });
const fmtTime = ts => new Date(ts).toLocaleTimeString(LOC, { hour: 'numeric', minute: '2-digit' });
function dayStart(ts) { const d = new Date(ts); d.setHours(0, 0, 0, 0); return d.getTime(); }
function weekStart(ts) { const d = new Date(ts); d.setHours(0, 0, 0, 0); d.setDate(d.getDate() - (d.getDay() + 6) % 7); return d.getTime(); }
function relDay(ts) {
  const n = Math.round((dayStart(Date.now()) - dayStart(ts)) / DAY);
  if (n <= 0) return T('today');
  if (n === 1) return T('yesterday');
  if (n < 7) return TN(n, '{n} day ago', '{n} days ago');
  if (n < 14) return T('last week');
  if (n < 60) return TN(Math.round(n / 7), '{n} week ago', '{n} weeks ago');
  return fmtDateY(ts);
}
// today's date as you see it on the phone (not in UTC, which is a day off late at night), for file names
const fileDay = (ts = Date.now()) => toLocalInput(ts).slice(0, 10);
function toLocalInput(ts) { const d = new Date(ts); return new Date(ts - d.getTimezoneOffset() * 60000).toISOString().slice(0, 16); }
// estimated 1RM (Epley), only from sets of 1 to 12 reps with a positive weight: higher-rep sets still count as
// training, records for weight, reps and volume, they just don't feed this estimate (it gets unreliable past ~12)
const E1RM_MAX_REPS = 12;
const e1rm = (w, r) => !(w > 0) || !(r >= 1) || r > E1RM_MAX_REPS ? 0 : (r === 1 ? w : w * (1 + r / 30));

/* ============================== Icons ============================== */

const ICONS = {
  dumbbell: 'M6.5 6.5v11M17.5 6.5v11M3.5 9v6M20.5 9v6M6.5 12h11',
  clock: 'M12 3a9 9 0 1 0 0 18a9 9 0 1 0 0-18M12 7.5V12l3 2',
  list: 'M9 6h11M9 12h11M9 18h11M4.5 6h.01M4.5 12h.01M4.5 18h.01',
  chart: 'M4 4v16h16M8 15l3.5-4 3 2.5L19 8',
  lock: 'M7 11V8a5 5 0 0 1 10 0v3M5.5 11h13v9.5h-13zM12 15v2',
  sliders: 'M4 7h9M17 7h3M4 17h3M11 17h9M15 5v4M9 15v4',
  plus: 'M12 5v14M5 12h14',
  check: 'M5 12.5l4.5 4.5L19 7',
  x: 'M6 6l12 12M18 6L6 18',
  dots: 'M6 12h.01M12 12h.01M18 12h.01',
  left: 'M15 6l-6 6 6 6',
  right: 'M9 6l6 6-6 6',
  down: 'M6 9l6 6 6-6',
  up: 'M6 15l6-6 6 6',
  timer: 'M12 6a8 8 0 1 0 0 16a8 8 0 1 0 0-16M12 10v4M10 2.5h4M18.5 6.5l1.5-1.5',
  play: 'M8 5.5v13l10.5-6.5z',
  pause: 'M7.5 5.5h3v13h-3zM13.5 5.5h3v13h-3z',
  trash: 'M4 7h16M10 11v6M14 11v6M6 7l1 13h10l1-13M9 7V4h6v3',
  edit: 'M4 20h4L19 9l-4-4L4 16v4zM13.5 6.5l4 4',
  order: 'M8 5v14M8 5L5 8M8 5l3 3M16 19V5M16 19l-3-3M16 19l3-3',
  copy: 'M9 9h11v11H9zM5 15H4V4h11v1',
  search: 'M11 4a7 7 0 1 0 0 14a7 7 0 1 0 0-14M20 20l-4-4',
  trophy: 'M8 21h8M12 17v4M7 4h10v5a5 5 0 0 1-10 0zM17 6h3v1a3 3 0 0 1-3 3M7 6H4v1a3 3 0 0 0 3 3',
  reset: 'M4 12a8 8 0 1 0 2.4-5.7L4 8.5M4 4v4.5h4.5',
  archive: 'M3 5h18v4H3zM5 9v10h14V9M10 13h4',
  external: 'M14 4h6v6M20 4l-9 9M18 14v6H4V6h6',
  swap: 'M7 4L3 8l4 4M3 8h14M17 20l4-4-4-4M21 16H7',
  calendar: 'M4 6h16v14H4zM4 10h16M9 3v4M15 3v4',
  note: 'M6 4h12v16H6zM9 9h6M9 13h6M9 17h3',
  link: 'M10 14a4 4 0 0 0 5.7 0l3-3a4 4 0 0 0-5.7-5.7l-1 1M14 10a4 4 0 0 0-5.7 0l-3 3a4 4 0 0 0 5.7 5.7l1-1',
  plate: 'M12 3a9 9 0 1 0 0 18a9 9 0 1 0 0-18M12 9.5a2.5 2.5 0 1 0 0 5a2.5 2.5 0 1 0 0-5',
  flame: 'M12 3c1 4 5 5.5 5 10a5 5 0 0 1-10 0c0-2.2 1-3.6 2.3-4.6.1 2 .9 3.2 2.2 3.6-.4-3.4.3-6.4.5-9z',
  download: 'M12 4v11M7 10.5l5 5 5-5M5 20h14',
  upload: 'M12 16V5M7 9.5l5-5 5 5M5 20h14',
  side: 'M8 4v16M16 4v16M3 12h5M16 12h5',
  layout: 'M4 5h16v14H4zM10 5v14',
  rows: 'M4 6h16M4 12h16M4 18h16',
  flask: 'M9 3h6M10 3v6l-5.4 9.5A2 2 0 0 0 6.3 21.5h11.4a2 2 0 0 0 1.7-3L14 9V3M7.2 15h9.6',
  pin: 'M9 4h6M10 4v6l-3 4h10l-3-4V4M12 14v6',
  undo: 'M9 14L4 9l5-5M4 9h10a6 6 0 0 1 0 12h-3',
  share: 'M12 3v12M7.5 7.5L12 3l4.5 4.5M5 12v8h14v-8',
  info: 'M12 3a9 9 0 1 0 0 18a9 9 0 1 0 0-18M12 11v6M12 7.5h.01',
  grip: 'M9 6h.01M15 6h.01M9 12h.01M15 12h.01M9 18h.01M15 18h.01',
  backspace: 'M9 5h11v14H9l-6-7zM12 9.5l5 5M17 9.5l-5 5',
  camera: 'M4 8h3.5l2-3h5l2 3H20v11H4zM12 10.5a3.5 3.5 0 1 0 0 7a3.5 3.5 0 1 0 0-7',
  same: 'M12 4v12M7 11l5 5 5-5M6 20h12',
  repeat: 'M17 2l4 4-4 4M3 11V9a3 3 0 0 1 3-3h15M7 22l-4-4 4-4M21 13v2a3 3 0 0 1-3 3H3',
  minus: 'M5 12h14',
  moon: 'M20 14.5A8 8 0 0 1 9.5 4a8 8 0 1 0 10.5 10.5z'
};
const THICK = new Set(['dots', 'grip']);
// each icon is marked with its name, so arrows can be turned round for right-to-left reading
const icon = (n, cls = '') => `<svg class="i i-${n} ${THICK.has(n) ? 'thick ' : ''}${cls}" viewBox="0 0 24 24" aria-hidden="true"><path d="${ICONS[n]}"/></svg>`;

/* ============================== Exercise pictures ============================== */

// The body in every muscle picture is a shaded anatomy render, front and back, with a man's or a woman's build (body.js
// says where it's from). Each muscle has an outline on it. A muscle is painted by showing the render through its outline
// with a colour filter, so its own shading, its fibres and the lines between muscles still show through the colour.
// (with body.js missing, the pictures are blank instead of the app not starting)
const BD = window.LS_BODY || { w: 513, h: 986, male: { front: {}, back: {} }, female: { front: {}, back: {} } };
const BD_BOX = `0 0 ${BD.w} ${BD.h}`;
const figSex = () => state.settings.figure || (state.body && state.body.sex === 'F' ? 'female' : 'male');
const bodyImg = (view, src, sex = figSex()) => `art/body/${sex === 'male' ? 'man' : sex}-${view}-${src}.webp`;
// each render's middle grey: the dark render is for dark backgrounds, the light one for light. "lit" is the picture of the
// muscles alone, as they are when lit: soft towards every edge, brightest in the belly
const BD_MID = { dark: 0.46, light: 0.62, lit: 0.36 };
// a colour filter that lays colours over the render's dark to light: stops are [0…1, '#hex']
const LUM = '0.299 0.587 0.114 0 0 0.299 0.587 0.114 0 0 0.299 0.587 0.114 0 0 0 0 0 1 0';
function rampFilter(id, stops) {
  const ch = [[], [], []], S = stops.map(([t, c]) => [t, hexRgb(c)]);
  for (let i = 0; i <= 24; i++) {
    const t = i / 24;
    let k = 1;
    while (k < S.length - 1 && t > S[k][0]) k++;
    const [t0, a] = S[k - 1], [t1, b] = S[k], f = Math.min(1, Math.max(0, (t - t0) / (t1 - t0)));
    for (let j = 0; j < 3; j++) ch[j].push(+((a[j] + (b[j] - a[j]) * f) / 255).toFixed(3));
  }
  return `<filter id="${id}" x="0" y="0" width="1" height="1" color-interpolation-filters="sRGB"><feColorMatrix values="${LUM}"/><feComponentTransfer>${['R', 'G', 'B'].map((n, j) => `<feFunc${n} type="table" tableValues="${ch[j].join(' ')}"/>`).join('')}</feComponentTransfer></filter>`;
}
// a lit muscle in one colour, exactly as the live 3D body lights it (measured from it), from the lines between its fibres
// to where it catches the light
const HIT_RAMP = [[0, -.31, .05], [.1, -.21, .09], [.2, -.11, .12], [.3, -.04, .17], [.4, 0, .22], [.5, 0, .29], [.6, 0, .36], [.7, 0, .43], [.8, 0, .5], [.9, 0, .57], [1, 0, .64]];
const hitRamp = c => HIT_RAMP.map(([t, dark, white]) => [t, mixHex(mixHex(c, '#000000', -dark), '#FFFFFF', white)]);
// a muscle plated in a rank's metal (its light, middle and dark shades)
const metalRamp = t => [[0, mixHex(t.c[2], '#000000', 0.6)], [BD_MID.lit * 0.5, t.c[2]], [BD_MID.lit, t.c[1]], [BD_MID.lit + 0.3, t.c[0]], [1, '#FFFFFF']];
// the light a worked muscle throws around itself: its own colour, twice blurred
const haloFilter = id => `<filter id="${id}" filterUnits="userSpaceOnUse" x="-60" y="-60" width="${BD.w + 120}" height="${BD.h + 120}" color-interpolation-filters="sRGB"><feGaussianBlur in="SourceGraphic" stdDeviation="9" result="a"/><feGaussianBlur in="SourceGraphic" stdDeviation="26" result="b"/><feMerge><feMergeNode in="b"/><feMergeNode in="a"/></feMerge></filter>`;
// how the pictures look: Clean shows the light render on a light tile, the main muscle red and the helpers blue; Y2K the
// dark one, tinted navy, on navy, with its two neons
let figLookNow = null;
function figLook() {
  if (styleNow() !== 'y2k') return { src: 'light', base: null, hit: '#E01810', hit2: '#3A66FF' };
  const tk = tokens('y2k', userPal('y2k'), 'dark');
  return { src: 'dark', base: [[0, tk['--well']], [BD_MID.dark, tk['--y-fig-m']], [1, mixHex(tk['--cobalt'], '#FFFFFF', 0.5)]], hit: tk['--magenta'], hit2: tk['--cyan'] };
}
// drawn once and shared by every picture: the two renders, every muscle's outline and the colour filters. Built again when
// the colours, the style or the build change, and every picture on screen follows at once
function bodySprite() {
  const L = figLookNow = figLook(), sex = figSex();
  let el = $('#bd-sprite');
  if (!el) { document.body.insertAdjacentHTML('afterbegin', '<svg id="bd-sprite" width="0" height="0" style="position:absolute" aria-hidden="true" focusable="false"></svg>'); el = $('#bd-sprite'); }
  el.innerHTML = `<defs>${['front', 'back'].map(v => `<image id="bd-${v}" href="${bodyImg(v, L.src, sex)}" width="${BD.w}" height="${BD.h}"/><image id="bl-${v}" href="${bodyImg(v, 'lit', sex)}" width="${BD.w}" height="${BD.h}"/>${Object.entries(BD[sex][v]).map(([k, d]) => `<path id="bm-${v}-${k}" d="${d}"/>`).join('')}`).join('')}
    ${rampFilter('bd-base', L.base || [[0, '#1D1F25'], [.18, '#343740'], [.34, '#535763'], [.5, '#70727E'], [.62, '#8A8C96'], [.74, '#ABACB4'], [.9, '#CECFD4'], [1, '#E6E7EA']])}${rampFilter('bd-hit', hitRamp(L.hit))}${rampFilter('bd-hit2', hitRamp(L.hit2))}${haloFilter('bd-halo')}
    <path id="bd-heart" d="M282 268c-15-11-28-21-28-34 0-9 7-15 15-15 6 0 10 3 13 8 3-5 7-8 13-8 8 0 15 6 15 15 0 13-13 23-28 34z"/></defs>`;
  // the key under an exercise's pictures uses the same two colours
  document.documentElement.style.setProperty('--bd-hit', L.hit);
  document.documentElement.style.setProperty('--bd-hit2', L.hit2);
}
const BACK_VIEW = new Set(['lats', 'upperback', 'traps', 'lowerback', 'reardelts', 'triceps', 'hamstrings', 'glutes', 'calves', 'abductors']);
const LOWER_BODY = new Set(['quads', 'hamstrings', 'glutes', 'calves', 'adductors', 'abductors']);
// what a small square picture shows, for each build: the shoulders to the waist, the middle (core and lower back), the hips
// (glutes), the legs, the shins and feet, or all of it
const CROPS = {
  male: { upper: '31 8 451 451', mid: '31 150 451 451', hips: '31 330 451 451', lower: '31 430 451 451', shins: '31 545 451 451', full: BD_BOX },
  female: { upper: '61 36 391 391', mid: '61 170 391 391', hips: '61 340 391 391', lower: '61 440 391 391', shins: '61 590 391 391', full: BD_BOX }
};
// the main muscle, and the helpers (a full-body or cardio exercise lights up what it works most)
function figMuscles(ex) {
  const helpers = ex.m === 'fullbody' ? ['chest', 'quads', 'abs', 'frontdelts', 'lats', 'glutes', 'hamstrings', 'upperback', ...ex.sec]
    : ex.m === 'cardio' ? ['quads', 'calves', 'hamstrings', 'glutes', ...ex.sec] : ex.sec;
  return { main: [ex.m], help: [...new Set(helpers)].filter(m => m !== ex.m) };
}
let figN = 0;
// the outlines the pictures light up inside, one per view and set of muscles, made the first time they're needed and
// shared by every picture (they draw whichever build is chosen, as they point at the outlines in the shared drawing)
const bodyClips = new Set();
function bodyClip(view, keys) {
  const id = `bdm-${view}-${keys.join('-')}`;
  if (!bodyClips.has(id)) {
    let el = $('#bd-masks');
    if (!el) { document.body.insertAdjacentHTML('afterbegin', '<svg id="bd-masks" width="0" height="0" style="position:absolute" aria-hidden="true" focusable="false"><defs></defs></svg>'); el = $('#bd-masks'); }
    el.firstChild.insertAdjacentHTML('beforeend', `<clipPath id="${id}">${keys.map(k => `<use href="#bm-${view}-${k}"/>`).join('')}</clipPath>`);
    bodyClips.add(id);
  }
  return id;
}
// one view of the body with an exercise's muscles lit: the main one in red, the helpers in blue, melting out at the edges as
// the live body does. In the big pictures the rest of the body steps back a shade and the lit muscles throw their light
// around them, and in the exercise's details (key) each muscle is a layer of its own (data-m), so the key can light one up
const figure = (view, ex, crop, big, key) => figureOf(view, figMuscles(ex), crop, big, key, ex.m === 'cardio');
function figureOf(view, { main, help, soft = [] }, crop, big, key, beat) {
  const P = BD[figSex()][view], L = figLookNow || figLook();
  const mk = main.filter(k => P[k]), hk = help.filter(k => P[k]);
  const layer = (keys, two) => `<g${key ? ` data-m="${keys[0]}"` : ''}>${big ? `<g filter="url(#bd-halo)" fill="${two ? L.hit2 : L.hit}" opacity=".42">${keys.map(k => `<use href="#bm-${view}-${k}"/>`).join('')}</g>` : ''}<g clip-path="url(#${bodyClip(view, keys)})"><use href="#bl-${view}" filter="url(#${two ? 'bd-hit2' : 'bd-hit'})"/></g></g>`;
  const paint = (keys, two) => !keys.length ? '' : key ? keys.map(k => layer([k], two)).join('') : layer(keys, two);
  const heart = beat && view === 'front' ? `<use href="#bd-heart" fill="${L.hit}"/>` : '';
  const recede = styleNow() === 'y2k' || big ? ' filter="url(#bd-base)"' : '';
  return `<svg viewBox="${CROPS[figSex()][crop]}" aria-hidden="true"><use href="#bd-${view}"${recede}/>${paint(hk, true)}${soft.length ? `<g opacity=".5">${paint(soft.filter(k => P[k]))}</g>` : ''}${paint(mk)}${heart}</svg>`;
}
// the key under the big body map: the main muscle and its helpers, each a button that lights it up on the body
function muscleKey(ex) {
  const P = BD[figSex()], onMap = m => !!(P.front[m] || P.back[m]), { main, help } = figMuscles(ex);
  const hs = help.filter(m => m !== ex.m && onMap(m));
  const chip = (m, isMain) => onMap(m)
    ? `<button class="mchip ${isMain ? 'main' : ''}" data-a="hlMuscle" data-m="${m}" aria-pressed="false"><i class="dot ${isMain ? 'hit' : 'hit-2'}"></i><span>${esc(MUSCLES[m] || m)}</span>${isMain ? `<small>${T('main')}</small>` : ''}</button>`
    : `<span class="mchip main plain"><i class="dot hit"></i><span>${esc(MUSCLES[m] || m)}</span></span>`;
  const n = main.filter(onMap).length + hs.length;
  return `<div class="mkey" role="group" aria-label="${T('Muscles worked')}">${main.map(m => chip(m, true)).join('')}${hs.map(m => chip(m)).join('')}</div>
    ${n ? `<p class="mkey-hint muted small">${hs.length ? T('The main muscle, then the ones that help. Tap one to find it on the body.') : T('Tap it to find it on the body.')}</p>` : ''}`;
}
// light up one muscle on the body map (and dim the rest); a second tap puts it back
function hlMuscle(b) {
  const root = b.closest('.sheet-body') || document, map = root.querySelector('.exd-map'), m = b.dataset.m;
  if (!map) return;
  const on = map.dataset.hl !== m;
  for (const c of root.querySelectorAll('[data-a="hlMuscle"]')) c.setAttribute('aria-pressed', String(on && c === b));
  if (on) map.dataset.hl = m; else delete map.dataset.hl;
  for (const g of map.querySelectorAll('g[data-m]')) g.classList.toggle('lit', on && g.dataset.m === m);
  b3Light(on ? m : '');
  haptic();
}
/* ----- exercise pictures: the app's own 3D body doing the movement (moves.js), a start and a finish for each ----- */
const MOVES = window.LS_MOVES || { find: () => '', ALL: {}, same: () => false };
const artFailed = new Set(), moveMemo = new Map();
// the movement that shows an exercise: its key, name and cue, its pictures (none for a main muscle there are no pictures
// for), and whether it's exactly this exercise or a close one. null when no movement fits: then the body stands, lit up
function moveOf(exId) {
  const ex = getEx(exId), key = `${exId}|${ex.en || ex.name}|${ex.m}|${ex.eq}`;
  if (!moveMemo.has(key)) {
    const k = BD.male.front[ex.m] || BD.male.back[ex.m] ? MOVES.find(ex) : '', d = k && MOVES.ALL[k];
    moveMemo.set(key, d ? { k, name: d[0], cue: d[1], pic: d[2].split(' ').includes(ex.m) ? `${k}-${ex.m}` : '', same: MOVES.same(ex, k) } : null);
  }
  return moveMemo.get(key);
}
// an exercise's pictures: [start, finish], or null when there are none
const artOf = exId => { const m = moveOf(exId); return m && m.pic && !artFailed.has(exId) ? [0, 1].map(i => `art/m/${m.pic}-${i}.webp`) : null; };
// a close movement says which one it is
const artNote = exId => { const m = moveOf(exId); return m && !m.same ? T(m.name) : ''; };
// start and finish shown in turn, like a two-frame animation
const artFrames = (exId, art, alt) => art.map((u, i) => `<img class="f${i}" src="${u}" alt="${i ? '' : esc(alt)}" decoding="async" data-art="${esc(exId)}">`).join('');
/* drawings of the exercises no movement covers yet, kept with their steps: RepDB's free tier (repdb.co), loaded from its own
   published copy, and Everkinetic's line drawings */
const VIS = window.LS_VISUALS || { base: '', map: {} };
function drawingOf(exId) {
  const r = VIS.map[exId], v = Array.isArray(r) ? r[0] : r;
  if (!v || moveOf(exId) || artFailed.has('d:' + exId)) return null;
  const ek = v.startsWith('ek:'), names = ek ? v.slice(3).split(' ') : v[0] === '=' ? [v.slice(1)] : v.includes(' ') ? v.split(' ') : [v + '-start', v + '-peak'];
  return { ek, note: Array.isArray(r) ? r[1] : '', urls: names.map(n => ek ? VIS.ek + n + '.svg' : VIS.base + n + '.webp'),
    credit: ek ? '<a href="https://github.com/everkinetic/data" target="_blank" rel="noopener">Everkinetic</a>, CC BY-SA 4.0' : `<a href="https://repdb.co" target="_blank" rel="noopener">${T('Exercise data by RepDB (repdb.co)')}</a>` };
}
const drawingHTML = exId => { const d = drawingOf(exId); return !d ? '' : `<figure class="how-pic${d.ek ? ' ek' : ''}">${d.urls.map(u => `<img src="${u}" alt="" loading="lazy" decoding="async" data-drawing="${esc(exId)}">`).join('')}<figcaption>${d.note ? `<b>${T('Similar picture. {note}.', { note: esc(d.note) })}</b> ` : ''}${T('Illustration: {credit}', { credit: d.credit })}</figcaption></figure>`; };

/* ----- movement: pictures and diagrams go through one rep on the page's clock, so they move together and carry on through redraws ----- */
const REP = 4000; // one rep: lift 1.2 s, squeeze 0.4 s, lower 1.9 s, pause in the stretch 0.5 s
const REP_KEYS = [[0, 0], [0.3, 1], [0.4, 1], [0.875, 0], [1, 0]]; // [time through the rep, position: 0 start … 1 end]
const smooth = x => x * x * (3 - 2 * x);
function repPos(t) {
  for (let i = 1; i < REP_KEYS.length; i++) {
    const [t1, p1] = REP_KEYS[i];
    if (t <= t1) { const [t0, p0] = REP_KEYS[i - 1]; return p0 + (p1 - p0) * smooth((t - t0) / (t1 - t0)); }
  }
  return 0;
}
const repPhase = t => t < 0.3 ? T('Lift') : t < 0.4 ? T('Squeeze') : t < 0.875 ? T('Lower slowly') : T('Stretch');
const reduceMotion = matchMedia('(prefers-reduced-motion: reduce)');
const motionOn = () => state.settings.motion !== false && !reduceMotion.matches && !!Element.prototype.animate;
// the finish picture takes over as the movement passes halfway, and hands back on the way down
const PIC = Array.from({ length: 41 }, (_, i) => Math.min(1, Math.max(0, (repPos(i / 40) - 0.3) / 0.4)));
const fadeKeys = (lo, hi, back) => PIC.map((o, i) => ({ offset: i / 40, opacity: lo + (hi - lo) * (back ? 1 - o : o) }));
const MV_KEYS = { f0: fadeKeys(0, 1, true), f1: fadeKeys(0, 1) };
function mvAnim(el, kind) {
  if (el._mv && el._mv.playState === 'running' && el._mvKind === kind) return;
  if (el._mv) el._mv.cancel();
  el._mv = el.animate(MV_KEYS[kind], { duration: REP, iterations: Infinity });
  el._mv.startTime = 0; // started at the page's time origin: every picture and diagram is at the same point of the rep
  el._mvKind = kind;
}
const mvFigs = new Map(); // diagrams on screen → what they need each frame
let mvRaf = 0;
function mvStart(box) {
  if (!motionOn() || box.closest('.live')) return;
  if (box.dataset.mv === 'sci') {
    if (mvFigs.has(box)) return;
    const a = sciOf(box.dataset.ex), live = box.querySelector('.sci-live'), sec = box.closest('.sci');
    if (!a || !a.scene || !live) return;
    mvFigs.set(box, { a, live, phase: box.querySelector('.sci-phase'), cur: sec && sec.querySelector('.sci-cur'), dot: sec && sec.querySelector('.sci-dot'), p: -1, ph: '' });
    if (!mvRaf) mvRaf = requestAnimationFrame(mvLoop);
    return;
  }
  const f0 = box.querySelector('img.f0'), f1 = box.querySelector('img.f1');
  if (!f0 || !f1) return;
  f0.style.opacity = f1.style.opacity = '';
  mvAnim(f0, 'f0'); mvAnim(f1, 'f1');
}
function mvStop(box) {
  if (box.dataset.mv === 'sci') { mvFigs.delete(box); return; }
  for (const el of box.querySelectorAll('img.f0, img.f1')) if (el._mv) { el._mv.cancel(); el._mv = null; }
}
function mvStopAll() {
  for (const box of document.querySelectorAll('[data-mv]')) mvStop(box);
  mvFigs.clear();
}
function mvLoop(ts) {
  mvRaf = 0;
  const t = (ts % REP) / REP, p = repPos(t), ph = repPhase(t);
  for (const [fig, d] of mvFigs) {
    if (!fig.isConnected) { mvFigs.delete(fig); continue; }
    if (d.phase && d.ph !== ph) { d.ph = ph; d.phase.textContent = ph; }
    if (Math.abs(p - d.p) < 0.001) continue; // holding still at the top or bottom
    d.p = p;
    d.live.innerHTML = SCI.live(d.a, p);
    const v = SCI.effortAt(d.a, p);
    if (d.cur && d.dot && v != null) { d.cur.style.transform = `translateX(${(p * 100).toFixed(2)}%)`; d.dot.style.transform = `translateY(${((1 - v * 0.9) * 100).toFixed(1)}%)`; }
  }
  if (mvFigs.size) mvRaf = requestAnimationFrame(mvLoop);
}
// only what is on screen moves; anything new on the page is picked up after each redraw
const mvSeen = new WeakSet(), mvShown = new WeakSet();
const mvIO = 'IntersectionObserver' in window ? new IntersectionObserver(es => {
  for (const e of es) {
    const box = e.target;
    if (!box.isConnected) { mvIO.unobserve(box); mvShown.delete(box); mvStop(box); }
    else if (e.isIntersecting) { mvShown.add(box); mvStart(box); }
    else { mvShown.delete(box); mvStop(box); }
  }
}, { rootMargin: '60px' }) : null;
let mvQueued = false;
function mvScan() {
  mvQueued = false;
  if (!motionOn()) return;
  for (const box of document.querySelectorAll('[data-mv]')) {
    if (!mvSeen.has(box)) { mvSeen.add(box); if (mvIO) mvIO.observe(box); else mvStart(box); }
    else if (mvShown.has(box)) mvStart(box); // pictures moved into a redrawn card keep going
  }
}
function mvWatch() {
  new MutationObserver(() => { b3Scan(); r3Scan(); if (!mvQueued) { mvQueued = true; requestAnimationFrame(mvScan); } }).observe(document.body, { childList: true, subtree: true });
  const changed = () => { mvStopAll(); b3Drop(); r3Drop(); render(); renderWorkout(); };
  if (reduceMotion.addEventListener) reduceMotion.addEventListener('change', changed); else if (reduceMotion.addListener) reduceMotion.addListener(changed);
  mvScan();
}
// the small square picture shown beside an exercise: your photo, or the body with its muscles lit
function thumb(exId, size = '') {
  const url = photos.get(exId);
  if (url) return `<span class="thumb ${size} photo"><img src="${url}" alt="" loading="lazy"></span>`;
  const ex = getEx(exId);
  return `<span class="thumb ${size}">${figure(BACK_VIEW.has(ex.m) ? 'back' : 'front', ex, thumbCrop(ex))}</span>`;
}
const CROP_OF = { fullbody: 'full', cardio: 'full', mobility: 'full', abs: 'mid', obliques: 'mid', lowerback: 'mid', glutes: 'hips', abductors: 'hips', calves: 'shins' };
const thumbCrop = ex => CROP_OF[ex.m] || (LOWER_BODY.has(ex.m) ? 'lower' : 'upper');

/* ----- the live 3D body: one model for the whole app (body3d.js), moved to wherever it's wanted. Until it's there, or when a
   phone can't show it, the still pictures of the same body stay in its place -----
   A place for it is an element with data-b3: "hero" (the workout), "mv" (an exercise's movement, with controls), "map" (front
   and back side by side, its muscles lit), "fin" (the stage at the end of a workout) or "me" (your body, in Progress) */
const b3Has = !!(window.WebGL2RenderingContext && window.DecompressionStream && window.ResizeObserver);
const B3_TRY = 'liftingsanity:3d-try', B3_SLOW = 'liftingsanity:3d-slow';
const B3 = { st: '', E: null, cv: null, at: null, want: '', lost: 0, bufs: null, seen: new Map(), rest: 0, now: '' };
// a graphics chip to draw with: without one it would all be drawn by the processor and slow the whole app down
let b3Gpu = () => {
  let ok = false;
  try { const gl = document.createElement('canvas').getContext('webgl2', { failIfMajorPerformanceCaveat: true }), x = gl && gl.getExtension('WEBGL_lose_context'), d = gl && gl.getExtension('WEBGL_debug_renderer_info'); ok = !!gl && !/swiftshader|llvmpipe|softpipe|software|basic render/i.test(d ? gl.getParameter(d.UNMASKED_RENDERER_WEBGL) : ''); if (x) x.loseContext(); } catch (e) { /* none */ }
  b3Gpu = () => ok;
  return ok;
};
const b3Can = () => b3Has && B3.st !== 'fail' && state.settings.live3d !== false && figSex() === 'male' && b3Gpu();
// in the workout: only in the one-at-a-time view, and only for exercises with a movement
const b3Hero = exId => b3Can() && motionOn() && state.settings.view === 'focus' && !!moveOf(exId);
const b3Zip = async b => new Uint8Array(b, 0, 2)[0] !== 31 ? b : new Response(new Blob([b]).stream().pipeThrough(new DecompressionStream('gzip'))).arrayBuffer();
// a file with its progress: got(bytes so far)
async function b3Get(u, got) {
  const res = await fetch(u);
  if (!res.ok) throw new Error(u + ' ' + res.status);
  if (!res.body) return res.arrayBuffer();
  const rd = res.body.getReader(), out = [];
  for (let n = 0; ;) { const { done, value } = await rd.read(); if (done) break; out.push(value); got(n += value.length); }
  return new Blob(out).arrayBuffer();
}
const loadScript = (src, has) => has() ? Promise.resolve() : new Promise((res, rej) => { const s = document.createElement('script'); s.src = src; s.onload = () => has() ? res() : rej(new Error(src)); s.onerror = () => { s.remove(); rej(new Error(src)); }; document.head.append(s); });
const B3_SIZE = [1922735, 3643863];
async function b3Load() {
  if (B3.st) return;
  // if the app was closed by the phone twice in a row while the model was loading, it stays off until it's turned on again
  let tries = 0;
  try { tries = +localStorage.getItem(B3_TRY) || 0; } catch (e) { /* no storage */ }
  if (tries >= 2) { B3.st = 'fail'; return; }
  B3.st = 'load';
  const got = [0, 0], step = i => n => { got[i] = n; const p = Math.min(99, Math.round((got[0] + got[1]) / (B3_SIZE[0] + B3_SIZE[1]) * 100)); if (p !== B3.pct) { B3.pct = p; b3Pct(); } };
  try {
    const [, a, b] = await Promise.all([loadScript('body3d.js', () => !!window.LS_BODY3D), b3Get('art/3d/body.bin', step(0)), b3Get('art/3d/rig.bin', step(1))]);
    B3.bufs = await Promise.all([b3Zip(a), b3Zip(b)]);
    B3.st = 'ready';
  } catch (e) { B3.st = navigator.onLine ? 'fail' : ''; B3.pct = null; b3Pct(); return; } // offline and never fetched: tried again next time
  B3.pct = null;
  b3Pct(); b3Scan();
}
function b3Pct() {
  for (const h of document.querySelectorAll('[data-b3]:not([data-b3="hero"]) .b3-stage')) {
    let t = h.querySelector('.b3-load');
    if (B3.pct == null) { if (t) t.remove(); continue; }
    if (!t) { t = document.createElement('span'); t.className = 'b3-load'; h.append(t); }
    // only when it changes: the page is watched for changes, and this runs on each one
    const say = T('3D · {p}%', { p: B3.pct });
    if (t.textContent !== say) t.textContent = say;
  }
}
function b3Make() {
  const cv = document.createElement('canvas');
  cv.className = 'b3-cv'; cv.setAttribute('role', 'img');
  try { localStorage.setItem(B3_TRY, String((+localStorage.getItem(B3_TRY) || 0) + 1)); } catch (e) { /* no storage */ }
  let E = null;
  try {
    E = window.LS_BODY3D.create(cv, { look: 'clay', bare: true, calm: !motionOn(), onframe: b3Frame, ontap: b3Tap, onthud: () => haptic(),
      ondrag: () => { ui.dragged = performance.now(); const h = B3.at; if (h) h.classList.add('used'); },
      onlost: () => { b3Drop(); if (++B3.lost > 3) B3.st = 'fail'; else setTimeout(b3Scan, 500); }, onslow: () => b3Tired('body') });
    if (E) E.load(...B3.bufs);
  } catch (e) { E = null; }
  if (!E) { B3.st = 'fail'; B3.bufs = null; return false; }
  B3.E = E; B3.cv = cv; B3.now = '';
  // drawn for a while without trouble: the next start counts from zero again
  setTimeout(() => { if (B3.E === E) try { localStorage.removeItem(B3_TRY); } catch (e) { /* no storage */ } }, 2500);
  return true;
}
// too slow on this phone even at its smallest: still pictures for the rest of this visit, and if it happens again it's turned off
function b3Tired(kind) {
  setTimeout(() => {
    if (kind === 'body') { b3Drop(); B3.st = 'fail'; B3.bufs = null; } else { r3Drop(); R3.st = 'fail'; }
    let n = 1;
    try { n = (+localStorage.getItem(B3_SLOW) || 0) + 1; localStorage.setItem(B3_SLOW, String(n)); } catch (e) { /* no storage */ }
    if (n > 1) { state.settings.live3d = false; save(); b3Drop(); r3Drop(); toast(T('Live 3D is slow on this phone, so pictures take over. Settings can turn it back on.')); }
    if (ui.fin && ui.fin.skip) ui.fin.skip();
  }, 0);
}
// let go of it (a setting changed, or the phone took the graphics away); it's made again when it's next wanted
function b3Drop() {
  const { E, cv, at } = B3;
  if (at) at.classList.remove('live', 'solo');
  B3.E = B3.cv = B3.at = null; B3.now = ''; B3.want = '';
  if (E) { E.stop(); const gl = cv.getContext('webgl2'), x = gl && !gl.isContextLost() && gl.getExtension('WEBGL_lose_context'); cv.remove(); if (x) x.loseContext(); }
}
// which place gets the body: in the sheet on top, or else the open workout or the page; one you touched, or else the first
// that's mostly in view
function b3Pick() {
  const top = sheets[sheets.length - 1], wo = $('#workout'), root = top ? top.el : !wo.hidden ? wo : $('#view') || document.body;
  const hs = [...root.querySelectorAll('[data-b3]')].filter(h => !h.closest('[hidden], .out'));
  if (!hs.length) return null;
  const r = h => B3.seen.has(h) ? B3.seen.get(h) : 1, kind = h => h.dataset.b3;
  return hs.find(h => kind(h) === B3.want && r(h) > .25) || hs.find(h => r(h) >= .55) || hs.slice().sort((a, b) => r(b) - r(a)).find(h => r(h) > .02) || null;
}
const b3IO = window.IntersectionObserver ? new IntersectionObserver(es => { for (const e of es) if (e.target.isConnected) B3.seen.set(e.target, e.intersectionRatio); else { B3.seen.delete(e.target); b3IO.unobserve(e.target); } b3Scan(); }, { threshold: [0, .03, .25, .4, .55, .7, .9] }) : null;
const b3Known = new WeakSet();
let b3Wait = 0;
function b3Scan() {
  if (!document.querySelector('[data-b3]')) { if (B3.E) { B3.E.stop(); B3.at = null; } return; }
  if (!b3Can()) { if (B3.E) b3Drop(); return; }
  for (const h of document.querySelectorAll('[data-b3]')) if (b3IO && !b3Known.has(h)) { b3Known.add(h); b3IO.observe(h); }
  const h = b3Pick();
  if (!h) { if (B3.E) B3.E.stop(); return; }
  if (!B3.st) {
    // the first time in a workout it waits for a quiet moment: logging a set never waits for it
    if (h.dataset.b3 !== 'hero') b3Load();
    else if (!b3Wait) b3Wait = setTimeout(() => { b3Wait = 0; if (performance.now() - (ui.lastTouch || 0) > 1800 && !ui.kp) b3Load(); else b3Scan(); }, 2200);
    return;
  }
  if (B3.st !== 'ready') { if (B3.st === 'load') b3Pct(); return; }
  if (!B3.E && !b3Make()) return;
  // a sheet on its way out keeps him until it's gone
  if (B3.at && B3.at.isConnected && B3.at.closest('.sheet-wrap.out') && !h.closest('.sheet-wrap')) return;
  if (h === B3.at && B3.cv.isConnected) { if (!B3.rest && !B3.E.running && !document.hidden) B3.E.start(); return; }
  b3Mount(h);
}
// what a place shows: the same key means it carries on as it was (a redrawn page), anything else starts fresh
const b3Key = h => `${h.dataset.b3}|${h.dataset.ex || ''}`;
function b3Mount(h) {
  const E = B3.E, was = B3.at, key = b3Key(h), same = key === B3.now, stage = h.querySelector('.b3-stage') || h;
  if (was && was !== h) { was.classList.remove('live', 'now', 'solo'); for (const b of was.querySelectorAll('[data-mv]')) mvStart(b); }
  B3.at = h; B3.now = key;
  stage.append(B3.cv);
  B3.cv.setAttribute('aria-label', h.dataset.b3 === 'me' ? T('Your body in 3D. Drag to turn.') : h.dataset.b3 === 'fin' ? T('The muscles you trained, in 3D. Tap for the next pose, drag to turn.') : T('{name} in 3D. Drag to turn.', { name: getEx(h.dataset.ex).name }));
  h.classList.toggle('now', same);
  if (!same) { B3.rest = 0; b3Show(h); }
  E.st.skip = false; E.step(0);
  if (B3.rest) E.stop(); else E.start();
  h.classList.add('live');
  for (const b of h.querySelectorAll('[data-mv]')) mvStop(b);
  b3Ctl();
  b3Solo(h, same);
}
// once he's faded in, the still pictures under him aren't drawn at all. Fading them out isn't enough: an iPhone can go on showing
// a picture inside something faded, and there were two of him
function b3Solo(h, now) {
  const on = () => { if (B3.at === h && h.classList.contains('live')) h.classList.add('solo'); };
  if (now) on(); else setTimeout(on, 380);
}
const b3Cols = () => { const L = figLook(); return { hit: L.hit, hit2: L.hit2 }; };
function b3Show(h) {
  const E = B3.E, st = E.st, kind = h.dataset.b3, c = b3Cols();
  E.mo.rate = 1; st.twin = kind === 'map' ? 1 : 0; st.chart = 0; st.part = 0; st.pinch = 0;
  st.box = kind === 'hero' || kind === 'mv' ? 1 : 0; // framed just like the still pictures
  if (kind === 'me') { meShow(); return; }
  if (kind === 'fin') { finShow(); return; }
  E.shape({});
  const ex = getEx(h.dataset.ex), { main, help } = figMuscles(ex);
  if (kind === 'map') { E.motion('stand'); b3Paint(main, help); E.go('all'); b3Chart(h); st.yaw = st.ty = 0; }
  else {
    const m = moveOf(ex.id); // figMuscles' one main muscle, and only the helpers the body has
    E.show(m.k, { main: main[0], help, again: 1, ...c });
    E.go(m.k); st.yaw = st.ty;
    B3.reps = 0; B3.side = 0;
    if (!motionOn()) { E.scrub(1); }
  }
  // he's already in place when he appears: in the very pose, and from the same side, as the still picture he takes over from
  st.skip = true; for (let i = 0; i < 24; i++) E.step(1 / 20);
  if (st.box && motionOn()) {
    const f0 = h.querySelector('img.f0'), f1 = h.querySelector('img.f1'), end = !!f1 && +getComputedStyle(f1).opacity > .5;
    if (f0 && f1) { f0.style.opacity = end ? 0 : 1; f1.style.opacity = end ? 1 : 0; }
    E.still(end ? 1 : 0); E.step(0);
  }
  st.skip = false; st.pump = st.pv = 0;
}
// front and back stand exactly where they do in the still pictures (CHART: how tall those are in metres, and their middle)
const CHART = [1.843, .865];
function b3Chart(h) {
  const st = B3.E.st, s = h.querySelector('.b3-stage'), v = s && s.querySelector('svg');
  if (!v) return;
  const a = v.getBoundingClientRect(), k = Math.min(a.width / BD.w, a.height / BD.h) * BD.h;
  st.chart = k > 1 ? CHART[0] * s.getBoundingClientRect().height / k : 2.04; st.hm = [1, CHART[1], 0];
  st.d = st.td = 1; st.z = st.tz = CHART[1]; st.tx = st.ttx = st.pitch = st.tp = 0;
}
addEventListener('resize', () => { if (B3.E && B3.at && B3.at.dataset.b3 === 'map') b3Chart(B3.at); });
function b3Paint(main, help) {
  const c = b3Cols(), o = {};
  for (const g of help) o[g] = [c.hit2, 1];
  for (const g of main) o[g] = [c.hit, 1];
  B3.E.light(o); B3.E.mo.own = 0;
}
// one muscle alone, or all of the exercise's again
function b3Light(m) {
  const h = B3.at;
  if (!h || !B3.E || !h.dataset.ex || h.dataset.b3 === 'fin') return;
  const { main, help } = figMuscles(getEx(h.dataset.ex));
  if (m) b3Paint(main.filter(x => x === m), help.filter(x => x === m)); else b3Paint(main, help);
}
// every frame: the slider follows the rep, the sides are named as he turns, and in a workout he rests after three reps
let b3Side = '';
function b3Frame() {
  const h = B3.at, E = B3.E;
  if (!h || !E || E.st.skip) return;
  const k = h.dataset.b3;
  if (k === 'mv') { const s = h.querySelector('.b3-scrub'); if (s && E.mo.play) { const v = Math.round(E.mo.s * 1000); if (+s.value !== v) { s.value = v; s.style.setProperty('--p', v / 10 + '%'); } } }
  else if (k === 'hero') {
    const up = E.mo.s > .9; if (up && !B3.side) B3.reps++; B3.side = up;
    if (B3.reps >= 3 && E.mo.s > .995) { B3.rest = 1; E.scrub(1); requestAnimationFrame(() => { if (B3.rest && B3.E === E) E.stop(); }); }
  } else if (k === 'me') meEase();
  else if (k === 'fin') { const F = ui.fin; if (F && !F.done && F.posing && E.mo.k >= 1 && E.mo.s > .965) F.hit(); }
  else if (k === 'map') {
    const a = Math.cos(E.st.yaw), w = a > .6 ? 0 : a < -.6 ? 1 : 2;
    if (b3Side !== w || h.dataset.side !== String(w)) { b3Side = w; h.dataset.side = w; const s = h.querySelectorAll('.exd-sides span'), n = [[T('Front'), T('Back')], [T('Back'), T('Front')], [T('Side'), T('Side')]][w]; s.forEach((x, i) => { x.textContent = n[i]; }); }
  }
}
// a tap: on the movement it's pause and play, on the standing body it lights the muscle you touched and says its name
function b3Tap(hit) {
  const h = B3.at;
  if (!h) return;
  if (h.dataset.b3 === 'mv') { b3Play(); return; }
  if (h.dataset.b3 === 'fin') { finNext(); return; }
  if (h.dataset.b3 === 'me') { meTap(hit); return; }
  const g = hit && MUSCLES[hit.group] ? hit.group : '';
  const chip = g && h.dataset.b3 === 'map' ? (h.closest('.sheet-body') || document).querySelector(`.mkey [data-m="${g}"]`) : null;
  if (chip) hlMuscle(chip);
  b3Say(h, g ? MUSCLES[g] : '');
}
// a word over the body: the muscle you touched, or the pose he strikes
function b3Say(h, txt) {
  let t = h.querySelector('.b3-say');
  if (!txt) { if (t) t.remove(); return; }
  if (!t) { t = document.createElement('span'); t.className = 'b3-say'; t.setAttribute('role', 'status'); (h.querySelector('.b3-stage') || h).append(t); }
  t.textContent = txt; t.style.animation = 'none'; void t.offsetWidth; t.style.animation = '';
}
function b3Ctl() {
  const h = B3.at, E = B3.E, b = h && h.querySelector('.b3-pp'), s = h && h.querySelector('.b3-slow');
  if (!b || !E) return;
  b.innerHTML = icon(E.mo.play ? 'pause' : 'play'); b.setAttribute('aria-label', E.mo.play ? T('Pause') : T('Play'));
  if (s) { s.classList.toggle('on', E.mo.rate !== 1); s.setAttribute('aria-pressed', String(E.mo.rate !== 1)); }
  const r = h.querySelector('.b3-scrub'); if (r) { r.value = Math.round(E.mo.s * 1000); r.style.setProperty('--p', E.mo.s * 100 + '%'); }
}
function b3Play() { const E = B3.E; if (!E || !B3.at) return; if (E.mo.play) E.scrub(E.mo.s); else E.resume(); haptic(); b3Ctl(); }
function b3Slow() { const E = B3.E; if (!E || !B3.at) return; E.mo.rate = E.mo.rate === 1 ? .35 : 1; haptic(); b3Ctl(); }
document.addEventListener('input', ev => {
  const r = ev.target;
  if (!r.classList || !r.classList.contains('b3-scrub') || r.classList.contains('me-r')) return;
  r.style.setProperty('--p', r.value / 10 + '%');
  if (B3.E && B3.at && B3.at.contains(r)) { B3.E.scrub(r.value / 1000); b3Ctl(); }
});
document.addEventListener('pointerdown', ev => {
  ui.lastTouch = performance.now();
  // touching a still body brings the live one to it
  const h = ev.target.closest && ev.target.closest('[data-b3="map"], [data-b3="mv"]');
  if (h && h !== B3.at && b3Can()) { B3.want = h.dataset.b3; b3Scan(); }
}, { passive: true, capture: true });
document.addEventListener('visibilitychange', () => { if (!B3.E) return; if (document.hidden) B3.E.stop(); else { B3.now = B3.rest ? '' : B3.now; if (B3.rest) B3.at = null; b3Scan(); } });

/* ----- the live 3D rank: one for the whole app (rank3d.js), moved to wherever a rank is shown big. Until it's there, or when a
   phone can't show it, the picture of the same rank stays in its place. A place for it is an element with data-r3, the rank ----- */
const R3 = { st: '', E: null, cv: null, at: null, lost: 0, bad: new Set(), have: new Set(), seen: new Map(), near: new Set() };
const r3Can = () => !!(b3Has && RK && R3.st !== 'fail' && state.settings.live3d !== false && b3Gpu());
const rankImg = (i, small) => `art/rank/${i}${small ? 's' : ''}.webp`;
async function r3Load() {
  if (R3.st) return;
  R3.st = 'load';
  try { await loadScript('rank3d.js', () => !!window.LS_RANK3D); R3.st = 'ready'; } catch (e) { R3.st = navigator.onLine ? 'fail' : ''; return; }
  r3Moves(); r3Scan();
}
const r3Buzz = v => { try { navigator.vibrate && navigator.vibrate(v > .15 ? [18, 30, 40] : v > .06 ? 18 : 8); } catch (e) { /* not on this phone */ } };
function r3Make() {
  const cv = document.createElement('canvas');
  cv.className = 'r3-cv'; cv.setAttribute('role', 'img');
  let E = null;
  try {
    E = window.LS_RANK3D.create(cv, { lift: .34, touch: 'pan-y', calm: !motionOn(), haptic: r3Buzz,
      load: async i => b3Zip(await b3Get(`art/3d/rank-${i}.bin`, () => {})),
      ondrag: () => { ui.dragged = performance.now(); r3Used(); }, onmove: i => { r3Used(); r3Mark(i); }, onend: () => r3Mark(-1),
      onrank: () => { const el = $('#rankfx'); if (el) el.classList.add('up'); },
      onlost: () => { r3Drop(); if (++R3.lost > 3) R3.st = 'fail'; else setTimeout(r3Scan, 500); }, onslow: () => b3Tired('rank') });
  } catch (e) { E = null; }
  if (!E) { R3.st = 'fail'; return false; }
  R3.E = E; R3.cv = cv;
  return true;
}
function r3Used() { ui.r3used = true; if (R3.at) R3.at.classList.add('used'); }
// the button of the move that's playing fills up
function r3Mark(i) { const h = R3.at, box = h && (h.closest('.sheet-body') || h).querySelector('.r3-moves'); if (box) for (const b of box.children) b.classList.toggle('on', +b.dataset.i === i); }
function r3Drop() {
  const { E, cv, at } = R3;
  if (at) at.classList.remove('live');
  R3.E = R3.cv = R3.at = null; R3.have.clear();
  if (E) { E.stop(); const gl = cv.getContext('webgl2'), x = gl && !gl.isContextLost() && gl.getExtension('WEBGL_lose_context'); cv.remove(); if (x) x.loseContext(); }
}
// a rank-up first, then the sheet on top, then the page
function r3Pick() {
  const fx = $('#rankfx:not([hidden]) [data-r3]');
  if (fx) return fx;
  const top = sheets[sheets.length - 1], wo = $('#workout'), root = top ? top.el : !wo.hidden ? null : $('#view') || document.body;
  return root ? [...root.querySelectorAll('[data-r3]')].find(h => !h.closest('[hidden], .out') && (R3.seen.has(h) ? R3.seen.get(h) : 1) > .04) || null : null;
}
const r3IO = window.IntersectionObserver ? new IntersectionObserver(es => { for (const e of es) if (e.target.isConnected) R3.seen.set(e.target, e.intersectionRatio); else { R3.seen.delete(e.target); r3IO.unobserve(e.target); } r3Scan(); }, { threshold: [0, .05, .5] }) : null;
const r3Known = new WeakSet();
function r3Scan() {
  if (!R3.E && !document.querySelector('[data-r3]')) return;
  if (!r3Can()) { if (R3.E) r3Drop(); return; }
  for (const h of document.querySelectorAll('[data-r3]')) if (r3IO && !r3Known.has(h)) { r3Known.add(h); r3IO.observe(h); }
  const h = r3Pick();
  if (!h) { if (R3.E) R3.E.stop(); return; }
  if (R3.st !== 'ready') { r3Load(); return; }
  if (!R3.E && !r3Make()) return;
  const E = R3.E, i = +h.dataset.r3;
  if (h === R3.at && R3.cv.isConnected && (E.rank === i || E.st.up)) { if (!E.running && !document.hidden) E.start(); return; }
  if (R3.bad.has(i)) { h.classList.remove('live'); E.stop(); return; }
  r3Mount(h, i);
}
function r3Mount(h, i) {
  const E = R3.E, was = R3.at, moved = was !== h, stage = h.querySelector('.r3-stage') || h;
  if (moved && was) was.classList.remove('live', 'now');
  R3.at = h;
  if (R3.cv.parentNode !== stage) stage.prepend(R3.cv);
  R3.cv.setAttribute('aria-label', T('{name} in 3D. Drag to spin, tap for a move.', { name: tierName(i) }));
  if (ui.r3used) h.classList.add('used');
  const here = () => R3.E === E && R3.at === h && h.isConnected && +h.dataset.r3 === i;
  const on = now => { h.classList.toggle('now', now); E.start(); requestAnimationFrame(() => requestAnimationFrame(() => { if (here()) h.classList.add('live'); })); };
  if (E.rank === i) { on(!moved || (was && !was.isConnected)); return; }
  if (moved) { h.classList.remove('live'); E.stop(); }
  E.show(i, i >= E.rank ? 1 : -1, moved).then(() => { if (R3.E !== E) return; E.prime(i); R3.have.add(i); if (here()) on(false); else r3Scan(); })
    .catch(() => { if (navigator.onLine) R3.bad.add(i); if (here()) { h.classList.remove('live'); E.stop(); } });
}
// close to the next rank in a workout: both ranks get ready in a quiet moment, so the rank-up can play the instant it happens
let r3Wait = 0;
function r3Soon() {
  if (r3Wait || !R3.near.size || !r3Can()) return;
  r3Wait = setTimeout(async () => {
    r3Wait = 0;
    const t = [...R3.near].find(i => !(R3.have.has(i) && R3.have.has(i + 1)) && !R3.bad.has(i) && !R3.bad.has(i + 1));
    if (t === undefined || !state.active) return;
    if (performance.now() - (ui.lastTouch || 0) < 2600 || ui.kp || document.hidden || B3.st === 'load') { r3Soon(); return; }
    if (R3.st !== 'ready') { await r3Load(); if (R3.st !== 'ready') return; }
    if (!R3.E && !r3Make()) return;
    const E = R3.E;
    for (const i of [t, t + 1]) if (!R3.have.has(i)) {
      try { await E.load(i); } catch (e) { if (navigator.onLine) R3.bad.add(i); return; }
      if (R3.E !== E) return;
      if (performance.now() - (ui.lastTouch || 0) < 700) await new Promise(r => setTimeout(r, 1200));
      E.prime(i); R3.have.add(i);
    }
    r3Soon();
  }, 1600);
}
document.addEventListener('visibilitychange', () => { if (!R3.E) return; if (document.hidden) R3.E.stop(); else r3Scan(); });
// a rank on its own dark stage: the live one over its picture, what it's called and what it stands for
function rankStage(i, over, extra = '', cls = '') {
  return `<div class="r3 ${cls}${ui.r3used ? ' used' : ''}" data-r3="${i}" style="${tierVars(i)}"><div class="r3-stage"><img class="r3-still" src="${rankImg(i)}" alt="${esc(tierName(i))}" decoding="async" draggable="false">
    <span class="r3-top">${over}</span><div class="r3-name"><b>${tierName(i)}</b><span>${tierMean(i)}</span><small class="r3-hint">${T('Drag to spin. Tap for a move. Hold for the big one.')}</small></div>${extra}</div></div>`;
}
const tierVars = i => { const c = RK.TIERS[i].c; return `--tc:${c[1]};--th:${c[0]};--tn:${tierColor(Math.min(8, i + 1))}`; };

/* ----- your own photos live in IndexedDB so they don't crowd the main save ----- */
const photos = new Map();
let photoDB = null;
function openPhotoDB() {
  return new Promise(res => {
    try {
      const rq = indexedDB.open('liftingsanity', 1);
      rq.onupgradeneeded = () => rq.result.createObjectStore('photos');
      rq.onsuccess = () => res(rq.result);
      rq.onerror = () => res(null);
      rq.onblocked = () => res(null);
    } catch (e) { res(null); }
  });
}
// a backup waits for this, so it never goes out without your photos
let photosLoaded = false;
async function loadPhotos() {
  photoDB = await openPhotoDB();
  if (!photoDB) { photosLoaded = true; return; }
  try {
    const rq = photoDB.transaction('photos').objectStore('photos').openCursor();
    rq.onsuccess = () => {
      const c = rq.result;
      if (c) { photos.set(c.key, c.value); c.continue(); } else { photosLoaded = true; if (photos.size) refreshAll(); }
    };
    rq.onerror = () => { photosLoaded = true; };
  } catch (e) { photosLoaded = true; /* no saved photos */ }
}
function storePhoto(id, url) {
  if (url) photos.set(id, url); else photos.delete(id);
  if (!photoDB) return;
  try {
    const tx = photoDB.transaction('photos', 'readwrite'), st = tx.objectStore('photos');
    if (url) st.put(url, id); else st.delete(id);
    tx.onerror = tx.onabort = () => toast(T('Couldn’t keep a photo on this device. The storage may be full.'));
  } catch (e) { toast(T('Couldn’t keep the photo on this device.')); }
}
function shrinkImage(file, max = 560) {
  return new Promise((res, rej) => {
    const img = new Image(), u = URL.createObjectURL(file);
    img.onload = () => {
      const sc = Math.min(1, max / Math.max(img.naturalWidth, img.naturalHeight));
      const c = document.createElement('canvas');
      c.width = Math.round(img.naturalWidth * sc);
      c.height = Math.round(img.naturalHeight * sc);
      c.getContext('2d').drawImage(img, 0, 0, c.width, c.height);
      URL.revokeObjectURL(u);
      res(c.toDataURL('image/jpeg', 0.8));
    };
    img.onerror = () => { URL.revokeObjectURL(u); rej(new Error('unreadable image')); };
    img.src = u;
  });
}
function pickPhoto(exId) {
  const inp = document.createElement('input');
  inp.type = 'file';
  inp.accept = 'image/*';
  inp.hidden = true;
  document.body.append(inp);
  inp.addEventListener('change', async () => {
    const f = inp.files && inp.files[0];
    inp.remove();
    if (!f) return;
    try { storePhoto(exId, await shrinkImage(f)); refreshAll(); toast(T('Photo saved.')); }
    catch (e) { toast(T('That image couldn’t be read. Try another photo.')); }
  });
  inp.click();
}

/* ============================== State ============================== */

const KEY = 'liftingsanity:data:v1';
// shown at the bottom of Settings; goes up with the offline cache in sw.js (a test checks they match)
const APP_VERSION = 72;
const verName = v => 'v0.' + v; // 70 is version 0.70
let state;
let storageOK = true;
// set when saved data couldn't be read or set aside: the app then never writes over it
let saveBlocked = false;
const ui = {
  tab: 'train', woHidden: false, effOpen: null, kp: null, delMode: null, setupOpen: null,
  lib: { q: '', g: 'all', m: 'all', eq: 'all' },
  hist: { month: null, day: null }
};

function defaults() {
  return {
    v: 1,
    settings: {
      unit: 'kg', effort: 'rir', rest: 120, autoRest: true, autoNext: true, view: 'focus',
      sound: true, wake: true, theme: 'auto', bar: 20, step: 2.5, installHint: true, keypad: 'auto', uniStyle: 'rows', padRir: true, tplKeep: 'ask'
    },
    custom: [], exPrefs: {}, templates: [], splits: [], activeSplit: null, body: null,
    workouts: [], active: null, rest: null,
    blocks: [{ id: 'b1', name: T('Block {n}', { n: 1 }), start: 0 }], exResets: {}, flags: {}
  };
}
function migrate(s) {
  if (!s || typeof s !== 'object' || Array.isArray(s)) throw new Error('Not Lifting Sanity data');
  const d = defaults();
  for (const k of Object.keys(d)) if (s[k] == null) s[k] = d[k];
  for (const k of ['custom', 'templates', 'splits', 'workouts']) s[k] = Array.isArray(s[k]) ? s[k].filter(o => o && typeof o === 'object') : [];
  for (const k of ['exPrefs', 'exResets', 'flags']) if (typeof s[k] !== 'object' || Array.isArray(s[k])) s[k] = {};
  // a lighter restart is kept per reset (when it happened → 0.8 or 0.9); anything else is dropped
  for (const p of Object.values(s.exPrefs)) if (p && typeof p === 'object' && p.restarts != null) {
    const r = typeof p.restarts === 'object' && !Array.isArray(p.restarts) ? Object.fromEntries(Object.entries(p.restarts).filter(([, v]) => v === 0.8 || v === 0.9)) : {};
    if (Object.keys(r).length) p.restarts = r; else delete p.restarts;
  }
  s.settings = Object.assign(d.settings, typeof s.settings === 'object' ? s.settings : {});
  if (!['l', 'xl'].includes(s.settings.text)) delete s.settings.text;
  // the old question during a workout (v46–v55) is now one question at the end
  delete s.settings.tplAsk;
  s.settings.colors = cleanPal(s.settings.colors);
  s.settings.colorsY2k = cleanPal(s.settings.colorsY2k);
  if (s.settings.figure !== 'male' && s.settings.figure !== 'female') delete s.settings.figure;
  // your details for lift ranks (the guide's answers are in s.profile): kept only if they make sense
  const bd = s.body;
  s.body = bd && typeof bd === 'object' && +bd.bw >= 30 && +bd.bw <= 250 ? { sex: bd.sex === 'F' ? 'F' : 'M', bw: +bd.bw, age: +bd.age >= 10 && +bd.age <= 100 ? Math.round(+bd.age) : null, at: +bd.at || 0,
    log: (Array.isArray(bd.log) ? bd.log : []).filter(e => e && +e.at > 0 && +e.bw >= 30 && +e.bw <= 250).map(e => ({ at: +e.at, bw: +e.bw })).sort((a, b) => a.at - b.at) } : null;
  if (s.body && !s.body.log.length) s.body.log = [{ at: s.body.at || 0, bw: s.body.bw }];
  // and for your body in 3D: height, body fat, and what you changed by hand (all of it, and a muscle on its own)
  if (s.body) {
    if (+bd.ht >= 120 && +bd.ht <= 230) s.body.ht = +bd.ht;
    if (+bd.bf >= 3 && +bd.bf <= 60) s.body.bf = +bd.bf;
    const step = v => Math.max(-10, Math.min(10, Math.round(+v) || 0)), m = bd.adj && typeof bd.adj === 'object' && bd.adj.m && typeof bd.adj.m === 'object' ? Object.fromEntries(Object.entries(bd.adj.m).filter(([k, v]) => MUSCLES[k] && step(v)).map(([k, v]) => [k, step(v)])) : {};
    if (bd.adj && typeof bd.adj === 'object' && (step(bd.adj.all) || Object.keys(m).length)) s.body.adj = { all: step(bd.adj.all), m };
  }
  if (!Array.isArray(s.blocks) || !s.blocks.length) s.blocks = d.blocks;
  s.blocks = s.blocks.filter(b => b && typeof b === 'object');
  if (!s.blocks.length) s.blocks = d.blocks;
  for (const b of s.blocks) {
    b.start = +b.start || 0;
    if (![0.8, 0.9].includes(b.load)) delete b.load;
    if (!['program', 'break', 'injury', 'fresh'].includes(b.why)) delete b.why;
  }
  // a record with something missing is mended rather than stopping the app from opening
  const mend = w => {
    w.ex = Array.isArray(w.ex) ? w.ex.filter(x => x && typeof x === 'object' && x.exId) : [];
    for (const x of w.ex) x.sets = Array.isArray(x.sets) ? x.sets.filter(o => o && typeof o === 'object') : [];
  };
  for (const w of s.workouts) { mend(w); if (!Array.isArray(w.prs)) w.prs = []; w.start = +w.start || 0; if (w.feel != null && ![1, 2, 3, 4, 5].includes(w.feel)) delete w.feel; }
  if (s.settings.name != null) s.settings.name = String(s.settings.name).trim().slice(0, 24);
  for (const t of s.templates) mend(t);
  if (s.active && typeof s.active === 'object') { mend(s.active); s.active.start = +s.active.start || Date.now(); } else s.active = null;
  for (const sp of s.splits) {
    sp.days = Array.isArray(sp.days) ? sp.days.filter(id => isRest(id) || s.templates.some(t => t.id === id)) : [];
    sp.pos = Math.min(Math.max(0, +sp.pos || 0), Math.max(0, sp.days.length - 1));
  }
  if (!s.splits.some(sp => sp.id === s.activeSplit)) s.activeSplit = s.splits[0] ? s.splits[0].id : null;
  s.workouts.sort((a, b) => a.start - b.start);
  // earlier versions kept left and right reps on one row; split them into a row per side
  const splitRows = x => {
    if (!x.sets.some(o => o.rl != null || o.rr != null)) return;
    x.sets = x.sets.flatMap(o => {
      if (o.rl == null && o.rr == null) return [o];
      const p = uid(), a = { ...o, side: 'L', pair: p, r: o.rl }, b = { ...o, id: uid(), side: 'R', pair: p, r: o.rr };
      for (const c of [a, b]) { delete c.rl; delete c.rr; if (c.r == null) delete c.r; }
      return [a, b];
    });
    x.uni = true;
  };
  for (const w of s.workouts) {
    w.ex.forEach(splitRows);
    for (const p of w.prs) if (p && p.set && (p.set.rl != null || p.set.rr != null)) { p.set.r = Math.max(p.set.rl || 0, p.set.rr || 0); delete p.set.rl; delete p.set.rr; }
  }
  if (s.active) s.active.ex.forEach(splitRows);
  // names the app gave in another language are shown in this one; names people typed stay as they are
  for (const sp of s.splits) sp.name = relabel(sp.name);
  for (const t of s.templates) { t.name = relabel(t.name); if (t.from) t.from = relabel(t.from); if (t.note) t.note = relabel(t.note); }
  for (const w of s.workouts) w.name = relabel(w.name);
  if (s.active) s.active.name = relabel(s.active.name);
  return s;
}
function load() {
  let raw = null;
  state = null;
  try { raw = localStorage.getItem(KEY); } catch (e) { storageOK = false; }
  if (raw) {
    try { state = migrate(JSON.parse(raw)); } catch (e) {
      state = null;
      try { localStorage.setItem(KEY + ':unreadable-' + Date.now(), raw); } catch (e2) { saveBlocked = true; }
    }
  }
  if (!state) state = defaults();
  // nothing saved yet: someone new (or a new device). They get the welcome, not the Full Body EOD split
  if (!raw && !saveBlocked) { state.flags.fbeod = 1; state.flags.newUser = 1; firstRun = true; }
  ensureSplits();
  if (saveBlocked) setTimeout(() => toast(T('Your saved data couldn’t be read, so nothing is saved over it. Free some storage, then reopen.')), 600);
  else persist();
}
// your own Full Body EOD split is added once and made the active split
function ensureSplits() {
  if (!state.flags) state.flags = {};
  if (state.flags.fbeod) return;
  const p = PROGRAMS.find(x => x.id === 'fbeod');
  if (p && !state.splits.some(s => s.programId === 'fbeod')) installProgram(p, true, true);
  state.flags.fbeod = 1;
}
let saveTimer = null;
function save(now) {
  clearTimeout(saveTimer);
  if (now) persist(); else saveTimer = setTimeout(persist, 900);
}
function persist() {
  clearTimeout(saveTimer); saveTimer = null;
  if (saveBlocked) return;
  try { localStorage.setItem(KEY, JSON.stringify(state)); storageOK = true; } catch (e) {
    if (storageOK) toast(T('Couldn’t save on this device. Export a backup from Settings.'));
    storageOK = false;
  }
}

/* ============================== Exercises ============================== */

let customMap = new Map();
function rebuildCustom() { customMap = new Map(state.custom.map(c => [c.id, c])); allCache = null; }
function getEx(id) {
  return LIB_MAP.get(id) || customMap.get(id) || { id, name: T('Deleted exercise'), m: 'fullbody', eq: 'other', k: 'wr', sec: [], uni: false };
}
/* ----- exercise science (science.js): mechanics, ratings, studies ----- */
const SCI = window.LS_SCIENCE;
// for machines, the resistance profile you set (cams differ) feeds the curve, the diagram and the rating
const profOf = id => (state.exPrefs[id] || {}).profile;
const sciOf = id => SCI ? SCI.analyze(getEx(id), profOf(id)) : null;
const scoreOf = id => { const a = sciOf(id); return a ? a.score : null; };
// the growth score is an estimate from the mechanics; a dot marks exercises with studies of their own (shown in their details)
const studied = id => { const a = sciOf(id); return !!(a && a.evidence && a.evidence.length); };
const scorePill = id => { const v = scoreOf(id), st = v != null && studied(id); return v == null ? '' : `<span class="score ${v >= 9 ? 'hi' : v >= 7 ? 'good' : v >= 5 ? 'ok' : 'lo'}${st ? ' studied' : ''}" title="${st ? T('Growth estimate {v}/10, from the mechanics; studies on this kind of exercise are in its details', { v }) : T('Growth estimate {v}/10, from the mechanics', { v })}">${v}</span>`; };
// the best-rated exercises for a muscle, best first; ones with pictures win ties
// exercises the ready-made plans use, in either version: the common names, preferred among equally rated ones
let planEx = null;
const inPlans = id => (planEx = planEx || new Set(PROGRAMS.filter(p => !p.own).flatMap(p => p.days.filter(d => Array.isArray(d) && typeof d[1] === 'string').flatMap(d => d[1].trim().split('\n').map(lineEx))).flatMap(id => [id, ...(MACHINE_SWAPS.get(id) || [])]))).has(id);
function bestFor(m, n = 3, not = null, min = 0) {
  const used = new Set(state.workouts.flatMap(w => w.ex.map(x => x.exId)));
  return allExercises().filter(e => e.m === m && e.id !== not && (scoreOf(e.id) || 0) > min)
    .sort((a, b) => (scoreOf(b.id) - scoreOf(a.id)) || (inPlans(b.id) - inPlans(a.id)) || (!!artOf(b.id) - !!artOf(a.id)) || (used.has(b.id) - used.has(a.id)))
    .slice(0, n);
}
const refLink = k => { const r = SCI && SCI.REFS[k]; return r ? `<a href="${r.url}" target="_blank" rel="noopener">${esc(r.cite)}</a>` : ''; };
// the resistance profile: worked out from the setup, or for a machine, how you say yours feels
const PROF_OPTS = [['flat', T('Even')], ['desc', T('Hardest at the start')], ['bell', T('Hardest in the middle')], ['asc', T('Hardest at the end')], ['custom', T('Draw my own')], ['', T('Not sure')]];
const PROF_START = [0.6, 1, 0.75, 0.9, 0.5]; // what "Draw my own" shows before you've drawn anything
const profTop = v => ((1 - v * 0.9) * 100).toFixed(1); // same scale as the curve drawing
const profHandles = pts => pts.map((v, i) => `<b class="prof-h" style="left:${i * 25}%;top:${profTop(v)}%"></b>`).join('');
function profileHTML(exId, a, mv) {
  const shape = a.shape ? SCI.SHAPES[a.shape] : a.adjustable ? SCI.SHAPES.machine : null;
  if (!shape) return '';
  const p = profOf(exId), edit = a.adjustable && a.profile === 'custom';
  return `<div class="sci-prof"><p><b>${a.profile ? T('Resistance profile: {shape} (your machine).', { shape: esc(T(shape[0])) }) : T('Resistance profile: {shape}.', { shape: esc(T(shape[0])) })}</b> ${esc(T(shape[1]))}</p>
    ${a.curve ? `<div class="sci-curve-box${edit ? ' edit' : ''}"${edit ? ` data-ex="${esc(exId)}" role="group" aria-label="${T('Drag the points to set how hard each part of the rep is')}"` : ''}>${SCI.curveSvg(a)}${mv && !edit ? '<i class="sci-cur" aria-hidden="true"><i class="sci-dot"></i></i>' : ''}${edit ? profHandles(p) : ''}</div><div class="sci-axis"><span>${T('start · muscle long')}</span><span>${T('end · muscle short')}</span></div>` : ''}
    ${a.adjustable ? profPickHTML(exId, a) : ''}</div>`;
}
function profPickHTML(exId, a) {
  const p = profOf(exId), cur = a.profile || '';
  const mini = pts => `<svg viewBox="0 0 40 20" aria-hidden="true">${pts ? `<polyline points="${SCI.curveFrom(pts).map((v, i) => `${(i / 24 * 38 + 1).toFixed(1)},${(18 - v * 15).toFixed(1)}`).join(' ')}"/>` : '<text x="20" y="15" text-anchor="middle">?</text>'}</svg>`;
  return `<div class="prof-pick"><p class="prof-q">${T('<b>Machines differ.</b> Where does yours feel hardest?')}</p>
    <div class="prof-opts">${PROF_OPTS.map(([v, l]) => `<button class="prof-opt ${cur === v ? 'on' : ''}" data-a="profSet" data-id="${esc(exId)}" data-v="${v}" aria-pressed="${cur === v}">${mini(v === 'custom' ? (cur === 'custom' ? p : PROF_START) : v ? SCI.PROFILES[v].pts : null)}<span>${l}</span></button>`).join('')}</div>
    ${cur === 'custom' ? `<p class="prof-hint">${T('Drag the five points on the curve to match your machine, from the start of the rep to the end.')}</p>` : ''}
    <p class="muted small">${T('How to tell: do a few slow reps with a moderate weight and notice where it feels heaviest and lightest. On a cam, the rep is heavier where the belt or chain leaves the cam far from its axle, and lighter where it leaves close to it.')}</p></div>`;
}
// drawing your own: drag a point up or down (the nearest one to where you touched)
document.addEventListener('pointerdown', ev => {
  const box = ev.target.closest && ev.target.closest('.sci-curve-box.edit');
  if (!box || (ev.pointerType === 'mouse' && ev.button !== 0)) return;
  const exId = box.dataset.ex, cur = profOf(exId);
  if (!Array.isArray(cur)) return;
  ev.preventDefault();
  const vals = cur.slice(), r0 = box.getBoundingClientRect();
  const i = Math.round(Math.min(1, Math.max(0, (ev.clientX - r0.left) / r0.width)) * 4);
  const handles = box.querySelectorAll('.prof-h');
  box.classList.add('dragging'); handles[i] && handles[i].classList.add('on');
  const move = e => {
    const r = box.getBoundingClientRect();
    vals[i] = Math.round(Math.min(1, Math.max(0.05, (1 - (e.clientY - r.top) / r.height) / 0.9)) * 100) / 100;
    const svg = box.querySelector('svg.sci-curve');
    if (svg) svg.outerHTML = SCI.curveSvg({ curve: SCI.curveFrom(vals) });
    if (handles[i]) handles[i].style.top = profTop(vals[i]) + '%';
  };
  const end = () => {
    box.removeEventListener('pointermove', move); box.removeEventListener('pointerup', end); box.removeEventListener('pointercancel', end);
    const p = state.exPrefs[exId] = state.exPrefs[exId] || {};
    p.profile = vals; save(); refreshAll();
  };
  try { box.setPointerCapture(ev.pointerId); } catch (e) { /* the box still gets the moves while the finger is over it */ }
  box.addEventListener('pointermove', move); box.addEventListener('pointerup', end); box.addEventListener('pointercancel', end);
  move(ev);
});
function profileSheet(exId) {
  openSheet({
    live: true,
    render: () => {
      const a = sciOf(exId);
      return `${sheetHead(T('Resistance profile'))}<div class="sheet-body pad prof-sheet"><p class="muted">${esc(getEx(exId).name)}${a && a.score != null ? ` · ${T('{score}/10 for growth', { score: a.score })}` : ''}</p>${a ? profileHTML(exId, a, false) : ''}${a && a.profWhy && a.profWhy.length ? `<p class="prof-why">${icon('info', 'inline')}${T('Rating: {why}.', { why: a.profWhy.map(x => esc(T(x))).join('; ') })}</p>` : ''}</div>`;
    }
  });
}
function scienceHTML(exId) {
  const ex = getEx(exId), a = sciOf(exId);
  if (!a || a.pattern === 'generic' && a.score == null) return '';
  const shape = a.shape ? SCI.SHAPES[a.shape] : null;
  const dots = (v, max) => `<span class="dots">${Array.from({ length: max }, (_, i) => `<i class="${i < v ? 'on' : ''}"></i>`).join('')}</span>`;
  const better = a.score != null ? bestFor(ex.m, 3, exId, a.score) : [];
  const rank = a.score != null ? allExercises().filter(e => e.m === ex.m && scoreOf(e.id) != null && scoreOf(e.id) > a.score).length + 1 : 0;
  const total = allExercises().filter(e => e.m === ex.m && scoreOf(e.id) != null).length;
  const mv = !!a.scene && motionOn();
  return `<section class="sci">
    <div class="sci-h"><h3 class="sub-h">${icon('flask')}${T('How it works')}</h3>${a.score != null ? `<span class="sci-score"><b>${a.score}</b><small>/10</small><span>${esc(T(SCI.verdict(a.score)))}<i>${T('Estimate from the mechanics')}</i></span></span>` : ''}</div>
    <p class="sci-title">${esc(T(a.title))}</p>
    ${a.joints.length || a.movers ? `<dl class="sci-facts">${a.joints.length ? `<dt>${T('Joint action')}</dt><dd>${esc(a.joints.map(j => T(j)).join(' · '))}</dd>` : ''}${a.movers ? `<dt>${T('Muscles')}</dt><dd>${esc(T(a.movers))}</dd>` : ''}</dl>` : ''}
    ${a.scene ? `<figure class="sci-diag"${mv ? ` data-mv="sci" data-ex="${esc(exId)}"` : ''}>${mv ? `<span class="sci-phase" aria-hidden="true">${T('Lift')}</span>` : ''}${SCI.diagram(a)}<figcaption>${mv ? `<span><i class="k seg"></i>${T('moving part')}</span>` : `<span><i class="k seg"></i>${T('where it’s hardest')}</span>`}${a.curve && a.shape !== 'flat' ? `<span><i class="k hard"></i>${T('hardest point')}</span>` : ''}<span><i class="k ghost"></i>${T('start and end')}</span>${a.scene.attach === 'cuff' ? `<span><i class="k cuff"></i>${T('cuff on the wrist')}</span>` : ''}${a.scene.force.type !== 'cam' ? `<span><i class="k force"></i>${T('line of force')}</span><span><i class="k arm"></i>${T('moment arm')}</span>` : ''}</figcaption></figure>` : ''}
    ${profileHTML(exId, a, mv)}
    ${a.moment ? `<p class="sci-p"><b>${T('Moment arm.')}</b> ${esc(T(a.moment))}</p>` : ''}
    ${a.r ? `<div class="sci-rates"><p class="sci-rates-h">${T('Why {score}/10: points from the mechanics', { score: a.score })}</p>${Object.entries(a.r).map(([k, v]) => `<div><span>${esc(T(SCI.RATE_NAMES[k]))}</span><span class="rate-v">${dots(v, SCI.RATE_MAX[k])}<small>${v}/${SCI.RATE_MAX[k]}</small></span></div>`).join('')}</div>
    ${a.profWhy && a.profWhy.length ? `<p class="prof-why">${icon('info', 'inline')}${T('Your machine’s profile: {why}.', { why: a.profWhy.map(x => esc(T(x))).join('; ') })}</p>` : ''}
    ${a.eqWhy ? `<p class="prof-why">${icon('info', 'inline')}${esc(T(a.eqWhy))}</p>` : ''}
    ${a.scoreWhy ? `<p class="prof-why">${icon('flask', 'inline')}${esc(T(a.scoreWhy))}</p>` : ''}
    <div class="sci-sure"><b>${icon('info', 'inline')} ${T('How sure is this?')}</b>
      <p>${a.evidence.length ? T('There are studies on this kind of exercise, below. Where they compared exercises directly, they count for more than this score.') : T('No study has compared this kind of exercise directly, so the score is a rule of thumb from its mechanics: a reasoned estimate, not a measured result.')}</p>
      <p>${T('What it can’t see: how the exercise feels on your joints, your technique and range of motion, how close to failure you take your sets (which matters more than the choice of exercise), whether you can keep adding weight or reps, and the rest of your program.')}</p></div>` : a.unrated ? `<div class="sci-sure"><b>${icon('info', 'inline')}${T('Not rated for growth')}</b><p>${esc(T(a.unrated))}</p></div>` : ''}
    ${a.fibers ? `<p class="sci-p"><b>${T('Fibers.')}</b> ${esc(T(a.fibers))}</p>` : ''}
    ${a.evidence.length ? `<div class="sci-ev"><b>${T('What studies found')}</b>${a.evidence.map(([k, t]) => `<p>${esc(T(t))} <span class="muted">(${refLink(k)})</span></p>`).join('')}</div>` : ''}
    ${a.tips.length ? `<ul class="sci-tips">${a.tips.map(t => `<li>${esc(T(t))}</li>`).join('')}</ul>` : ''}
    ${a.score != null && total > 1 ? `<p class="sci-rank">${T('Ranks <b>#{rank}</b> of {total} for {muscle} in this library, by this estimate.', { rank, total, muscle: esc(MUSCLES[ex.m].toLowerCase()) })}</p>` : ''}
    ${better.length ? `<div class="sci-alt"><b>${T('Higher-rated for {muscle}', { muscle: esc(MUSCLES[ex.m].toLowerCase()) })}</b><p class="muted small">${T('Worth a try if they suit your joints, your gym and your progress; a lower rating doesn’t mean this exercise is a bad choice.')}</p>${better.map(e => `<button class="ex-row" data-a="openEx" data-id="${e.id}">${thumb(e.id, 'sm')}<span class="ex-txt"><b>${esc(e.name)}</b><small>${esc(T(sciOf(e.id).title))}</small></span>${scorePill(e.id)}</button>`).join('')}</div>` : ''}
  </section>`;
}
// sorted once and kept until your own exercises change; the search text for each is worked out once too
const collator = new Intl.Collator(undefined, { sensitivity: 'base', numeric: true });
let allCache = null;
function allExercises() {
  if (!allCache) allCache = [...LIB, ...state.custom.filter(c => !c.hidden)].sort((a, b) => collator.compare(a.name, b.name));
  return allCache;
}
const hays = new WeakMap();
const hayOf = e => { const key = e.name + e.m + e.eq + e.sec; let h = hays.get(e); if (h == null || h.key !== key) hays.set(e, h = { key, t: (e.name + ' ' + (e.en ? e.en + ' ' : '') + MUSCLES[e.m] + ' ' + EQUIP[e.eq] + ' ' + e.sec.map(x => MUSCLES[x]).join(' ')).toLowerCase() }); return h.t; };
const hasWeight = k => k === 'wr' || k === 'bw' || k === 'aw' || k === 'wdur' || k === 'wdist';
const hasReps = k => k === 'wr' || k === 'bw' || k === 'aw';
const hasTime = k => k === 'dur' || k === 'wdur' || k === 'dist';
const hasDist = k => k === 'dist' || k === 'wdist';
// a signed number (+20, −2.5) kept in one piece, so right-to-left text doesn't move its sign to the other end
const signed = t => (RTL ? `\u2066${t}\u2069` : t);
function weightLabel(k) { return k === 'bw' ? signed('+' + U()) : k === 'aw' ? signed('−' + U()) : U(); }
function filterExercises({ q = '', g = 'all', m = 'all', eq = 'all', sort = 'az' }) {
  const terms = q.toLowerCase().split(/\s+/).filter(Boolean);
  const gm = g === 'all' ? null : new Set((GROUPS.find(x => x[0] === g) || [0, 0, []])[2]);
  const list = allExercises().filter(e => {
    if (gm && !gm.has(e.m)) return false;
    if (m !== 'all' && e.m !== m) return false;
    if (eq !== 'all' && e.eq !== eq) return false;
    if (!terms.length) return true;
    const hay = hayOf(e);
    return terms.every(t => hay.includes(t));
  });
  if (terms.length) {
    // names that start with what you typed come first; the list is already in name order, so a stable sort keeps the rest
    const q0 = q.toLowerCase().trim();
    list.sort((a, b) => hayOf(b).startsWith(q0) - hayOf(a).startsWith(q0));
  }
  if (sort === 'score') list.sort((a, b) => (scoreOf(b.id) ?? -1) - (scoreOf(a.id) ?? -1));
  return list;
}
function recentExercises(n = 12) {
  const seen = new Set(), out = [];
  for (let i = state.workouts.length - 1; i >= 0 && out.length < n; i--) {
    for (const x of state.workouts[i].ex) if (!seen.has(x.exId)) { seen.add(x.exId); out.push(x.exId); }
  }
  return out.slice(0, n);
}
/* ============================== Templates & splits ============================== */

function parseSetSpec(spec) {
  const map = { '': 'N', w: 'W', t: 'T', b: 'B', d: 'D', f: 'F', a: 'A', p: 'P', m: 'M', rp: 'RP', c: 'C', e: 'E' };
  const out = [];
  for (const part of String(spec).split('+')) {
    const m = part.trim().match(/^(\d+)\s*([a-z]*)$/i);
    if (!m) continue;
    for (let i = 0; i < +m[1]; i++) out.push(map[m[2].toLowerCase()] || 'N');
  }
  return out;
}
// machine: the machine version, where each swapped exercise remembers its free-weight one (free) for switching back
function programDay(name, spec, from, note, machine) {
  const ex = [];
  if (Array.isArray(spec)) {
    for (const e of spec) {
      const id = slug(e.ex);
      if (!LIB_MAP.has(id)) continue;
      ex.push({
        exId: id, rest: e.rest || 90, note: e.note || '', ss: null, uni: e.uni ? true : undefined,
        sets: e.sets.map(([t, tw, tr, trir, side]) => {
          const s = { t, tr: tr == null ? '' : String(tr), trir: trir ?? null };
          if (tw != null) s.tw = tw;
          if (side) s.side = side;
          return s;
        })
      });
    }
    return { id: uid(), name, note: note || '', ex, from, created: Date.now() };
  }
  const lines = spec.trim().split('\n');
  // a swap never repeats an exercise the day already has; the next choice is used instead
  const used = new Set(lines.map(lineEx).filter(id => !machine || !MACHINE_SWAPS.has(id)));
  for (const line of lines) {
    const [exName, sets, reps, rir, rest] = line.split('|').map(s => s.trim());
    const id = slug(exName);
    if (!LIB_MAP.has(id)) continue;
    const to = machine ? (MACHINE_SWAPS.get(id) || []).find(c => !used.has(c)) : null;
    if (to) used.add(to);
    ex.push({
      exId: to || id, rest: +rest || 90, note: '', ss: null, ...(to ? { free: id } : {}),
      sets: parseSetSpec(sets).map(t => ({ t, tr: t === 'W' ? '' : reps, trir: t === 'W' || rir === '' ? null : +rir }))
    });
  }
  return { id: uid(), name, note: '', ex, from, created: Date.now() };
}
const isRest = d => d === 'rest';
// keepWeights: the starting weights written into a plan are one person's; only the split first made for them keeps them
// version 'machine': the plan's machine version, for people new to lifting
function installProgram(p, makeActive, keepWeights, version) {
  const machine = version === 'machine' && p.machine;
  const days = programDays(p, machine);
  if (!keepWeights) for (const d of days) if (!isRest(d)) for (const x of d.ex) for (const st of x.sets) delete st.tw;
  state.templates.push(...days.filter(d => !isRest(d)));
  const split = { id: uid(), name: p.name, days: days.map(d => isRest(d) ? 'rest' : d.id), pos: 0, programId: p.id };
  if (machine) split.version = 'machine';
  state.splits.push(split);
  if (makeActive) state.activeSplit = split.id;
  return split;
}
// a plan's days as templates, without adding them anywhere (installing does that; a preview just shows them)
const programDays = (p, machine) => p.days.map(d => isRest(d) ? 'rest' : programDay(d[0], d[1], p.name, p.note, machine));
// the split with this plan in this version, if there is one
const splitOfPlan = (p, version) => state.splits.find(s => s.programId === p.id && (s.version || 'free') === (version || 'free'));
// switches a split between free weights and machines in place: each swapped exercise remembers the other, so switching
// back gives the same exercises; sets, reps, rest and notes stay as they are
function setSplitVersion(sp, version) {
  for (const id of new Set(sp.days.filter(d => !isRest(d)))) {
    const t = tplById(id);
    if (!t) continue;
    const used = new Set(t.ex.map(x => x.exId));
    for (const x of t.ex) {
      if (version !== 'machine') { if (x.free) { x.exId = x.free; delete x.free; } continue; }
      if (x.free) continue;
      const to = (MACHINE_SWAPS.get(x.exId) || []).find(c => !used.has(c));
      if (to) { used.add(to); x.free = x.exId; x.exId = to; }
    }
  }
  if (version === 'machine') sp.version = 'machine'; else delete sp.version;
}
const tplById = id => state.templates.find(t => t.id === id);
// take day i out of a split, keeping "up next" on the same day (or the day after, if it was this one)
function dropDay(sp, i) {
  const p = sp.pos || 0;
  sp.days.splice(i, 1);
  sp.pos = Math.min(i < p ? p - 1 : p, Math.max(0, sp.days.length - 1));
}
// moving a day keeps "up next" on the same day
function moveDay(sp, i, j) {
  const p = sp.pos || 0;
  sp.days.splice(j, 0, sp.days.splice(i, 1)[0]);
  sp.pos = p === i ? j : i < p && j >= p ? p - 1 : i > p && j <= p ? p + 1 : p;
}
// days whose template no longer exists are taken out
function pruneDays(sp) { for (let i = sp.days.length - 1; i >= 0; i--) if (!isRest(sp.days[i]) && !tplById(sp.days[i])) dropDay(sp, i); }
function deleteTemplate(id) {
  state.templates = state.templates.filter(t => t.id !== id);
  for (const sp of state.splits) pruneDays(sp);
  // an open split editor works on its own copy of the days
  for (const def of sheets) if (def.split) pruneDays(def.split);
}
const splitById = id => state.splits.find(s => s.id === id);
const activeSplit = () => splitById(state.activeSplit) || null;
function splitDays(split) { return split.days.map(tplById).filter(Boolean); }
const splitNames = split => split.days.map(d => isRest(d) ? T('Rest') : (tplById(d) || {}).name).filter(Boolean);
function splitLast(split) {
  for (let i = state.workouts.length - 1; i >= 0; i--) {
    const w = state.workouts[i];
    if (w.splitId === split.id || split.days.includes(w.tplId)) return w;
  }
  return null;
}
const nextDay = ts => dayStart(ts + DAY * 1.5);
function skipRest(split, idx) {
  const n = split.days.length;
  let k = 0;
  while (isRest(split.days[idx]) && k < n) { idx = (idx + 1) % n; k++; }
  return { idx, rests: k };
}
// Where the split stands today. Rest days pass with the calendar; a training day waits until you do it.
function splitToday(split) {
  const n = split.days.length, today = dayStart(Date.now());
  let idx = Math.min(split.pos || 0, n - 1);
  const last = splitLast(split);
  if (!last) return { idx: skipRest(split, idx).idx, state: 'due' };
  const lastDay = dayStart(last.start);
  if (lastDay >= today) {
    const r = skipRest(split, idx);
    let due = today;
    for (let i = 0; i <= r.rests; i++) due = nextDay(due);
    return { idx: r.idx, state: 'done', due, rests: r.rests };
  }
  let date = nextDay(lastDay), k = 0;
  while (date < today && isRest(split.days[idx]) && k++ < n) { idx = (idx + 1) % n; date = nextDay(date); }
  if (isRest(split.days[idx])) {
    const r = skipRest(split, idx);
    let due = today;
    for (let i = 0; i < r.rests; i++) due = nextDay(due);
    return { idx: r.idx, state: 'rest', due };
  }
  return { idx, state: 'due' };
}
// rough session length: each working set plus its rest, warm-ups a bit quicker
function estMinutes(t) {
  let sec = 0;
  for (const x of t.ex) for (const s of x.sets) sec += s.t === 'W' ? 60 : 40 + (x.rest || state.settings.rest) * (s.side ? 0.5 : 1);
  return Math.max(5, Math.round(sec / 300) * 5);
}
function whenText(ts) {
  const d = Math.round((dayStart(ts) - dayStart(Date.now())) / DAY);
  return d <= 0 ? T('today') : d === 1 ? T('tomorrow') : d < 7 ? T('on {day}', { day: dfmt(ts, { weekday: 'long' }) }) : T('on {date}', { date: fmtShort(ts) });
}
function tplLastDone(tplId) {
  for (let i = state.workouts.length - 1; i >= 0; i--) if (state.workouts[i].tplId === tplId) return state.workouts[i];
  return null;
}
function tplTimesDone(tplId) { return state.workouts.filter(w => w.tplId === tplId).length; }
function scheme(all) {
  const sets = liftSets(all);
  const w = sets.filter(s => s.t === 'W').length;
  const work = sets.filter(s => s.t !== 'W');
  const parts = [];
  if (w) parts.push(`${w}${SET_TYPES.W.short}`);
  const n = work.filter(s => s.t === 'N');
  if (n.length) parts.push(`${n.length} × ${(n[0].tr || '').replace('-', '–') || '?'}`);
  const others = {};
  for (const s of work) if (s.t !== 'N') others[s.t] = (others[s.t] || 0) + 1;
  for (const [t, c] of Object.entries(others)) parts.push(`${c > 1 ? c : ''}${SET_TYPES[t].short}`);
  return parts.join(' + ') || T('No sets');
}
function tplWorkingSets(t) { return sum(t.ex, x => sum(x.sets, s => s.t !== 'W' ? setWeight(s) : 0)); }

/* ============================== Blocks & resets ============================== */

const curBlock = () => state.blocks[state.blocks.length - 1];
// why a new block starts, and how heavy its first session of each lift is (the share of last time's weights): after a
// break or an injury it starts lighter, the way a return to training usually does
const BLOCK_WHY = [['program', 'New program', 1], ['break', 'After a break', 0.9], ['injury', 'After an injury', 0.8], ['fresh', 'Fresh start', 1]];
const LOADS = [1, 0.9, 0.8];
const loadName = f => f >= 1 ? TC('Same', 'weights') : T('{p}% lighter', { p: Math.round((1 - f) * 100) });
// the first session after a reset suggests last time's weights times this; once you've done the exercise again, it's 1
function restartLoad(exId) {
  const base = baseline(exId), own = ((state.exPrefs[exId] || {}).restarts || {})[base], b = curBlock();
  if (own != null && base !== b.start) return LOADS.includes(own) ? own : 1;
  return b.start === base && LOADS.includes(b.load) ? b.load : 1;
}
// a weight made lighter for a fresh start, on your weight step; assisted exercises get more help instead
function lighterW(w, f, k) {
  if (!(f < 1) || !(w > 0)) return w;
  const step = toKg(state.settings.step) || 1;
  return k === 'aw' ? Math.round(w / f / step) * step : Math.max(step, Math.round(w * f / step) * step);
}
// sessions so far in a block
const blockCount = b => workoutsIn(...blockRange(b)).length;
// your own workouts: the sample ones (for looking around) never count towards your week, your block's summary or an export
const mine = ws => ws.filter(w => !w.demo);
function blockAt(ts) {
  let b = state.blocks[0];
  for (const x of state.blocks) if (x.start <= ts) b = x;
  return b;
}
function baselineAt(exId, ts) {
  let b = blockAt(ts).start;
  for (const r of state.exResets[exId] || []) if (r <= ts && r > b) b = r;
  return b;
}
const baseline = exId => baselineAt(exId, Infinity);
// the latest reset of one exercise that is newer than the current block, or 0
// a block still called by its default name ("Block 2") shows in the language in use; a name you typed shows as typed
const blkName = b => { const m = /^Block (\d+)$/.exec(b.name); return m ? T('Block {n}', { n: +m[1] }) : b.name; };
function exResetSince(exId) { const r = state.exResets[exId] || []; const t = r.length ? Math.max(...r) : 0; return t > curBlock().start ? t : 0; }
// a reset made during a workout counts that workout as after it
function resetStamp(exId) {
  const w = state.active;
  return w && w.mode !== 'edit' && (!exId || w.ex.some(x => x.exId === exId)) ? Math.min(Date.now(), w.start) : Date.now();
}
// one exercise's progression starts fresh: records, charts and weight tips count from now; nothing is deleted.
// Its next session can start lighter
function resetExercise(exId, done) {
  const ex = getEx(exId), pick = { load: 1 }, weighted = hasWeight(ex.k);
  openSheet({
    cls: 'small block-new',
    render: () => `<div class="sheet-body pad confirm"><h2>${T('Reset {name}?', { name: esc(ex.name) })}</h2>
      <p>${T('Records, charts and “try more weight” tips for this exercise start fresh from today. Other exercises are not touched. Nothing is deleted: earlier sessions stay in History and in the All time view, and you can undo this.')}</p>
      ${weighted ? `<p class="bn-l">${T('Its next session')}</p>
      <div class="seg bn-load" role="group" aria-label="${T('Its next session')}">${LOADS.map(f => `<button class="${pick.load === f ? 'on' : ''}" data-a="load" data-v="${f}" aria-pressed="${pick.load === f}">${loadName(f)}</button>`).join('')}</div>` : ''}
      <div class="row-btns"><button class="btn" data-a="sheetClose">${T('Cancel')}</button><button class="btn primary" data-a="ok">${icon('reset')}${T('Reset this exercise')}</button></div></div>`,
    actions: {
      load: (b, def) => { pick.load = +b.dataset.v; refreshSheet(def); },
      ok: (b, def) => {
        const at = resetStamp(exId);
        (state.exResets[exId] = state.exResets[exId] || []).push(at);
        if (pick.load < 1) { const pr = state.exPrefs[exId] = state.exPrefs[exId] || {}; (pr.restarts = pr.restarts || {})[at] = pick.load; }
        save(); closeSheet(def); refreshAll(); if (done) done();
        toast(T('{name}: fresh start. Earlier sessions are kept.', { name: ex.name }), { label: T('Undo'), fn: () => { undoExReset(exId, at); if (done) done(); } });
      }
    }
  });
}
// undo the latest reset, or one particular reset (an Undo tapped late never takes away a different one)
function undoExReset(exId, at) {
  const r = state.exResets[exId];
  const i = !r ? -1 : at != null ? r.lastIndexOf(at) : r.length - 1;
  if (i >= 0) {
    const pr = state.exPrefs[exId];
    if (pr && pr.restarts) { delete pr.restarts[r[i]]; if (!Object.keys(pr.restarts).length) delete pr.restarts; }
    r.splice(i, 1); if (!r.length) delete state.exResets[exId]; recalcPRs();
  }
  save(); refreshAll();
}
function blockRange(b) {
  const i = state.blocks.indexOf(b);
  return [b.start, i < state.blocks.length - 1 ? state.blocks[i + 1].start : Infinity];
}
const workoutsIn = (from, to) => state.workouts.filter(w => w.start >= from && w.start < to);

/* ============================== Records & stats ============================== */

const recReps = (x, s) => s.r || 0;
const minReps = recReps, totalReps = recReps;

// One side at a time: each side is its own row (weight, reps, RIR, check), and the two rows of a set share a pair id.
const otherSide = side => side === 'L' ? 'R' : 'L';
const sideName = side => side === 'L' ? T('Left') : T('Right');
const partnerOf = (x, s) => s.pair ? x.sets.find(o => o !== s && o.pair === s.pair) || null : null;
// a left + right pair counts as one set
const setWeight = s => s.side ? 0.5 : 1;
function firstSide(x) { const s = x.sets.find(o => o.side); return s ? s.side : 'L'; }
function isPairTail(sets, j) {
  const s = sets[j], p = sets[j - 1];
  if (!s || !s.side || !p || !p.side || p.side === s.side || p.t !== s.t) return false;
  if (s.pair || p.pair) return s.pair === p.pair;
  // template rows have no pair ids: pair neighbours from the start, the way pairUp does
  let tail = false;
  for (let n = 1; n <= j; n++) {
    const a = sets[n], b = sets[n - 1];
    tail = !tail && !!(a.side && b.side && a.side !== b.side && a.t === b.t && !a.pair && !b.pair);
  }
  return tail;
}
const liftSets = sets => sets.filter((s, j) => !isPairTail(sets, j));
// switching left/right off and back on never invents or doubles a set:
// - a set already done stays exactly as it was done (both sides at once, or each side)
// - a planned left/right pair becomes one set with the first side's numbers (never mixing the two sides),
//   and remembers both sides, so switching back gives the same two rows unless the set was changed meanwhile
const LR_KEEP = ['t', 'w', 'r', 'sec', 'dist', 'rir', 'tw', 'tr', 'trir', 'done'];
const lrKey = s => JSON.stringify(LR_KEEP.map(f => s[f] ?? null));
function pairUp(sets, first = 'L', sidedOnly = false) {
  const out = [];
  for (let i = 0; i < sets.length; i++) {
    const s = sets[i], n = sets[i + 1], p = uid();
    if (s.side && n && n.side && n.side !== s.side && n.t === s.t && (s.pair ?? null) === (n.pair ?? null)) { out.push({ ...s, pair: p }, { ...n, pair: p }); i++; }
    else if (s.side) {
      const c = { ...s, id: uid(), side: otherSide(s.side), pair: p, done: false };
      delete c.r; delete c.rir; delete c.at;
      out.push({ ...s, pair: p }, c);
    } else if (sidedOnly || s.done) out.push(s);
    else if (s.lr && s.lr.v === lrKey(s) && s.lr.rows.length === 2) out.push(...s.lr.rows.map(o => ({ ...o, id: uid(), pair: p, done: false })));
    else { const { lr, ...b } = s; out.push({ ...b, side: first, pair: p }, { ...b, id: uid(), side: otherSide(first), pair: p }); }
  }
  return out;
}
// left/right on the whole exercise splits every set; with it off, keep the sets that were made one-sided
// on their own, unless left/right was on for the whole exercise before (then it was switched off since)
function sidesFor(sets, uni, wasUni) {
  if (uni) return pairUp(sets);
  const paired = pairUp(sets, 'L', true);
  return wasUni ? unpair(paired) : paired;
}
function unpair(sets) {
  const out = [], seen = new Set();
  for (const s of sets) {
    if (!s.side) { out.push(s); continue; }
    if (s.pair && seen.has(s.pair)) continue;
    if (s.pair) seen.add(s.pair);
    const both = s.pair ? sets.filter(o => o.pair === s.pair) : [s];
    if (both.some(o => o.done)) { out.push(...both); continue; } // done work is kept as it was done
    const m = { ...both[0] };
    delete m.side; delete m.pair; delete m.at; delete m.lr;
    m.done = false;
    if (both.length === 2) {
      m.lr = { rows: both.map(o => { const c = { side: o.side }; for (const f of LR_KEEP) if (o[f] != null) c[f] = o[f]; c.done = false; return c; }) };
      m.lr.v = lrKey(m);
    }
    out.push(m);
  }
  return out;
}
function setUni(x, on) {
  x.uni = !!on;
  x.sets = (on ? pairUp(x.sets, firstSide(x)) : unpair(x.sets)).map(s => s.id ? s : { ...s, id: uid() });
}
// templates keep pairs as two neighbouring rows without ids
function tplSides(sets, on) {
  if (on) return pairUp(sets).map(({ id, pair, done, lr, ...s }) => s);
  return liftSets(sets).map(({ side, pair, lr, ...s }) => s);
}
function setVolume(x, s) {
  if (!s.done || s.t === 'W') return 0;
  const k = getEx(x.exId).k;
  return k === 'wr' || k === 'bw' ? (s.w || 0) * totalReps(x, s) : 0;
}
const workoutVolume = w => sum(w.ex, x => sum(x.sets, s => setVolume(x, s)));
// working sets as you'd count them: warm-ups don't count, a left + right pair is one set, done once both sides are
function setTally(x) {
  let done = 0, total = 0;
  for (const s of liftSets(x.sets)) {
    if (s.t === 'W') continue;
    total++;
    const m = partnerOf(x, s);
    if (s.done && (!m || m.done)) done++;
  }
  return { done, total };
}
const woTally = w => w.ex.reduce((a, x) => { const t = setTally(x); return { done: a.done + t.done, total: a.total + t.total }; }, { done: 0, total: 0 });
const workingSets = w => +trimNum(sum(w.ex, x => sum(x.sets, s => s.done && s.t !== 'W' ? setWeight(s) : 0)), 1);
function emptyRec() { return { e1rm: 0, w: 0, vol: 0, reps: 0, sec: 0, dist: 0, sessions: 0, repMax: {} }; }
function addToRec(rec, x, s, k) {
  if (!s.done || NO_RECORD.has(s.t)) return;
  const r = recReps(x, s);
  if (k === 'wr') {
    if (r > 0 && s.w > 0) {
      rec.e1rm = Math.max(rec.e1rm, e1rm(s.w, r));
      rec.w = Math.max(rec.w, s.w);
      rec.vol = Math.max(rec.vol, s.w * r);
      if (r <= 12) rec.repMax[r] = Math.max(rec.repMax[r] || 0, s.w);
    }
    rec.reps = Math.max(rec.reps, r);
  } else if (k === 'bw' || k === 'aw') {
    rec.reps = Math.max(rec.reps, r);
    if (k === 'bw' && s.w > 0) rec.w = Math.max(rec.w, s.w);
  } else if (k === 'dur' || k === 'wdur') {
    rec.sec = Math.max(rec.sec, s.sec || 0);
    if (k === 'wdur') rec.w = Math.max(rec.w, s.w || 0);
  } else {
    rec.dist = Math.max(rec.dist, s.dist || 0);
    if (k === 'wdist') rec.w = Math.max(rec.w, s.w || 0);
    if (k === 'dist') rec.sec = Math.max(rec.sec, s.sec || 0);
  }
}
function records(exId, from = 0, to = Infinity, excludeId = null) {
  const rec = emptyRec(), k = getEx(exId).k;
  for (const w of state.workouts) {
    if (w.start < from || w.start >= to || w.id === excludeId) continue;
    let used = false;
    for (const x of w.ex) {
      if (x.exId !== exId) continue;
      for (const s of x.sets) { if (s.done) used = true; addToRec(rec, x, s, k); }
    }
    if (used) rec.sessions++;
  }
  return rec;
}
function setPRs(x, s, rec, k) {
  if (!rec || !rec.sessions || !s.done || NO_RECORD.has(s.t)) return [];
  const r = recReps(x, s), out = [];
  if (k === 'wr') {
    if (s.w > 0 && r > 0) {
      if (e1rm(s.w, r) > rec.e1rm + 1e-6) out.push('Est. 1RM');
      if (s.w > rec.w + 1e-6) out.push('Heaviest');
    }
  } else if (k === 'bw' || k === 'aw') { if (r > rec.reps) out.push('Most reps'); if (k === 'bw' && r > 0 && s.w > rec.w + 1e-6) out.push('Heaviest'); }
  else if (k === 'dur' || k === 'wdur') { if ((s.sec || 0) > rec.sec) out.push('Longest'); }
  else if ((s.dist || 0) > rec.dist) out.push('Farthest');
  return out;
}
// PR flags for each set of one exercise in a workout, compared with what came before it
// `before` (optional) gives the records up to this workout, when they're already worked out
function livePRs(w, x, before) {
  const k = getEx(x.exId).k;
  const rec = before ? before(x.exId) : records(x.exId, baselineAt(x.exId, w.start), w.start, w.id);
  // the same exercise done earlier in this workout counts as before it
  for (const o of w.ex) { if (o === x) break; if (o.exId === x.exId) for (const s of o.sets) addToRec(rec, o, s, k); }
  return x.sets.map(s => { const p = setPRs(x, s, rec, k); addToRec(rec, x, s, k); return p; });
}
// one record of each kind per exercise: its best set in the workout
function workoutPRs(w, before) {
  const best = new Map();
  for (const x of w.ex) {
    const flags = livePRs(w, x, before);
    x.sets.forEach((s, j) => { for (const kind of flags[j]) best.set(x.exId + '|' + kind, [x, j, kind]); });
  }
  return [...best.values()].map(([x, j, kind]) => ({ exId: x.exId, kind, set: clone(x.sets[j]), uni: !!x.uni }));
}
// record flags on every saved workout, worked out again in date order after history changes
// (an edit, a delete, a past workout, an undone reset): one pass, keeping running records per exercise
function recalcPRs() {
  const run = new Map();
  const recAt = (exId, ts) => {
    const base = baselineAt(exId, ts);
    let r = run.get(exId);
    if (!r || r.base !== base) run.set(exId, r = { base, rec: emptyRec() });
    return r.rec;
  };
  const ws = state.workouts;
  for (let i = 0; i < ws.length;) {
    // workouts that start at the same moment don't count for each other
    let j = i;
    while (j < ws.length && ws[j].start === ws[i].start) j++;
    const group = ws.slice(i, j);
    for (const w of group) w.prs = workoutPRs(w, exId => clone(recAt(exId, w.start)));
    for (const w of group) for (const exId of new Set(w.ex.map(x => x.exId))) {
      const rec = recAt(exId, w.start), k = getEx(exId).k;
      let used = false;
      for (const x of w.ex) if (x.exId === exId) for (const s of x.sets) { if (s.done) used = true; addToRec(rec, x, s, k); }
      if (used) rec.sessions++;
    }
    i = j;
  }
}
function lastPerf(exId, before, excludeId) {
  for (let i = state.workouts.length - 1; i >= 0; i--) {
    const w = state.workouts[i];
    if (w.start >= before || w.id === excludeId) continue;
    const x = w.ex.find(x => x.exId === exId && x.sets.some(s => s.done));
    if (x) return { w, x, archived: w.start < baseline(exId) };
  }
  return null;
}
// samples are numbered apart, so your first workout is number 1 whether or not they're loaded
function sessionNumber(w) { return sessionNums && sessionNums.has(w) ? sessionNums.get(w) : state.workouts.filter(o => !!o.demo === !!w.demo).indexOf(w) + 1; }
const nextSession = () => mine(state.workouts).length + 1;
function muscleSets(ws) {
  const m = {};
  for (const w of ws) for (const x of w.ex) {
    const e = getEx(x.exId);
    const n = sum(x.sets, s => s.done && s.t !== 'W' ? setWeight(s) : 0);
    if (!n) continue;
    m[e.m] = (m[e.m] || 0) + n;
    for (const sm of e.sec) m[sm] = (m[sm] || 0) + n * 0.5;
  }
  return Object.entries(m).filter(([k]) => k !== 'cardio' && k !== 'mobility').sort((a, b) => b[1] - a[1]);
}
function exSeries(exId, metric, from = 0, to = Infinity) {
  const k = getEx(exId).k, pts = [];
  for (const w of state.workouts) {
    if (w.start < from || w.start >= to) continue;
    const xs = w.ex.filter(x => x.exId === exId);
    if (!xs.some(x => x.sets.some(s => s.done))) continue;
    const rec = emptyRec();
    let vol = 0;
    for (const x of xs) for (const s of x.sets) { addToRec(rec, x, s, k); vol += setVolume(x, s); }
    const y = metric === 'e1rm' ? rec.e1rm : metric === 'top' ? rec.w : metric === 'vol' ? vol
      : metric === 'reps' ? rec.reps : metric === 'sec' ? rec.sec : rec.dist;
    if (y > 0) pts.push({ x: w.start, y, wid: w.id });
  }
  return pts;
}
function metricsFor(k) {
  if (k === 'wr') return [['e1rm', T('Est. 1RM')], ['top', T('Heaviest')], ['vol', T('Volume')]];
  if (k === 'bw') return [['reps', T('Most reps')], ['top', T('Added weight')], ['vol', T('Volume')]];
  if (k === 'aw') return [['reps', T('Most reps')]];
  if (k === 'dur' || k === 'wdur') return [['sec', T('Longest')]];
  return [['dist', T('Distance')], ['sec', T('Time')]];
}
function fmtMetric(metric, v, k) {
  if (metric === 'reps') return TN(Math.round(v), '{n} rep', '{n} reps');
  if (metric === 'sec') return fmtClock(v);
  if (metric === 'dist') return dispDist(v, k) + ' ' + distUnit(k);
  if (metric === 'vol') return fmtVol(v);
  return fmtW(v, metric === 'e1rm' ? 1 : null);
}
// weeks in a row with a workout of your own (sample workouts don't make a streak)
function streakWeeks() {
  const own = state.workouts.filter(w => !w.demo);
  if (!own.length) return 0;
  const weeks = new Set(own.map(w => weekStart(w.start)));
  let wk = weekStart(Date.now());
  if (!weeks.has(wk)) wk = weekStart(wk - 3 * DAY);
  let n = 0;
  while (weeks.has(wk)) { n++; wk = weekStart(wk - 3 * DAY); }
  return n;
}

/* ============================== Set formatting ============================== */

function effDisp(rir) {
  if (rir == null) return '';
  if (state.settings.effort === 'rpe') return trimNum(10 - rir, 1);
  return rir >= 5 ? '5+' : trimNum(rir, 1);
}
const effName = () => term(state.settings.effort === 'rpe' ? 'RPE' : 'RIR');
function fmtSet(x, s, k, withEff = true) {
  k = k || getEx(x.exId).k;
  const reps = `${s.r ?? 0}`;
  let t;
  if (k === 'wr') t = `${dispW(s.w || 0)} × ${reps}`;
  else if (k === 'bw') t = s.w ? `${signed('+' + dispW(s.w))} × ${reps}` : TN(s.r ?? 0, '{n} rep', '{n} reps');
  else if (k === 'aw') t = s.w ? `${signed('−' + dispW(s.w))} × ${reps}` : TN(s.r ?? 0, '{n} rep', '{n} reps');
  else if (k === 'dur') t = fmtClock(s.sec || 0);
  else if (k === 'wdur') t = `${dispW(s.w || 0)} · ${fmtClock(s.sec || 0)}`;
  else if (k === 'dist') t = `${dispDist(s.dist || 0, k)} ${distUnit(k)}${s.sec ? ' · ' + fmtClock(s.sec) : ''}`;
  else t = `${dispW(s.w || 0)} · ${dispDist(s.dist || 0, k)} ${distUnit(k)}`;
  if (withEff && s.rir != null && hasReps(k) && state.settings.effort !== 'off') t += ` @${effDisp(s.rir)}`;
  return t;
}
function setLabel(sets, j) {
  const s = sets[j];
  if (s.side) return term(s.side);
  if (s.t !== 'N') return SET_TYPES[s.t].short;
  return String(sets.slice(0, j + 1).filter(o => o.t === 'N' && !o.side).length);
}
// the set marker is a small weight plate: its colour says the kind of set, it fills in when the set is done,
// warm-ups have a dashed rim, and one-side sets wear L (green) or R (purple) with the set kind as a tag
const badge = (t, label, attrs = '', side = '') => `<button class="badge t-${t}${side ? ' side side-' + side : ''}" ${side && t !== 'N' ? `data-tag="${SET_TYPES[t].short}"` : ''} ${attrs} aria-label="${esc(!side ? SET_TYPES[t].label : side === 'L' ? T('Left side, {type}', { type: SET_TYPES[t].label }) : T('Right side, {type}', { type: SET_TYPES[t].label }))}">${esc(label)}</button>`;
const fullLabel = (sets, j) => { const s = sets[j]; return s.side && s.t !== 'N' ? SET_TYPES[s.t].short + term(s.side) : setLabel(sets, j); };
// Lyfta-style one-line set: "W  72.5 kg · 4 reps", "R  45 kg · 5 reps · 1 RIR"
function lineTag(sets, j) {
  const s = sets[j];
  // a one-side warm-up reads "WL": the W in the warm-up colour, the L in the left colour
  if (s.side && s.t !== 'N') return `<span class="lt lt-${s.t}">${esc(SET_TYPES[s.t].short)}<span class="lt-${s.side}">${term(s.side)}</span></span>`;
  return `<span class="lt lt-${s.side || s.t}">${esc(fullLabel(sets, j))}</span>`;
}
function fmtLine(x, s, k) {
  k = k || getEx(x.exId).k;
  const parts = [];
  if (hasWeight(k) && s.w != null) parts.push(signed(`${k === 'bw' ? '+' : k === 'aw' ? '−' : ''}${dispW(s.w)} ${U()}`));
  if (hasReps(k)) parts.push(TN(s.r ?? 0, '{n} rep', '{n} reps'));
  if (hasDist(k) && s.dist != null) parts.push(`${dispDist(s.dist, k)} ${distUnit(k)}`);
  if (hasTime(k) && s.sec != null) parts.push(fmtClock(s.sec));
  if (s.rir != null && hasReps(k) && state.settings.effort !== 'off') parts.push(`${effDisp(s.rir)} ${effName()}`);
  return parts.join(' · ');
}

/* ============================== Shell ============================== */

const TABS = [['train', 'Train', 'dumbbell'], ['history', 'History', 'clock'], ['library', 'Exercises', 'list'], ['progress', 'Progress', 'chart'], ['settings', 'Settings', 'sliders']].map(([id, l, ic]) => [id, T(l), ic]);

function applyTheme() {
  const t = state.settings.theme;
  if (t === 'auto') document.documentElement.removeAttribute('data-theme');
  else document.documentElement.setAttribute('data-theme', t);
  const y2k = state.settings.style === 'y2k';
  document.documentElement.dataset.style = y2k ? 'y2k' : 'clean';
  // the Y2K sheet only takes part in styling while it's chosen, so the clean look pays nothing for it
  const sheet = $('#y2kcss');
  if (sheet) sheet.media = y2k ? 'all' : 'not all';
  if (y2k) startY2k();
  else { clearInterval(hudTimer); const hud = $('#hud'); if (hud) hud.innerHTML = ''; }
  applyText();
  applyColors();
}
// Text size: every font size in the styles is multiplied by --fs (an installed web app on iPhone doesn't follow the
// system's text size, so the app has its own)
const TEXT_SIZES = { m: 1, l: 1.1, xl: 1.2 };
function applyText() {
  const f = TEXT_SIZES[state.settings.text] || 1;
  if (f === 1) document.documentElement.style.removeProperty('--fs'); else document.documentElement.style.setProperty('--fs', f);
  document.documentElement.dataset.text = f === 1 ? 'm' : state.settings.text;
}
/* ============================== Colours: every colour, for each style (Clean and Y2K) and each mode (dark and light) ============================== */

// what each style starts from, in dark and in light mode: every colour is kept per style and per mode, so a change to
// one never touches another. "@accent" follows another colour of the same mode; null is worked out from the others
// (the cards from the background; Y2K's text and greys from its frame colour)
const TYPE_KEYS = ['W', 'B', 'D', 'F', 'A', 'RP', 'M', 'C', 'P', 'E'];
const BRAND_KEYS = ['accent', 'good', 'gold', 'bad', 'left', 'right', 'frame', 'hot'], SURF_KEYS = ['bg', 'panel', 'ink', 'ink2'];
const Y2K_TYPES = { W: '#D9E2F5', B: '#8A9BE0', D: '#6F7DFF', F: '@bad', A: '@hot', RP: '@hot', M: '@accent', C: '#A9B8F5', P: '#8A9BE0', E: '@accent' };
const PALETTES = {
  clean: {
    dark: { accent: '#0A84FF', good: '#30D158', gold: '#FFD60A', bad: '#FF453A', left: '#32D74B', right: '#BF5AF2', bg: '#000000', panel: null, ink: '#F5F5F7', ink2: '#ABABB3',
      types: { W: '#FFD60A', B: '#8E8E93', D: '#5E5CE6', F: '@bad', A: '#FF9F0A', RP: '#FF375F', M: '#66D4CF', C: '#A3D65C', P: '#AC8E68', E: '#64D2FF' } },
    light: { accent: '#007AFF', good: '#1F9D47', gold: '#B88600', bad: '#E0352B', left: '#1E9E45', right: '#9F45D8', bg: '#F2F2F7', panel: null, ink: '#111114', ink2: '#4A4A52',
      types: { W: '#C79A00', B: '#8E8E93', D: '#5E5CE6', F: '@bad', A: '#E08600', RP: '#FF375F', M: '#12A39B', C: '#6A9A1F', P: '#AC8E68', E: '#0A9FD0' } }
  },
  y2k: {
    dark: { frame: '#1F3BFF', accent: '#19F0FF', hot: '#FF2D8F', good: '@accent', gold: '#FFD60A', bad: '@hot', left: '@accent', right: '@hot', bg: '#05060F', panel: null, ink: null, ink2: null, types: Y2K_TYPES },
    light: { frame: '#1F3BFF', accent: '#19F0FF', hot: '#FF2D8F', good: '@accent', gold: '#B88600', bad: '@hot', left: '@accent', right: '@hot', bg: '#DCE2EE', panel: null, ink: '#05060F', ink2: null, types: Y2K_TYPES }
  }
};
// quick picks; any other colour comes from the colour wheel or a hex code
const SWATCHES = {
  any: ['#0A84FF', '#5E5CE6', '#BF5AF2', '#FF375F', '#FF453A', '#FF9F0A', '#FFD60A', '#30D158', '#00C7BE', '#64D2FF', '#AC8E68', '#F5F5F7'],
  neon: ['#1F3BFF', '#19F0FF', '#FF2D8F', '#B967FF', '#05FFA1', '#FF71CE', '#39FF14', '#FFE600', '#FFB000', '#FF3B3B', '#7C4DFF', '#E8F6FF'],
  bgdark: ['#000000', '#15202B', '#1C1C1E', '#2C2C2E', '#0B1020', '#0A1A24', '#0D1A14', '#140D1C', '#1C1410', '#202124', '#05060F', '#0B0B10'],
  bglight: ['#F2F2F7', '#FFFFFF', '#F7F9F9', '#E5E5EA', '#EAF2FB', '#E8EFE6', '#FBEFF3', '#F4EFE6', '#F3EBDD', '#EFEBFA', '#DCE2EE', '#EDEDED'],
  paneldark: ['#121214', '#192734', '#16181C', '#2C2C2E', '#3A3A3C', '#141B33', '#10242F', '#14251C', '#21152B', '#2A201A', '#0A0F2E', '#1E1E22'],
  panellight: ['#FFFFFF', '#FBFBFD', '#F7F9F9', '#FFFDF8', '#F5F9FF', '#F7FBF6', '#FFF7FA', '#FAF6EF', '#F8F6FD', '#EEF2F9', '#F2F2F7', '#E9E9EE'],
  inkdark: ['#F5F5F7', '#FFFFFF', '#E7E9EA', '#F7F9F9', '#EDE6D6', '#E8F0FF', '#D9FFD9', '#FFE8C2', '#FFE4EC', '#E0F7FF', '#F2F2F2', '#DADADA'],
  ink2dark: ['#ABABB3', '#8B98A5', '#71767B', '#8E8E93', '#C7C7CC', '#A9B8F5', '#9AA6C8', '#B5AA98', '#7FCF8A', '#D1A3B8', '#9CB4C0', '#A1A1AA'],
  inklight: ['#111114', '#000000', '#0F1419', '#1C1C1E', '#2B2620', '#05060F', '#14213D', '#102A1C', '#2A1020', '#3A2A10', '#202020', '#333333'],
  ink2light: ['#4A4A52', '#536471', '#6E6E73', '#3C3C43', '#6B6257', '#26305E', '#5B6770', '#3F5E4A', '#6A4458', '#5E5040', '#555555', '#707070']
};
// whole looks at once
const COLOR_PRESETS = {
  clean: [
    ['Default', {}],
    ['X Dim', { accent: '#1D9BF0', good: '#00BA7C', dark: { bg: '#15202B', panel: '#192734', ink: '#F7F9F9', ink2: '#8B98A5' }, light: { bg: '#F7F9F9', panel: '#FFFFFF', ink: '#0F1419', ink2: '#536471' } }],
    ['Lights out', { accent: '#1D9BF0', good: '#00BA7C', dark: { bg: '#000000', panel: '#16181C', ink: '#E7E9EA', ink2: '#71767B' }, light: { bg: '#FFFFFF', panel: '#F7F9F9', ink: '#0F1419', ink2: '#536471' } }],
    ['Graphite', { dark: { bg: '#1C1C1E', panel: '#2C2C2E', ink2: '#AEAEB2' }, light: { bg: '#E5E5EA', panel: '#F2F2F7' } }],
    ['Midnight', { accent: '#7C9CFF', good: '#3DDC97', dark: { bg: '#0B1020', panel: '#141B33', ink: '#E6EBFF', ink2: '#9AA6C8' }, light: { bg: '#EAF2FB', panel: '#F5F9FF', ink: '#14213D', ink2: '#4A5878' } }],
    ['Ocean', { accent: '#00C7BE', good: '#64D2FF', dark: { bg: '#0A1A24', panel: '#10242F' }, light: { bg: '#E6F4F6' } }],
    ['Crimson', { accent: '#FF375F', good: '#FF9F0A', dark: { bg: '#0B0B10' } }],
    ['Violet', { accent: '#BF5AF2', good: '#64D2FF', left: '#64D2FF', right: '#FF375F', dark: { bg: '#140D1C', panel: '#21152B' }, light: { bg: '#EFEBFA', panel: '#F8F6FD' } }],
    ['Forest', { accent: '#30D158', good: '#A3D65C', dark: { bg: '#0D1A14', panel: '#14251C' }, light: { bg: '#E8EFE6', panel: '#F7FBF6' } }],
    ['Sunset', { accent: '#FF9F0A', good: '#FF375F', dark: { bg: '#1C1410', panel: '#2A201A' }, light: { bg: '#F4EFE6', panel: '#FFFDF8' } }],
    ['Paper', { accent: '#C2410C', good: '#4D7C0F', gold: '#D97706', dark: { bg: '#1A1714', panel: '#24201C', ink: '#F2EBDD', ink2: '#B5AA98' }, light: { bg: '#F3EBDD', panel: '#FFFDF8', ink: '#2B2620', ink2: '#6B6257' } }],
    ['Mono', { accent: '#F5F5F7', good: '#AEAEB2', left: '#F5F5F7', right: '#8E8E93', gold: '#F5F5F7' }]
  ],
  y2k: [
    ['Default', {}],
    ['Vaporwave', { frame: '#B967FF', accent: '#05FFA1', hot: '#FF71CE', dark: { bg: '#120A1F' }, light: { bg: '#EDE4F7' } }],
    ['Matrix', { frame: '#00A63E', accent: '#39FF14', hot: '#E6FF00', dark: { bg: '#020A04' }, light: { bg: '#DDEBDD' } }],
    ['Red alert', { frame: '#E0102F', accent: '#FF5C5C', hot: '#FFD60A', dark: { bg: '#0F0505' }, light: { bg: '#F0E0E0' } }],
    ['Amber', { frame: '#B35A00', accent: '#FFB000', hot: '#FF5F1F', dark: { bg: '#0D0700' }, light: { bg: '#F1E6D6' } }],
    ['Ice', { frame: '#3D7BFF', accent: '#E8F6FF', hot: '#8FD3FF', dark: { bg: '#060B12' } }],
    ['Sakura', { frame: '#FF5FA2', accent: '#FFC2DD', hot: '#9B5CFF', dark: { bg: '#12060C' }, light: { bg: '#F7E6EE' } }],
    ['Chrome', { frame: '#8A8F99', accent: '#FFFFFF', hot: '#C0C6D0', dark: { bg: '#070708' }, light: { bg: '#E4E5E8' } }]
  ]
};
const hexRgb = h => [1, 3, 5].map(i => parseInt(h.slice(i, i + 2), 16));
const rgba = (h, a) => `rgba(${hexRgb(h).join(', ')}, ${a})`;
const mixHex = (a, b, t) => '#' + [1, 3, 5].map(i => Math.round(parseInt(a.slice(i, i + 2), 16) * (1 - t) + parseInt(b.slice(i, i + 2), 16) * t).toString(16).padStart(2, '0')).join('').toUpperCase();
// relative luminance and contrast ratio, as in the web accessibility guidelines (WCAG)
function luma(h) { const [r, g, b] = hexRgb(h).map(v => { v /= 255; return v <= 0.03928 ? v / 12.92 : Math.pow((v + 0.055) / 1.055, 2.4); }); return 0.2126 * r + 0.7152 * g + 0.0722 * b; }
const contrastOf = (a, b) => { const x = luma(a), y = luma(b); return (Math.max(x, y) + 0.05) / (Math.min(x, y) + 0.05); };
// a colour moved toward black (or white) until it stands out from `bg` by `min`; 3 : 1 is enough for buttons and bold text
function readable(c, bg, min) {
  const to = luma(bg) > 0.4 ? '#000000' : '#FFFFFF';
  let t = 0, out = c;
  while (contrastOf(out, bg) < min && t < 1) { t = Math.min(1, t + 0.05); out = mixHex(c, to, t); }
  return out;
}
// a background (or cards) picked for dark mode is kept dark enough for light text on it, and for light mode light enough
function darkBg(c, max = 0.06) { let t = 0, out = c; while (luma(out) > max && t < 1) { t = Math.min(1, t + 0.05); out = mixHex(c, '#000000', t); } return out; }
function lightBg(c, min = 0.55) { let t = 0, out = c; while (luma(out) < min && t < 1) { t = Math.min(1, t + 0.05); out = mixHex(c, '#FFFFFF', t); } return out; }
const normHex = v => { v = String(v || '').trim().replace(/^#?/, '#'); if (/^#[0-9a-f]{3}$/i.test(v)) v = '#' + [...v.slice(1)].map(c => c + c).join(''); return /^#[0-9a-f]{6}$/i.test(v) ? v.toUpperCase() : null; };
const styleNow = () => state.settings.style === 'y2k' ? 'y2k' : 'clean';
const palKey = st => st === 'y2k' ? 'colorsY2k' : 'colors';
const userPal = (st = styleNow()) => state.settings[palKey(st)] || {};
// one colour of a mode ('accent', 'bg', 'types.W'): yours, else the style's own, following another colour where the
// style says so. Worked-out ones (null) are left to tokens()
function palGet(st, pal, mode, key) {
  const [a, b] = key.split('.'), mine = pal[mode] || {}, def = PALETTES[st][mode];
  let v = b ? (mine[a] || {})[b] : mine[a];
  if (!v) v = b ? def[a][b] : def[a];
  return typeof v === 'string' && v[0] === '@' ? palGet(st, pal, mode, v.slice(1)) : v || null;
}
// the colour in use (as in dark mode, like the end screen and its cards): yours where you picked one, otherwise the default
const colorOf = (k, st = styleNow()) => palGet(st, userPal(st), 'dark', k);
// saved colours, tidied: only real colours, each mode on its own. Before v40 the main colours and set types were shared
// by both modes (they go to both, so nothing changes), and before v38 the background sat at the top (dark mode's)
function cleanPal(p) {
  if (!p || typeof p !== 'object' || Array.isArray(p)) return {};
  const pick = (o, keys) => { const r = {}; if (o && typeof o === 'object') for (const k of keys) if (normHex(o[k])) r[k] = normHex(o[k]); return r; };
  const out = {}, shared = pick(p, BRAND_KEYS), sharedT = pick(p.types, TYPE_KEYS);
  for (const m of ['dark', 'light']) {
    const o = p[m] && typeof p[m] === 'object' ? p[m] : {};
    const r = { ...shared, ...pick(o, [...BRAND_KEYS, ...SURF_KEYS]) }, t = { ...sharedT, ...pick(o.types, TYPE_KEYS) };
    if (m === 'dark' && !r.bg && normHex(p.bg)) r.bg = normHex(p.bg);
    if (Object.keys(t).length) r.types = t;
    if (Object.keys(r).length) out[m] = r;
  }
  return out;
}
// every colour token of a style in one mode, worked out from a palette. Kept readable: the page and cards stay dark
// (or light), text stands out from the cards, and in light mode each colour is darkened just enough to read on them
function tokens(st, pal, mode) {
  const g = k => palGet(st, pal, mode, k), dark = mode === 'dark', y2k = st === 'y2k';
  const on = c => contrastOf(c, '#FFFFFF') >= 3 ? '#FFFFFF' : mixHex(c, '#000000', 0.86);
  const up = (c, t) => mixHex(c, '#FFFFFF', t), down = (c, t) => mixHex(c, '#000000', t);
  const F = y2k ? g('frame') : null;
  const B = dark ? darkBg(g('bg')) : lightBg(g('bg'));
  let P = g('panel') || (y2k ? (dark ? mixHex(B, F, 0.15) : up(B, 0.55)) : dark ? up(B, 0.07) : up(B, 0.85));
  P = dark ? darkBg(P, 0.13) : lightBg(P, 0.6);
  const I = readable(g('ink') || up(F, 0.91), P, 7);
  const I2 = readable(g('ink2') || (dark ? up(F, 0.65) : mixHex(I, F, 0.3)), P, 4.5);
  // in light mode a colour has to read on the darker of the page and the cards (the harder of the two)
  const under = luma(B) < luma(P) ? B : P;
  const fit = (c, min) => dark ? c : readable(c, under, min);
  const A = fit(g('accent'), 3), G = fit(g('good'), 2.6), X = fit(g('bad'), 3), Au = fit(g('gold'), 2.2);
  const v = {
    '--accent': A, '--on-accent': on(A), '--accent-soft': rgba(A, y2k ? 0.12 : dark ? 0.17 : 0.1),
    '--good': G, '--on-good': on(G), '--good-soft': rgba(G, y2k && !dark ? 0.1 : y2k ? 0.12 : 0.14),
    '--bad': X, '--bad-soft': rgba(X, dark ? 0.15 : 0.1), '--side-l': fit(g('left'), 2.6), '--side-r': fit(g('right'), 2.6),
    '--gold': Au, '--gold-2': mixHex(Au, '#FF3B00', 0.35),
    '--bg': B, '--panel': P, '--status-band': B, '--ink': I, '--ink-2': I2, '--muted': readable(mixHex(I2, B, dark ? (y2k ? 0.4 : 0.32) : 0.21), P, 3)
  };
  for (const k of TYPE_KEYS) { const c = fit(g('types.' + k), 2.6), n = k.toLowerCase(); v['--p-' + n] = c; v['--on-p-' + n] = on(c); }
  if (!y2k) {
    Object.assign(v, dark
      ? { '--panel-2': up(P, 0.045), '--panel-3': up(P, 0.11), '--line': up(P, 0.065), '--line-2': up(P, 0.15), '--grid': up(P, 0.05), '--seg-on': up(P, 0.17), '--bar-bg': P, '--term-bg': down(B, 0.4), '--glow': `0 12px 30px -10px ${rgba(A, 0.75)}` }
      : { '--panel-2': down(P, 0.05), '--panel-3': down(P, 0.1), '--line': down(P, 0.1), '--line-2': down(P, 0.18), '--grid': down(P, 0.07), '--seg-on': P, '--bar-bg': mixHex(P, B, 0.35), '--term-bg': P, '--glow': `0 12px 26px -12px ${rgba(A, 0.7)}` });
    return v;
  }
  // Y2K: the frame colour tints the panels and lines; the HUD, wells, tab bar and number pad stay dark in light mode too
  const H = g('hot');
  Object.assign(v, { '--cyan': g('accent'), '--magenta': H, '--term-ink': g('accent'), '--glow': `0 0 12px ${rgba(F, 0.8)}` });
  if (dark) {
    Object.assign(v, {
      '--cobalt': F, '--navy': B, '--panel-2': mixHex(P, F, 0.1), '--panel-3': mixHex(P, F, 0.28), '--line': mixHex(B, F, 0.52), '--line-2': mixHex(B, F, 0.85), '--grid': mixHex(B, F, 0.3), '--seg-on': F,
      '--bar-bg': P, '--term-bg': down(B, 0.55), '--bevel-hi': up(F, 0.2), '--bevel-lo': down(B, 0.5), '--titlebar': `linear-gradient(90deg, ${F} 0%, ${mixHex(F, B, 0.55)} 60%, ${B} 100%)`,
      '--well': down(mixHex(B, F, 0.04), 0.5), '--deck': P, '--track': mixHex(B, F, 0.2), '--y-fig': mixHex(B, F, 0.4), '--y-fig-m': mixHex(B, F, 0.52), '--hud-dim': v['--muted']
    });
  } else {
    const d = tokens(st, pal, 'dark'), C = readable(F, under, 3);
    for (const k of ['--navy', '--well', '--deck', '--track', '--y-fig', '--y-fig-m', '--hud-dim', '--titlebar']) v[k] = d[k];
    Object.assign(v, {
      '--cobalt': C, '--panel-2': mixHex(P, B, 0.6), '--panel-3': mixHex(B, F, 0.1), '--line': down(mixHex(B, F, 0.3), 0.08), '--line-2': down(mixHex(B, F, 0.5), 0.15), '--grid': mixHex(B, F, 0.1), '--seg-on': C,
      '--bar-bg': P, '--term-bg': d['--bg'], '--bevel-hi': '#FFFFFF', '--bevel-lo': down(mixHex(B, F, 0.5), 0.15)
    });
  }
  return v;
}
// only what your colours change, so everything you left alone keeps the stylesheet's own hand-picked colours
function tokenDiff(st, pal, mode) {
  const mine = tokens(st, pal, mode), base = tokens(st, {}, mode), out = {};
  for (const k in mine) if (mine[k] !== base[k]) out[k] = mine[k];
  return out;
}
const cssVars = v => Object.entries(v).map(([k, x]) => `${k}: ${x};`).join(' ');
// your colours as one small stylesheet after the main ones, for both styles. The end-of-workout screen and the
// record banner, which are always dark, take the dark-mode ones
function applyColors() {
  let el = $('#usercolors');
  if (!el) { el = document.createElement('style'); el.id = 'usercolors'; document.head.append(el); }
  const css = [];
  for (const st of ['clean', 'y2k']) {
    const pal = state.settings[palKey(st)] || {}, R = st === 'y2k' ? ':root[data-style="y2k"]' : ':root:not([data-style="y2k"])';
    const d = cssVars(tokenDiff(st, pal, 'dark')), l = cssVars(tokenDiff(st, pal, 'light'));
    if (d) css.push(`@media (prefers-color-scheme: dark) { ${R}:not([data-theme="light"]) { ${d} } }`, `${R}[data-theme="dark"] { ${d} }`, `${R} .fin, ${R} .prfx-card { ${d} }`);
    if (l) css.push(`@media (prefers-color-scheme: light) { ${R}:not([data-theme="dark"]) { ${l} } }`, `${R}[data-theme="light"] { ${l} }`);
  }
  el.textContent = css.join('\n');
  if (styleNow() === 'y2k') numGrid();
  bodySprite();
}
// the stylesheets' own colours for a style and mode (read from the stylesheets, so the preview always matches them)
function sheetTokens(sel) {
  const out = {};
  for (const sh of document.styleSheets) {
    let rules = [];
    try { rules = sh.cssRules || []; } catch (e) { continue; }
    for (const r of rules) if (r.selectorText === sel) for (let i = 0; i < r.style.length; i++) { const p = r.style[i]; if (p.startsWith('--') || p === 'color-scheme') out[p] = r.style.getPropertyValue(p).trim(); }
  }
  return out;
}
const baseTokens = (st, mode) => ({ ...sheetTokens(':root'), ...(mode === 'light' ? sheetTokens(':root[data-theme="light"]') : {}),
  ...(st === 'y2k' ? { ...sheetTokens(':root[data-style="y2k"]'), ...(mode === 'light' ? sheetTokens(':root[data-style="y2k"][data-theme="light"]') : {}) } : {}) });
const darkNow = () => state.settings.theme === 'dark' || (state.settings.theme !== 'light' && matchMedia('(prefers-color-scheme: dark)').matches);
// a few parts of a workout, drawn with the real styles, to see the colours before saving them
function colorPreview() {
  const cell = (v, cls = '') => `<span class="cell ${cls}">${v}</span>`;
  return `<div class="cpv-top"><div><b>${T('Full Body')}</b><small><span class="cpv-clock">7:59</span> · ${T('<b class="{bump}">{done}</b>/{total} sets', { bump: '', done: 3, total: 22 })}</small></div><span class="btn primary sm">${T('Finish')}</span></div>
    <div class="wo-prog cpv-prog"><span class="full"><i style="width:100%"></i></span><span class="cur"><i style="width:50%"></i></span><span><i style="width:0"></i></span><span><i style="width:0"></i></span></div>
    <div class="exc cpv-exc"><div class="sets" style="--cols:${setCols('wr', true, false)}">
      <div class="set-row done"><span class="badge t-N">1</span><div class="prev"><span class="none">50×5</span></div>${cell('50')}${cell('5')}${cell('1', 'eff has')}<span class="check">${icon('check')}</span></div>
      <div class="set-row"><span class="badge t-N">2</span><div class="prev"><span class="none">50×5</span></div>${cell('52.5', 'kp-on')}${cell('<span class="ph">5</span>', 'empty')}${cell('<span class="ph">1</span>', 'eff empty')}<span class="check">${icon('check')}</span></div>
      <div class="pr-row">${icon('trophy')}<span>${T('New record: {list}', { list: T('Heaviest') })}</span></div>
    </div></div>
    <div class="cpv-types">${TYPE_KEYS.map(k => `<span class="badge filled t-${k}" ${window.AR_TERMS ? '' : 'lang="en"'}>${esc(SET_TYPES[k].short)}</span>`).join('')}</div>
    <div class="cpv-misc"><span class="badge side side-L t-N">L</span><span class="badge side side-R t-N">R</span><span class="switch on"><span></span></span><span class="seg"><button class="on">${T('On')}</button><button>${T('Off')}</button></span><span class="cpv-del">${icon('trash')}${T('Delete')}</span></div>
    <div class="kp-grid cpv-kp"><span class="kp-k">7</span><span class="kp-k">8</span><span class="kp-k fn">${T('Next')}</span><span class="kp-k log">${icon('check')}${T('Log')}</span></div>`;
}
// the colours in the editor, in groups. k is where a colour is kept within the mode being edited: 'accent', 'bg' or 'types.W'
function colorGroups(st) {
  const y = st === 'y2k';
  return [
    { id: 'main', h: T('Main colours'), slots: [
      ...(y ? [{ k: 'frame', name: T('Frame'), desc: T('Window borders, title bars, glows and the dots behind everything.'), sw: 'neon' }] : []),
      { k: 'accent', name: T('Accent'), desc: y ? T('The bright one: buttons, the box you’re typing in, readouts and the Log key.') : T('Buttons, the box you’re typing in, links and the progress bar.'), sw: y ? 'neon' : 'any' },
      ...(y ? [{ k: 'hot', name: T('Highlight'), desc: T('The second neon: labels, the right side and Delete.'), sw: 'neon' }] : []),
      { k: 'good', name: T('Done'), desc: T('Checked sets, the Log key, switches and the rest timer.'), sw: y ? 'neon' : 'any' },
      { k: 'gold', name: T('Records'), desc: T('New records, the trophy count and the end of a workout.'), sw: 'any' },
      { k: 'bad', name: T('Delete and warnings'), desc: T('Delete buttons, failure sets and warnings.'), sw: y ? 'neon' : 'any' }
    ] },
    { id: 'surf', h: T('Background and text'), slots: [
      { k: 'bg', name: T('Background'), desc: T('Behind everything.'), sw: 'bg', surf: true },
      { k: 'panel', name: T('Cards'), desc: T('Exercise cards, set rows, sheets and bars; the lines and greys follow them.'), sw: 'panel', surf: true },
      { k: 'ink', name: T('Text'), desc: T('Names, numbers and headings.'), sw: 'ink', surf: true },
      { k: 'ink2', name: T('Secondary text'), desc: T('Hints, last time’s numbers and labels; the faintest grey follows it.'), sw: 'ink2', surf: true }
    ] },
    { id: 'sides', h: T('Left and right'), slots: [
      { k: 'left', name: T('Left side'), desc: T('The L plate and left-side rows.'), sw: y ? 'neon' : 'any' },
      { k: 'right', name: T('Right side'), desc: T('The R plate and right-side rows.'), sw: y ? 'neon' : 'any' }
    ] },
    { id: 'types', h: T('Set types'), slots: TYPE_KEYS.map(k => ({ k: 'types.' + k, name: SET_TYPES[k].label, badge: k, sw: 'any' })) }
  ];
}
// the token that shows each colour, to find how it's shown
const SLOT_TOKEN = { accent: '--accent', good: '--good', gold: '--gold', bad: '--bad', left: '--side-l', right: '--side-r', frame: '--cobalt', hot: '--magenta', bg: '--bg', panel: '--panel', ink: '--ink', ink2: '--ink-2' };
// your colours for the style in use, one mode at a time: what you change in dark mode stays in dark mode
function colorsSheet() {
  const st = styleNow(), y = st === 'y2k';
  let draft = JSON.parse(JSON.stringify(userPal(st))), mode = darkNow() ? 'dark' : 'light';
  const shut = new Set(['sides', 'types']);
  const other = () => mode === 'dark' ? 'light' : 'dark';
  const own = k => { const [a, b] = k.split('.'), o = draft[mode] || {}; return b ? (o[a] || {})[b] : o[a]; };
  const tokenOf = k => k.startsWith('types.') ? '--p-' + k.slice(6).toLowerCase() : SLOT_TOKEN[k];
  const defOf = k => { const [a, b] = k.split('.'), d = PALETTES[st][mode]; return b ? d[a][b] : d[a]; };
  // the colour a slot shows in its dot: yours, or the default (worked out where the style works it out)
  const cur = k => own(k) || palGet(st, draft, mode, k) || tokens(st, draft, mode)[tokenOf(k)];
  const follows = k => { const d = defOf(k); return typeof d === 'string' && d[0] === '@' ? d.slice(1) : null; };
  const nameOf = k => (colorGroups(st).flatMap(g => g.slots).find(s => s.k === k) || {}).name || k;
  const pvVars = () => cssVars({ ...baseTokens(st, mode), ...tokenDiff(st, draft, mode) });
  // a note when a colour is shown differently than picked, is hard to see, or follows another one
  const note = k => {
    const c = own(k);
    if (!c) { const f = follows(k); return f ? T('Same as {name} unless you pick one.', { name: nameOf(f) }) : ''; }
    const shown = tokens(st, draft, mode)[tokenOf(k)];
    if (SURF_KEYS.includes(k)) {
      if (shown === c) return '';
      if (k === 'bg' || k === 'panel') return mode === 'dark' ? T('Shown a little darker, so text stays easy to read.') : T('Shown a little lighter, so text stays easy to read.');
      return T('Adjusted a little so it stays easy to read.');
    }
    if (mode === 'dark') return contrastOf(c, tokens(st, draft, 'dark')['--panel']) < 2 ? T('Hard to see on the dark background.') : '';
    return shown !== c ? T('Shown a little darker, so it reads on the light background.') : '';
  };
  const swatchList = s => SWATCHES[s.surf ? s.sw + mode : s.sw];
  const slotHTML = s => {
    const c = cur(s.k);
    return `<section class="cslot" data-k="${s.k}">
      <div class="cslot-h">${s.badge ? `<span class="badge filled t-${s.badge} cslot-badge" ${window.AR_TERMS ? '' : 'lang="en"'}>${esc(SET_TYPES[s.badge].short)}</span>` : `<span class="cdot" style="background:${c}"></span>`}<div><b>${esc(s.name)}</b>${s.desc ? `<small>${s.desc}</small>` : ''}</div><button class="link cslot-reset" data-a="reset" data-k="${s.k}" ${own(s.k) ? '' : 'hidden'}>${T('Default')}</button></div>
      <div class="cswatches">${swatchList(s).map(v => `<button class="csw ${v === c ? 'on' : ''}" style="--c:${v}" data-a="pick" data-k="${s.k}" data-v="${v}" aria-label="${v}" aria-pressed="${v === c}"></button>`).join('')}
        <label class="csw any" title="${T('Any colour')}"><input type="color" data-ck="${s.k}" value="${c.toLowerCase()}" aria-label="${esc(T('{name}: any colour', { name: s.name }))}"></label>
        <input class="chex" data-hex="${s.k}" value="${c}" maxlength="7" spellcheck="false" autocomplete="off" autocapitalize="characters" aria-label="${esc(T('{name}: hex code', { name: s.name }))}"></div>
      <p class="cnote">${note(s.k)}</p></section>`;
  };
  // a whole look (both modes) in a small picture of the mode being edited: the page, a card, and its main colours
  const presetHTML = ([n, p], i) => {
    const tk = tokens(st, cleanPal(p), mode), dots = y ? ['--cyan', '--magenta', '--good'] : ['--accent', '--good', '--gold'];
    return `<button class="cpreset" data-a="preset" data-i="${i}"><span class="cpreset-mock" style="background:${tk['--bg']}; border-color:${y ? tk['--cobalt'] : tk['--line-2']}"><i style="background:${tk['--panel']}"></i><span>${dots.map(d => `<b style="background:${tk[d]}"></b>`).join('')}</span></span>${esc(T(n))}</button>`;
  };
  const keepOpen = d => { for (const el of $$('details[data-sec]', d.el)) { if (el.open) shut.delete(el.dataset.sec); else shut.add(el.dataset.sec); } };
  const redraw = d => { keepOpen(d); refreshSheet(d); };
  // after a change: the preview, and that colour's dot, swatches, wheel, code, note and reset; the other notes may change too
  const paint = (d, k, from) => {
    $('.cpv', d.el).style.cssText = pvVars();
    const sec = $(`.cslot[data-k="${k}"]`, d.el);
    if (!sec) return;
    const c = cur(k), dot = $('.cdot', sec);
    if (dot) dot.style.background = c;
    for (const b of $$('.csw[data-v]', sec)) { b.classList.toggle('on', b.dataset.v === c); b.setAttribute('aria-pressed', b.dataset.v === c); }
    if (from !== 'wheel') $('input[type="color"]', sec).value = c.toLowerCase();
    if (from !== 'hex') $('.chex', sec).value = c;
    $('.cslot-reset', sec).hidden = !own(k);
    for (const n of $$('.cslot', d.el)) $('.cnote', n).textContent = note(n.dataset.k);
    // colours that follow this one: their dots and codes too
    for (const n of $$('.cslot', d.el)) if (n !== sec && !own(n.dataset.k)) { const cc = cur(n.dataset.k), dd = $('.cdot', n); if (dd) dd.style.background = cc; $('.chex', n).value = cc; $('input[type="color"]', n).value = cc.toLowerCase(); }
  };
  // a colour for the mode being edited only; picking the default (one that follows another colour aside) drops it
  const set = (k, v) => {
    const [a, b] = k.split('.'), o = { ...(draft[mode] || {}) }, same = v && v === defOf(k);
    if (b) { const t = { ...(o[a] || {}) }; if (!v || same) delete t[b]; else t[b] = v; if (Object.keys(t).length) o[a] = t; else delete o[a]; }
    else if (!v || same) delete o[a]; else o[a] = v;
    if (Object.keys(o).length) draft[mode] = o; else delete draft[mode];
  };
  const modeName = m => m === 'dark' ? T('Dark mode') : T('Light mode');
  openSheet({
    cls: 'wide colors-sheet',
    label: T('Colours'),
    render: () => `${sheetHead(T('Colours'), `<button class="btn sm primary" data-a="save">${T('Save')}</button>`, `<button class="btn ghost sm" data-a="sheetClose">${T('Cancel')}</button>`)}
      <div class="sheet-body pad">
        <div class="cpv-box"><div class="cpv-bar"><b>${T('Editing')}</b><div class="seg" role="group">${['dark', 'light'].map(m => `<button class="${mode === m ? 'on' : ''}" data-a="mode" data-v="${m}" aria-pressed="${mode === m}">${modeName(m)}</button>`).join('')}</div></div>
          <div class="cpv" style="${pvVars()}" inert>${colorPreview()}</div></div>
        <p class="muted small cstyle-note">${y ? T('The Y2K style’s colours for {mode}. Light and dark mode, and the Clean style, keep their own.', { mode: modeName(mode).toLowerCase() }) : T('The Clean style’s colours for {mode}. Light and dark mode, and the Y2K style, keep their own.', { mode: modeName(mode).toLowerCase() })}</p>
        <h3 class="sub-h">${T('Ready-made')}</h3>
        <p class="muted small csub">${T('A ready-made look sets both modes.')}</p>
        <div class="cpresets">${COLOR_PRESETS[st].map(presetHTML).join('')}</div>
        ${colorGroups(st).map(g => `<details class="csec" data-sec="${g.id}" ${shut.has(g.id) ? '' : 'open'}><summary><b>${g.h}</b><span class="csec-mode">${modeName(mode)}</span>${icon('down')}</summary>
          ${g.slots.map(slotHTML).join('')}</details>`).join('')}
        <div class="row-btns left"><button class="btn ghost" data-a="copy">${icon('copy')}${other() === 'light' ? T('Copy to light mode') : T('Copy to dark mode')}</button><button class="btn ghost" data-a="resetAll">${icon('reset')}${T('All back to default')}</button></div>
        <p class="muted small">${T('Copy gives the other mode these main, side and set-type colours; each mode keeps its own background and text.')}</p>
      </div>`,
    onInput: (el, d) => {
      if (el.dataset.ck) { set(el.dataset.ck, normHex(el.value)); paint(d, el.dataset.ck, 'wheel'); }
      else if (el.dataset.hex) { const h = normHex(el.value); if (h) { set(el.dataset.hex, h); paint(d, el.dataset.hex, 'hex'); } }
    },
    actions: {
      pick: (b, d) => { set(b.dataset.k, b.dataset.v); paint(d, b.dataset.k); },
      reset: (b, d) => { set(b.dataset.k, null); paint(d, b.dataset.k); },
      preset: (b, d) => { draft = cleanPal(COLOR_PRESETS[st][+b.dataset.i][1]); redraw(d); },
      resetAll: (b, d) => { draft = {}; redraw(d); },
      mode: (b, d) => { mode = b.dataset.v; redraw(d); },
      copy: (b, d) => {
        const from = draft[mode] || {}, to = { ...(draft[other()] || {}) };
        for (const k of BRAND_KEYS) { if (from[k]) to[k] = from[k]; else delete to[k]; }
        if (from.types) to.types = { ...from.types }; else delete to.types;
        if (Object.keys(to).length) draft[other()] = to; else delete draft[other()];
        toast(other() === 'light' ? T('Copied to light mode.') : T('Copied to dark mode.'));
      },
      save: (b, d) => {
        state.settings[palKey(st)] = cleanPal(draft);
        save(); applyColors(); closeSheet(d); render(); renderWorkout();
        toast(T('Colours saved.'));
      }
    }
  });
}
/* ----- Y2K style extras: its fonts, a number-grid backdrop and the HUD strip (styles live in y2k.css) ----- */
let hudTimer = null;
function startY2k() {
  if (!$('link[data-y2kfont]')) {
    const l = document.createElement('link');
    l.rel = 'stylesheet'; l.dataset.y2kfont = ''; l.crossOrigin = 'anonymous';
    l.href = 'https://fonts.googleapis.com/css2?family=DotGothic16&family=Orbitron:wght@700;900&family=Share+Tech+Mono&family=Silkscreen:wght@400;700&family=VT323&display=swap';
    document.head.append(l);
  }
  numGrid();
  renderHud();
  clearInterval(hudTimer);
  hudTimer = setInterval(() => { if (state.settings.style === 'y2k' && !document.hidden) tickHud(); else if (state.settings.style !== 'y2k') clearInterval(hudTimer); }, 1000);
}
// the faint grid of numbers behind everything, in the frame colour
let numGridFor = '';
function numGrid() {
  const c = colorOf('frame', 'y2k');
  if (c === numGridFor) return;
  numGridFor = c;
  let seed = 11, txt = '';
  const rnd = () => (seed = seed * 16807 % 2147483647) % 10;
  for (let r = 0; r < 14; r++) { let line = ''; for (let c = 0; c < 22; c++) line += rnd(); txt += `<text x="0" y="${r * 20 + 14}">${line}</text>`; }
  const svg = `<svg xmlns="http://www.w3.org/2000/svg" width="280" height="280"><g fill="${c}" fill-opacity=".12" font-family="monospace" font-size="12.5" letter-spacing="0">${txt}</g></svg>`;
  document.documentElement.style.setProperty('--numgrid', `url("data:image/svg+xml,${encodeURIComponent(svg)}")`);
}
function renderHud() {
  const el = $('#hud');
  if (!el) return;
  const sp = state.splits.find(x => x.id === state.activeSplit), st = sp ? splitToday(sp) : null;
  const next = st && sp.days[st.idx] && !isRest(sp.days[st.idx]) ? (tplById(sp.days[st.idx]) || {}).name : 'REST';
  const log = [`sessions_logged: ${mine(state.workouts).length}`, `streak: ${streakWeeks()}wk`, `next: ${(next || '').toUpperCase()}`, `library: ${LIB.length} entries`, `cache: ok`, `rest_timer: ${state.rest ? 'running' : 'idle'}`, `block: ${curBlock().name.toUpperCase()}`];
  el.innerHTML = `<span>LS-OS v1.3</span><b>SYS:OK</b><span class="hud-jp">稼働中</span><span data-hud="t"></span><span class="hud-w" data-hud="w"></span><span class="hud-log"><span>${log.map(esc).map(x => '&gt; ' + x).join('&nbsp;&nbsp;&nbsp;')}</span></span>`;
  tickHud();
}
let hudMin = -1, hudWorld = '';
function tickHud() {
  const t = $('[data-hud="t"]'), w = $('[data-hud="w"]');
  if (!t) return;
  const d = new Date(), p = n => String(n).padStart(2, '0');
  setText(t, `${d.getFullYear()}.${p(d.getMonth() + 1)}.${p(d.getDate())} ${p(d.getHours())}:${p(d.getMinutes())}:${p(d.getSeconds())}`);
  if (w) {
    const min = Math.floor(d.getTime() / 60000);
    if (min !== hudMin) {
      hudMin = min;
      const zone = tz => { try { return d.toLocaleTimeString('en-GB', { timeZone: tz, hour: '2-digit', minute: '2-digit' }); } catch (e) { return '--:--'; } };
      hudWorld = `UTC ${zone('UTC')} · TYO ${zone('Asia/Tokyo')} · NYC ${zone('America/New_York')}`;
    }
    setText(w, hudWorld);
  }
}
function renderTabs() {
  const el = $('#tabs');
  if (!el.querySelector('.tab')) el.innerHTML = `<span class="tab-pill" aria-hidden="true"></span><div class="brand" aria-hidden="true">${plateMark()}</div>` + TABS.map(([id, label, ic]) =>
    `<button class="tab" data-a="tab" data-tab="${id}">${icon(ic)}<span>${label}</span></button>`).join('');
  for (const b of el.querySelectorAll('.tab')) { const on = b.dataset.tab === ui.tab; b.classList.toggle('on', on); b.setAttribute('aria-current', on ? 'page' : 'false'); }
  placePill();
}
// the highlight behind the current tab glides over to the new one
function placePill(instant) {
  const el = $('#tabs'), pill = el && $('.tab-pill', el), b = el && $('.tab.on', el);
  if (!pill || !b) return;
  const t = el.getBoundingClientRect(), r = (matchMedia('(min-width: 760px)').matches ? b : $('.i', b) || b).getBoundingClientRect();
  if (!r.width) return;
  pill.classList.toggle('still', !!instant || !pill.dataset.placed || calm());
  pill.style.width = r.width + 'px';
  pill.style.height = r.height + 'px';
  // measured from inside the bar's border, where the highlight is placed
  pill.style.transform = `translate(${(r.left - t.left - el.clientLeft).toFixed(1)}px, ${(r.top - t.top - el.clientTop).toFixed(1)}px)`;
  pill.dataset.placed = '1';
}
function plateMark() {
  return `<svg viewBox="0 0 32 32" class="mark"><rect x="2" y="14.5" width="28" height="3" rx="1.5" fill="var(--steel)"/><rect x="6" y="6" width="4.5" height="20" rx="1.6" fill="var(--plate-red)"/><rect x="11.5" y="9" width="3.5" height="14" rx="1.3" fill="var(--plate-blue)"/><rect x="21.5" y="6" width="4.5" height="20" rx="1.6" fill="var(--plate-red)"/><rect x="17" y="9" width="3.5" height="14" rx="1.3" fill="var(--plate-blue)"/></svg>`;
}
const VIEWS = {};
function render() {
  charts.clear();
  document.body.dataset.tab = ui.tab;
  renderTabs();
  const v = $('#view'), shown = imgsBySrc(v);
  const page = VIEWS[ui.tab](), tip = tipHTML(ui.tab);
  v.innerHTML = tip ? (page.includes('</header>') ? page.replace('</header>', '</header>' + tip) : tip + page) : page;
  keepImgs(v, shown);
  nameSwitches(v);
  renderMini();
  requestAnimationFrame(() => drawCharts($('#view')));
}
function go(tab) {
  const from = TABS.findIndex(t => t[0] === ui.tab), to = TABS.findIndex(t => t[0] === tab);
  const ghost = tab !== ui.tab && canMove() && !document.body.classList.contains('wo-open') ? liftView() : null;
  ui.tab = tab; ui.histLimit = null;
  render();
  window.scrollTo(0, 0);
  // the new page comes in from the side its tab is on (the tabs run right to left in Arabic)
  if (ghost) tabMotion(ghost, (to >= from ? 1 : -1) * (RTL ? -1 : 1));
}
/* ============================== Screen transitions ============================== */
// motion like iOS: a quick start that settles softly. With Reduce Motion on, screens fade instead of moving
const EASE = 'cubic-bezier(.32, .72, 0, 1)';
const calm = () => reduceMotion.matches;
const canMove = () => !!ui.booted && !!document.body.animate;
// pictures already on screen, by address: a redraw puts them back instead of loading them again (no white flash)
function imgsBySrc(root) {
  const m = new Map();
  for (const im of root.querySelectorAll('img')) { const k = im.getAttribute('src'); if (!m.has(k)) m.set(k, []); m.get(k).push(im); }
  return m;
}
function keepImgs(root, shown) {
  if (!shown.size) return;
  for (const im of root.querySelectorAll('img')) {
    const old = (shown.get(im.getAttribute('src')) || []).shift();
    if (old) { old.className = im.className; old.alt = im.alt; im.replaceWith(old); }
  }
}
// switching tabs: the page you leave drifts away and fades, the new one drifts in from the side of its tab.
// The old page is moved (not copied) into a layer of its own for the moment it takes
let viewFx = null;
function endViewFx() { const f = viewFx; if (!f) return; viewFx = null; f.ghost.remove(); for (const a of f.anims) a.cancel(); }
function liftView() {
  endViewFx();
  const v = $('#view'), r = v.getBoundingClientRect(), cs = getComputedStyle(v);
  const ghost = document.createElement('div'), inner = document.createElement('div');
  ghost.className = 'view-ghost';
  ghost.setAttribute('aria-hidden', 'true');
  ghost.inert = true;
  inner.className = 'view-ghost-in';
  inner.style.cssText = `left:${r.left}px;top:${r.top}px;width:${r.width}px;padding:${cs.paddingTop} ${cs.paddingRight} 0 ${cs.paddingLeft}`;
  inner.append(...v.childNodes);
  ghost.append(inner);
  document.body.append(ghost);
  return ghost;
}
function tabMotion(ghost, dir) {
  const c = calm(), d = c ? 0 : 28;
  // the new page's parts move, not the page itself, so it never pokes out sideways (the page clips them)
  const parts = [...$('#view').children];
  const anims = [ghost.animate([{ opacity: 1, transform: 'none' }, { opacity: 0, transform: `translateX(${-dir * d}px)` }], { duration: c ? 120 : 160, easing: 'cubic-bezier(.4, 0, 1, 1)', fill: 'forwards' })];
  for (const el of parts) anims.push(el.animate([{ opacity: 0, transform: `translateX(${dir * d}px)` }, { opacity: 1, transform: 'none' }], { duration: c ? 200 : 400, delay: c ? 0 : 60, easing: EASE, fill: 'backwards' }));
  const f = viewFx = { ghost, anims };
  anims[anims.length - 1].onfinish = () => { if (viewFx === f) endViewFx(); };
}
// a part of a page that changes in place (a month in the calendar) slides in from the side it comes from
function slideIn(el, dir) {
  if (!el || !canMove()) return;
  el.animate(calm() ? [{ opacity: 0 }, { opacity: 1 }] : [{ opacity: 0, transform: `translateX(${dir * 30}px)` }, { opacity: 1, transform: 'none' }], { duration: 340, easing: EASE });
}
// a panel at the bottom (number pad, rest timer) slides up when it appears and back down before it goes
function slidePanel(el, show, gone) {
  const out = el._out;
  if (show) {
    if (out) { el._out = null; out.cancel(); }
    const was = el.hidden || !!out;
    el.hidden = false;
    if (was && canMove()) el.animate(calm() ? [{ opacity: 0 }, { opacity: 1 }] : [{ translate: '0 110%' }, { translate: '0 0' }], { duration: 420, easing: EASE });
    return;
  }
  if (el.hidden || out) return;
  if (!canMove()) { el.hidden = true; if (gone) gone(); return; }
  const a = el._out = el.animate(calm() ? [{ opacity: 1 }, { opacity: 0 }] : [{ translate: '0 0' }, { translate: '0 110%' }], { duration: 240, easing: 'cubic-bezier(.4, 0, 1, 1)', fill: 'forwards' });
  a.onfinish = () => { if (el._out !== a) return; el._out = null; el.hidden = true; a.cancel(); if (gone) gone(); };
}
function fadeUp(el) {
  if (!el || !canMove()) return;
  el.animate(calm() ? [{ opacity: 0 }, { opacity: 1 }] : [{ opacity: 0, transform: 'translateY(12px)' }, { opacity: 1, transform: 'none' }], { duration: 340, easing: EASE });
}
// the workout screen grows up out of its bar (or rises from the bottom) and shrinks back down into the bar
let woFx = null;
function woScrim() { let sc = $('#woScrim'); if (!sc) { sc = document.createElement('div'); sc.id = 'woScrim'; document.body.append(sc); } return sc; }
function woFxEnd() { const f = woFx; if (!f) return; woFx = null; f.done(); for (const a of f.anims) a.cancel(); }
function woFxStart(kind, anims, done) {
  const f = woFx = { kind, anims, done };
  anims[0].onfinish = () => { if (woFx === f) woFxEnd(); };
}
// the workout shrunk onto the bar: the bar's centre and width, its top edge on the bar
function barPose(r) {
  return `translate(${(r.left + r.width / 2 - innerWidth / 2).toFixed(1)}px, ${r.top.toFixed(1)}px) scale(${(r.width / innerWidth).toFixed(4)})`;
}
function woRise(el, from) {
  if (!canMove()) return;
  const sc = woScrim(), c = calm(), dur = c ? 200 : 480;
  document.body.classList.add('wo-moving');
  el.classList.add('wo-card');
  const anims = [
    el.animate(c ? [{ opacity: 0 }, { opacity: 1 }] : [{ transform: from ? barPose(from) : 'translateY(100%)' }, { transform: 'none' }], { duration: dur, easing: EASE, fill: 'both' }),
    sc.animate([{ opacity: 0 }, { opacity: 1 }], { duration: dur, fill: 'both' })
  ];
  if (from && !c) anims.push(el.animate([{ opacity: 0 }, { opacity: 1 }], { duration: dur * .3, fill: 'both' }));
  woFxStart('rise', anims, () => { document.body.classList.remove('wo-moving'); el.classList.remove('wo-card'); sc.remove(); });
}
function woDrop(el) {
  const mini = $('#mini'), to = mini.hidden ? null : mini.getBoundingClientRect();
  const sc = woScrim(), c = calm(), dur = c ? 180 : to ? 460 : 380;
  el.inert = true;
  el.classList.add('wo-card');
  const anims = [
    el.animate(c ? [{ opacity: 1 }, { opacity: 0 }] : [{ transform: 'none' }, { transform: to ? barPose(to) : 'translateY(100%)' }], { duration: dur, easing: to ? EASE : 'cubic-bezier(.4, 0, .8, .4)', fill: 'forwards' }),
    sc.animate([{ opacity: 1 }, { opacity: 0 }], { duration: dur, fill: 'forwards' })
  ];
  if (to && !c) {
    anims.push(el.animate([{ opacity: 1 }, { opacity: 1, offset: .4 }, { opacity: 0 }], { duration: dur, fill: 'forwards' }));
    mini.animate([{ opacity: 0, transform: 'translateY(14px) scale(.96)' }, { opacity: 1, transform: 'none' }], { duration: 340, delay: dur * .45, easing: EASE, fill: 'backwards' });
  }
  woFxStart('drop', anims, () => { el.hidden = true; el.innerHTML = ''; el.inert = false; el.classList.remove('wo-card'); delete el.dataset.wk; sc.remove(); });
}
// one-at-a-time layout: the card you leave slides out one way while the next slides in from the other
function liftCard(card) {
  const main = card.parentElement, mr = main.getBoundingClientRect(), r = card.getBoundingClientRect();
  const dx = parseFloat((card.style.transform.match(/-?[\d.]+/) || [0])[0]) || 0, op = card.style.opacity === '' ? 1 : +card.style.opacity;
  const box = document.createElement('div');
  box.className = 'card-ghost';
  box.setAttribute('aria-hidden', 'true');
  box.style.cssText = `left:${mr.left}px;top:${mr.top}px;width:${mr.width}px;height:${mr.height}px`;
  card.removeAttribute('id');
  card.style.cssText = `position:absolute;margin:0;left:${r.left - dx - mr.left}px;top:${r.top - mr.top}px;width:${r.width}px`;
  box.append(card);
  document.body.append(box);
  return { box, card, dx, op };
}
function cardIn(card, g, back) {
  const dir = (back ? -1 : 1) * (RTL ? -1 : 1), W = card.offsetWidth || innerWidth, c = calm();
  if (g) {
    const a = g.card.animate(c ? [{ opacity: g.op }, { opacity: 0 }] : [{ transform: `translateX(${g.dx}px)`, opacity: g.op }, { transform: `translateX(${-dir * Math.max(W * .55, Math.abs(g.dx) + 60)}px)`, opacity: 0 }], { duration: c ? 160 : 340, easing: EASE, fill: 'forwards' });
    a.onfinish = a.oncancel = () => g.box.remove();
  }
  card.animate(c ? [{ opacity: 0 }, { opacity: 1 }] : [{ transform: `translateX(${dir * Math.min(W * .4, 160)}px)`, opacity: 0 }, { transform: 'none', opacity: 1 }], { duration: c ? 200 : 440, easing: EASE });
}

function renderMini() {
  const el = $('#mini');
  const w = state.active;
  if (!w || !ui.woHidden) { el.hidden = true; document.body.classList.remove('has-mini'); return; }
  el.hidden = false;
  document.body.classList.add('has-mini');
  const { done, total } = woTally(w);
  el.innerHTML = `<button class="mini-btn" data-a="resume"><span class="live-dot"></span><span class="mini-name">${esc(w.mode === 'edit' ? T('Editing {name}', { name: w.name }) : w.name)}</span><span class="mini-meta">${w.mode === 'edit' ? '' : `<span data-clock>${fmtClock((Date.now() - w.start) / 1000)}</span> · `}${T('{done}/{total} sets', { done, total })}</span><span class="mini-go">${T('Resume')} ${icon('up')}</span></button>`;
}

/* ============================== Welcome (first time on a device) ============================== */

function welcomeSheet() {
  let step = 'start';
  const done = () => { state.flags.welcomed = 1; save(true); };

  // "Set me up" runs the guide's questions in this same sheet; backing out of the first one comes back here
  const G = guideFlow('start', def => { done(); closeSheet(def); }, def => { step = 'start'; refreshSheet(def); });
  openSheet({
    full: true, cls: 'welcome',
    render: () => step === 'guide' ? G.view() : step === 'start' ? `${sheetHead('', `<button class="btn ghost sm" data-a="sheetClose">${T('Skip')}</button>`, `<div class="seg sm lang-seg" role="group" aria-label="${T('Language')}">${[['en', 'English'], ['ar', 'العربية']].map(([v, l]) => `<button class="${LANG === v ? 'on' : ''}" data-a="setLang" data-v="${v}" lang="${v}">${l}</button>`).join('')}</div>`)}<div class="sheet-body pad welcome-b">
        <div class="welcome-mark" aria-hidden="true">${plateMark()}</div>
        <h1 class="welcome-h">${T('Welcome to Lifting Sanity')}</h1>
        <ul class="welcome-points">
          <li>${icon('check')}<span>${T('<b>Log fast.</b> A set done as planned is one tap.')}</span></li>
          <li>${icon('chart')}<span>${T('<b>See your progress.</b> Records, estimated 1RM and weekly volume, worked out by rules you can read.')}</span></li>
          <li>${icon('lock')}<span>${T('<b>Your data stays on this phone.</b> No account, nothing sent anywhere. Back it up to a file whenever you like.')}</span></li>
        </ul>
        <div class="welcome-unit"><b>${T('Weights in')}</b><div class="seg" role="group">${['kg', 'lb'].map(u => `<button class="${state.settings.unit === u ? 'on' : ''}" data-a="wUnit" data-v="${u}" aria-pressed="${state.settings.unit === u}">${term(u)}</button>`).join('')}</div></div>
        <p class="eyebrow">${T('How do you want to start?')}</p>
        <div class="welcome-opts">
          <button class="welcome-opt rec" data-a="wGuide">${icon('list')}<span><b>${T('Set me up')} <span class="rec-pill">${T('Recommended')}</span></b><small>${T('Five quick questions, then a plan and settings that fit you')}</small></span>${icon('right', 'chev')}</button>
          <button class="welcome-opt" data-a="wPlans">${icon('calendar')}<span><b>${T('Pick a ready-made plan')}</b><small>${T('Push / pull / legs, upper / lower, full body and more')}</small></span>${icon('right', 'chev')}</button>
          <button class="welcome-opt" data-a="wOwn">${icon('edit')}<span><b>${T('Build my own')}</b><small>${T('Your own days and exercises, from a library of {n}', { n: LIB.length.toLocaleString(LOC) })}</small></span>${icon('right', 'chev')}</button>
          <button class="welcome-opt" data-a="wLook">${icon('play')}<span><b>${T('Look around first')}</b><small>${T('With 8 weeks of sample workouts, easy to remove later')}</small></span>${icon('right', 'chev')}</button>
          <label class="welcome-opt">${icon('upload')}<span><b>${T('I have a backup')}</b><small>${T('A file saved from this app on another device')}</small></span>${icon('right', 'chev')}<input type="file" accept=".json,application/json" data-f="importFile" hidden></label>
        </div>
      </div>`
      : `${sheetHead(T('Pick a plan'), '', `<button class="btn ghost sm" data-a="wBack">${T('{icon}Back', { icon: icon('left') })}</button>`)}<div class="sheet-body pad">
        <p class="muted">${T('You can change the exercises, sets and rest in any of them later, or switch plans.')}</p>
        ${planBrowser()}</div>`,
    actions: {
      ...G.actions,
      wGuide: (b, def) => { step = 'guide'; G.begin(def); },
      wUnit: (b, def) => { ACT.setUnit(b); refreshSheet(def); },
      wPlans: (b, def) => { step = 'plans'; refreshSheet(def); },
      wBack: (b, def) => { step = 'start'; refreshSheet(def); },
      planOpen: (b, def) => planSheet(b.dataset.id, { onUse: (p, v, d2) => {
        installProgram(p, true, false, v);
        done(); closeSheet(d2); closeSheet(def); render();
        toast(T('{name} is your plan. Tap Start when you’re at the gym.', { name: p.name }));
      } }),
      wOwn: (b, def) => { done(); closeSheet(def); render(); splitEditor(null); },
      wLook: (b, def) => { done(); closeSheet(def); loadSamples(); }
    },
    onInput: (el, def) => { if (el.dataset.f === 'importFile') { done(); closeSheet(def); readBackupFile(el); } else G.onInput(el, def); },
    onClose: () => { if (!state.flags.welcomed) done(); }
  });
}

/* ============================== Guide ============================== */
// for new people (and anyone, from Settings → Guide): a few questions, a plan and settings that fit the answers, and
// three ways to learn the rest: a short tour, a tip the first time each part is opened, or nothing. The questions are
// remembered (state.profile), so the guide can say what it based things on.
const GUIDE_Q = () => [
  { k: 'level', h: T('How long have you been lifting?'), why: T('So the plan, the tips and the words fit where you are.'), opts: [
    ['new', T('Just starting'), T('Or coming back after a long break')],
    ['some', T('Up to two years'), T('You know the main lifts')],
    ['exp', T('More than two years'), T('You plan your own training')]] },
  { k: 'goal', h: T('What matters most right now?'), why: T('It sets your rest times and which plan comes first.'), opts: [
    ['muscle', T('Building muscle'), T('Size and shape')],
    ['strength', T('Getting stronger'), T('Lifting heavier on the big lifts')],
    ['health', T('Fitness and health'), T('Feeling good and keeping it up')]] },
  { k: 'days', h: T('How many days a week can you train?'), why: T('Pick what you can keep up most weeks, not your best week.'), opts: [2, 3, 4, 5, 6].map(n => [String(n), String(n), '']) },
  { k: 'kit', h: T('Where do you train?'), why: T('So every exercise in your plan is one you can do.'), opts: [
    ['gym', T('In a gym'), T('Barbells, machines and cables')],
    ['db', T('At home'), T('Dumbbells and a bench')]] },
  { k: 'learn', h: T('How do you like to learn a new app?'), why: T('You can change this any time in Settings → Guide.'), opts: [
    ['tour', T('Show me around'), T('A short tour of what the app does')],
    ['tips', T('Tips as I go'), T('A short tip the first time you open each part')],
    ['self', T('I’ll explore'), T('No tips; the guide stays in Settings')]] }
];
// the answers in a line ("Just starting · Building muscle · 3 days a week · In a gym")
const guideSaid = a => GUIDE_Q().slice(0, 4).map(q => q.k === 'days' ? (a.days ? TN(+a.days, '{n} day a week', '{n} days a week') : '') : (q.opts.find(o => o[0] === a[q.k]) || [0, ''])[1]).filter(Boolean).join(' · ');
// the days a week each ready-made plan is built for
const PLAN_DAYS = Object.fromEntries(PROGRAMS.map(p => [p.id, p.week || [3]]));
// the plans for each goal and level, best first (5×5, PHUL and PHAT are the strength plans; the rest come up as plans
// that use the days you have)
const PLAN_PREFS = {
  strength: { new: ['5x5', 'fb', 'fb2', 'ulf', 'ul'], some: ['phul', '5x5', 'ul', 'ulppl', 'ap', 'ulf', 'fb2'], exp: ['phul', 'phat', '5x5', 'ul', 'ul6', 'ap6', 'ulppl', 'fb2'] },
  muscle: { new: ['fb', 'fb2', 'ulf', 'ul'], some: ['ul', 'ulf', 'ap', 'tl', 'ulppl', 'ppl', 'fb', 'fb2'], exp: ['ulf', 'ppl', 'ul', 'ap', 'ulppl', 'ul6', 'ap6', 'arnold', 'tl', 'fb2'] },
  health: { new: ['fb', 'fb2', 'ulf', 'ul'], some: ['fb', 'ulf', 'ul', 'fb2'], exp: ['ul', 'ulf', 'fb', 'ap', 'fb2'] }
};
const STRENGTH_PLANS = new Set(['5x5', 'phul', 'phat']);
const fitsDays = (id, n) => PLAN_DAYS[id].includes(n);
// "3", "3 or 4", "2 to 4"
const daysText = ds => ds.length === 1 ? String(ds[0]) : ds.length === 2 ? T('{a} or {b}', { a: ds[0], b: ds[1] }) : T('{a} to {b}', { a: ds[0], b: ds[ds.length - 1] });
// when a plan isn't built for the days you have, it says so and why
function guideDaysNote(id, d, level, goal) {
  const ds = PLAN_DAYS[id], p = PROGRAMS.find(x => x.id === id);
  if (!ds || !p || ds.includes(d)) return '';
  const v = { plan: p.name, m: daysText(ds), n: d };
  if (d > ds[ds.length - 1]) return `${T('{plan} trains {m} days a week, fewer than the {n} you have.', v)} ${level === 'new' ? T('When you’re starting, that’s plenty: lifts improve with rest in between. Add days once it feels easy to keep up.') : goal === 'strength' ? T('Heavy training needs recovery more than extra sessions; use the other days for walking, mobility or rest.') : T('Use the other days for rest or something light, or pick a plan below that trains more often.')}`;
  if (d < ds[0]) return T('{plan} is made for {m} days a week. On {n}, go through its days in order: each one still comes round, just less often.', v);
  return T('{plan} is made for {m} days a week. On {n}, go through its days in order and they rotate across the week.', v);
}
// the plans that fit the answers, best first, each with a note when it isn't built for the days you have
function guidePick(a) {
  const d = +a.days || 3, level = a.level || 'some', goal = a.goal || 'muscle';
  const note = id => guideDaysNote(id, d, level, goal);
  if (a.kit === 'db') return [{ id: 'db', note: note('db') }];
  const prefs = PLAN_PREFS[goal][level];
  // someone just starting is pointed to four days at most; more comes later
  const want = level === 'new' ? Math.min(d, 4) : d;
  // closest to the days wanted; on two days, whole-body plans first (each session works everything); on a tie, one
  // that can use all the days, then the goal's order
  const near = (id, n) => Math.min(...PLAN_DAYS[id].map(x => Math.abs(x - n)));
  const whole = id => (['fb', 'fb2', 'fbeod', '5x5'].includes(id) ? 0 : 1);
  const rank = (id, n) => [n < 3 ? whole(id) : 0, near(id, n), PLAN_DAYS[id].some(v => v >= n) ? 0 : 1];
  const cmp = n => (x, y) => { const a = rank(x, n), b = rank(y, n); return a[0] - b[0] || a[1] - b[1] || a[2] - b[2]; };
  const best = (ids, n) => ids.find(id => fitsDays(id, n)) || [...ids].sort(cmp(n))[0];
  // for strength, the strength plans come first even when they're built for fewer days (and say why)
  const main = best(goal === 'strength' ? prefs.filter(id => STRENGTH_PLANS.has(id)) : prefs, want);
  // then one that uses every day you have, if the first doesn't, and the next best for the goal
  const suits = id => LEVEL_RANK[(PROGRAMS.find(x => x.id === id) || {}).level || 'some'] <= LEVEL_RANK[level];
  const every = fitsDays(main, d) ? null : [...prefs, 'ppl', 'ul', 'ulppl', 'ul6', 'ap6', 'bro', 'arnold'].find(id => id !== main && fitsDays(id, d) && suits(id));
  const rest = prefs.filter(id => id !== main && id !== every).sort((x, y) => (fitsDays(y, want) ? 1 : 0) - (fitsDays(x, want) ? 1 : 0) || (want < 3 ? whole(x) - whole(y) : 0));
  const alts = [every, ...rest.filter(id => fitsDays(id, want)), ...rest].filter((id, i, all) => id && all.indexOf(id) === i).slice(0, 2);
  return [main, ...alts].map(id => ({ id, note: note(id) }));
}
const guidePlans = a => guidePick(a).map(p => p.id);
const GUIDE_WHY = () => Object.fromEntries(PROGRAMS.map(p => [p.id, p.why || '']));
// settings that fit the answers: rest by goal, and effort tracking once you can judge it
const guideSettings = a => ({ rest: a.goal === 'strength' ? 180 : a.goal === 'health' ? 90 : 120, effort: a.level === 'new' ? 'off' : 'rir' });
const GUIDE_TOUR = () => [
  { icon: 'check', h: T('Log a set in one tap'), pts: [T('Each set shows what to aim for, from your plan and from last time. Did it? Tap ✓.'), T('Something different? Tap the number and type it on the number pad.'), T('The rest timer starts by itself. −15 and +15 change it.')],
    note: { new: T('New to this? Start lighter than you think and focus on clean reps. The app suggests when to add weight.'), exp: T('Warm-up, top, back-off, drop and failure sets, supersets and one side at a time are all there: tap a set’s marker or the ⋯ menu.') } },
  { icon: 'calendar', h: T('A plan that keeps up with you'), pts: [T('Your plan is a list of days. Train shows the next one; tap Start.'), T('Change the exercises, sets, reps and rest in any day, or switch plans. Your history stays.'), T('Plan review checks your week against the research: sets per muscle, effort and rest.')],
    note: { new: T('Stick with one plan for a couple of months before changing it: that’s when progress shows.'), exp: T('Start a new block when you change plans: the earlier one is kept to compare with.') } },
  { icon: 'chart', h: T('See your progress'), pts: [T('Records for the heaviest set, estimated 1RM, most reps and volume, marked as they happen.'), T('A chart for every exercise, and your weekly sets per muscle.'), T('A fresh start on one exercise, or a new block, keeps everything that came before.')],
    note: { new: T('Early on, nearly every week brings a record. They come slower later, and that’s normal.'), exp: T('Estimated 1RM lets you compare sets of different reps; it’s worked out only from sets of 12 reps or fewer.') } },
  { icon: 'flask', h: T('Learn as you lift'), pts: [T('Every exercise has how-to steps and a picture of the muscles it works.'), T('An estimate of how well it builds muscle, from its mechanics, with the studies behind it or marked as a rule of thumb.'), T('For a machine, say where it feels hardest and the estimate follows.')],
    note: { new: T('Not sure how to do a lift? Tap its picture during a workout for the steps.'), exp: T('A lower estimate isn’t a reason to drop a lift you progress well on; it’s a hint, not a rule.') } },
  { icon: 'lock', h: T('Your data stays yours'), pts: [T('No account and nothing sent anywhere. It all stays on this phone and works with no signal.'), T('A copy is kept each day for the last five days, and you can save a backup file any time.'), T('Settings shows when you last backed up, and reminds you now and then.')] },
  { icon: 'sliders', h: T('Make it yours'), pts: [T('Clean or Y2K style, kg or lb, English or Arabic.'), T('One exercise at a time with big buttons, or all of them in a list.'), T('Settings → Guide brings all of this back, with the words you’ll see explained.')] }
];
// short answers to questions people ask, each with the studies behind it
const GUIDE_FACTS = () => [
  [T('Taking a break'), T('A few weeks off costs little: in one study, 3-week breaks every 6 weeks ended with the same muscle and strength as training straight through. Strength lasts longer than size, and both come back quickly. Start a little lighter for your first session or two back (a rule of thumb).'), ['ogasawara2013']],
  [T('Protein'), T('Eating more protein adds a little muscle and strength on top of training. The benefit levelled off around 1.6 g per kg of body weight a day, about 110 g for someone of 70 kg. Training itself matters far more.'), ['morton2018']],
  [T('Over 65'), T('Strength and muscle respond to training at any age. The same plans work: start lighter, aim for 2 to 3 sessions a week with 2 to 3 sets for each muscle, and build up steadily. With a health condition, check with your doctor first.'), ['fragala2019']],
  [T('Women'), T('The same plans work. Women gain muscle at about the same rate as men relative to where they start, and there’s no need to plan training around the menstrual cycle; ease off on days you feel worse.'), ['refalo2025', 'colensosemple2023']],
  [T('Deloads'), T('An easier week now and then is common practice, not a proven need: a week off mid-block didn’t cost trained lifters any muscle, though lower-body strength gains slowed. Take one when you feel run down, and cut sets rather than stopping.'), ['coleman2024']],
  [T('Rep speed'), T('Anything from about half a second to 8 seconds a rep grows muscle about the same. Lift with intent, lower with control, and skip very slow reps of 10 seconds or more.'), ['schoenfeld2015t']],
  [T('Machines or free weights'), T('Muscle grows about as well on either. Strength carries over best to what you train, so practise a barbell lift if you want to test it.'), ['haugen2023']],
  [T('Training to failure'), T('Sets don’t need to go to failure. Stopping 1 to 2 reps short grew muscle as well in trained lifters, with less fatigue.'), ['refalo2024', 'refalo2023']]
];
const GUIDE_WORDS = () => [
  [T('Working set'), T('A set that counts: the hard sets after your warm-ups. Plans, records and weekly sets use these.')],
  [T('Warm-up'), T('Lighter sets to get ready. They’re left out of volume, set counts and records.')],
  [term('RIR'), `${T('Reps in reserve: how many more reps you could have done. 0 is to failure; 1 to 3 is the usual aim.')} ${T('Most people guess about one rep low at first; it gets easier with practice.')}`],
  [term('RPE'), T('How hard a set was, out of 10. RPE 8 is about two reps left.')],
  [T('Est. 1RM'), T('The most you could likely lift once, worked out from a set of up to 12 reps. It lets you compare sets with different reps.')],
  [T('Volume'), T('Weight times reps, added up. For growth, the number of hard sets per muscle each week matters more.')],
  [T('Superset'), T('Two exercises done back to back, resting after both. Saves time.')],
  [T('Top set'), T('Your heaviest set of the day, usually followed by lighter back-off sets.')],
  [T('Drop set'), T('Straight after a set, take weight off and keep going.')],
  [T('Progressive overload'), T('Doing a little more over time: more weight, reps or sets. The app suggests the next step.')],
  [T('Split'), T('Your plan: the days you go through in order.')],
  [T('Template'), T('One day of your plan: its exercises, sets, reps and rest.')],
  [T('Block'), T('A stretch of training you look at as a whole. Start a new one when you change plans or come back from a break.')]
];
// the guide's steps, shared by the welcome and Settings → Guide; `done(def)` runs when it's finished
function guideFlow(home, done, exit) {
  const g = { step: home, i: 0, card: 0, a: Object.assign({}, state.profile || {}), useSet: true };
  const focusHead = def => setTimeout(() => { const h = def.el && def.el.querySelector('#guideH'); if (h) h.focus({ preventScroll: true }); }, 60);
  const show = (def, step, extra) => { Object.assign(g, { step }, extra || {}); refreshSheet(def); const b = def.el && def.el.querySelector('.sheet-body'); if (b) b.scrollTop = 0; focusHead(def); };
  const backBtn = (a = 'gBack') => `<button class="btn ghost sm" data-a="${a}">${T('{icon}Back', { icon: icon('left') })}</button>`;
  const dots = (n, cur) => `<div class="guide-dots" aria-hidden="true">${Array.from({ length: n }, (_, k) => `<i class="${k < cur ? 'done' : k === cur ? 'on' : ''}"></i>`).join('')}</div>`;
  // someone just starting at a gym gets each plan's machine version
  const versionOf = p => p.machine && g.a.level === 'new' && g.a.kit !== 'db' ? 'machine' : 'free';
  const planCard = (id, main, note) => {
    const p = PROGRAMS.find(x => x.id === id); if (!p) return '';
    const days = p.days.filter(d => !isRest(d)).length, v = versionOf(p);
    return `<article class="guide-plan${main ? ' main' : ''}"><div><b>${esc(p.name)}</b><span class="muted">${p.freq ? esc(p.freq) : TN(days, '{n} training day', '{n} training days')}${v === 'machine' ? ` · ${T('Machine version')}` : ''}</span>${main ? '' : `<p class="muted small">${GUIDE_WHY()[id] || ''}</p>`}${note ? `<p class="small guide-days" data-days-note>${icon('calendar', 'inline')} ${note}</p>` : ''}</div>
      <div class="guide-plan-btns"><button class="btn sm${main ? ' primary' : ''}" data-a="gUse" data-id="${id}" data-v="${v}">${main ? T('Use this plan') : T('Use this')}</button><button class="btn sm ghost" data-a="gSee" data-id="${id}" data-v="${v}" aria-label="${T('See {name}', { name: esc(p.name) })}">${T('See the plan')}</button></div></article>`;
  };
  const view = () => {
    const Q = GUIDE_Q();
    if (g.step === 'q') {
      const q = Q[g.i];
      return `${sheetHead('', `<button class="btn ghost sm" data-a="gSkipQ">${T('Skip')}</button>`, backBtn())}
      <div class="sheet-body pad guide">
        <p class="guide-step">${T('Question {n} of {total}', { n: g.i + 1, total: Q.length })}</p>${dots(Q.length, g.i)}
        <h2 class="guide-h" id="guideH" tabindex="-1">${q.h}</h2>
        <p class="muted guide-why">${q.why}</p>
        <div class="guide-opts${q.k === 'days' ? ' row' : ''}" role="radiogroup" aria-labelledby="guideH">${q.opts.map(([v, l, sub]) => `<button class="guide-opt${g.a[q.k] === v ? ' on' : ''}" role="radio" aria-checked="${g.a[q.k] === v}" data-a="gAns" data-v="${v}"><b>${l}</b>${sub ? `<small>${sub}</small>` : ''}</button>`).join('')}</div>
      </div>`;
    }
    if (g.step === 'result') {
      const pick = guidePick(g.a), ids = pick.map(x => x.id), set = guideSettings(g.a), lv = g.a.level || 'some';
      const said = guideSaid(g.a);
      return `${sheetHead(T('Your plan'), '', backBtn())}
      <div class="sheet-body pad guide">
        <p class="guide-step">${T('From your answers: {list}', { list: esc(said) })}</p>
        <h2 class="guide-h" id="guideH" tabindex="-1">${esc((PROGRAMS.find(p => p.id === ids[0]) || {}).name || '')}</h2>
        <p class="guide-lead">${GUIDE_WHY()[ids[0]] || ''}</p>
        ${pick[0].note ? `<p class="guide-note days" data-days-note>${icon('calendar')}<span>${pick[0].note}</span></p>` : ''}
        ${lv === 'new' ? `<p class="guide-note">${icon('info')}<span>${T('Start lighter than you think and learn each lift. Adding weight comes quickly at first.')}</span></p>` : ''}
        ${versionOf(PROGRAMS.find(p => p.id === ids[0]) || {}) === 'machine' ? `<p class="guide-note machine" data-machine-note>${icon('dumbbell')}<span>${T('This is the machine version: machines and cables in place of barbell, dumbbell and pull-up lifts while you learn. Muscle grows about as well either way ({ref}). Move to free weights in one tap from your split when you’re ready.', { ref: refLink('haugen2023') })}${g.a.goal === 'strength' ? ` ${T('Strength carries over best to the lift you train, so move to free weights before you test a barbell max.')}` : ''}</span></p>` : ''}
        ${planCard(ids[0], true)}
        <div class="guide-set" role="group" aria-label="${T('Settings that fit your answers')}">
          <p class="eyebrow">${T('Settings that fit your answers')}</p>
          <p>${icon('timer')}<span><b>${T('Rest between sets: {time}', { time: fmtRest(set.rest) })}</b><small>${set.rest >= 180 ? T('Heavy sets need longer rests to do your best on the next one.') : set.rest <= 90 ? T('Shorter rests keep sessions quick; take longer on the big lifts if you need to.') : T('Long enough to do well on the next set, short enough to keep moving.')}</small></span></p>
          <p>${icon('flame')}<span><b>${set.effort === 'off' ? T('Effort tracking: off for now') : T('Effort tracking: {name}', { name: term('RIR') })}</b><small>${set.effort === 'off' ? T('One thing less to log while you learn. Turn it on in Settings once you can tell how many reps you have left.') : T('After a set, note how many more reps you could have done. It shows how hard you’re really training.')}</small></span></p>
          <label class="guide-check"><input type="checkbox" data-f="gUseSet" ${g.useSet ? 'checked' : ''}><span>${T('Use these settings')}</span></label>
        </div>
        ${ids.length > 1 ? `<p class="eyebrow">${T('Also a good fit')}</p>${pick.slice(1).map(x => planCard(x.id, false, x.note)).join('')}` : ''}
        <div class="guide-more">
          <button class="btn ghost" data-a="gOwn">${icon('edit')}${T('Build my own instead')}</button>
          <button class="btn ghost" data-a="gAll">${icon('calendar')}${T('See every plan')}</button>
        </div>
      </div>`;
    }
    if (g.step === 'tour') {
      const T_ = GUIDE_TOUR(), c = T_[g.card], lv = g.a.level === 'new' ? 'new' : g.a.level === 'exp' ? 'exp' : null, last = g.card === T_.length - 1;
      return `${sheetHead(T('Tour'), `<button class="btn ghost sm" data-a="gEnd">${T('Close')}</button>`, g.card ? backBtn('gPrev') : '')}
      <div class="sheet-body pad guide">
        <p class="guide-step">${T('Part {n} of {total}', { n: g.card + 1, total: T_.length })}</p>${dots(T_.length, g.card)}
        <div class="guide-card">${icon(c.icon, 'guide-ic')}
          <h2 class="guide-h" id="guideH" tabindex="-1">${c.h}</h2>
          <ul>${c.pts.map(p => `<li>${p}</li>`).join('')}</ul>
          ${c.note && (c.note[lv] || (!lv && c.note.new)) ? `<p class="guide-note">${icon('info')}<span>${c.note[lv] || c.note.new}</span></p>` : ''}
        </div>
        <div class="guide-nav">${last ? `<button class="btn ghost" data-a="gWords">${T('Words you’ll see')}</button><button class="btn primary" data-a="gEnd">${T('Done')}</button>` : `<button class="btn primary wide" data-a="gNext">${T('Next')}</button>`}</div>
      </div>`;
    }
    if (g.step === 'facts') {
      return `${sheetHead('', `<button class="btn ghost sm" data-a="gEnd">${T('Close')}</button>`, backBtn('gHub'))}
      <div class="sheet-body pad guide">
        <h2 class="guide-h" id="guideH" tabindex="-1">${T('What the research says')}</h2>
        <p class="muted">${T('Short answers to questions people often have, with the studies behind them.')}</p>
        <dl class="guide-words guide-facts">${GUIDE_FACTS().map(([w, d, refs]) => `<div><dt>${w}</dt><dd>${d}<span class="rv-src"><span class="basis study">${icon('flask')}${T('Studies')}</span>${refs.map(refLink).join('<span class="dot"> · </span>')}</span></dd></div>`).join('')}</dl>
      </div>`;
    }
    if (g.step === 'words') {
      return `${sheetHead('', `<button class="btn ghost sm" data-a="gEnd">${T('Close')}</button>`, backBtn(home === 'hub' ? 'gHub' : 'gBackTour'))}
      <div class="sheet-body pad guide">
        <h2 class="guide-h" id="guideH" tabindex="-1">${T('Words you’ll see')}</h2>
        <dl class="guide-words">${GUIDE_WORDS().map(([w, d]) => `<div><dt>${w}</dt><dd>${d}</dd></div>`).join('')}</dl>
      </div>`;
    }
    // hub: Settings → Guide
    const p = state.profile, said = p ? guideSaid(p) : '';
    return `${sheetHead(T('Guide'))}
    <div class="sheet-body pad guide">
      <h2 class="guide-h" id="guideH" tabindex="-1">${T('Get to know Lifting Sanity')}</h2>
      <p class="muted">${T('Pick whatever suits you; all of it can be opened again here.')}</p>
      ${said ? `<p class="guide-step">${T('You told us: {list}', { list: esc(said) })}</p>` : ''}
      <div class="welcome-opts">
        <button class="welcome-opt" data-a="gStart">${icon('list')}<span><b>${T('Find a plan that fits')}</b><small>${T('Five quick questions, then a plan and settings to match')}</small></span>${icon('right', 'chev')}</button>
        <button class="welcome-opt" data-a="gTour">${icon('play')}<span><b>${T('Tour of the app')}</b><small>${T('What it does, in six short parts')}</small></span>${icon('right', 'chev')}</button>
        <button class="welcome-opt" data-a="gWords">${icon('note')}<span><b>${T('Words you’ll see')}</b><small>${T('RIR, 1RM, working sets, supersets and more, in plain words')}</small></span>${icon('right', 'chev')}</button>
        <button class="welcome-opt" data-a="gFacts">${icon('flask')}<span><b>${T('What the research says')}</b><small>${T('Breaks, protein, age, women, deloads, rep speed and more')}</small></span>${icon('right', 'chev')}</button>
        <button class="welcome-opt" data-a="gTips" aria-pressed="${!!state.flags.tips}">${icon('info')}<span><b>${T('Tips as you go')}</b><small>${state.flags.tips ? T('On: a short tip the first time you open each part') : T('Off: tap to turn on, and see each tip once more')}</small></span><span class="switch${state.flags.tips ? ' on' : ''}" aria-hidden="true"><span></span></span></button>
      </div>
    </div>`;
  };
  const answer = (def, v) => {
    const Q = GUIDE_Q(), q = Q[g.i];
    g.a[q.k] = v; refreshSheet(def);
    // a moment to see the choice, then on to the next question
    setTimeout(() => { if (!def.el || !def.el.isConnected) return; if (g.i < Q.length - 1) show(def, 'q', { i: g.i + 1 }); else show(def, 'result'); }, calm() ? 0 : 180);
  };
  const finishSetup = (def, id, version) => {
    state.profile = Object.assign({}, g.a, { at: Date.now() });
    ui.planF = null; // the plan list starts from the new answers
    if (g.useSet) { const s = guideSettings(g.a); state.settings.rest = s.rest; state.settings.effort = s.effort; }
    state.flags.tips = g.a.learn === 'tips' ? 1 : 0;
    if (state.flags.tips) state.flags.tipSeen = {};
    const p = id && PROGRAMS.find(x => x.id === id);
    if (p) { const have = splitOfPlan(p, version); if (have) state.activeSplit = have.id; else installProgram(p, true, false, version); }
    save(true);
    if (g.a.learn === 'tour') { show(def, 'tour', { card: 0 }); render(); return; }
    done(def); render();
    if (p) toast(T('{name} is your plan. Tap Start when you’re at the gym.', { name: p.name }));
  };
  const actions = {
    gStart: (b, def) => show(def, 'q', { i: 0 }),
    gAns: (b, def) => answer(def, b.dataset.v),
    gBack: (b, def) => { if (g.step === 'result') show(def, 'q', { i: GUIDE_Q().length - 1 }); else if (g.i > 0) show(def, 'q', { i: g.i - 1 }); else if (home === 'hub') show(def, 'hub'); else exit(def); },
    gSkipQ: (b, def) => { const Q = GUIDE_Q(); if (g.i < Q.length - 1) show(def, 'q', { i: g.i + 1 }); else show(def, 'result'); },
    gUse: (b, def) => finishSetup(def, b.dataset.id, b.dataset.v),
    gSee: (b, def) => planSheet(b.dataset.id, { version: b.dataset.v, onUse: (p, v, d2) => { closeSheet(d2); finishSetup(def, p.id, v); } }),
    gOwn: (b, def) => { g.a.learn = g.a.learn === 'tour' ? 'self' : g.a.learn; finishSetup(def, null); splitEditor(null); },
    gAll: (b, def) => { state.profile = Object.assign({}, g.a, { at: Date.now() }); ui.planF = null; save(); done(def); go_('train'); setTimeout(showPlans, 400); },
    gTour: (b, def) => show(def, 'tour', { card: 0 }),
    gNext: (b, def) => show(def, 'tour', { card: Math.min(g.card + 1, GUIDE_TOUR().length - 1) }),
    gPrev: (b, def) => show(def, 'tour', { card: Math.max(0, g.card - 1) }),
    gWords: (b, def) => show(def, 'words'),
    gFacts: (b, def) => show(def, 'facts'),
    gBackTour: (b, def) => show(def, 'tour', { card: GUIDE_TOUR().length - 1 }),
    gHub: (b, def) => show(def, 'hub'),
    gEnd: (b, def) => done(def),
    gTips: (b, def) => { state.flags.tips = state.flags.tips ? 0 : 1; if (state.flags.tips) state.flags.tipSeen = {}; save(); refreshSheet(def); render(); renderWorkout(); }
  };
  const onInput = (el, def) => { if (el.dataset.f === 'gUseSet') g.useSet = el.checked; };
  return { g, view, actions, onInput, focusHead, begin: def => show(def, 'q', { i: 0 }) };
}
const go_ = tab => { if (ui.tab !== tab) go(tab); };
function guideSheet() {
  const G = guideFlow('hub', def => closeSheet(def), def => closeSheet(def));
  openSheet({ full: true, cls: 'welcome guide-sheet', render: G.view, actions: G.actions, onInput: G.onInput });
  const def = sheets[sheets.length - 1]; G.focusHead(def);
}
// tips as you go: a short note the first time each part is opened, until it's dismissed (Settings → Guide turns them on)
const TIPS = () => ({
  train: [T('This is your plan'), T('The next day is at the top: tap Start when you’re at the gym. Below it are the plan’s review, its days and other plans.')],
  workout: [T('Logging a set'), T('Tap ✓ when a set went as shown. Tap a number to change it first. Swipe a set sideways to delete it.')],
  history: [T('Every workout you’ve done'), T('Tap a day in the calendar, or a workout, to see every set. You can edit them or add one you forgot.')],
  library: [T('All the exercises'), T('Search, or filter by muscle and equipment. Tap one for how-to steps, its growth estimate and your history with it.')],
  progress: [T('Your progress'), T('Records and charts fill in as you log. Tap a lift for its chart; a fresh start on one exercise is here too.')],
  settings: [T('Back up now and then'), T('Your data lives only on this phone. Save a backup file to Files or iCloud Drive once in a while.')]
});
function tipHTML(id) {
  if (!state.flags.tips || (state.flags.tipSeen || {})[id]) return '';
  const t = TIPS()[id]; if (!t) return '';
  return `<aside class="tip-card" role="note" aria-label="${T('Tip')}">${icon('info')}<div><b>${t[0]}</b><p>${t[1]}</p><button class="link" data-a="tipsOff">${T('Turn tips off')}</button></div><button class="icon-btn" data-a="tipDone" data-id="${id}" aria-label="${T('Got it')}">${icon('x')}</button></aside>`;
}

/* ============================== Toasts ============================== */

let toastTimer;
function toast(msg, action) {
  const el = $('#toast');
  el.innerHTML = `<span>${esc(msg)}</span>${action ? `<button data-a="toastAct">${esc(action.label)}</button>` : ''}`;
  el.classList.remove('dragging'); el.style.transform = ''; el.style.opacity = '';
  const nav = document.body.classList.contains('wo-open') && $('#workout .wo-nav'); // in a workout it hangs under the exercise names
  if (nav) el.style.setProperty('--wo-top', Math.round(nav.getBoundingClientRect().bottom) + 'px');
  el.classList.add('in');
  toast.action = action;
  clearTimeout(toastTimer);
  toastTimer = setTimeout(() => el.classList.remove('in'), action ? 6000 : Math.max(2600, 1400 + msg.length * 45)); // longer messages stay long enough to read
}
const toastHide = () => { clearTimeout(toastTimer); $('#toast').classList.remove('in'); };
// a message can be flicked away: up, down or to a side, and it's gone
(() => {
  const el = $('#toast');
  let d = null;
  el.addEventListener('pointerdown', ev => { d = el.classList.contains('in') ? { x: ev.clientX, y: ev.clientY, v: 0, on: false, id: ev.pointerId } : null; });
  el.addEventListener('pointermove', ev => {
    if (!d || ev.pointerId !== d.id) return;
    const dx = ev.clientX - d.x, dy = ev.clientY - d.y;
    if (!d.on) {
      if (Math.hypot(dx, dy) < 6) return;
      d.on = true; d.side = Math.abs(dx) > Math.abs(dy);
      try { el.setPointerCapture(d.id); } catch (e) { /* the finger has already gone */ }
      el.classList.add('dragging');
    }
    d.v = d.side ? dx : dy;
    el.style.transform = d.side ? `translate(calc(-50% + ${d.v}px), 0)` : `translate(-50%, ${d.v}px)`;
    el.style.opacity = Math.max(0.15, 1 - Math.abs(d.v) / 130);
  });
  const end = () => {
    if (!d) return;
    const { on, side, v } = d;
    d = null;
    if (!on) return;
    ui.held = true; setTimeout(() => { ui.held = false; }, 350); // the finger coming up isn't a tap on Undo
    el.classList.remove('dragging');
    if (Math.abs(v) < 26) { el.style.transform = ''; el.style.opacity = ''; return; }
    // it carries on the way it was going, then it's put away
    clearTimeout(toastTimer);
    const far = Math.sign(v) * 160;
    el.style.transform = side ? `translate(calc(-50% + ${far}px), 0)` : `translate(-50%, ${far}px)`;
    el.style.opacity = 0;
    setTimeout(() => { el.classList.remove('in'); el.style.transform = ''; el.style.opacity = ''; }, 230);
  };
  el.addEventListener('pointerup', end);
  el.addEventListener('pointercancel', end);
})();

/* ============================== Sheets ============================== */

const sheets = [];
let sheetSeq = 0;
function openSheet(def) {
  def.id = 'sh' + (++sheetSeq);
  // a sheet opened over another one: the one below steps back a little
  const below = sheets[sheets.length - 1];
  if (below) below.el.classList.add('behind');
  sheets.push(def);
  const wrap = document.createElement('div');
  wrap.className = 'sheet-wrap' + (def.full ? ' full' : '') + (def.cls ? ' ' + def.cls : '');
  wrap.dataset.sheet = def.id;
  wrap.innerHTML = `<div class="sheet-backdrop" data-a="sheetClose" aria-hidden="true"></div><div class="sheet" role="dialog" aria-modal="true" tabindex="-1"${def.label ? ` aria-label="${esc(def.label)}"` : ''}></div>`;
  // what opened it gets the focus back when it closes (a button, not a text field: that would bring the keyboard up)
  const from = document.activeElement;
  def.opener = from && from !== document.body && from.matches('button, a, [role="button"], summary') ? from : null;
  $('#sheets').append(wrap);
  def.el = wrap;
  refreshSheet(def);
  requestAnimationFrame(() => requestAnimationFrame(() => wrap.classList.add('in')));
  if (def.focus) setTimeout(() => { const f = $(def.focus, wrap); if (f) f.focus(); }, 280);
  // the focus moves into the sheet, so VoiceOver and a keyboard start reading there and not on the page behind it
  else setTimeout(() => { if (sheets[sheets.length - 1] === def && !wrap.contains(document.activeElement)) $('.sheet', wrap).focus({ preventScroll: true }); }, 300);
  return def;
}
function refreshSheet(def) {
  if (!def || !def.el) return;
  const panel = $('.sheet', def.el);
  const body = $('.sheet-body', panel);
  const sc = body ? body.scrollTop : 0;
  for (const id of $$('[data-chart]', panel).map(e => e.dataset.chart)) charts.delete(id);
  panel.innerHTML = def.render(def);
  const nb = $('.sheet-body', panel);
  if (nb) nb.scrollTop = sc;
  nameSwitches(panel);
  requestAnimationFrame(() => drawCharts(panel));
}
function closeSheet(def) {
  def = def || sheets[sheets.length - 1];
  if (!def) return;
  sheets.splice(sheets.indexOf(def), 1);
  // it slides all the way down before it goes (the page under it can be used straight away)
  const wrap = def.el, panel = $('.sheet', wrap);
  wrap.classList.remove('in');
  wrap.classList.add('out');
  wrap.inert = true;
  let gone = false;
  const rm = () => { if (!gone) { gone = true; wrap.remove(); } };
  panel.addEventListener('transitionend', e => { if (e.target === panel && e.propertyName === 'transform') rm(); });
  setTimeout(rm, 520);
  const top = sheets[sheets.length - 1];
  if (top) top.el.classList.remove('behind');
  const o = def.opener, at = document.activeElement;
  if (o && o.isConnected && !o.closest('[inert], [hidden]') && (!at || at === document.body || wrap.contains(at))) o.focus({ preventScroll: true });
  if (def.onClose) def.onClose(def);
}
function closeAllSheets() { while (sheets.length) closeSheet(); }
function sheetHead(title, right = '', left = `<button class="btn ghost sm" data-a="sheetClose">${T('Close')}</button>`) {
  return `<header class="sheet-h">${left}<h2>${title}</h2><div class="sheet-h-r">${right}</div></header>`;
}
function confirmSheet({ title, text = '', ok = T('OK'), danger = false, cancel = T('Cancel'), onOk, extra = '', actions = {} }) {
  return openSheet({
    cls: 'small',
    render: () => `<div class="sheet-body pad confirm"><h2>${esc(title)}</h2>${text ? `<p>${text}</p>` : ''}${extra}
      <div class="row-btns"><button class="btn" data-a="sheetClose">${esc(cancel)}</button><button class="btn ${danger ? 'danger' : 'primary'}" data-a="ok">${esc(ok)}</button></div></div>`,
    actions: { ...actions, ok: (t, def) => { if (onOk && onOk(def) === false) return; closeSheet(def); } }
  });
}
function menuSheet(title, items) {
  // items: [label, iconName, fn, {danger, sub}]
  return openSheet({
    cls: 'small',
    render: () => `${sheetHead(esc(title))}<div class="sheet-body menu">${items.filter(Boolean).map((it, i) =>
      `<button class="menu-item ${it[3] && it[3].danger ? 'danger' : ''}" data-a="pick" data-i="${i}">${icon(it[1])}<span><b>${esc(it[0])}</b>${it[3] && it[3].sub ? `<small>${esc(it[3].sub)}</small>` : ''}</span></button>`).join('')}</div>`,
    actions: { pick: (t, def) => { const it = items.filter(Boolean)[+t.dataset.i]; closeSheet(def); it[2](); } }
  });
}
function inputSheet({ title, label, value = '', ok = T('Save'), multiline = false, onOk, placeholder = '' }) {
  return openSheet({
    cls: 'small', focus: '#sheetInput',
    render: () => `<div class="sheet-body pad confirm"><h2>${esc(title)}</h2>
      <label class="field"><span>${esc(label)}</span>${multiline
        ? `<textarea id="sheetInput" rows="4" placeholder="${esc(placeholder)}">${esc(value)}</textarea>`
        : `<input id="sheetInput" value="${esc(value)}" placeholder="${esc(placeholder)}" autocomplete="off" enterkeyhint="done">`}</label>
      <div class="row-btns"><button class="btn" data-a="sheetClose">${T('Cancel')}</button><button class="btn primary" data-a="ok">${esc(ok)}</button></div></div>`,
    actions: { ok: (t, def) => { onOk($('#sheetInput', def.el).value.trim()); closeSheet(def); } },
    onKey: (ev, def) => { if (ev.key === 'Enter' && !multiline && ev.target.id === 'sheetInput' && !ev.isComposing) { onOk($('#sheetInput', def.el).value.trim()); closeSheet(def); } }
  });
}

/* ============================== Charts ============================== */

const charts = new Map();
let chartSeq = 0;
function chartSlot(spec) {
  const id = 'c' + (++chartSeq);
  charts.set(id, spec);
  return `<div class="chart" data-chart="${id}" style="height:${spec.h || 200}px"></div>`;
}
// whole = counts like reps or seconds: lines at whole numbers only, so no label repeats
function niceTicks(min, max, count = 4, whole = false) {
  if (!(max > min)) { const p = Math.abs(max) * 0.1 || 1; min -= p; max += p; }
  const raw = (max - min) / count, mag = 10 ** Math.floor(Math.log10(raw)), n = raw / mag;
  const step = Math.max(whole ? 1 : 0, (n < 1.5 ? 1 : n < 3 ? 2 : n < 7 ? 5 : 10) * mag);
  const lo = Math.floor(min / step) * step, hi = Math.ceil(max / step) * step;
  const ticks = [];
  for (let v = lo; v <= hi + step / 2; v += step) ticks.push(+v.toFixed(8));
  return { lo, hi, ticks };
}
function drawCharts(root) {
  for (const el of $$('[data-chart]', root)) {
    const spec = charts.get(el.dataset.chart);
    if (!spec) continue;
    const W = el.clientWidth;
    if (!W) continue;
    el.innerHTML = (spec.type === 'bars' ? barsSVG : lineSVG)(spec, W) + '<div class="tip" hidden></div>';
    bindChart(el, spec);
  }
}
function lineSVG(spec, W) {
  const H = spec.h || 200, P = { l: 46, r: 16, t: 18, b: 26 };
  const pts = spec.points;
  if (!pts.length) return `<p class="chart-empty">${esc(spec.empty || T('Nothing logged yet.'))}</p>`;
  let x0 = Math.min(...pts.map(p => p.x)), x1 = Math.max(...pts.map(p => p.x));
  if (x1 - x0 < DAY) { x0 -= 3 * DAY; x1 += 3 * DAY; }
  const ys = pts.map(p => p.y), yMin = Math.min(...ys), yMax = Math.max(...ys), span = (yMax - yMin) || yMax * 0.1 || 1;
  const { lo, hi, ticks } = niceTicks(Math.max(0, yMin - span * 0.2), yMax + span * 0.12, 4, spec.whole);
  const X = v => P.l + (v - x0) / (x1 - x0) * (W - P.l - P.r);
  const Y = v => P.t + (1 - (v - lo) / (hi - lo)) * (H - P.t - P.b);
  let g = '';
  // a label that rounds to the same text as the one below it is left off (its line stays)
  let lastLab = null;
  for (const t of ticks) {
    const lab = spec.tick ? spec.tick(t) : compact(t);
    g += `<line class="grid" x1="${P.l}" x2="${W - P.r}" y1="${Y(t)}" y2="${Y(t)}"/>${lab === lastLab ? '' : `<text class="axis" x="${P.l - 8}" y="${Y(t) + 4}" text-anchor="end">${esc(lab)}</text>`}`;
    lastLab = lab;
  }
  const xt = [x0, (x0 + x1) / 2, x1];
  xt.forEach((t, i) => { g += `<text class="axis" x="${X(t)}" y="${H - 6}" text-anchor="${i === 0 ? 'start' : i === 2 ? 'end' : 'middle'}">${esc(fmtShort(t))}</text>`; });
  for (const m of spec.marks || []) {
    if (m.x < x0 || m.x > x1) continue;
    g += `<line class="mark-line" x1="${X(m.x)}" x2="${X(m.x)}" y1="${P.t - 4}" y2="${H - P.b}"/><text class="axis mark-label" x="${X(m.x) + 4}" y="${P.t + 6}">${esc(m.label)}</text>`;
  }
  const dim = pts.filter(p => p.dim), live = pts.filter(p => !p.dim);
  const path = arr => arr.map((p, i) => `${i ? 'L' : 'M'}${X(p.x).toFixed(1)},${Y(p.y).toFixed(1)}`).join('');
  if (dim.length > 1) g += `<path class="line dim" d="${path(dim)}"/>`;
  for (const p of dim) g += `<circle class="dot-dim" cx="${X(p.x)}" cy="${Y(p.y)}" r="2.5"/>`;
  if (live.length > 1) {
    g += `<path class="area" d="${path(live)}L${X(live[live.length - 1].x)},${H - P.b}L${X(live[0].x)},${H - P.b}Z"/>`;
    g += `<path class="line" d="${path(live)}"/>`;
  }
  const end = live[live.length - 1] || pts[pts.length - 1];
  const ex = X(end.x), ey = Y(end.y);
  g += `<circle class="end-dot" cx="${ex}" cy="${ey}" r="4.5"/>`;
  g += `<text class="end-label" x="${Math.min(ex, W - P.r)}" y="${ey - 10}" text-anchor="end">${esc(spec.fmt(end.y))}</text>`;
  g += `<line class="xhair" x1="0" x2="0" y1="${P.t}" y2="${H - P.b}" visibility="hidden"/><circle class="focus-dot" r="5" visibility="hidden"/>`;
  spec._ = { X, Y, P, W, H };
  return `<svg width="${W}" height="${H}" viewBox="0 0 ${W} ${H}" role="img" aria-label="${esc(spec.aria || '')}">${g}<rect class="hit" x="${P.l}" y="0" width="${W - P.l - P.r}" height="${H}" fill="transparent"/></svg>`;
}
function barsSVG(spec, W) {
  const H = spec.h || 200, P = { l: 46, r: 12, t: 22, b: 26 };
  const bars = spec.bars, n = bars.length;
  const max = Math.max(...bars.map(b => b.v), 0);
  if (!max) return `<p class="chart-empty">${esc(spec.empty || T('Nothing logged yet.'))}</p>`;
  const { hi, ticks } = niceTicks(0, max, 3);
  const slot = (W - P.l - P.r) / n, bw = Math.min(24, slot * 0.62);
  const Y = v => P.t + (1 - v / hi) * (H - P.t - P.b);
  let g = '';
  for (const t of ticks) g += `<line class="grid" x1="${P.l}" x2="${W - P.r}" y1="${Y(t)}" y2="${Y(t)}"/><text class="axis" x="${P.l - 8}" y="${Y(t) + 4}" text-anchor="end">${esc(compact(t))}</text>`;
  const every = Math.ceil(44 / slot);
  bars.forEach((b, i) => {
    const cx = P.l + slot * (i + 0.5), x = cx - bw / 2, y = Y(b.v), h = H - P.b - y;
    if (b.v > 0) {
      const r = Math.min(4, bw / 2, h);
      g += `<path class="bar ${i === n - 1 ? 'cur' : ''}" d="M${x},${y + h}V${y + r}Q${x},${y} ${x + r},${y}H${x + bw - r}Q${x + bw},${y} ${x + bw},${y + r}V${y + h}Z"/>`;
    }
    if ((n - 1 - i) % every === 0) g += `<text class="axis" x="${cx}" y="${H - 6}" text-anchor="middle">${esc(b.label)}</text>`;
    g += `<rect class="hit" data-i="${i}" x="${P.l + slot * i}" y="0" width="${slot}" height="${H - P.b}" fill="transparent"/>`;
  });
  const last = bars[n - 1];
  if (last.v > 0) g += `<text class="end-label" x="${P.l + slot * (n - 0.5)}" y="${Y(last.v) - 7}" text-anchor="middle">${esc(spec.fmt(last.v))}</text>`;
  spec._ = { slot, P, W, H, Y };
  return `<svg width="${W}" height="${H}" viewBox="0 0 ${W} ${H}" role="img" aria-label="${esc(spec.aria || '')}">${g}</svg>`;
}
function bindChart(el, spec) {
  const tip = $('.tip', el), svg = $('svg', el);
  if (!svg || !spec._) return;
  const show = ev => {
    const r = svg.getBoundingClientRect();
    const px = ev.clientX - r.left;
    let html, tx, ty;
    if (spec.type === 'bars') {
      const i = Math.max(0, Math.min(spec.bars.length - 1, Math.floor((px - spec._.P.l) / spec._.slot)));
      const b = spec.bars[i];
      html = `<b>${esc(spec.fmt(b.v))}</b><span>${esc(b.tip || b.label)}</span>`;
      tx = spec._.P.l + spec._.slot * (i + 0.5); ty = spec._.Y(b.v);
    } else {
      const { X, Y } = spec._;
      let best = spec.points[0];
      for (const p of spec.points) if (Math.abs(X(p.x) - px) < Math.abs(X(best.x) - px)) best = p;
      tx = X(best.x); ty = Y(best.y);
      const xh = $('.xhair', svg), fd = $('.focus-dot', svg);
      xh.setAttribute('x1', tx); xh.setAttribute('x2', tx); xh.setAttribute('visibility', 'visible');
      fd.setAttribute('cx', tx); fd.setAttribute('cy', ty); fd.setAttribute('visibility', 'visible');
      html = `<b>${esc(spec.fmt(best.y))}</b><span>${best.dim ? T('{date} · earlier block', { date: esc(fmtDateY(best.x)) }) : esc(fmtDateY(best.x))}</span>`;
    }
    tip.innerHTML = html;
    tip.hidden = false;
    const tw = tip.offsetWidth;
    tip.style.left = Math.max(0, Math.min(spec._.W - tw, tx - tw / 2)) + 'px';
    tip.style.top = Math.max(0, ty - tip.offsetHeight - 12) + 'px';
  };
  const hide = () => { tip.hidden = true; for (const n of $$('.xhair,.focus-dot', svg)) n.setAttribute('visibility', 'hidden'); };
  el.addEventListener('pointermove', show);
  el.addEventListener('pointerdown', show);
  el.addEventListener('pointerleave', ev => { if (ev.pointerType === 'mouse') hide(); });
}
function sparkline(vals) {
  if (vals.length < 2) return '';
  const W = 72, H = 26, min = Math.min(...vals), max = Math.max(...vals), sp = (max - min) || 1;
  const pts = vals.map((v, i) => [2 + i / (vals.length - 1) * (W - 6), 3 + (1 - (v - min) / sp) * (H - 6)]);
  const last = pts[pts.length - 1];
  return `<svg class="spark" width="${W}" height="${H}" viewBox="0 0 ${W} ${H}" aria-hidden="true"><path d="${pts.map((p, i) => (i ? 'L' : 'M') + p[0].toFixed(1) + ',' + p[1].toFixed(1)).join('')}"/><circle cx="${last[0]}" cy="${last[1]}" r="2.6"/></svg>`;
}

/* ============================== The voice, the bar and how it felt ============================== */

// what the app calls you, if you told it (kept on this device)
const myName = () => String(state.settings.name || '').trim();
function greeting() {
  const h = new Date().getHours(), n = myName(), part = h >= 4 && h < 12 ? 0 : h >= 12 && h < 17 ? 1 : 2;
  return n ? [T('Good morning, {name}', { name: n }), T('Good afternoon, {name}', { name: n }), T('Good evening, {name}', { name: n })][part] : [T('Good morning'), T('Good afternoon'), T('Good evening')][part];
}
// one line under it, from your own history: what's going up, what you did last time, where the week stands. The same
// line all day, another one tomorrow; every number in it is one the app can show you
let voiceMemo = ['', ''];
function voiceLine() {
  const own = mine(state.workouts), last = own[own.length - 1], sp = activeSplit();
  const key = [own.length, last && last.id, last && last.end, last && (last.prs || []).length, last && last.feel, dayStart(Date.now()), state.activeSplit, sp && sp.pos, sp && sp.days.length, state.active && state.active.id, curBlock().id, state.settings.unit].join('|');
  if (voiceMemo[0] !== key) voiceMemo = [key, voicePick(own, last, sp)];
  return voiceMemo[1];
}
function voicePick(own, last, sp) {
  const today = dayStart(Date.now()), st = sp && splitDays(sp).length ? splitToday(sp) : null;
  if (state.active && state.active.mode !== 'edit') return T('Your workout is still open, right where you left it.');
  if (!last) return st ? T('Your first workout is ready when you are.') : T('Every strong lifter started with an empty bar.');
  const gap = Math.round((today - dayStart(last.start)) / DAY), prs = new Set((last.prs || []).map(p => p.exId)).size, name = id => getEx(id).name;
  if (gap <= 0) return prs ? TN(prs, 'Done for today, with a new best on {n} lift. Eat well, sleep well.', 'Done for today, with new bests on {n} lifts. Eat well, sleep well.')
    : last.feel >= 4 ? T('Done for today, and it felt good. The rest of the day is yours.') : T('Done for today. Eat well, sleep well.');
  if (gap >= 10) return T('Good to have you back. It’s been {n} days: start a little lighter, it comes back quickly.', { n: gap });
  const pick = pool => pool[Math.floor(today / DAY) % pool.length];
  if (st && st.state === 'rest') {
    const ms = muscleSets([last]).slice(0, 2).map(m => MUSCLES[m[0]].toLocaleLowerCase(LOC));
    return pick([T('Rest day. The work is done; now let it sink in.'), ...(ms.length > 1 ? [T('Rest day. Your {a} and {b} are recovering from {when}.', { a: ms[0], b: ms[1], when: gap === 1 ? T('yesterday') : dfmt(last.start, { weekday: 'long' }) })] : []), T('Rest day. A walk, a good meal, an early night.')]);
  }
  const next = own.length + 1, pool = [];
  if (next > 1 && COUNT_MARKS.includes(next)) return T('Today is workout number {n}. Make it a good one.', { n: next });
  const goal = weekGoal(), wk = own.filter(w => w.start >= weekStart(Date.now())).length;
  if (goal > 1 && wk === goal - 1) pool.push(T('One more workout and this week’s bar is full.'));
  // the lift that has gone up the most in this block, once there are two weeks to look back on
  const [from] = blockRange(curBlock()), first = own.find(w => w.start >= from);
  if (first && Date.now() - first.start > 14 * DAY) for (const g of blockGains(curBlock()).slice(0, 3)) pool.push(T('Your {name} is up {d} since {date} (est. 1RM).', { name: name(g.id), d: fmtMetric('e1rm', g.best - g.first, 'wr'), date: fmtShort(g.at) }));
  if (prs) pool.push(T('Last time you beat your best on {name}. Build on it.', { name: name(last.prs[0].exId) }));
  const wks = streakWeeks();
  if (wks >= 3) pool.push(TN(wks, '{n} week in a row. That’s a habit now.', '{n} weeks in a row. That’s a habit now.'));
  if (last.feel === 5) pool.push(T('You left your last workout feeling great.'));
  if (last.feel && last.feel <= 2) pool.push(T('Last time was a hard one. Today is a new day.'));
  // around this day a year ago
  const old = own.find(w => Math.abs(w.start - (today - 365 * DAY)) < 4 * DAY), ox = old && old.ex.find(x => getEx(x.exId).k === 'wr' && bestSet(x));
  if (ox) pool.push(T('This week a year ago: {name}, {set}.', { name: name(ox.exId), set: fmtSet(ox, bestSet(ox), 'wr', false) }));
  if (!pool.length) pool.push(T('Last time: {name}, {when}. Pick up where you left off.', { name: last.name, when: relDay(last.start) }));
  return pick(pool);
}

// the week as a barbell: every workout slides a plate onto each side, dashed outlines are the ones still to load, and
// once the week's goal is met the collars go on. Plates in gym colours: red, blue, yellow, green, white
const PLATES = [['red', 14, 62], ['blue', 13, 62], ['yellow', 12, 62], ['green', 11, 54], ['white', 10, 44], ['red', 9, 36], ['blue', 8, 30]];
function weekBarbell(done, goal, fresh) {
  const n = Math.min(PLATES.length, Math.max(done, goal)), on = Math.min(done, PLATES.length), hit = goal > 0 && done >= goal, cy = 36;
  let L = '', R = '', off = 2;
  for (let i = 0; i < n; i++) {
    const [c, w, h] = PLATES[i], y = cy - h / 2, isOn = i < on, cls = isOn ? `pl${fresh && i === on - 1 ? ' new' : ''}` : 'pl ghost';
    const plate = x => isOn ? `<rect x="${x}" y="${y}" width="${w}" height="${h}" rx="3.2" fill="var(--plate-${c})"/><rect x="${x}" y="${y}" width="${w}" height="${h}" rx="3.2" fill="url(#wbP)"/><rect x="${x + 1.4}" y="${y + 3}" width="1.3" height="${h - 6}" rx=".6" fill="#fff" opacity=".45"/><rect x="${x + w - 2.6}" y="${y + 3}" width="1.3" height="${h - 6}" rx=".6" fill="#000" opacity=".28"/>`
      : `<rect x="${x + .7}" y="${y + .7}" width="${w - 1.4}" height="${h - 1.4}" rx="3"/>`;
    L += `<g class="${cls} l">${plate(112 - off - w)}</g>`;
    R += `<g class="${cls} r">${plate(228 + off)}</g>`;
    off += w + 1.5;
  }
  const collar = x => `<g class="clip"><rect x="${x}" y="${cy - 10}" width="9" height="20" rx="2.4" fill="var(--gold)"/><rect x="${x}" y="${cy - 10}" width="9" height="20" rx="2.4" fill="url(#wbP)"/><rect x="${x + 3}" y="${cy - 15}" width="3" height="7" rx="1.5" fill="var(--gold)"/></g>`;
  const rod = (x, w, h, r) => `<rect x="${x}" y="${cy - h / 2}" width="${w}" height="${h}" rx="${r}" fill="url(#wbS)"/>`;
  return `<svg class="barbell${hit ? ' hit' : ''}${fresh ? ' lands' : ''}" viewBox="0 0 340 74" aria-hidden="true"><defs>
    <linearGradient id="wbS" x1="0" y1="0" x2="0" y2="1"><stop offset="0" stop-color="#6d727a"/><stop offset=".28" stop-color="#f1f3f6"/><stop offset=".55" stop-color="#a7adb5"/><stop offset="1" stop-color="#4b4f56"/></linearGradient>
    <linearGradient id="wbP" x1="0" y1="0" x2="0" y2="1"><stop offset="0" stop-color="#000" stop-opacity=".34"/><stop offset=".16" stop-color="#fff" stop-opacity=".42"/><stop offset=".34" stop-color="#fff" stop-opacity=".06"/><stop offset=".62" stop-color="#000" stop-opacity=".04"/><stop offset="1" stop-color="#000" stop-opacity=".5"/></linearGradient>
    <pattern id="wbK" width="3" height="3" patternUnits="userSpaceOnUse" patternTransform="rotate(45)"><path d="M0 0H3M0 0V3" stroke="#23262b" stroke-width=".7" opacity=".55"/></pattern></defs>
    <ellipse class="floor" cx="170" cy="70" rx="${Math.round(64 + off)}" ry="3"/>
    <g class="bar">${rod(14, 98, 10, 3)}${rod(228, 98, 10, 3)}${rod(116, 108, 6.4, 2)}<rect x="128" y="${cy - 3.2}" width="32" height="6.4" fill="url(#wbK)"/><rect x="180" y="${cy - 3.2}" width="32" height="6.4" fill="url(#wbK)"/>${rod(111, 6, 18, 2)}${rod(223, 6, 18, 2)}${L}${R}${hit ? collar(112 - off - 9) + collar(228 + off) : ''}</g></svg>`;
}

// how a workout felt, one to five: small enamel faces
const FEELS = () => [[1, T('Drained')], [2, TC('Tired', 'feel')], [3, T('Okay')], [4, T('Good')], [5, T('Great')]];
const FEEL_COL = { 1: ['#B7A9F2', '#6A58C2'], 2: ['#9CC6FF', '#3B78D6'], 3: ['#9BE8DC', '#2C9E92'], 4: ['#CDEB97', '#6FA52E'], 5: ['#FFE08A', '#F29A17'] };
const FEEL_FACE = {
  1: '<path d="M9 15.8l4.6-1.8M23 15.8l-4.6-1.8"/><path d="M12.4 22.4c1.8-1.8 5.4-1.8 7.2 0"/>',
  2: '<path d="M9.6 14.6h4.6M17.8 14.6h4.6"/><path d="M12.4 21.8c2.2-1 5-1 7.2 0"/>',
  3: '<path d="M12 13.8v1.2M20 13.8v1.2"/><path d="M12 21h8"/>',
  4: '<path d="M12 13.4v1.4M20 13.4v1.4"/><path d="M11.4 19.4c2.2 3 7 3 9.2 0"/>',
  5: '<path d="M9.6 14.8c.9-2 3.5-2 4.4 0M18 14.8c.9-2 3.5-2 4.4 0"/><path d="M10.8 18.6h10.4c-.4 6.4-10 6.4-10.4 0z" fill="#3A2600" stroke-linejoin="round"/>'
};
const feelName = n => (FEELS().find(f => f[0] === n) || [0, ''])[1];
let feelIds = 0;
function feelFace(n) {
  const [a, b] = FEEL_COL[n], id = `fe${++feelIds}`;
  return `<svg class="feel" viewBox="0 0 32 32" aria-hidden="true"><defs><radialGradient id="${id}" cx=".36" cy=".26" r=".85"><stop offset="0" stop-color="${a}"/><stop offset="1" stop-color="${b}"/></radialGradient></defs><circle cx="16" cy="16" r="15" fill="url(#${id})"/><circle cx="16" cy="16" r="14.2" fill="none" stroke="#fff" stroke-opacity=".35" stroke-width="1.2"/><g fill="none" stroke="#2A1E08" stroke-width="2.1" stroke-linecap="round">${FEEL_FACE[n]}</g><path d="M6.2 11.4a11 11 0 0 1 8-6.2" fill="none" stroke="#fff" stroke-opacity=".7" stroke-width="1.7" stroke-linecap="round"/></svg>`;
}
const feelRow = w => `<div class="feel-row" role="group" aria-label="${T('How did it feel?')}">${FEELS().map(([n, l]) => `<button class="${w.feel === n ? 'on' : ''}" data-a="feel" data-v="${n}" aria-pressed="${w.feel === n}">${feelFace(n)}<span>${l}</span></button>`).join('')}</div>`;
// tap a face to say so, tap it again to take it back
function setFeel(w, n) {
  if (w.feel === n) delete w.feel; else { w.feel = n; haptic(); }
  save();
}

/* ============================== Train tab ============================== */

VIEWS.train = function () {
  const split = activeSplit(), hero = !!split && splitDays(split).length > 0;
  let h = `<header class="page-h hello"><div><p class="eyebrow">${esc(dfmt(Date.now(), { weekday: 'long', day: 'numeric', month: 'long' }))}</p><h1>${esc(greeting()).replace(/^(\S+) /, '$1&nbsp;')}</h1><p class="voice">${esc(voiceLine())}</p></div>${state.blocks.length > 1 ? `
    <div class="page-h-side"><span class="blk">${esc(blkName(curBlock()))} · ${T('week {n}', { n: Math.floor((Date.now() - curBlock().start) / (7 * DAY)) + 1 })}</span></div>` : ''}</header>`;
  h += weekStrip();
  h += freshCard();
  if (!storageOK) h += `<div class="notice bad">${icon('info')}<p>${T('This browser is blocking storage, so nothing you log will be kept. Open Lifting Sanity in Safari, or add it to your Home Screen.')}</p></div>`;
  if (state.active) {
    const w = state.active;
    h += `<button class="card resume" data-a="resume"><span class="live-dot"></span><span><b>${esc(w.mode === 'edit' ? T('Editing {name}', { name: w.name }) : T('{name} in progress', { name: w.name }))}</b><small>${w.mode === 'edit' ? T('{n} sets done', { n: woTally(w).done }) : T('{n} sets done · started {time}', { n: woTally(w).done, time: fmtTime(w.start) })}</small></span><span class="btn primary sm">${T('Resume')}</span></button>`;
  }
  // today's workout first, with your last session under its Start; notes and offers come after it
  if (hero) h += upNext(split);
  else h += repeatLastCard();
  h += tplSugCard();
  h += backupNudge();
  h += installHint();
  h += split ? splitCard(split) : `<section class="card pad no-split"><h2>${T('No split picked')}</h2><p class="muted">${T('Answer a few questions for a plan that fits, pick a ready-made split below, or build templates of your own.')}</p><button class="btn primary" data-a="openGuide">${icon('list')}${T('Find a plan that fits')}</button></section>`;
  h += `<div class="quick"><button class="btn wide" data-a="startEmpty">${icon('plus')}${T('Start an empty workout')}</button><button class="btn wide" data-a="newTpl">${icon('edit')}${T('New template')}</button></div>`;
  h += templatesSection(split);
  h += programLibrary();
  return h;
};
// a new block with no workout in it yet: what's different now, until the first session of it is done
function freshCard() {
  const b = curBlock();
  if (state.blocks.length < 2 || blockCount(b) || (state.active && state.active.mode !== 'edit')) return '';
  return `<section class="card fresh-card"><span class="fresh-ic">${icon('reset')}</span><div><p class="eyebrow accent">${T('New block')}</p>
    <b>${T('{name} · fresh start', { name: esc(blkName(b)) })}</b>
    <p>${T('Your next workout sets new baselines: what you lift becomes the bar to beat, and records count again from the session after.')}${b.load ? ' ' + T('Suggested weights start {p}% lighter than last time.', { p: Math.round((1 - b.load) * 100) }) : ''}</p></div></section>`;
}
// how many sessions a week your split plans: a split with rest days repeats its cycle through the week (every other
// day is 3 or 4, so 3 is the week you can always make); one without rest days is its training days
function weekGoal() {
  const sp = activeSplit();
  if (!sp) return 0;
  const n = sp.days.length, train = sp.days.filter(d => !isRest(d) && tplById(d)).length;
  return !train ? 0 : n > train ? Math.max(1, Math.floor(7 * train / n)) : Math.min(train, 7);
}
// this week at a glance: a dot for each day, filled on the days you trained, and how far along the week's sessions are
function weekStrip() {
  const ws = weekStart(Date.now()), today = dayStart(Date.now());
  const done = mine(state.workouts).filter(w => w.start >= ws && w.end);
  const on = new Set(done.map(w => dayStart(w.start)));
  const vol = done.reduce((a, w) => a + workoutVolume(w), 0), goal = weekGoal(), hit = goal > 0 && done.length >= goal, streak = streakWeeks();
  return `<section class="week" aria-label="${T('This week')}"><div class="week-days">${Array.from({ length: 7 }, (_, i) => {
    const d = new Date(ws); d.setDate(d.getDate() + i); const t = d.getTime();
    return `<span class="wd ${on.has(t) ? 'on' : ''} ${t === today ? 'today' : ''} ${t > today ? 'later' : ''}"><small>${esc(dfmt(t, { weekday: 'narrow' }))}</small><b>${on.has(t) ? icon('check', 'thick') : d.getDate()}</b></span>`;
  }).join('')}</div>${weekBarbell(done.length, goal, ui.plateIn && done.length > 0)}<div class="week-foot">${goal ? `<p class="week-sum ${hit ? 'hit' : ''}">${hit ? `<span class="week-hit">${icon('check', 'thick')}${T('Week’s goal reached')}</span>` : ''}<span>${TN(goal, '<b>{d}</b> of {n} workout this week', '<b>{d}</b> of {n} workouts this week', { d: done.length })}${vol ? ` · <b>${esc(fmtVol(vol))}</b>` : ''}</span></p>`
    : `<p class="week-sum">${vol ? TN(done.length, '<b>{n}</b> workout this week · <b>{vol}</b>', '<b>{n}</b> workouts this week · <b>{vol}</b>', { vol: esc(fmtVol(vol)) }) : TN(done.length, '<b>{n}</b> workout this week', '<b>{n}</b> workouts this week')}</p>`}${streak ? `<span class="streak">${icon('flame')}${TN(streak, '<b>{n}</b> week', '<b>{n}</b> weeks')}</span>` : ''}</div></section>`;
}
function installHint() {
  if (inFrame || !state.settings.installHint || navigator.standalone || matchMedia('(display-mode: standalone)').matches) return '';
  const ios = /iPad|iPhone|iPod/.test(navigator.userAgent) || (navigator.platform === 'MacIntel' && navigator.maxTouchPoints > 1);
  const android = /Android/.test(navigator.userAgent);
  const how = ios ? T('Tap the Share button, then <b>Add to Home Screen</b>.') : android ? T('Open the browser’s <b>⋮</b> menu, then <b>Add to Home screen</b> or <b>Install app</b>.') : T('It’s made for your phone: open this page there and add it to your Home Screen.');
  return `<div class="notice">${icon('share')}<p>${T('<b>Add Lifting Sanity to your Home Screen.</b> {how} It opens full screen, works offline and keeps your data safe from the browser’s cleanup.', { how })}</p><button class="icon-btn" data-a="dismissInstall" aria-label="${T('Hide this tip')}">${icon('x')}</button></div>`;
}
// for a ready-made plan: which version it is, and the way to the other one
function splitVersionLine(split) {
  const p = split.programId && PROGRAMS.find(x => x.id === split.programId);
  if (!p || !p.machine) return '';
  return split.version === 'machine'
    ? `<p class="split-ver">${T('Machine version')} · <button class="link" data-a="splitVersion" data-id="${split.id}">${T('Move to free weights')}</button></p>`
    : `<p class="split-ver">${T('Free weights')} · <button class="link" data-a="splitVersion" data-id="${split.id}">${T('Switch to machines')}</button></p>`;
}
// him in a pose, any set of muscles lit: one plain picture, and one of the glow of each muscle you can see in it (red, or blue)
const POSE = { fdb: 'abductors abs adductors biceps calves chest forearms frontdelts obliques quads sidedelts traps triceps', bdb: 'abductors adductors biceps calves forearms glutes hamstrings lats lowerback obliques quads reardelts sidedelts traps triceps upperback', victory: 'abductors abs adductors biceps chest forearms frontdelts hamstrings obliques quads traps triceps' };
const poseImgs = (k, { main, soft = [], help }) => [[help, 'b'], [soft, 'r', 1], [main, 'r']].flatMap(([ms, c, half]) => ms.filter(m => (' ' + POSE[k] + ' ').includes(` ${m} `)).map(m => [`art/pose/${k}-${m}-${c}.webp`, half]));
const poseLit = {}; // what each pose was showing, for its stand-in
const poseFig = (k, lit) => (poseLit[k] = lit, `<span class="pose p-${k}"><img src="art/pose/${k}-0.webp" alt="" decoding="async" data-pose="${k}"><span class="lit">${poseImgs(k, lit).map(([u, half]) => `<img src="${u}" alt=""${half ? ' class="half"' : ''} decoding="async" data-pose="">`).join('')}</span></span>`);
// the muscles these exercises train: their own (a softer red under six tenths of the most sets), the ones helping, and the sets of each
function litOf(exs) {
  const ms = muscleSets([{ ex: exs }]).filter(([m]) => m !== 'fullbody');
  if (!ms.length) return null;
  const own = new Set(), P = BD[figSex()], onMap = m => P.front[m] || P.back[m];
  for (const x of exs) for (const m of figMuscles(getEx(x.exId)).main) own.add(m);
  const sets = Object.fromEntries(ms), all = [...own].filter(onMap), low = m => (sets[m] || 0) < ms[0][1] * .6;
  return { ms, own, main: all.filter(m => !low(m)), soft: all.filter(low), help: ms.map(m => m[0]).filter(m => !own.has(m) && onMap(m)) };
}
const planned = t => t.ex.map(x => ({ ...x, sets: x.sets.map(s => ({ ...s, done: true })) }));
const dayFigs = lit => figSex() === 'male' ? ['fdb', 'bdb'].map(k => poseFig(k, lit)).join('') : ['front', 'back'].map(v => `<span class="pose plain">${figureOf(v, lit, 'full', true)}</span>`).join('');
/* the stage at the top of today's card. Up next: him from the front and the back, flexing, with every muscle of the day lit, beside the
   ones with the most sets, a light for each set. Done for today: gold, him with the golden barbell, what you trained lit and what you did.
   A rest day: the same stage by night, with what's next */
function dayStage(t, st, head, foot) {
  const done = st.state === 'done', ws = done ? mine(state.workouts).filter(w => dayStart(w.start) >= dayStart(Date.now())) : [];
  const lit = litOf(ws.length ? ws.flatMap(w => w.ex) : planned(t)) || { ms: [], own: new Set(), main: [], soft: [], help: [] };
  const still = motionOn() ? '' : ' still';
  const light = `<i class="ds-beam"></i><i class="ds-beam b"></i><i class="ds-floor"></i><span class="ds-dust">${Array.from({ length: 7 }, (_, i) => `<i style="--x:${(i * 37 + 9) % 97}%;--y:${(i * 53 + 18) % 80 + 10}%;--d:${-(i * 1.7).toFixed(1)}s"></i>`).join('')}</span>`;
  if (done && ws.length) {
    const vol = sum(ws, workoutVolume), sets = sum(ws, workingSets), prs = sum(ws, w => (w.prs || []).length);
    const facts = [vol ? [fmtVol(vol), T('lifted')] : null, sets ? [trimNum(sets, 1), T('Working sets')] : null, prs ? [prs, T('New records')] : [fmtDuration(sum(ws, w => Math.max(0, (w.end || w.start) - w.start))), T('Time')]].filter(Boolean);
    return `<div class="day-stage gold${still}"><div aria-hidden="true">${light}</div><div class="ds-l">${head}<dl>${facts.map(([v, l]) => `<div><dt>${l}</dt><dd>${v}</dd></div>`).join('')}</dl></div>
      <div class="ds-him" aria-hidden="true">${figSex() === 'male' ? poseFig('victory', lit) : dayFigs(lit)}</div></div>`;
  }
  const ms = lit.ms, top = ms.slice(0, 3), more = ms.length - top.length, most = Math.ceil(ms.length ? ms[0][1] : 1), bits = n => Array.from({ length: Math.ceil(n) }, (_, i) => `<i${i + 1 > n ? ' class="half"' : ''}></i>`).join('');
  return `<div class="day-stage${st.state === 'due' ? '' : ' night'}${still}"><div aria-hidden="true">${light}</div><div class="ds-top">${head}</div>
    <div class="ds-row"><div class="ds-l"><small id="ds-t">${st.state === 'due' ? T('Sets today') : T('Sets next time')}</small><ul aria-labelledby="ds-t">${top.map(([m, n]) => `<li${lit.own.has(m) ? '' : ' class="help"'}><b>${esc(MUSCLES[m])}</b><span>${trimNum(n, 1)}</span><em style="--n:${most}" aria-hidden="true">${bits(n)}</em></li>`).join('')}</ul>${more > 0 ? `<p>${T('+{n} more', { n: more })}</p>` : ''}</div>
    <div class="ds-him" aria-hidden="true">${dayFigs(lit)}</div></div>${done ? '' : foot}</div>`;
}
// today, at the top of Train: the workout that's up next (or a rest day, or done for today) and your last session
function upNext(split) {
  const days = split.days.map(d => isRest(d) ? 'rest' : tplById(d) || null), n = days.length;
  const st = splitToday(split), pos = st.idx;
  const t = days[pos] && !isRest(days[pos]) ? days[pos] : null;
  const last = t ? tplLastDone(t.id) : null;
  const est = t ? estMinutes(t) : 0;
  const next = !t || st.state === 'due' ? '' : st.state === 'rest' ? `<p class="ds-next">${TN(t ? t.ex.length : 0, 'Next up: <b>{name}</b> {when} · {n} exercise', 'Next up: <b>{name}</b> {when} · {n} exercises', { name: esc(t ? t.name : ''), when: whenText(st.due) })}</p>`
    : `<p class="ds-next">${st.rests ? TN(st.rests, 'Next up: <b>{name}</b> {when}, after a rest day', 'Next up: <b>{name}</b> {when}, after {n} rest days', { name: esc(t ? t.name : ''), when: whenText(st.due) }) : T('Next up: <b>{name}</b> {when}', { name: esc(t ? t.name : ''), when: whenText(st.due) })}</p>`;
  const head = !t ? '' : st.state === 'rest' ? `<p class="eyebrow">${icon('moon')}${T('Rest day today')}</p><h3>${T('Recover')}</h3>`
    : st.state === 'done' ? `<p class="eyebrow">${icon('check')}${T('Done for today')}</p><h3>${T('Nice work')}</h3>`
    : `<p class="eyebrow accent">${T('Up next · Day {day} of {n}', { day: pos + 1, n })} · ${T('Session #{n}', { n: nextSession() })}</p><h3>${esc(t.name)}</h3>`;
  // what it comes to; on a rest day or once you're done, what's next
  const foot = !t ? '' : next || `<div class="facts"><span>${icon('dumbbell')}${TN(t.ex.length, '{n} exercise', '{n} exercises')}</span><span>${icon('rows')}${TN(tplWorkingSets(t), '{n} set', '{n} sets', { n: trimNum(tplWorkingSets(t), 1) })}</span><span>${icon('clock')}${TN(est, 'about {n} min', 'about {n} min')}</span>${last && last !== lastOwn() ? `<span>${icon('calendar')}${T('last done {when}', { when: relDay(last.start) })}</span>` : ''}</div>`;
  // today's workout starts from the top of its card, above the list of what's in it (no scrolling to begin); on a
  // rest day or once it's done, training anyway stays under the list
  const startBtn = !t ? '' : `<button class="btn ${st.state === 'due' ? 'primary' : ''} big" data-a="startDay" data-split="${split.id}" data-day="${pos}">${icon('play')}${st.state === 'due' ? T('Start {name}', { name: esc(t.name) }) : T('Train anyway: start {name}', { name: esc(t.name) })}</button>`;
  return !t ? '' : `<section class="upnext ${st.state === 'due' ? '' : 'resting'}">
      ${dayStage(t, st, head, st.state === 'due' ? '' : foot)}
      <div class="upnext-b">${st.state === 'done' ? foot : ''}
      ${st.state === 'due' ? startBtn + foot + repeatLastCard(true) : ''}
      <ol class="ex-preview">${(ui.nextOpen ? t.ex : t.ex.slice(0, 5)).map(x => `<li><span>${thumb(x.exId, 'md')}<span class="exn"><b>${esc(getEx(x.exId).name)}</b><small>${esc(scheme(x.sets))}</small></span></span></li>`).join('')}</ol>
      ${t.ex.length > 5 ? `<button class="btn sm more-ex" data-a="nextOpen">${ui.nextOpen ? T('Show less') : T('Show all {n} exercises', { n: t.ex.length })}${icon(ui.nextOpen ? 'up' : 'down')}</button>` : ''}
      ${st.state === 'due' ? '' : startBtn + repeatLastCard(true)}
    </div></section>`;
}
// your split: its days, and the ways to change it
function splitCard(split) {
  const days = split.days.map(d => isRest(d) ? 'rest' : tplById(d) || null);
  const trainDays = days.filter(d => d && !isRest(d)).length, restDays = days.filter(isRest).length;
  if (!trainDays) return `<section class="card pad"><h2>${esc(split.name)}</h2><p class="muted">${T('This split has no training days yet.')}</p><button class="btn" data-a="splitEdit" data-id="${split.id}">${T('Add days')}</button></section>`;
  const pos = splitToday(split).idx;
  return `<section class="split">
    <div class="split-h"><div><p class="eyebrow">${restDays ? TN(trainDays, 'Your split · {n} training day + {r} rest', 'Your split · {n} training days + {r} rest', { r: restDays }) : TN(trainDays, 'Your split · {n} training day', 'Your split · {n} training days')}</p><h2>${esc(split.name)}</h2>${splitVersionLine(split)}</div>
      <div class="split-actions"><button class="btn sm review-btn" data-a="planReview" data-id="${split.id}">${icon('flask')}${T('Review')}</button><button class="btn sm" data-a="splitSwitch">${icon('swap')}${T('Change')}</button><button class="btn sm" data-a="splitEdit" data-id="${split.id}">${icon('edit')}${T('Edit')}</button></div></div>
    <p class="eyebrow">${T('Any day, any time')}</p>
    <div class="days">${days.map((d, i) => !d ? '' : isRest(d)
      ? `<div class="day rest"><span class="day-n">${T('Day {n}', { n: i + 1 })}</span><b>${T('Rest')}</b><span class="muted">${T('recover')}</span></div>`
      : `<button class="day ${i === pos ? 'is-next' : ''}" data-a="dayPreview" data-split="${split.id}" data-day="${i}">
      <span class="day-n">${i === pos ? T('Day {n} · next', { n: i + 1 }) : T('Day {n}', { n: i + 1 })}</span><b>${esc(d.name)}</b><span class="muted">${(() => { const l = tplLastDone(d.id); return l ? relDay(l.start) : T('not done yet'); })()}</span></button>`).join('')}</div>
  </section>`;
}
/* ----- review the plan against the training literature ----- */
const MAJOR = ['chest', 'lats', 'upperback', 'frontdelts', 'sidedelts', 'reardelts', 'biceps', 'triceps', 'quads', 'hamstrings', 'glutes', 'calves', 'abs'];
const COMPOUND = new Set(['pressHorizontal', 'pressVertical', 'row', 'pullVertical', 'squat', 'hinge']);
function planStats(split, perWeek) {
  const tpls = split.tpls || split.days.filter(d => !isRest(d)).map(tplById).filter(Boolean);
  const each = tpls.length ? perWeek / tpls.length : 0; // how often each training day comes round in a week
  const sets = {}, days = {}, ex = [];
  for (const t of tpls) {
    const hit = new Set();
    for (const x of t.ex) {
      const e = getEx(x.exId), n = liftSets(x.sets).filter(s => s.t !== 'W').length, a = sciOf(x.exId);
      ex.push({ t, x, e, n, a });
      sets[e.m] = (sets[e.m] || 0) + n * each;
      for (const m of e.sec) sets[m] = (sets[m] || 0) + 0.5 * n * each;
      if (n) hit.add(e.m);
    }
    for (const m of hit) days[m] = (days[m] || 0) + each;
  }
  return { tpls, sets, days, ex, each };
}
function guessPerWeek(split) {
  const train = split.days.filter(d => !isRest(d)).length;
  if (split.days.some(isRest)) return Math.round(train * 7 / split.days.length * 10) / 10;
  const recent = state.workouts.filter(w => w.start > Date.now() - 28 * DAY).length / 4;
  return recent >= 1 ? Math.round(recent) : Math.min(train, 4);
}
// the review's points for a split trained `perWeek` times a week, grouped by topic: { st, topics }; each point is
// { kind: fix | tip | good, text, refs } and says what it rests on: studies (linked) or a rule of thumb
function reviewTopics(split, perWeek) {
  const st = planStats(split, perWeek);
  const topics = [];
  let cur = null;
  const topic = (title, about) => topics.push(cur = { title, about, items: [], after: '' });
  const say = (kind, text, refs = []) => cur.items.push({ kind, text, refs });
  const name = m => esc(MUSCLES[m].toLowerCase());
  // in Arabic each item is set apart, so a list of English names still reads from right to left
  const list = a => a.map(x => RTL ? `<bdi>${x}</bdi>` : x).join(T(', '));
  // exercise names as links that wrap like words, so a full stop after a long name stays with it
  const exLink = e => `<a class="link" role="button" tabindex="0" data-a="openEx" data-id="${e.id}">${esc(e.name)}</a>`;
  const best = m => { const b = bestFor(m, 1)[0]; return b ? exLink(b) : ''; };
  const trained = MAJOR.filter(m => (st.sets[m] || 0) > 0), none = MAJOR.filter(m => !(st.sets[m] > 0));
  const helperOnly = trained.filter(m => !st.days[m]);
  // every muscle covered
  topic(T('Every muscle covered'), T('Each major muscle should have at least one exercise aimed at it. Muscles that only help in other exercises get less work than it looks.'));
  for (const m of none) say('fix', T('Nothing works the {muscle}, not even as a helper. A highly rated exercise for them: {ex}.', { muscle: name(m), ex: best(m) }));
  if (helperOnly.length) say('tip', T('Only worked as a helper, in exercises aimed at other muscles: {list}. An exercise aimed at them would grow them more, for example {ex}.', { list: list(helperOnly.map(m => T('{muscle} ({n} sets a week, each helper set counted as half)', { muscle: name(m), n: trimNum(st.sets[m], 1) }))), ex: helperOnly.map(best).filter(Boolean).slice(0, 2).join(T(' or ')) }), ['pelland2026']);
  if (!none.length && !helperOnly.length) say('good', T('Every major muscle has an exercise aimed at it.'));
  // weekly sets
  topic(T('Weekly sets per muscle'), T('How many hard sets each muscle gets in a week: the biggest single driver of growth. 10 to 20 is a common target.'));
  const low = trained.filter(m => st.sets[m] < 10), inRange = trained.filter(m => st.sets[m] >= 10 && st.sets[m] <= 20), high = trained.filter(m => st.sets[m] > 20);
  const withSets = ms => list(ms.map(m => `${name(m)} (${trimNum(st.sets[m], 1)})`));
  if (low.length) say('tip', T('Under 10 sets a week: {list}. That still builds muscle, but more sets would likely build more. One more working set on an exercise adds about {n} sets a week for its muscle.', { list: withSets(low), n: trimNum(st.each, 1) }), ['schoenfeld2017', 'pelland2026']);
  if (inRange.length) say('good', T('10 to 20 sets a week: {list}.', { list: list(inRange.map(name)) }), ['schoenfeld2017']);
  if (high.length) say('good', T('Over 20 sets a week: {list}. More can still help as long as you recover and keep the effort high, with smaller returns.', { list: withSets(high) }), ['pelland2026']);
  const muscles = Object.entries(st.sets).filter(([m, v]) => v > 0 && MUSCLES[m]).sort((a, b) => b[1] - a[1]);
  const maxV = Math.max(22, ...muscles.map(([, v]) => v));
  if (muscles.length) cur.after = `<div class="mbars">${muscles.map(([m, v]) => `<div class="mbar"><span class="mbar-l">${esc(MUSCLES[m])}</span><span class="mbar-t"><span class="band" style="left:${10 / maxV * 100}%;width:${10 / maxV * 100}%"></span><span class="fill" style="width:${Math.min(100, v / maxV * 100)}%"></span></span><span class="mbar-v">${trimNum(v, 1)}</span></div>`).join('')}</div>
    <p class="muted small rv-note">${T('Working sets a week. A set counts fully for its main muscle and half for helper muscles, the way that predicted growth best in the largest analysis so far ({ref}). Shaded band: 10 to 20 sets.', { ref: refLink('pelland2026') })}</p>`;
  // frequency
  topic(T('How often each muscle is trained'), T('With the same weekly sets, how many days you spread them over makes little difference to growth. More days keep each session shorter and help strength a little.'));
  const once = trained.filter(m => st.days[m] > 0 && st.days[m] < 1.5 && st.sets[m] >= 1);
  if (once.length) say('tip', T('Trained directly about once a week: {list}. That works if the weekly sets are there; spreading them over two days keeps sessions shorter and helps strength a little.', { list: list(once.map(name)) }), ['schoenfeld2019f', 'pelland2026']);
  else if (trained.length > helperOnly.length) say('good', T('Every muscle you aim an exercise at is trained about {n} times a week or more.', { n: trimNum(Math.min(...trained.filter(m => st.days[m]).map(m => st.days[m])), 1) }), ['schoenfeld2019f', 'pelland2026']);
  // effort
  topic(T('Effort'), T('How close to failure your working sets end. RIR is the reps you could still have done.'));
  const rirs = st.ex.flatMap(({ x }) => x.sets.filter(s => s.t !== 'W' && s.trir != null).map(s => s.trir));
  if (rirs.length) {
    const avg = rirs.reduce((a, b) => a + b, 0) / rirs.length, lo = Math.min(...rirs), hi = Math.max(...rirs);
    const aim = lo === hi ? TN(lo, 'Working sets aim to stop {n} rep short of failure.', 'Working sets aim to stop {n} reps short of failure.') : T('Working sets aim to stop {lo} to {hi} reps short of failure.', { lo, hi });
    if (avg <= 3) say('good', `${aim} ${T('Close to failure is where growth is best; going all the way on every set is optional.')}`, ['robinson2024', 'refalo2023', 'refalo2024']);
    else say('tip', `${aim} ${T('Growth tends to improve as sets end closer to failure; try 0 to 3 reps short.')}`, ['robinson2024']);
  } else say('tip', T('No target effort (RIR) is set on the working sets. Aim to stop 0 to 3 reps short of failure.'), ['robinson2024']);
  const heavyFail = st.ex.filter(o => o.a && COMPOUND.has(o.a.pattern) && o.x.sets.some(s => s.t !== 'W' && s.trir === 0 && parseInt(s.tr, 10) <= 6));
  if (heavyFail.length) say('tip', T('Heavy sets of big lifts planned to failure: {list}. Failure added little or nothing over stopping 1 to 2 reps short, and slows recovery for a day or two; leave a rep or two in the tank.', { list: list(heavyFail.map(o => esc(o.e.name))) }), ['refalo2024', 'grgic2022']);
  if (rirs.length) say('good', T('When you log RIR, most people guess about one rep low, more so on sets of over 12 reps. It gets easier with practice.'), ['halperin2022']);
  // exercise choice
  topic(T('Exercise choice'), T('Some versions of an exercise grew muscle more than others in direct comparisons. Scores are estimates from each exercise’s mechanics.'));
  const pats = new Set(st.ex.map(o => o.a && o.a.pattern));
  const names = re => st.ex.filter(o => re.test((o.e.en || o.e.name).toLowerCase())).map(o => esc(o.e.name));
  if (pats.has('triPushdown') && !pats.has('triOverhead') && !pats.has('triLying')) say('tip', T('Triceps only get pushdowns ({names}). Adding an overhead or lying extension stretches the long head; in a direct comparison overhead extensions grew the triceps about 1.4 times as much. Try {ex}.', { names: list(names(/push ?down|press ?down/)), ex: best('triceps') }), ['maeo2023']);
  if (pats.has('triOverhead')) say('good', T('Overhead triceps extensions are in: the arm position that grew the triceps most in a direct comparison.'), ['maeo2023']);
  const curls = st.ex.filter(o => o.a && o.a.pattern === 'legCurl');
  if (curls.some(o => /seated/.test((o.e.en || o.e.name).toLowerCase()))) say('good', T('Seated leg curls: the version that grew the hamstrings more than lying curls.'), ['maeo2021']);
  else if (curls.length) say('tip', T('Your leg curl isn’t the seated kind. Seated curls stretch the hamstrings at the hip and grew them more (about +14% vs +9%).'), ['maeo2021']);
  const calves = st.ex.filter(o => o.a && o.a.pattern === 'calf');
  if (calves.length && calves.every(o => /seated|squat calf/.test((o.e.en || o.e.name).toLowerCase()))) say('tip', T('Calves only get seated (knee-bent) raises, which train the soleus but barely grew the gastrocnemius. Add a straight-knee version such as {ex}, and spend time in the stretched bottom position.', { ex: best('calves') }), ['kinoshita2023', 'kassiano2023']);
  if (pats.has('legExt')) say('tip', T('Leg extensions: when full reps run out, keep going with partials in the bent-knee half. That half grew the quads at least as well as full reps.'), ['pedrosa2022']);
  if (pats.has('bridge') && !pats.has('squat') && !pats.has('hinge')) say('good', T('Glute bridges or hip thrusts grew the glutes about as much as squats in a direct comparison, so they can carry your glute work.'), ['plotkin2023']);
  if (pats.has('squat') && !pats.has('legExt')) say('tip', T('Quads only get squats or presses. Leg extensions grew the rectus femoris (the quad that crosses the hip) where squats didn’t, more so with the seat reclined: {ex}.', { ex: exLink(getEx('leg-extension')) }), ['zabaletakorta2021', 'larsen2025h']);
  if (!pats.has('squat') && (st.sets.quads || 0) > 0) say('tip', T('Quads only get isolation work. A squat, hack squat or leg press would also train the glutes and adductors at long lengths: {ex}.', { ex: best('quads') }), ['plotkin2023']);
  const weak = st.ex.filter(o => o.a && o.a.score != null && o.a.score <= 5);
  for (const o of weak) { const b = bestFor(o.e.m, 1, o.e.id, o.a.score)[0]; if (b) say('tip', T('{name} rates {score}/10 on its mechanics ({title}). A higher-rated swap for the {muscle}: {ex} ({best}/10).', { name: esc(o.e.name), score: o.a.score, title: esc(T(o.a.title).toLowerCase()), muscle: name(o.e.m), ex: exLink(b), best: scoreOf(b.id) })); }
  const strong = st.ex.filter(o => o.a && o.a.score >= 9);
  if (strong.length) say('good', T('{n} of your {total} exercises rate 9 or 10 out of 10 on their mechanics: {list}.', { n: strong.length, total: st.ex.length, list: list(strong.slice(0, 6).map(o => esc(o.e.name))) + (strong.length > 6 ? '…' : '') }));
  // rest
  topic(T('Rest between sets'), T('Longer rests on the big lifts let you do more reps on the next set.'));
  const shortRest = st.ex.filter(o => o.a && COMPOUND.has(o.a.pattern) && (o.x.rest || state.settings.rest) < 120);
  if (shortRest.length) say('tip', T('Rest under 2 minutes on big lifts: {list}. Longer rests (2 to 3 minutes) let you do more reps on the next set, and gave more growth and strength in trained lifters.', { list: list(shortRest.map(o => `${esc(o.e.name)} (${fmtRest(o.x.rest || state.settings.rest)})`)) }), ['schoenfeld2016r', 'grgic2018r']);
  else if (st.ex.some(o => o.a && COMPOUND.has(o.a.pattern))) say('good', T('The big lifts get at least 2 minutes of rest.'), ['schoenfeld2016r', 'grgic2018r']);
  const quick = st.ex.filter(o => o.a && o.a.score != null && !COMPOUND.has(o.a.pattern) && (o.x.rest || state.settings.rest) < 60);
  if (quick.length) say('tip', T('Rest under a minute on {list}. Rests over 60 seconds gave slightly more growth; if you keep them short, add a set.', { list: list(quick.map(o => `${esc(o.e.name)} (${fmtRest(o.x.rest || state.settings.rest)})`)) }), ['singer2024']);
  // session length
  topic(T('Workout length'), T('Effort tends to drop late in very long sessions.'));
  const long = st.tpls.map(t => [t, estMinutes(t)]).filter(([, min]) => min > 75);
  for (const [t, min] of long) say('tip', T('{name} takes about {n} minutes. Supersets save time: pair exercises that share no muscles, not even as helpers (a leg exercise with an arm exercise, or a chest press with a row). Pairs that work the same muscles cost reps. Keep heavy barbell lifts out of pairs.', { name: esc(t.name), n: min }), ['zhang2025', 'iversen2021']);
  if (!long.length && st.tpls.length) say('good', T('Each day takes about {n} minutes or less.', { n: Math.max(...st.tpls.map(estMinutes)) }));
  // balance
  topic(T('Push and pull balance'), T('Similar amounts of pushing and pulling keep the shoulders balanced.'));
  const sum_ = ms => ms.reduce((a, m) => a + (st.sets[m] || 0), 0);
  const push = sum_(['chest', 'frontdelts', 'triceps']), pull = sum_(['lats', 'upperback', 'reardelts', 'biceps']);
  if (push && pull) { const r = push / pull; const v = { push: trimNum(push, 0), pull: trimNum(pull, 0) }; if (r > 1.5 || r < 0.67) say('tip', T('Pushing and pulling are uneven: about {push} pushing sets for {pull} pulling sets a week. Closer to 1:1 is a common target.', v)); else say('good', T('Pushing and pulling are balanced: {push} and {pull} sets a week.', v)); }
  return { st, topics };
}
// split can be a plan not used yet ({ name, days, tpls }); perWeek: how often it's meant to be trained
function planReview(split, perWeek = guessPerWeek(split)) {
  openSheet({
    full: true,
    render: () => {
      const { st, topics } = reviewTopics(split, perWeek);
      // what to show
      const RANK = { fix: 0, tip: 1, good: 2 }, MARK = { fix: 'x', tip: 'info', good: 'check' };
      const shown = topics.filter(t => t.items.length);
      for (const t of shown) { t.items.sort((a, b) => RANK[a.kind] - RANK[b.kind]); t.worst = t.items[0].kind; }
      const count = k => shown.reduce((n, t) => n + t.items.filter(i => i.kind === k).length, 0);
      const STATUS = { fix: T('Needs a fix'), tip: T('Worth a look'), good: T('On track') };
      const item = i => `<li class="${i.kind}">${icon(MARK[i.kind])}<div class="rv-txt"><p>${i.text}</p><p class="rv-src">${i.refs.length ? `<span class="basis study">${icon('flask')}${T('Studies')}</span>${i.refs.map(refLink).join('<span class="dot"> · </span>')}` : `<span class="basis rule">${T('Rule of thumb')}</span>`}</p></div></li>`;
      const tiles = [['fix', T('To fix')], ['tip', T('To consider')], ['good', T('On track')]];
      const trainDays = split.days.filter(d => !isRest(d)).length;
      return `${sheetHead(T('Plan review'))}
      <div class="sheet-body pad review">
        <p class="eyebrow accent">${icon('flask', 'inline')} ${T('Based on the training literature')}</p>
        <h2 class="big-title">${esc(split.name)}</h2>
        <div class="review-week"><span>${T('Sessions a week')}</span><div class="seg sm">${[2, 3, 3.5, 4, 5, 6].map(v => `<button class="${perWeek === v ? 'on' : ''}" data-a="pw" data-v="${v}">${v}</button>`).join('')}</div></div>
        <p class="muted small">${split.days.some(isRest) ? TN(trainDays, 'Worked out from your rotation ({n} training day in a {len}-day cycle).', 'Worked out from your rotation ({n} training days in a {len}-day cycle).', { len: split.days.length }) : T('Worked out from your last four weeks.')} ${T('Change it if you train more or less often.')}</p>
        <div class="rv-sum">${tiles.map(([k, l]) => `<div class="rv-tile ${k}">${icon(MARK[k])}<b>${count(k)}</b><span>${l}</span></div>`).join('')}</div>
        <div class="rv-key"><p class="rv-key-h">${T('How to read this')}</p>
          <p><span class="basis study">${icon('flask')}${T('Studies')}</span><span>${T('Tested in research. Tap a source to read the study.')}</span></p>
          <p><span class="basis rule">${T('Rule of thumb')}</span><span>${T('Common coaching practice or the exercise’s mechanics. Sensible, but not tested directly.')}</span></p></div>
        ${shown.map(t => `<section class="rv-topic">
          <h3 class="rv-h"><span>${esc(t.title)}</span><span class="rv-status ${t.worst}">${icon(MARK[t.worst])}${STATUS[t.worst]}</span></h3>
          <p class="rv-about">${t.about}</p>
          <ul class="review-list">${t.items.map(item).join('')}</ul>${t.after}</section>`).join('')}
        <h3 class="sub-h">${T('Your exercises, rated')}</h3>
        <div class="card list-card">${st.ex.map(o => `<button class="ex-row" data-a="openEx" data-id="${o.e.id}">${thumb(o.e.id, 'sm')}<span class="ex-txt"><b>${esc(o.e.name)}</b><small>${o.a ? esc(T(o.a.title)) : ''}</small></span>${scorePill(o.e.id)}</button>`).join('')}</div>
        <p class="muted small">${T('A higher-rated exercise isn’t automatically better for you: how your joints feel, your equipment, fatigue, the order you do things in and whether you can keep progressing it all matter. The review can’t see those, so treat it as suggestions.')}</p>
      </div>`;
    },
    actions: { pw: (b, def) => { perWeek = +b.dataset.v; refreshSheet(def); } }
  });
}
function templatesSection(split) {
  const inSplit = new Set(split ? split.days : []);
  const rest = state.templates.filter(t => !inSplit.has(t.id));
  if (!rest.length) return '';
  const groups = {};
  for (const t of rest) {
    const sp = state.splits.find(s => s.days.includes(t.id));
    const g = sp ? sp.name : T('Your templates');
    (groups[g] = groups[g] || []).push(t);
  }
  const order = Object.keys(groups).sort((a, b) => (b === T('Your templates')) - (a === T('Your templates')));
  return `<section class="section"><h2 class="section-h">${T('Templates')}</h2>${order.map(g => `<p class="eyebrow">${esc(g)}</p><div class="tpl-grid">${groups[g].map(tplCard).join('')}</div>`).join('')}</section>`;
}
function tplCard(t) {
  const last = tplLastDone(t.id);
  return `<article class="tpl-card"><button class="tpl-main" data-a="tplPreview" data-id="${t.id}"><b>${esc(t.name)}</b><span class="muted">${TN(t.ex.length, '{n} exercise · {when}', '{n} exercises · {when}', { when: last ? relDay(last.start) : T('not done yet') })}</span><span class="tpl-ex">${esc(t.ex.slice(0, 4).map(x => getEx(x.exId).name).join(', '))}${t.ex.length > 4 ? '…' : ''}</span></button>
    <div class="tpl-btns"><button class="btn sm primary" data-a="tplStart" data-id="${t.id}">${icon('play')}${T('Start')}</button><button class="icon-btn" data-a="tplMenu" data-id="${t.id}" aria-label="${T('More for {name}', { name: esc(t.name) })}">${icon('dots')}</button></div></article>`;
}
function programLibrary() {
  if (activeSplit() && !ui.plansOpen) return `<button class="card plans-row" id="plans" data-a="plansOpen">${icon('calendar')}<span><b>${T('Ready-made splits')}</b><small>${TN(PROGRAMS.length, '{n} plan to look through, for any week and any level', '{n} plans to look through, for any week and any level')}</small></span>${icon('right', 'chev')}</button>`;
  return `<section class="section" id="plans"><h2 class="section-h">${T('Ready-made splits')}</h2><p class="muted section-sub">${T('Each one adds its days as templates you can change. Your current split and history stay as they are.')}</p>${planBrowser()}</section>`;
}
/* ----- ready-made plans: a list to narrow down by days and experience, and a page for each before you use it ----- */
const LEVEL_RANK = { new: 0, some: 1, exp: 2 };
const LEVEL_NAME = () => ({ new: T('Good first plan'), some: T('Some experience'), exp: T('Experienced') });
// minutes a session, shortest and longest day
const planMins = new Map();
function planMinutes(p) {
  if (!planMins.has(p.id)) { const m = programDays(p, false).filter(d => !isRest(d)).map(estMinutes); planMins.set(p.id, [Math.min(...m), Math.max(...m)]); }
  return planMins.get(p.id);
}
// open the list of ready-made plans on Train and go to it
function showPlans() {
  ui.plansOpen = true; render();
  const el = $('#plans');
  if (el) el.scrollIntoView({ behavior: calm() ? 'auto' : 'smooth', block: 'start' });
}
const minText = ([a, b]) => a === b ? TN(a, 'about {n} min', 'about {n} min') : T('{a} to {b} min', { a, b });
// what the list shows: starts from the guide's answers when there are some
function planFilter() {
  if (!ui.planF) { const a = state.profile || {}; ui.planF = { days: +a.days || 0, level: a.level || '' }; }
  return ui.planF;
}
// a plan fits a level when it's for that much experience or less
const planFits = (p, f) => (!f.days || (p.week || []).includes(f.days)) && (!f.level || LEVEL_RANK[p.level || 'some'] <= LEVEL_RANK[f.level]);
function planBrowser() {
  const f = planFilter();
  const top = state.profile ? guidePlans(state.profile)[0] : null;
  const list = PROGRAMS.filter(p => planFits(p, f)).sort((a, b) => (b.id === top) - (a.id === top));
  const chip = (k, v, label) => `<button class="chip${f[k] === v ? ' on' : ''}" data-a="planF" data-k="${k}" data-v="${v}" aria-pressed="${f[k] === v}">${label}</button>`;
  return `<div class="plan-filter">
    <div class="pf-row" role="group" aria-labelledby="pfDays"><span class="pf-l" id="pfDays">${T('Days a week')}</span><div class="chips wrap">${chip('days', 0, T('Any'))}${[2, 3, 4, 5, 6].map(n => chip('days', n, String(n))).join('')}</div></div>
    <div class="pf-row" role="group" aria-labelledby="pfLevel"><span class="pf-l" id="pfLevel">${T('Experience')}</span><div class="chips wrap">${chip('level', '', T('Any'))}${[['new', T('Just starting')], ['some', T('Up to two years')], ['exp', T('More than two years')]].map(([v, l]) => chip('level', v, l)).join('')}</div></div>
  </div>
  <p class="muted small pf-count" role="status">${list.length ? TN(list.length, '{n} plan fits', '{n} plans fit') : T('No plan fits both. Try another number of days, or see them all.')}</p>
  ${list.length ? `<div class="prog-grid">${list.map(p => planCard(p, p.id === top)).join('')}</div>` : `<button class="btn" data-a="planF" data-k="all">${T('Show all plans')}</button>`}`;
}
function planCard(p, rec) {
  const inst = state.splits.find(s => s.programId === p.id), active = inst && inst.id === state.activeSplit;
  return `<article class="prog${rec ? ' rec' : ''}"><div>
    <p class="eyebrow">${esc(p.freq)}</p>
    <h3>${esc(p.name)}${rec ? ` <span class="rec-pill">${T('Fits your answers')}</span>` : ''}</h3>
    <p class="muted">${esc(p.short || p.about)}</p>
    <p class="prog-facts"><span class="pill lv-${p.level || 'some'}">${esc(LEVEL_NAME()[p.level || 'some'])}</span><span class="pill">${icon('clock')}${minText(planMinutes(p))}</span>${p.kit === 'home' ? `<span class="pill">${T('At home')}</span>` : p.machine ? `<span class="pill">${T('Machines or free weights')}</span>` : ''}</p>
    <p class="prog-days">${p.days.map(d => `<span>${esc(isRest(d) ? T('Rest') : d[0])}</span>`).join('')}</p></div>
    <div class="prog-btns">${active ? `<span class="pill good">${icon('check')}${T('Your split')}</span>` : ''}<button class="btn sm${active ? '' : ' primary'}" data-a="planOpen" data-id="${p.id}" aria-label="${T('See {name}', { name: esc(p.name) })}">${T('See the plan')}</button></div></article>`;
}
// the training days a week could fall on, Monday first
const WEEK_ON = { 2: [0, 3], 3: [0, 2, 4], 4: [0, 1, 3, 4], 5: [0, 1, 2, 4, 5], 6: [0, 1, 2, 3, 4, 5] };
const MAIN_MUSCLES = ['chest', 'lats', 'upperback', 'quads', 'hamstrings', 'glutes'];
// the page for one plan: who it's for, the week, its days in either version, how it's built and why, then use it.
// opts.onUse(p, version, def) replaces what Use does (the welcome finishes itself too)
function planSheet(id, opts = {}) {
  const p = PROGRAMS.find(x => x.id === id);
  if (!p) return;
  const f = planFilter(), a = state.profile || {};
  // the machine version for someone new, or the version already in use
  let v = !p.machine ? 'free' : opts.version || (splitOfPlan(p, 'machine') && !splitOfPlan(p) ? 'machine' : a.level === 'new' && a.kit !== 'db' ? 'machine' : 'free');
  const n = [f.days, +a.days].find(x => x && (p.week || []).includes(x)) || (p.week || [3])[0];
  const days = () => programDays(p, v === 'machine');
  openSheet({
    full: true, cls: 'plan-sheet', focus: '#planH',
    render: () => {
      const ds = days(), train = ds.filter(d => !isRest(d));
      const st = planStats({ tpls: train }, n);
      const main = MAIN_MUSCLES.filter(m => st.sets[m] > 0);
      const lo = Math.round(Math.min(...main.map(m => st.sets[m]))), hi = Math.round(Math.max(...main.map(m => st.sets[m])));
      const often = Math.min(...main.map(m => st.days[m] || 0));
      const strength = (p.goals || [])[0] === 'strength';
      const mins = train.map(estMinutes);
      const inUse = splitOfPlan(p, v), active = inUse && inUse.id === state.activeSplit;
      const wk = new Date(2024, 0, 1); // a Monday
      const week = ds.some(isRest) ? '' : `<h3 class="sub-h">${TN(n, 'A week on {n} day could look like this', 'A week on {n} days could look like this')}</h3>
        <ol class="plan-week">${Array.from({ length: 7 }, (_, i) => { const on = WEEK_ON[n] && WEEK_ON[n].indexOf(i); const d = new Date(wk); d.setDate(d.getDate() + i);
          return `<li class="${on >= 0 ? 'on' : ''}"><b>${esc(dfmt(d.getTime(), { weekday: 'short' }))}</b><span>${on >= 0 ? esc(train[on % train.length].name) : T('Rest')}</span></li>`; }).join('')}</ol>`;
      const why = [
        [T('{lo} to {hi} hard sets a week for each main muscle: enough to keep growing, with time to recover.', { lo, hi }), ['schoenfeld2017', 'pelland2026']],
        often >= 1.5 ? [`${TN(Math.floor(often), 'Each main muscle is trained {n} time a week or more.', 'Each main muscle is trained {n} times a week or more.')} ${T('That spreads the weekly sets out, so no session has to do them all, and helps strength a little.')}`, ['schoenfeld2019f', 'pelland2026']] : [T('Each muscle is trained once a week. That works when the weekly sets are there; spreading them over two days keeps sessions shorter and helps strength a little.'), ['schoenfeld2019f', 'pelland2026']],
        [T('Working sets stop 1 to 2 reps short of failure, small exercises 0 to 1: close enough to grow well without wearing you down.'), ['robinson2024', 'refalo2023', 'refalo2024']],
        strength ? [T('3 to 5 reps on the main lifts, because heavy sets build the most strength, and more reps on the rest for size.'), ['lopez2021']] : [T('6 to 12 reps on the big lifts and 10 to 20 on small ones: muscle grows about as well anywhere in that range when sets are hard.'), ['lopez2021']],
        [T('2 to 3 minutes of rest on the big lifts and 60 to 90 seconds on small ones, so each set can be a good one.'), ['schoenfeld2016r', 'grgic2018r', 'singer2024']]
      ];
      return `${sheetHead(esc(p.name))}
      <div class="sheet-body pad plan-d">
        <p class="eyebrow">${esc(p.freq)} · ${esc(LEVEL_NAME()[p.level || 'some'])}</p>
        <h2 class="big-title" id="planH" tabindex="-1">${esc(p.name)}</h2>
        <p class="plan-lead">${esc(p.short || '')}</p>
        <p class="muted">${esc(p.about)}</p>
        ${p.machine ? `<div class="plan-ver"><p class="pv-l" id="pvL">${T('Version')}</p><div class="seg" role="group" aria-labelledby="pvL">${[['free', T('Free weights')], ['machine', T('Machines')]].map(([k, l]) => `<button class="${v === k ? 'on' : ''}" data-a="ver" data-v="${k}" aria-pressed="${v === k}">${l}</button>`).join('')}</div>
          <p class="muted small">${v === 'machine' ? T('Machines and cables in place of barbell, dumbbell and pull-up lifts, so you can learn each movement and push hard safely. Muscle grows about as well either way ({ref}). Move to free weights in one tap from your split when you’re ready.', { ref: refLink('haugen2023') }) : T('Barbells, dumbbells and pull-ups for the big lifts. New to lifting? The machine version is easier to learn and builds muscle about as well ({ref}).', { ref: refLink('haugen2023') })}</p></div>` : ''}
        <div class="tiles plan-tiles"><div class="tile"><span>${T('Days a week')}</span><b>${esc(p.week ? daysText(p.week) : '')}</b></div><div class="tile"><span>${T('A session')}</span><b>${esc(minText([Math.min(...mins), Math.max(...mins)]))}</b></div><div class="tile"><span>${T('Sets per muscle a week')}</span><b>${lo === hi ? lo : `${lo}–${hi}`}</b></div></div>
        ${week}
        <h3 class="sub-h">${TN(train.length, 'The {n} day', 'The {n} days')}</h3>
        ${train.map(t => `<section class="plan-day"><h4>${esc(t.name)}<small>${TN(estMinutes(t), 'about {n} min', 'about {n} min')}</small></h4><ol class="ex-preview">${t.ex.map(x => `<li><span>${thumb(x.exId, 'sm')}<span class="exn"><b>${esc(getEx(x.exId).name)}</b><small>${esc(scheme(x.sets))}${x.free ? ` · ${T('instead of {name}', { name: esc(getEx(x.free).name) })}` : ''}</small></span></span></li>`).join('')}</ol></section>`).join('')}
        <h3 class="sub-h">${T('How it’s built')}</h3>
        <ul class="review-list plan-why">${why.map(([text, refs]) => `<li class="good">${icon('check')}<div class="rv-txt"><p>${text}</p><p class="rv-src"><span class="basis study">${icon('flask')}${T('Studies')}</span>${refs.map(refLink).join('<span class="dot"> · </span>')}</p></div></li>`).join('')}</ul>
        <button class="btn ghost wide" data-a="review">${icon('flask')}${T('Full review against the research')}</button>
        <div class="row-btns plan-use">${active ? `<span class="pill good">${icon('check')}${T('This is your split')}</span>` : `<button class="btn primary big" data-a="use">${inUse ? T('Switch to this plan') : T('Use this plan')}</button>`}</div>
      </div>`;
    },
    actions: {
      ver: (b, def) => { v = b.dataset.v; refreshSheet(def); },
      review: () => { const ds = days(); planReview({ name: p.name, days: ds.map(d => isRest(d) ? d : d.id), tpls: ds.filter(d => !isRest(d)) }, ds.some(isRest) ? Math.round(ds.filter(d => !isRest(d)).length * 7 / ds.length * 10) / 10 : n); },
      use: (b, def) => (opts.onUse || usePlan)(p, v, def)
    }
  });
}
// makes a plan your split: the one you have in that version, or a new one
function usePlan(p, version, def) {
  const have = splitOfPlan(p, version);
  if (have) state.activeSplit = have.id; else installProgram(p, true, false, version);
  save();
  if (def) closeSheet(def);
  render(); window.scrollTo({ top: 0, behavior: calm() ? 'auto' : 'smooth' });
  toast(T('{name} is now your split.', { name: p.name }));
}
// moving a split between machines and free weights, after saying what changes
function splitVersionSheet(sp) {
  const p = PROGRAMS.find(x => x.id === sp.programId);
  if (!p || !p.machine) return;
  const to = sp.version === 'machine' ? 'free' : 'machine';
  const pairs = [];
  for (const id of new Set(sp.days.filter(d => !isRest(d)))) {
    const t = tplById(id); if (!t) continue;
    const used = new Set(t.ex.map(x => x.exId));
    for (const x of t.ex) {
      const other = to === 'free' ? x.free : !x.free && (MACHINE_SWAPS.get(x.exId) || []).find(c => !used.has(c));
      if (other) { if (to === 'machine') used.add(other); const k = `${getEx(x.exId).name} → ${getEx(other).name}`; if (!pairs.includes(k)) pairs.push(k); }
    }
  }
  confirmSheet({
    title: to === 'free' ? T('Move to free weights?') : T('Switch to machines?'),
    text: !pairs.length ? T('Nothing in {name} has another version to switch to.', { name: esc(sp.name) }) : to === 'free' ? T('The machines in {name} go back to their free-weight lifts. Sets, reps and rest stay, and the history of every exercise is kept.', { name: esc(sp.name) }) : T('The barbell, dumbbell and pull-up lifts in {name} become machines. Sets, reps and rest stay, and the history of every exercise is kept.', { name: esc(sp.name) }),
    extra: pairs.length ? `<ul class="swap-list">${pairs.map(k => `<li>${esc(k)}</li>`).join('')}</ul><p class="muted small">${T('You can switch back the same way.')}</p>` : '',
    ok: to === 'free' ? T('Move to free weights') : T('Switch to machines'),
    onOk: () => { if (!pairs.length) return; setSplitVersion(sp, to); save(); render(); toast(to === 'free' ? T('{name} now uses free weights.', { name: sp.name }) : T('{name} now uses machines.', { name: sp.name })); }
  });
}
function tplPreviewSheet(tplId, splitId, day) {
  openSheet({
    cls: 'wide',
    render: () => {
      const t = tplById(tplId);
      if (!t) return `<div class="sheet-body pad">${T('This template was deleted.')}</div>`;
      const sp = splitId ? splitById(splitId) : null;
      const n = tplTimesDone(t.id);
      return `${sheetHead(esc(t.name), `<button class="btn sm" data-a="edit">${icon('edit')}${T('Edit')}</button>`)}
      <div class="sheet-body pad">
        <p class="eyebrow">${sp ? TN(n, '{split} · Day {day} · done {n} time', '{split} · Day {day} · done {n} times', { split: esc(sp.name), day: day + 1 }) : TN(n, 'Template · done {n} time', 'Template · done {n} times')}</p>
        ${t.note ? `<p class="note-text">${esc(t.note)}</p>` : ''}
        <ol class="ex-preview big">${t.ex.map(x => {
          const lp = lastPerf(x.exId, Date.now());
          return `<li><span>${thumb(x.exId, 'sm')}<span><b>${esc(getEx(x.exId).name)}</b><small>${T('{scheme} · rest {time}', { scheme: esc(scheme(x.sets)), time: fmtRest(x.rest || state.settings.rest) })}</small></span></span><span class="muted">${lp ? T('last {set}', { set: esc(lp.x.sets.filter(s => s.done && s.t !== 'W').slice(0, 1).map(s => fmtSet(lp.x, s)).join('')) }) : ''}</span></li>`;
        }).join('')}</ol>
        <div class="row-btns">${sp && sp.pos !== day ? `<button class="btn" data-a="makeNext">${T('Make this next')}</button>` : ''}<button class="btn primary big" data-a="start">${icon('play')}${T('Start {name}', { name: esc(t.name) })}</button></div>
      </div>`;
    },
    actions: {
      start: (b, def) => { closeSheet(def); startFromTemplate(tplId, splitId, day); },
      edit: (b, def) => { closeSheet(def); templateEditor(tplId); },
      makeNext: (b, def) => { const sp = splitById(splitId); sp.pos = day; save(); closeSheet(def); render(); }
    }
  });
}
/* ============================== Starting & finishing ============================== */

const A = () => state.active;
function wexFromTemplate(tx) {
  const prefs = state.exPrefs[tx.exId] || {}, def = getEx(tx.exId);
  const uni = hasReps(def.k) && !!(tx.uni ?? prefs.uni ?? def.uni);
  const sets = tx.sets.map(s => {
    const c = { t: s.t, tr: s.tr || '', trir: s.trir ?? null, done: false };
    if (s.side) c.side = s.side;
    if (s.tw != null) c.tw = s.tw;
    return c;
  });
  return {
    id: uid(), exId: tx.exId, rest: tx.rest || prefs.rest || state.settings.rest,
    uni, ss: tx.ss || null, note: '',
    sets: sidesFor(sets, uni, tx.uni ?? sets.every(s => s.side)).map(s => ({ ...s, id: uid() }))
  };
}
function wexFresh(exId) {
  const prefs = state.exPrefs[exId] || {}, def = getEx(exId);
  const lp = lastPerf(exId, Date.now());
  let sets = lp ? lp.x.sets.filter(s => s.done).map(s => s.side ? { t: s.t, side: s.side, pair: s.pair, done: false } : { t: s.t, done: false }) : [];
  if (!sets.length) sets = [0, 1, 2].map(() => ({ t: 'N', done: false }));
  const uni = hasReps(def.k) && !!(prefs.uni ?? def.uni);
  return { id: uid(), exId, rest: prefs.rest || state.settings.rest, uni, ss: null, note: '', sets: sidesFor(sets, uni, !!(lp && lp.x.uni)).map(s => ({ ...s, id: uid() })) };
}
// the pad, pickers and open editors belong to one workout
function resetWoUI() { ui.kp = null; ui.effOpen = null; ui.effSid = null; ui.delMode = null; ui.noteOpen = null; ui.setupOpen = null; }
function beginWorkout(w) {
  const go2 = () => {
    state.active = w;
    state.rest = null;
    ui.woHidden = false;
    resetWoUI();
    save(true);
    closeAllSheets();
    render();
    renderWorkout(true);
    wake(true);
    if (state.workouts.some(o => o.demo) && !mine(state.workouts).length) toast(T('Last time’s weights are from the sample workouts.'), { label: T('Remove samples'), fn: () => { dropSamples(); render(); renderWorkout(); } });
  };
  if (state.active) {
    confirmSheet({
      title: T('A workout is already open'),
      text: T('Finish or discard <b>{name}</b> before starting another. Discarding deletes the sets you logged in it.', { name: esc(state.active.name) }),
      ok: T('Discard it and start'), danger: true, cancel: T('Keep it'), onOk: () => { setTimeout(go2, 50); }
    });
  } else go2();
}
function startFromTemplate(tplId, splitId, day) {
  const t = tplById(tplId);
  if (!t) return;
  const at = splitId ? { splitId, day: day ?? null } : splitSpot(t.id);
  const w = { id: uid(), name: t.name, start: Date.now(), end: null, tplId: t.id, ...at, note: '', ex: t.ex.map(wexFromTemplate), cur: 0 };
  w.plan0 = planOf(w, true);
  beginWorkout(w);
}
// the day of your split a template stands for: the one up next if it's that, else the first one after it. Starting it
// from anywhere (your last session, History, the list of templates) moves the split on like its own Start button
function splitSpot(tplId) {
  const sp = activeSplit(), n = sp ? sp.days.length : 0;
  if (!tplId || !n || !sp.days.includes(tplId)) return { splitId: null, day: null };
  const from = splitToday(sp).idx;
  for (let k = 0; k < n; k++) if (sp.days[(from + k) % n] === tplId) return { splitId: sp.id, day: (from + k) % n };
  return { splitId: null, day: null };
}
// your most recent workout (not a sample one)
const lastOwn = () => mine(state.workouts).slice(-1)[0] || null;
// Train: your last session, one tap to do it again and build on it
function repeatLastCard(inHero) {
  const w = lastOwn();
  if (!w || state.active) return '';
  return `<button class="${inHero ? 'in-hero' : 'card'} repeat-last" data-a="repeatLast" aria-label="${esc(T('Start your last session again: {name}', { name: w.name }))}">${icon('repeat')}<span><small class="eyebrow">${T('Your last session')}</small><b>${esc(w.name)}</b><small>${TN(w.ex.length, '{when} · {n} exercise · last time’s weights to start', '{when} · {n} exercises · last time’s weights to start', { when: esc(relDay(w.start)) })}</small></span><span class="pill-btn">${icon('play')}${T('Start')}</span></button>`;
}
/* ----- your last session did more than its template (an exercise added or swapped in, more sets, another order):
   Train suggests taking that into the template. What it didn't do (an exercise skipped, fewer sets) is never taken
   out: that's often just a short day. Not shown again for that session once answered. ----- */
const workSets = sets => liftSets(sets).filter(s => s.t !== 'W').length;
function tplSuggestion() { return state.active ? null : tplMore(lastOwn()); }
// what one workout did more than its template, and the template with that taken in
function tplMore(w) {
  if (keepMode() === 'never' || !w || !w.tplId || state.flags.tplSugSkip === w.id) return null;
  const t = tplById(w.tplId);
  if (!t || !t.ex.length) return null;
  const used = new Set(), pairs = w.ex.map(x => { const i = t.ex.findIndex((e, k) => !used.has(k) && e.exId === x.exId); if (i >= 0) used.add(i); return [x, i]; });
  const items = [];
  for (const [x, i] of pairs) {
    if (i < 0) items.push(T('Added {name}', { name: getEx(x.exId).name }));
    else if (workSets(x.sets) > workSets(t.ex[i].sets)) items.push(TN(workSets(x.sets), '{name}: {was} → {n} set', '{name}: {was} → {n} sets', { name: getEx(x.exId).name, was: workSets(t.ex[i].sets) }));
  }
  const idx = pairs.map(p => p[1]).filter(i => i >= 0);
  if (idx.some((v, k) => k && v < idx[k - 1])) items.push(T('New order'));
  if (!items.length) return null;
  // a working set more, like the template's last one (a left and right pair when one side at a time)
  const more = (e, n) => {
    const c = clone(e), pair = c.sets.length > 1 && c.sets[c.sets.length - 1].side && c.sets[c.sets.length - 2].side ? c.sets.slice(-2) : c.sets.slice(-1);
    for (let k = workSets(c.sets); k < n; k++) c.sets.push(...pair.map(o => ({ ...clone(o), t: o.t === 'W' ? 'N' : o.t })));
    return c;
  };
  // the session's exercises in its order, then each one it skipped back after the one it came after in the template
  const seq = pairs.map(([x, i]) => ({ i, e: i < 0 ? (o => { for (const st of o.sets) delete st.tw; return o; })(tplExOf(x, null)) : more(t.ex[i], workSets(x.sets)) }));
  t.ex.forEach((e, i) => {
    if (used.has(i)) return;
    let at = 0;
    for (let k = i - 1; k >= 0; k--) { const p = seq.findIndex(o => o.i === k); if (p >= 0) { at = p + 1; break; } }
    seq.splice(at, 0, { i, e: clone(e) });
  });
  const next = seq.map(o => o.e);
  tidySupersets(next);
  return { w, t, items, next };
}
function tplSugCard() {
  const sg = tplSuggestion();
  if (!sg) return '';
  return `<section class="card tpl-sug"><p class="eyebrow accent">${icon('edit')}${T('Suggestion')}</p><h3>${T('Update “{name}” to match your last session?', { name: esc(sg.t.name) })}</h3>
    <ul>${sg.items.slice(0, sg.items.length > 5 ? 4 : 5).map(i => `<li>${esc(i)}</li>`).join('')}${sg.items.length > 5 ? `<li class="muted">${T('+{n} more', { n: sg.items.length - 4 })}</li>` : ''}</ul>
    <p class="muted small">${T('Exercises you skipped stay in it.')}</p>
    <div class="row-btns left"><button class="btn sm primary" data-a="sugApply">${T('Update template')}</button><button class="btn sm ghost" data-a="sugSkip">${T('Not now')}</button></div></section>`;
}
function startEmpty() {
  const h = new Date().getHours();
  const name = h < 11 ? T('Morning workout') : h < 17 ? T('Afternoon workout') : T('Evening workout');
  beginWorkout({ id: uid(), name, start: Date.now(), end: null, tplId: null, splitId: null, day: null, note: '', ex: [], cur: 0 });
}
// a workout again, exactly as it was: the same exercises in the same order, the same sets, with the weights, reps,
// times and effort filled in to build on
function copyOfWorkout(src) {
  const tplId = src.tplId && tplById(src.tplId) ? src.tplId : null;
  const w = { id: uid(), name: src.name, start: Date.now(), end: null, tplId, ...splitSpot(tplId), note: '', cur: 0,
    ex: src.ex.map(x => ({ id: uid(), exId: x.exId, rest: x.rest, uni: x.uni, ss: x.ss, note: x.note || '', sets: x.sets.map(s => {
      const c = { id: uid(), t: s.t, tr: s.tr || '', trir: s.trir ?? null, done: false };
      for (const f of ['side', 'pair', 'w', 'r', 'sec', 'dist', 'rir', 'tw']) if (s[f] != null) c[f] = s[f];
      return c;
    }) })) };
  if (w.tplId) w.plan0 = planOf(w, false);
  return w;
}
function repeatWorkout(src) { if (src) beginWorkout(copyOfWorkout(src)); }
function editWorkout(id) {
  const src = state.workouts.find(w => w.id === id);
  if (!src) return;
  if (state.active) { toast(T('Finish your open workout first.')); return; }
  const w = clone(src);
  w.mode = 'edit'; w.editOf = id; w.cur = 0;
  state.active = w;
  ui.woHidden = false;
  resetWoUI();
  save(true);
  closeAllSheets();
  render();
  renderWorkout(true);
}
function logPastWorkout() {
  if (state.active) { toast(T('Finish your open workout first.')); return; }
  const start = dayStart(Date.now() - DAY) + 18 * 3600e3;
  state.active = { id: uid(), name: T('Logged workout'), start, end: start + 3600e3, tplId: null, splitId: null, day: null, note: '', ex: [], cur: 0, mode: 'edit', editOf: null };
  ui.woHidden = false;
  resetWoUI();
  save(true);
  render();
  renderWorkout(true);
  setTimeout(() => dateSheet(), 500);
}
function cleanForSave(w) {
  // a left + right pair is one set: kept once both sides are checked (the finish prompt says so)
  for (const x of w.ex) x.sets = x.sets.filter(s => { const m = s.done && partnerOf(x, s); return s.done && (!m || m.done); });
  w.ex = w.ex.filter(x => x.sets.length);
  delete w.cur; delete w.mode; delete w.editOf; delete w.plan0;
  for (const x of w.ex) { delete x.swapOf; for (const s of x.sets) { delete s.prs; delete s.lr; } }
  return w;
}
function finishPrompt() {
  const w = A();
  // counted like everywhere else (a left + right pair is one set), warm-ups included here
  const all = w.ex.flatMap(x => liftSets(x.sets).map(s => [x, s]));
  const total = all.length, done = all.filter(([x, s]) => { const m = partnerOf(x, s); return s.done && (!m || m.done); }).length;
  const half = all.filter(([x, s]) => { const m = partnerOf(x, s); return m && s.done !== m.done; }).length;
  const editing = w.mode === 'edit';
  if (!done) {
    confirmSheet({
      title: editing ? T('No sets are checked') : T('Nothing logged yet'),
      text: editing ? T('Check the sets you did, or this workout will be deleted when you save.') : T('Check off at least one set, or discard this workout.'),
      ok: editing ? T('Delete workout') : T('Discard workout'), danger: true, cancel: T('Keep going'),
      onOk: () => { if (editing && w.editOf) { state.workouts = state.workouts.filter(o => o.id !== w.editOf); recalcPRs(); } discardActive(); }
    });
    return;
  }
  // he's on the end screen: the 3D body gets ready while you confirm
  if (!editing && b3Can()) b3Load();
  // what was changed since it started, to keep in its template (Settings → Changes you make in a workout)
  const mode = keepMode(), ch = mode !== 'never' ? tplChanges(w) : null;
  confirmSheet({
    title: editing ? T('Save changes?') : T('Finish {name}?', { name: w.name }),
    text: `${TN(total, '{done} of {n} set checked.', '{done} of {n} sets checked.', { done })}${done < total ? ' ' + T('Unchecked sets are left out.') : ''}${half ? ' ' + TN(half, 'One set has only one side checked: check the other side to keep it.', '{n} sets have only one side checked: check the other side to keep them.') : ''}`,
    extra: ch ? changesHTML(ch, mode) : '',
    actions: { keepTog: b => { const on = !b.classList.contains('on'); b.classList.toggle('on', on); b.setAttribute('aria-checked', on); } },
    ok: editing ? T('Save') : T('Finish workout'), cancel: T('Keep going'),
    onOk: def => {
      const box = $('[data-f="keepTpl"]', def.el), keep = !!ch && (mode === 'always' || !!(box && box.classList.contains('on')));
      setTimeout(() => finishWorkout(keep, !!ch && !keep), 30);
    }
  });
}
// the sample workouts, taken out (returns them, to put back)
function dropSamples() {
  const out = state.workouts.filter(w => w.demo);
  if (!out.length) return out;
  state.workouts = mine(state.workouts);
  recalcPRs(); save(true);
  return out;
}
function finishWorkout(keep, declined) {
  const w = A();
  if (!w) return;
  const editing = w.mode === 'edit', editOf = w.editOf;
  // the first workout of your own: the samples have done their job, so its records and numbers are only yours
  const samples = editing ? [] : dropSamples();
  // the changes for the template are worked out before unchecked sets and skipped exercises are left out
  const ch = keep ? tplChanges(w) : null;
  if (!editing) w.end = Date.now();
  cleanForSave(w);
  if (editing && editOf) state.workouts = state.workouts.filter(o => o.id !== editOf);
  state.workouts.push(w);
  state.workouts.sort((a, b) => a.start - b.start);
  // a new workout at the end only needs its own records; an edit or a past workout can change later ones
  if (!editing && state.workouts[state.workouts.length - 1] === w) w.prs = workoutPRs(w); else recalcPRs();
  if (!editing && w.splitId) {
    const sp = splitById(w.splitId);
    if (sp && w.day != null && sp.days[w.day] === w.tplId) sp.pos = (w.day + 1) % Math.max(1, sp.days.length);
  }
  if (declined) state.flags.tplSugSkip = w.id;
  state.active = null;
  state.rest = null;
  resetWoUI();
  save(true);
  wake(false);
  prAllHide();
  toastHide();
  const over = canMove() && !calm();
  if (!over) { render(); renderWorkout(); }
  renderRest();
  // kept: the end screen doesn't offer to update the template again; said no: Train doesn't suggest it later
  if (ch) ui.keptTpl = w.id;
  finishScreen(w.id, editing ? 'edit' : 'new');
  if (over) setTimeout(() => { if (A()) return; ui.woQuiet = true; render(); renderWorkout(); ui.woQuiet = false; }, 420);
  if (ch) keepTplChanges(ch);
  else if (samples.length) toast(T('Sample workouts cleared. From here on it’s all yours.'));
  keepCopy();
}
function discardActive() {
  state.active = null;
  state.rest = null;
  prAllHide();
  resetWoUI();
  ui.woHidden = false;
  save(true);
  wake(false);
  renderWorkout();
  renderRest();
  render();
}
// record names are saved in English (old logs have them that way too); shown in the chosen language
const recKind = k => ({ 'Est. 1RM': T('Est. 1RM'), Heaviest: T('Heaviest'), 'Most reps': T('Most reps'), Longest: T('Longest'), Farthest: T('Farthest') })[k] || k;
/* ============================== Celebrations: confetti, a fanfare, a stronger tap ============================== */

// confetti on one canvas over everything, thrown from a point on the screen; none with Reduce Motion
// in your colours (Settings → Colours): the record gold, or the accent, done and side colours with a few more
const fxColors = kind => {
  if (styleNow() === 'y2k') { const tk = tokens('y2k', userPal('y2k'), 'dark'); return [tk['--cyan'], tk['--magenta'], tk['--cobalt'], tk['--ink'], tk['--ink-2']]; }
  const g = colorOf('gold');
  return kind === 'gold' ? [g, mixHex(g, '#FFFFFF', 0.45), mixHex(g, '#FF3B00', 0.35), mixHex(g, '#FFFFFF', 0.8), '#FFFFFF']
    : [colorOf('accent'), colorOf('good'), g, '#FF375F', colorOf('right'), '#64D2FF', '#FFFFFF'];
};
let fxCv = null, fxBits = [], fxRaf = 0, fxLast = 0, fxEnd = 0, fxFrames = 0;
function fxGo() {
  if (!fxCv) { fxCv = document.createElement('canvas'); fxCv.id = 'fx'; fxCv.setAttribute('aria-hidden', 'true'); document.body.append(fxCv); }
  fxEnd = Math.max(fxEnd, performance.now() + 4000); fxFrames = 0;
  if (!fxRaf) { fxLast = performance.now(); fxRaf = requestAnimationFrame(fxTick); }
}
function confetti(x, y, { n = 120, colors = fxColors('party'), angle = -Math.PI / 2, spread = Math.PI * 2, power = 1 } = {}) {
  if (calm() || !window.requestAnimationFrame) return;
  for (let i = 0; i < n; i++) {
    const a = angle + (Math.random() - 0.5) * spread, v = (4 + Math.random() * 9) * power;
    fxBits.push({ x, y, vx: Math.cos(a) * v, vy: Math.sin(a) * v, r: Math.random() * 6.3, vr: (Math.random() - 0.5) * 0.35, w: 5 + Math.random() * 6, h: 3 + Math.random() * 4, c: colors[i % colors.length], s: i % 4, t: 0, life: 90 + Math.random() * 70, f: Math.random() * 6.3 });
  }
  fxGo();
}
// a firework over `box` (a rectangle on the screen): a rocket from its bottom edge that bursts near the top, to one
// side (-1 left, 1 right) or anywhere across it
function firework(box, colors = fxColors('party'), side = 0) {
  if (calm() || !window.requestAnimationFrame) return;
  const fx = side ? 0.5 + side * (0.24 + Math.random() * 0.16) : 0.16 + Math.random() * 0.68;
  const x = box.left + box.width * fx, y0 = box.top + box.height, top = box.top + box.height * (0.08 + Math.random() * 0.16);
  // just fast enough to reach `top` under the rocket's own gravity
  fxBits.push({ k: 'r', x, y: y0, vx: (Math.random() - 0.5) * 1.4, vy: -Math.sqrt(2 * 0.3 * (y0 - top)), t: 0, life: 240, c: '#FFFFFF', cols: colors });
  fxGo();
}
// a rocket at the top of its climb: two shells of glowing sparks in one or two of its colours, a few of them white
function fwBurst(b, out) {
  const pick = () => b.cols[Math.floor(Math.random() * b.cols.length)], c1 = pick(), c2 = pick(), n = 72;
  for (let i = 0; i < n; i++) {
    const a = (i / n) * Math.PI * 2 + Math.random() * 0.12, v = (i % 2 ? 4.4 : 3.2) + Math.random() * 0.5;
    out.push({ k: 's', x: b.x, y: b.y, vx: Math.cos(a) * v, vy: Math.sin(a) * v, t: 0, life: 60 + Math.random() * 35, c: i % 7 === 0 ? '#FFFFFF' : i % 2 ? c1 : c2 });
  }
}
// one frame: each piece slows in the air, falls, sways and flips; the canvas is cleared once the last one is gone,
// after 4 seconds (or 400 frames, whatever the clock says) at most, or straight away when the page was put away mid-burst.
// Rockets climb and burst; sparks glow (their light adds up where they cross), trail a little and twinkle as they fade
function fxTick(now) {
  if (now > fxEnd || now - fxLast > 1000 || ++fxFrames > 400) fxBits = [];
  const dpr = Math.min(2, window.devicePixelRatio || 1), W = innerWidth, H = innerHeight;
  if (fxCv.width !== Math.round(W * dpr) || fxCv.height !== Math.round(H * dpr)) { fxCv.width = Math.round(W * dpr); fxCv.height = Math.round(H * dpr); }
  const g = fxCv.getContext('2d'), k = Math.min(3, Math.max(0.2, (now - fxLast) / 16.7)), born = [];
  fxLast = now;
  g.setTransform(dpr, 0, 0, dpr, 0, 0);
  g.clearRect(0, 0, W, H);
  fxBits = fxBits.filter(b => b.t < b.life && b.y < H + 30);
  for (const b of fxBits) {
    if (b.k) {
      const rocket = b.k === 'r', drag = rocket ? 1 : Math.pow(0.955, k);
      b.t += k; b.vx *= drag; b.vy = b.vy * drag + (rocket ? 0.3 : 0.05) * k;
      b.x += b.vx * k; b.y += b.vy * k;
      if (rocket && b.vy >= 0) { fwBurst(b, born); b.t = b.life; continue; }
      // a climbing rocket sheds embers that drift and die quickly
      if (rocket && Math.random() < 0.8 * k) born.push({ k: 's', x: b.x, y: b.y, vx: (Math.random() - 0.5) * 1.2, vy: Math.random() * 1.2, t: 0, life: 14 + Math.random() * 14, c: Math.random() < 0.5 ? '#FFFFFF' : b.cols[0] });
      const fade = rocket ? 1 : Math.pow(Math.max(0, 1 - b.t / b.life), 0.7), tw = !rocket && b.t > b.life * 0.5 && Math.random() < 0.3 ? 0.25 : 1;
      g.save(); g.globalCompositeOperation = 'lighter'; g.strokeStyle = g.fillStyle = b.c; g.lineCap = 'round';
      g.globalAlpha = fade * tw; g.lineWidth = rocket ? 2.2 : 2;
      g.beginPath(); g.moveTo(b.x - b.vx * (rocket ? 0.9 : 2.6), b.y - b.vy * (rocket ? 0.9 : 2.6)); g.lineTo(b.x, b.y); g.stroke();
      g.globalAlpha = fade * tw * (rocket ? 0.4 : 0.22); g.beginPath(); g.arc(b.x, b.y, rocket ? 6 : 4.5, 0, 6.283); g.fill();
      g.restore();
      continue;
    }
    const drag = Math.pow(0.97, k);
    b.t += k; b.vx *= drag; b.vy = b.vy * drag + 0.28 * k; b.f += 0.12 * k;
    b.x += (b.vx + Math.sin(b.f) * 0.8) * k; b.y += b.vy * k; b.r += b.vr * k;
    g.save(); g.translate(b.x, b.y); g.rotate(b.r); g.scale(1, Math.cos(b.f * 1.4));
    g.globalAlpha = Math.min(1, (b.life - b.t) / 25);
    g.fillStyle = b.c;
    if (b.s === 0) { g.beginPath(); g.arc(0, 0, b.h * 0.7, 0, 6.283); g.fill(); }
    else if (b.s === 1) { g.beginPath(); g.moveTo(0, -b.w * 0.6); g.lineTo(b.w * 0.55, b.w * 0.45); g.lineTo(-b.w * 0.55, b.w * 0.45); g.fill(); }
    else g.fillRect(-b.w / 2, -b.h / 2, b.w, b.h);
    g.restore();
  }
  if (born.length) fxBits.push(...born);
  fxRaf = fxBits.length ? requestAnimationFrame(fxTick) : 0;
  if (!fxRaf) g.clearRect(0, 0, W, H);
}
// a short rising fanfare (with Settings → Sound): a bigger one for a finished workout than for a record
function fanfare(big) {
  if (!state.settings.sound) return;
  unlockAudio();
  if (!actx) return;
  try {
    const t0 = actx.currentTime + 0.02, notes = big ? [523.25, 659.25, 783.99, 1046.5, 1318.5] : [659.25, 830.61, 987.77, 1318.5];
    notes.forEach((f, i) => {
      const last = i === notes.length - 1, at = t0 + i * (big ? 0.1 : 0.075), len = last ? 0.9 : 0.18;
      for (const [type, mul, vol] of [['triangle', 1, 0.22], ['sine', 2, 0.06]]) {
        const o = actx.createOscillator(), g = actx.createGain();
        o.type = type; o.frequency.value = f * mul;
        g.gain.setValueAtTime(0.0001, at);
        g.gain.exponentialRampToValueAtTime(vol, at + 0.012);
        g.gain.exponentialRampToValueAtTime(0.0001, at + len);
        o.connect(g).connect(actx.destination);
        o.start(at); o.stop(at + len + 0.05);
      }
    });
  } catch (e) { /* audio unavailable */ }
}
// a stronger pattern of taps than a checked set's, for a record or a finished workout
function hapticBurst() {
  if (navigator.vibrate) { try { navigator.vibrate([16, 50, 24, 50, 40]); } catch (e) { /* no vibration */ } return; }
  haptic(); setTimeout(haptic, 120); setTimeout(haptic, 240);
}

/* ============================== Records: what each one beat ============================== */

const GAIN_METRIC = { 'Est. 1RM': 'e1rm', Heaviest: 'top', 'Most reps': 'reps', Longest: 'sec', Farthest: 'dist' };
// a record and the best before it, each in its own measure (kg for 1RM and heaviest, reps, seconds, metres)
function gainOf(kind, s, r, rec) {
  const [now, was] = kind === 'Est. 1RM' ? [e1rm(s.w, r), rec.e1rm] : kind === 'Heaviest' ? [s.w, rec.w] : kind === 'Most reps' ? [r, rec.reps] : kind === 'Longest' ? [s.sec || 0, rec.sec] : [s.dist || 0, rec.dist];
  return { kind, now, was };
}
const gainNow = (g, k) => fmtMetric(GAIN_METRIC[g.kind], g.now, k);
function gainPlus(g, k) {
  const m = GAIN_METRIC[g.kind], d = g.now - g.was;
  if (!(d > 1e-9)) return '';
  return signed('+' + (m === 'reps' ? TN(Math.round(d), '{n} rep', '{n} reps') : m === 'sec' ? fmtClock(d) : m === 'dist' ? `${dispDist(d, k)} ${distUnit(k)}` : fmtW(d, m === 'e1rm' ? 1 : null)));
}
// the records a set just set, worked out the way its flags are: against history, then the sets before it today
function setGains(w, x, j) {
  const k = getEx(x.exId).k, s = x.sets[j];
  if (!s || !s.done || NO_RECORD.has(s.t)) return [];
  const rec = records(x.exId, baselineAt(x.exId, w.start), w.start, w.id);
  for (const o of w.ex) { if (o === x) break; if (o.exId === x.exId) for (const q of o.sets) addToRec(rec, o, q, k); }
  for (let n = 0; n < j; n++) addToRec(rec, x, x.sets[n], k);
  return setPRs(x, s, rec, k).map(kind => gainOf(kind, s, recReps(x, s), rec));
}
// a saved record against the best before that workout
function savedGain(w, p) {
  const rec = records(p.exId, baselineAt(p.exId, w.start), w.start, w.id);
  return gainOf(p.kind, p.set, recReps({ exId: p.exId, uni: p.uni }, p.set), rec);
}

// a set (and its other side, for a one-row left/right set) that moves its exercise up a rank: [rank before, after].
// Only once the exercise has a rank, so a first go at something isn't a rank-up
function rankUpOf(w, x, s, mate) {
  if (!rankOn()) return null;
  const b = rankBasis(x.exId);
  if (b.why) return null;
  const row = rankTable().find(o => o.id === x.exId), bw = state.body.bw;
  let before = row ? row.load : 0, after = 0;
  for (const o of w.ex) if (o.exId === x.exId) for (const q of o.sets) { const v = rankLoad(b, o, q, bw); if (q === s || q === mate) after = Math.max(after, v); else before = Math.max(before, v); }
  if (!(before > 0) || !(after > before)) return null;
  const lad = row ? row.lad : rankLadder(x.exId, b), t0 = RK.place(before, lad).tier, t1 = RK.place(after, lad).tier;
  return t1 > t0 ? [t0, t1] : null;
}

/* ----- a record while you train: a gold banner, confetti, a fanfare and a stronger tap ----- */
let prTimer = null;
function prParty(x, gains, up = null) {
  // a rank-up first fills the screen for a moment (not with Reduce Motion), then the banner says the rest
  if (up && !calm() && !prParty.after) { const wait = rankTakeover(up, getEx(x.exId)); fanfare(true); hapticBurst(); prParty.after = true; prParty.later = setTimeout(() => { prParty(x, gains, up); prParty.after = false; }, wait + 150); return; }
  let el = $('#prfx');
  if (!el) { el = document.createElement('div'); el.id = 'prfx'; el.setAttribute('role', 'status'); el.setAttribute('aria-live', 'assertive'); el.hidden = true; document.body.append(el); }
  const ex = getEx(x.exId), k = ex.k;
  // a rank-up: the new rank's emblem instead of the trophy, in its colours
  el.innerHTML = `<button class="prfx-card${up ? ' prfx-rank' : ''}" data-a="prfxHide" ${up ? `style="--tc:${tierColor(up[1])}"` : ''}><span class="prfx-medal" aria-hidden="true"><span class="prfx-rays"></span>${up ? emblem(up[1], 'prfx-emb') : icon('trophy')}</span>
    <span class="prfx-txt"><b class="prfx-kick">${up ? T('Rank up: {tier}!', { tier: tierName(up[1]) }) : TN(gains.length, 'New PR!', 'New PRs!')}</b><span class="prfx-ex">${esc(ex.name)}${up ? ` · <span class="prfx-from">${T('from {tier}', { tier: tierName(up[0]) })}</span>` : ''}</span>
    ${gains.map(g => `<span class="prfx-line"><span>${esc(recKind(g.kind))}</span> <b>${esc(gainNow(g, k))}</b>${gainPlus(g, k) ? ` <em>${esc(gainPlus(g, k))}</em>` : ''}</span>`).join('')}</span></button>`;
  el.hidden = false;
  el.classList.remove('in', 'out'); void el.offsetWidth; el.classList.add('in');
  setTimeout(() => {
    const m = $('.prfx-medal', el);
    if (!m || el.hidden) return;
    const r = m.getBoundingClientRect();
    confetti(r.left + r.width / 2, r.top + r.height / 2, { n: up ? 160 : 110, colors: up ? [...RK.TIERS[up[1]].c, RK.TIERS[up[1]].glow, '#FFFFFF'] : fxColors('gold'), angle: Math.PI / 2, spread: Math.PI * 1.7, power: up ? 1.1 : 0.95 });
  }, calm() ? 0 : 160);
  if (!prParty.after) { fanfare(!!up); hapticBurst(); }
  clearTimeout(prTimer);
  prTimer = setTimeout(prHide, 3800);
}
// the end of a workout (or throwing it away) puts any record banner or rank-up away, and one still to come with it
function prAllHide() {
  clearTimeout(prParty.later); prParty.after = false;
  prHide(); rankfxHide();
}
function prHide() {
  const el = $('#prfx');
  clearTimeout(prTimer);
  if (!el || el.hidden) return;
  el.classList.remove('in'); el.classList.add('out');
  setTimeout(() => { if (el.classList.contains('out')) { el.hidden = true; el.classList.remove('out'); } }, calm() ? 0 : 320);
}
// records in the open workout, for the trophy count in its header (worked out again only when a set changes)
let prCount = ['', 0];
function woPRCount(w) {
  const key = w.id + '|' + w.ex.map(x => x.exId + ':' + x.sets.map(s => s.done ? `${s.t}${s.w}x${s.r}x${s.sec}x${s.dist}` : '-').join(',')).join(';');
  if (key !== prCount[0]) prCount = [key, workoutPRs(w).length];
  return prCount[1];
}

/* ============================== The end of a workout ============================== */

// everything the end screen and its cards tell about one saved workout
const COUNT_MARKS = [1, 5, 10, 25, 50, 75, 100, 150, 200, 250, 300, 365, 400, 500, 750, 1000];
const LIFE_MARKS = [1e3, 5e3, 1e4, 25e3, 5e4, 1e5, 25e4, 5e5, 1e6, 25e5, 5e6, 1e7];
function workoutStory(w) {
  const all = w.demo ? state.workouts : mine(state.workouts), i = all.indexOf(w), n = sessionNumber(w), disp = kg => isLb() ? kg * KG_LB : kg;
  const vol = workoutVolume(w), life = disp(sum(all.slice(0, i + 1), workoutVolume)), before = life - disp(vol);
  const reps = sum(w.ex, x => hasReps(getEx(x.exId).k) ? sum(x.sets, s => s.done && s.t !== 'W' ? recReps(x, s) : 0) : 0);
  // last time on the same day of the plan (or a workout with the same name)
  const prev = all.slice(0, i).reverse().find(o => w.tplId ? o.tplId === w.tplId : o.name === w.name) || null;
  // the week it was in, Monday first, with the days that had a workout
  const wk = weekStart(w.start), days = [];
  for (let d = 0; d < 7; d++) {
    const a = new Date(wk); a.setDate(a.getDate() + d);
    const b = new Date(a); b.setDate(b.getDate() + 1);
    days.push({ t: a.getTime(), on: all.some(o => o.start >= a && o.start < b), now: a.getTime() === dayStart(w.start) });
  }
  return {
    w, n, vol, reps, life, prev, days,
    dur: Math.max(0, (w.end || w.start) - w.start), sets: workingSets(w), muscles: muscleSets([w]),
    prs: (w.prs || []).map(p => ({ ...p, ...savedGain(w, p) })),
    count: COUNT_MARKS.includes(n) || (n > 1000 && n % 250 === 0) ? n : null,
    mark: LIFE_MARKS.filter(m => before < m && life >= m).pop() || null,
    streak: streakAt(w.start), weekCount: all.filter(o => weekStart(o.start) === wk).length,
    cmp: prev ? compareTo(w, prev) : null,
    baselines: baselinesOf(w),
    ...rankStory(w)
  };
}
// the exercises a workout did for the first time since a reset or a new block (with history from before it): their best
// set is the new bar to beat
function baselinesOf(w) {
  const out = [];
  for (const x of w.ex) {
    if (out.some(o => o.x.exId === x.exId)) continue;
    const bs = bestSet(x), lp = bs && lastPerf(x.exId, w.start, w.editOf || w.id);
    const base = baselineAt(x.exId, w.start);
    if (lp && lp.w.start < base) out.push({ x, s: bs, block: base === blockAt(w.start).start });
  }
  return out;
}
// the ranks a workout moved up (only exercises that had a rank before it), and every rank just after it
function rankStory(w) {
  if (!rankOn()) return { rankUps: [], rankRows: [] };
  const before = new Map(rankTable(w.start).map(o => [o.id, o])), after = rankTable(w.start + 1), ups = [];
  for (const o of after) {
    const was = before.get(o.id);
    if (!was || !w.ex.some(x => x.exId === o.id) || o.now.tier <= was.now.tier) continue;
    const x = w.ex.filter(q => q.exId === o.id).reduce((a, q) => { const bs = bestSet(q); return bs && (!a || e1rm(bs.w, recReps(q, bs)) > e1rm(a.s.w, recReps(a.x, a.s))) ? { x: q, s: bs } : a; }, null);
    ups.push({ o, from: was.now.tier, to: o.now.tier, x: x && x.x, s: x && x.s });
  }
  ups.sort((a, b) => b.to - a.to || b.o.now.score - a.o.now.score);
  return { rankUps: ups, rankRows: after };
}
// weeks in a row with a workout, up to the week of `ts`
function streakAt(ts) {
  const weeks = new Set(state.workouts.filter(o => o.start <= ts).map(o => weekStart(o.start)));
  let wk = weekStart(ts), n = 0;
  while (weeks.has(wk)) { n++; wk = weekStart(wk - 3 * DAY); }
  return n;
}
// against last time: volume, sets, time, and how many exercises went up (best est. 1RM, or weight, reps, time, distance)
function compareTo(w, p) {
  const best = (wo, id) => { const k = getEx(id).k, rec = emptyRec(); for (const x of wo.ex) if (x.exId === id) for (const s of x.sets) addToRec(rec, x, s, k); return rec; };
  const ids = [...new Set(w.ex.filter(x => x.sets.some(s => s.done && s.t !== 'W')).map(x => x.exId))].filter(id => p.ex.some(x => x.exId === id && x.sets.some(s => s.done)));
  let up = 0, top = null;
  for (const id of ids) {
    const k = getEx(id).k, a = best(w, id), b = best(p, id);
    const m = k === 'wr' ? (a.e1rm && b.e1rm ? 'e1rm' : 'w') : k === 'bw' || k === 'aw' ? 'reps' : k === 'dur' || k === 'wdur' ? 'sec' : 'dist';
    if (!(a[m] > b[m] + 1e-6)) continue;
    up++;
    const g = b[m] ? (a[m] - b[m]) / b[m] : 1;
    if (!top || g > top.g) top = { id, g, k, gain: { kind: { e1rm: 'Est. 1RM', w: 'Heaviest', reps: 'Most reps', sec: 'Longest', dist: 'Farthest' }[m], now: a[m], was: b[m] } };
  }
  return { vol: workoutVolume(p), sets: workingSets(p), dur: Math.max(0, (p.end || p.start) - p.start), up, of: ids.length, top, name: p.name, when: p.start };
}
// how heavy, in things: "as heavy as 1.6 school buses"
const HEAVY = [[150000, 'As heavy as {n} blue whale', 'As heavy as {n} blue whales'], [11000, 'As heavy as {n} school bus', 'As heavy as {n} school buses'], [6000, 'As heavy as {n} elephant', 'As heavy as {n} elephants'], [1500, 'As heavy as {n} car', 'As heavy as {n} cars'], [400, 'As heavy as {n} grand piano', 'As heavy as {n} grand pianos']];
function heavyAs(kg) {
  for (const [w, one, other] of HEAVY) {
    const n = kg / w;
    if (n >= 1) { const v = n < 10 ? +trimNum(n, 1) : Math.round(n); return TN(v, one, other, { n: v.toLocaleString(LOC) }); }
  }
  return '';
}

/* ----- the cards: drawn as SVG, so what's on screen is the picture that's shared ----- */
const CARD_W = 360, CARD_H = 450;
const CARD_FONT = `-apple-system, BlinkMacSystemFont, 'SF Pro Display', 'Segoe UI', Roboto, 'Helvetica Neue', Arial, 'SF Arabic', 'Geeza Pro', 'Noto Sans Arabic', sans-serif`;
let cardSeq = 0;
function cardCtx(k, label) {
  // in your colours (as in dark mode); what you left alone keeps the cards' own
  const st = styleNow(), g = colorOf('gold'), dk = tokenDiff(st, userPal(st), 'dark');
  let c;
  if (st === 'y2k') {
    const F = colorOf('frame'), A = colorOf('accent'), H = colorOf('hot'), B = dk['--bg'] || '#05060F', ink = dk['--ink'] || '#E8F0FF', tint = dk['--cobalt'] || dk['--bg'];
    c = { bg1: B, bg2: tint ? mixHex(B, F, 0.27) : '#101A57', line: F, ink, ink2: dk['--ink-2'] || '#A9B8F5', dim: dk['--muted'] || '#6C7BC7', accent: A, gold: ['#FFFFFF', A, H], good: colorOf('good'), flame: [ink, A, H], body: tint ? mixHex(B, F, 0.42) : '#2A3A8A', muscle: tint ? mixHex(B, F, 0.3) : '#1E2A6E', hot: [A, H], font: `'Courier New', ui-monospace, Menlo, monospace` };
    c.bodyRamp = [[0, mixHex(B, '#000000', 0.5)], [BD_MID.dark, mixHex(B, F, 0.5)], [1, mixHex(F, '#FFFFFF', 0.55)]];
  } else {
    const bg = dk['--bg'];
    c = { bg1: bg || '#0A0A0E', bg2: bg ? mixHex(bg, '#FFFFFF', 0.1) : '#1A1A22', line: 'rgba(255,255,255,.1)', ink: dk['--ink'] || '#F5F5F7', ink2: dk['--ink-2'] || '#A1A1AA', dim: dk['--muted'] || '#6B6B73', accent: colorOf('accent'), gold: [mixHex(g, '#FFFFFF', 0.6), g, mixHex(g, '#FF3B00', 0.35)], good: colorOf('good'), flame: ['#FFE680', '#FF9F0A', '#FF453A'], body: '#4A4A55', muscle: '#34343D', hot: ['#FFB340', '#FF375F'], font: CARD_FONT };
    c.bodyRamp = [[0, '#040406'], [BD_MID.dark, '#5C5F6A'], [1, '#C8CBD3']];
  }
  return Object.assign(c, { k, label, rtl: RTL, id: `cd${++cardSeq}` });
}
let measure = null;
function textW(str, size, weight, font) {
  if (!measure) measure = document.createElement('canvas').getContext('2d');
  measure.font = `${weight} ${size}px ${font}`;
  return measure.measureText(str).width;
}
// a line of text made to fit: smaller first, then cut short
function fitText(str, max, size, weight, font, min, ls = 0) {
  const wid = (t, s) => textW(t, s, weight, font) + ls * t.length;
  let s = size;
  while (s > min && wid(str, s) > max) s -= 1;
  let t = str;
  if (wid(t, s) > max) { while (t.length > 1 && wid(t + '…', s) > max) t = t.slice(0, -1); t = t.trimEnd() + '…'; }
  return [t, s];
}
// text on a card: x from the reading side, anchored at its start, middle or end. In Arabic it's mirrored, and the
// text is set right to left inside it (browsers don't agree on what start and end mean in right-to-left SVG)
const ANCHOR_RTL = { start: 'end', end: 'start', middle: 'middle' };
const bidi = (c, t) => c.rtl ? `\u2067${t}\u2069` : t;
function ctext(c, x, y, str, { size = 14, weight = 600, fill = c.ink, anchor = 'middle', max = 0, min = 0, ls = 0, attrs = '' } = {}) {
  const sp = c.rtl ? 0 : ls;
  let t = String(str), s = size;
  if (max) [t, s] = fitText(t, max, size, weight, c.font, min || Math.round(size * 0.62), sp);
  return `<text x="${c.rtl ? CARD_W - x : x}" y="${y}" font-size="${s}" font-weight="${weight}" fill="${fill}" text-anchor="${c.rtl ? ANCHOR_RTL[anchor] : anchor}"${sp ? ` letter-spacing="${sp}"` : ''}${attrs}>${esc(bidi(c, t))}</text>`;
}
const cx_ = (c, x, w = 0) => c.rtl ? CARD_W - x - w : x;
const grad = (id, cols, v = true) => `<linearGradient id="${id}" x1="0" y1="0" x2="${v ? 0 : 1}" y2="${v ? 1 : 0}">${cols.map((col, i) => `<stop offset="${i / (cols.length - 1)}" stop-color="${col}"/>`).join('')}</linearGradient>`;
const glow = (id, col, op) => `<radialGradient id="${id}"><stop offset="0" stop-color="${col}" stop-opacity="${op}"/><stop offset="1" stop-color="${col}" stop-opacity="0"/></radialGradient>`;
// light rays from a point, for the records and milestone cards
let rayN = 0;
function rays(x, y, r, col, op) {
  const id = `ray${++rayN}`, wedge = (deg, half, len) => { const a = (deg - half) * Math.PI / 180, b = (deg + half) * Math.PI / 180; return `M${x} ${y}L${(x + len * Math.cos(a)).toFixed(1)} ${(y + len * Math.sin(a)).toFixed(1)}L${(x + len * Math.cos(b)).toFixed(1)} ${(y + len * Math.sin(b)).toFixed(1)}Z`; };
  let d = '';
  for (let i = 0; i < 24; i++) d += wedge(i * 15 - 90, i % 2 ? 1.1 : 2, i % 2 ? r * 0.78 : r);
  return `<defs><radialGradient id="${id}" gradientUnits="userSpaceOnUse" cx="${x}" cy="${y}" r="${r}"><stop offset="0" stop-color="${col}" stop-opacity="${Math.min(1, op * 3.2).toFixed(2)}"/><stop offset=".5" stop-color="${col}" stop-opacity="${(op * 1.4).toFixed(2)}"/><stop offset="1" stop-color="${col}" stop-opacity="0"/></radialGradient></defs><path d="${d}" fill="url(#${id})"/>`;
}
function cardFrame(c, inner, defs = '') {
  const tone = c.tone || c.accent;
  return `<svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 ${CARD_W} ${CARD_H}" width="${CARD_W}" height="${CARD_H}" font-family="${c.font}" role="img" aria-label="${esc(c.label)}">
<defs>${grad(c.id + 'bg', [c.bg2, c.bg1, mixHex(c.bg1, '#000000', 0.28)])}<radialGradient id="${c.id}top" cx="50%" cy="0%" r="75%"><stop offset="0" stop-color="${tone}" stop-opacity=".2"/><stop offset=".55" stop-color="${tone}" stop-opacity=".05"/><stop offset="1" stop-color="${tone}" stop-opacity="0"/></radialGradient><linearGradient id="${c.id}edge" x1="0" y1="0" x2="0" y2="1"><stop offset="0" stop-color="#FFFFFF" stop-opacity=".26"/><stop offset=".4" stop-color="#FFFFFF" stop-opacity=".07"/><stop offset="1" stop-color="#FFFFFF" stop-opacity=".04"/></linearGradient><clipPath id="${c.id}clip"><rect width="${CARD_W}" height="${CARD_H}" rx="26"/></clipPath><filter id="${c.id}blur" x="-40%" y="-40%" width="180%" height="180%"><feGaussianBlur stdDeviation="3"/></filter>${defs}</defs><g clip-path="url(#${c.id}clip)"><rect width="${CARD_W}" height="${CARD_H}" fill="url(#${c.id}bg)"/><rect width="${CARD_W}" height="${CARD_H}" fill="url(#${c.id}top)"/>${inner}</g>
<rect x=".75" y=".75" width="${CARD_W - 1.5}" height="${CARD_H - 1.5}" rx="25.5" fill="none" stroke="${styleNow() === 'y2k' ? c.line : `url(#${c.id}edge)`}" stroke-width="1.5"/>${ctext({ ...c, rtl: false }, 180, 432, 'LIFTING SANITY', { size: 10.5, weight: 800, fill: c.dim, ls: 3.2 })}</svg>`;
}
/* ----- the body on the cards: the same render and outlines as the app's pictures (body.js). A card is shared as a
   picture drawn from its SVG, which can't look outside itself, so each card carries its own filters and outlines ----- */
const FULL_BODY = ['chest', 'quads', 'abs', 'frontdelts', 'lats', 'glutes', 'hamstrings', 'upperback'];
// how worked each muscle is, 0 to 1, from sets per muscle (the most-trained muscle, or 4 sets, is the top)
function bodyHeat(muscles) {
  const top = muscles.length ? Math.max(4, muscles[0][1]) : 4, h = {};
  for (const [m, n] of muscles) {
    const t = 0.3 + 0.7 * Math.min(1, n / top);
    for (const mm of m === 'fullbody' ? FULL_BODY : [m]) h[mm] = Math.max(h[mm] || 0, t);
  }
  return h;
}
// one view of the body, h tall (or the part of it in box): groups of muscles, each [colour ramp, muscles, the light they
// throw around them (a colour, or none), how strong that light is]
function bodyArt(c, view, groups, x, y, h, box = BD_BOX, src = 'dark') {
  const id = `${c.id}b${++figN}`, sex = figSex(), P = BD[sex][view], [, , bw, bh] = box.split(' ').map(Number);
  let defs = `<image id="${id}i" data-body="1" href="${bodyImg(view, src, sex)}" width="${BD.w}" height="${BD.h}"/><image id="${id}l" data-body="1" href="${bodyImg(view, 'lit', sex)}" width="${BD.w}" height="${BD.h}"/>${rampFilter(id + 'f', c.bodyRamp)}${haloFilter(id + 's')}`;
  let out = `<use href="#${id}i" filter="url(#${id}f)"/>`;
  groups.forEach(([ramp, keys, halo, glow = 1], i) => {
    const d = keys.map(k => P[k] || '').join('');
    if (!d) return;
    defs += rampFilter(`${id}h${i}`, ramp) + `<clipPath id="${id}c${i}"><path d="${d}"/></clipPath>`;
    out += `${halo ? `<path d="${d}" fill="${halo}" filter="url(#${id}s)" opacity="${(.42 * glow).toFixed(2)}"/>` : ''}<g clip-path="url(#${id}c${i})"><use href="#${id}l" filter="url(#${id}h${i})"/></g>`;
  });
  return `<svg class="bd" x="${x}" y="${y}" width="${+(h * bw / bh).toFixed(1)}" height="${h}" viewBox="${box}" overflow="visible" aria-hidden="true"><defs>${defs}</defs>${out}</svg>`;
}
// the four steps of "how worked": from a soft tint of the body's own grey to the full colour. Each is a solid shade
// of one hue, painted at full strength
const heatCols = c => { const base = mixHex(c.bodyRamp[1][1], '#FFFFFF', 0.18); return [0.16, 0.4, 0.7, 1].map(t => mixHex(base, c.hot[1], t)); };
// the muscles worked, in one colour that gets clearer with more sets
function cardBody(c, view, heat, x, y, h, box, src = 'dark') {
  const lv = [[], [], [], []], cols = heatCols(c);
  for (const [k, t] of Object.entries(heat)) lv[t < 0.45 ? 0 : t < 0.65 ? 1 : t < 0.85 ? 2 : 3].push(k);
  return bodyArt(c, view, lv.map((keys, i) => [hitRamp(cols[i]), keys, i > 1 ? c.hot[1] : '', i > 2 ? 1 : .6]), x, y, h, box, src);
}
function cardWorkout(st) {
  const c = cardCtx('workout', T('The workout')), { w } = st, unitTxt = ' ' + U();
  const v = Math.round(isLb() ? st.vol * KG_LB : st.vol), num = v.toLocaleString(LOC);
  let h = ctext(c, 180, 42, `${T('Workout #{n}', { n: st.n })} · ${fmtShort(w.start)}`.toLocaleUpperCase(LOC), { size: 11.5, weight: 800, fill: c.accent, ls: 1.6, max: 300 });
  h += ctext(c, 180, 75, w.name, { size: 26, weight: 800, max: 312 });
  h += ctext(c, 180, 102, T('Weight lifted').toLocaleUpperCase(LOC), { size: 9.5, weight: 700, fill: c.ink2, ls: 1.6, max: 300 });
  const s = fitText(num + unitTxt, 300, 44, 900, c.font, 26)[1];
  const numT = `<tspan data-count="${v}" data-fmt="int">${esc(num)}</tspan>`, unitT = `<tspan font-size="${Math.round(s * 0.5)}" font-weight="700" fill="${c.ink2}">${esc(unitTxt)}</tspan>`;
  h += `<text x="180" y="143" font-size="${s}" font-weight="900" fill="${c.ink}" text-anchor="middle">${c.rtl && /[؀-ۿ]/.test(unitTxt) ? `<tspan font-size="${Math.round(s * 0.5)}" font-weight="700" fill="${c.ink2}">${esc(U())} </tspan>${numT}` : numT + unitT}</text>`;
  // "as heavy as…" on a pill of its own
  const heavy = heavyAs(st.vol);
  if (heavy) {
    const [t, fs] = fitText(heavy, 276, 12, 700, c.font, 9), wd = textW(t, fs, 700, c.font) + 24;
    h += `<rect x="${180 - wd / 2}" y="154" width="${wd}" height="24" rx="12" fill="${c.gold[1]}" fill-opacity=".14"/>` + ctext(c, 180, 170.5, t, { size: fs, weight: 700, fill: c.gold[1] });
  }
  // the numbers, each on its own tile
  const stats = [[fmtDuration(st.dur), T('Time'), `data-count="${st.dur}" data-fmt="dur"`], [st.sets, T('Working sets'), `data-count="${st.sets}" data-fmt="num"`]];
  if (st.reps) stats.push([st.reps, T('Reps'), `data-count="${st.reps}" data-fmt="int"`]);
  if (st.prs.length) stats.push([st.prs.length, T('Records'), '', c.gold[1]]);
  const cw = 316 / stats.length;
  stats.forEach(([val, label, attrs, fill], i) => {
    const x = 22 + cw * (i + 0.5);
    h += `<rect x="${cx_(c, 22 + cw * i + 3, cw - 6)}" y="188" width="${cw - 6}" height="48" rx="13" fill="${fill || '#FFFFFF'}" fill-opacity="${fill ? 0.12 : 0.055}"/>`;
    h += `<text x="${c.rtl ? CARD_W - x : x}" y="210" font-size="${fitText(String(val), cw - 16, 19, 800, c.font, 13)[1]}" font-weight="800" fill="${fill || c.ink}" text-anchor="middle"><tspan ${attrs}>${esc(bidi(c, String(val)))}</tspan></text>`;
    h += ctext(c, x, 226, label.toLocaleUpperCase(LOC), { size: 8.5, weight: 700, fill: c.ink2, ls: 0.8, max: cw - 14 });
  });
  // the muscles worked, front and back, standing in their own light
  const heat = bodyHeat(st.muscles);
  h += `<ellipse cx="180" cy="322" rx="150" ry="92" fill="url(#${c.id}r)"/><ellipse cx="180" cy="398" rx="96" ry="7" fill="#000000" fill-opacity=".28" filter="url(#${c.id}blur)"/>`;
  h += cardBody(c, 'front', heat, 96, 246, 154) + cardBody(c, 'back', heat, 184, 246, 154);
  if (st.muscles.length) h += ctext(c, 180, 414, st.muscles.slice(0, 3).map(([m, n]) => `${MUSCLES[m]} ${trimNum(n, 1)}`).join(' · '), { size: 11, weight: 600, fill: c.ink2, max: 312 });
  return { k: c.k, label: c.label, bg: c.bg1, svg: cardFrame(c, h, glow(c.id + 'r', c.hot[1], 0.16)) };
}
/* ----- the stage at the end of a workout: he steps into the light, the muscles you trained come on one after another, and he
   strikes a pose that shows them. With a record he locks out a golden barbell instead. Tap him for the next pose, drag to turn
   him. Until the live body is there (or when it can't be) the still front and back stand in his place, lit the same way ----- */
// each pose: the height he's looked at (metres), how close, the tilt, which way he faces, how wide he gets, its name
const FIN_POSE = {
  victory: [1.42, .92, -.08, -.22, 1.68, () => T('Golden barbell')], fdb: [1.25, .78, -.05, 0, 1.34, () => T('Front double biceps')], bdb: [1.25, .78, -.03, Math.PI, 1.34, () => T('Back double biceps')],
  lat: [1.24, .75, -.05, 0, 1.2, () => T('Lat spread')], mm: [1.23, .72, -.05, 0, 1.16, () => T('Most muscular')], abs: [1.25, .79, -.05, 0, 1.12, () => T('Abs and thighs')]
};
// the pose that shows most of what was trained comes first, then the others
function finPoses(muscles, gold) {
  const n = ks => sum(muscles.filter(([m]) => ks.includes(m)), m => m[1]), top = muscles.length ? muscles[0][0] : '';
  const back = n(['lats', 'upperback', 'traps', 'reardelts', 'lowerback', 'hamstrings', 'glutes', 'calves']), front = n(['chest', 'frontdelts', 'sidedelts', 'biceps', 'triceps', 'abs', 'obliques', 'quads', 'fullbody']);
  const best = back > front ? 'bdb' : top === 'abs' || top === 'obliques' ? 'abs' : top === 'chest' || /delts/.test(top) ? 'mm' : top === 'lats' ? 'lat' : 'fdb';
  return [...new Set([...(gold ? ['victory'] : []), best, 'fdb', 'bdb', 'lat', 'mm', 'abs'])];
}
// what the stage shows; kept in ui.fin while it's open. show: play it from the dark, with hit called as he locks the pose
function finSet(muscles, { gold = false, show = false } = {}) {
  const heat = bodyHeat(muscles), legs = sum(muscles.filter(([m]) => LOWER_BODY.has(m)), m => m[1]) > sum(muscles, m => m[1]) * .55;
  return ui.fin = { heat, legs, poses: finPoses(muscles, gold), i: 0, done: !show, posing: false, hit: () => {} };
}
function finStage(id, extra = '') {
  const L = figLook(), hot = [L.hit, L.hit], ramp = L.base || [[0, '#050507'], [BD_MID.dark, '#686B75'], [1, '#D2D5DC']], c = { id: 'fs', hot, bodyRamp: ramp };
  return `<div class="fin-stage" data-b3="fin" data-ex="${id}"${ui.fin.poses[0] === 'victory' ? ' style="--grow: 1.02"' : ''}><span class="fin-spot" aria-hidden="true"></span><span class="fin-floor" aria-hidden="true"></span><div class="b3-stage">${['front', 'back'].map(v => cardBody(c, v, ui.fin.heat, 0, 0, 150, BD_BOX, 'dark')).join('')}</div>${extra}</div>`;
}
const finLit = (keys, F = ui.fin) => { const c = b3Cols().hit, o = {}; for (const k of keys) o[k] = [c, F.heat[k]]; B3.E.light(o); };
// where he's looked at from in this pose; the whole of him on a leg day
function finFrame(now) {
  const F = ui.fin, st = B3.E.st, k = F.poses[F.i], [z, d, p, y, w] = FIN_POSE[k], as = (B3.cv.clientWidth || 1) / (B3.cv.clientHeight || 1), far = F.legs && k !== 'victory';
  st.fit = ''; st.auto = 1; st.idle = 9; st.vy = 0; st.ttx = 0;
  st.tz = far ? 1.0 : z; st.td = Math.max(far ? 1.09 : d, w / (1.92 * as)); st.tp = p;
  st.ty = y + Math.round((st.yaw - y) / (Math.PI * 2)) * Math.PI * 2; st.hm = [st.td, st.tz, 0];
  if (now) { st.z = st.tz; st.d = st.td; st.tx = 0; st.pitch = st.tp; st.yaw = st.ty; }
}
function finStrike() {
  const E = B3.E, F = ui.fin;
  E.motion(F.poses[F.i]); E.mo.rate = 1.3; F.posing = true;
  if (!motionOn()) E.scrub(1);
}
// the show's lift: he's been holding the start of it in the dark (the golden barbell at his shoulders, or his arms out wide)
function finLift() {
  const E = B3.E, F = ui.fin;
  E.resume(); E.mo.dir = 1; E.mo.rate = F.poses[F.i] === 'victory' ? 1.15 : 1.5; F.posing = true;
  finFrame();
  if (F.up) F.up();
}
// he appears: in the pose already, or in the dark with the show about to start
function finShow() {
  const F = ui.fin, E = B3.E, st = E.st, keys = F ? Object.keys(F.heat) : [];
  if (!F) return;
  if (!F.done && motionOn()) {
    E.motion(F.poses[0], { now: true }); E.pre(F.poses[0] === 'victory' ? 0 : .28); E.light({}); finFrame(true);
    st.yaw = st.ty += F.poses[0] === 'bdb' ? -.5 : .45; st.d = st.td *= 1.06;
    st.skip = true; for (let i = 0; i < 12; i++) E.step(1 / 30); st.skip = false;
    F.live = true; F.play(); return;
  }
  E.motion('stand'); finFrame(true);
  finLit(keys); finStrike(); E.mo.hold = 0;
  st.skip = true; for (let i = 0; i < 110; i++) E.step(1 / 30); st.skip = false; finFrame(true); st.pump = st.pv = 0;
}
// a tap: the next pose, with its name
function finNext() {
  const F = ui.fin, E = B3.E;
  if (!F || !E) return;
  if (!F.done) { F.skip(); return; }
  F.tapped = true;
  F.i = (F.i + 1) % F.poses.length;
  finStrike(); finFrame(); if (!E.mo.fly) E.mo.hold = Math.min(E.mo.hold, .3);
  haptic();
  b3Say(B3.at, FIN_POSE[F.poses[F.i]][5]());
}
// plays from the dark: a muscle at a time, the ones you worked most first, then the pose. at(ms, fn) is the screen's own clock
function finShowtime(F, at) {
  const keys = Object.keys(F.heat).sort((a, b) => F.heat[b] - F.heat[a]), ok = () => B3.E && ui.fin === F && !F.done && !F.posing;
  F.play = () => {
    const gap = Math.min(75, 480 / Math.max(1, keys.length));
    keys.forEach((k, i) => at(320 + i * gap, () => { if (!ok()) return; finLit(keys.slice(0, i + 1), F); B3.E.flex(.2); if (i < 6) haptic(); }));
    at(900, () => { if (!ok()) return; finLit(keys, F); finLift(); });
  };
  F.skip = () => { const E = B3.E; if (F.done) return; if (E && F.live) { finLit(keys, F); if (!F.posing) finLift(); E.mo.hold = 0; E.mo.lin = Math.max(E.mo.lin || 0, .8); } F.hit(); };
}
// a filled trophy on a 100-unit grid
const TROPHY = (f, x, y, sc) => `<g transform="translate(${x} ${y}) scale(${sc})"><path d="M26 18H12v8c0 11 8 18 18 18M74 18h14v8c0 11-8 18-18 18" fill="none" stroke="${f}" stroke-width="7" stroke-linecap="round"/><path d="M24 8h52v26c0 16-12 30-26 30S24 50 24 34Z" fill="${f}"/><path d="M44 62h12v14H44Z" fill="${f}"/><path d="M30 80h40a4 4 0 0 1 4 4v8H26v-8a4 4 0 0 1 4-4Z" fill="${f}"/><path d="M36 16v16c0 6 3 11 8 14" fill="none" stroke="#fff" stroke-opacity=".45" stroke-width="4" stroke-linecap="round"/></g>`;
function cardRecords(st) {
  const c = cardCtx('records', T('New records')), n = st.prs.length, g = `url(#${c.id}g)`;
  c.tone = c.gold[1];
  let h = `<circle cx="180" cy="96" r="170" fill="url(#${c.id}r)"/>${rays(180, 96, 190, c.gold[1], 0.07)}`;
  h += TROPHY(g, 140, 46, 0.8);
  h += `<text x="180" y="190" font-size="50" font-weight="900" fill="${g}" text-anchor="middle">${n}</text>`;
  h += ctext(c, 180, 214, TN(n, 'New record', 'New records').toLocaleUpperCase(LOC), { size: 12, weight: 800, fill: c.gold[1], ls: 2.4, max: 300 });
  st.prs.slice(0, 4).forEach((p, i) => {
    const y = 250 + i * 40, k = getEx(p.exId).k, plus = gainPlus(p, k);
    h += `<rect x="16" y="${y - 17}" width="328" height="37" rx="13" fill="#FFFFFF" fill-opacity=".05"/>`;
    h += ctext(c, 28, y, getEx(p.exId).name, { size: 14.5, weight: 700, anchor: 'start', max: plus ? 196 : 300 });
    h += ctext(c, 28, y + 17, `${recKind(p.kind)} · ${gainNow(p, k)}`, { size: 11.5, weight: 600, fill: c.ink2, anchor: 'start', max: plus ? 196 : 300 });
    if (plus) {
      const [t, s] = fitText(plus, 92, 13.5, 800, c.font, 10), wd = textW(t, s, 800, c.font) + 20;
      h += `<rect x="${cx_(c, 332 - wd, wd)}" y="${y - 6}" width="${wd}" height="24" rx="12" fill="${c.gold[1]}" fill-opacity=".16"/>`;
      h += ctext(c, 332 - wd / 2, y + 11, t, { size: s, weight: 800, fill: c.gold[1] });
    }
  });
  if (n > 4) h += ctext(c, 180, 250 + 4 * 40 - 4, T('+{n} more', { n: n - 4 }), { size: 12, weight: 700, fill: c.ink2 });
  return { k: c.k, label: c.label, bg: c.bg1, svg: cardFrame(c, h, grad(c.id + 'g', c.gold) + glow(c.id + 'r', c.gold[1], 0.32)) };
}
// a fresh start: the first session of a block (or of an exercise after its reset) sets the bars to beat
function cardBaselines(st) {
  const c = cardCtx('baselines', T('New baselines')), list = st.baselines, n = list.length, b = blockAt(st.w.start);
  let h = `<circle cx="180" cy="104" r="160" fill="url(#${c.id}r)"/>`;
  h += `<g transform="translate(136 34) scale(3.7)" fill="none" stroke="${c.accent}" stroke-width="2" stroke-linecap="round" stroke-linejoin="round"><path d="${ICONS.reset}"/></g>`;
  h += ctext(c, 180, 156, (state.blocks.length > 1 && list.some(o => o.block) ? T('{name} starts here', { name: blkName(b) }) : T('Fresh start')).toLocaleUpperCase(LOC), { size: 12, weight: 800, fill: c.accent, ls: 2.2, max: 300 });
  h += ctext(c, 180, 192, TN(n, '{n} new baseline', '{n} new baselines'), { size: 28, weight: 900, max: 312 });
  h += ctext(c, 180, 214, T('The bars to beat from your next session'), { size: 12.5, weight: 600, fill: c.ink2, max: 312 });
  list.slice(0, 4).forEach((o, i) => {
    const y = 252 + i * 38;
    h += `<rect x="20" y="${y - 20}" width="320" height="32" rx="10" fill="#FFFFFF" fill-opacity=".05"/>`;
    h += ctext(c, 32, y + 1, getEx(o.x.exId).name, { size: 13.5, weight: 700, anchor: 'start', max: 196 });
    h += ctext(c, 328, y + 1, fmtSet(o.x, o.s), { size: 13.5, weight: 800, fill: c.accent, anchor: 'end', max: 110 });
  });
  if (n > 4) h += ctext(c, 180, 252 + 4 * 38 - 2, T('+{n} more', { n: n - 4 }), { size: 12, weight: 700, fill: c.ink2 });
  return { k: c.k, label: c.label, bg: c.bg1, svg: cardFrame(c, h, glow(c.id + 'r', c.accent, 0.26)) };
}
const FLAME_OUT = 'M50 4C58 22 84 36 84 70C84 96 68 114 50 114S16 96 16 70C16 52 26 40 34 32C34 46 40 54 48 56C42 38 44 20 50 4Z';
const FLAME_IN = 'M50 50C56 62 68 70 68 86C68 100 60 110 50 110S32 100 32 86C32 76 38 70 43 64C44 72 47 76 52 77C48 68 47 59 50 50Z';
function cardStreak(st) {
  const c = cardCtx('streak', T('Week streak')), n = st.streak, f = `url(#${c.id}f)`;
  let h = `<circle cx="180" cy="140" r="150" fill="url(#${c.id}r)"/>`;
  h += `<g transform="translate(110 30) scale(1.4)"><path d="${FLAME_OUT}" fill="${f}"/><path d="${FLAME_IN}" fill="${c.flame[0]}" fill-opacity=".55"/></g>`;
  h += `<text x="180" y="196" font-size="${n > 99 ? 56 : 70}" font-weight="900" fill="#FFFFFF" stroke="${c.bg1}" stroke-width="9" paint-order="stroke" stroke-linejoin="round" text-anchor="middle">${n}</text>`;
  h += ctext(c, 180, 256, TN(n, '{n}-week streak!', '{n}-week streak!'), { size: 27, weight: 900, fill: c.flame[1], max: 312 });
  h += ctext(c, 180, 282, n > 1 ? TN(n, 'You’ve trained {n} week in a row', 'You’ve trained {n} weeks in a row') : T('Train next week to keep it going'), { size: 13, weight: 600, fill: c.ink2, max: 312 });
  st.days.forEach((d, i) => {
    const x = cx_(c, 180 + (i - 3) * 42);
    h += d.now ? `<circle cx="${x}" cy="330" r="21" fill="none" stroke="${c.flame[1]}" stroke-opacity=".55" stroke-width="2"/>` : '';
    h += d.on ? `<circle cx="${x}" cy="330" r="16" fill="${f}"/><path d="M${x - 6} 330.5l4 4 8.5-9" fill="none" stroke="#fff" stroke-width="2.8" stroke-linecap="round" stroke-linejoin="round"/>`
      : `<circle cx="${x}" cy="330" r="15" fill="none" stroke="${c.ink2}" stroke-opacity=".35" stroke-width="2"/>`;
    h += `<text x="${x}" y="368" font-size="11" font-weight="700" fill="${d.on ? c.ink : c.dim}" text-anchor="middle">${esc(new Date(d.t).toLocaleDateString(LOC, { weekday: 'narrow' }))}</text>`;
  });
  h += ctext(c, 180, 402, TN(st.weekCount, '{n} workout this week', '{n} workouts this week'), { size: 13.5, weight: 700, max: 312 });
  return { k: c.k, label: c.label, bg: c.bg1, svg: cardFrame(c, h, grad(c.id + 'f', c.flame) + glow(c.id + 'r', c.flame[1], 0.28)) };
}
function cardCompare(st) {
  const c = cardCtx('compare', T('Against last time')), m = st.cmp, pct = m.vol ? Math.round((st.vol - m.vol) / m.vol * 100) : 0;
  let h = ctext(c, 180, 46, T('Against last time').toLocaleUpperCase(LOC), { size: 11.5, weight: 800, fill: c.accent, ls: 1.6, max: 300 });
  h += ctext(c, 180, 68, `${m.name} · ${fmtShort(m.when)}`, { size: 12, weight: 600, fill: c.ink2, max: 300 });
  h += `<text x="180" y="146" font-size="62" font-weight="900" fill="${pct > 0 ? c.good : pct < 0 ? c.ink2 : c.ink}" text-anchor="middle">${esc(signed(`${pct > 0 ? '+' : pct < 0 ? '−' : ''}${Math.abs(pct)}%`))}</text>`;
  h += ctext(c, 180, 172, pct > 0 ? T('more weight lifted than last time') : pct < 0 ? T('less weight lifted than last time') : T('the same weight lifted as last time'), { size: 12.5, weight: 600, fill: c.ink2, max: 312 });
  const top = Math.max(st.vol, m.vol) || 1;
  [[T('Last time'), m.vol, c.dim, 206], [T('Today'), st.vol, c.accent, 236]].forEach(([label, v, col, y]) => {
    h += ctext(c, 28, y + 4, label, { size: 11, weight: 700, fill: c.ink2, anchor: 'start', max: 70 });
    h += `<rect x="${cx_(c, 102, 160)}" y="${y - 7}" width="160" height="12" rx="6" fill="${c.line}"/><rect x="${cx_(c, 102, Math.max(6, 160 * v / top))}" y="${y - 7}" width="${Math.max(6, 160 * v / top)}" height="12" rx="6" fill="${col}"/>`;
    h += ctext(c, 332, y + 4, fmtVol(v), { size: 11.5, weight: 800, anchor: 'end', max: 64 });
  });
  const dSets = +trimNum(st.sets - m.sets, 1), dMin = Math.round((st.dur - m.dur) / 60000);
  const lines = [];
  if (m.of) lines.push([TN(m.of, 'Better than last time on {up} of {n} exercise', 'Better than last time on {up} of {n} exercises', { up: m.up }), m.up ? c.good : c.ink]);
  lines.push([`${T('Working sets')}: ${st.sets}${dSets ? ` (${signed((dSets > 0 ? '+' : '−') + Math.abs(dSets))})` : ''}`, c.ink]);
  lines.push([`${T('Time')}: ${fmtDuration(st.dur)}${dMin ? ` (${signed((dMin > 0 ? '+' : '−') + T('{n} min', { n: Math.abs(dMin) }))})` : ''}`, c.ink]);
  if (m.top) lines.push([`${T('Biggest jump')}: ${getEx(m.top.id).name} ${gainPlus(m.top.gain, m.top.k)}`, c.gold[1]]);
  lines.forEach(([t, col], i) => { h += ctext(c, 180, 290 + i * 30, t, { size: 13.5, weight: 700, fill: col, max: 312 }); });
  return { k: c.k, label: c.label, bg: c.bg1, svg: cardFrame(c, h) };
}
function cardMilestone(st) {
  const c = cardCtx('milestone', T('Milestone')), g = `url(#${c.id}g)`, byCount = !!st.count, y2k = styleNow() === 'y2k', light = y2k ? c.gold[1] : '#FFB25C', him = figSex() !== 'female';
  const title = byCount ? (st.n === 1 ? T('First workout done!') : TN(st.n, '{n} workout!', '{n} workouts!')) : T('{v} lifted!', { v: `${compact(st.mark)} ${U()}` });
  const sub = byCount ? (st.n === 1 ? T('The first of many.') : TN(st.n, 'That’s {n} time you showed up.', 'That’s {n} times you showed up.')) : T('In total, across all your workouts.');
  c.tone = light;
  // the same stage as the end screen's: cones of light from above and their pool on the floor; on it he holds the golden
  // barbell locked out (for the woman's figure the barbell itself), and the number stands under it in gold
  const cone = (x0, x1, w, o) => `<path d="M${x0 - 5} -6L${x0 + 5} -6L${x1 + w} 300L${x1 - w} 300Z" fill="url(#${c.id}b)" opacity="${o}"/>`;
  let h = `<g clip-path="url(#${c.id}c)"><circle cx="180" cy="150" r="190" fill="url(#${c.id}r)"/>${cone(180, 180, 92, 0.8)}${cone(70, 150, 60, 0.6)}${cone(290, 210, 60, 0.6)}${cone(26, 96, 34, 0.4)}${cone(334, 264, 34, 0.4)}<ellipse cx="180" cy="282" rx="168" ry="30" fill="url(#${c.id}f)"/></g>`;
  h += him ? '<image data-body="1" href="art/body/gold.webp" x="24" y="20" width="312" height="278.6"/>' : '<image data-body="1" href="art/body/bar.webp" x="22" y="46" width="316" height="210"/>';
  // dust in the light, and a glint on the gold
  for (const [x, y, r, o] of [[60, 120, 1.3, 0.7], [84, 214, 1, 0.5], [110, 62, 0.9, 0.5], [148, 34, 1.2, 0.6], [214, 26, 0.9, 0.5], [252, 66, 1.3, 0.6], [286, 208, 1.1, 0.6], [312, 134, 1, 0.55], [42, 176, 0.9, 0.45], [326, 236, 1.2, 0.45]]) h += `<circle cx="${x}" cy="${y}" r="${r}" fill="#FFE9C4" opacity="${o}"/>`;
  const [gx, gy] = him ? [66, 32] : [104, 74];
  h += `<path d="M${gx} ${gy - 15}l2.4 12.6 12.6 2.4-12.6 2.4-2.4 12.6-2.4-12.6-12.6-2.4 12.6-2.4Z" fill="#FFFFFF" opacity=".95"/>`;
  h += ctext(c, 180, 324, title, { size: 40, weight: 900, max: 318, fill: g });
  h += ctext(c, 180, 352, sub, { size: 13.5, weight: 600, fill: c.ink2, max: 312 });
  if (byCount && st.mark) h += ctext(c, 180, 382, T('And {v} lifted in total!', { v: `${compact(st.mark)} ${U()}` }), { size: 13.5, weight: 800, fill: c.gold[1], max: 312 });
  const defs = `${grad(c.id + 'g', c.gold)}${glow(c.id + 'r', light, 0.34)}${glow(c.id + 'f', light, 0.5)}<linearGradient id="${c.id}b" x1="0" y1="0" x2="0" y2="1"><stop offset="0" stop-color="#FFFFFF" stop-opacity=".5"/><stop offset=".25" stop-color="${light}" stop-opacity=".22"/><stop offset="1" stop-color="${light}" stop-opacity="0"/></linearGradient><clipPath id="${c.id}c"><rect x="1.5" y="1.5" width="${CARD_W - 3}" height="300" rx="25"/></clipPath>`;
  return { k: c.k, label: c.label, bg: c.bg1, svg: cardFrame(c, h, defs) };
}
// an exercise's best working set: the heaviest, then the most reps, the longest, the farthest
function bestSet(x) {
  const key = s => [s.w || 0, recReps(x, s), s.sec || 0, s.dist || 0];
  const more = (a, b) => { for (let i = 0; i < a.length; i++) if (a[i] !== b[i]) return a[i] > b[i]; return false; };
  let best = null;
  for (const s of x.sets) if (s.done && s.t !== 'W' && (!best || more(key(s), key(best)))) best = s;
  return best;
}
// what was done, with each exercise's picture (your photo, or its drawing), its sets and best set
function cardExercises(st) {
  const c = cardCtx('exercises', T('The exercises')), list = st.w.ex.filter(x => x.sets.some(s => s.done && s.t !== 'W')), n = list.length;
  // one row each: the movement, its name and the best set
  const shown = list.slice(0, 6), prIds = new Set(st.prs.map(p => p.exId)), x0 = 22, tw = 316, gap = 8, room = n > 6 ? 304 : 322;
  const th = Math.min(112, (room - gap * (shown.length - 1)) / shown.length), pw = Math.min(136, th * 4 / 3 + 8), y0 = 92 + (room - (th + gap) * shown.length + gap) / 2, big = th > 70;
  let h = ctext(c, 180, 46, TN(n, '{n} exercise', '{n} exercises').toLocaleUpperCase(LOC), { size: 11.5, weight: 800, fill: c.accent, ls: 1.6, max: 300 });
  h += ctext(c, 180, 76, st.w.name, { size: 22, weight: 800, max: 312 });
  let defs = '';
  shown.forEach((x, i) => {
    const ex = getEx(x.exId), ty = y0 + i * (th + gap), px = cx_(c, x0, pw), clip = `${c.id}c${i}`, own = photos.get(x.exId) || '', art = own ? null : artOf(x.exId), pr = prIds.has(x.exId);
    const sets = x.sets.filter(s => s.done && s.t !== 'W'), best = bestSet(x);
    defs += `<clipPath id="${clip}"><rect x="${px}" y="${ty}" width="${pw}" height="${th}" rx="14"/></clipPath>`;
    h += `<rect x="${x0}" y="${ty}" width="${tw}" height="${th}" rx="14" fill="#FFFFFF" fill-opacity=".055"/><g clip-path="url(#${clip})"><rect x="${px}" y="${ty}" width="${pw}" height="${th}" fill="#FFFFFF" fill-opacity=".045"/>`;
    // your own photo, him doing it, or the whole body from both sides with this exercise's muscles lit
    const fh = th - 10, bw = fh * BD.w / BD.h, heat = bodyHeat([[ex.m, 4], ...ex.sec.map(m => [m, 2])]), fb = ['front', 'back'].map((v, k) => cardBody(c, v, heat, px + pw / 2 + (k - 1) * bw, ty + 5, fh)).join('');
    const pic = own || (art ? art[1] : '');
    h += pic ? `<g data-fb="${i}" display="none">${fb}</g><image data-i="${i}" href="${esc(pic)}" x="${px + (own ? 0 : 4)}" y="${ty + (own ? 0 : 2)}" width="${pw - (own ? 0 : 8)}" height="${th - (own ? 0 : 4)}" preserveAspectRatio="xMidYMid ${own ? 'slice' : 'meet'}"/>` : fb;
    h += `</g>`;
    const textX = x0 + pw + 12, max = tw - pw - 24 - (pr ? 26 : 0), mid = ty + th / 2;
    h += ctext(c, textX, mid - (big ? 3 : 2), ex.name, { size: big ? 15 : 13.5, weight: 700, anchor: 'start', max });
    h += ctext(c, textX, mid + (big ? 16 : 14), `${TN(sets.length, '{n} set', '{n} sets')}${best ? ` · ${fmtSet(x, best, null, false)}` : ''}`, { size: big ? 12.5 : 11.5, weight: 600, fill: c.ink2, anchor: 'start', max });
    if (pr) h += `<circle cx="${cx_(c, x0 + tw - 22, 0)}" cy="${mid}" r="12" fill="${c.gold[1]}"/>${TROPHY('#1B1000', cx_(c, x0 + tw - 22, 0) - 7.5, mid - 7.5, 0.15)}`;
  });
  if (n > 6) h += ctext(c, 180, 414, T('+{n} more', { n: n - 6 }), { size: 12, weight: 700, fill: c.ink2 });
  return { k: c.k, label: c.label, bg: c.bg1, svg: cardFrame(c, h, defs) };
}
// the muscles worked, big, front and back, with how many sets each got
function cardMuscles(st) {
  const c = cardCtx('muscles', T('Muscles worked')), heat = bodyHeat(st.muscles), n = st.muscles.length;
  let h = `<circle cx="180" cy="230" r="170" fill="url(#${c.id}r)"/>`;
  h += ctext(c, 180, 46, T('Muscles worked').toLocaleUpperCase(LOC), { size: 11.5, weight: 800, fill: c.accent, ls: 1.6, max: 300 });
  h += ctext(c, 180, 70, TN(n, '{n} muscle group', '{n} muscle groups'), { size: 13, weight: 600, fill: c.ink2, max: 300 });
  h += cardBody(c, 'front', heat, 34, 88, 276) + cardBody(c, 'back', heat, 182, 88, 276);
  h += `<rect x="${cx_(c, 110, 140)}" y="378" width="140" height="7" rx="3.5" fill="url(#${c.id}h)"/>`;
  h += ctext(c, 102, 385, T('fewer sets'), { size: 9.5, weight: 700, fill: c.dim, anchor: 'end', max: 80 }) + ctext(c, 258, 385, T('more sets'), { size: 9.5, weight: 700, fill: c.dim, anchor: 'start', max: 80 });
  if (n) h += ctext(c, 180, 410, st.muscles.slice(0, 4).map(([m, k]) => `${MUSCLES[m]} ${trimNum(k, 1)}`).join(' · '), { size: 11.5, weight: 700, max: 312 });
  return { k: c.k, label: c.label, bg: c.bg1, svg: cardFrame(c, h, grad(c.id + 'h', heatCols(c), false) + glow(c.id + 'r', c.hot[1], 0.16)) };
}
// the exercises with some history, as small charts of the best set each time (est. 1RM, reps, time or distance)
function progressRows(st) {
  const prIds = new Set(st.prs.map(p => p.exId)), rows = [];
  for (const id of [...new Set(st.w.ex.filter(x => x.sets.some(s => s.done && s.t !== 'W')).map(x => x.exId))]) {
    const k = getEx(id).k, metric = metricsFor(k)[0][0];
    const pts = exSeries(id, metric, baselineAt(id, st.w.start), st.w.start + 1).slice(-8);
    if (pts.length < 3 || pts[pts.length - 1].wid !== st.w.id) continue;
    const gain = pts[pts.length - 1].y - pts[0].y;
    rows.push({ id, k, metric, pts, gain, rel: pts[0].y ? gain / pts[0].y : 0, pr: prIds.has(id) });
  }
  return rows.sort((a, b) => (b.pr - a.pr) || (b.rel - a.rel)).slice(0, 3);
}
function cardProgress(st, rows) {
  const up = rows.some(r => r.gain > 0), c = cardCtx('progress', up ? T('Getting stronger') : T('Your progress'));
  let h = ctext(c, 180, 46, (up ? T('Getting stronger') : T('Your progress')).toLocaleUpperCase(LOC), { size: 11.5, weight: 800, fill: c.accent, ls: 1.6, max: 300 });
  h += ctext(c, 180, 68, T('Your best set, session by session'), { size: 12.5, weight: 600, fill: c.ink2, max: 300 });
  let defs = grad(c.id + 'a', [c.accent, c.bg1]);
  const rh = Math.min(160, 330 / rows.length);
  rows.forEach((r, i) => {
    const y = 88 + i * rh, ex = getEx(r.id), last = r.pts[r.pts.length - 1];
    h += ctext(c, 28, y + 14, ex.name, { size: 14, weight: 700, anchor: 'start', max: 190 });
    h += ctext(c, 332, y + 14, fmtMetric(r.metric, last.y, r.k), { size: 14, weight: 800, fill: c.accent, anchor: 'end', max: 110 });
    const plus = r.gain > 0 ? gainPlus({ kind: { e1rm: 'Est. 1RM', top: 'Heaviest', reps: 'Most reps', sec: 'Longest', dist: 'Farthest' }[r.metric] || 'Heaviest', now: last.y, was: r.pts[0].y }, r.k) : '';
    h += ctext(c, 332, y + 30, plus ? T('{gain} since {date}', { gain: plus, date: fmtShort(r.pts[0].x) }) : T('Steady since {date}', { date: fmtShort(r.pts[0].x) }), { size: 10.5, weight: 700, fill: plus ? c.good : c.ink2, anchor: 'end', max: 200 });
    // the chart runs left to right in every language, like the app's charts
    const lo = Math.min(...r.pts.map(p => p.y)), hi = Math.max(...r.pts.map(p => p.y)), cy0 = y + 40, ch = rh - 58;
    const X = j => 34 + j * (292 / (r.pts.length - 1)), Y = v => hi === lo ? cy0 + ch / 2 : cy0 + ch - (v - lo) / (hi - lo) * ch;
    const line = r.pts.map((p, j) => `${j ? 'L' : 'M'}${X(j).toFixed(1)} ${Y(p.y).toFixed(1)}`).join('');
    h += `<path d="${line}L${X(r.pts.length - 1).toFixed(1)} ${cy0 + ch + 6}L34 ${cy0 + ch + 6}Z" fill="url(#${c.id}a)" opacity=".28"/>`;
    h += `<path d="${line}" fill="none" stroke="${c.accent}" stroke-width="2.5" stroke-linejoin="round" stroke-linecap="round"/>`;
    h += r.pts.map((p, j) => j === r.pts.length - 1 ? '' : `<circle cx="${X(j).toFixed(1)}" cy="${Y(p.y).toFixed(1)}" r="2.6" fill="${c.bg1}" stroke="${c.accent}" stroke-width="1.6"/>`).join('');
    const lx = X(r.pts.length - 1), ly = Y(last.y), hot = r.pr ? c.gold[1] : c.accent;
    h += `<circle cx="${lx}" cy="${ly.toFixed(1)}" r="9" fill="${hot}" opacity=".3" filter="url(#${c.id}blur)"/><circle cx="${lx}" cy="${ly.toFixed(1)}" r="5" fill="${hot}" stroke="${c.ink}" stroke-width="1.5"/>`;
  });
  return { k: c.k, label: c.label, bg: c.bg1, svg: cardFrame(c, h, defs) };
}
// a rank card: the emblem in its light, the rank, the lift and the set, and how far the next rank is
function rankCard(o, tier, kick, setText, sub, more, k) {
  const t = RK.TIERS[tier], c = cardCtx(k, kick), ex = getEx(o.id), g = `url(#${c.id}t)`;
  // light behind the emblem: a glow, rays, rings and a few glints
  let h = `<circle cx="180" cy="114" r="190" fill="url(#${c.id}r)"/>${rays(180, 114, 220, t.glow, 0.09)}`;
  h += `<g fill="none" stroke="${t.c[1]}"><circle cx="180" cy="114" r="92" stroke-opacity=".22" stroke-width="1.2"/><circle cx="180" cy="114" r="104" stroke-opacity=".35" stroke-width="1.4" stroke-dasharray="1.5 7" stroke-linecap="round"/><circle cx="180" cy="114" r="120" stroke-opacity=".12" stroke-width="1"/></g>`;
  const glint = (x, y, r, op) => `<path d="M${x} ${y - r}Q${x + r * 0.16} ${y - r * 0.16} ${x + r} ${y}Q${x + r * 0.16} ${y + r * 0.16} ${x} ${y + r}Q${x - r * 0.16} ${y + r * 0.16} ${x - r} ${y}Q${x - r * 0.16} ${y - r * 0.16} ${x} ${y - r}Z" fill="#FFFFFF" opacity="${op}"/>`;
  h += glint(70, 64, 6, 0.85) + glint(296, 52, 5, 0.75) + glint(300, 170, 7, 0.9) + glint(58, 176, 4, 0.6) + glint(250, 28, 3.5, 0.6);
  h += rankPic(tier, 88, 22, 184);
  h += ctext({ ...c, rtl: false }, 180, 222, kick.toLocaleUpperCase(LOC), { size: 12, weight: 800, fill: t.c[1], ls: 3, max: 300 });
  h += `<text x="180" y="264" font-size="${fitText(tierName(tier).toLocaleUpperCase(LOC), 312, 44, 900, c.font, 26)[1]}" font-weight="900" fill="${g}" text-anchor="middle" letter-spacing="1">${esc(tierName(tier).toLocaleUpperCase(LOC))}</text>`;
  h += ctext(c, 180, 292, ex.name, { size: 18, weight: 800, max: 312 });
  if (setText) h += ctext(c, 180, 314, setText, { size: 14.5, weight: 700, fill: c.ink2, max: 312 });
  // below: the muscle that earned it, plated in the rank's metal, and how far it is to the next rank
  h += `<rect x="20" y="330" width="320" height="82" rx="16" fill="${c.bg2}" stroke="${c.line}"/>`;
  const box = CROPS[figSex()][thumbCrop(ex)], tx = cx_(c, 28, 66);
  h += `<g clip-path="url(#${c.id}m)"><rect x="${tx}" y="338" width="66" height="66" fill="${c.bg1}"/>${bodyArt(c, BACK_VIEW.has(ex.m) ? 'back' : 'front', [[metalRamp(t), ex.m === 'fullbody' ? FULL_BODY : [ex.m]]], tx, 338, 66, box)}</g>`;
  let y = 354;
  if (sub) { h += ctext(c, 106, y, sub, { size: 11.5, weight: 700, fill: c.ink2, anchor: 'start', max: 222 }); y += 10; }
  if (tier < 8 && o.now.tier === tier) {
    const f = o.now.frac, nx = RK.TIERS[tier + 1];
    h += `<rect x="${cx_(c, 106, 222)}" y="${y}" width="222" height="7" rx="3.5" fill="${c.muscle}"/><rect x="${c.rtl ? CARD_W - 106 - 222 * f : 106}" y="${y}" width="${Math.max(7, 222 * f)}" height="7" rx="3.5" fill="${nx.c[1]}"/>`;
    h += ctext(c, 106, y + 22, rankNext(o), { size: 11, weight: 700, fill: c.ink2, anchor: 'start', max: 222 });
    y += 22;
  }
  if (more) h += ctext(c, 106, Math.min(402, y + 16), more, { size: 10.5, weight: 800, fill: t.c[1], anchor: 'start', max: 222 });
  return { k: c.k, label: c.label, bg: c.bg1, svg: cardFrame(c, h, grad(c.id + 't', [t.c[0], t.c[1], t.c[2]]) + glow(c.id + 'r', t.glow, 0.38) + `<clipPath id="${c.id}m"><rect x="${tx}" y="338" width="66" height="66" rx="12"/></clipPath>`) };
}
// a rank-up, big: the new emblem, the rank, the lift and the set that did it
function cardRankUp(st) {
  const u = st.rankUps[0];
  return rankCard(u.o, u.to, T('Rank up'), u.s ? `${fmtSet(u.x, u.s)}${u.o.b.per && u.o.b.per !== 'total' ? ' ' + perText(u.o.b) : ''}` : '',
    T('from {tier} · est. 1RM {w}', { tier: tierName(u.from), w: fmtW(u.o.load, 1) }), st.rankUps.length > 1 ? TN(st.rankUps.length - 1, 'And {n} more rank-up', 'And {n} more rank-ups') : '', 'rankup');
}
// your muscles by rank, where you started and now, and your overall rank
function cardRanks(st) {
  const c = cardCtx('ranks', T('Ranks')), rows = st.rankRows, all = overallRank(rows), was = overallRank(rows, 'was'), t = RK.TIERS[all.tier];
  let h = `<circle cx="180" cy="70" r="150" fill="url(#${c.id}r)"/>`;
  h += rankPic(all.tier, cx_(c, 22, 80), 28, 80);
  h += ctext(c, 108, 54, T('Overall rank').toLocaleUpperCase(LOC), { size: 10.5, weight: 800, fill: c.ink2, ls: 1.6, anchor: 'start', max: 220 });
  h += ctext(c, 108, 88, tierName(all.tier).toLocaleUpperCase(LOC), { size: 30, weight: 900, fill: t.c[1], anchor: 'start', max: 230 });
  h += ctext(c, 108, 108, TN(rows.length, 'from {n} lift', 'from {n} lifts'), { size: 11.5, weight: 600, fill: c.ink2, anchor: 'start', max: 220 });
  // start and now, front and back
  const fig = (view, mr, x) => bodyArt(c, view, tierGroups(mr), x, 130, 146);
  const mw = muscleRanks(rows, 'was'), mn = muscleRanks(rows), [L, R] = c.rtl ? [186, 22] : [22, 186];
  h += fig('front', mw, L) + fig('back', mw, L + 76) + fig('front', mn, R) + fig('back', mn, R + 76);
  h += `<path d="M${c.rtl ? 186 : 174} 207 l${c.rtl ? -12 : 12} 0 m${c.rtl ? 5 : -5} -5 l${c.rtl ? -5 : 5} 5 l${c.rtl ? 5 : -5} 5" stroke="${c.ink2}" stroke-width="2" fill="none" stroke-linecap="round" stroke-linejoin="round"/>`;
  h += ctext(c, 93, 304, `${TC('Start', 'rank')} · ${was ? tierName(was.tier) : '—'}`, { size: 12, weight: 700, fill: c.ink2, max: 150 });
  h += ctext(c, 267, 304, `${T('Now')} · ${tierName(all.tier)}`, { size: 12, weight: 800, fill: t.c[1], max: 150 });
  // the best three
  rows.slice(0, 3).forEach((o, i) => {
    const y = 330 + i * 26, tt = RK.TIERS[o.now.tier];
    h += `<circle cx="${cx_(c, 34)}" cy="${y - 4}" r="5" fill="${tt.c[1]}"/>`;
    h += ctext(c, 46, y, getEx(o.id).name, { size: 13, weight: 700, anchor: 'start', max: 200 });
    h += ctext(c, 332, y, tierName(o.now.tier) + (o.b.conf === 'rough' ? ' ≈' : ''), { size: 13, weight: 800, fill: tt.c[1], anchor: 'end', max: 100 });
  });
  return { k: c.k, label: c.label, bg: c.bg1, svg: cardFrame(c, h, glow(c.id + 'r', t.glow, 0.28)) };
}
function finCards(st) {
  const out = [], prog = progressRows(st);
  if (st.count || st.mark) out.push(cardMilestone(st));
  if (st.rankUps.length) out.push(cardRankUp(st));
  out.push(cardWorkout(st));
  if (st.prs.length) out.push(cardRecords(st));
  if (st.baselines.length) out.push(cardBaselines(st));
  if (st.rankRows.length) out.push(cardRanks(st));
  out.push(cardExercises(st));
  if (st.muscles.length) out.push(cardMuscles(st));
  if (prog.length) out.push(cardProgress(st, prog));
  out.push(cardStreak(st));
  if (st.cmp && st.cmp.vol) out.push(cardCompare(st));
  return out;
}
// pictures in a card go into the shared picture itself (a picture drawn from SVG can't fetch them); one that
// can't be fetched is swapped for its stand-in
const artData = new Map();
const dataURL = u => artData.get(u) || artData.set(u, fetch(u).then(r => r.ok ? r.blob() : Promise.reject(new Error(r.status))).then(b => new Promise((res, rej) => { const f = new FileReader(); f.onload = () => res(f.result); f.onerror = rej; f.readAsDataURL(b); })).catch(() => null)).get(u);
async function inlineArt(svg) {
  for (const u of new Set([...svg.matchAll(/data-body="1" href="([^"]+)"/g)].map(m => m[1]).filter(u => !u.startsWith('data:')))) {
    const d = await dataURL(u);
    if (d) svg = svg.split(`data-body="1" href="${u}"`).join(`data-body="1" href="${d}"`);
  }
  const urls = [...new Set([...svg.matchAll(/<image data-i="\d+" href="([^"]+)"/g)].map(m => m[1]).filter(u => !u.startsWith('data:')))];
  const got = new Map(await Promise.all(urls.map(async u => [u, await dataURL(u.replace(/&amp;/g, '&'))])));
  const failed = [];
  svg = svg.replace(/<image data-i="(\d+)" href="([^"]+)"/g, (m, i, u) => { if (u.startsWith('data:')) return m; const d = got.get(u); if (d) return `<image data-i="${i}" href="${d}"`; failed.push(i); return `<image data-i="${i}" display="none" href=""`; });
  for (const i of failed) svg = svg.replace(`<g data-fb="${i}" display="none">`, `<g data-fb="${i}">`);
  return svg;
}
// a card as a 1080 × 1350 picture (the size phones share best)
async function cardPNG(cd) {
  const svg = (await inlineArt(cd.svg)).replace(`width="${CARD_W}" height="${CARD_H}"`, `width="${CARD_W * 3}" height="${CARD_H * 3}"`);
  return new Promise((res, rej) => {
    const img = new Image();
    img.onload = () => {
      try {
        const cv = document.createElement('canvas');
        cv.width = CARD_W * 3; cv.height = CARD_H * 3;
        const g = cv.getContext('2d');
        g.fillStyle = cd.bg; g.fillRect(0, 0, cv.width, cv.height);
        g.drawImage(img, 0, 0, cv.width, cv.height);
        cv.toBlob(b => b ? res(b) : rej(new Error('no picture')), 'image/png');
      } catch (e) { rej(e); }
    };
    img.onerror = () => rej(new Error('the card did not draw'));
    img.src = 'data:image/svg+xml;charset=utf-8,' + encodeURIComponent(svg);
  });
}
// the numbers on a card count up as it appears
const COUNT_FMT = { int: v => Math.round(v).toLocaleString(LOC), num: v => trimNum(v, 0), dur: v => fmtDuration(Math.max(60000, v)) };
function countUp(root, delay) {
  if (calm() || !root) return;
  for (const el of root.querySelectorAll('[data-count]')) {
    const to = +el.dataset.count, fmt = COUNT_FMT[el.dataset.fmt], end = el.textContent, t0 = performance.now() + delay;
    if (!fmt || !(to > 0)) continue;
    el.textContent = fmt(0);
    let frames = 0;
    const step = now => {
      if (!el.isConnected) return;
      // done after 1.2 s, or after 240 frames whatever the clock says
      const p = ++frames > 240 ? 1 : Math.min(1, Math.max(0, (now - t0) / 1200));
      el.textContent = p < 1 ? fmt(to * (1 - Math.pow(1 - p, 3))) : end;
      if (p < 1) requestAnimationFrame(step);
    };
    requestAnimationFrame(step);
  }
}
// mode: 'new' a workout just finished (the celebration), 'edit' changes saved, 'past' opened from History
function finishScreen(id, mode = 'new') {
  const w = state.workouts.find(o => o.id === id);
  if (!w) return;
  const st = workoutStory(w), cards = finCards(st), fresh = mode === 'new', past = mode === 'past';
  const mood = st.count || st.mark ? 'milestone' : st.prs.length ? 'pr' : 'done';
  const pick = myName() ? [T('Great work, {name}!', { name: myName() }), T('Strong session, {name}!', { name: myName() }), T('Nice work, {name}!', { name: myName() })] : [T('Great work!'), T('Strong session!'), T('Nice work!'), T('Another one done!')];
  const title = past ? w.name : !fresh ? T('Changes saved') : st.n === 1 ? T('First workout done!') : st.count ? T('Workout #{n}!', { n: st.n })
    : st.prs.length ? TN(st.prs.length, 'New record!', 'New records!') : st.baselines.length ? T('Fresh start!') : pick[[...String(w.id)].reduce((a, ch) => a + ch.charCodeAt(0), 0) % pick.length];
  // under a title that already has the number in it, the workout's name and day instead
  // a fresh start says where in the new block you are
  const bk = blockAt(w.start), bn = workoutsIn(...blockRange(bk)).indexOf(w) + 1;
  const sub = past ? `${fmtDate(w.start)} · ${T('Workout #{n}', { n: st.n })}` : fresh && (st.count || st.n === 1) ? `${w.name} · ${fmtDate(w.start)}`
    : fresh && st.baselines.length && state.blocks.length > 1 && bn > 0 ? `${blkName(bk)} · ${T('session {n}', { n: bn })} · ${w.name}` : `${T('Your workout number {n}', { n: st.n })} · ${w.name}`;
  // who stands on the stage: him, with what this workout trained lit
  const F = finSet(st.muscles, { gold: !!(st.count || st.mark || st.prs.length), show: fresh && !calm() });
  const maxM = st.muscles.length ? st.muscles[0][1] : 1, more = past ? null : tplMore(w), felt = w.feel;
  let cur = 0, timer = null;
  // the light as he locks the pose: a flash, a ring, sparks that drift up, and the cameras going off behind him
  const sparks = Array.from({ length: 14 }, (_, i) => { const a = (i / 14) * Math.PI * 2 + Math.random() * 0.5, d = 90 + Math.random() * 90;
    return `<i style="--x:${Math.round(Math.cos(a) * d)}px; --y:${Math.round(Math.sin(a) * d * 0.85 - 24)}px; --d:${(Math.random() * 0.3).toFixed(2)}s; --s:${(0.5 + Math.random() * 0.7).toFixed(2)}"></i>`; }).join('');
  const snaps = Array.from({ length: 9 }, (_, i) => `<i style="--x:${Math.round((i % 2 ? 72 : 4) + Math.random() * 24)}%; --y:${Math.round(22 + Math.random() * 46)}%; --d:${(0.15 + i * 0.27 + Math.random() * 0.2).toFixed(2)}s"></i>`).join('');
  const pics = new Map();
  const prep = i => { if (cards[i] && !pics.has(i)) pics.set(i, cardPNG(cards[i]).catch(() => null)); return pics.get(i); };
  const def = openSheet({
    cls: 'finish',
    label: title,
    render: () => `<div class="fin" data-mood="${mood}"${fresh ? ' data-fresh' : ''}>
      <div class="fin-light" aria-hidden="true"><div class="fin-glow"></div>${fresh ? '<div class="fin-beams"><i></i><i></i></div>' : ''}</div>
      <header class="fin-top"><button class="fin-btn" data-a="sheetClose" aria-label="${T('Close')}">${icon('x')}</button><button class="fin-btn" data-a="finShare" aria-label="${T('Share')}">${icon('share')}</button></header>
      <div class="sheet-body fin-body">
        <section class="fin-hero">
          ${finStage(w.id, fresh ? `<span class="fin-snaps" aria-hidden="true">${snaps}</span><span class="fin-flash" aria-hidden="true"></span><span class="fin-wave" aria-hidden="true"></span><span class="fin-sparks" aria-hidden="true">${sparks}</span>` : '')}
          <h1 class="fin-title">${title.split(' ').map((wd, i) => `<span class="w" style="--i:${i}">${esc(wd)}</span>`).join(' ')}</h1>
          <p class="fin-sub">${esc(sub)}</p>
        </section>
        <div class="fin-cards" role="region" aria-label="${T('Cards to share')}" tabindex="0">${cards.map((cd, i) => `<figure class="fin-card" data-i="${i}" style="--d:${i * 0.08}s" aria-label="${esc(T('{i} of {n}: {name}', { i: i + 1, n: cards.length, name: cd.label }))}">${cd.svg}</figure>`).join('')}</div>
        ${cards.length > 1 ? `<div class="fin-dots">${cards.map((cd, i) => `<button class="${i ? '' : 'on'}" data-a="finDot" data-i="${i}" aria-label="${esc(cd.label)}" aria-current="${!i}"></button>`).join('')}</div>` : ''}
        ${past ? '' : `<section class="fin-more">
          <div class="fin-feel" data-feel="${w.feel || 0}"><h3 class="fin-h">${T('How did it feel?')}</h3>${feelRow(w)}<div class="fin-words">${feelWords(w)}</div>
            <label class="wnote"><span class="sr">${T('Note')}</span><textarea data-f="wnote" rows="1" placeholder="${T('Anything to remember about today')}">${esc(w.note || '')}</textarea></label></div>
          ${st.prs.length ? `<h3 class="fin-h">${icon('trophy')}${TN(st.prs.length, '{n} new record', '{n} new records')}</h3><ul class="fin-prs">${st.prs.map((p, i) => { const k = getEx(p.exId).k, plus = gainPlus(p, k); return `<li style="--i:${i}"><span><b>${esc(getEx(p.exId).name)}</b><small>${esc(recKind(p.kind))} · ${esc(gainNow(p, k))}</small></span>${plus ? `<em>${esc(plus)}</em>` : ''}</li>`; }).join('')}</ul>` : ''}
          ${st.muscles.length ? `<h3 class="fin-h">${T('Sets per muscle')}</h3><div class="fin-ms">${st.muscles.slice(0, 8).map(([m, n], i) => `<div style="--i:${i}"><span>${esc(MUSCLES[m])}</span><i style="--p:${Math.max(0.06, n / maxM)}"></i><b>${trimNum(n, 1)}</b></div>`).join('')}</div>` : ''}
          <div class="row-btns left">
            ${more && ui.keptTpl !== w.id ? `<button class="btn" data-a="updTpl">${T('Update “{name}” to match', { name: esc(more.t.name) })}</button>` : ''}
            <button class="btn" data-a="saveTpl">${T('Save as new template')}</button>
          </div>
        </section>`}
      </div>
      <footer class="fin-foot"><button class="btn fin-share" data-a="finShare">${icon('share')}${T('Share')}</button><button class="btn primary" data-a="sheetClose">${T('Done')}</button></footer>
    </div>`,
    onInput: el => { if (el.dataset.f === 'wnote') { w.note = el.value; save(); } },
    onClose: () => {
      if (ui.fin === F) ui.fin = null;
      // back on Train, the workout's plate slides onto the week's bar
      if (!fresh) { if (w.feel !== felt) render(); return; }
      ui.plateIn = true;
      if (ui.tab === 'train' && !state.active) window.scrollTo(0, 0);
      render();
      ui.plateIn = false;
      if (ui.tab === 'train' && !calm()) setTimeout(() => { if ($('.barbell.lands')) haptic(); }, 640);
    },
    actions: {
      feel: (b, d) => {
        setFeel(w, +b.dataset.v);
        const box = $('.fin-feel', d.el);
        box.dataset.feel = w.feel || 0;
        for (const f of $$('.feel-row button', box)) { const on = +f.dataset.v === w.feel; f.classList.toggle('on', on); f.setAttribute('aria-pressed', on); }
        const words = $('.fin-words', box);
        words.innerHTML = feelWords(w);
        fadeUp(words);
      },
      // tap a word to add it to the note, tap again to take it out (the text box keeps anything typed)
      // the word goes in as shown; the same word saved in English counts as it too
      wnoteChip: (b, d) => {
        const parts = noteParts(w.note), c = b.dataset.v, en = (WNOTE_CHIPS.find(o => o[1] === c) || [c])[0], same = p => p === c || p === en;
        w.note = (parts.some(same) ? parts.filter(p => !same(p)) : [...parts, c]).join(', ');
        save();
        const t = $('textarea[data-f="wnote"]', d.el);
        if (t) t.value = w.note;
        b.classList.toggle('on', noteHas(w.note, en, c)); b.setAttribute('aria-pressed', b.classList.contains('on'));
      },
      saveTpl: () => templateFromWorkout(w),
      // only what this workout did more goes in; an exercise skipped today stays in the template
      updTpl: b => { b.disabled = true; keepTplChanges({ t: more.t, next: more.next }, T('{name} now matches this workout.', { name: more.t.name })); },
      finDot: b => { const c = $$('.fin-card', def.el)[+b.dataset.i]; if (c) c.scrollIntoView({ behavior: calm() ? 'auto' : 'smooth', inline: 'center', block: 'nearest' }); },
      // the card in view, as a picture: to the share sheet where there is one, or saved as a file
      finShare: async () => {
        const cd = cards[cur], blob = await prep(cur);
        if (!blob) { toast(T('The picture couldn’t be made on this device.')); return; }
        await shareBlob(blob, `lifting-sanity-${fileDay(w.start)}-${cd.k}.png`);
      }
    }
  });
  const el = def.el, strip = $('.fin-cards', el), dots = $$('.fin-dots button', el);
  for (const im of $$('.fin-card image[data-i]', el)) im.addEventListener('error', () => { const fb = im.parentNode.querySelector(`[data-fb="${im.dataset.i}"]`) || im.closest('svg').querySelector(`[data-fb="${im.dataset.i}"]`); im.remove(); if (fb) fb.removeAttribute('display'); });
  // the dot under the card in view; its picture is made while you look at it, ready for Share
  strip.addEventListener('scroll', () => {
    const a = strip.children[0], b = strip.children[1];
    const i = b ? Math.round(Math.abs(strip.scrollLeft) / Math.abs(b.offsetLeft - a.offsetLeft)) : 0;
    if (i !== cur && cards[i]) { cur = i; dots.forEach((d, n) => { d.classList.toggle('on', n === i); d.setAttribute('aria-current', n === i); }); }
    clearTimeout(timer); timer = setTimeout(() => prep(cur), 250);
  }, { passive: true });
  setTimeout(() => prep(0), 1200);
  const still = calm(), fin = $('.fin', el), stage = $('.fin-stage', el);
  if (fresh) {
    const cols = fxColors(mood === 'done' ? 'party' : 'gold'), shells = mood === 'milestone' ? 3 : mood === 'pr' ? 2 : 0;
    const at = (ms, fn) => setTimeout(() => { if (el.isConnected && !el.classList.contains('out')) fn(); }, still ? 0 : ms);
    let until = Infinity;
    // he locks the pose: the flash, confetti from both sides, the fanfare and a stronger tap; then the words and the
    // cards, and fireworks for a record or a milestone
    F.up = () => fin.classList.add('up');
    F.hit = () => {
      if (fin.classList.contains('hit')) return;
      F.done = true; until = performance.now() + 1500;
      fin.classList.add('hit');
      if (F.live && B3.E) B3.E.flex(1.5);
      fanfare(true);
      hapticBurst();
      // from the sides, so neither he nor the words are ever covered
      const top = stage.getBoundingClientRect().bottom, n = mood === 'done' ? 34 : 52;
      confetti(0, top, { n, colors: cols, angle: -Math.PI * 0.36, spread: 0.5, power: 1.35 });
      confetti(innerWidth, top, { n, colors: cols, angle: -Math.PI * 0.64, spread: 0.5, power: 1.35 });
      for (let i = 0; i < shells; i++) at(900 + i * 620, () => firework(stage.getBoundingClientRect(), cols, i % 2 ? 1 : -1));
      countUp($('.fin-card[data-i="' + (cards[0].k === 'milestone' ? 1 : 0) + '"]', el), 700);
      setTimeout(seen, still ? 0 : 900);
      if (F.live && !ui.finTip) { ui.finTip = true; at(1700, () => { if (B3.at === stage && !F.tapped) b3Say(stage, T('Tap for the next pose')); }); }
    };
    finShowtime(F, at);
    // it waits for him only when he's ready to go; whatever happens, the words and the cards come
    const live = !still && b3Can() && B3.st === 'ready';
    at(live ? 4000 : 650, () => { if (F.live) F.skip(); else F.hit(); });
    // a tap while it plays (not on a button) skips to the end of it
    if (!still) fin.addEventListener('pointerdown', e => {
      if (performance.now() > until || e.target.closest('button, textarea')) return;
      // with him on the stage, the first tap brings the pose forward and the next one the rest; without, it all comes at once
      if (!F.done) { F.skip(); if (F.live) return; }
      for (const a of fin.getAnimations({ subtree: true })) if (isFinite(a.effect.getComputedTiming().endTime)) a.finish();
    });
  }
  // the light belongs to the stage: it fades as you scroll away from it
  const scr = $('.fin-body', el), light = $('.fin-light', el);
  if (scr && light) scr.addEventListener('scroll', () => light.style.setProperty('--away', Math.min(1, scr.scrollTop / 420).toFixed(2)), { passive: true });
  // the records and the bars for each muscle come in as they're scrolled to
  function seen() {
    if (!el.isConnected) return;
    const parts = $$('.fin-prs, .fin-ms', el);
    if (still || !window.IntersectionObserver) { parts.forEach(p => p.classList.add('go')); return; }
    const io = new IntersectionObserver(es => { for (const e of es) if (e.isIntersecting) { e.target.classList.add('go'); io.unobserve(e.target); } }, { root: $('.fin-body', el), threshold: 0.25 });
    parts.forEach(p => io.observe(p));
  }
  if (!fresh) seen();
  return def;
}
// one exercise of a workout as a template's entry (old: the entry it replaces, for its note and targets)
function tplExOf(x, old) {
  return {
    exId: x.exId, rest: x.rest, uni: x.uni, ss: x.ss, note: old ? old.note || '' : '', ...(old && old.free ? { free: old.free } : {}),
    sets: x.sets.map((s, j) => {
      const os = old ? old.sets[j] : null;
      const t = { t: s.t, tr: s.tr || (os && os.tr) || (hasReps(getEx(x.exId).k) && s.t !== 'W' ? String(recReps(x, s) || '') : ''), trir: s.trir ?? (os ? os.trir : null) };
      if (s.side) t.side = s.side;
      if (s.w != null) t.tw = s.w;
      return t;
    })
  };
}
function tplExFromWorkout(w, oldTpl) {
  return w.ex.map(x => tplExOf(x, oldTpl ? oldTpl.ex.find(o => o.exId === x.exId) : null));
}
/* ----- a workout that came from a template keeps what you change in it: exercises swapped, added, taken out or moved,
   sets added or taken out. When you finish, it lists the changes and keeps them in the template (Settings: ask, always,
   or never). What it compares against is the workout as it started, so a set you didn't do or an exercise you skipped
   today isn't a change: only what you changed is. ----- */
// an exercise's shape in a workout: what the template would hold for it (not the weights and reps done today)
const exSig = x => JSON.stringify([x.exId, !!x.uni, x.ss || null, x.rest || null, x.sets.map(s => [s.t, s.side || '', s.tr || '', s.trir ?? null, s.tw ?? null])]);
// the shape of a workout as it starts, to compare with when it's finished
function planOf(w, fromTpl) {
  return { tpl: w.tplId, ex: w.ex.map((x, i) => ({ id: x.id, exId: x.exId, sig: exSig(x), n: liftSets(x.sets).length, ti: fromTpl ? i : null })) };
}
const keepMode = () => ['ask', 'always', 'never'].includes(state.settings.tplKeep) ? state.settings.tplKeep : 'ask';
// what changed in a workout from a template since it started, in words, and the template as it would be with the
// changes kept; null when nothing changed (or it isn't from a template, or it's an edit of a past workout)
function tplChanges(w) {
  if (!w || w.mode === 'edit' || !w.tplId) return null;
  const t = tplById(w.tplId);
  if (!t) return null;
  const name = x => getEx(x.exId).name;
  // as it started; a workout begun before this was kept is compared with the template itself
  const base = w.plan0 && w.plan0.tpl === w.tplId ? w.plan0.ex
    : t.ex.map((e, i) => { const x = wexFromTemplate(e); return { id: null, exId: e.exId, sig: exSig(x), n: liftSets(x.sets).length, ti: i }; });
  const used = new Set(), match = new Map();
  for (const x of w.ex) {
    const b = base.find(b => b.id === x.id) || (!w.plan0 && base.find(b => !used.has(b) && b.exId === x.exId));
    if (b && !used.has(b)) { used.add(b); match.set(x, b); }
  }
  // the template entry an exercise of the workout started from (checked: the template may have changed since)
  const tplEntry = b => {
    if (!b) return null;
    if (b.ti != null && t.ex[b.ti] && t.ex[b.ti].exId === b.exId) return t.ex[b.ti];
    const nth = base.filter(o => o.exId === b.exId).indexOf(b);
    return t.ex.filter(e => e.exId === b.exId)[nth] || null;
  };
  const items = [], next = [];
  // replaced after some sets were done: the sets done stay under the old exercise, the new one carries on after it
  const swapped = new Map(w.ex.filter(y => y.swapOf && w.ex.some(x => x.id === y.swapOf)).map(y => [y.swapOf, y]));
  const entryFrom = (x, old, pre = 0) => {
    const same = old && old.exId === x.exId, fresh = same ? wexFromTemplate(old) : null;
    // a set (a left and right pair when one side at a time) repeated for the sets done under the exercise it replaced
    const unit = (x.uni ? x.sets.slice(0, 2) : x.sets.slice(0, 1)).map(s => ({ ...s, tw: null }));
    const sets = [...Array.from({ length: pre }, () => unit).flat(), ...x.sets];
    return {
      exId: x.exId, rest: fresh && fresh.rest === x.rest ? old.rest : x.rest, uni: fresh && fresh.uni === x.uni ? old.uni : x.uni, ss: x.ss || null,
      note: same ? old.note || '' : '', ...(same && old.free ? { free: old.free } : {}),
      sets: sets.map(s => ({ t: s.t, tr: s.tr || '', trir: s.trir ?? null, ...(s.side ? { side: s.side } : {}), ...(s.tw != null ? { tw: s.tw } : {}) }))
    };
  };
  for (const x of w.ex) {
    if (swapped.has(x.id)) continue;
    const b = match.get(x), old = tplEntry(b);
    const src = x.swapOf ? w.ex.find(o => o.id === x.swapOf) : null;
    if (src) {
      const sb = match.get(src), sold = tplEntry(sb);
      items.push(T('{old} → {new}', { old: name(src), new: name(x) }));
      next.push({ ...entryFrom(x, null, liftSets(src.sets).length), ss: src.ss || null, rest: sold ? sold.rest : x.rest });
      continue;
    }
    if (!b) { items.push(T('Added {name}', { name: name(x) })); next.push(entryFrom(x, null)); continue; }
    if (b.exId !== x.exId) { items.push(T('{old} → {new}', { old: getEx(b.exId).name, new: name(x) })); next.push({ ...entryFrom(x, null), rest: old ? old.rest : x.rest }); continue; }
    if (b.sig === exSig(x)) { next.push(old || entryFrom(x, null)); continue; }
    const n = liftSets(x.sets).length;
    items.push(n !== b.n ? TN(n, '{name}: {was} → {n} set', '{name}: {was} → {n} sets', { name: name(x), was: b.n }) : T('{name}: sets changed', { name: name(x) }));
    next.push(entryFrom(x, old));
  }
  for (const b of base) if (!used.has(b)) items.push(T('Took out {name}', { name: getEx(b.exId).name }));
  // the exercises that were there from the start, in a different order
  const kept = w.ex.filter(x => match.has(x) && !swapped.has(x.id)).map(x => base.indexOf(match.get(x)));
  if (kept.some((v, i) => i && v < kept[i - 1])) items.push(T('New order'));
  if (!items.length) return null;
  tidySupersets(next);
  return { t, items, next };
}
// keep the changes in the template, with a way back
function keepTplChanges(ch, msg) {
  if (!ch || !state.templates.includes(ch.t)) return;
  const before = ch.t.ex;
  ch.t.ex = ch.next;
  save(); render();
  toast(msg || T('“{name}” now has today’s changes.', { name: ch.t.name }), { label: T('Undo'), fn: () => { if (state.templates.includes(ch.t)) { ch.t.ex = before; save(); render(); } } });
}
// the list of changes on the finish question, with the switch to keep them
function changesHTML(ch, mode) {
  return `<div class="keep-tpl"><p class="eyebrow">${icon('edit')}${T('You changed')}</p><ul>${ch.items.map(i => `<li>${esc(i)}</li>`).join('')}</ul>
    ${mode === 'always' ? `<p class="muted small">${T('They go into “{name}”, so they’re there next time.', { name: esc(ch.t.name) })}</p>`
      : `<div class="keep-row"><span id="keepLbl"><b>${T('Keep them in “{name}”', { name: esc(ch.t.name) })}</b><small>${T('So they’re there next time.')}</small></span><button class="switch on" role="switch" aria-checked="true" aria-labelledby="keepLbl" data-a="keepTog" data-f="keepTpl"><span></span></button></div>`}</div>`;
}
// a note when exercises are added: they go at the end, and can be moved from here
function addedNote(w, added) {
  const last = added[added.length - 1];
  if (A() === w && w.ex.length > 1 && w.ex.includes(last)) toast(T('Added at the end.'), { label: T('Move'), fn: () => { if (A() === w && w.ex.includes(last)) orderSheet(last.id); } });
}
function templateFromWorkout(w) {
  inputSheet({
    title: T('Save as template'), label: T('Template name'), value: w.name, ok: T('Save template'),
    onOk: name => {
      const t = { id: uid(), name: name || w.name, note: '', ex: tplExFromWorkout(w, null), created: Date.now() };
      state.templates.push(t); save(); render(); toast(T('Saved “{name}” to your templates.', { name: t.name }));
    }
  });
}

/* ============================== Workout screen ============================== */

function supersetGroups(w) {
  const groups = [];
  w.ex.forEach((x, i) => {
    if (!x.ss) return;
    const last = groups[groups.length - 1];
    if (last && last.ss === x.ss && last.idx[last.idx.length - 1] === i - 1) last.idx.push(i);
    else groups.push({ ss: x.ss, idx: [i] });
  });
  return groups.filter(g => g.idx.length > 1).map((g, n) => ({ ...g, letter: window.AR_TERMS ? 'أبجدهوزحطي'[n] || String(n + 1) : String.fromCharCode(65 + n) }));
}
function ssInfo(w, i) {
  for (const g of supersetGroups(w)) { const k = g.idx.indexOf(i); if (k >= 0) return { g, k, label: g.letter + (k + 1) }; }
  return null;
}
const exComplete = x => x.sets.length > 0 && x.sets.every(s => s.done);

function renderWorkout(resetScroll) {
  const el = $('#workout');
  const w = A();
  if (!w || ui.woHidden) {
    if (woFx && woFx.kind === 'rise') woFxEnd();
    const leaving = !el.hidden && !woFx && canMove() && !ui.woQuiet;
    document.body.classList.remove('wo-open'); woLock(false);
    ui.kp = null; renderKeypad();
    renderMini(); renderRest();
    if (leaving) woDrop(el);
    else if (!woFx) { el.hidden = true; el.innerHTML = ''; }
    return;
  }
  // opening while the screen is still on its way down: that ends now, and it comes back up from the bar
  if (woFx && woFx.kind === 'drop') woFxEnd();
  const mini = $('#mini'), opening = el.hidden, from = opening && !mini.hidden ? mini.getBoundingClientRect() : null;
  const main = $('.wo-main', el);
  const sc = main ? main.scrollTop : 0;
  if (w.cur == null || w.cur >= w.ex.length) w.cur = Math.max(0, w.ex.length - 1);
  tidySupersets(w.ex);
  syncPads(w);
  const P = workoutParts(w);
  if (!resetScroll && !el.hidden && el.dataset.wk === P.key && $('.wo', el)) {
    // same layout: replace only the parts that changed (checking a set redraws one card, not all of them)
    swapPart($('.wo-h', el), P.head);
    swapPart($('.wo-prog', el), P.prog);
    const nav = $('.wo-nav', el), sl = nav ? nav.scrollLeft : 0;
    if (swapPart(nav, P.nav)) $('.wo-nav', el).scrollLeft = sl;
    const cards = $$('.wo-main > .exc', el);
    P.cards.forEach((h, n) => { if (cards[n]) swapPart(cards[n], h); });
  } else {
    // pictures already on screen are put back as they were, so they don't blink each time a set is checked
    const shown = imgsBySrc(el);
    el.innerHTML = workoutHTML(w, P);
    keepImgs(el, shown);
    el.dataset.wk = P.key;
    $('.wo-h', el)._h = P.head; $('.wo-prog', el)._h = P.prog; $('.wo-nav', el)._h = P.nav;
    $$('.wo-main > .exc', el).forEach((c, n) => { c._h = P.cards[n]; });
  }
  ui.flash = null; ui.flashEx = null;
  el.hidden = false;
  document.body.classList.add('wo-open'); woLock(true);
  const m2 = $('.wo-main', el);
  if (m2) {
    // in the list, starting over (reopening the app, switching layout, adding exercises) lands on the current exercise
    const card = resetScroll && state.settings.view !== 'focus' && w.cur > 0 ? $('#exc-' + w.cur, el) : null;
    m2.scrollTop = card ? 0 : resetScroll ? 0 : sc;
    if (card) m2.scrollTop = card.getBoundingClientRect().top - m2.getBoundingClientRect().top - 8;
  }
  navTo(w.cur, false);
  renderKeypad();
  markKpCell(false);
  renderMini();
  renderRest();
  if (opening) woRise(el, from);
}
// the number pad and the RIR picker remember their set by id: adding, deleting or moving sets never sends typing to another set
function kpOpen(e, s, f) {
  const x = A().ex[e];
  return { e, s, f, buf: null, fresh: true, xid: x.id, sid: x.sets[s] && x.sets[s].id };
}
function syncPads(w) {
  const find = (xid, sid) => { const e = w.ex.findIndex(x => x.id === xid); const s = e < 0 ? -1 : w.ex[e].sets.findIndex(o => o.id === sid); return s < 0 ? null : [e, s]; };
  if (ui.kp && ui.kp.sid) { const at = find(ui.kp.xid, ui.kp.sid); if (at) [ui.kp.e, ui.kp.s] = at; else ui.kp = null; }
  if (ui.effOpen && ui.effSid) { const at = find(ui.effSid[0], ui.effSid[1]); ui.effOpen = at ? at.join(':') : null; if (!at) ui.effSid = null; }
}
// superset ids only on exercises next to each other: a group that got split up gets fresh ids, a lone leftover none
function tidySupersets(list) {
  const seen = new Set();
  for (let i = 0; i < list.length;) {
    const id = list[i].ss;
    if (!id) { i++; continue; }
    let j = i;
    while (j < list.length && list[j].ss === id) j++;
    const nid = seen.has(id) ? uid() : id;
    seen.add(id);
    for (let n = i; n < j; n++) list[n].ss = j - i > 1 ? nid : null;
    i = j;
  }
}
// link an exercise with the next one (joining the next one's group, if it has one)
function linkNext(list, i) {
  tidySupersets(list);
  const a = list[i], b = list[i + 1], id = a.ss || uid(), old = b.ss;
  for (let n = i + 1; n < list.length && (n === i + 1 || (old && list[n].ss === old)); n++) list[n].ss = id;
  a.ss = id;
}
// break the link after exercise i; each side stays a superset if it still has two or more
function unlinkNext(list, i) {
  const id = list[i].ss, nid = uid();
  for (let n = i + 1; n < list.length && list[n].ss === id; n++) list[n].ss = nid;
  tidySupersets(list);
}
// swap one part of the workout screen for new markup if it changed, keeping the pictures already showing (no blink)
function swapPart(old, html) {
  if (!old || old._h === html) return false;
  const t = document.createElement('template');
  t.innerHTML = html;
  const nn = t.content.firstElementChild;
  keepImgs(nn, imgsBySrc(old));
  old.replaceWith(nn);
  nn._h = html;
  return true;
}
// the exercise strip follows the current exercise, sideways only (never moves the page up or down)
function navTo(i, smooth) {
  const nav = $('#workout .wo-nav');
  if (!nav) return;
  for (const b of nav.querySelectorAll('.nav-ex[data-i]')) b.classList.toggle('cur', +b.dataset.i === i);
  const b = nav.querySelector(`.nav-ex[data-i="${i}"]`);
  // centred by how far it is from the middle, which works the same reading left to right or right to left
  if (b) { const nr = nav.getBoundingClientRect(), br = b.getBoundingClientRect(); nav.scrollTo({ left: nav.scrollLeft + br.left + br.width / 2 - (nr.left + nr.width / 2), behavior: smooth ? 'smooth' : 'auto' }); }
}
// list layout: the exercise you're looking at becomes the current one, so closing and reopening the app comes back to it
let curRaf = 0;
function trackCur() {
  curRaf = 0;
  const w = A(), main = $('#workout .wo-main');
  if (!w || !main || state.settings.view === 'focus' || ui.woHidden) return;
  const line = main.getBoundingClientRect().top + main.clientHeight * 0.3;
  let at = 0;
  for (const c of main.querySelectorAll('.exc[data-e]')) { if (c.getBoundingClientRect().top <= line) at = +c.dataset.e; else break; }
  if (at !== w.cur && at < w.ex.length) { w.cur = at; save(); navTo(at, true); }
}
document.addEventListener('scroll', ev => { if (ev.target.classList && ev.target.classList.contains('wo-main') && !curRaf) curRaf = requestAnimationFrame(trackCur); }, { capture: true, passive: true });
// the workout screen in parts (header, progress, exercise strip, one card per exercise), so a redraw can swap only what changed
function workoutParts(w) {
  const editing = w.mode === 'edit';
  const focus = state.settings.view === 'focus';
  const { done, total } = woTally(w);
  // the sets-done count bumps when a check completes a set (both sides of a pair)
  const bump = ui.flash && w.ex.some(x => { const s = x.sets.find(o => o.id === ui.flash), m = s && partnerOf(x, s); return s && s.t !== 'W' && s.done && (!m || m.done); });
  const num = editing && w.editOf ? sessionNumber(state.workouts.find(o => o.id === w.editOf)) : nextSession();
  const prN = editing ? 0 : woPRCount(w);
  const head = `<header class="wo-h">
    <button class="icon-btn" data-a="woMin" aria-label="${T('Minimize workout')}">${icon('down')}</button>
    <div class="wo-title"><button class="wo-name" data-a="woRename">${esc(w.name)}</button>
      <div class="wo-meta">${editing ? `<span>${esc(fmtDate(w.start))} · ${fmtDuration((w.end || w.start) - w.start)}</span>` : `<span class="clock" data-clock>${fmtClock((Date.now() - w.start) / 1000)}</span>`}<span>${T('Session #{n}', { n: num })}</span><span>${T('<b class="{bump}">{done}</b>/{total} sets', { bump: bump ? 'bump' : '', done, total })}</span><span>${fmtVol(workoutVolume(w))}</span>${prN ? `<span class="wo-prs" aria-label="${esc(TN(prN, '{n} new record', '{n} new records'))}">${icon('trophy')}<b class="${ui.prBump && ui.flash === ui.prBump ? 'bump' : ''}">${prN}</b></span>` : ''}</div></div>
    ${editing ? '' : `<button class="icon-btn" data-a="woRest" aria-label="${T('Start a rest timer')}">${icon('timer')}</button>`}
    <button class="icon-btn" data-a="woMenu" aria-label="${T('Workout options')}">${icon('dots')}</button>
    <button class="btn primary" data-a="woFinish">${editing ? T('Save') : T('Finish')}</button>
  </header>`;
  const prog = `<div class="wo-prog" aria-hidden="true">${w.ex.map((x, i) => {
    const t = x.sets.length, d = x.sets.filter(s => s.done).length;
    return `<span class="${i === w.cur ? 'cur' : ''} ${t && d === t ? 'full' : ''}"><i style="width:${t ? Math.round(d / t * 100) : 0}%"></i></span>`;
  }).join('')}</div>`;
  const nav = `<nav class="wo-nav" aria-label="${T('Exercises')}">${w.ex.map((x, i) => {
      const ss = ssInfo(w, i), { done: d, total: t } = setTally(x);
      return `<button class="nav-ex ${i === w.cur ? 'cur' : ''} ${exComplete(x) ? 'complete' : ''} ${ui.flashEx === x.id ? 'done-now' : ''} ${ss ? 'ss' : ''}" data-a="woGo" data-i="${i}">
        ${thumb(x.exId, 'sm nav-pic')}<span class="nav-txt"><span class="nav-name">${esc(getEx(x.exId).name)}</span><span class="nav-bar"><i style="width:${t ? Math.round(d / t * 100) : 0}%"></i></span></span><span class="nav-n">${exComplete(x) ? icon('check') : ss ? ss.label : `${d}/${t}`}</span></button>`;
    }).join('')}<button class="nav-ex add" data-a="woAddEx">${icon('plus')}<span class="nav-name">${T('Add exercise')}</span></button>${w.ex.length > 1 ? `<button class="nav-ex add order" data-a="woOrder">${icon('order')}<span class="nav-name">${T('Reorder')}</span></button>` : ''}</nav>`;
  const cards = !w.ex.length ? [] : focus ? [exCardHTML(w, w.cur, true)] : w.ex.map((x, i) => exCardHTML(w, i, false));
  // what decides the layout: anything else can be updated card by card
  const tip = tipHTML('workout');
  const key = [focus ? 'f' + w.cur : 'l', w.ex.map(x => x.id).join(','), editing ? 'e' : '', tip ? 't' : ''].join('|');
  return { focus, head, prog, nav, cards, key, tip };
}
function workoutHTML(w, P = workoutParts(w)) {
  let h = `<div class="wo ${P.focus ? 'focus' : 'list'}">${P.head}${P.prog}<div class="wo-body">${P.nav}<div class="wo-main">${P.tip || ''}`;
  if (!w.ex.length) {
    h += `<div class="wo-empty"><h2>${T('Add your first exercise')}</h2><p class="muted">${TN(LIB.length, 'Search {n} exercises or create your own.', 'Search {n} exercises or create your own.', { n: LIB.length.toLocaleString(LOC) })}</p><button class="btn primary big" data-a="woAddEx">${icon('plus')}${T('Add exercises')}</button></div>`;
  } else {
    h += P.cards.join('');
    if (!P.focus) h += `<div class="add-ex"><button class="btn wide" data-a="woAddEx">${icon('plus')}${T('Add exercises')}</button>${w.ex.length > 1 ? `<button class="btn wide" data-a="woOrder">${icon('order')}${T('Reorder')}</button>` : ''}</div>`;
  }
  h += `<div class="wo-spacer"></div></div></div></div>`;
  return h;
}
function exCtx(w, x) {
  const lp = lastPerf(x.exId, w.start, w.editOf || w.id);
  const cat = o => (o.t === 'W' ? 'W' : 'N') + (o.side || '');
  const prevSets = x.sets.map((s, j) => {
    if (!lp) return null;
    const isW = s.t === 'W', done = lp.x.sets.filter(o => o.done);
    const k = x.sets.slice(0, j).filter(o => cat(o) === cat(s)).length;
    // same side if last time was logged that way, otherwise the matching set either way
    return done.filter(o => cat(o) === cat(s))[k]
      || done.filter(o => (o.t === 'W') === isW && (s.side ? !o.side : o.side === 'L'))[k] || null;
  });
  // the first session after a reset: last time's weights, lighter if the block (or the exercise) starts lighter
  return { lp, prevSets, suggest: suggestion(x, lp), prs: livePRs(w, x), load: lp && lp.archived && w.mode !== 'edit' ? restartLoad(x.exId) : 1 };
}
// an exercise's first session after a reset: today sets the bar, and the weights may start lighter
function freshNote(x, ctx) {
  const own = exResetSince(x.exId), b = curBlock(), k = getEx(x.exId).k;
  const ws = ctx.lp.x.sets.filter(o => o.done && o.t !== 'W' && o.w > 0).map(o => o.w), top = !ws.length ? 0 : k === 'aw' ? Math.min(...ws) : Math.max(...ws);
  const what = own ? T('Fresh start for this exercise') : T('{name} · fresh start', { name: esc(blkName(b)) });
  const v = { p: Math.round((1 - ctx.load) * 100), from: esc(fmtW(top)), to: esc(fmtW(lighterW(top, ctx.load, k))) };
  const light = !(ctx.load < 1 && hasWeight(k) && top > 0) ? '' : k === 'aw' ? T('More help to start: {from} → <b>{to}</b> of assistance.', v) : T('Weights start {p}% lighter: {from} → <b>{to}</b>.', v);
  return `<div class="fresh-note">${icon('reset')}<div><b>${what}</b><span>${T('Today sets your new baseline; records count again from your next session. “Previous” is your last session, {date}.', { date: esc(fmtShort(ctx.lp.w.start)) })}${light ? ' ' + light : ''}</span></div></div>`;
}
function suggestion(x, lp) {
  const k = getEx(x.exId).k;
  if (!lp || lp.archived || k !== 'wr') return null; // nothing from before a reset or a new block
  const range = x.sets.map(s => s.tr).find(tr => /^\d+\s*[-–]\s*\d+$/.test(tr || ''));
  if (!range) return null;
  const [lo, hi] = range.split(/[-–]/).map(Number);
  const work = lp.x.sets.filter(s => s.done && !NO_RECORD.has(s.t) && s.t !== 'D');
  if (!work.length || !work.every(s => minReps(lp.x, s) >= hi)) return null;
  const top = Math.max(...work.map(s => s.w || 0));
  if (!top) return null;
  return { w: top + toKg(state.settings.step), r: lo, hi };
}
// set types that follow last time's set rather than the "add weight" tip (lighter or partial by design)
const NO_SUGGEST = new Set(['W', 'B', 'D', 'P', 'E']);
function placeholder(x, j, ctx) {
  const s = x.sets[j], prev = ctx.prevSets[j], out = {}, k = getEx(x.exId).k;
  const sameSide = o => (o.side || '') === (s.side || '');
  // what you did earlier today in a set of the same type; warm-ups ramp up, so last time's warm-up wins for them
  const today = s.t === 'W' && prev ? null : x.sets.slice(0, j).reverse().find(o => o.done && o.t === s.t && sameSide(o));
  const mate = partnerOf(x, s);
  const sug = ctx.suggest && !NO_SUGGEST.has(s.t) ? ctx.suggest : null;
  if (prev) for (const f of ['w', 'r', 'sec', 'dist']) if (prev[f] != null) out[f] = prev[f];
  if (prev && ctx.load < 1) out.w = lighterW(out.w, ctx.load, k);
  if (sug) { out.w = sug.w; out.r = sug.r; }
  if (today) {
    if (today.w != null) out.w = today.w;
    for (const f of ['r', 'sec', 'dist']) if (out[f] == null && today[f] != null) out[f] = today[f];
  }
  if (out.w == null && s.tw != null) out.w = s.tw;
  // a drop set comes down from the set just before it, unless last time's matching set was a drop set too
  const before = s.t === 'D' ? x.sets.slice(0, j).reverse().find(o => o.done && o.t !== 'W' && sameSide(o)) : null;
  if (before && before.w != null && !(prev && prev.t === 'D')) {
    const step = toKg(state.settings.step) || 1;
    out.w = Math.max(step, Math.round(before.w * 0.8 / step) * step);
  }
  // the second side usually uses the weight the first side just did
  if (mate && mate.done && mate.w != null && x.sets.indexOf(mate) < j) out.w = mate.w;
  if (s.tr) {
    const n = parseInt(s.tr, 10);
    // "120s" is 120 seconds and "1:30" a time; a plain number is seconds for a timed exercise, reps otherwise
    const sec = /^\d+\s*s$/.test(s.tr) ? n : s.tr.includes(':') ? parseTime(s.tr) : (k === 'dur' || k === 'wdur') && /^\d+$/.test(s.tr) ? n : null;
    if (sec != null) { if (out.sec == null) out.sec = sec; }
    else if (n && out.r == null) out.r = n;
  }
  return out;
}
// one-side exercises: each side its own row ('rows'), or one row with reps for each side ('one')
const uniStyle = x => (state.exPrefs[x.exId] || {}).uniStyle || state.settings.uniStyle || 'rows';
const isCompact = x => uniStyle(x) === 'one' && x.sets.some(s => s.side);
function setCols(k, eff, two) {
  const c = ['var(--c-badge)', 'minmax(0,1fr)'];
  if (hasWeight(k)) c.push('var(--c-w)');
  if (hasReps(k)) c.push(two ? 'var(--c-r2) var(--c-r2)' : 'var(--c-r)');
  if (hasDist(k)) c.push('var(--c-w)');
  if (hasTime(k)) c.push('var(--c-t)');
  if (eff && hasReps(k)) c.push('var(--c-e)');
  c.push('var(--c-check)');
  return c.join(' ');
}
function exCardHTML(w, i, focus) {
  const x = w.ex[i], ex = getEx(x.exId), k = ex.k, ctx = exCtx(w, x);
  const effOn = state.settings.effort !== 'off' && hasReps(k);
  const ss = ssInfo(w, i);
  const work = liftSets(x.sets).filter(s => s.t !== 'W');
  const target = work.length ? `${work[0].tr ? `${work.length} × ${work[0].tr.replace('-', '–')}` : TN(work.length, '{n} set', '{n} sets')}${work[0].trir != null && effOn ? ` · ${effName()} ${effDisp(work[0].trir)}` : ''}` : '';
  let h = `<article class="exc ${exComplete(x) ? 'complete' : ''} ${ui.flashEx === x.id ? 'done-now' : ''}" data-e="${i}" id="exc-${i}">
    ${exHero(x.exId, i)}
    <div class="exc-h">
      <div class="exc-t"><p class="eyebrow">${focus ? T('Exercise {i} of {n}', { i: i + 1, n: w.ex.length }) + ' · ' : ''}${esc(MUSCLES[ex.m])} · ${esc(EQUIP[ex.eq])}${ss ? ` · <span class="ss-tag">${T('Superset {label}', { label: ss.label })}</span>` : ''}</p>
        <h2><button class="exc-name" data-a="exInfo" data-e="${i}">${esc(ex.name)}</button></h2>
        <p class="exc-sub">${target ? `<span>${esc(target)}</span>` : ''}<button class="chip ${x.note ? 'on' : ''}" data-a="noteOpen" data-e="${i}">${icon('note')}${T('Note')}</button><button class="chip ${setupOf(x.exId) ? 'on' : ''}" data-a="setupOpen" data-e="${i}">${icon('pin')}${T('Setup')}</button><button class="chip" data-a="exRest" data-e="${i}">${icon('timer')}${T('Rest {time}', { time: fmtRest(x.rest || state.settings.rest) })}</button>${exResetSince(x.exId) ? `<button class="chip fresh" data-a="exInfo" data-e="${i}">${icon('reset')}${T('Fresh since {date}', { date: esc(fmtShort(exResetSince(x.exId))) })}</button>` : ''}${hasReps(k) && (x.uni || ex.uni) ? `<button class="chip ${x.uni ? 'on' : ''}" data-a="exUni" data-e="${i}">${icon('side')}${x.uni ? (uniStyle(x) === 'one' ? T('Left and right, one row') : T('Left and right')) : T('Both sides together')}</button>` : ''}</p></div>
      <button class="icon-btn" data-a="exMenu" data-e="${i}" aria-label="${T('Options for {name}', { name: esc(ex.name) })}">${icon('dots')}</button>
    </div>`;
  h += notesHTML(i, x, ctx);
  h += rankHint(w, x, i);
  if (ctx.suggest) h += `<p class="hint good">${icon('up')}<span>${T('Last time you hit {n}+ reps on every set. Try <b>{w}</b> today.', { n: ctx.suggest.hi, w: esc(fmtW(ctx.suggest.w)) })}</span></p>`;
  else if (ctx.lp && ctx.lp.archived) h += freshNote(x, ctx);
  const two = isCompact(x), f1 = firstSide(x), del = ui.delMode === x.id;
  h += `<div class="sets ${del ? 'deleting' : ''}" style="--cols:${setCols(k, effOn, two)}"><div class="set-row head"><span>${TC('Set', 'column')}</span><span>${T('Previous')}</span>`;
  if (hasWeight(k)) h += `<span>${esc(weightLabel(k))}</span>`;
  if (hasReps(k)) h += two ? `<span class="hs-${f1}">${T('{side} reps', { side: f1 })}</span><span class="hs-${otherSide(f1)}">${T('{side} reps', { side: otherSide(f1) })}</span>` : `<span>${T('Reps')}</span>`;
  if (hasDist(k)) h += `<span>${distUnit(k)}</span>`;
  if (hasTime(k)) h += `<span>${T('Time')}</span>`;
  if (effOn) h += `<span>${effName()}</span>`;
  h += `<span class="sr">${T('Done')}</span></div>`;
  x.sets.forEach((s, j) => {
    const head = s.side && isPairTail(x.sets, j + 1), tail = s.side && isPairTail(x.sets, j);
    if (two && tail) return;
    if (two && head) { h += oneRowHTML(i, x, j, k, ctx, effOn); return; }
    if (head) h += `<div class="pair ${s.side === 'R' ? 'r-first' : ''} ${s.done && x.sets[j + 1].done ? 'done' : ''}">`;
    h += setRowHTML(i, x, j, k, ctx, effOn, two);
    if (tail) h += `</div>`;
  });
  const anyDone = x.sets.some(s => s.done);
  h += `</div>${del ? `<p class="hint del-hint">${icon('trash')}<span>${T('Tap <b>Delete</b> on a set to remove it. Any time, you can also swipe a set to the left.')}</span></p>` : ''}<div class="exc-actions">
    <div class="set-ctl"><button class="btn add" data-a="addSet" data-e="${i}">${icon('plus')}${T('Add set')}</button><button class="btn del-btn ${del ? 'on' : ''}" data-a="delMode" data-e="${i}" ${x.sets.length || del ? '' : 'disabled'} aria-pressed="${del}">${icon(del ? 'check' : 'trash')}${del ? T('Done') : T('Delete')}</button></div>
    <button class="btn ghost" data-a="repeatSet" data-e="${i}" ${anyDone ? '' : 'disabled'}>${icon('repeat')}${T('Repeat last')}</button>
    <button class="btn ghost" data-a="addWarm" data-e="${i}">${icon('flame')}${T('Warm-ups')}</button>${BAR_EQUIP.has(ex.eq) ? `<button class="btn ghost" data-a="plates" data-e="${i}">${icon('plate')}${T('Plates')}</button>` : ''}</div>`;
  if (focus) {
    const nxt = nextExIndex(w, i);
    h += `<div class="exc-nav"><button class="btn" data-a="woPrev" ${i === 0 ? 'disabled' : ''}>${icon('left')}${T('Previous')}</button>
      ${i < w.ex.length - 1 ? `<button class="btn next ${exComplete(x) ? 'primary' : ''}" data-a="woNext"><span>${T('Next: {name}', { name: esc(getEx(w.ex[nxt == null ? i + 1 : nxt].exId).name) })}</span>${icon('right')}</button>`
        : `<button class="btn next ${exComplete(x) ? 'primary' : ''}" data-a="woFinish"><span>${w.mode === 'edit' ? T('Save workout') : T('Finish workout')}</span>${icon('check')}</button>`}</div>`;
  }
  return h + `</article>`;
}
// the picture across the top of an exercise: your photo, the movement (live in 3D where it can be), or its muscles
function exHero(exId, i) {
  const ex = getEx(exId), photo = photos.get(exId), art = photo ? null : artOf(exId), note = art ? artNote(exId) : '', live = !photo && b3Hero(exId);
  // moving: start and finish in one place, one fading into the other through the rep; still: side by side
  const mv = art && motionOn();
  const inner = photo ? `<img class="own" src="${photo}" alt="${T('Your photo of {name}', { name: esc(ex.name) })}">`
    : art ? `<span class="hero-pic${mv ? '' : ' two'}"${mv ? ' data-mv="pic"' : ''}>${artFrames(exId, art, ex.name)}</span>`
    : heroMaps(ex);
  return `<button class="exc-hero ${photo ? 'photo' : art ? 'art' : 'maps'}"${live ? ` data-b3="hero" data-ex="${esc(exId)}"` : ''} data-a="exInfo" data-e="${i}" data-callout="TGT:${esc(MUSCLES[ex.m].toUpperCase())} // ${esc(EQUIP[ex.eq].toUpperCase())}" aria-label="${T('How to do {name}', { name: esc(ex.name) })}">${inner}<span class="hero-lb">${note ? `<span class="hero-note">${T('Shown: {name}', { name: esc(note) })}</span>` : ''}${scoreOf(exId) != null ? `<span class="hero-tag">${icon('flask', 'inline')} ${note ? T('Est. {score}/10', { score: scoreOf(exId) }) : T('Est. {score}/10 · how it works', { score: scoreOf(exId) })}</span>` : art ? `<span class="hero-tag">${T('How to')}</span>` : ''}</span></button>`;
}
// the part of the body the exercise works, front and back, big
const heroMaps = ex => `<span class="hero-maps">${figure('front', ex, thumbCrop(ex), true)}${figure('back', ex, thumbCrop(ex), true)}</span>`;
// last session's set in the Previous column: weight and reps whole, how hard it was under them (beside them when small)
function lastText(x, s, k, small) {
  if (small || s.rir == null || !hasReps(k) || state.settings.effort === 'off') return esc(fmtSet(x, s, k));
  return `<span>${esc(fmtSet(x, s, k, false))}</span><small>${esc(`${effDisp(s.rir)} ${effName()}`)}</small>`;
}
function setRowHTML(i, x, j, k, ctx, effOn, two) {
  const s = x.sets[j], ph = placeholder(x, j, ctx), prev = ctx.prevSets[j], prs = ctx.prs[j] || [];
  const pad = useKeypad();
  const inp = (f, val, pv, mode, aria) => pad
    ? `<button class="cell${val === '' ? ' empty' : ''}" data-a="kp" data-f="${f}" data-e="${i}" data-s="${j}" data-ph="${esc(pv)}" aria-label="${esc(aria)}">${val !== '' ? esc(val) : `<span class="ph">${esc(pv)}</span>`}</button>`
    : `<input class="cell" data-f="${f}" data-e="${i}" data-s="${j}" inputmode="${mode}" enterkeyhint="done" autocomplete="off" value="${esc(val)}" placeholder="${esc(pv)}" aria-label="${esc(aria)}">`;
  const n = s.side ? (s.side === 'L' ? T('left side') : T('right side')) : T('set {n}', { n: j + 1 });
  const above = s.done ? null : setAbove(x, j);
  const cls = ['set-row', s.done ? 'done' : '', s.t === 'W' ? 'warm' : '', s.side ? 'side-' + s.side : '', s.done && ui.flash === s.id ? 'just' : '', prs.length && s.done && ui.flash === s.id ? 'pr-hit' : ''].join(' ');
  let h = `<div class="row-wrap"><button class="row-del" data-a="rowDel" data-e="${i}" data-s="${j}" tabindex="-1">${icon('trash')}<span>${T('Delete')}</span></button><div class="${cls}" data-s="${j}">`;
  h += badge(s.t, setLabel(x.sets, j), `data-a="setType" data-e="${i}" data-s="${j}"`, s.side);
  // "same as above" copies the set you just did; the line under it is last session's set
  h += `<div class="prev">${above ? `<button class="same" data-a="copyAbove" data-e="${i}" data-s="${j}" aria-label="${T('Same as the set above, {v}', { v: esc(fmtSet(x, above, k, false)) })}">${icon('same')}<span>${esc(fmtSet(x, above, k, false))}</span></button>` : ''}`
    + (prev ? `<button class="last ${ctx.lp.archived ? 'archived' : ''}" data-a="usePrev" data-e="${i}" data-s="${j}" aria-label="${T('Use last time, {v}', { v: esc(fmtSet(ctx.lp.x, prev, k)) })}">${lastText(ctx.lp.x, prev, k, !!above)}</button>` : above ? '' : '<span class="none">—</span>') + `</div>`;
  if (hasWeight(k)) h += inp('w', s.w != null ? dispW(s.w) : '', ph.w != null ? dispW(ph.w) : '', 'decimal', T('Weight, {set}', { set: n }));
  if (hasReps(k)) h += two ? inp('r', s.r ?? '', ph.r ?? '', 'numeric', T('Reps, {set}', { set: n })).replace('class="cell', 'class="cell span2') : inp('r', s.r ?? '', ph.r ?? '', 'numeric', T('Reps, {set}', { set: n }));
  if (hasDist(k)) h += inp('dist', s.dist != null ? dispDist(s.dist, k) : '', ph.dist != null ? dispDist(ph.dist, k) : '', 'decimal', T('Distance, {set}', { set: n }));
  if (hasTime(k)) h += inp('sec', s.sec != null ? fmtClock(s.sec) : '', ph.sec != null ? fmtClock(ph.sec) : '0:00', 'numeric', T('Time, {set}', { set: n }));
  if (effOn) h += `<button class="cell eff ${s.rir != null ? 'has' : 'empty'}" ${pad ? 'data-a="kp" data-f="rir"' : 'data-a="effort"'} data-e="${i}" data-s="${j}" aria-label="${T('{eff}, {set}', { eff: effName(), set: n })}">${s.rir != null ? esc(effDisp(s.rir)) : s.trir != null ? `<span class="ph">${esc(effDisp(s.trir))}</span>` : '<span class="ph">–</span>'}</button>`;
  h += ui.delMode === x.id ? delBtn(i, j, n)
    : `<button class="check" data-a="toggleSet" data-e="${i}" data-s="${j}" aria-pressed="${!!s.done}" aria-label="${s.done ? T('Uncheck {set}', { set: n }) : T('Check {set}', { set: n })}">${icon('check')}</button>`;
  h += `</div></div>`;
  if (prs.length && s.done) h += `<div class="pr-row ${ui.flash === s.id ? 'just' : ''}">${icon('trophy')}<span>${T('New record: {list}', { list: esc(prs.map(recKind).join(' · ')) })}</span></div>`;
  if (ui.effOpen === `${i}:${j}`) h += effPicker(i, j, s);
  return h;
}
// notes on an exercise: a setup note kept for next time (seat, pins, grip) and today's note. Written right on the card
const noteParts = t => (t || '').split(/\s*[,·،]\s*/).filter(Boolean);
// a quick word goes into the note as it's shown (in the chosen language); each one is [English, shown],
// so a word saved in English still counts as that word
const noteHas = (t, en, c) => noteParts(t).some(p => p === en || p === c);
// words for the end of a workout, in the order people tend to reach for them
// the words offered with each feeling: what helped on a good day, what got in the way on a hard one
const FEEL_WORDS = { good: ['Felt strong', 'Good pump', 'Good focus', 'Slept well', 'Ate well', 'Great session'], okay: ['Good pump', 'Good focus', 'Short on time', 'Busy gym', 'Rushed rest', 'Sore from last time'], bad: ['Low energy', 'Slept badly', 'Under-ate', 'Sore from last time', 'Joint pain', 'Short on time', 'Distracted'] };
function feelWords(w) {
  const want = !w.feel ? [] : FEEL_WORDS[w.feel >= 4 ? 'good' : w.feel === 3 ? 'okay' : 'bad'];
  // words already in the note stay on show, whatever the feeling
  const list = WNOTE_CHIPS.filter(([en, c]) => want.includes(en) || noteHas(w.note, en, c));
  return list.length ? `<div class="chips wrap note-chips wnote-chips">${list.map(([en, c]) => `<button class="chip ${noteHas(w.note, en, c) ? 'on' : ''}" data-a="wnoteChip" data-v="${esc(c)}" aria-pressed="${noteHas(w.note, en, c)}">${esc(c)}</button>`).join('')}</div>` : '';
}
const WNOTE_CHIPS = [['Great session', T('Great session')], ['Felt strong', T('Felt strong')], ['Good pump', T('Good pump')], ['New records', T('New records')], ['Tired', T('Tired')], ['Low energy', T('Low energy')], ['Slept badly', T('Slept badly')], ['Slept well', T('Slept well')], ['Short on time', T('Short on time')], ['Busy gym', T('Busy gym')], ['Rushed rest', T('Rushed rest')], ['Sore from last time', T('Sore from last time')], ['Joint pain', T('Joint pain')], ['Ate well', T('Ate well')], ['Under-ate', T('Under-ate')], ['Good focus', T('Good focus')], ['Distracted', T('Distracted')]];
const NOTE_CHIPS = [['Felt strong', T('Felt strong')], ['Felt weak', T('Felt weak')], ['Easy', T('Easy')], ['Hard', T('Hard')], ['Form slipped', T('Form slipped')], ['Pain / discomfort', T('Pain / discomfort')], ['Changed the setup', T('Changed the setup')], ['Slow lowering', T('Slow lowering')], ['Paused reps', T('Paused reps')], ['Partials at the end', T('Partials at the end')]];
function notesHTML(i, x, ctx) {
  const last = !x.note && ctx.lp && ctx.lp.x.note ? ctx.lp.x.note : '';
  let h = setupHTML(i, x);
  if (ui.noteOpen === x.id) return h + `<div class="note-ed">
    <label class="note-f"><span>${icon('note')}${T('Today’s note')}</span><textarea data-note="today" data-e="${i}" rows="2" placeholder="${T('How did it feel? Pain, tempo, form…')}">${esc(x.note || '')}</textarea></label>
    <div class="chips wrap note-chips">${NOTE_CHIPS.map(([en, c]) => `<button class="chip ${(x.note || '').includes(en) || (x.note || '').includes(c) ? 'on' : ''}" data-a="noteChip" data-e="${i}" data-v="${esc(c)}">${esc(c)}</button>`).join('')}</div>
    ${last ? `<p class="muted small">${T('Last time: {note}', { note: esc(last) })}</p>` : ''}
    <div class="row-btns"><button class="btn sm primary" data-a="noteDone">${T('Done')}</button></div></div>`;
  if (!x.note && !last) return h;
  return h + `<button class="exc-notes" data-a="noteOpen" data-e="${i}">${x.note ? `<span class="nl">${icon('note')}<span>${esc(x.note)}</span></span>` : ''}${last ? `<span class="nl last">${icon('undo')}<span>${T('Last time: {note}', { note: esc(last) })}</span></span>` : ''}</button>`;
}
/* ----- machine setup: seat, pads, handles…, kept per exercise and shown every time you do it ----- */
const setupOf = exId => (state.exPrefs[exId] || {}).note || '';
// the parts worth noting depend on the equipment
function setupParts(ex) {
  if (ex.eq === 'machine' || ex.eq === 'smith') return [T('Seat'), T('Back pad'), T('Chest pad'), T('Leg pad'), T('Handles'), T('Range lock'), T('Foot position'), T('Pin')];
  if (ex.eq === 'cable') return [T('Pulley height'), T('Attachment'), T('Stance'), T('Steps from the stack'), T('Grip'), T('Seat')];
  if (['barbell', 'ezbar', 'trapbar', 'specialty', 'landmine'].includes(ex.eq)) return [T('Bench angle'), T('Rack height'), T('Safety pins'), T('Grip width'), T('Stance'), T('Belt')];
  if (ex.eq === 'dumbbell' || ex.eq === 'kettlebell') return [T('Bench angle'), T('Seat'), T('Grip'), T('Stance')];
  return [T('Bench angle'), T('Grip'), T('Stance'), T('Band'), T('Foot position')];
}
function setupHTML(i, x) {
  const setup = setupOf(x.exId);
  if (ui.setupOpen === x.id) return `<div class="note-ed setup-ed">
    <label class="note-f"><span>${icon('pin')}${T('Machine setup · shown every time you do this exercise')}</span><input data-note="setup" data-e="${i}" value="${esc(setup)}" placeholder="${T('Seat 4, back pad 2, handles wide…')}" autocomplete="off" enterkeyhint="done"></label>
    <div class="chips wrap setup-chips">${setupParts(getEx(x.exId)).map(c => `<button class="chip" data-a="setupChip" data-e="${i}" data-v="${esc(c)}">${icon('plus')}${esc(c)}</button>`).join('')}</div>
    <p class="muted small">${T('Tap a part, then type its setting.')}</p>
    <div class="row-btns">${setup ? `<button class="btn sm ghost" data-a="setupClear">${T('Clear')}</button>` : ''}<button class="btn sm primary" data-a="setupDone">${T('Done')}</button></div></div>`;
  return setup ? `<button class="exc-setup" data-a="setupOpen" data-e="${i}" aria-label="${T('Machine setup: {setup}. Change', { setup: esc(setup) })}">${icon('pin')}<span><b>${T('Setup')}</b> ${esc(setup)}</span>${icon('edit')}</button>` : '';
}
function exSetup(i) {
  const x = A().ex[i];
  ui.setupOpen = x.id; ui.noteOpen = null; ui.kp = null; renderWorkout();
  const t = $('#workout input[data-note="setup"]');
  if (t) { t.focus(); t.setSelectionRange(t.value.length, t.value.length); }
}
function noteInput(el) {
  const x = A() && A().ex[+el.dataset.e];
  if (!x) return;
  if (el.dataset.note === 'setup') { const p = state.exPrefs[x.exId] = state.exPrefs[x.exId] || {}; p.note = el.value.trim() ? el.value : ''; if (!p.note) delete p.note; }
  else x.note = el.value;
  save();
}
const delBtn = (i, j, n) => `<button class="check del" data-a="rowDel" data-e="${i}" data-s="${j}" aria-label="${T('Delete {set}', { set: esc(n) })}">${icon('trash')}</button>`;
// a left/right pair in one row: one weight, reps for each side, one effort, one check (the earlier style)
function oneRowHTML(i, x, j, k, ctx, effOn) {
  const a = x.sets[j], b = x.sets[j + 1], f1 = firstSide(x);
  const [p, q] = a.side === f1 ? [j, j + 1] : [j + 1, j];
  const done = a.done && b.done, part = !done && (a.done || b.done);
  const pad = useKeypad(), pha = placeholder(x, j, ctx), php = placeholder(x, p, ctx), phq = placeholder(x, q, ctx);
  const n = T('set {n}', { n: oneLabel(x.sets, j) });
  const inp = (jj, f, val, pv, mode, aria, cls = '') => pad
    ? `<button class="cell ${cls}${val === '' ? ' empty' : ''}" data-a="kp" data-f="${f}" data-e="${i}" data-s="${jj}" data-ph="${esc(pv)}" aria-label="${esc(aria)}">${val !== '' ? esc(val) : `<span class="ph">${esc(pv)}</span>`}</button>`
    : `<input class="cell ${cls}" data-f="${f}" data-e="${i}" data-s="${jj}" inputmode="${mode}" enterkeyhint="done" autocomplete="off" value="${esc(val)}" placeholder="${esc(pv)}" aria-label="${esc(aria)}">`;
  const prevA = ctx.prevSets[p], prevB = ctx.prevSets[q];
  const lw = prevA && prevA.w != null && hasWeight(k) ? dispW(prevA.w) + ' × ' : '';
  const last = prevA || prevB ? `${lw}${prevA ? prevA.r ?? '–' : '–'} / ${prevB ? prevB.r ?? '–' : '–'}` : '';
  const upA = done ? null : setAbove(x, p), upB = done ? null : setAbove(x, q);
  const up = upA || upB ? `${upA && upA.w != null && hasWeight(k) ? dispW(upA.w) + ' × ' : ''}${upA ? upA.r ?? '–' : '–'}/${upB ? upB.r ?? '–' : '–'}` : '';
  const sp = x.sets[p], sq = x.sets[q];
  let h = `<div class="row-wrap"><button class="row-del" data-a="rowDel" data-e="${i}" data-s="${j}" tabindex="-1">${icon('trash')}<span>${T('Delete')}</span></button>`
    + `<div class="set-row one ${done ? 'done' : ''} ${part ? 'part' : ''} ${a.t === 'W' ? 'warm' : ''} ${done && (ui.flash === a.id || ui.flash === b.id) ? 'just' : ''} ${done && (ui.flash === a.id || ui.flash === b.id) && ((ctx.prs[j] || []).length || (ctx.prs[j + 1] || []).length) ? 'pr-hit' : ''}" data-s="${j}">`;
  h += `<button class="badge t-${a.t} ${a.t === 'N' ? 'lr' : ''}" data-a="setType" data-e="${i}" data-s="${j}" aria-label="${T('Set {n}, left and right. Change type', { n: esc(oneLabel(x.sets, j)) })}">${esc(oneLabel(x.sets, j))}</button>`;
  h += `<div class="prev">${up ? `<button class="same" data-a="copyAbove" data-e="${i}" data-s="${j}" aria-label="${T('Same as the set above, {v}', { v: esc(up) })}">${icon('same')}<span>${esc(up)}</span></button>` : ''}`
    + (last ? `<button class="last ${ctx.lp.archived ? 'archived' : ''}" data-a="usePrev" data-e="${i}" data-s="${j}" aria-label="${T('Use last time, {v}', { v: esc(last) })}">${esc(last)}</button>` : up ? '' : '<span class="none">—</span>') + `</div>`;
  // one weight for both sides; if they were logged with different weights, show both (typing a new one sets both)
  const diffW = sp.w != null && sq.w != null && Math.abs(sp.w - sq.w) > 1e-9;
  if (hasWeight(k)) h += inp(j, 'w', diffW ? `${dispW(sp.w)}/${dispW(sq.w)}` : a.w != null ? dispW(a.w) : b.w != null ? dispW(b.w) : '', pha.w != null ? dispW(pha.w) : '', 'decimal', diffW ? T('Weight, {set}: {side1} {w1}, {side2} {w2}', { set: n, side1: sideName(f1), w1: dispW(sp.w), side2: sideName(otherSide(f1)), w2: dispW(sq.w) }) : T('Weight, {set}', { set: n }), diffW ? 'two-w' : '');
  h += inp(p, 'r', sp.r ?? '', php.r ?? '', 'numeric', T('{side} reps, {set}', { side: sideName(f1), set: n }), 'side-' + f1 + (sp.done ? ' got' : ''));
  h += inp(q, 'r', sq.r ?? '', phq.r ?? '', 'numeric', T('{side} reps, {set}', { side: sideName(otherSide(f1)), set: n }), 'side-' + otherSide(f1) + (sq.done ? ' got' : ''));
  // effort for each side, stacked in the side colours (first side on top)
  const ev = o => o.rir != null ? esc(effDisp(o.rir)) : `<span class="ph">${o.trir != null ? esc(effDisp(o.trir)) : '–'}</span>`;
  if (effOn) h += `<button class="cell eff sides ${sp.rir != null || sq.rir != null ? 'has' : 'empty'}" ${pad ? `data-a="kp" data-f="rir" data-e="${i}" data-s="${p}"` : `data-a="effort" data-e="${i}" data-s="${j}"`} aria-label="${T('{eff} for each side, {set}: {side1} {v1}, {side2} {v2}', { eff: effName(), set: n, side1: sideName(f1), v1: sp.rir != null ? effDisp(sp.rir) : T('not set'), side2: sideName(otherSide(f1)), v2: sq.rir != null ? effDisp(sq.rir) : T('not set') })}"><span class="side-${f1}">${ev(sp)}</span><span class="side-${otherSide(f1)}">${ev(sq)}</span></button>`;
  h += ui.delMode === x.id ? delBtn(i, j, n)
    : `<button class="check" data-a="toggleBoth" data-e="${i}" data-s="${j}" aria-pressed="${done}" aria-label="${done ? T('Uncheck {set}, both sides', { set: n }) : T('Check {set}, both sides', { set: n })}">${icon('check')}</button>`;
  h += `</div></div>`;
  const prs = [...(ctx.prs[j] || []), ...(ctx.prs[j + 1] || [])];
  if (prs.length && done) h += `<div class="pr-row ${ui.flash === a.id || ui.flash === b.id ? 'just' : ''}">${icon('trophy')}<span>${T('New record: {list}', { list: esc([...new Set(prs)].map(recKind).join(' · ')) })}</span></div>`;
  if (ui.effOpen === `${i}:${j}`) h += effPicker(i, p, sp, q, sq);
  return h;
}
function oneLabel(sets, j) {
  const s = sets[j];
  if (s.t !== 'N') return SET_TYPES[s.t].short;
  return String(sets.slice(0, j + 1).filter((o, n) => o.t === 'N' && !isPairTail(sets, n)).length);
}
// check both sides of a one-row pair; a half-done pair counts as not done
function toggleBoth(i, j, viaPad) {
  const w = A(), x = w.ex[i], a = x.sets[j], b = x.sets[j + 1], k = getEx(x.exId).k;
  // both sides checked: uncheck both. Only one: this checks the other side too
  if (a.done && b.done) { for (const o of [a, b]) { o.done = false; delete o.at; } ui.kp = null; save(); renderWorkout(); return; }
  const ctx = exCtx(w, x);
  const fill = (o, jj) => { if (o.done) return o; const c = { ...o }, ph = placeholder(x, jj, ctx); for (const f of ['w', 'r', 'sec', 'dist']) if (c[f] == null && ph[f] != null) c[f] = ph[f]; return c; };
  const ca = fill(a, j), cb = fill(b, j + 1);
  if (!b.done && ca.w != null && cb.w == null) cb.w = ca.w; // sides logged with different weights keep them
  if (!hasValue(k, x, ca) || !hasValue(k, x, cb)) {
    toast(T('Type the reps for both sides first.'));
    const row = $(`#workout .exc[data-e="${i}"] .set-row[data-s="${j}"]`);
    if (row) { row.classList.remove('shake'); void row.offsetWidth; row.classList.add('shake'); }
    return;
  }
  Object.assign(a, ca);
  if (!b.done) Object.assign(b, cb);
  if (!a.done) { keepShownEffort(a, k); a.done = true; a.at = Date.now(); ui.prFirst = { x, gains: setGains(w, x, j) }; }
  // the rest timer and moving on happen as the second row is checked; a right side done earlier keeps its time
  const at = b.done ? b.at : null;
  if (b.done) b.done = false;
  toggleSet(i, j + 1, viaPad);
  if (at != null) b.at = at;
}
// the set above this one, of the same kind (and side), when its numbers are worth copying
function setAbove(x, j) {
  const s = x.sets[j];
  for (let n = j - 1; n >= 0; n--) {
    const o = x.sets[n];
    if ((o.t === 'W') !== (s.t === 'W') || (o.side || '') !== (s.side || '')) continue;
    const has = ['w', 'r', 'sec', 'dist'].filter(f => o[f] != null);
    if (!has.length) continue;
    if (has.every(f => o[f] === s[f])) return null;
    // warm-ups climb: one that has its numbers doesn't want the lighter ones above it
    if (s.t === 'W' && has.every(f => s[f] != null)) return null;
    // a set that already has its own numbers (last session's, filled in) offers it only once the one above is done
    // with another weight
    return has.every(f => s[f] != null) && (!o.done || (o.w ?? null) === (s.w ?? null)) ? null : o;
  }
  return null;
}
// a left/right set is two rows; deleting either deletes the set
function setRows(x, s) { const m = partnerOf(x, s); return (m ? [s, m] : [s]).sort((a, b) => x.sets.indexOf(a) - x.sets.indexOf(b)); }
function deleteRows(x, rows, label) {
  const before = x.sets.slice();
  x.sets = x.sets.filter(o => !rows.includes(o));
  save(); renderWorkout();
  toast(label || (rows.length > 1 ? T('Set deleted, both sides.') : T('Set deleted.')), { label: T('Undo'), fn: () => { if (A() && A().ex.includes(x)) { x.sets = before; save(); renderWorkout(); } } });
}
function repeatSet(i) {
  const x = A().ex[i];
  const last = x.sets.slice().reverse().find(s => s.done && s.t !== 'W') || x.sets.slice().reverse().find(s => s.done);
  if (!last) { addSet(i); return; }
  const rows = setRows(x, last), p = uid();
  const copies = rows.map(o => {
    const c = { id: uid(), t: o.t, tr: o.tr || '', trir: o.trir ?? null, done: false };
    for (const f of ['w', 'r', 'sec', 'dist']) if (o[f] != null) c[f] = o[f];
    if (o.side) { c.side = o.side; c.pair = p; }
    return c;
  });
  x.sets.push(...copies);
  save(); renderWorkout();
  toast(T('Added another {set}. Tap ✓ when it’s done.', { set: fmtSet(x, last, null, false) }));
}
// the effort choices, as [RIR, shown]: RPE 6–10 in halves, or RIR 0–5+ (under the set, and on the number pad)
const effVals = () => state.settings.effort === 'rpe' ? [[4, '6'], [3, '7'], [2.5, '7.5'], [2, '8'], [1.5, '8.5'], [1, '9'], [0.5, '9.5'], [0, '10']] : [[0, '0'], [1, '1'], [2, '2'], [3, '3'], [4, '4'], [5, '5+']];
const effQ = two => state.settings.effort === 'rpe' ? (two ? T('How hard was it? (RPE), each side') : T('How hard was it? (RPE)')) : (two ? T('Reps left in the tank (RIR), each side') : T('Reps left in the tank (RIR)'));
// with a second set (the other side of a one-row left/right set), each side gets its own row of choices
function effPicker(i, j, s, j2, s2) {
  const rpe = state.settings.effort === 'rpe', vals = effVals();
  // one even row of choices (RPE: two rows of four); the target, while nothing is picked, gets a ring
  const chips = (jj, o, one) => `<div class="eff-chips ${rpe ? 'rpe' : ''}">${vals.map(([v, l]) =>
    `<button class="${o.rir === v ? 'on' : o.rir == null && o.trir === v ? 'target' : ''}" data-a="effPick" data-e="${i}" data-s="${jj}" data-v="${v}"${one} aria-pressed="${o.rir === v}">${l}</button>`).join('')}</div>`;
  const q = effQ(s2 != null);
  // Clear empties this set (both sides of a one-row left/right set)
  const head = `<div class="eff-head"><span class="eff-q">${q}</span><button class="eff-clear" data-a="effPick" data-e="${i}" data-s="${j}" data-v="">${T('Clear')}</button></div>`;
  if (s2 == null) return `<div class="eff-pick">${head}${chips(j, s, '')}</div>`;
  return `<div class="eff-pick sides">${head}${[[j, s], [j2, s2]].map(([jj, o]) => `<div class="eff-side"><b class="side-${o.side}">${sideName(o.side)}</b>${chips(jj, o, ' data-one="1"')}</div>`).join('')}</div>`;
}
// the next exercise with sets left: further on, or else one you skipped. None when everything's done
function nextExIndex(w, i) {
  for (let d = 1; d < w.ex.length; d++) { const n = (i + d) % w.ex.length; if (!exComplete(w.ex[n])) return n; }
  return null;
}
// after the last set of a planned workout there's nothing left to rest for (without a plan, more sets may be coming)
function restAfter(w, sec, next) {
  if (!w.tplId || w.ex.some(x => !exComplete(x))) startRest(sec, next);
  else if (state.rest) { state.rest = null; renderRest(); }
}
function woGo(i, smooth) {
  const w = A();
  if (!w || i < 0 || i >= w.ex.length) return;
  const back = i < w.cur;
  w.cur = i;
  toastHide(); // it was about the exercise you just left
  ui.effOpen = null;
  ui.kp = null;
  ui.delMode = null;
  ui.noteOpen = null;
  ui.setupOpen = null;
  save();
  if (state.settings.view === 'focus') {
    const old = smooth && canMove() ? $('#workout .wo-main > .exc') : null;
    const ghost = old ? liftCard(old) : null;
    renderWorkout(true);
    const card = $('#workout .exc');
    if (card && smooth) cardIn(card, ghost, back);
    else if (ghost) ghost.box.remove();
  } else {
    renderWorkout();
    const c = $('#exc-' + i), main = $('#workout .wo-main');
    if (c && main) {
      main.scrollTo({ top: main.scrollTop + c.getBoundingClientRect().top - main.getBoundingClientRect().top - 8, behavior: smooth && !reduceMotion.matches ? 'smooth' : 'auto' });
      if (smooth) { c.classList.remove('arrive'); void c.offsetWidth; c.classList.add('arrive'); }
    }
  }
}
// the target RIR shown in a set is logged with it when you check it, like the weight and reps shown
function keepShownEffort(s, k) {
  if (s.rir == null && s.trir != null && s.t !== 'W' && hasReps(k) && state.settings.effort !== 'off') s.rir = s.trir;
}
// a light tick when a set is done: vibration where the browser has it; on iPhone (no vibration API)
// Safari gives a haptic tap when a switch control is toggled, so one is toggled out of sight
function haptic() {
  try {
    if (navigator.vibrate) { navigator.vibrate(12); return; }
    if (!/iPhone|iPad|iPod/.test(navigator.userAgent) && !(navigator.platform === 'MacIntel' && navigator.maxTouchPoints > 1)) return;
    const l = document.createElement('label'), c = document.createElement('input');
    c.type = 'checkbox'; c.setAttribute('switch', ''); l.ariaHidden = 'true'; l.style.display = 'none';
    l.append(c); document.head.append(l); l.click(); l.remove();
  } catch (e) { /* no haptics here */ }
}
function hasValue(k, x, s) {
  if (hasReps(k)) return s.r > 0;
  if (k === 'wdist') return s.dist > 0;
  if (k === 'dist') return s.dist > 0 || s.sec > 0;
  return s.sec > 0;
}
// the next set of an exercise in a few words, for the rest timer: its weight and reps as they'll be suggested
function nextSetText(w, x) {
  const j = x.sets.findIndex(s => !s.done), s = x.sets[j], k = getEx(x.exId).k, ph = placeholder(x, j, exCtx(w, x)), c = { ...s };
  for (const f of ['w', 'r', 'sec', 'dist']) if (c[f] == null && ph[f] != null) c[f] = ph[f];
  return hasReps(k) && hasValue(k, x, c) && (c.w || k !== 'wr') ? fmtSet(x, { ...c, r: parseInt(c.r, 10) || 0 }, k, false) : getEx(x.exId).name;
}
function toggleSet(i, j, viaPad) {
  const w = A(), x = w.ex[i], s = x.sets[j], k = getEx(x.exId).k;
  ui.effOpen = null;
  if (s.done) { s.done = false; delete s.at; ui.kp = null; save(); renderWorkout(); return; }
  // the numbers shown are taken into the set only if it can be checked
  const ph = placeholder(x, j, exCtx(w, x)), c = { ...s };
  for (const f of ['w', 'r', 'sec', 'dist']) if (c[f] == null && ph[f] != null) c[f] = ph[f];
  if (!hasValue(k, x, c)) {
    toast(hasReps(k) ? T('Type how many reps you did first.') : T('Type the time or distance first.'));
    const row = $(`#workout .exc[data-e="${i}"] .set-row[data-s="${j}"]`);
    if (row) { row.classList.remove('shake'); void row.offsetWidth; row.classList.add('shake'); }
    return;
  }
  Object.assign(s, c);
  keepShownEffort(s, k);
  s.done = true;
  s.at = Date.now();
  delete s.lr;
  ui.flash = s.id; // the row just checked gets its animation
  if (exComplete(x)) ui.flashEx = x.id; // and the whole exercise when this was its last set
  ui.kp = null;
  haptic();
  // a new record: the banner, confetti and fanfare (with the first side of a one-row left/right set, if it set one too)
  const first = ui.prFirst && ui.prFirst.x === x ? ui.prFirst.gains : [];
  ui.prFirst = null;
  if (w.mode !== 'edit') {
    const gains = [...first, ...setGains(w, x, j)].reduce((out, g) => { const o = out.find(q => q.kind === g.kind); if (!o) out.push(g); else if (g.now > o.now) Object.assign(o, g); return out; }, []);
    const up = rankUpOf(w, x, s, partnerOf(x, s));
    if (gains.length || up) { ui.prBump = s.id; setTimeout(() => prParty(x, gains, up), 140); }
  }
  // first side of a left/right set: no rest yet, straight on to the other side
  const mate = partnerOf(x, s);
  if (mate && !mate.done) {
    if (viaPad) ui.kp = kpOpen(i, x.sets.indexOf(mate), rowFields(x, k)[0]);
    save(); renderWorkout(); markKpCell(true);
    return;
  }
  const editing = w.mode === 'edit';
  const ss = ssInfo(w, i);
  let jumpTo = null, groupDone = false;
  if (ss) {
    // straight on to the next exercise in the group that has sets left (no rest); going round to the start ends a round
    const g = ss.g.idx;
    let next = null, wrapped = false;
    for (let d = 1; d < g.length && next == null; d++) if (!exComplete(w.ex[g[(ss.k + d) % g.length]])) { next = g[(ss.k + d) % g.length]; wrapped = ss.k + d >= g.length; }
    if (next != null) jumpTo = next;
    groupDone = next == null && exComplete(x);
    if (next == null || wrapped) {
      const after = next != null ? next : groupDone ? nextExIndex(w, i) : i;
      if (!editing && state.settings.autoRest) restAfter(w, x.rest || state.settings.rest, after != null ? getEx(w.ex[after].exId).name : '');
    }
  } else if (!editing && state.settings.autoRest) {
    const remaining = x.sets.some(o => !o.done);
    const nxt = nextExIndex(w, i);
    restAfter(w, x.rest || state.settings.rest, remaining ? nextSetText(w, x) : nxt != null ? getEx(w.ex[nxt].exId).name : '');
  }
  save();
  if (jumpTo != null && state.settings.view === 'focus') {
    renderWorkout();
    setTimeout(() => { if (A() === w) { woGo(jumpTo, true); toast(T('Superset: {name}', { name: getEx(w.ex[jumpTo].exId).name })); } }, 350);
    return;
  }
  renderWorkout();
  // all sets done: on to the next unfinished exercise (slide in one-at-a-time, glide down the list)
  if (exComplete(x) && state.settings.autoNext && (!ss || groupDone) && !editing) {
    const nxt = nextExIndex(w, i);
    if (nxt != null && nxt !== i) {
      if (state.settings.view !== 'focus') w.cur = i; // so the check below holds even if the list scrolled a little
      setTimeout(() => {
        if (A() === w && !ui.woHidden && w.cur === i && exComplete(w.ex[i]) && !ui.kp) { woGo(nxt, true); toast(T('Up next: {name}', { name: getEx(w.ex[nxt].exId).name }), { label: T('Go back'), fn: () => woGo(i, true) }); }
      }, 650);
    }
  }
}
function addSet(i, type) {
  const x = A().ex[i];
  const last = x.sets.filter(s => s.t !== 'W').pop();
  const t = type || (last && ['D', 'F', 'P', 'E', 'A', 'RP', 'M', 'C'].includes(last.t) ? 'N' : last ? last.t : 'N');
  const base = { t, done: false };
  if (last) { base.tr = last.tr || ''; base.trir = last.trir ?? null; }
  if (x.uni) { const f = firstSide(x), p = uid(); x.sets.push({ ...base, id: uid(), side: f, pair: p }, { ...base, id: uid(), side: otherSide(f), pair: p }); }
  else x.sets.push({ ...base, id: uid() });
  save();
  renderWorkout();
}
// one more warm-up, after the warm-ups already there; sided = a left row and a right row
function addWarmSet(i, sided) {
  const x = A().ex[i], warm = x.sets.filter(s => s.t === 'W');
  const like = warm.filter(s => !!s.side === sided).pop() || warm[warm.length - 1];
  const base = { t: 'W', tr: '', trir: null, done: false };
  if (like) {
    if (like.w != null || like.tw != null) base.tw = like.w ?? like.tw;
    base.tr = like.r != null ? String(like.r) : like.tr || '';
  }
  const at = warm.length ? x.sets.indexOf(warm[warm.length - 1]) + 1 : 0;
  const rows = sided ? pairUp([base], firstSide(x)) : [base];
  x.sets.splice(at, 0, ...rows.map(o => ({ ...o, id: uid() })));
  save(); renderWorkout();
  toast(sided ? T('Added a warm-up, left and right.') : T('Added a warm-up set.'));
}
function warmMenu(i) {
  const x = A().ex[i], ex = getEx(x.exId), uni = !!x.uni, sides = hasReps(ex.k);
  menuSheet(T('Warm-ups · {name}', { name: ex.name }), [
    [T('Add a warm-up set'), 'flame', () => addWarmSet(i, uni), { sub: uni ? T('Left and right') : T('Both sides together') }],
    sides && !uni ? [T('Add a one-side warm-up'), 'side', () => addWarmSet(i, true), { sub: T('A left row and a right row') }] : null,
    sides && uni ? [T('Add a both-sides warm-up'), 'side', () => addWarmSet(i, false), { sub: T('One row for both sides') }] : null,
    ex.k === 'wr' ? [T('Suggested warm-ups'), 'flame', () => addWarmups(i), { sub: uni ? T('About 50%, 70% and 85% of your first working weight, left and right. Replaces warm-ups you haven’t logged.') : T('About 50%, 70% and 85% of your first working weight. Replaces warm-ups you haven’t logged.') }] : null
  ]);
}
function addWarmups(i) {
  const w = A(), x = w.ex[i], ex = getEx(x.exId);
  if (ex.k !== 'wr') { addSet(i, 'W'); return; }
  const ctx = exCtx(w, x);
  const j0 = x.sets.findIndex(s => s.t !== 'W');
  let target = null;
  if (j0 >= 0) target = x.sets[j0].w ?? placeholder(x, j0, ctx).w;
  if (!target) {
    const w0 = [{ id: uid(), t: 'W', done: false }];
    x.sets.unshift(...(x.uni ? pairUp(w0, firstSide(x)) : w0));
    save(); renderWorkout();
    toast(T('Added a warm-up set. Type a working weight first to get suggested warm-ups.'));
    return;
  }
  const step = toKg(state.settings.step), bar = toKg(state.settings.bar);
  const round = v => Math.max(BAR_EQUIP.has(ex.eq) ? bar : step, Math.round(v / step) * step);
  const plan = [];
  if (BAR_EQUIP.has(ex.eq) && target > bar * 1.8) plan.push([bar, 10]);
  plan.push([round(target * 0.5), 8], [round(target * 0.7), 5], [round(target * 0.85), 3]);
  const seen = new Set();
  const made = plan.filter(([wt]) => wt < target - 0.01 && !seen.has(wt) && seen.add(wt)).map(([wt, r]) => ({ id: uid(), t: 'W', w: wt, r, done: false }));
  x.sets = [...(x.uni ? pairUp(made, firstSide(x)) : made), ...x.sets.filter(s => s.t !== 'W' || s.done)];
  save(); renderWorkout();
  toast(TN(made.length, 'Added {n} warm-up set up to {w}.', 'Added {n} warm-up sets up to {w}.', { w: fmtW(target) }));
}
function woInput(el) { if (el.dataset.note) noteInput(el); else woSetField(+el.dataset.e, +el.dataset.s, el.dataset.f, el.value); }
function woSetField(i, j, f, v) {
  const w = A();
  if (!w) return;
  const x = w.ex[i], s = x && x.sets[j];
  if (!s) return;
  const k = getEx(x.exId).k;
  const pos = n => n != null && isFinite(n) && n >= 0 ? n : null; // no negative weights, reps, times or distances
  if (f === 'w') s.w = toKg(pos(parseNum(v)));
  else if (f === 'sec') s.sec = pos(parseTime(v));
  else if (f === 'dist') s.dist = toMeters(pos(parseNum(v)), k);
  else { const n = parseInt(latinDigits(v), 10); s[f] = pos(isFinite(n) ? n : null); }
  if (s[f] == null) delete s[f];
  const m = f === 'w' && isCompact(x) ? partnerOf(x, s) : null;
  if (m) { if (s.w == null) delete m.w; else m.w = s.w; }
  save();
}

/* ----- Workout sheets ----- */

// how a one-side exercise is logged: both sides as one set, a row for each side, or one row with reps for each side
function uniSheet(i) {
  const x = A().ex[i], ex = getEx(x.exId), cur = !x.uni ? 'off' : uniStyle(x);
  const pick = v => {
    const p = state.exPrefs[x.exId] = state.exPrefs[x.exId] || {};
    if (v === 'off') { setUni(x, false); p.uni = false; }
    else { if (!x.uni) setUni(x, true); p.uni = true; p.uniStyle = v; }
    ui.kp = null; save(); renderWorkout();
    if (v === 'off' ? x.sets.some(o => o.side && o.done) : x.sets.some(o => !o.side && o.done && hasReps(getEx(x.exId).k))) toast(T('Sets you already checked stay the way you did them.'));
  };
  const opt = (v, ic, label, sub) => [label, cur === v ? 'check' : ic, () => pick(v), { sub }];
  menuSheet(T('Left and right · {name}', { name: ex.name }), [
    opt('rows', 'rows', T('Left and right, separate rows'), T('Each side gets its own row: weight, reps, effort and check. Best when the sides differ.')),
    opt('one', 'side', T('Left and right in one row'), T('One weight, the reps for each side side by side, and one check. The quick way.')),
    opt('off', 'dumbbell', T('Both sides together'), T('One set counts both sides, like a normal exercise.'))
  ]);
}
function exMenu(i) {
  const w = A(), x = w.ex[i], ex = getEx(x.exId);
  const ss = ssInfo(w, i);
  menuSheet(ex.name, [
    [T('History and records'), 'chart', () => exerciseSheet(x.exId)],
    [T('Replace exercise'), 'swap', () => pickExercises({ single: true, title: T('Replace with'), onPick: ([id]) => {
      let y = x;
      // sets already done stay logged under the exercise they were done on; the new one takes the sets still to do
      if (x.sets.some(s => s.done)) {
        const todo = x.sets.filter(s => !s.done && !(partnerOf(x, s) || {}).done);
        x.sets = x.sets.filter(s => !todo.includes(s));
        y = { ...clone(x), id: uid(), sets: todo.length ? todo : [{ id: uid(), t: 'N', done: false }], note: '', ss: null, swapOf: x.id };
        w.ex.splice(i + 1, 0, y);
        w.cur = i + 1;
        toast(T('The sets you did stay under {name}.', { name: getEx(x.exId).name }));
      }
      y.exId = id; const d = getEx(id);
      setUni(y, hasReps(d.k) && !!((state.exPrefs[id] || {}).uni ?? d.uni));
      for (const s of y.sets) if (!s.done) { delete s.w; delete s.r; delete s.sec; delete s.dist; delete s.tw; }
      save(); renderWorkout(true);
    } })],
    [T('Note for today'), 'note', () => exNote(i), { sub: x.note || T('How it felt, pain, tempo…') }],
    [T('Machine setup'), 'pin', () => exSetup(i), { sub: setupOf(x.exId) || T('Seat, pads, handles…; shown every time you do this exercise') }],
    [photos.has(x.exId) ? T('Change photo') : T('Add a photo of this machine'), 'camera', () => pickPhoto(x.exId), { sub: T('Take one or pick from your library') }],
    hasReps(ex.k) ? [T('Left and right…'), 'side', () => uniSheet(i), { sub: x.uni ? (uniStyle(x) === 'one' ? T('Now: one row with reps for each side') : T('Now: a row for each side')) : T('Now: both sides together') }] : null,
    sciOf(x.exId) && sciOf(x.exId).adjustable ? [T('Machine resistance profile…'), 'chart', () => profileSheet(x.exId), { sub: sciOf(x.exId).profile ? T('Now: {profile}', { profile: sciOf(x.exId).profile === 'custom' ? T('drawn by you') : T(SCI.PROFILES[sciOf(x.exId).profile].name).toLowerCase() }) : T('Where your machine feels hardest; it changes the rating') }] : null,
    [T('Reset progression for this exercise'), 'reset', () => resetExercise(x.exId), { sub: exResetSince(x.exId) ? T('Counting from {date}. Only this exercise', { date: fmtShort(exResetSince(x.exId)) }) : T('Fresh records and tips for this exercise only; history is kept') }],
    exResetSince(x.exId) ? [T('Undo this exercise’s last reset'), 'undo', () => { undoExReset(x.exId); toast(T('Last reset undone.')); }] : null,
    i < w.ex.length - 1 ? [ss && ss.k < ss.g.idx.length - 1 ? T('Unlink from next exercise') : T('Superset with next exercise'), 'link', () => {
      if (ss && ss.k < ss.g.idx.length - 1) unlinkNext(w.ex, i);
      else { linkNext(w.ex, i); toast(T('Linked. You’ll go back and forth with no rest until the round is done.')); }
      save(); renderWorkout();
    }, { sub: T('Alternate sets, then rest after both') }] : null,
    ex.k === 'wr' ? [T('Add suggested warm-ups'), 'flame', () => addWarmups(i)] : null,
    BAR_EQUIP.has(ex.eq) ? [T('Plate calculator'), 'plate', () => plateSheet(x.sets.find(s => !s.done && s.t !== 'W')?.w ?? x.sets[x.sets.length - 1]?.w)] : null,
    w.ex.length > 1 ? [T('Move it in the order'), 'order', () => orderSheet(x.id), { sub: T('Drag it, or tap where it should go') }] : null,
    [T('Remove exercise'), 'trash', () => {
      const removed = w.ex.splice(i, 1)[0];
      if (w.cur >= w.ex.length) w.cur = Math.max(0, w.ex.length - 1);
      save(); renderWorkout();
      toast(T('Removed {name}.', { name: ex.name }), { label: T('Undo'), fn: () => {
        if (A() === w) { w.ex.splice(Math.min(i, w.ex.length), 0, removed); w.cur = w.ex.indexOf(removed); save(); renderWorkout(); }
      } });
    }, { danger: true }]
  ]);
}
function exNote(i) {
  const x = A().ex[i];
  ui.noteOpen = x.id; ui.setupOpen = null; ui.kp = null; renderWorkout();
  const t = $('#workout textarea[data-note="today"]');
  if (t) { t.focus(); t.setSelectionRange(t.value.length, t.value.length); }
}
function setTypeSheet(i, j) {
  const x = A().ex[i], s = x.sets[j], mate = partnerOf(x, s);
  const rows = (mate ? [s, mate] : [s]).sort((a, b) => x.sets.indexOf(a) - x.sets.indexOf(b));
  // numbered like the badges: warm-ups aren't counted
  const num = x.sets.slice(0, j + 1).filter(o => o.t !== 'W' && !o.side).length || 1;
  const title = s.side ? (s.side === 'L' ? T('Left side') : T('Right side')) : s.t === 'W' ? T('Warm-up') : T('Set {n}', { n: num });
  const restore = before => { if (A() && A().ex.includes(x)) { x.sets = before; save(); renderWorkout(); } };
  openSheet({
    cls: 'small',
    render: () => `${sheetHead(`${title} · ${esc(getEx(x.exId).name)}`)}<div class="sheet-body menu">
      ${TYPE_ORDER.map(t => `<button class="menu-item ${s.t === t ? 'on' : ''}" data-a="type" data-t="${t}"><span class="badge t-${t}">${t === 'N' ? (s.side ? term(s.side) : num) : SET_TYPES[t].short}</span><span><b>${SET_TYPES[t].label}</b><small>${SET_TYPES[t].desc}</small></span>${s.t === t ? icon('check', 'tick') : ''}</button>`).join('')}
      <div class="menu-sep"></div>
      ${hasReps(getEx(x.exId).k) ? (mate
        ? `<button class="menu-item" data-a="join">${icon('side')}<span><b>${T('Do both sides together')}</b><small>${T('Joins the left and right rows into one set')}</small></span></button>`
        : `<button class="menu-item" data-a="split">${icon('side')}<span><b>${T('Do this set one side at a time')}</b><small>${s.t === 'W' ? T('Splits it into a left row and a right row, for a one-arm or one-leg warm-up') : T('Splits it into a left row and a right row')}</small></span></button>`) : ''}
      <button class="menu-item" data-a="dup">${icon('copy')}<span><b>${mate ? T('Duplicate this set, both sides') : T('Duplicate set')}</b></span></button>
      ${mate ? `<button class="menu-item" data-a="swap">${icon('swap')}<span><b>${otherSide(rows[0].side) === 'L' ? T('Do the left side first') : T('Do the right side first')}</b><small>${T('Swaps the order of the two sides')}</small></span></button>` : ''}
      <button class="menu-item danger" data-a="del">${icon('trash')}<span><b>${mate ? T('Delete this set, both sides') : T('Delete set')}</b></span></button>
      ${mate ? `<button class="menu-item danger" data-a="delOne">${icon('x')}<span><b>${s.side === 'L' ? T('Delete only the left side') : T('Delete only the right side')}</b></span></button>` : ''}</div>`,
    actions: {
      type: (b, def) => { for (const o of rows) o.t = b.dataset.t; save(); closeSheet(def); renderWorkout(); },
      dup: (b, def) => {
        const p = uid(), at = x.sets.indexOf(rows[rows.length - 1]) + 1;
        const copies = rows.map(o => { const c = clone(o); c.id = uid(); c.done = false; delete c.at; if (mate) c.pair = p; return c; });
        x.sets.splice(at, 0, ...copies); save(); closeSheet(def); renderWorkout();
      },
      split: (b, def) => { if (s.done) { toast(T('This set is checked. Uncheck it first to split it into left and right.')); return; } x.sets.splice(x.sets.indexOf(s), 1, ...pairUp([s], firstSide(x))); save(); closeSheet(def); renderWorkout(); },
      join: (b, def) => { if (rows.some(o => o.done)) { toast(T('Uncheck both sides first to join them into one set.')); return; } x.sets.splice(x.sets.indexOf(rows[0]), 2, ...unpair(rows)); save(); closeSheet(def); renderWorkout(); },
      swap: (b, def) => { const a = x.sets.indexOf(rows[0]), c = x.sets.indexOf(rows[1]); [x.sets[a], x.sets[c]] = [x.sets[c], x.sets[a]]; save(); closeSheet(def); renderWorkout(); },
      del: (b, def) => {
        const before = x.sets.slice();
        x.sets = x.sets.filter(o => !rows.includes(o)); save(); closeSheet(def); renderWorkout();
        toast(mate ? T('Set deleted, both sides.') : T('Set deleted.'), { label: T('Undo'), fn: () => restore(before) });
      },
      delOne: (b, def) => {
        const before = x.sets.slice(), pair = s.pair;
        x.sets = x.sets.filter(o => o !== s); delete mate.pair; save(); closeSheet(def); renderWorkout();
        toast(T('Side deleted.'), { label: T('Undo'), fn: () => { mate.pair = pair; restore(before); } });
      }
    }
  });
}
function restChooser({ title, current, onPick, extra }) {
  openSheet({
    cls: 'small',
    render: () => `${sheetHead(esc(title))}<div class="sheet-body pad"><div class="rest-grid">${REST_PRESETS.map(v => `<button class="${v === current ? 'on' : ''}" data-a="pick" data-v="${v}">${fmtRest(v)}</button>`).join('')}</div>${extra || ''}</div>`,
    actions: { pick: (b, def) => { closeSheet(def); onPick(+b.dataset.v); } }
  });
}
function woMenu() {
  const w = A();
  menuSheet(w.name, [
    [T('Rename workout'), 'edit', () => renameWorkout()],
    [T('Workout notes'), 'note', () => inputSheet({ title: T('Workout notes'), label: w.name, value: w.note || '', multiline: true, onOk: v => { w.note = v; save(); } }), { sub: w.note || T('How it felt, sleep, energy…') }],
    w.mode === 'edit' ? [T('Date and time'), 'calendar', () => dateSheet(), { sub: fmtDate(w.start) + ', ' + fmtTime(w.start) }] : null,
    [state.settings.view === 'focus' ? T('Show all exercises in a list') : T('Show one exercise at a time'), state.settings.view === 'focus' ? 'rows' : 'layout', () => { state.settings.view = state.settings.view === 'focus' ? 'list' : 'focus'; save(); renderWorkout(true); fadeUp($('#workout .wo-main')); }],
    [T('Add exercises'), 'plus', () => addExercisesToWorkout()],
    w.ex.length > 1 ? [T('Reorder exercises'), 'order', () => orderSheet(), { sub: T('Drag them, or tap one and tap where it should go') }] : null,
    w.mode === 'edit'
      ? [T('Cancel editing'), 'x', () => confirmSheet({ title: T('Cancel editing?'), text: T('Your changes to this workout won’t be saved.'), ok: T('Discard changes'), danger: true, cancel: T('Keep editing'), onOk: () => discardActive() }), { danger: true }]
      : [T('Discard workout'), 'trash', () => confirmSheet({ title: T('Discard this workout?'), text: T('Every set you logged in it will be deleted. This can’t be undone.'), ok: T('Discard workout'), danger: true, cancel: T('Keep it'), onOk: () => discardActive() }), { danger: true }]
  ]);
}
function renameWorkout() {
  const w = A();
  inputSheet({ title: T('Rename workout'), label: T('Name'), value: w.name, onOk: v => { if (v) { w.name = v; save(); renderWorkout(); } } });
}
function dateSheet() {
  const w = A();
  openSheet({
    cls: 'small',
    render: () => `<div class="sheet-body pad confirm"><h2>${T('Date and time')}</h2>
      <label class="field"><span>${T('Started')}</span><input type="datetime-local" id="dtStart" value="${toLocalInput(w.start)}"></label>
      <label class="field"><span>${T('Length in minutes')}</span><input id="dtLen" inputmode="numeric" value="${Math.round(((w.end || w.start + 3600e3) - w.start) / 60000)}"></label>
      <div class="row-btns"><button class="btn" data-a="sheetClose">${T('Cancel')}</button><button class="btn primary" data-a="ok">${T('Save')}</button></div></div>`,
    actions: {
      ok: (b, def) => {
        const st = new Date($('#dtStart', def.el).value).getTime();
        const len = parseInt($('#dtLen', def.el).value, 10);
        if (isFinite(st)) w.start = st;
        w.end = w.start + (isFinite(len) && len > 0 ? len : 60) * 60000;
        save(); closeSheet(def); renderWorkout();
      }
    }
  });
}
function addExercisesToWorkout() {
  pickExercises({
    title: T('Add exercises'),
    onPick: ids => {
      const w = A();
      const first = w.ex.length, added = ids.map(id => wexFresh(id));
      w.ex.push(...added);
      w.cur = first;
      save(); renderWorkout(true);
      if (added.length) addedNote(w, added);
    }
  });
}
/* ----- the order of a workout's exercises: drag one by its handle (or press and hold it), or tap one and then tap
   where it should go. It's the same sheet from the strip, the list, both menus and a long press on the strip ----- */
function moveEx(w, from, to) {
  if (from === to || from < 0 || to < 0 || from >= w.ex.length || to >= w.ex.length) return false;
  const cur = w.ex[w.cur];
  w.ex.splice(to, 0, w.ex.splice(from, 1)[0]);
  tidySupersets(w.ex);
  w.cur = Math.max(0, w.ex.indexOf(cur)); // the exercise you're on stays the one you're on
  save();
  return true;
}
function orderSheet(pickId) {
  const w = A();
  if (!w || w.ex.length < 2) return;
  const was = w.ex.map(x => x.id).join();
  const st = { pick: pickId && w.ex.some(x => x.id === pickId) ? pickId : null };
  const row = (x, i) => {
    const { done: d, total: t } = setTally(x), name = getEx(x.exId).name, on = st.pick === x.id;
    const status = exComplete(x) ? T('Done') : d ? T('{done} of {total} sets', { done: d, total: t }) : TN(t, '{n} set', '{n} sets');
    const say = st.pick && !on ? T('Put it here, at {n}: {name}', { n: i + 1, name }) : T('{name}, {n} of {total}', { name, n: i + 1, total: w.ex.length });
    return `<li class="ord-row ${on ? 'picked' : ''} ${exComplete(x) ? 'complete' : ''}" data-id="${x.id}">
      <button class="ord-main" data-a="ordPick" data-id="${x.id}" aria-pressed="${on}" aria-label="${esc(say)}"><span class="ord-n">${i + 1}</span>${thumb(x.exId, 'sm')}<span class="ord-txt"><b>${esc(name)}</b><small>${status}${i === w.cur ? ` · <em>${T('now')}</em>` : ''}</small></span></button>
      <span class="ord-grip" data-grip aria-hidden="true">${icon('grip')}</span></li>`;
  };
  const picked = () => w.ex.find(x => x.id === st.pick);
  const def = openSheet({
    cls: 'order', label: T('Reorder exercises'),
    render: () => `${sheetHead(T('Reorder exercises'), `<button class="btn sm primary" data-a="sheetClose">${T('Done')}</button>`, '<span></span>')}
      <div class="sheet-body pad">
        <p class="ord-hint ${st.pick ? 'on' : ''}" role="status">${st.pick && picked() ? T('Now tap where {name} should go.', { name: `<b>${esc(getEx(picked().exId).name)}</b>` }) : T('Drag an exercise by its handle, or press and hold it. Or tap one, then tap where it should go.')}</p>
        <ol class="ord-list ${st.pick ? 'picking' : ''}">${w.ex.map(row).join('')}</ol>
      </div>`,
    actions: {
      ordPick: (b, d) => {
        const id = b.dataset.id, to = w.ex.findIndex(x => x.id === id), from = w.ex.findIndex(x => x.id === st.pick);
        if (to < 0) return;
        haptic();
        if (from < 0) { st.pick = id; refreshSheet(d); return; }
        const pid = st.pick;
        st.pick = null;
        if (from === to) { refreshSheet(d); return; }
        // the rows slide from where they were to where they are now
        const at = new Map($$('.ord-row', d.el).map(r => [r.dataset.id, r.getBoundingClientRect().top]));
        moveEx(w, from, to); renderWorkout(); refreshSheet(d);
        for (const r of $$('.ord-row', d.el)) {
          const dy = at.get(r.dataset.id) - r.getBoundingClientRect().top;
          if (dy && canMove() && !calm()) r.animate([{ transform: `translateY(${dy}px)` }, { transform: 'none' }], { duration: 280, easing: EASE });
        }
        const moved = $(`.ord-row[data-id="${pid}"]`, d.el);
        if (moved) moved.scrollIntoView({ block: 'nearest' });
      }
    },
    onClose: () => { if (A() === w) renderWorkout(); }
  });
  orderDrag(def, w, st);
  if (st.pick) requestAnimationFrame(() => { const r = $(`.ord-row[data-id="${st.pick}"]`, def.el); if (r) r.scrollIntoView({ block: 'center' }); });
  return def;
}
// dragging a row: it follows the finger, the others step aside, and the list scrolls when it nears an edge
function orderDrag(def, w, st) {
  const wrap = def.el;
  let d = null, hold = 0, press = null, settling = false;
  const begin = (rowEl, y) => {
    const body = $('.sheet-body', wrap), rows = $$('.ord-row', wrap), from = rows.indexOf(rowEl);
    if (settling || from < 0 || !body) return;
    const rects = rows.map(r => r.getBoundingClientRect());
    d = { row: rowEl, rows, from, to: from, y0: y, y, body, s0: body.scrollTop, tops: rects.map(r => r.top), hs: rects.map(r => r.height), gap: rows.length > 1 ? rects[1].top - rects[0].bottom : 0, raf: 0 };
    for (const r of rows) r.classList.remove('picked');
    st.pick = null;
    rowEl.classList.add('drag'); wrap.classList.add('ord-dragging');
    haptic();
    const auto = () => {
      if (!d) return;
      const b = d.body.getBoundingClientRect(), edge = 70;
      const v = d.y < b.top + edge ? -Math.min(16, (b.top + edge - d.y) / 4) : d.y > b.bottom - edge ? Math.min(16, (d.y - (b.bottom - edge)) / 4) : 0;
      if (v) { const was = d.body.scrollTop; d.body.scrollTop = was + v; if (d.body.scrollTop !== was) place(); }
      d.raf = requestAnimationFrame(auto);
    };
    d.raf = requestAnimationFrame(auto);
  };
  // how far the dragged row sits from its own place once it has passed the rows up to `to`
  const slot = to => { let off = 0; if (to > d.from) for (let j = d.from + 1; j <= to; j++) off += d.hs[j] + d.gap; else for (let j = to; j < d.from; j++) off -= d.hs[j] + d.gap; return off; };
  const place = () => {
    const { rows, from, tops, hs, gap, body } = d, n = rows.length;
    const off = Math.max(tops[0] - tops[from] - 10, Math.min(tops[n - 1] + hs[n - 1] - tops[from] - hs[from] + 10, d.y - d.y0 + body.scrollTop - d.s0));
    d.row.style.transform = `translateY(${off}px) scale(1.02)`;
    // it takes a row's place once its leading edge is past that row's middle
    const top = tops[from] + off, bottom = top + hs[from];
    let to = from;
    for (let j = from + 1; j < n; j++) if (bottom > tops[j] + hs[j] / 2) to = j;
    for (let j = from - 1; j >= 0; j--) if (top < tops[j] + hs[j] / 2) to = j;
    if (to !== d.to) { d.to = to; haptic(); }
    const shift = hs[from] + gap;
    rows.forEach((r, j) => {
      const up = j > from && j <= to, down = j < from && j >= to;
      if (j !== from) r.style.transform = up ? `translateY(${-shift}px)` : down ? `translateY(${shift}px)` : '';
      // the numbers follow as it moves
      const n = $('.ord-n', r); if (n) n.textContent = (j === from ? to : up ? j - 1 : down ? j + 1 : j) + 1;
    });
  };
  const end = cancel => {
    clearTimeout(hold); hold = 0; press = null;
    if (!d) return;
    const { row, from } = d, to = cancel ? from : d.to;
    cancelAnimationFrame(d.raf);
    // it settles into its slot, then the new order is made real
    row.classList.add('settle'); row.style.transform = `translateY(${slot(to)}px)`;
    if (cancel) for (const r of d.rows) if (r !== row) r.style.transform = '';
    d = null; settling = true; ui.held = true;
    setTimeout(() => { ui.held = false; }, 400);
    setTimeout(() => {
      settling = false;
      wrap.classList.remove('ord-dragging');
      if (!sheets.includes(def) || A() !== w) return;
      if (to !== from) { moveEx(w, from, to); renderWorkout(); }
      refreshSheet(def);
    }, calm() ? 0 : 200);
  };
  // a finger: the handle picks the row up at once; anywhere else on it after a short hold (a quick swipe scrolls the list)
  wrap.addEventListener('touchstart', ev => {
    if (d || settling || ev.touches.length !== 1) return;
    const rowEl = ev.target.closest('.ord-row'), t = ev.touches[0];
    if (!rowEl) return;
    if (ev.target.closest('[data-grip]')) { begin(rowEl, t.clientY); return; }
    press = { x: t.clientX, y: t.clientY };
    hold = setTimeout(() => { hold = 0; if (press) begin(rowEl, press.y); }, 230);
  }, { passive: true });
  wrap.addEventListener('touchmove', ev => {
    const t = ev.touches[0];
    if (d) { if (ev.cancelable) ev.preventDefault(); d.y = t.clientY; place(); return; }
    if (hold && press && (Math.abs(t.clientX - press.x) > 8 || Math.abs(t.clientY - press.y) > 8)) { clearTimeout(hold); hold = 0; press = null; }
  }, { passive: false });
  wrap.addEventListener('touchend', () => end(false));
  wrap.addEventListener('touchcancel', () => end(true));
  // a mouse or trackpad: press and move
  wrap.addEventListener('mousedown', ev => {
    const rowEl = ev.target.closest('.ord-row');
    if (d || settling || ev.button || !rowEl) return;
    const y0 = ev.clientY;
    let on = false;
    const mv = e => { if (!on && Math.abs(e.clientY - y0) < 5) return; if (!on) { on = true; begin(rowEl, y0); } if (!d) return; e.preventDefault(); d.y = e.clientY; place(); };
    const up = () => { removeEventListener('mousemove', mv); removeEventListener('mouseup', up); if (on) end(false); };
    addEventListener('mousemove', mv); addEventListener('mouseup', up);
  });
}
// press and hold an exercise in the workout's strip: it's picked up, ready to be put somewhere else
let navHold = 0, navAt = null;
document.addEventListener('touchstart', ev => {
  clearTimeout(navHold); ui.held = false;
  const b = ev.touches.length === 1 && ev.target.closest ? ev.target.closest('#workout .nav-ex[data-i]') : null;
  if (!b || !A() || A().ex.length < 2 || sheets.length) return;
  const i = +b.dataset.i;
  navAt = { x: ev.touches[0].clientX, y: ev.touches[0].clientY };
  navHold = setTimeout(() => { const x = A() && A().ex[i]; if (!x || sheets.length) return; ui.held = true; haptic(); orderSheet(x.id); }, 480);
}, { passive: true });
document.addEventListener('touchmove', ev => { if (navAt && (Math.abs(ev.touches[0].clientX - navAt.x) > 10 || Math.abs(ev.touches[0].clientY - navAt.y) > 10)) { clearTimeout(navHold); navAt = null; } }, { passive: true });
// (the tap that a lifted finger makes comes straight away; after that, taps count again)
for (const e of ['touchend', 'touchcancel']) document.addEventListener(e, () => { clearTimeout(navHold); navAt = null; if (ui.held) setTimeout(() => { ui.held = false; }, 350); }, { passive: true });
function plateSheet(kg) {
  const lb = isLb();
  const plates = lb ? [45, 35, 25, 10, 5, 2.5] : [25, 20, 15, 10, 5, 2.5, 1.25, 0.5];
  const st = { target: kg != null ? +dispW(kg) : (lb ? 135 : 60), bar: state.settings.bar };
  const calc = () => {
    let side = (st.target - st.bar) / 2;
    const out = [];
    if (side < 0) return { out, left: side };
    for (const p of plates) while (side >= p - 1e-9) { out.push(p); side -= p; }
    return { out, left: side };
  };
  openSheet({
    cls: 'small',
    render: () => {
      const { out, left } = calc();
      const maxP = plates[0];
      return `${sheetHead(T('Plate calculator'))}<div class="sheet-body pad">
        <div class="two"><label class="field"><span>${T('Total weight ({unit})', { unit: U() })}</span><input id="plT" inputmode="decimal" value="${st.target}"></label>
        <label class="field"><span>${T('Bar ({unit})', { unit: U() })}</span><input id="plB" inputmode="decimal" value="${st.bar}"></label></div>
        <div class="bar-viz" aria-hidden="true"><span class="sleeve"></span>${out.length ? '<span class="collar"></span>' : ''}${out.slice().reverse().map(p => `<span class="plate p-${lb ? 'iron' : PLATE_COLORS[p]}" style="height:${30 + 70 * p / maxP}%"></span>`).join('')}<span class="shoulder"></span></div>
        <p class="per-side">${st.target < st.bar ? T('That’s less than the bar.') : out.length ? T('Each side: <b>{plates}</b> {unit}', { plates: out.map(p => trimNum(p)).join(' + '), unit: U() }) : T('Just the bar.')}</p>
        ${left > 0.01 ? `<p class="muted">${T('{w} {unit} can’t be made with standard plates.', { w: trimNum(left * 2), unit: U() })}</p>` : ''}</div>`;
    },
    onInput: (el, def) => {
      const v = parseNum(el.value);
      if (v == null) return;
      if (el.id === 'plT') st.target = v; else st.bar = v;
      const keep = el.id, pos = el.selectionStart;
      refreshSheet(def);
      const ne = $('#' + keep, def.el);
      if (ne) { ne.focus(); try { ne.setSelectionRange(pos, pos); } catch (e) { /* not a text input */ } }
    }
  });
}

/* ============================== Number pad (phones) ============================== */

function useKeypad() {
  const k = state.settings.keypad;
  if (k === 'app') return true;
  if (k === 'system') return false;
  return matchMedia('(max-width: 600px) and (pointer: coarse)').matches;
}
function rowFields(x, k) {
  const f = [];
  if (hasWeight(k)) f.push('w');
  if (hasReps(k)) f.push('r');
  if (hasDist(k)) f.push('dist');
  if (hasTime(k)) f.push('sec');
  return f;
}
function kpField() {
  const w = A(), k = ui.kp;
  if (!w || !k) return null;
  const x = w.ex[k.e], set = x && x.sets[k.s];
  if (!set) return null;
  const kind = getEx(x.exId).k;
  const ok = k.f === 'rir' ? state.settings.effort !== 'off' && hasReps(kind) : rowFields(x, kind).includes(k.f);
  return ok ? { w, x, set, k: kind } : null;
}
// a one-row left/right set has one RIR box for both sides
function kpCell() {
  const k = ui.kp;
  if (!k) return null;
  const x = k.f === 'rir' && A() && A().ex[k.e], s = x && x.sets[k.s];
  const rows = s && s.side && isCompact(x) ? setRows(x, s).map(o => x.sets.indexOf(o)) : [k.s];
  return $(rows.map(n => `#workout .cell[data-e="${k.e}"][data-s="${n}"][data-f="${k.f}"]`).join(','));
}
// the pad asks for the RIR after the reps (Settings → RIR on the number pad), on all but warm-ups
const rirStep = (x, s) => state.settings.padRir !== false && state.settings.effort !== 'off' && !!s && s.t !== 'W' && hasReps(getEx(x.exId).k);
// a one-row left/right set: its rows, first side first
const sidesInOrder = (x, s) => isCompact(x) && s.side && partnerOf(x, s) ? setRows(x, s).sort((a, b) => (b.side === firstSide(x)) - (a.side === firstSide(x))) : [s];
// move the pad to another box
function kpGo(s, f) {
  const fld = kpField();
  ui.kp.s = s; ui.kp.f = f; ui.kp.sid = fld && fld.x.sets[s] && fld.x.sets[s].id;
  ui.kp.fresh = true; ui.kp.buf = null;
  renderKeypad(); markKpCell(true);
}
function kpCurrent() {
  const fld = kpField();
  if (!fld || ui.kp.f === 'rir') return '';
  const v = fld.set[ui.kp.f], f = ui.kp.f;
  if (v == null) return '';
  return f === 'w' ? dispW(v) : f === 'sec' ? fmtClock(v) : f === 'dist' ? dispDist(v, fld.k) : String(v);
}
function kpShow(buf) { const c = ui.kp.f !== 'rir' && kpCell(); if (c) { c.innerHTML = buf ? esc(buf) : `<span class="ph">${esc(c.dataset.ph || '')}</span>`; c.classList.toggle('empty', !buf); } }
function kpSet(buf) { ui.kp.buf = buf; woSetField(ui.kp.e, ui.kp.s, ui.kp.f, buf); kpShow(buf); }
function kpClose() { ui.kp = null; renderWorkout(); }
const KP_NAMES = { w: T('Weight'), r: T('Reps'), sec: T('Time'), dist: T('Distance') };
function kpRowName(x, j) { const s = x.sets[j]; return s.side ? (s.t === 'W' ? (s.side === 'L' ? T('Left side, warm-up') : T('Right side, warm-up')) : (s.side === 'L' ? T('Left side') : T('Right side'))) : T('Set {n}', { n: setLabel(x.sets, j) }); }
function renderKeypad() {
  const el = $('#keypad');
  const fld = kpField();
  if (!fld || !kpCell()) {
    ui.kp = null;
    document.body.classList.remove('kp-open');
    slidePanel(el, false, () => { el.innerHTML = ''; });
    return;
  }
  const { x, k } = fld, f = ui.kp.f;
  const head = name => `<div class="kp-head"><div class="kp-title"><b>${esc(getEx(x.exId).name)}</b><span>${esc(kpRowName(x, ui.kp.s))} · ${name}</span></div>
    <span class="kp-rest" data-kprest hidden></span><button class="kp-hide" data-a="kpClose" aria-label="${T('Hide number pad')}">${icon('down')}</button></div>`;
  const log = `<button class="kp-k log" data-a="kpLog">${icon('check')}${T('Log')}</button>`;
  if (f === 'rir') {
    // fixed choices, one tap each: the one picked is filled, the target ringed
    const s = fld.set, rpe = state.settings.effort === 'rpe';
    el.innerHTML = `${head(effName())}<div class="kp-grid kp-eff${rpe ? ' rpe' : ''}" role="group" aria-label="${esc(effQ())}">
      <p class="kp-q">${esc(effQ())}${s.trir != null ? ` <span>${T('Target {v}', { v: esc(effDisp(s.trir)) })}</span>` : ''}</p>
      ${effVals().map(([v, l]) => `<button class="kp-k ${s.rir === v ? 'on' : s.rir == null && s.trir === v ? 'target' : ''}" data-a="kpEff" data-v="${v}" aria-pressed="${s.rir === v}">${l}</button>`).join('')}
      <button class="kp-k fn" data-a="kpEff" data-v="" ${s.rir == null ? 'disabled' : ''}>${T('Clear')}</button><button class="kp-k fn" data-a="kpNext">${T('Next')}</button>${log}</div>`;
    slidePanel(el, true);
    document.body.classList.add('kp-open');
    tickRest();
    return;
  }
  const unit = f === 'w' ? weightLabel(k) : f === 'dist' ? distUnit(k) : f === 'sec' ? T('min:sec') : '';
  const step = f === 'w' ? trimNum(state.settings.step) : f === 'sec' ? '15s' : f === 'dist' ? (k === 'wdist' ? '5' : '0.1') : '1';
  const dot = f === 'sec' ? ':' : f === 'w' || f === 'dist' ? '.' : '';
  const key = c => `<button class="kp-k" data-a="kpKey" data-k="${c}">${c}</button>`;
  el.innerHTML = `${head(`${KP_NAMES[f]}${unit ? ` (${esc(unit)})` : ''}`)}
    <div class="kp-grid">${key('1')}${key('2')}${key('3')}<button class="kp-k fn" data-a="kpBack" aria-label="${T('Delete')}">${icon('backspace')}</button>
    ${key('4')}${key('5')}${key('6')}<button class="kp-k fn" data-a="kpStep" data-d="-1">−${step}</button>
    ${key('7')}${key('8')}${key('9')}<button class="kp-k fn" data-a="kpStep" data-d="1">+${step}</button>
    ${dot ? key(dot) : '<span></span>'}${key('0')}<button class="kp-k fn" data-a="kpNext">${T('Next')}</button>${log}</div>`;
  slidePanel(el, true);
  document.body.classList.add('kp-open');
  tickRest();
}
function markKpCell(scroll) {
  for (const c of $$('#workout .cell.kp-on')) c.classList.remove('kp-on');
  const c = kpCell();
  if (!c) return;
  c.classList.add('kp-on');
  const s = c.classList.contains('sides') && A().ex[ui.kp.e].sets[ui.kp.s];
  for (const n of c.querySelectorAll(':scope > span')) n.classList.toggle('kp-side', !!s && n.classList.contains('side-' + s.side));
  if (!scroll) return;
  const fit = () => {
    const main = $('#workout .wo-main'), kp = $('#keypad');
    if (!main || kp.hidden || !c.isConnected) return;
    // where the pad's top will be once it has slid in (the first tap finds it still on its way up)
    const kr = kp.getBoundingClientRect(), tr = (getComputedStyle(kp).translate || '').split(' ')[1] || '0';
    const r = c.getBoundingClientRect(), top = kr.top - (tr.endsWith('%') ? parseFloat(tr) / 100 * kr.height : parseFloat(tr) || 0), mtop = main.getBoundingClientRect().top;
    if (r.bottom > top - 16) main.scrollTo({ top: main.scrollTop + r.bottom - top + 72, behavior: 'smooth' });
    else if (r.top < mtop + 8) main.scrollTo({ top: main.scrollTop + r.top - mtop - 72, behavior: 'smooth' });
  };
  requestAnimationFrame(() => {
    fit();
    // and once more when the pad has arrived, in case its place couldn't be worked out while it moved
    const kp = $('#keypad'), a = kp.getAnimations ? kp.getAnimations().find(o => o !== kp._out) : null;
    if (a) a.finished.then(() => { if (kpCell() === c) fit(); }).catch(() => {});
  });
}

/* ============================== Rest timer ============================== */

function startRest(sec, next) {
  if (!sec) return;
  state.rest = { end: Date.now() + sec * 1000, total: sec, next: next || '', alerted: false };
  save();
  renderRest();
}
function renderRest() {
  const el = $('#restbar'), r = state.rest;
  if (!r) { document.body.classList.remove('resting'); slidePanel(el, false, () => { el.className = ''; }); const kr = $('[data-kprest]'); if (kr) kr.hidden = true; return; }
  slidePanel(el, true);
  document.body.classList.add('resting');
  el.innerHTML = `<div class="rb-track"><div class="rb-fill"></div></div>
    <div class="rb-main"><div class="rb-txt"><span class="rb-label">${T('Rest')}</span><span class="rb-time" role="timer" aria-live="off"></span>${r.next ? `<span class="rb-next">${T('Next: {name}', { name: esc(r.next) })}</span>` : ''}</div>
    <div class="rb-btns"><button data-a="restAdj" data-d="-15" aria-label="${T('15 seconds less')}">−15</button><button data-a="restAdj" data-d="15" aria-label="${T('15 seconds more')}">+15</button><button data-a="restPresets" aria-label="${T('Choose rest length')}">${icon('timer')}</button><button class="skip" data-a="restSkip">${T('Skip')}</button></div></div>`;
  tickRest();
}
const setText = (el, t) => { if (el.textContent !== t) el.textContent = t; };
function tickRest() {
  const r = state.rest;
  const kr = $('[data-kprest]');
  if (kr) {
    const l = r ? Math.ceil((r.end - Date.now()) / 1000) : 0;
    kr.hidden = !r;
    if (r) { setText(kr, l > 0 ? T('Rest {time}', { time: fmtClock(l) }) : T('Rest over')); kr.classList.toggle('over', l <= 0); }
  }
  if (!r) return;
  const el = $('#restbar');
  const left = (r.end - Date.now()) / 1000;
  const t = $('.rb-time', el), f = $('.rb-fill', el);
  if (left > 0) {
    if (t) setText(t, fmtClock(Math.ceil(left)));
    if (f) f.style.transform = `scaleX(${Math.max(0, left / r.total)})`;
    el.classList.toggle('soon', left <= 10);
  } else {
    if (!r.alerted) {
      r.alerted = true;
      el.classList.add('over');
      const lab = $('.rb-label', el);
      if (lab) lab.textContent = T('Rest over');
      beep();
      if (navigator.vibrate) navigator.vibrate([200, 100, 200]);
      save();
    }
    if (t) t.textContent = T('Go');
    if (f) f.style.transform = 'scaleX(0)';
    if (left < -6) { state.rest = null; save(); renderRest(); }
  }
}
let actx = null;
function unlockAudio() {
  if (!actx) { try { actx = new (window.AudioContext || window.webkitAudioContext)(); } catch (e) { actx = null; } }
  if (actx && actx.state === 'suspended') actx.resume().catch(() => {});
}
function beep() {
  if (!state.settings.sound || !actx) return;
  try {
    const t0 = actx.currentTime;
    [0, 0.22, 0.44].forEach((d, i) => {
      const o = actx.createOscillator(), g = actx.createGain();
      o.type = 'sine';
      o.frequency.value = i === 2 ? 1318 : 880;
      g.gain.setValueAtTime(0.0001, t0 + d);
      g.gain.exponentialRampToValueAtTime(0.35, t0 + d + 0.015);
      g.gain.exponentialRampToValueAtTime(0.0001, t0 + d + (i === 2 ? 0.4 : 0.16));
      o.connect(g).connect(actx.destination);
      o.start(t0 + d);
      o.stop(t0 + d + 0.45);
    });
  } catch (e) { /* audio unavailable */ }
}
let wakeLock = null;
async function wake(on) {
  try {
    if (on && state.settings.wake && state.active && 'wakeLock' in navigator && document.visibilityState === 'visible') {
      if (!wakeLock) { wakeLock = await navigator.wakeLock.request('screen'); wakeLock.addEventListener('release', () => { wakeLock = null; }); }
    } else if (!on && wakeLock) { await wakeLock.release(); wakeLock = null; }
  } catch (e) { wakeLock = null; }
}

/* ============================== Exercise picker ============================== */

function filterBar(f, prefix) {
  const g = GROUPS.find(x => x[0] === f.g);
  return `<div class="filters">
    <label class="search">${icon('search')}<input id="${prefix}Q" data-f="${prefix}q" value="${esc(f.q)}" placeholder="${TN(LIB.length + state.custom.length, 'Search {count} exercises', 'Search {count} exercises', { count: (LIB.length + state.custom.length).toLocaleString(LOC) })}" autocomplete="off" autocorrect="off" spellcheck="false" enterkeyhint="search" type="search"></label>
    <div class="chips" role="group" aria-label="${T('Muscle group')}"><button class="chip ${f.g === 'all' ? 'on' : ''}" data-a="${prefix}G" data-v="all">${T('All')}</button>${GROUPS.map(([id, label]) => `<button class="chip ${f.g === id ? 'on' : ''}" data-a="${prefix}G" data-v="${id}">${label}</button>`).join('')}</div>
    ${g && g[2].length > 1 ? `<div class="chips sub" role="group" aria-label="${T('Muscle')}"><button class="chip ${f.m === 'all' ? 'on' : ''}" data-a="${prefix}M" data-v="all">${T('All {group}', { group: esc(g[1].toLowerCase()) })}</button>${g[2].map(m => `<button class="chip ${f.m === m ? 'on' : ''}" data-a="${prefix}M" data-v="${m}">${esc(MUSCLES[m])}</button>`).join('')}</div>` : ''}
    <div class="filter-row"><label class="select-wrap"><span class="sr">${T('Equipment')}</span><select data-f="${prefix}eq"><option value="all">${T('Any equipment')}</option>${Object.entries(EQUIP).map(([k, v]) => `<option value="${k}" ${f.eq === k ? 'selected' : ''}>${esc(v)}</option>`).join('')}</select></label>
    <div class="seg sm" role="group" aria-label="${T('Order')}"><button class="${f.sort !== 'score' ? 'on' : ''}" data-a="${prefix}S" data-v="az">${T('A–Z')}</button><button class="${f.sort === 'score' ? 'on' : ''}" data-a="${prefix}S" data-v="score">${icon('flask', 'inline')} ${T('Best for growth')}</button></div></div>
    ${f.sort === 'score' ? `<p class="sort-note">${T('Ordered by an estimate from each exercise’s mechanics, not a measured result. {dot} a dot means there are studies on that kind of exercise, in its details.', { dot: '<span class="score studied" aria-hidden="true">9</span>' })}</p>` : ''}
  </div>`;
}
function pickExercises({ title, single = false, onPick }) {
  const f = { q: '', g: 'all', m: 'all', eq: 'all' };
  const sel = [];
  let limit = PAGE;
  const listHTML = () => {
    const all = filterExercises(f), list = all.slice(0, limit);
    const recent = !f.q && f.g === 'all' && f.eq === 'all' ? recentExercises(8) : [];
    const row = e => {
      const on = sel.includes(e.id);
      return `<button class="ex-row ${on ? 'on' : ''}" data-a="tog" data-id="${e.id}" aria-pressed="${on}">${thumb(e.id, 'md')}<span class="ex-txt"><b>${esc(e.name)}</b><small>${esc(MUSCLES[e.m])} · ${esc(EQUIP[e.eq])}${e.uni ? ` · ${T('one side')}` : ''}${e.custom ? ` · ${T('yours')}` : ''}</small></span>${scorePill(e.id)}${single ? '' : `<span class="tickbox">${on ? sel.indexOf(e.id) + 1 : ''}</span>`}</button>`;
    };
    return `${recent.length ? `<p class="eyebrow list-h">${T('Recently used')}</p>${recent.map(id => row(getEx(id))).join('')}<p class="eyebrow list-h">${T('All exercises')}</p>` : ''}
      ${list.map(row).join('') || `<p class="muted pad">${T('No exercises match. Try fewer words, or create it.')}</p>`}${moreButton(list.length, all.length, 'more')}
      <button class="ex-row create" data-a="create">${icon('plus')}<span class="ex-txt"><b>${f.q ? T('Create “{name}”', { name: esc(f.q) }) : T('Create a custom exercise')}</b><small>${T('Add anything that’s missing')}</small></span></button>`;
  };
  openSheet({
    full: true,
    render: () => `${sheetHead(esc(title), single ? '' : `<button class="btn primary sm" data-a="done" ${sel.length ? '' : 'disabled'}>${sel.length ? T('Add {n}', { n: sel.length }) : T('Add')}</button>`, `<button class="btn ghost sm" data-a="sheetClose">${T('Cancel')}</button>`)}
      <div class="sheet-body">${filterBar(f, 'pk')}<div class="ex-list" id="pkList">${listHTML()}</div></div>`,
    actions: {
      tog: (b, def) => {
        const id = b.dataset.id;
        if (single) { closeSheet(def); onPick([id]); return; }
        const k = sel.indexOf(id);
        if (k >= 0) sel.splice(k, 1); else sel.push(id);
        const list = $('#pkList', def.el), sc = $('.sheet-body', def.el).scrollTop;
        list.innerHTML = listHTML();
        $('.sheet-body', def.el).scrollTop = sc;
        const btn = $('[data-a="done"]', def.el);
        btn.disabled = !sel.length; btn.textContent = sel.length ? T('Add {n}', { n: sel.length }) : T('Add');
      },
      done: (b, def) => { closeSheet(def); onPick(sel.slice()); },
      more: (b, def) => { limit += PAGE; $('#pkList', def.el).innerHTML = listHTML(); },
      pkG: (b, def) => { f.g = b.dataset.v; f.m = 'all'; refreshSheet(def); },
      pkM: (b, def) => { f.m = b.dataset.v; refreshSheet(def); },
      pkS: (b, def) => { f.sort = b.dataset.v; limit = PAGE; refreshSheet(def); },
      create: (b, def) => customExerciseSheet(null, f.q, id => {
        if (single) { closeSheet(def); onPick([id]); } else { sel.push(id); refreshSheet(def); }
      })
    },
    onInput: (el, def) => {
      if (el.dataset.f === 'pkq') { f.q = el.value; limit = PAGE; typed(() => { const l = $('#pkList', def.el); if (l) l.innerHTML = listHTML(); }); }
      if (el.dataset.f === 'pkeq') { f.eq = el.value; limit = PAGE; $('#pkList', def.el).innerHTML = listHTML(); }
    }
  });
}
function customExerciseSheet(id, name, onSaved) {
  const ex = id ? customMap.get(id) : null;
  const d = ex ? clone(ex) : { id: 'c-' + uid(), name: name || '', m: 'chest', eq: 'barbell', k: 'wr', sec: [], uni: false, custom: true };
  openSheet({
    cls: 'small', focus: ex ? null : '#cxName',
    render: () => `${sheetHead(ex ? T('Edit exercise') : T('New exercise'), `<button class="btn primary sm" data-a="save">${T('Save')}</button>`, `<button class="btn ghost sm" data-a="sheetClose">${T('Cancel')}</button>`)}
      <div class="sheet-body pad form">
        <label class="field"><span>${T('Name')}</span><input id="cxName" data-f="name" value="${esc(d.name)}" placeholder="${T('e.g. Cable Y-Raise')}" autocomplete="off"></label>
        <label class="field"><span>${T('Main muscle')}</span><select data-f="m">${Object.entries(MUSCLES).map(([k, v]) => `<option value="${k}" ${d.m === k ? 'selected' : ''}>${esc(v)}</option>`).join('')}</select></label>
        <label class="field"><span>${T('Equipment')}</span><select data-f="eq">${Object.entries(EQUIP).map(([k, v]) => `<option value="${k}" ${d.eq === k ? 'selected' : ''}>${esc(v)}</option>`).join('')}</select></label>
        <label class="field"><span>${T('How you log it')}</span><select data-f="k">${Object.entries(KINDS).map(([k, v]) => `<option value="${k}" ${d.k === k ? 'selected' : ''}>${esc(v)}</option>`).join('')}</select></label>
        <div class="field"><span>${T('Other muscles worked')}</span><div class="chips wrap">${Object.entries(MUSCLES).filter(([k]) => k !== d.m).map(([k, v]) => `<button class="chip ${d.sec.includes(k) ? 'on' : ''}" data-a="sec" data-v="${k}">${esc(v)}</button>`).join('')}</div></div>
        <div class="set-item"><div><b>${T('One side at a time')}</b><p class="muted">${T('Log left and right reps separately.')}</p></div>${toggle(d.uni, 'uni')}</div>
      </div>`,
    actions: {
      sec: (b, def) => { const k = b.dataset.v; d.sec = d.sec.includes(k) ? d.sec.filter(x => x !== k) : [...d.sec, k]; refreshSheet(def); },
      uni: (b, def) => { d.uni = !d.uni; refreshSheet(def); },
      save: (b, def) => {
        d.name = d.name.trim();
        if (!d.name) { toast(T('Give the exercise a name.')); return; }
        d.sec = d.sec.filter(k => k !== d.m);
        if (ex) Object.assign(ex, d); else state.custom.push(d);
        rebuildCustom(); save(); closeSheet(def);
        if (onSaved) onSaved(d.id);
        refreshAll();
      }
    },
    onInput: (el) => { const f = el.dataset.f; if (f) d[f] = el.value; }
  });
}
// a switch takes the name of the row it sits in (VoiceOver reads "Sound when rest is over, switch, on")
function nameSwitches(root) {
  for (const b of root.querySelectorAll('.switch[role="switch"]:not([aria-label])')) {
    const t = b.closest('.set-item'), h = t && t.querySelector('b');
    if (h) b.setAttribute('aria-label', h.textContent.trim());
  }
}
function toggle(on, action, extra = '') {
  return `<button class="switch ${on ? 'on' : ''}" role="switch" aria-checked="${!!on}" data-a="${action}" ${extra}><span></span></button>`;
}
function refreshAll() {
  render();
  if (A() && !ui.woHidden) renderWorkout();
  for (const s of sheets) if (s.live) refreshSheet(s);
}
/* ============================== Template editor ============================== */

// in a template: is left/right on for the whole exercise, and which side comes first
const tplUni = x => hasReps(getEx(x.exId).k) && !!(x.uni ?? (state.exPrefs[x.exId] || {}).uni ?? getEx(x.exId).uni);
const tplFirst = x => (x.sets.find(o => o.side) || {}).side || 'L';
function templateEditor(tplId, opts = {}) {
  const orig = tplId ? tplById(tplId) : null;
  const d = orig ? clone(orig) : { id: uid(), name: opts.name || T('New template'), note: '', ex: [], created: Date.now() };
  const isNew = !orig;
  openSheet({
    full: true,
    render: () => (tidySupersets(d.ex), `${sheetHead(isNew ? T('New template') : T('Edit template'), `<button class="btn primary sm" data-a="save">${T('Save')}</button>`, `<button class="btn ghost sm" data-a="sheetClose">${T('Cancel')}</button>`)}
      <div class="sheet-body pad tpl-ed">
        <label class="tpl-name"><span class="eyebrow">${T('Template')}</span><input data-f="name" value="${esc(d.name)}" autocomplete="off" aria-label="${T('Name')}" placeholder="${T('Name')}"></label>
        ${d.ex.length ? `<div class="facts tpl-facts"><span>${icon('dumbbell')}${TN(d.ex.length, '{n} exercise', '{n} exercises')}</span><span>${icon('rows')}${TN(tplWorkingSets(d), '{n} working set', '{n} working sets', { n: trimNum(tplWorkingSets(d), 1) })}</span><span>${icon('clock')}${TN(estMinutes(d), 'about {n} min', 'about {n} min')}</span></div>` : ''}
        <label class="tpl-note"><span class="eyebrow">${icon('note')}${T('Notes')}</span><textarea data-f="note" rows="2" placeholder="${T('Focus, tempo, anything to remember')}">${esc(d.note || '')}</textarea></label>
        ${d.ex.map((x, i) => {
          const ex = getEx(x.exId);
          return `<section class="tex"><div class="tex-h">${thumb(x.exId, 'md')}<span class="tex-name"><small class="eyebrow">${T('Exercise {n}', { n: i + 1 })} · ${esc(MUSCLES[ex.m])}${ex.eq && EQUIP[ex.eq] ? ' · ' + esc(EQUIP[ex.eq]) : ''}</small><b>${esc(ex.name)}</b></span><button class="icon-btn" data-a="texMenu" data-i="${i}" aria-label="${T('Options')}">${icon('dots')}</button></div>
            <div class="tex-meta"><span class="tex-scheme">${esc(scheme(x.sets))}</span>${x.ss ? `<span class="tex-ss">${icon('link')}${T('superset')}</span>` : ''}
              <label class="tex-rest">${icon('timer')}<span>${T('Rest')}</span><select data-f="rest" data-i="${i}" aria-label="${T('Rest')}">${REST_PRESETS.map(v => `<option value="${v}" ${v === (x.rest || state.settings.rest) ? 'selected' : ''}>${fmtRest(v)}</option>`).join('')}</select></label></div>
            <div class="tsets"><div class="tset head"><span>${T('Set')}</span><span>${esc(U())}</span><span>${T('Reps')}</span><span>${effName()}</span><span></span></div>
            ${x.sets.map((s, j) => `<div class="tset ${s.side ? (isPairTail(x.sets, j) ? 'pair-tail' : 'pair-head') : ''}">${badge(s.t, setLabel(x.sets, j), `data-a="tType" data-i="${i}" data-j="${j}"`, s.side)}
              <input class="cell" data-f="tw" data-i="${i}" data-j="${j}" inputmode="decimal" value="${s.tw != null ? dispW(s.tw) : ''}" placeholder="–" autocomplete="off" aria-label="${T('Starting weight')}">
              <input class="cell" data-f="tr" data-i="${i}" data-j="${j}" value="${esc(s.tr || '')}" placeholder="${s.t === 'W' ? T('any') : '8-12'}" autocomplete="off" aria-label="${T('Target reps')}">
              <input class="cell" data-f="trir" data-i="${i}" data-j="${j}" inputmode="decimal" value="${s.trir != null ? effDisp(s.trir) : ''}" placeholder="–" aria-label="${T('Target {eff}', { eff: effName() })}">
              <button class="icon-btn tdel" data-a="tDel" data-i="${i}" data-j="${j}" aria-label="${T('Delete set')}">${icon('x')}</button></div>`).join('')}</div>
            <div class="tex-f"><button class="btn sm ghost" data-a="tAdd" data-i="${i}">${icon('plus')}${T('Add set')}</button><button class="btn sm ghost warm" data-a="tAddW" data-i="${i}">${icon('flame')}${T('Warm-up')}</button></div></section>`;
        }).join('')}
        <button class="btn wide" data-a="addEx">${icon('plus')}${T('Add exercises')}</button>
        ${isNew ? '' : `<button class="btn wide danger ghost" data-a="del">${icon('trash')}${T('Delete template')}</button>`}
      </div>`),
    actions: {
      save: (b, def) => {
        d.name = (d.name || '').trim() || T('Template');
        tidySupersets(d.ex);
        if (isNew) state.templates.push(d); else Object.assign(orig, d);
        if (opts.onSaved) opts.onSaved(d.id);
        save(); closeSheet(def); refreshAll();
        toast(T('Saved {name}.', { name: d.name }));
      },
      addEx: (b, def) => pickExercises({ title: T('Add to template'), onPick: ids => {
        for (const id of ids) {
          const lp = lastPerf(id, Date.now()), ex = getEx(id);
          const rows = lp ? liftSets(lp.x.sets.filter(s => s.done)) : [{ t: 'N' }, { t: 'N' }, { t: 'N' }];
          const uni = hasReps(ex.k) && !!((state.exPrefs[id] || {}).uni ?? ex.uni);
          const sets = rows.map(s => ({ t: s.t, tr: s.t === 'W' ? '' : '8-12', trir: s.t === 'W' ? null : 2 }));
          d.ex.push({ exId: id, rest: (state.exPrefs[id] || {}).rest || state.settings.rest, note: '', ss: null, uni: uni || undefined, sets: uni ? tplSides(sets, true) : sets });
        }
        refreshSheet(def);
      } }),
      tType: (b, def) => {
        const x = d.ex[+b.dataset.i], j = +b.dataset.j, s = x.sets[j];
        const rows = [s, isPairTail(x.sets, j) ? x.sets[j - 1] : isPairTail(x.sets, j + 1) ? x.sets[j + 1] : null].filter(Boolean);
        const at = x.sets.indexOf(rows.length > 1 && x.sets.indexOf(rows[1]) < j ? rows[1] : s);
        menuSheet(T('Set type'), [
          ...TYPE_ORDER.map(t => [SET_TYPES[t].label, s.t === t ? 'check' : 'grip', () => { for (const o of rows) o.t = t; refreshSheet(def); }, { sub: SET_TYPES[t].desc }]),
          !hasReps(getEx(x.exId).k) ? null : rows.length > 1
            ? [T('Do both sides together'), 'side', () => { const { side, ...one } = x.sets[at]; x.uni = tplUni(x); x.sets.splice(at, 2, one); refreshSheet(def); }, { sub: T('Joins the left and right rows into one set') }]
            : [T('Do this set one side at a time'), 'side', () => { const f = tplFirst(x); x.uni = tplUni(x); x.sets.splice(at, 1, { ...s, side: f }, { ...s, side: otherSide(f) }); refreshSheet(def); }, { sub: T('Splits it into a left row and a right row') }]
        ]);
      },
      tDel: (b, def) => {
        const x = d.ex[+b.dataset.i], j = +b.dataset.j;
        if (isPairTail(x.sets, j)) x.sets.splice(j - 1, 2);
        else if (isPairTail(x.sets, j + 1)) x.sets.splice(j, 2);
        else x.sets.splice(j, 1);
        refreshSheet(def);
      },
      tAdd: (b, def) => {
        const x = d.ex[+b.dataset.i], l = x.sets.filter(s => s.t !== 'W').pop();
        const s = { t: 'N', tr: l ? l.tr : '8-12', trir: l ? l.trir : 2 };
        if (l && l.tw != null) s.tw = l.tw;
        const first = tplUni(x) && tplFirst(x);
        x.sets.push(...(first ? [{ ...s, side: first }, { ...s, side: otherSide(first) }] : [s]));
        refreshSheet(def);
      },
      tAddW: (b, def) => {
        const x = d.ex[+b.dataset.i], k = x.sets.filter(s => s.t === 'W').length, first = tplUni(x) && tplFirst(x);
        const s = { t: 'W', tr: '', trir: null };
        x.sets.splice(k, 0, ...(first ? [{ ...s, side: first }, { ...s, side: otherSide(first) }] : [s]));
        refreshSheet(def);
      },
      texMenu: (b, def) => {
        const i = +b.dataset.i, x = d.ex[i];
        menuSheet(getEx(x.exId).name, [
          i > 0 ? [T('Move up'), 'up', () => { d.ex.splice(i - 1, 0, d.ex.splice(i, 1)[0]); refreshSheet(def); }] : null,
          i < d.ex.length - 1 ? [T('Move down'), 'down', () => { d.ex.splice(i + 1, 0, d.ex.splice(i, 1)[0]); refreshSheet(def); }] : null,
          i < d.ex.length - 1 ? [x.ss && d.ex[i + 1].ss === x.ss ? T('Unlink from next exercise') : T('Superset with next exercise'), 'link', () => {
            if (x.ss && d.ex[i + 1].ss === x.ss) unlinkNext(d.ex, i); else linkNext(d.ex, i);
            refreshSheet(def);
          }] : null,
          hasReps(getEx(x.exId).k) ? [tplUni(x) ? T('Log both sides together') : T('Log left and right separately'), 'side', () => { x.uni = !tplUni(x); x.sets = tplSides(x.sets, x.uni); refreshSheet(def); }] : null,
          [T('Replace exercise'), 'swap', () => pickExercises({ single: true, title: T('Replace with'), onPick: ([id]) => { x.exId = id; delete x.free; refreshSheet(def); } })],
          [T('Remove from template'), 'trash', () => { d.ex.splice(i, 1); refreshSheet(def); }, { danger: true }]
        ]);
      },
      del: (b, def) => confirmSheet({
        title: T('Delete {name}?', { name: d.name }), text: T('Workouts you already did with it stay in your history.'), ok: T('Delete template'), danger: true,
        onOk: () => {
          deleteTemplate(d.id);
          save(); closeSheet(def); refreshAll();
        }
      })
    },
    onInput: (el) => {
      const f = el.dataset.f;
      if (f === 'name' || f === 'note') { d[f] = el.value; return; }
      const x = d.ex[+el.dataset.i];
      if (!x) return;
      if (f === 'rest') { x.rest = +el.value; return; }
      const s = x.sets[+el.dataset.j];
      if (f === 'tr') s.tr = latinDigits(el.value).trim();
      if (f === 'tw') { const v = parseNum(el.value); if (v == null) delete s.tw; else s.tw = toKg(v); }
      if (f === 'trir') {
        const v = parseNum(el.value.replace('+', ''));
        s.trir = v == null ? null : state.settings.effort === 'rpe' ? Math.max(0, 10 - v) : v;
      }
    }
  });
}
function tplMenu(id) {
  const t = tplById(id);
  menuSheet(t.name, [
    [T('Start workout'), 'play', () => startFromTemplate(id)],
    [T('Edit template'), 'edit', () => templateEditor(id)],
    [T('Duplicate'), 'copy', () => { const c = clone(t); c.id = uid(); c.name = T('{name} (copy)', { name: t.name }); delete c.from; state.templates.push(c); save(); render(); toast(T('Made {name}.', { name: c.name })); }],
    activeSplit() && !activeSplit().days.includes(id) ? [T('Add to {name}', { name: activeSplit().name }), 'plus', () => { activeSplit().days.push(id); save(); render(); toast(T('{name} is now a day in {split}.', { name: t.name, split: activeSplit().name })); }] : null,
    [T('Delete template'), 'trash', () => confirmSheet({ title: T('Delete {name}?', { name: t.name }), text: T('Workouts you already did with it stay in your history.'), ok: T('Delete'), danger: true,
      onOk: () => { deleteTemplate(id); save(); refreshAll(); } }), { danger: true }]
  ]);
}

/* ============================== Split editor ============================== */

function splitEditor(splitId) {
  const orig = splitId ? splitById(splitId) : null;
  const d = orig ? clone(orig) : { id: uid(), name: T('My split'), days: [], pos: 0 };
  const keep = () => { d.name = d.name.trim() || T('My split'); pruneDays(d); d.pos = Math.min(d.pos || 0, Math.max(0, d.days.length - 1)); };
  openSheet({
    cls: 'wide', live: true, split: d,
    render: () => `${sheetHead(orig ? T('Edit split') : T('New split'), `<button class="btn primary sm" data-a="save">${T('Save')}</button>`, `<button class="btn ghost sm" data-a="sheetClose">${T('Cancel')}</button>`)}
      <div class="sheet-body pad">
        <label class="field"><span>${T('Name')}</span><input data-f="name" value="${esc(d.name)}" autocomplete="off"></label>
        <p class="eyebrow list-h">${T('Days, in order')}</p>
        <div class="split-days">${d.days.map((tid, i) => {
          const t = isRest(tid) ? null : tplById(tid);
          if (!t && !isRest(tid)) return '';
          const name = t ? t.name : T('Rest day');
          const moves = `<button class="icon-btn" data-a="up" data-i="${i}" ${i === 0 ? 'disabled' : ''} aria-label="${T('Move {name} up', { name: esc(name) })}">${icon('up')}</button>
            <button class="icon-btn" data-a="down" data-i="${i}" ${i === d.days.length - 1 ? 'disabled' : ''} aria-label="${T('Move {name} down', { name: esc(name) })}">${icon('down')}</button>`;
          return t ? `<div class="split-day"><span class="tex-n">${i + 1}</span><span class="tex-name"><b>${esc(t.name)}</b><small>${TN(t.ex.length, '{n} exercise', '{n} exercises')}${i === d.pos ? ' · ' + T('up next') : ''}</small></span>
            ${moves}<button class="icon-btn" data-a="editDay" data-i="${i}" aria-label="${T('Edit {name}', { name: esc(t.name) })}">${icon('edit')}</button>
            <button class="icon-btn" data-a="rm" data-i="${i}" aria-label="${T('Remove {name} from split', { name: esc(t.name) })}">${icon('x')}</button></div>`
            : `<div class="split-day rest"><span class="tex-n">${icon('moon')}</span><span class="tex-name"><b>${T('Rest day')}</b><small>${T('Passes by itself with the calendar')}</small></span>
            ${moves}<button class="icon-btn" data-a="rm" data-i="${i}" aria-label="${T('Remove rest day')}">${icon('x')}</button></div>`;
        }).join('') || `<p class="muted">${T('No days yet.')}</p>`}</div>
        <div class="row-btns left"><button class="btn" data-a="addNew">${icon('plus')}${T('New day')}</button><button class="btn" data-a="addExisting">${icon('copy')}${T('Add a template')}</button><button class="btn" data-a="addRest">${icon('moon')}${T('Rest day')}</button></div>
        ${orig ? `<div class="row-btns left">${state.activeSplit !== d.id ? `<button class="btn" data-a="activate">${T('Make this my split')}</button>` : ''}<button class="btn danger ghost" data-a="del">${icon('trash')}${T('Delete split')}</button></div>` : ''}
      </div>`,
    actions: {
      save: (b, def) => {
        keep();
        if (orig) Object.assign(orig, d); else { state.splits.push(d); state.activeSplit = d.id; }
        save(); closeSheet(def); render();
      },
      up: (b, def) => { const i = +b.dataset.i; moveDay(d, i, i - 1); refreshSheet(def); },
      down: (b, def) => { const i = +b.dataset.i; moveDay(d, i, i + 1); refreshSheet(def); },
      rm: (b, def) => { dropDay(d, +b.dataset.i); refreshSheet(def); },
      editDay: (b) => templateEditor(d.days[+b.dataset.i]),
      addRest: (b, def) => { d.days.push('rest'); refreshSheet(def); },
      addNew: (b, def) => templateEditor(null, { name: T('Day {n}', { n: d.days.length + 1 }), onSaved: id => { d.days.push(id); refreshSheet(def); } }),
      addExisting: (b, def) => {
        const list = state.templates.filter(t => !d.days.includes(t.id));
        if (!list.length) { toast(T('Every template is already in this split.')); return; }
        menuSheet(T('Add a template'), list.map(t => [t.name, 'copy', () => { d.days.push(t.id); refreshSheet(def); }, { sub: TN(t.ex.length, '{n} exercise', '{n} exercises') }]));
      },
      activate: (b, def) => { keep(); Object.assign(orig, d); state.activeSplit = d.id; save(); closeSheet(def); render(); toast(T('{name} is now your split.', { name: d.name })); },
      del: (b, def) => confirmSheet({ title: T('Delete {name}?', { name: d.name }), text: T('Its templates and your history are kept. Only the split itself is removed.'), ok: T('Delete split'), danger: true,
        onOk: () => { state.splits = state.splits.filter(s => s.id !== d.id); if (state.activeSplit === d.id) state.activeSplit = state.splits[0] ? state.splits[0].id : null; save(); closeSheet(def); render(); } })
    },
    onInput: (el) => { if (el.dataset.f === 'name') d.name = el.value; }
  });
}
function splitSwitcher() {
  openSheet({
    cls: 'small',
    render: () => `${sheetHead(T('Change split'))}<div class="sheet-body menu">
      ${state.splits.map(s => `<button class="menu-item ${s.id === state.activeSplit ? 'on' : ''}" data-a="pick" data-id="${s.id}">${icon(s.id === state.activeSplit ? 'check' : 'calendar')}<span><b>${esc(s.name)}</b><small>${esc(splitNames(s).join(' · ')) || T('No days yet')}</small></span></button>`).join('')}
      <div class="menu-sep"></div>
      <button class="menu-item" data-a="new">${icon('plus')}<span><b>${T('Build a new split')}</b><small>${T('Pick the days and their order')}</small></span></button>
      <button class="menu-item" data-a="lib">${icon('list')}<span><b>${T('Browse ready-made splits')}</b></span></button></div>`,
    actions: {
      pick: (b, def) => { state.activeSplit = b.dataset.id; save(); closeSheet(def); render(); },
      new: (b, def) => { closeSheet(def); splitEditor(null); },
      lib: (b, def) => { closeSheet(def); showPlans(); }
    }
  });
}

/* ============================== History tab ============================== */

VIEWS.history = function () {
  const ws = state.workouts;
  const mStart = ui.hist.month || (() => { const d = new Date(); d.setDate(1); d.setHours(0, 0, 0, 0); return d.getTime(); })();
  ui.hist.month = mStart;
  let h = `<header class="page-h"><div><p class="eyebrow">${TN(ws.length, '{n} session logged', '{n} sessions logged')}</p><h1>${T('History')}</h1></div><button class="btn sm" data-a="logPast">${icon('plus')}${T('Log a past workout')}</button></header>`;
  h += calendarHTML(mStart);
  if (!ws.length) return h + `<section class="card pad empty"><h2>${T('No workouts yet')}</h2><p class="muted">${T('Finish a workout and it shows up here, with every set you did.')}</p></section>`;
  let list = ws.slice().reverse();
  if (ui.hist.day) list = list.filter(w => dayStart(w.start) === ui.hist.day);
  const all = list.length;
  list = list.slice(0, ui.histLimit || HIST_PAGE);
  const nth = [0, 0];
  sessionNums = new Map(ws.map(w => [w, ++nth[w.demo ? 1 : 0]]));
  if (ui.hist.day) h += `<div class="filter-note"><span>${T('Showing {date}', { date: esc(fmtDateY(ui.hist.day)) })}</span><button class="btn sm ghost" data-a="histDay" data-v="">${T('Show all')}</button></div>`;
  let lastBlock = null, lastMonth = null;
  // the diary's months, each with what was done in it
  const monthOf = ts => { const d = new Date(ts); return d.getFullYear() * 12 + d.getMonth(); }, months = new Map();
  for (const w of ws) { const k = monthOf(w.start), m = months.get(k) || { n: 0, vol: 0 }; m.n++; m.vol += workoutVolume(w); months.set(k, m); }
  h += `<div class="hist-list">`;
  for (const w of list) {
    const mk = monthOf(w.start);
    if (mk !== lastMonth && !ui.hist.day) {
      const m = months.get(mk), d = new Date(w.start);
      h += `<h2 class="hist-month"><span>${esc(d.toLocaleDateString(LOC, d.getFullYear() === new Date().getFullYear() ? { month: 'long' } : { month: 'long', year: 'numeric' }))}</span><small>${TN(m.n, '{n} workout', '{n} workouts')} · ${esc(fmtVol(m.vol))}</small></h2>`;
      lastMonth = mk;
    }
    const b = blockAt(w.start);
    if (b !== lastBlock && state.blocks.length > 1) {
      h += `<p class="block-div">${icon(b === curBlock() ? 'chart' : 'archive')}<span>${esc(blkName(b))}</span><small>${b === curBlock() ? T('current block') : T('earlier block')}${b.start ? ' · ' + T('from {date}', { date: esc(fmtDateY(b.start)) }) : ''}</small></p>`;
      lastBlock = b;
    }
    h += histCard(w);
  }
  sessionNums = null;
  return h + `</div>` + (all > list.length ? `<button class="btn wide more" data-a="histMore" data-auto>${T('Show {n} more · {left} left', { n: Math.min(HIST_PAGE, all - list.length), left: all - list.length })}</button>` : '');
};
const HIST_PAGE = 25;
let sessionNums = null;
function histCard(w) {
  const n = sessionNumber(w);
  const prs = (w.prs || []).length;
  return `<button class="hist-card" data-a="openWorkout" data-id="${w.id}">
    <span class="hist-day" aria-hidden="true"><b>${esc(dfmt(w.start, { day: 'numeric' }))}</b><small>${esc(dfmt(w.start, { weekday: 'short' }))}</small>${w.feel ? feelFace(w.feel) : ''}</span>
    <div class="hist-b"><div class="hist-top"><span class="hist-t"><b>${esc(w.name)}</b><span class="hist-n">#${n}</span>${w.demo ? `<span class="pill">${T('sample')}</span>` : ''}<span class="sr">${esc(fmtDate(w.start))}${w.feel ? `, ${T('felt: {how}', { how: esc(feelName(w.feel)) })}` : ''}</span></span><span class="stack" aria-hidden="true">${w.ex.slice(0, 3).map(x => thumb(x.exId, 'sm')).join('')}</span></div>
    <div class="hist-stats"><span>${fmtDuration(w.end - w.start)}</span><span>${TN(workingSets(w), '{n} set', '{n} sets')}</span><span>${fmtVol(workoutVolume(w))}</span>${prs ? `<span class="hist-prs">${icon('trophy')}${TN(prs, '{n} record', '{n} records')}</span>` : ''}</div>
    ${w.note ? `<p class="hist-note">${esc(w.note)}</p>` : ''}
    <div class="hist-ex">${w.ex.slice(0, 5).map(x => `<span>${trimNum(sum(x.sets, s => s.t !== 'W' ? setWeight(s) : 0), 1)} × ${esc(getEx(x.exId).name)}</span>`).join('')}${w.ex.length > 5 ? `<span class="muted">${T('+{n} more', { n: w.ex.length - 5 })}</span>` : ''}</div></div></button>`;
}
function calendarHTML(mStart) {
  const d = new Date(mStart);
  const y = d.getFullYear(), m = d.getMonth();
  const first = (new Date(y, m, 1).getDay() + 6) % 7, days = new Date(y, m + 1, 0).getDate();
  const counts = {};
  for (const w of state.workouts) { const k = dayStart(w.start); counts[k] = (counts[k] || 0) + 1; }
  const today = dayStart(Date.now());
  let cells = '';
  for (let i = 0; i < first; i++) cells += `<span></span>`;
  for (let i = 1; i <= days; i++) {
    const ts = new Date(y, m, i).getTime();
    const c = counts[ts] || 0;
    cells += `<button class="cal-d ${c ? 'has' : ''} ${ts === today ? 'today' : ''} ${ui.hist.day === ts ? 'on' : ''}" data-a="histDay" data-v="${c ? ts : ''}" ${c ? '' : 'tabindex="-1"'} aria-label="${c ? TN(c, '{date}, {n} workout', '{date}, {n} workouts', { date: esc(fmtDateY(ts)) }) : esc(fmtDateY(ts))}">${i}</button>`;
  }
  const monthCount = state.workouts.filter(w => { const x = new Date(w.start); return x.getFullYear() === y && x.getMonth() === m; }).length;
  return `<section class="card cal"><div class="cal-h"><button class="icon-btn" data-a="histMonth" data-d="-1" aria-label="${T('Previous month')}">${icon('left')}</button><div><b>${esc(d.toLocaleDateString(LOC, { month: 'long', year: 'numeric' }))}</b><small class="muted">${TN(monthCount, '{n} workout', '{n} workouts')}</small></div><button class="icon-btn" data-a="histMonth" data-d="1" aria-label="${T('Next month')}">${icon('right')}</button></div>
    <div class="cal-grid">${T('M T W T F S S').split(' ').map(x => `<span class="cal-w">${x}</span>`).join('')}${cells}</div></section>`;
}
function workoutSheet(id) {
  openSheet({
    cls: 'wide', live: true,
    render: () => {
      const w = state.workouts.find(o => o.id === id);
      if (!w) return `${sheetHead(T('Workout'))}<div class="sheet-body pad"><p>${T('This workout was deleted.')}</p></div>`;
      const b = blockAt(w.start);
      return `${sheetHead(esc(w.name), `<button class="btn sm" data-a="edit">${icon('edit')}${T('Edit')}</button>`)}
      <div class="sheet-body pad">
        <p class="eyebrow">${T('Session #{n} · {date}, {time}', { n: sessionNumber(w), date: esc(fmtDate(w.start)), time: esc(fmtTime(w.start)) })}${state.blocks.length > 1 ? ' · ' + esc(blkName(b)) : ''}</p>
        <div class="tiles"><div class="tile"><span>${T('Time')}</span><b>${fmtDuration(w.end - w.start)}</b></div><div class="tile"><span>${T('Working sets')}</span><b>${workingSets(w)}</b></div><div class="tile"><span>${T('Volume')}</span><b>${fmtVol(workoutVolume(w))}</b></div><div class="tile"><span>${T('Records')}</span><b>${(w.prs || []).length}</b></div></div>
        <div class="wd-feel"><h3>${T('How did it feel?')}</h3>${feelRow(w)}</div>
        ${w.note ? `<p class="note-text">${esc(w.note)}</p>` : ''}
        ${w.ex.map(x => {
          const ex = getEx(x.exId), k = ex.k;
          const prSets = new Set((w.prs || []).filter(p => p.exId === x.exId).map(p => p.set.id));
          return `<div class="wd-ex"><button class="wd-pic" data-a="openEx" data-id="${x.exId}" aria-label="${T('About {name}', { name: esc(ex.name) })}">${thumb(x.exId, 'lg')}</button><div class="wd-body">
            <button class="wd-name" data-a="openEx" data-id="${x.exId}"><b>${esc(ex.name)}</b></button>${x.note ? `<p class="muted small">${esc(x.note)}</p>` : ''}
            <ol class="lines">${x.sets.map((s, j) => `<li>${lineTag(x.sets, j)}<span class="num">${esc(fmtLine(x, s, k))}</span>${prSets.has(s.id) ? `<span class="pill good">${icon('trophy')}${T('Record')}</span>` : ''}</li>`).join('')}</ol></div></div>`;
        }).join('')}
        <div class="row-btns left"><button class="btn" data-a="cards">${icon('share')}${T('Share')}</button><button class="btn" data-a="repeat">${icon('play')}${T('Do it again')}</button><button class="btn" data-a="saveTpl">${icon('copy')}${T('Save as template')}</button><button class="btn danger ghost" data-a="del">${icon('trash')}${T('Delete')}</button></div>
      </div>`;
    },
    actions: {
      feel: (b, def) => { const w = state.workouts.find(o => o.id === id); if (w) { setFeel(w, +b.dataset.v); refreshSheet(def); render(); } },
      edit: () => editWorkout(id),
      cards: () => finishScreen(id, 'past'),
      repeat: () => { closeAllSheets(); repeatWorkout(state.workouts.find(o => o.id === id)); },
      saveTpl: () => templateFromWorkout(state.workouts.find(o => o.id === id)),
      del: (b, def) => confirmSheet({ title: T('Delete this workout?'), text: T('It’s removed from your history, charts and records.'), ok: T('Delete workout'), danger: true,
        onOk: () => {
          const w = state.workouts.find(o => o.id === id);
          state.workouts = state.workouts.filter(o => o.id !== id);
          recalcPRs();
          save(); closeSheet(def); render();
          toast(T('Workout deleted.'), { label: T('Undo'), fn: () => { state.workouts.push(w); state.workouts.sort((a, b2) => a.start - b2.start); recalcPRs(); save(); render(); } });
        } })
    }
  });
}

/* ============================== Exercises tab ============================== */

VIEWS.library = function () {
  return `<header class="page-h"><div><p class="eyebrow">${T('{n} built in · {mine} of yours', { n: LIB.length.toLocaleString(LOC), mine: state.custom.filter(c => !c.hidden).length })}</p><h1>${T('Exercises')}</h1></div><button class="btn sm" data-a="libNew">${icon('plus')}${T('New exercise')}</button></header>
    ${filterBar(ui.lib, 'lib')}<div class="ex-list card" id="libList">${libListHTML()}</div>`;
};
const PAGE = 40;
// typing in a search box: wait until there's a short pause before redrawing the list
let typeT = null;
const typed = fn => { clearTimeout(typeT); typeT = setTimeout(fn, 140); };
function moreButton(shown, total, action) {
  return total > shown ? `<button class="btn wide more" data-a="${action}" data-auto>${T('Show {n} more · {left} left', { n: Math.min(PAGE, total - shown), left: total - shown })}</button>` : '';
}
function libRows(list) {
  const used = {};
  for (const w of state.workouts) for (const x of w.ex) used[x.exId] = w.start;
  const rk = rankOn() ? new Map(rankTable().map(o => [o.id, o.now.tier])) : null;
  return list.map(e => `<button class="ex-row" data-a="openEx" data-id="${e.id}">${thumb(e.id, 'md')}<span class="ex-txt"><b>${esc(e.name)}</b><small>${esc(MUSCLES[e.m])} · ${esc(EQUIP[e.eq])}${e.uni ? ' · ' + T('one side') : ''}${e.custom ? ' · ' + T('yours') : ''}${used[e.id] ? ` · ${esc(relDay(used[e.id]))}` : ''}</small></span>${rk && rk.has(e.id) ? emblem(rk.get(e.id), 'xs ex-rank') : ''}${scorePill(e.id)}${icon('right', 'chev')}</button>`).join('');
}
// the exercises in your own workouts, the most recently done first
function recentExercises(n) {
  const ids = new Set(), own = mine(state.workouts);
  for (let i = own.length - 1; i >= 0 && ids.size < n; i--) for (const x of own[i].ex) if (ids.size < n && x.sets.some(s => s.done)) ids.add(x.exId);
  return [...ids].map(getEx);
}
function libListHTML() {
  const all = filterExercises(ui.lib), list = all.slice(0, ui.libLimit || PAGE), f = ui.lib;
  // with nothing searched or picked, the ones you've done lately come first
  const yours = !f.q && f.g === 'all' && (f.eq || 'all') === 'all' && f.sort !== 'score' ? recentExercises(8) : [];
  return (yours.length ? `<p class="eyebrow list-h accent">${T('Yours, latest first')}</p>${libRows(yours)}` : '') + `<p class="eyebrow list-h">${TN(all.length, '{n} exercise', '{n} exercises', { n: all.length.toLocaleString(LOC) })}</p>` + libRows(list)
    + moreButton(list.length, all.length, 'libMore')
    + (list.length ? '' : `<p class="muted pad">${T('Nothing matches.')} <button class="link" data-a="libNew">${T('Create “{q}”', { q: esc(ui.lib.q) })}</button></p>`);
}
function exerciseSheet(exId) {
  const st = { range: 'block', metric: null };
  openSheet({
    full: true, live: true,
    render: self => {
      const ex = getEx(exId), k = ex.k;
      if (!STEPS) loadSteps().then(d => { if (d && d[exId] && sheets.includes(self)) refreshSheet(self); });
      const steps = STEPS && STEPS[exId];
      const metrics = metricsFor(k);
      // changing how a custom exercise is logged can leave the chosen chart behind
      if (!metrics.some(m => m[0] === st.metric)) st.metric = metrics[0][0];
      const base = baseline(exId);
      const resets = (state.exResets[exId] || []).slice().sort((a, b) => a - b);
      const allPts = exSeries(exId, st.metric);
      const hasArchived = allPts.some(p => p.x < base);
      const pts = (st.range === 'all' ? allPts : allPts.filter(p => p.x >= base)).map(p => ({ ...p, dim: p.x < base }));
      const marks = st.range === 'all' ? [...state.blocks.slice(1).map(b => ({ x: b.start, label: blkName(b) })), ...resets.map(r => ({ x: r, label: T('Reset') }))] : [];
      const rec = records(exId, st.range === 'all' ? 0 : base);
      const prefs = state.exPrefs[exId] || {};
      const sessions = [];
      for (let i = state.workouts.length - 1; i >= 0; i--) {
        const w = state.workouts[i], xs = w.ex.filter(x => x.exId === exId && x.sets.some(s => s.done));
        if (xs.length) sessions.push({ w, xs });
      }
      const tiles = k === 'wr'
        ? [[T('Est. 1RM'), rec.e1rm ? fmtW(rec.e1rm, 1) : '—'], [T('Heaviest'), rec.w ? fmtW(rec.w) : '—'], [T('Best set'), rec.vol ? fmtVol(rec.vol) : '—'], [T('Sessions'), rec.sessions]]
        : k === 'bw' || k === 'aw' ? [[T('Most reps'), rec.reps || '—'], [T('Most added'), rec.w ? fmtW(rec.w) : '—'], [T('Sessions'), rec.sessions]]
        : k === 'dur' || k === 'wdur' ? [[T('Longest'), rec.sec ? fmtClock(rec.sec) : '—'], [T('Sessions'), rec.sessions]]
        : [[T('Farthest'), rec.dist ? dispDist(rec.dist, k) + ' ' + distUnit(k) : '—'], [T('Sessions'), rec.sessions]];
      const yt = 'https://www.youtube.com/results?search_query=' + encodeURIComponent((ex.en || ex.name) + ' exercise form');
      const photo = photos.get(exId), art = artOf(exId), mvm = moveOf(exId);
      return `${sheetHead(esc(ex.name), ex.custom ? `<button class="btn sm" data-a="editCustom">${icon('edit')}${T('Edit')}</button>` : '')}
      <div class="sheet-body pad exd">${ex.en ? `<p class="exd-en" lang="en" dir="ltr">${esc(ex.en)}</p>` : ''}
        <div class="exd-hero">${photo ? `<img class="exd-photo" src="${photo}" alt="${T('Your photo of {name}', { name: esc(ex.name) })}">` : ''}
          ${mvm && (art || b3Can()) ? `<figure class="exd-mv" data-b3="mv" data-ex="${esc(exId)}"><div class="b3-stage">${art ? `<span class="mv-pic${motionOn() ? '' : ' two'}"${motionOn() ? ' data-mv="pic"' : ''}>${artFrames(exId, art, ex.name)}</span>` : ''}</div>
            <div class="b3-ctl"><button class="b3-pp" data-a="b3Play" aria-label="${T('Pause')}">${icon('pause')}</button><input type="range" class="b3-scrub" min="0" max="1000" value="0" aria-label="${T('Move through the rep')}"><button class="b3-slow" data-a="b3Slow" aria-pressed="false">${T('Slow')}</button></div>
            <figcaption>${mvm.same ? '' : `<b>${T('Shown: {name}', { name: esc(T(mvm.name)) })}</b>`}<span>${esc(T(mvm.cue))}</span></figcaption></figure>` : ''}
          <div class="exd-map" data-b3="map" data-ex="${esc(exId)}"><div class="b3-stage">${figure('front', ex, 'full', true, true)}${figure('back', ex, 'full', true, true)}</div>
            <p class="exd-sides"><span>${T('Front')}</span><span>${T('Back')}</span></p></div></div>
        ${muscleKey(ex)}
        <div class="exd-legend"><button class="btn sm" data-a="photo">${icon('camera')}${photo ? T('Change photo') : T('Add your own photo')}</button>${photo ? `<button class="btn sm ghost" data-a="photoDel">${T('Remove photo')}</button>` : ''}</div>
        ${steps ? `<details class="howto" ${st.howto ? 'open' : ''}><summary data-a="howto">${icon('info')}${T('How to do it')}<span class="muted">${TN(steps.length, '{n} step', '{n} steps')}</span>${icon('down', 'chev')}</summary>
          ${drawingHTML(exId)}<ol class="steps">${steps.map(s => `<li>${esc(s)}</li>`).join('')}</ol><p class="muted small">${T('Instructions from the open {link} (MIT).', { link: '<a href="https://github.com/hasaneyldrm/exercises-dataset" target="_blank" rel="noopener">exercises-dataset</a>' })}</p></details>` : ''}
        ${scienceHTML(exId)}
        <div class="exd-tags"><span class="pill">${esc(MUSCLES[ex.m])}</span>${ex.sec.map(m => `<span class="pill quiet">${esc(MUSCLES[m])}</span>`).join('')}<span class="pill quiet">${esc(EQUIP[ex.eq])}</span><span class="pill quiet">${esc(KINDS[k])}</span>
          <a class="btn sm ghost" href="${yt}" target="_blank" rel="noopener">${icon('external')}${T('Watch how it’s done')}</a></div>
        ${hasArchived || resets.length || state.blocks.length > 1 ? `<div class="seg" role="group" aria-label="${T('Time range')}"><button class="${st.range === 'block' ? 'on' : ''}" data-a="range" data-v="block">${T('Since last reset')}</button><button class="${st.range === 'all' ? 'on' : ''}" data-a="range" data-v="all">${T('All time')}</button></div>` : ''}
        <div class="tiles">${tiles.map(([l, v]) => `<div class="tile"><span>${l}</span><b>${esc(String(v))}</b></div>`).join('')}</div>
        ${rankBlock(exId)}
        ${k === 'wr' && !rec.e1rm && rec.reps > E1RM_MAX_REPS ? `<p class="muted small">${T('Est. 1RM is worked out from sets of {n} reps or fewer; higher-rep sets still count for everything else.', { n: E1RM_MAX_REPS })}</p>` : ''}
        <div class="card chart-card"><div class="chart-top"><h3>${esc(metrics.find(m => m[0] === st.metric)[1])}</h3>${metrics.length > 1 ? `<div class="seg sm">${metrics.map(([id, l]) => `<button class="${st.metric === id ? 'on' : ''}" data-a="metric" data-v="${id}">${esc(l)}</button>`).join('')}</div>` : ''}</div>
          ${chartSlot({ type: 'line', points: pts, marks, h: 220, whole: st.metric === 'reps' || st.metric === 'sec', fmt: v => fmtMetric(st.metric, v, k), tick: v => st.metric === 'sec' ? fmtClock(v) : st.metric === 'dist' ? dispDist(v, k) : compact(isLb() && st.metric !== 'reps' ? v * KG_LB : v), aria: T('{name} progress', { name: ex.name }), empty: st.range === 'block' && hasArchived ? T('Nothing since your last reset yet. Switch to All time to see earlier sessions.') : T('Log this exercise to see your progress here.') })}
          ${st.range === 'all' && hasArchived ? `<p class="muted small">${T('Faded points are from before a reset.')}</p>` : ''}</div>
        ${k === 'wr' && Object.keys(rec.repMax).length ? `<h3 class="sub-h">${T('Best weight for each rep count')}</h3><div class="repmax">${Array.from({ length: 12 }, (_, i) => i + 1).filter(r => rec.repMax[r]).map(r => `<div><span>${TN(r, '{n} rep', '{n} reps')}</span><b>${esc(fmtW(rec.repMax[r]))}</b></div>`).join('')}</div>` : ''}
        <h3 class="sub-h">${T('Settings for this exercise')}</h3>
        <div class="card list-card">
          <div class="set-item"><div><b>${T('Rest timer')}</b><p class="muted">${T('Used when you add it to a workout.')}</p></div><button class="btn sm" data-a="rest">${fmtRest(prefs.rest || state.settings.rest)}</button></div>
          ${hasReps(k) ? `<div class="set-item"><div><b>${T('One side at a time')}</b><p class="muted">${T('Log left and right reps separately.')}</p></div>${toggle(prefs.uni ?? ex.uni, 'uni')}</div>` : ''}
          <div class="set-item"><div><b>${T('Machine setup')}</b><p class="muted">${esc(prefs.note || T('Seat, pads, handles, grip. Shown every time you do this exercise.'))}</p></div><button class="btn sm" data-a="note">${prefs.note ? T('Edit') : T('Add')}</button></div>
        </div>
        <h3 class="sub-h">${icon('reset')}${T('Progression')}</h3>
        <div class="card pad reset-card">
          <p>${base > 0 ? T('Records and charts count from <b>{date}</b>.', { date: esc(fmtDateY(base)) }) : T('Records and charts count from your first session.')} ${T('Resetting starts them fresh from today. Every set you’ve logged stays in History and under All time.')}</p>
          <div class="row-btns left"><button class="btn" data-a="reset">${icon('reset')}${T('Reset this exercise')}</button>${resets.length ? `<button class="btn ghost" data-a="undoReset">${icon('undo')}${T('Undo last reset')}</button>` : ''}</div>
          ${resets.length ? `<p class="muted small">${T('Earlier resets: {dates}', { dates: resets.map(r => esc(fmtDateY(r))).join(T(', ')) })}</p>` : ''}
        </div>
        <h3 class="sub-h">${T('History')}</h3>
        ${sessions.length ? `<div class="exd-hist">${sessions.slice(0, 40).map(({ w, xs }) => `<button class="exd-sess ${w.start < base ? 'archived' : ''}" data-a="openWorkout" data-id="${w.id}"><span class="exd-date"><b>${esc(fmtShort(w.start))}</b><small>${esc(w.name)}</small>${xs.filter(x => x.note).map(x => `<small class="exd-note">${icon('note')}${esc(x.note)}</small>`).join('')}</span><span class="exd-sets">${xs.map(x => x.sets.filter(s => s.done).map(s => `<span class="${s.t === 'W' ? 'warm' : ''}">${s.side || s.t !== 'N' ? `<i class="${s.t === 'N' ? 'side-' + s.side : 't-' + s.t}">${s.t === 'N' ? '' : esc(SET_TYPES[s.t].short)}${s.side ? `<b class="side-${s.side}">${s.side}</b>` : ''}</i>` : ''}${esc(fmtSet(x, s, k))}</span>`).join('')).join('')}</span></button>`).join('')}</div>` : `<p class="muted">${T('You haven’t logged this one yet.')}</p>`}
        ${ex.custom ? `<button class="btn wide danger ghost" data-a="delCustom">${icon('trash')}${T('Delete exercise')}</button>` : ''}
      </div>`;
    },
    actions: {
      range: (b, def) => { st.range = b.dataset.v; refreshSheet(def); },
      rankAdj: (b, def) => { const v = +b.dataset.v; state.exPrefs[exId] = { ...(state.exPrefs[exId] || {}), rankAdj: v || undefined }; if (!v) delete state.exPrefs[exId].rankAdj; save(); refreshSheet(def); render(); },
      howto: (b, def, ev) => { ev.preventDefault(); st.howto = !st.howto; b.parentElement.open = st.howto; },
      photo: () => pickPhoto(exId),
      photoDel: (b, def) => { storePhoto(exId, null); refreshAll(); toast(T('Photo removed.')); },
      metric: (b, def) => { st.metric = b.dataset.v; refreshSheet(def); },
      rest: (b, def) => restChooser({ title: T('Rest timer'), current: (state.exPrefs[exId] || {}).rest || state.settings.rest, onPick: v => { (state.exPrefs[exId] = state.exPrefs[exId] || {}).rest = v; save(); refreshSheet(def); } }),
      uni: (b, def) => { const p = state.exPrefs[exId] = state.exPrefs[exId] || {}; p.uni = !(p.uni ?? getEx(exId).uni); save(); refreshSheet(def); },
      note: (b, def) => inputSheet({ title: T('Setup note'), label: getEx(exId).name, value: (state.exPrefs[exId] || {}).note || '', multiline: true, onOk: v => { (state.exPrefs[exId] = state.exPrefs[exId] || {}).note = v; save(); refreshSheet(def); } }),
      reset: (b, def) => resetExercise(exId, () => refreshSheet(def)),
      undoReset: (b, def) => { undoExReset(exId); refreshSheet(def); toast(T('Last reset undone.')); },
      editCustom: (b, def) => customExerciseSheet(exId, null, () => refreshSheet(def)),
      delCustom: (b, def) => {
        // the open workout counts too: an exercise you're doing right now is only hidden
        const n = state.workouts.filter(w => w.ex.some(x => x.exId === exId)).length + state.templates.filter(t => t.ex.some(x => x.exId === exId)).length + (state.active && state.active.ex.some(x => x.exId === exId) ? 1 : 0);
        confirmSheet({ title: T('Delete {name}?', { name: getEx(exId).name }), text: n ? T('It’s used in your history, templates or this workout, so it’s hidden from the list but kept there.') : T('This can’t be undone.'), ok: T('Delete'), danger: true,
          onOk: () => { const c = customMap.get(exId); if (n) c.hidden = true; else state.custom = state.custom.filter(x => x.id !== exId); rebuildCustom(); save(); closeSheet(def); refreshAll(); } });
      }
    }
  });
}

/* ============================== Progress tab ============================== */

/* ============================== Lift ranks: Wood to Olympian, from your bodyweight (the standards are in ranks.js) ============================== */
const RK = window.LS_RANKS;
const rankOn = () => !!(RK && state.settings.ranks && state.body && state.body.bw > 0);
const tierName = i => T(RK.TIERS[i].name);
// what a rank stands for, in a few words
const tierMean = i => T(RK.TIERS[i].mean);
const tierColor = i => RK.TIERS[i].c[1];
// its name as text: a deeper shade on light pages, so silver, gold and platinum can be read
const tierInk = i => darkNow() ? tierColor(i) : `color-mix(in srgb, ${tierColor(i)} ${[75, 70, 55, 51, 51, 74, 78, 87, 50][i]}%, #000)`;
const emblem = (i, cls = '') => `<span class="rank-e ${cls}"><img src="${rankImg(i, /\b(xs|sm|tier)\b/.test(cls))}" alt="${esc(tierName(i))}" loading="lazy" decoding="async" draggable="false"></span>`;
// the same picture inside a share card
const rankPic = (i, x, y, w) => `<image data-body="1" href="${rankImg(i)}" x="${x}" y="${y}" width="${w}" height="${w}"/>`;
const basisMemo = new Map();
function rankBasis(id) {
  const ex = getEx(id), key = `${id}|${ex.name}|${ex.eq}|${ex.k}|${ex.uni}`;
  if (!basisMemo.has(key)) basisMemo.set(key, RK.basis(ex, (sciOf(id) || {}).pattern));
  return basisMemo.get(key);
}
// a set's weight as its rank sees it: the estimated 1RM, with your bodyweight in it for pull-ups and dips
function rankLoad(b, x, s, bw) {
  if (!s.done || NO_RECORD.has(s.t)) return 0;
  const r = recReps(x, s);
  if (b.per === 'total') { const tot = getEx(x.exId).k === 'aw' ? bw - (+s.w || 0) : bw + (+s.w || 0); return tot > 0 ? e1rm(tot, r) : 0; }
  return e1rm(+s.w || 0, r);
}
const RANK_RECENT = 180 * DAY, RANK_FIRST = 14 * DAY;
// your bodyweight on a day: the latest you'd given by then (your first one, for days before it)
function bwAt(ts) {
  const b = state.body, log = b.log || [];
  if (!log.length) return b.bw;
  let v = log[0].bw;
  for (const e of log) { if (e.at <= ts) v = e.bw; else break; }
  return v;
}
const ladderAt = (id, b, ts) => RK.ladder(b, { ...state.body, bw: bwAt(ts) }, machRank(b) ? rankAdj(id) : 0);
const CONF_W = { data: 1, est: 0.85, logs: 0.85, rough: 0.6 };
// machines and cables: you can say how yours reads next to free weights (measured from logs or not)
const machRank = b => b.conf === 'rough' || b.conf === 'logs';
const rankAdj = id => (state.exPrefs[id] || {}).rankAdj || 0;
const rankLadder = (id, b) => RK.ladder(b, state.body, machRank(b) ? rankAdj(id) : 0);
// every ranked exercise you've done, best first: where you started (your best in your first two weeks of it) and
// where you are (your best in the last six months, or your best ever if it's been longer). Saved workouts before
// `upTo` only; worked out again only when your workouts or details change
let rankMemo = ['', null];
function rankTable(upTo = Infinity) {
  const p = state.body, last = state.workouts[state.workouts.length - 1];
  const key = [state.workouts.length, last && last.id, last && last.end, p.sex, p.bw, p.age, (p.log || []).length, Object.entries(state.exPrefs).filter(([, v]) => v && v.rankAdj).map(([k, v]) => k + v.rankAdj).join()].join('|');
  if (upTo === Infinity && rankMemo[0] === key) return rankMemo[1];
  const now = upTo === Infinity ? Date.now() : upTo, m = new Map();
  for (const w of state.workouts) {
    if (w.start >= upTo) break;
    for (const x of w.ex) {
      const b = rankBasis(x.exId);
      if (b.why) continue;
      let o = m.get(x.exId);
      const bw = bwAt(w.start);
      for (const s of x.sets) {
        const v = rankLoad(b, x, s, bw);
        if (!(v > 0)) continue;
        if (!o) { o = { id: x.exId, b, first: w.start, start: 0, best: 0, bestAt: 0, bestSet: null, recent: 0, recentSet: null }; m.set(x.exId, o); }
        if (w.start < o.first + RANK_FIRST) o.start = Math.max(o.start, v);
        if (v > o.best) { o.best = v; o.bestAt = w.start; o.bestSet = { x, s, at: w.start }; }
        if (w.start >= now - RANK_RECENT && v > o.recent) { o.recent = v; o.recentSet = { x, s, at: w.start }; }
      }
    }
  }
  for (const o of m.values()) {
    o.lad = rankLadder(o.id, o.b);
    o.stale = !o.recent;
    o.load = o.recent || o.best;
    o.set = o.recentSet || o.bestSet;
    o.now = RK.place(o.load, o.lad);
    // where you started, against the standards for your bodyweight back then
    o.was = RK.place(o.start, ladderAt(o.id, o.b, o.first));
  }
  const out = [...m.values()].sort((a, b) => b.now.score - a.now.score);
  if (upTo === Infinity) rankMemo = [key, out];
  return out;
}
// every rank-up in your history, newest first: an exercise's best ever moving it up a rank (against the standards for
// your bodyweight on that day), from its second session on
let rankUpMemo = ['', null];
function rankUpHistory() {
  rankTable();
  const key = rankMemo[0];
  if (rankUpMemo[0] === key) return rankUpMemo[1];
  const run = new Map(), out = [];
  for (const w of state.workouts) {
    const bw = bwAt(w.start);
    for (const x of w.ex) {
      const b = rankBasis(x.exId);
      if (b.why) continue;
      let top = 0;
      for (const s of x.sets) top = Math.max(top, rankLoad(b, x, s, bw));
      const was = run.get(x.exId) || 0;
      if (!(top > was)) continue;
      if (was > 0) { const lad = ladderAt(x.exId, b, w.start), t0 = RK.place(was, lad).tier, t1 = RK.place(top, lad).tier; if (t1 > t0) out.push({ at: w.start, id: x.exId, from: t0, to: t1 }); }
      run.set(x.exId, top);
    }
  }
  out.reverse();
  rankUpMemo = [key, out];
  return out;
}
// each muscle's rank: its best exercise (a helper muscle counts a tier lower)
function muscleRanks(rows, when = 'now') {
  const m = {};
  for (const o of rows) {
    const ex = getEx(o.id), sc = o[when].score;
    const put = (mm, v) => { if (!m[mm] || v > m[mm]) m[mm] = v; };
    put(ex.m, sc);
    for (const s of ex.sec) put(s, Math.max(0, sc - 1));
  }
  return m;
}
// your overall rank: each muscle's best exercise, averaged, with estimated and rough ranks counting less
function overallRank(rows, when = 'now') {
  const per = {};
  for (const o of rows) { const m = getEx(o.id).m, sc = o[when].score; if (!per[m] || sc > per[m].sc) per[m] = { sc, w: CONF_W[o.b.conf] }; }
  const v = Object.values(per);
  if (!v.length) return null;
  const score = sum(v, x => x.sc * x.w) / sum(v, x => x.w), tier = Math.min(8, Math.floor(score));
  return { score, tier, frac: tier === 8 ? 1 : score - tier };
}
// each muscle with a rank, plated in its rank's metal; the higher ranks glow
function tierGroups(mr) {
  const by = {};
  for (const [m, sc] of Object.entries(mr)) for (const mm of m === 'fullbody' ? FULL_BODY : [m]) { const t = Math.min(8, Math.floor(sc)); if (by[mm] == null || t > by[mm]) by[mm] = t; }
  const g = [];
  for (let t = 0; t <= 8; t++) { const keys = Object.keys(by).filter(k => by[k] === t); if (keys.length) g.push([metalRamp(RK.TIERS[t]), keys, t > 3 ? RK.TIERS[t].glow || RK.TIERS[t].c[1] : '', t > 5 ? 1 : .6]); }
  return g;
}
// the two views of your ranks, for the page: the light render in light mode
function rankBody(mr, cls = '') {
  const src = darkNow() ? 'dark' : 'light', c = { id: 'rk', bodyRamp: src === 'dark' ? [[0, '#050507'], [BD_MID.dark, '#686B75'], [1, '#D2D5DC']] : [[0, '#000000'], [1, '#FFFFFF']] };
  return `<span class="rank-body ${cls}">${['front', 'back'].map(v => bodyArt(c, v, tierGroups(mr), 0, 0, 119, BD_BOX, src)).join('')}</span>`;
}
// the overall rank is its own thing: no percentile, just what it's made of
const rankAbout = n => TN(n, 'Your composite strength rank, from {n} ranked exercise so far.', 'Your composite strength rank across {n} ranked exercises.');
// whose standards they are, right where they're used; a tap changes them
const rankProfile = () => { const p = state.body; return `<button class="rank-prof" data-a="rankSetup">${[signed(fmtW(p.bw, 1)), p.sex === 'F' ? T('Female') : T('Male'), p.age ? T('Age {n}', { n: p.age }) : ''].filter(Boolean).join('<span class="dot"> · </span>')}${icon('edit')}</button>`; };
const perText = b => b.per === 'hand' ? T('per dumbbell') : b.per === 'side' ? T('per side') : b.per === 'total' ? T('with your bodyweight') : '';
// how far along: the share of the way to the next tier, and how much more that takes
function rankNext(o) {
  if (o.now.tier === 8) return T('The top rank');
  return T('{w} more for {tier}', { w: fmtW(Math.max(0.1, o.now.next - o.load), 1), tier: tierName(o.now.tier + 1) });
}
const rankRow = o => `<button class="rank-row" data-a="openEx" data-id="${o.id}">${emblem(o.now.tier, 'sm')}
  <span class="rank-n"><b>${esc(getEx(o.id).name)}</b><small><span style="color:${tierInk(o.now.tier)}">${tierName(o.now.tier)}${o.b.conf === 'rough' ? ' ≈' : ''}</span> · ${T('est. 1RM {w}', { w: fmtW(o.load, 1) })}${o.b.per ? ` ${perText(o.b)}` : ''}</small>
  <span class="rank-bar" style="--tc:${tierColor(Math.min(8, o.now.tier + 1))}"><i style="width:${Math.round(o.now.frac * 100)}%"></i></span><small class="rank-to">${esc(rankNext(o))}</small></span></button>`;
// the Progress page: your overall rank, your muscles from where you started to now, and your best lifts
function ranksSection() {
  if (!RK) return '';
  if (!rankOn()) return state.flags.rankPromoOff ? '' : `<section class="card rank-promo"><span class="rank-promo-e">${[1, 3, 5].map(i => emblem(i, 'sm')).join('')}</span><div><b>${T('Lift ranks')}</b>
    <p>${T('See how strong you are for your bodyweight, Wood to Olympian, for each lift. Optional, and it stays on this phone.')}</p>
    <div class="row-btns left"><button class="btn sm primary" data-a="rankSetup">${T('Turn on')}</button><button class="btn sm ghost" data-a="rankPromoOff">${T('Not now')}</button></div></div></section>`;
  const rows = rankTable();
  if (!rows.length) return `<section class="card rank-card rank-empty">${emblem(0, 'md dim')}<div><b>${T('Lift ranks')}</b><p class="muted">${T('Log a set of a ranked exercise (a squat, press, row, pulldown, curl…) and its rank shows here.')}</p></div></section>`;
  const all = overallRank(rows), was = overallRank(rows, 'was');
  return `<section class="card rank-card">
    ${rankStage(all.tier, T('Overall rank'))}
    <div class="rank-way" style="${tierVars(all.tier)}"><span class="rank-track" role="img" aria-label="${T('Rank {n} of 9', { n: all.tier + 1 })}">${RK.TIERS.map((t, k) => `<i class="${k < all.tier ? 'on' : k === all.tier ? 'cur' : ''}" style="--c:${tierColor(k)};--p:${k === all.tier ? Math.max(8, Math.round(all.frac * 100)) : 0}%"></i>`).join('')}</span>
      <b>${all.tier < 8 ? T('{p}% of the way to {tier}', { p: Math.round(all.frac * 100), tier: tierName(all.tier + 1) }) : T('The top rank')}</b>
      <p>${rankAbout(rows.length)}</p>${rankProfile()}</div>
    <div class="rank-maps"><figure>${rankBody(muscleRanks(rows, 'was'))}<figcaption>${TC('Start', 'rank')} · ${was ? tierName(was.tier) : '—'}</figcaption></figure><span class="rank-arrow">${icon(RTL ? 'left' : 'right')}</span><figure>${rankBody(muscleRanks(rows))}<figcaption>${T('Now')} · ${tierName(all.tier)}</figcaption></figure></div>
    <div><h3 class="sub-h rank-lh">${T('Lift ranks')}</h3><p class="muted small rank-lp">${T('Each one is a rank for that exercise alone.')}</p><div class="rank-list">${rows.slice(0, 4).map(rankRow).join('')}</div></div>
    <div class="row-btns left"><button class="btn sm" data-a="rankAll">${T('All your ranks')}</button></div>
  </section>`;
}
// the moves a rank can do, once the live one is there
const rankMoves = i => !window.LS_RANK3D || !r3Can() ? '' : window.LS_RANK3D.MOVES[i].map((m, k) => `<button data-a="move" data-i="${k}" style="--t:${m.d}s"><i></i><span>${T(m.n)}</span></button>`).join('');
function r3Moves() { for (const b of $$('.r3-moves')) b.innerHTML = rankMoves(+b.dataset.r); }
// every rank to look at and play with, then your lifts grouped by how sure each one is, and how they work
function ranksSheet(at) {
  const mine = () => { const rows = rankTable(); return rows.length ? overallRank(rows) : null; };
  const st = { pick: at != null ? at : (mine() || { tier: 0 }).tier };
  const where = i => { const a = mine(); return !a ? T('Rank {n} of 9', { n: i + 1 }) : i === a.tier ? T('Your overall rank') : i > a.tier ? T('Still ahead of you: rank {n} of 9', { n: i + 1 }) : T('Behind you: rank {n} of 9', { n: i + 1 }); };
  const arrows = `<button class="r3-go prev" data-a="step" data-d="-1" aria-label="${T('Previous rank')}">${icon(RTL ? 'right' : 'left')}</button><button class="r3-go next" data-a="step" data-d="1" aria-label="${T('Next rank')}">${icon(RTL ? 'left' : 'right')}</button>`;
  const go = (d, i) => {
    if (i < 0 || i > 8 || i === st.pick) return;
    st.pick = i; haptic();
    const h = $('.r3', d.el), im = $('.r3-still', h), mv = $('.r3-moves', d.el);
    h.dataset.r3 = i; h.style.cssText = tierVars(i); im.src = rankImg(i); im.alt = tierName(i);
    $('.r3-top', h).textContent = where(i); $('.r3-name b', h).textContent = tierName(i); $('.r3-name span', h).textContent = tierMean(i);
    for (const b of $$('.r3-shelf button', d.el)) { const on = +b.dataset.i === i; b.classList.toggle('on', on); b.setAttribute('aria-pressed', on); }
    $('.r3-go.prev', h).disabled = i === 0; $('.r3-go.next', h).disabled = i === 8;
    mv.dataset.r = i; mv.style.cssText = tierVars(i); r3Moves(); r3Scan();
  };
  openSheet({
    cls: 'rank-sheet', label: T('Your ranks'),
    render: () => {
      const rows = rankTable(), a = mine(), groups = [['data', T('From competition records')], ['est', T('Estimated from the big lifts')], ['logs', T('From lifters’ logs: machines and cables')], ['rough', T('Rough: machines and cables')]];
      return `${sheetHead(T('Your ranks'))}<div class="sheet-body pad">
        ${rankStage(st.pick, where(st.pick), arrows.replace('prev" ', `prev" ${st.pick === 0 ? 'disabled ' : ''}`).replace('next" ', `next" ${st.pick === 8 ? 'disabled ' : ''}`), 'big')}
        <div class="r3-moves" data-r="${st.pick}" style="${tierVars(st.pick)}">${rankMoves(st.pick)}</div>
        <div class="r3-shelf" role="group" aria-label="${T('The nine ranks')}" style="--done:${a ? ((a.tier + (a.tier === 8 ? 0 : a.frac)) / 8 * 100).toFixed(1) : 0}%">${RK.TIERS.map((t, i) => `<button class="${st.pick === i ? 'on' : ''}" data-a="tier" data-i="${i}" aria-pressed="${st.pick === i}" aria-label="${tierName(i)}">${emblem(i, 'tier')}</button>`).join('')}</div>
        ${a ? `<div class="rank-way"><p>${rankAbout(rows.length)}</p>${rankProfile()}</div><h3 class="sub-h rank-lh">${T('Lift ranks')}</h3><p class="muted small rank-lp">${T('Each one is a rank for that exercise alone.')}</p>` : ''}
        ${groups.map(([c, h]) => { const g = rows.filter(o => o.b.conf === c); return g.length ? `<h3 class="sub-h">${h}</h3><div class="rank-list">${g.map(rankRow).join('')}</div>` : ''; }).join('')}
        ${(ups => ups.length ? `<h3 class="sub-h">${T('Rank-ups')}</h3><div class="rank-ups">${ups.slice(0, 30).map(u => `<button class="rank-up-row" data-a="openEx" data-id="${u.id}">${emblem(u.to, 'sm')}<span class="rank-up-t"><b>${esc(getEx(u.id).name)}</b><small>${tierName(u.from)} → <span style="color:${tierInk(u.to)}">${tierName(u.to)}</span></small></span><small class="rank-up-d">${esc(fmtShort(u.at))}</small></button>`).join('')}</div>` : '')(rankUpHistory())}
        <h3 class="sub-h">${T('How ranks work')}</h3>
        <div class="prose small rank-how">
          <p>${T('Each exercise is ranked from your best estimated 1RM in the last six months (your best ever if it’s been longer), against people of your sex and bodyweight.')}</p>
          <p>${T('The standards come from OpenPowerlifting’s public records: the best squat, bench press and deadlift of every raw lifter in ten federations, 659,000 results. Gold starts at the bottom 15% of those competitors, Platinum at 40%, Diamond at 65%, Champion at 85%, Titan at 95% and Olympian at the top 1%. Silver is 80% of Gold, Bronze 60%, and Wood is everyone starting out.')}</p>
          <p>${T('Other exercises are measured against the nearest of the three by a typical ratio, so they are estimates. Machines and cables are rough: the same weight reads differently on each one, so you can tell each machine how it reads.')}</p>
          <p>${T('If you give your age, the standards follow how strength changes with age in the same records. Height and years of training aren’t used: once your bodyweight is known, height changes little, and ranks compare what you lift.')}</p>
          <p class="muted">${T('Data: OpenPowerlifting (openpowerlifting.org), public domain.')}</p>
        </div>
        <h3 class="sub-h">${T('Sources')}</h3>
        <p class="muted small">${T('The studies and data behind the ranks, by what they support, each with what it found.')}</p>
        <div class="rank-src">${RK.SOURCES.map(([h, items]) => `<details><summary><span>${T(h)}</span><small>${items.length}</small></summary><ul>${items.map(([k, note]) => `<li>${rankRef(k)}<span class="rs-t" lang="en">${esc(RK.REFS[k].title)}</span><span class="rs-n">${esc(T(note))}</span></li>`).join('')}</ul></details>`).join('')}</div>
        <div class="row-btns left"><button class="btn" data-a="details">${T('Your details')}</button></div></div>`;
    },
    actions: { details: () => rankSetup(), tier: (b, d) => go(d, +b.dataset.i), step: (b, d) => go(d, st.pick + +b.dataset.d), move: b => { if (R3.E && R3.at && R3.E.rank === st.pick && !R3.E.st.up) { R3.E.play(+b.dataset.i); haptic(); } } }
  });
}
// a source behind the ranks: a link where there's one to give
const rankRef = k => { const r = RK.REFS[k]; return !r ? '' : r.url ? `<a href="${r.url}" target="_blank" rel="noopener">${esc(r.cite)}</a>` : `<b lang="en">${esc(r.cite)}</b>`; };
// the sources behind one exercise's standard: the meet records for the big three, the studies behind its ratio, and
// for a machine, why machines are rough; a ratio no study gives is a rule of thumb
const rankSrcOf = b => [...new Set([...(b.conf === 'data' ? ['opl', 'vandenhoek2024'] : []), ...(b.src || []), ...(machRank(b) ? ['cotterman2005', 'haugen2023'] : [])])];
// a standard that comes from what lifters log: how many lifts, what it's matched against, what that makes it for you,
// and what's still a judgement (a variation scaled by a rule of thumb, a machine that reads its own way)
function slHow(b, lift) {
  const n = RK.SL[b.sl].n, p = Math.round(RK.share(b, state.body) * 100);
  return (n ? T('Based on self-reported exercise data ({n} lifts on Strength Level), with percentile-aligned comparisons against the {lift}. For you that comes to about {p}% of the {lift} standard.', { n: n.toLocaleString(LOC), lift, p })
    : T('Based on self-reported exercise data on Strength Level, with percentile-aligned comparisons against the {lift}. For you that comes to about {p}% of the {lift} standard.', { lift, p }))
    + ' ' + T('This is an estimated benchmark, not a direct comparison of matched lifters.')
    + (b.k ? ' ' + T('This variation is scaled from the standard one by a rule of thumb.') : '')
    + (machRank(b) ? ' ' + T('Machines differ too: say below how yours reads.') : '');
}
// in an exercise's details: its rank, the ladder for your bodyweight, and how it's worked out
function rankBlock(id) {
  if (!rankOn()) return '';
  const b = rankBasis(id);
  if (b.why) return `<p class="muted small rank-not">${b.why === 'machine' ? T('Not ranked: how much this shows depends too much on the machine or setup.') : T('Not ranked: there’s no fair standard for this kind of exercise.')}</p>`;
  const o = rankTable().find(r => r.id === id), lad = o ? o.lad : rankLadder(id, b), cur = o ? o.now.tier : -1;
  const lift = { S: T('squat'), D: T('deadlift') }[b.ref] || T('bench press');
  const how = b.conf === 'data' ? T('From competition records: raw lifters of your sex and bodyweight.')
    : b.per === 'total' ? T('Estimated from the bench press standards, counting your bodyweight plus anything added.')
    : b.sl ? slHow(b, lift)
    : b.conf === 'est' ? T('Estimated from the {lift} standards: this is usually about {p}% of it.', { lift, p: Math.round(b.r * 100) })
    : T('Rough: estimated from the {lift} standards at about {p}%, and machines differ.', { lift, p: Math.round(b.r * 100) });
  return `<section class="rank-ex">
    <button class="rank-ex-top" data-a="rankSee" data-i="${Math.max(0, cur)}" style="--tc:${cur >= 0 ? tierColor(cur) : 'var(--muted)'}">${emblem(Math.max(0, cur), cur < 0 ? 'lg dim' : 'lg')}<div><span class="eyebrow">${T('Rank in this lift')}</span><b ${cur >= 0 ? `style="color:${tierInk(cur)}"` : ''}>${cur >= 0 ? tierName(cur) + (b.conf === 'rough' ? ' ≈' : '') : T('Not ranked yet')}</b>${cur >= 0 ? `<small class="rank-ex-mean">${tierMean(cur)}</small>` : ''}
      <small>${o ? `${T('est. 1RM {w}', { w: fmtW(o.load, 1) })}${b.per ? ' ' + perText(b) : ''} · ${esc(rankNext(o))}` : T('Log a set to get a rank.')}</small></div>${icon('right', 'chev')}</button>
    <ol class="rank-ladder">${lad.map((v, i) => `<li class="${i === cur ? 'on' : ''}" style="--tc:${tierColor(i)}">${emblem(i, 'xs')}<span class="rl-n">${tierName(i)}</span><b dir="ltr">${i ? fmtW(v, 0) + '+' : '—'}</b></li>`).reverse().join('')}</ol>
    <p class="muted small">${how}${b.per ? ' ' + T('Weights are {per}.', { per: perText(b) }) : ''}</p>${rankProfile()}
    ${(src => `<p class="rv-src rank-src-line">${src.length ? `<span class="basis study">${icon('flask')}${T('Studies')}</span>${src.map(rankRef).join('<span class="dot"> · </span>')}` : `<span class="basis rule">${T('Rule of thumb')}</span>${T('a typical ratio to the {lift}', { lift })}`}</p>`)(rankSrcOf(b))}
    ${o ? `<div class="row-btns left"><button class="btn sm" data-a="rankShare" data-id="${id}">${icon('share')}${T('Share your rank')}</button></div>` : ''}
    ${machRank(b) ? `<div class="rank-adj"><p class="small">${T('Next to free weights, this machine reads:')}</p><div class="seg" role="group">${[[-1, TC('Light', 'machine')], [0, T('Typical')], [1, T('Heavy')]].map(([v, l]) => `<button class="${rankAdj(id) === v ? 'on' : ''}" data-a="rankAdj" data-v="${v}" aria-pressed="${rankAdj(id) === v}">${l}</button>`).join('')}</div>
      <p class="muted small">${T('Heavy: it shows bigger numbers than free weights would (long levers, light stacks), so its standards go up a quarter. Light: down a fifth.')}</p></div>` : ''}
  </section>`;
}
// in a workout: the exercise's rank (today's sets count) and the next rank as a set at the reps you're aiming for:
// the top of your rep range, or the reps of your best set. Weights round up to your weight step
function rankHint(w, x, i) {
  if (!rankOn()) return '';
  const b = rankBasis(x.exId);
  if (b.why) return '';
  const row = rankTable().find(o => o.id === x.exId), bw = state.body.bw;
  let load = row ? row.load : 0;
  for (const o of w.ex) if (o.exId === x.exId) for (const s of o.sets) load = Math.max(load, rankLoad(b, o, s, bw));
  if (!(load > 0)) return '';
  const lad = row ? row.lad : rankLadder(x.exId, b), pl = RK.place(load, lad);
  let next = '';
  if (pl.tier < 8) {
    const work = x.sets.find(s => s.t !== 'W' && s.tr), top = work ? +String(work.tr).split('-').pop() : 0;
    const r = Math.min(E1RM_MAX_REPS, Math.max(1, top || (row && row.set ? recReps(row.set.x, row.set.s) : 5) || 5));
    const need = pl.next / (r === 1 ? 1 : 1 + r / 30), step = +state.settings.step || (isLb() ? 5 : 2.5);
    const up = kg => { const d = isLb() ? kg * KG_LB : kg, v = Math.ceil(d / step - 1e-9) * step; return isLb() ? v / KG_LB : v; };
    const set = b.per === 'total' ? (need <= bw ? T('bodyweight × {r}', { r }) : `+${fmtW(up(need - bw))} × ${r}`) : `${fmtW(up(need))} × ${r}`;
    next = T('{tier} at {set}', { tier: tierName(pl.tier + 1), set });
  }
  if (pl.tier < 8 && pl.frac > .75) { R3.near.add(pl.tier); r3Soon(); }
  return `<button class="rank-hint" data-a="exInfo" data-e="${i}" style="--tc:${tierColor(pl.tier)};--tk:${tierInk(pl.tier)}">${emblem(pl.tier, 'xs')}<span class="rank-hint-t"><b>${tierName(pl.tier)}${b.conf === 'rough' ? ' ≈' : ''}</b>${next ? `<span>${T('next: {target}', { target: next })}${b.per && b.per !== 'total' ? ' ' + perText(b) : ''}</span>` : `<span>${T('The top rank')}</span>`}</span><span class="rank-bar" style="--tc:${tierColor(Math.min(8, pl.tier + 1))}"><i style="width:${Math.round(pl.frac * 100)}%"></i></span></button>`;
}
// a rank-up, full screen for a moment: the new emblem rising out of light, then the banner
function rankTakeover(up, ex) {
  let el = $('#rankfx');
  if (!el) { el = document.createElement('div'); el.id = 'rankfx'; el.setAttribute('role', 'status'); el.setAttribute('aria-live', 'assertive'); el.hidden = true; document.body.append(el); }
  const t = RK.TIERS[up[1]];
  el.style.cssText = `--tc:${t.c[1]}; --tg:${t.glow}; --t0:${t.c[0]}; --t2:${t.c[2]}`;
  // sparks that fly out from the emblem and drift up
  const sparks = Array.from({ length: 16 }, (_, i) => { const a = (i / 16) * Math.PI * 2 + Math.random() * 0.4, d = 90 + Math.random() * 90;
    return `<i style="--x:${Math.round(Math.cos(a) * d)}px; --y:${Math.round(Math.sin(a) * d * 0.8 - 40)}px; --d:${(0.45 + Math.random() * 0.5).toFixed(2)}s; --s:${(0.6 + Math.random() * 0.8).toFixed(2)}"></i>`; }).join('');
  const say = `<b class="rkfx-kick">${T('Rank up')}</b><b class="rkfx-tier">${tierName(up[1])}</b><span class="rkfx-ex">${esc(ex.name)}</span>
    <span class="rkfx-from">${emblem(up[0], 'xs')}<span>${tierName(up[0])}</span>${icon(RTL ? 'left' : 'right')}${emblem(up[1], 'xs')}<span>${tierName(up[1])}</span></span>`;
  const label = esc(T('Rank up: {tier}!', { tier: tierName(up[1]) })), E = R3.E;
  clearTimeout(rankfxTimer);
  // both ranks are ready in 3D: the old one spins up until it bursts into the new one
  if (E && r3Can() && !E.st.up && R3.have.has(up[0]) && R3.have.has(up[1])) {
    el.innerHTML = `<button class="rkfx rkfx-live" data-a="rankfxHide" aria-label="${label}"><span class="r3" data-r3="${up[0]}"><span class="r3-stage"></span></span><span class="rkfx-say">${say}</span></button>`;
    el.hidden = false;
    el.classList.remove('in', 'out', 'up'); void el.offsetWidth; el.classList.add('in');
    E.show(up[0], 1, true).then(() => { if (el.hidden || R3.E !== E) return; r3Scan(); E.rankUp(up[1]); });
    rankfxTimer = setTimeout(rankfxHide, 4400);
    return 4400;
  }
  // or with pictures: the old rank breaks apart and the new one lands with a shockwave and sparks
  el.innerHTML = `<button class="rkfx" data-a="rankfxHide" aria-label="${label}"><span class="rkfx-rays"></span><span class="rkfx-rays r2"></span><span class="rkfx-glow"></span>
    <span class="rkfx-stage"><span class="rkfx-old">${emblem(up[0], 'lg')}</span><span class="rkfx-ring"></span><span class="rkfx-ring r2"></span><span class="rkfx-new">${emblem(up[1], 'lg')}</span><span class="rkfx-sparks">${sparks}</span></span>
    ${say}</button>`;
  el.hidden = false;
  el.classList.remove('in', 'out'); void el.offsetWidth; el.classList.add('in');
  setTimeout(() => { if (!el.hidden) confetti(innerWidth / 2, innerHeight * 0.38, { n: 200, colors: [...t.c, t.glow, '#FFFFFF'], power: 1.3 }); }, 520);
  rankfxTimer = setTimeout(rankfxHide, 2500);
  return 2500;
}
let rankfxTimer = null;
function rankfxHide() {
  const el = $('#rankfx');
  clearTimeout(rankfxTimer);
  if (!el || el.hidden) return;
  el.classList.remove('in'); el.classList.add('out');
  setTimeout(() => { if (el.classList.contains('out')) { el.hidden = true; el.classList.remove('out', 'up'); if (R3.E && R3.at && el.contains(R3.at)) { if (R3.E.st.up) r3Drop(); el.innerHTML = ''; r3Scan(); } } }, 350);
}
// your rank in one exercise, as a card to share: the emblem, the rank, the lift and the set
function cardRankOf(o) {
  return rankCard(o, o.now.tier, T('Your rank'), o.set ? `${fmtSet(o.set.x, o.set.s)}${o.b.per && o.b.per !== 'total' ? ' ' + perText(o.b) : ''}` : '', T('est. 1RM {w} · {bw} bodyweight', { w: fmtW(o.load, 1), bw: fmtW(state.body.bw, 1) }), '', 'rank');
}
async function shareRank(id) {
  const o = rankTable().find(r => r.id === id);
  if (!o) return;
  const cd = cardRankOf(o);
  let blob = null;
  try { blob = await cardPNG(cd); } catch (e) { blob = null; }
  if (!blob) { toast(T('The picture couldn’t be made on this device.')); return; }
  await shareBlob(blob, `lifting-sanity-rank-${id}.png`);
}
// a picture to the share sheet where there is one, or saved as a file
async function shareBlob(blob, name) {
  const file = new File([blob], name, { type: 'image/png' });
  try { if (navigator.canShare && navigator.canShare({ files: [file] })) { await navigator.share({ files: [file] }); return; } }
  catch (e) { if (e && e.name === 'AbortError') return; }
  const a = document.createElement('a');
  a.href = URL.createObjectURL(file); a.download = file.name;
  document.body.append(a); a.click();
  setTimeout(() => { URL.revokeObjectURL(a.href); a.remove(); }, 1000);
  toast(T('Picture saved.'));
}
// your details: which standards, bodyweight, and age if you like; saved, ranks are on
function rankSetup() {
  const p = { sex: 'M', bw: null, age: null, ...(state.body || {}) }, lb = isLb();
  const shown = p.bw ? trimNum(lb ? p.bw * KG_LB : p.bw, 1) : '';
  openSheet({
    cls: 'rank-setup', label: T('Lift ranks'),
    render: () => `${sheetHead(T('Lift ranks'), `<button class="btn sm primary" data-a="save">${T('Save')}</button>`, `<button class="btn ghost sm" data-a="sheetClose">${T('Cancel')}</button>`)}
      <div class="sheet-body pad">
        <div class="rank-hero">${[0, 1, 2, 3, 4, 5, 6, 7, 8].map(i => emblem(i, 'sm')).join('')}</div>
        <p>${T('Each lift gets a rank, Wood to Olympian, from how much you lift for your bodyweight. The standards come from 659,000 raw powerlifting results; other exercises are set against them, using what lifters log for 29 common ones and a typical ratio for the rest.')}</p>
        <div class="field"><span class="field-l">${T('Standards')}</span><div class="seg" role="group">${[['M', T('Men’s')], ['F', T('Women’s')]].map(([v, l]) => `<button class="${p.sex === v ? 'on' : ''}" data-a="sex" data-v="${v}" aria-pressed="${p.sex === v}">${l}</button>`).join('')}</div></div>
        <label class="field"><span class="field-l">${T('Bodyweight ({unit})', { unit: U() })}</span><input type="text" inputmode="decimal" data-f="bw" value="${shown}" placeholder="${lb ? '176' : '80'}" autocomplete="off"></label>
        <label class="field"><span class="field-l">${T('Age (optional)')}</span><input type="text" inputmode="numeric" data-f="age" value="${p.age || ''}" placeholder="—" autocomplete="off"></label>
        <p class="muted small">${T('Height and years of training aren’t needed: once your bodyweight is known, height changes little, and ranks compare what you lift. All of it stays on this phone (and in your backups).')}</p>
        ${state.settings.ranks ? `<div class="row-btns left"><button class="btn ghost" data-a="off">${T('Turn ranks off')}</button></div>` : ''}
      </div>`,
    actions: {
      sex: (b, d) => { p.sex = b.dataset.v; for (const x of $$('[data-a="sex"]', d.el)) { x.classList.toggle('on', x === b); x.setAttribute('aria-pressed', x === b); } },
      save: (b, d) => {
        const bw = parseNum($('[data-f="bw"]', d.el).value), age = parseNum($('[data-f="age"]', d.el).value), kg = bw == null ? null : lb ? bw / KG_LB : bw;
        if (!(kg >= 30 && kg <= 250)) { toast(T('Type your bodyweight first.')); $('[data-f="bw"]', d.el).focus(); return; }
        if (age != null && !(age >= 10 && age <= 100)) { toast(T('That age doesn’t look right.')); return; }
        // each new bodyweight is kept with its day, so older workouts are ranked at the bodyweight you had then
        const bwKg = +trimNum(kg, 2), log = (state.body && state.body.log ? state.body.log : []).slice();
        if (!log.length || Math.abs(log[log.length - 1].bw - bwKg) > 0.05) log.push({ at: Date.now(), bw: bwKg });
        state.body = { ...(state.body || {}), sex: p.sex, bw: bwKg, age: age == null ? null : Math.round(age), at: Date.now(), log: log.slice(-200) };
        state.settings.ranks = true;
        save(); closeSheet(d); bodySprite(); render(); renderWorkout();
        toast(T('Ranks are on.'));
      },
      off: (b, d) => { state.settings.ranks = false; save(); closeSheet(d); render(); }
    }
  });
}

VIEWS.progress = function () {
  const b = curBlock(), [from] = blockRange(b);
  // what counts as yours (this week, the block's sessions and volume) leaves the sample workouts out, as Train does; the
  // charts and lists still show them, so there's something to look at
  const inBlock = workoutsIn(from, Infinity), ownBlock = mine(inBlock);
  const wk = weekStart(Date.now());
  const thisWeek = mine(workoutsIn(wk, Infinity));
  // weeks counted on the calendar, so a week with a clock change (167 or 169 hours) is neither skipped nor cut short
  const weekFrom = (ts, n) => { const d = new Date(ts); d.setDate(d.getDate() + 7 * n); return d.getTime(); };
  const weeks = Array.from({ length: 12 }, (_, i) => weekFrom(wk, i - 11));
  const vol = weeks.map(s => ({ s, ws: workoutsIn(s, weekFrom(s, 1)) }));
  const archived = state.blocks.slice(0, -1).reverse();
  let h = `<header class="page-h"><div><p class="eyebrow">${TN(mine(state.workouts).length, '{n} session all time', '{n} sessions all time')}</p><h1>${T('Progress')}</h1></div></header>`;
  h += storyCard();
  h += meCard();
  h += ranksSection();
  const block = `<section class="card block-card"><div class="block-top"><div><p class="eyebrow accent">${T('Current block')}</p><h2><button class="link-h" data-a="blockRename">${esc(blkName(b))}${icon('edit')}</button></h2>
      <p class="muted">${b.why ? `${esc(T(BLOCK_WHY.find(x => x[0] === b.why)[1]))}${b.load ? ` (${esc(loadName(b.load))})` : ''} · ` : ''}${b.start ? `${T('Since {date}', { date: esc(fmtDateY(b.start)) })} · ` : ''}${TN(ownBlock.length, '{n} session', '{n} sessions')} · ${T('{vol} lifted', { vol: fmtVol(sum(ownBlock, workoutVolume)) })}</p></div>
      <div class="block-btns"><button class="btn" data-a="blockReset">${icon('reset')}${T('Reset progression')}</button>${archived.length ? `<button class="btn ghost" data-a="blockUndo">${icon('undo')}${T('Undo reset')}</button>` : ''}</div></div>
    <p class="small muted">${T('Starting a new block gives you fresh records and charts for everything, for a new program, after a break or after an injury. To start just one exercise fresh, pick it below, or use its ⋯ menu in a workout. Everything stays saved below and in History.')}</p><button class="btn sm reset-any" data-a="resetAny">${icon('reset')}${T('Reset one exercise…')}</button></section>`;
  h += `<div class="tiles four">
    <div class="tile"><span>${T('This week')}</span><b>${thisWeek.length}</b><small>${TN(thisWeek.length, 'session', 'sessions')}</small></div>
    <div class="tile"><span>${T('Week streak')}</span><b>${streakWeeks()}</b><small>${T('weeks in a row')}</small></div>
    <div class="tile"><span>${T('Sets this week')}</span><b>${trimNum(sum(thisWeek, workingSets), 1)}</b><small>${T('working sets')}</small></div>
    <div class="tile"><span>${T('Block volume')}</span><b>${esc(fmtVol(sum(ownBlock, workoutVolume)).replace(' ' + U(), ''))}</b><small>${T('{unit} lifted', { unit: U() })}</small></div></div>`;
  h += feelCard();
  h += liftsSection(from, Infinity, T('Your lifts this block'));
  h += `<section class="card chart-card"><div class="chart-top"><h3>${T('Weekly volume')}</h3><span class="muted small">${T('last 12 weeks, {unit}', { unit: U() })}</span></div>
    ${chartSlot({ type: 'bars', h: 200, bars: vol.map(v => ({ v: (isLb() ? KG_LB : 1) * sum(v.ws, workoutVolume), label: fmtShort(v.s), tip: `${T('Week of {date}', { date: fmtShort(v.s) })} · ${TN(v.ws.length, '{n} session', '{n} sessions')}` })), fmt: v => compact(v) + ' ' + U(), aria: T('Weekly volume, last 12 weeks'), empty: T('Finish a workout to start this chart.') })}</section>`;
  const ms = muscleSets(workoutsIn(Date.now() - 7 * DAY, Infinity));
  const maxM = Math.max(22, ...ms.map(m => m[1]));
  h += `<section class="card chart-card"><div class="chart-top"><h3>${T('Sets per muscle')}</h3><span class="muted small">${T('last 7 days')}</span></div>
    ${ms.length ? `<div class="mbars">${ms.map(([m, c]) => `<div class="mbar"><span class="mbar-l">${esc(MUSCLES[m])}</span><span class="mbar-t"><span class="band" style="left:${10 / maxM * 100}%;width:${10 / maxM * 100}%"></span><span class="fill" style="width:${c / maxM * 100}%"></span></span><span class="mbar-v">${trimNum(c, 1)}</span></div>`).join('')}</div>
    <p class="muted small">${T('Shaded band: 10 to 20 sets a week, a common range for growth. Sets for helper muscles count as half.')}</p>` : `<p class="chart-empty">${T('No sets in the last 7 days.')}</p>`}</section>`;
  const prs = [], kindName = { 'Est. 1RM': T('Est. 1RM'), Heaviest: T('Heaviest'), 'Most reps': T('Most reps'), Longest: T('Longest'), Farthest: T('Farthest') };
  // an exercise's records of one day on one line: its best set, and everything it beat
  for (const w of inBlock.slice().reverse()) for (const p of w.prs || []) {
    const o = prs.find(q => q.w === w && q.p.exId === p.exId);
    if (o) { if (!o.kinds.includes(p.kind)) o.kinds.push(p.kind); if (p.kind === 'Est. 1RM') o.p = p; } else if (prs.length < 10) prs.push({ w, p, kinds: [p.kind] });
  }
  if (prs.length) h += `<section class="section"><h2 class="section-h">${T('Recent records')}</h2><div class="card list-card">${prs.map(({ w, p, kinds }) => `<button class="pr-item" data-a="openEx" data-id="${p.exId}">${icon('trophy')}<span><b>${esc(getEx(p.exId).name)}</b><small>${kinds.map(k => esc(kindName[k] || k)).join(' · ')} · ${esc(fmtShort(w.start))}</small></span><span class="num">${esc(fmtSet({ uni: p.uni, exId: p.exId }, p.set, null, false))}</span></button>`).join('')}</div></section>`;
  h += weekCard();
  h += block;
  if (archived.length) h += `<section class="section"><h2 class="section-h">${T('Earlier blocks')}</h2><p class="muted section-sub">${T('Saved progress from before each reset.')}</p><div class="tpl-grid">${archived.map(bk => {
    const [f, t] = blockRange(bk), ws = workoutsIn(f, t);
    return `<button class="tpl-card block-old" data-a="openBlock" data-id="${bk.id}"><span class="tpl-main"><b>${esc(blkName(bk))}</b><span class="muted">${bk.start ? `${esc(fmtShort(bk.start))} – ${esc(fmtShort(t))}` : T('Start – {to}', { to: esc(fmtShort(t)) })}</span><span class="tpl-ex">${TN(ws.length, '{n} session', '{n} sessions')} · ${esc(fmtVol(sum(ws, workoutVolume)))}</span></span>${icon('right', 'chev')}</button>`;
  }).join('')}</div></section>`;
  return h;
};
// the top of Progress: everything you've lifted, what that's as heavy as, and the muscles your last four weeks went to
function storyCard() {
  const own = mine(state.workouts), dark = darkNow(), heat = bodyHeat(muscleSets(own.filter(w => w.start > Date.now() - 28 * DAY)));
  const hex = getComputedStyle(document.documentElement).getPropertyValue('--accent').trim(), hot = /^#[0-9a-f]{6}$/i.test(hex) ? hex : '#0A84FF';
  const c = { id: 'sy', hot: [hot, hot], bodyRamp: dark ? [[0, '#050507'], [BD_MID.dark, '#686B75'], [1, '#D2D5DC']] : [[0, '#000000'], [1, '#FFFFFF']] };
  const body = `<div class="story-body" aria-hidden="true">${['front', 'back'].map(v => cardBody(c, v, heat, 0, 0, 150, BD_BOX, dark ? 'dark' : 'light')).join('')}</div>`;
  if (!own.length) return `<section class="card story empty"><div class="story-t"><p class="eyebrow accent">${T('Your story so far')}</p><h2>${T('It starts with the first set.')}</h2><p class="muted">${T('Every workout you log adds to this page: what you lifted, how much stronger you got and which muscles did the work.')}</p></div>${body}</section>`;
  const vol = sum(own, workoutVolume), hrs = sum(own, w => Math.max(0, (w.end || w.start) - w.start)) / 3600e3, recs = sum(own, w => new Set((w.prs || []).map(p => p.exId)).size), heavy = heavyAs(vol), g = blockGains(curBlock())[0];
  const num = fmtVol(vol).replace(' ' + U(), '');
  return `<section class="card story"><div class="story-t"><p class="eyebrow accent">${T('Your story so far')}</p>
      <p class="story-n"><b>${esc(num)}</b> <span>${T('{unit} lifted', { unit: U() })}</span></p>
      ${heavy ? `<p class="story-as">${esc(heavy)}</p>` : ''}
      <p class="muted small">${T('Since {date}', { date: esc(fmtDateY(own[0].start)) })}</p></div>${body}
    <dl class="story-s"><div><dt>${TN(own.length, 'workout', 'workouts')}</dt><dd>${own.length}</dd></div><div><dt>${T('hours trained')}</dt><dd>${trimNum(hrs, hrs < 10 ? 1 : 0)}</dd></div><div><dt>${TN(recs, 'lift bettered', 'lifts bettered')}</dt><dd>${recs}</dd></div></dl>
    ${g ? `<button class="story-g" data-a="openEx" data-id="${g.id}">${icon('up')}<span>${T('Biggest climb: <b>{name}</b>', { name: esc(getEx(g.id).name) })}<small>${T('Est. 1RM')}</small></span><em dir="ltr">+${Math.round(g.g * 100)}%</em></button>` : ''}</section>`;
}
/* ----- your body in 3D: height, weight and body fat give him his build, the lifts you're strongest on make their muscles
   bigger, and what still looks off is moved by hand, all of it or one muscle at a time ----- */
const ME_FAT = { M: [[6, 0, 0], [10, .1, 0], [15, .36, 0], [20, .62, .08], [25, .86, .28], [30, 1, .55], [35, 1, .82], [42, 1, 1.05]] };
const ME_LEAN = [[16.5, -1.15], [18, -.98], [19.5, -.76], [21, -.5], [22.5, -.24], [24, .06], [25.5, .4], [27, .75], [29, 1.1]];
const along = (t, v, k = 1) => { let i = 1; while (i < t.length - 1 && v > t[i][0]) i++; const a = t[i - 1], b = t[i], f = Math.max(0, Math.min(1, (v - a[0]) / (b[0] - a[0]))); return a[k] + (b[k] - a[k]) * f; };
// your numbers, with a guess for what you haven't given (guess: which ones): body fat from height, weight and age (Deurenberg)
function meBody() {
  const b = state.body || {}, p = state.profile || {}, sex = b.sex || (figSex() === 'female' ? 'F' : 'M'), ht = b.ht || (sex === 'F' ? 165 : 177), bw = b.bw || (sex === 'F' ? 64 : 78);
  const bmi = bw / (ht / 100) ** 2, est = Math.max(sex === 'F' ? 16 : 9, Math.min(45, Math.round(1.2 * bmi + .23 * (b.age || 28) - (sex === 'M' ? 10.8 : 0) - 5.4)));
  return { sex, ht, bw, bf: b.bf || est, adj: { all: 0, m: {}, ...(b.adj || {}) }, guess: { ht: !b.ht, bw: !b.bw, bf: !b.bf }, new: !b.ht && !b.bf && !p.none };
}
const meLean = d => { const lean = d.bw * (1 - d.bf / 100), h = d.ht / 100; return { lean, fat: d.bw - lean, ffmi: lean / (h * h) + 6.1 * (1.8 - h) }; };
// how far each muscle's best lift is ahead of (or behind) your others, in ranks; and the exercise that says so
function meStrong() {
  if (!RK || !(state.body && state.body.bw > 0)) return {};
  const rows = rankTable(), mr = muscleRanks(rows), ks = Object.keys(mr).filter(k => k !== 'fullbody'), o = {};
  if (ks.length < 3) return {};
  const mean = sum(ks, k => mr[k]) / ks.length;
  for (const k of ks) { const top = rows.filter(r => getEx(r.id).m === k).sort((a, b) => b.now.score - a.now.score)[0]; o[k] = { d: mr[k] - mean, tier: Math.min(8, Math.floor(mr[k])), id: top && top.id }; }
  return o;
}
// the shape he should have now
function meShape() {
  const d = meBody(), { ffmi } = meLean(d), st = meStrong(), base = along(ME_LEAN, ffmi) + d.adj.all * .09, size = {};
  for (const k of Object.keys(MUSCLES)) size[k] = Math.max(-1.2, Math.min(1.35, base + (st[k] ? Math.max(-.42, Math.min(.42, st[k].d * .17)) : 0) + (d.adj.m[k] || 0) * .1));
  // the woman's scale runs about 8 points higher for the same look
  const bf = d.bf - (d.sex === 'F' ? 8 : 0);
  return { fat: along(ME_FAT.M, bf), big: along(ME_FAT.M, bf, 2), thin: Math.max(0, Math.min(1, (19.6 - ffmi) / 3 - d.adj.all * .06)), size, far: 1.13 * 178 / d.ht };
}
// he eases from what he was to what he should be, a little every frame
function meEase(now) {
  const M = ui.me, E = B3.E;
  if (!M || !E) return;
  const t = M.to, c = M.at, k = now || !motionOn() ? 1 : .14;
  let far = 0;
  for (const n of ['fat', 'big', 'thin', 'far']) { const v = t[n] - c[n]; far = Math.max(far, Math.abs(v)); c[n] += v * k; }
  for (const n in t.size) { const v = t.size[n] - (c.size[n] || 0); far = Math.max(far, Math.abs(v)); c.size[n] = (c.size[n] || 0) + v * k; }
  if (far < .002 && !now) return;
  E.shape(c); E.st.td = c.far * (M.k || 1); if (now) E.st.d = E.st.td;
}
function meShow() {
  const E = B3.E, st = E.st, M = ui.me || (ui.me = { sel: '', pose: 'stand', at: null });
  M.to = meShape();
  // the first time he starts as the plain figure and turns into you
  const first = !M.at;
  if (first) M.at = { fat: 0, big: 0, thin: 0, size: {}, far: M.to.far };
  E.motion(M.pose); E.mo.rate = 1; if (!motionOn()) E.scrub(1);
  // in the page the poses' names are under his feet, so he stands a little higher and smaller
  M.k = B3.at && B3.at.dataset.ex === 'sheet' ? 1.12 : 1; const mid = M.k > 1 ? .84 : .925;
  st.fit = ''; st.auto = 1; st.idle = 9; st.vy = 0; st.tx = st.ttx = 0; st.z = st.tz = mid; st.tp = st.pitch = 0; st.d = st.td = M.to.far * M.k; st.hm = [M.to.far * M.k, mid, 0];
  if (first) { st.yaw = st.ty = -.42; st.vy = 0; }
  meEase(!first || !motionOn()); if (first) E.shape(M.at); meLight();
  st.skip = true; for (let i = 0; i < 30; i++) E.step(1 / 30); st.skip = false; st.pump = st.pv = 0;
}
const meLight = () => { const M = ui.me, c = b3Cols().hit; if (B3.E && M) B3.E.light(M.sel ? { [M.sel]: [c, 1] } : { neck: [c, .01] }); };
function meTap(hit) {
  const h = B3.at, g = hit && MUSCLES[hit.group] ? hit.group : '';
  if (h && !h.closest('.sheet')) { meSheet(); return; }
  mePick(g && g !== ui.me.sel ? g : '');
}
function mePick(g) {
  const M = ui.me, def = sheets.find(d => d.me);
  if (!M || !def) return;
  M.sel = g; haptic(); meLight();
  if (g && B3.E) B3.E.flex(.6);
  const box = $('.me-one', def.el); if (box) { box.innerHTML = meOne(); if (g) box.scrollIntoView({ block: 'nearest', behavior: motionOn() ? 'smooth' : 'auto' }); }
}
// what a body fat number looks like, so a guess can be checked against the mirror
function meLook(d) {
  const v = d.bf - (d.sex === 'F' ? 8 : 0);
  return v < 7 ? T('Competition lean: every muscle and vein shows. Hard to hold for long.') : v < 11 ? T('Very lean: clear abs without flexing, veins on the arms.') : v < 15 ? T('Lean: abs show, sharper when you flex.') : v < 20 ? T('Fit: a hint of abs in good light.')
    : v < 25 ? T('Average: a soft waist, little definition.') : v < 32 ? T('Higher: a round waist, muscles covered.') : T('High: a full belly and soft arms and chest.');
}
const htText = cm => isLb() ? `${Math.floor(Math.round(cm / 2.54) / 12)}′${Math.round(cm / 2.54) % 12}″` : `${Math.round(cm)}`;
const htRead = t => { const m = isLb() && String(t).match(/(\d+)\D+(\d+)/), n = parseNum(t); return m ? (+m[1] * 12 + +m[2]) * 2.54 : n == null ? null : isLb() ? (n < 9 ? n * 30.48 : n * 2.54) : n; };
const meRange = (k, lo, hi, v, step, name) => `<input type="range" class="b3-scrub me-r" data-me="${k}" min="${lo}" max="${hi}" step="${step}" value="${v}" style="--p:${(v - lo) / (hi - lo) * 100}%" aria-label="${esc(name)}">`;
function meRow(k, name, val, unit, range, note = '') {
  return `<div class="me-row" data-row="${k}"><div class="me-top"><label for="me-${k}">${name}</label><span class="me-val"><input id="me-${k}" data-men="${k}" type="text" inputmode="${k === 'ht' && isLb() ? 'text' : 'decimal'}" value="${val}" autocomplete="off" aria-label="${esc(name)}"><small>${unit}</small></span></div>${range}${note}</div>`;
}
// the muscle you touched: how strong it is, and bigger or smaller by hand
function meOne() {
  const M = ui.me || {}, d = meBody(), g = M.sel;
  if (!g) return `<p class="me-hint">${T('Drag to turn him. Tap a muscle to change just that one.')}</p>`;
  const s = meStrong()[g], v = d.adj.m[g] || 0;
  const why = s && s.id ? T('{rank} from {name}', { rank: `<b>${esc(tierName(s.tier))}</b>`, name: esc(getEx(s.id).name) }) : s ? T('{rank} as a helper in your lifts', { rank: `<b>${esc(tierName(s.tier))}</b>` }) : T('No lift for it yet, so it follows the rest of you.');
  return `<div class="me-sel"><div class="me-top"><b class="me-name">${esc(MUSCLES[g])}</b><button class="chip" data-a="meNone">${icon('x')}${T('Done with it')}</button></div><p class="muted small">${why}</p>
    <div class="me-pm"><span>${T('Smaller')}</span>${meRange('one', -10, 10, v, 1, T('{name}: smaller or bigger', { name: MUSCLES[g] }))}<span>${T('Bigger')}</span></div></div>`;
}
function meFacts() {
  const d = meBody(), L = meLean(d), st = meStrong(), by = Object.entries(st).filter(([, o]) => o.id).sort((a, b) => b[1].d - a[1].d), up = by.filter(([, o]) => o.d > .45).slice(0, 2), low = by.filter(([, o]) => o.d < -.6).slice(-1);
  const nm = a => a.map(([k]) => `<b>${esc(MUSCLES[k])}</b>`).join(', ');
  return `<dl class="me-facts"><div><dt>${T('Lean mass')}</dt><dd>${esc(signed(fmtW(L.lean, 0)))}</dd></div><div><dt>${T('Fat')}</dt><dd>${esc(signed(fmtW(L.fat, 0)))}</dd></div><div><dt>${T('Muscle for height')}</dt><dd>${trimNum(L.ffmi, 1)}</dd></div></dl>
    <p class="muted small">${T('Muscle for height is your fat-free mass index (FFMI). In one well-known study, lifters who didn’t use steroids topped out at about 25.')}</p>
    ${up.length ? `<p class="me-lead">${icon('up')}<span>${T('Ahead in your lifts: {names}. He has more muscle there.', { names: nm(up) })}${low.length ? ' ' + T('Behind: {names}.', { names: nm(low) }) : ''}</span></p>` : `<p class="muted small">${T('As you log more lifts, the muscles you’re strongest in grow on him.')}</p>`}`;
}
const ME_POSES = [['stand', () => T('Relaxed')], ...['fdb', 'lat', 'mm', 'abs', 'bdb'].map(k => [k, FIN_POSE[k][5]])];
const meStill = () => { const L = figLook(), src = darkNow() ? 'dark' : 'light', c = { id: 'me', hot: [L.hit, L.hit], bodyRamp: L.base || (src === 'dark' ? [[0, '#050507'], [BD_MID.dark, '#686B75'], [1, '#D2D5DC']] : [[0, '#000000'], [1, '#FFFFFF']]) }; return cardBody(c, 'front', {}, 0, 0, 150, BD_BOX, src); };
// every change is kept at once; a new weight joins your weight history when the page closes
function meSet(k, v) {
  const d = meBody(), b = state.body = { sex: d.sex, bw: d.bw, age: null, at: Date.now(), log: [], ...(state.body || {}) };
  if (k === 'one' || k === 'all') { const a = { all: d.adj.all, m: { ...d.adj.m } }; if (k === 'all') a.all = v; else if (v) a.m[ui.me.sel] = v; else delete a.m[ui.me.sel]; if (a.all || Object.keys(a.m).length) b.adj = a; else delete b.adj; }
  else { b[k] = v; if (!b.ht) b.ht = d.ht; }
  if (ui.me) ui.me.to = meShape();
  save();
}
function meSheet() {
  const lim = { bw: [40, 180], ht: [140, 210], bf: [4, 50] }, was = state.body && state.body.bw;
  const val = (k, d) => k === 'bw' ? trimNum(isLb() ? d.bw * KG_LB : d.bw, 1) : k === 'ht' ? htText(d.ht) : trimNum(d[k], 1);
  const sync = (def, k, from) => {
    const d = meBody(), n = $(`[data-men="${k}"]`, def.el), r = $(`[data-me="${k}"]`, def.el);
    if (n && n !== from) n.value = val(k, d);
    if (r && r !== from) { r.value = d[k]; r.style.setProperty('--p', (d[k] - r.min) / (r.max - r.min) * 100 + '%'); }
    $('.me-look', def.el).textContent = meLook(d); $('.me-calc', def.el).innerHTML = meFacts();
    const g = $('.me-guess', def.el); if (g && !d.guess.bf) g.remove();
  };
  ui.me = Object.assign({ pose: 'stand', at: null }, ui.me, { sel: '' });
  const def = openSheet({
    cls: 'me-sheet', full: true, me: true, label: T('Your body'),
    render: () => {
      const d = meBody(), live = b3Can();
      return `${sheetHead(T('Your body'), `<button class="btn sm primary" data-a="sheetClose">${T('Done')}</button>`, '<span></span>')}
      <div class="me-stage" ${live ? 'data-b3="me" data-ex="sheet"' : ''}><div class="b3-stage">${meStill()}</div>${live ? `<div class="me-poses chips">${ME_POSES.map(([k, n]) => `<button class="chip${ui.me.pose === k ? ' on' : ''}" data-a="mePose" data-v="${k}" aria-pressed="${ui.me.pose === k}">${n()}</button>`).join('')}</div>` : ''}</div>
      <div class="sheet-body pad me-body">
        ${live ? `<div class="me-one">${meOne()}</div>` : `<p class="muted small">${figSex() === 'female' ? T('The 3D body is a man’s for now, so your figure stays a picture. The numbers below are worked out for you.') : T('The live 3D body is off on this phone. The numbers below still work.')}</p>`}
        <section class="me-card">
          ${meRow('bf', T('Body fat'), val('bf', d), '%', meRange('bf', ...lim.bf, d.bf, 1, T('Body fat')), `<p class="me-look" role="status">${meLook(d)}</p>${d.guess.bf ? `<p class="me-guess muted small">${T('This one is only a guess from your height and weight. Slide it to what you see.')}</p>` : ''}
            <div class="me-warn">${icon('info')}<div><b>${T('Most people guess too low.')}</b> ${T('Go by the look above, not by the number you’d like: a guess in the mirror can be well off.')}<button class="btn sm" data-a="meTape">${T('Measure it with a tape')}</button></div></div>`)}
          ${meRow('bw', T('Weight'), val('bw', d), U(), meRange('bw', ...lim.bw, d.bw, .5, T('Weight')))}
          ${meRow('ht', T('Height'), val('ht', d), isLb() ? '' : T('cm'), meRange('ht', ...lim.ht, d.ht, 1, T('Height')))}
          ${live ? `<div class="me-row"><div class="me-top"><span>${T('All muscles')}</span><button class="chip" data-a="meReset"${d.adj.all || Object.keys(d.adj.m).length ? '' : ' hidden'}>${icon('undo')}${T('Back to the estimate')}</button></div>
            <div class="me-pm"><span>${T('Smaller')}</span>${meRange('all', -10, 10, d.adj.all, 1, T('All muscles: smaller or bigger'))}<span>${T('Bigger')}</span></div></div>` : ''}
        </section>
        <section class="me-card me-calc">${meFacts()}</section>
        <p class="muted small">${T('A picture to have fun with, worked out from your numbers and lifts. It isn’t a scan or a medical measurement. Everything stays on this phone (and in your backups).')}</p>
      </div>`;
    },
    actions: {
      mePose: b => { const M = ui.me; M.pose = b.dataset.v; for (const x of $$('[data-a="mePose"]', def.el)) { const on = x === b; x.classList.toggle('on', on); x.setAttribute('aria-pressed', on); } if (B3.E && B3.at && B3.at.dataset.b3 === 'me') { const st = B3.E.st; B3.E.motion(M.pose); if (!motionOn()) B3.E.scrub(1); st.ty = (M.pose === 'bdb' ? Math.PI : 0) + Math.round((st.yaw - (M.pose === 'bdb' ? Math.PI : 0)) / (Math.PI * 2)) * Math.PI * 2; } haptic(); },
      meNone: () => mePick(''),
      meReset: () => { const old = state.body && state.body.adj; if (state.body) delete state.body.adj; ui.me.to = meShape(); save(); const at = $('.sheet-body', def.el).scrollTop; $('.me-one', def.el).innerHTML = meOne(); const r = $('[data-me="all"]', def.el); r.value = 0; r.style.setProperty('--p', '50%'); $('[data-a="meReset"]', def.el).hidden = true; $('.sheet-body', def.el).scrollTop = at; toast(T('Back to the estimate.'), { label: T('Undo'), fn: () => { if (state.body && old) { state.body.adj = old; ui.me.to = meShape(); save(); if (def.el.isConnected) refreshSheet(def), b3Scan(); } } }); },
      meTape: () => meTape(() => { sync(def, 'bf'); })
    },
    onClose: () => {
      const b = state.body;
      if (b && (!b.log.length || Math.abs(b.log[b.log.length - 1].bw - b.bw) > .05)) { b.log = b.log.concat({ at: Date.now(), bw: b.bw }).slice(-200); save(); }
      if (ui.me) { ui.me.sel = ''; ui.me.pose = 'stand'; }
      if (b && was !== b.bw) renderWorkout();
      if (ui.tab === 'progress') render();
    }
  });
  def.el.addEventListener('input', e => {
    const r = e.target, k = r.dataset && r.dataset.me;
    if (k) {
      meSet(k, +r.value); r.style.setProperty('--p', (r.value - r.min) / (r.max - r.min) * 100 + '%');
      if (lim[k]) sync(def, k, r); else { const a = state.body.adj, x = $('[data-a="meReset"]', def.el); if (x) x.hidden = !a; if ('vibrate' in navigator && +r.value === 0) haptic(); }
    }
  });
  def.el.addEventListener('change', e => {
    const n = e.target, k = n.dataset && n.dataset.men;
    if (!k) return;
    let v = k === 'ht' ? htRead(n.value) : parseNum(n.value);
    if (k === 'bw' && v != null && isLb()) v /= KG_LB;
    const hard = { bw: [30, 250], ht: [120, 230], bf: [3, 60] }[k];
    if (v == null || !(v >= hard[0] && v <= hard[1])) { toast(T('That number doesn’t look right.')); n.value = val(k, meBody()); return; }
    meSet(k, +trimNum(v, k === 'ht' ? 0 : 1)); sync(def, k);
  });
  // a finger on a slider moves the slider, never the page's back swipe or the sheet
  b3Scan();
  return def;
}
// body fat from a tape measure: the US Navy's method (neck, waist and height; hips too for women), good to about 3 or 4 points
const navyFat = (sex, ht, neck, waist, hip) => sex === 'F' ? 495 / (1.29579 - .35004 * Math.log10(waist + hip - neck) + .221 * Math.log10(ht)) - 450 : 495 / (1.0324 - .19077 * Math.log10(waist - neck) + .15456 * Math.log10(ht)) - 450;
function meTape(done) {
  const d = meBody(), lb = isLb(), u = lb ? T('in') : T('cm'), cm = v => v == null ? null : lb ? v * 2.54 : v;
  const f = (k, name, how) => `<label class="field"><span class="field-l">${name} <small class="muted">${how}</small></span><input type="text" inputmode="decimal" data-f="${k}" placeholder="${u}" autocomplete="off"></label>`;
  let got = null;
  const def = openSheet({
    cls: 'me-tape', label: T('Measure body fat'), focus: '[data-f="neck"]',
    render: () => `${sheetHead(T('Measure body fat'))}<div class="sheet-body pad">
      <p>${T('Stand relaxed and don’t pull your stomach in. Keep the tape level and snug, not tight.')}</p>
      ${f('neck', T('Neck ({unit})', { unit: u }), T('just below the Adam’s apple'))}
      ${f('waist', T('Waist ({unit})', { unit: u }), d.sex === 'F' ? T('at its narrowest') : T('level with your navel'))}
      ${d.sex === 'F' ? f('hip', T('Hips ({unit})', { unit: u }), T('at their widest')) : ''}
      <p class="me-out" role="status">${T('Height: {v}. Change it on the page before if it’s off.', { v: `${htText(d.ht)}${lb ? '' : ' ' + T('cm')}` })}</p>
      <div class="row-btns"><button class="btn primary" data-a="use" disabled>${T('Use it')}</button></div>
      <p class="muted small">${T('This is the US Navy’s tape method. It’s usually within 3 or 4 points of a lab test, much better than a mirror.')}</p></div>`,
    actions: { use: () => { if (got == null) return; meSet('bf', got); closeSheet(def); done(); toast(T('Body fat set to {n}%.', { n: got })); } }
  });
  def.el.addEventListener('input', () => {
    const g = k => { const e = $(`[data-f="${k}"]`, def.el); return e ? cm(parseNum(e.value)) : 0; }, n = g('neck'), w = g('waist'), h = g('hip'), out = $('.me-out', def.el), b = $('[data-a="use"]', def.el);
    got = null;
    if (n >= 20 && w > n + 10 && w < 250 && (d.sex !== 'F' || h > 50)) { const v = navyFat(d.sex, d.ht, n, w, h); if (v > 2 && v < 60) got = Math.round(v); }
    out.innerHTML = got == null ? T('Fill in the measurements to see it.') : T('About {n}%, give or take 3 or 4.', { n: `<b>${got}</b>` }); b.disabled = got == null;
  });
}
// in Progress: him in your build, turning; a tap opens the page to change it
function meCard() {
  const d = meBody(), set = !!(state.body && (state.body.ht || state.body.bf)), live = b3Can() && set;
  const line = [signed(val1(d.bw)), isLb() ? signed(htText(d.ht)) : RTL ? `\u2067${htText(d.ht)} ${T('cm')}\u2069` : `${htText(d.ht)} ${T('cm')}`, `${T('{n}% body fat', { n: (d.guess.bf ? '~' : '') + trimNum(d.bf, 1) })}`].join(' · ');
  return `<section class="card me-in"><div class="me-t"><p class="eyebrow accent">${T('Your body')}</p>${set ? `<h2>${T('Built from your numbers')}</h2><p class="muted">${esc(line)}</p>` : `<h2>${T('See yourself in 3D')}</h2><p class="muted">${T('Height, weight and body fat shape him. The lifts you’re strong on make those muscles bigger.')}</p>`}
    <button class="btn primary" data-a="meOpen">${set ? T('Change it') : T('Build my body')}</button></div>
    <div class="me-mini" ${live ? 'data-b3="me" data-ex="card"' : ''}><div class="b3-stage">${meStill()}</div></div></section>`;
}
const val1 = kg => fmtW(kg, 1);
// how your workouts have felt: the last ones as faces, and what they add up to
function feelCard() {
  const own = mine(state.workouts).filter(w => w.feel);
  if (own.length < 3) return '';
  const ws = own.slice(-12), good = ws.filter(w => w.feel >= 4).length;
  const said = good === ws.length ? T('You finished every one of them feeling good.') : TN(good, 'You finished {n} of your last {of} feeling good or great.', 'You finished {n} of your last {of} feeling good or great.', { of: ws.length });
  return `<section class="card feel-card"><h3>${T('How training feels')}</h3><div class="feel-line">${ws.map(w => `<button data-a="openWorkout" data-id="${w.id}" style="--f:${w.feel}" aria-label="${esc(`${fmtDate(w.start)}: ${feelName(w.feel)}`)}">${feelFace(w.feel)}</button>`).join('')}</div><p class="muted">${said}</p></section>`;
}
function weekLines() {
  const ws = mine(workoutsIn(weekStart(Date.now()), Infinity));
  const vol = sum(ws, workoutVolume), min = Math.round(sum(ws, w => (w.end || w.start) - w.start) / 60000), streak = streakWeeks();
  const num = v => String(Math.round(v)).replace(/\B(?=(\d{3})+(?!\d))/g, ' ');
  return [
    `total_workouts: ${ws.length}`,
    `total_volume: ${num(isLb() ? vol * KG_LB : vol)} ${state.settings.unit}`,
    `total_duration: ${min >= 60 ? `${Math.floor(min / 60)}h ${min % 60}m` : `${min}m`}`,
    `streak: ${streak} week${streak === 1 ? '' : 's'}`,
    `status: ${ws.length >= 3 ? 'beast_mode' : ws.length ? 'grind_mode_active' : 'recovery_mode'}`
  ];
}
function weekCard() {
  const rule = '-'.repeat(28);
  return `<section class="term" aria-label="${T('This week')}"><div class="term-h"><span>LIFTING-SANITY v1.3</span><button class="term-btn" data-a="shareWeek">${icon('share')}${T('Share')}</button></div>
    <pre>${rule}\n$ cat weekly_stats.log\n${rule}\n${weekLines().map(l => '> ' + esc(l)).join('\n')}\n${rule}\n$ <span class="cur">_</span></pre></section>`;
}
function liftsSection(from, to, title) {
  const ws = workoutsIn(from, to);
  const count = {};
  for (const w of ws) for (const x of w.ex) if (x.sets.some(s => s.done)) count[x.exId] = (count[x.exId] || 0) + 1;
  const ids = Object.keys(count).sort((a, b) => count[b] - count[a]).slice(0, 10);
  if (!ids.length) return `<section class="section"><h2 class="section-h">${esc(title)}</h2><p class="muted">${T('Lifts you train show up here with their trend.')}</p></section>`;
  return `<section class="section"><h2 class="section-h">${esc(title)}</h2><div class="card list-card">${ids.map(id => {
    const ex = getEx(id), m = metricsFor(ex.k)[0][0];
    const pts = exSeries(id, m, Math.max(from, baseline(id)), to);
    const ptsAll = pts.length ? pts : exSeries(id, m, from, to);
    const first = ptsAll[0], last = ptsAll[ptsAll.length - 1];
    const best = ptsAll.length ? Math.max(...ptsAll.map(p => p.y)) : 0;
    const diff = first && last ? last.y - first.y : 0;
    const dtxt = ptsAll.length > 1 && Math.abs(diff) > 1e-6 ? signed(`${diff > 0 ? '+' : '−'}${fmtMetric(m, Math.abs(diff), ex.k)}`) : '';
    const fresh = exResetSince(id);
    return `<div class="lift-row"><button class="lift" data-a="openEx" data-id="${id}"><span class="lift-n"><b>${esc(ex.name)}</b><small>${fresh ? `${T('Fresh since {date}', { date: esc(fmtShort(fresh)) })} · ` : ''}${TN(count[id], '{n} session', '{n} sessions')} · ${esc(metricsFor(ex.k)[0][1])}</small></span>${sparkline(ptsAll.map(p => p.y))}<span class="lift-v"><b>${esc(best ? fmtMetric(m, best, ex.k) : '—')}</b>${dtxt ? `<small class="${diff > 0 ? 'up' : 'down'}">${esc(dtxt)}</small>` : ''}</span></button></div>`;
  }).join('')}</div></section>`;
}
function blockResetSheet() {
  const n = state.blocks.length + 1, pick = { why: 'program', load: 1 };
  openSheet({
    cls: 'small block-new',
    render: () => `<div class="sheet-body pad confirm"><h2>${T('Start a new block?')}</h2>
      <p class="muted">${T('Why are you starting fresh?')}</p>
      <div class="chips wrap bn-why" role="group" aria-label="${T('Why are you starting fresh?')}">${BLOCK_WHY.map(([v, l]) => `<button class="chip ${pick.why === v ? 'on' : ''}" data-a="why" data-v="${v}" aria-pressed="${pick.why === v}">${T(l)}</button>`).join('')}</div>
      <p class="bn-l">${T('First session of each lift')}</p>
      <div class="seg bn-load" role="group" aria-label="${T('First session of each lift')}">${LOADS.map(f => `<button class="${pick.load === f ? 'on' : ''}" data-a="load" data-v="${f}" aria-pressed="${pick.load === f}">${loadName(f)}</button>`).join('')}</div>
      <p class="small muted">${pick.load < 1 ? T('Suggested weights start {p}% under last time, then build back up from there. A gentler start is the usual advice after time off.', { p: Math.round((1 - pick.load) * 100) }) : T('Suggested weights pick up where you left off.')}</p>
      <ul class="bn-what">
        <li>${icon('trophy')}<span>${T('<b>Records start over.</b> Your first session of each lift sets the bar; beating it counts from the next one.')}</span></li>
        <li>${icon('chart')}<span>${T('<b>Charts and Progress</b> show the new block, with an All time view for everything.')}</span></li>
        <li>${icon('up')}<span>${T('<b>“Try more weight” tips</b> follow what you do in the new block.')}</span></li>
        <li>${icon('archive')}<span>${T('<b>Nothing is deleted.</b> {name} is kept under Earlier blocks and every workout stays in History. You can undo this.', { name: esc(blkName(curBlock())) })}</span></li>
      </ul>
      <label class="field"><span>${T('Name for the new block')}</span><input id="blkName" value="${esc(pick.name != null ? pick.name : T('Block {n}', { n }))}" autocomplete="off"></label>
      <div class="row-btns"><button class="btn" data-a="sheetClose">${T('Cancel')}</button><button class="btn primary" data-a="ok">${icon('reset')}${T('Start new block')}</button></div></div>`,
    actions: {
      // a reason picks the usual starting weights for it; you can still pick others
      why: (b, def) => { pick.name = $('#blkName', def.el).value; pick.why = b.dataset.v; pick.load = BLOCK_WHY.find(w => w[0] === pick.why)[2]; refreshSheet(def); },
      load: (b, def) => { pick.name = $('#blkName', def.el).value; pick.load = +b.dataset.v; refreshSheet(def); },
      ok: (b, def) => {
        const name = $('#blkName', def.el).value.trim() || T('Block {n}', { n });
        const prev = curBlock(), nb = { id: uid(), name, start: resetStamp(), why: pick.why, ...(pick.load < 1 ? { load: pick.load } : {}) };
        state.blocks.push(nb);
        save(true); closeSheet(def); refreshAll();
        const undo = () => { const i = state.blocks.indexOf(nb); if (i > 0) { state.blocks.splice(i, 1); recalcPRs(); save(); refreshAll(); } };
        setTimeout(() => blockShow(prev, nb, undo), canMove() && !calm() ? 260 : 0);
      }
    }
  });
}
// the moment a new block starts: the block you finished, what you did in it and your biggest gains, then the new one
function blockGains(b) {
  const [f, t] = blockRange(b), out = [];
  const real = mine(workoutsIn(f, t)), own = new Set(real.map(w => w.id));
  const ids = [...new Set(real.flatMap(w => w.ex.filter(x => x.sets.some(s => s.done)).map(x => x.exId)))];
  for (const id of ids) {
    const ex = getEx(id);
    if (ex.k !== 'wr') continue;
    const pts = exSeries(id, 'e1rm', Math.max(f, baselineAt(id, t - 1)), t).filter(p => own.has(p.wid));
    if (pts.length < 2) continue;
    const first = pts[0].y, best = Math.max(...pts.map(p => p.y));
    if (first > 0 && best > first) out.push({ id, first, best, g: best / first - 1, at: pts[0].x });
  }
  return out.sort((a, b) => b.g - a.g);
}
function blockShow(prev, nb, undo) {
  const [f, t] = blockRange(prev), ws = mine(workoutsIn(f, t)), gains = blockGains(prev).slice(0, 3);
  const weeks = ws.length ? Math.max(1, Math.round((ws[ws.length - 1].start - ws[0].start) / (7 * DAY)) + 1) : 0;
  const recs = sum(ws, w => (w.prs || []).length), F = finSet(muscleSets(ws));
  const def = openSheet({
    cls: 'finish block-show', label: T('{name} starts now', { name: blkName(nb) }),
    render: () => `<div class="fin" data-mood="done">
      <div class="fin-glow" aria-hidden="true"></div>
      <header class="fin-top"><button class="fin-btn" data-a="sheetClose" aria-label="${T('Close')}">${icon('x')}</button><span></span></header>
      <div class="sheet-body fin-body">
        ${ws.length ? `<section class="bs-past">
          <p class="eyebrow">${T('{name} complete', { name: esc(blkName(prev)) })}</p>
          <p class="bs-dates">${esc(fmtShort(prev.start || ws[0].start))} – ${esc(fmtShort(Math.min(Date.now(), t)))} · ${TN(weeks, '{n} week', '{n} weeks')}</p>
          <div class="bs-tiles"><div><b>${ws.length}</b><small>${TN(ws.length, 'session', 'sessions')}</small></div><div><b>${esc(fmtVol(sum(ws, workoutVolume)))}</b><small>${T('lifted')}</small></div><div><b>${recs}</b><small>${TN(recs, 'record', 'records')}</small></div></div>
          ${gains.length ? `<p class="bs-h">${T('Biggest gains')}</p><ul class="bs-gains">${gains.map(g => `<li><span>${esc(getEx(g.id).name)}</span><small dir="ltr">${esc(fmtMetric('e1rm', g.first, 'wr'))} → <b>${esc(fmtMetric('e1rm', g.best, 'wr'))}</b></small><em dir="ltr">+${Math.round(g.g * 100)}%</em></li>`).join('')}</ul><p class="muted small">${T('Est. 1RM, first session to best.')}</p>` : ''}
        </section>` : ''}
        <section class="fin-hero bs-new">
          ${finStage('block-' + nb.id)}
          <h1 class="fin-title">${T('{name} starts now', { name: esc(blkName(nb)) }).split(' ').map((wd, i) => `<span class="w" style="--i:${i}">${wd}</span>`).join(' ')}</h1>
          <p class="fin-sub">${nb.why ? esc(T(BLOCK_WHY.find(w => w[0] === nb.why)[1])) + ' · ' : ''}${esc(fmtDate(nb.start))}</p>
          <ul class="bs-next">
            <li>${icon('trophy')}<span>${T('Your next session of each lift sets the bar to beat.')}</span></li>
            ${nb.load ? `<li>${icon('down')}<span>${T('Suggested weights start {p}% lighter than last time.', { p: Math.round((1 - nb.load) * 100) })}</span></li>` : ''}
            <li>${icon('chart')}<span>${T('Records, charts and tips count from today.')}</span></li>
          </ul>
        </section>
      </div>
      <footer class="fin-foot"><button class="btn" data-a="undo">${icon('undo')}${T('Undo')}</button><button class="btn primary" data-a="sheetClose">${T('Let’s go')}</button></footer>
    </div>`,
    actions: { undo: (b, d) => { d.undone = true; undo(); closeSheet(d); toast(T('{name} is back.', { name: blkName(prev) })); } },
    onClose: d => { if (ui.fin === F) ui.fin = null; if (!d.undone) toast(T('{name} started. Earlier progress is saved.', { name: blkName(nb) }), { label: T('Undo'), fn: () => { undo(); toast(T('{name} is back.', { name: blkName(prev) })); } }); }
  });
  setTimeout(() => {
    if (!def.el.isConnected) return;
    const m = $('.bs-new .fin-stage', def.el).getBoundingClientRect();
    confetti(m.left + m.width / 2, m.top + m.height * 0.45, { n: 90, colors: fxColors('party'), power: 0.9 });
    haptic();
  }, calm() ? 0 : 700);
  return def;
}
function blockSheet(id) {
  const b = state.blocks.find(x => x.id === id);
  if (!b) return;
  const [f, t] = blockRange(b), ws = workoutsIn(f, t);
  openSheet({
    full: true,
    render: () => `${sheetHead(esc(blkName(b)))}<div class="sheet-body pad">
      <p class="eyebrow">${b.start ? esc(fmtDateY(b.start)) : T('From the start')} – ${esc(fmtDateY(t))} · ${T('saved block')}</p>
      <div class="tiles"><div class="tile"><span>${T('Sessions')}</span><b>${ws.length}</b></div><div class="tile"><span>${T('Working sets')}</span><b>${sum(ws, workingSets)}</b></div><div class="tile"><span>${T('Volume')}</span><b>${fmtVol(sum(ws, workoutVolume))}</b></div><div class="tile"><span>${T('Records')}</span><b>${sum(ws, w => (w.prs || []).length)}</b></div></div>
      ${liftsSection(f, t, T('Lifts in this block'))}
      <h3 class="sub-h">${T('Sessions')}</h3><div class="hist-list">${ws.slice().reverse().map(histCard).join('') || `<p class="muted">${T('No sessions in this block.')}</p>`}</div>
    </div>`
  });
}
/* ============================== Settings tab ============================== */

VIEWS.settings = function () {
  const s = state.settings;
  const seg = (action, cur, opts) => `<div class="seg" role="group">${opts.map(([v, l]) => `<button class="${String(cur) === String(v) ? 'on' : ''}" data-a="${action}" data-v="${v}" aria-pressed="${String(cur) === String(v)}">${esc(l)}</button>`).join('')}</div>`;
  const row = (title, desc, ctl) => `<div class="set-item"><div><b>${title}</b>${desc ? `<p class="muted">${desc}</p>` : ''}</div>${ctl}</div>`;
  const demo = state.workouts.some(w => w.demo);
  return `<header class="page-h"><div><p class="eyebrow">${T('Saved on this device')}</p><h1>${T('Settings')}</h1></div></header>
  <nav class="chips set-jump" aria-label="${T('Jump to')}">${[['logging', T('Logging')], ['workout', T('During a workout')], ['look', T('Look')], ['data', T('Your data')], ['install', T('Install on your phone')]].map(([k, l]) => `<button class="chip" data-a="setJump" data-v="${k}">${esc(l)}</button>`).join('')}</nav>
  <div class="card list-card guide-row">
    ${row(T('Your name'), myName() ? esc(myName()) : T('So the app can say hello. It stays on this device.'), `<button class="btn sm" data-a="setName">${myName() ? T('Change') : T('Add')}</button>`)}
    ${row(T('Guide'), T('A plan that fits you, a tour of the app, the words you’ll see and tips as you go.'), `<button class="btn sm" data-a="openGuide">${icon('info')}${T('Open')}</button>`)}
    ${row(T('What’s new'), T('What changed in the last few updates.'), `<button class="btn sm" data-a="openNews">${verName(APP_VERSION)}</button>`)}
    ${RK ? row(T('Lift ranks'), rankOn() ? T('{standards}, {bw}{age}. Wood to Olympian for each lift, from your bodyweight.', { standards: state.body.sex === 'F' ? T('Women’s standards') : T('Men’s standards'), bw: fmtW(state.body.bw, 1), age: state.body.age ? T(', age {n}', { n: state.body.age }) : '' }) : T('Wood to Olympian for each lift, from your bodyweight. Off: no ranks anywhere.'), rankOn() ? `<div class="btn-pair"><button class="btn sm" data-a="rankSetup">${T('Edit')}</button>${toggle(true, 'rankToggle')}</div>` : toggle(false, 'rankToggle')) : ''}
  </div>
  <h2 class="section-h" id="set-logging">${T('Logging')}</h2><div class="card list-card">
    ${row(T('Units'), T('Weights you already logged convert automatically.'), seg('setUnit', s.unit, [['kg', term('kg')], ['lb', term('lb')]]))}
    ${row(T('Effort'), T('RIR: reps left in the tank. RPE: how hard, out of 10.'), seg('setEffort', s.effort, [['rir', term('RIR')], ['rpe', term('RPE')], ['off', T('Off')]]))}
    ${row(T('Weight step'), T('Used for warm-ups and “try more weight” tips.'), `<label class="select-wrap sm"><select data-f="step">${(s.unit === 'lb' ? [1, 2.5, 5, 10] : [0.5, 1, 1.25, 2, 2.5, 5]).map(v => `<option value="${v}" ${+s.step === v ? 'selected' : ''}>${v} ${s.unit}</option>`).join('')}</select></label>`)}
    ${row(T('Bar weight'), T('For the plate calculator and warm-ups.'), `<label class="select-wrap sm"><select data-f="bar">${(s.unit === 'lb' ? [15, 25, 35, 45, 55] : [7, 10, 15, 20, 25]).map(v => `<option value="${v}" ${+s.bar === v ? 'selected' : ''}>${v} ${s.unit}</option>`).join('')}</select></label>`)}
  </div>
  <h2 class="section-h" id="set-workout">${T('During a workout')}</h2><div class="card list-card">
    ${row(T('Layout'), T('One exercise at a time with big next and previous buttons, or every exercise in one list.'), seg('setView', s.view, [['focus', T('One at a time')], ['list', T('List')]]))}
    ${row(T('One-side exercises'), T('How left and right are logged on one-arm and one-leg exercises. You can also change it on each exercise.'), seg('setUniStyle', s.uniStyle || 'rows', [['rows', T('Separate rows')], ['one', T('One row')]]))}
    ${row(T('Number pad'), T('Auto uses the in-app pad on iPhone, with Next, + / − and Log keys, and the normal keyboard on iPad.'), seg('setKeypad', s.keypad, [['auto', T('Auto')], ['app', T('In-app pad')], ['system', T('Keyboard')]]))}
    ${s.effort !== 'off' ? row(T('{eff} on the number pad', { eff: effName() }), T('Next goes from weight to reps to {eff}: one tap on a choice logs the set with it (Next logs the target shown). Log logs the set straight away. Off: Next skips it, and you tap the {eff} box to set it.', { eff: effName() }), toggle(s.padRir !== false, 'tgl', 'data-k="padRir"')) : ''}
    ${row(T('Default rest'), T('Each exercise can have its own.'), `<label class="select-wrap sm"><select data-f="rest">${REST_PRESETS.map(v => `<option value="${v}" ${v === s.rest ? 'selected' : ''}>${fmtRest(v)}</option>`).join('')}</select></label>`)}
    ${row(T('Start rest timer when a set is checked'), '', toggle(s.autoRest, 'tgl', 'data-k="autoRest"'))}
    ${row(T('Move to the next exercise when one is done'), T('Slides to it one at a time, or scrolls down to it in the list.'), toggle(s.autoNext, 'tgl', 'data-k="autoNext"'))}
    ${row(T('Sound when rest is over'), `<button class="link" data-a="testSound">${T('Play it')}</button>`, toggle(s.sound, 'tgl', 'data-k="sound"'))}
    ${row(T('Keep the screen awake'), T('While a workout is open.'), toggle(s.wake, 'tgl', 'data-k="wake"'))}
    ${row(T('Changes you make in a workout'), T('In a workout from a template: exercises swapped, added, taken out or moved, and sets added or taken out. Keep them in the template when you finish (it asks, or always), or only for that day.'), seg('setTplKeep', keepMode(), [['ask', T('Ask at the end')], ['always', T('Always keep')], ['never', T('Just that day')]]))}
  </div>
  <h2 class="section-h" id="set-look">${T('Look')}</h2><div class="card list-card">
    ${row(T('Language'), T('العربية: the app reads right to left. How-to steps stay in English; exercise names, units and gym terms can be switched to Arabic too.'), seg('setLang', LANG, [['en', 'English'], ['ar', 'العربية']]))}
    ${RTL ? row(T('Exercise names'), T('In Arabic, or as they’re known in gyms and videos. Search finds an exercise by either name.'), seg('setArNames', window.AR_NAMES ? 'ar' : 'en', [['en', T('In English')], ['ar', T('In Arabic')]])) : ''}
    ${RTL ? row(T('Units and gym terms'), T('kg, RIR, 1RM, set letters and the like, in Arabic: كغ، احتياط، أقصى رفعة.'), seg('setArTerms', window.AR_TERMS ? 'ar' : 'en', [['en', T('As they are')], ['ar', T('In Arabic')]])) : ''}
    ${row(T('Theme'), '', seg('setTheme', s.theme, [['auto', T('Auto')], ['dark', T('Dark')], ['light', T('Light')]]))}
    ${row(T('Text size'), T('Bigger words and numbers everywhere, easier to read between sets.'), seg('setText', TEXT_SIZES[s.text] ? s.text : 'm', [['m', T('Default')], ['l', T('Large')], ['xl', T('Larger')]]))}
    ${row(T('Style'), T('Clean is the default look. Y2K is a dense, retro desktop look: cobalt and chrome, pixel type, LCD readouts and a HUD.'), seg('setStyle', s.style || 'clean', [['clean', T('Clean')], ['y2k', 'Y2K']]))}
    ${row(T('Body in pictures'), T('The build of the body in the muscle pictures, the end-of-workout cards and your ranks.'), seg('setFigure', figSex(), [['male', T('Man')], ['female', T('Woman')]]))}
    ${row(T('Colours'), s.style === 'y2k' ? T('Every colour of the Y2K style: frame, neons, background, cards, text, set types and more, with a preview before you save.') : T('Every colour: accent, background, cards, text, greys, set types and more, with ready-made looks and a preview before you save.'), `<button class="btn sm" data-a="openColors"><span class="cdots">${(s.style === 'y2k' ? ['frame', 'accent', 'hot', 'bg'] : ['accent', 'good', 'gold', 'bg']).map(k => `<i style="background:${colorOf(k)}"></i>`).join('')}</span>${T('Change')}</button>`)}
    ${row(T('Movement animations'), `${T('Exercise pictures and the “How it works” diagrams move through a rep. Off shows the start and finish side by side.')}${reduceMotion.matches ? ' ' + T('Reduce Motion is on in your device settings, so they stay still.') : ''}`, seg('setMotion', s.motion === false ? 'off' : 'on', [['on', T('On')], ['off', T('Off')]]))}
    ${b3Has && b3Gpu() ? row(T('Live 3D'), T('The body in an exercise’s details and in your workout is live: turn it, slow it down. It’s about 6 MB, fetched once. Off uses still pictures and saves battery.'), seg('setLive', s.live3d === false ? 'off' : 'on', [['on', T('On')], ['off', T('Off')]])) : ''}
  </div>
  <h2 class="section-h" id="set-data">${T('Your data')}</h2><div class="card list-card">
    ${row(T('Back up'), esc(backupText()) + ' ' + T('Saves everything, photos included, to a file in Files or iCloud Drive.'), `<div class="btn-pair"><button class="btn sm" data-a="exportFile">${icon('download')}${T('Save file')}</button><button class="btn sm ghost" data-a="exportCopy">${icon('copy')}${T('Copy')}</button></div>`)}
    ${row(T('Spreadsheet'), T('Every set you’ve logged as a CSV file, for Numbers, Excel or Google Sheets.'), `<button class="btn sm" data-a="exportCSV">${icon('download')}${T('Export CSV')}</button>`)}
    ${row(T('Restore'), T('Load a backup file. Replaces what’s on this device.'), `<div class="btn-pair"><label class="btn sm">${icon('upload')}${T('Choose file')}<input type="file" accept=".json,application/json" data-f="importFile" hidden></label><button class="btn sm ghost" data-a="importPaste">${T('Paste')}</button></div>`)}
    ${row(T('Copies on this device'), TN(COPY_DAYS, 'The last {n} day, kept automatically. Go back to one if something goes wrong.', 'The last {n} days, kept automatically. Go back to one if something goes wrong.'), `<button class="btn sm" data-a="copies">${icon('clock')}${T('View')}</button>`)}
    ${row(T('Sample history'), demo ? T('Sample workouts are mixed into your history.') : T('Load 8 weeks of example workouts to see what the charts look like.'), demo ? `<button class="btn sm" data-a="demoOff">${T('Remove samples')}</button>` : `<button class="btn sm" data-a="demoOn">${T('Load samples')}</button>`)}
    ${row(T('Erase everything'), T('Deletes all workouts, templates and settings on this device.'), `<button class="btn sm danger" data-a="eraseAll">${T('Erase')}</button>`)}
  </div>
  <h2 class="section-h" id="set-install">${T('Install on your phone')}</h2><div class="card pad prose">
    <ol><li>${T('<b>iPhone or iPad:</b> open Lifting Sanity in <b>Safari</b>, tap the <b>Share</b> button, then <b>Add to Home Screen</b>.')}</li><li>${T('<b>Android:</b> open it in Chrome, tap <b>⋮</b>, then <b>Add to Home screen</b> or <b>Install app</b>.')}</li><li>${T('Open it from your Home Screen. It runs full screen and works without internet.')}</li></ol>
    <p class="muted small">${T('Your workouts are stored on this device only, and nobody else can see them: sharing the link shares the app, not your data. Browsers can clear storage for websites you haven’t opened in a while, and the Home Screen app is protected from that. Back up now and then anyway.')}</p>
  </div>
  <p class="muted small center">Lifting Sanity 1.3 · ${TN(LIB.length, '{n} exercise', '{n} exercises', { n: LIB.length.toLocaleString(LOC) })} · ${storageOK ? T('saving to this device') : T('storage blocked')}</p>
  <p class="muted small center credits">${T('Illustrations: {repdb} and {everkinetic} (Greg Priday, CC BY-SA 4.0)', { repdb: `<a href="https://repdb.co" target="_blank" rel="noopener">${T('Exercise data by RepDB (repdb.co)')}</a>`, everkinetic: '<a href="https://github.com/everkinetic/data" target="_blank" rel="noopener">Everkinetic</a>' })} · ${T('Instructions: {dataset} (MIT)', { dataset: '<a href="https://github.com/hasaneyldrm/exercises-dataset" target="_blank" rel="noopener">exercises-dataset</a>' })} · ${T('Body drawings: {lib} (MIT)', { lib: '<a href="https://github.com/crmapache/js-rich-body-highlighter" target="_blank" rel="noopener">js-rich-body-highlighter</a>' })} · ${T('3D body: made from {za} and {bp} (CC BY-SA) and {mh} (CC0); shared under CC BY-SA 4.0', { za: '<a href="https://www.z-anatomy.com" target="_blank" rel="noopener">Z-Anatomy</a>', bp: '<a href="https://lifesciencedb.jp/bp3d/" target="_blank" rel="noopener">BodyParts3D</a>', mh: '<a href="https://github.com/makehumancommunity/makehuman" target="_blank" rel="noopener">MakeHuman</a>' })}</p>
  <p class="muted small center fit-info" id="fitInfo" lang="en" dir="ltr">${(screenGap(), fitLine())}</p>`;
};
/* ----- What's new: a short note once after each update (not on a first launch), and again from Settings ----- */
// kept on the device, not in your data, so a restored backup doesn't bring old notes back
const NEWS_KEY = 'liftingsanity:seen-version';
const CHANGELOG = [
  { v: 70, items: [
    ['body', 'Every exercise, in 3D', 'A 3D body now shows 56 movements, with the muscles they train lit up. Open an exercise and turn him, slow the rep down or drag through it. Lists, workouts and share cards use the same body.'],
    ['trophy', 'New ranks', 'Nine 3D ranks, from an acorn to Zeus’s bolt. Spin them, tap for a move and hold for the big one. Your overall rank and the rank of each lift are now clearly apart.'],
    ['chart', 'Your body, in Progress', 'Height, weight and body fat shape a body like yours, and the muscles you’re strongest in are bigger on it. Every slider is saved as you move it, and a tape measure beats a guess in the mirror.'],
    ['flame', 'A finish worth lifting for', 'The end of a workout is a stage now: the lights come up, the muscles you trained glow, and records and milestones bring out the golden barbell. Tap for the next pose.'],
  ] },
  { v: 58, items: [
    ['dumbbell', 'Your week on a barbell', 'Every workout slides a plate onto each side of the bar at the top of Train. Outlines show what’s left of your week’s goal, and the collars go on when you reach it.'],
    ['flame', 'It knows how you’re doing', 'Train greets you with a line from your own training: a lift that’s climbing, a record to build on, a rest day, a welcome after a break. Add your name in Settings if you like; it stays on this device.'],
    ['check', 'How did it feel?', 'One tap on a face when you finish, and the words that fit. History shows it like a diary, and Progress shows how training has been feeling.'],
    ['chart', 'Your story so far', 'Progress opens with everything you’ve lifted, what it’s as heavy as and your biggest climb. Starting fresh moved to the end of the page.'],
    ['play', 'Today comes first', 'Today’s workout and your last session are at the top of Train, and ready-made plans fold away once you have a split. Exercises opens with the ones you do.'],
    ['repeat', 'Small things, put right', 'Starting your last session moves your split on. Sample workouts no longer count as yours and clear when you finish your first workout. Last time’s sets show in full, and the rest timer says the next set’s weight and reps.'],
  ] },
  { v: 57, items: [
    ['repeat', 'Pick up where you left off', 'Your last session sits near the top of Train: one tap starts it with the same exercises, sets, weights and reps, to build on from there. Do it again in History does the same.'],
    ['edit', 'A template that catches up', 'When your last session did more than its template (an exercise added, a set more, another order), Train suggests taking it into the template. Exercises you skipped stay in it.'],
  ] },
  { v: 56, items: [
    ['edit', 'Your changes stay', 'Swap an exercise, add or take one out, move it, add or take away a set: when you finish, it lists what you changed and keeps it in the template, so next time starts the way you left it. Nothing stops you to ask during the workout any more. Settings → During a workout: ask at the end, always keep, or just that day.'],
  ] },
  { v: 55, items: [
    ['trophy', 'Records that count', 'More weight on a weighted pull-up or dip is a Heaviest record now, even with fewer reps. Moving an older workout past your newest one works every record out again, so no workout keeps a record it no longer beats.'],
    ['check', 'Small things, put right', 'One of something reads “1 set”, “1 exercise”, “1 rep”. Lift ranks no longer drop a step on your 36th birthday. A comma for thousands (1,000.5) reads the way you meant it. A look changed in another open tab shows in this one too.'],
  ] },
  { v: 54, items: [
    ['check', 'Train and Progress agree', 'Progress counts your week, your sets this week, your streak and your block the same way Train does: sample workouts are left out. The charts and lists still show them, so there’s something to look at.'],
    ['layout', 'Pictures and names', 'An exercise picture that’s still on its way shows a body outline instead of a blank tile. On an iPad, long exercise names in the list beside a workout wrap to a second line instead of being cut off.']
  ] },
  { v: 53, items: [
    ['trophy', 'Truly Olympian', 'The top rank is Greek now: a round hoplite shield with a Greek key running round its rim, the temple of Olympus in relief (a thunderbolt in its pediment), an olive wreath like the one victors wore at the ancient Games, tied with a ribbon, and a glory of rays behind. Platinum’s crest is level and symmetrical, its summit centred under a star.']
  ] },
  { v: 52, items: [
    ['trophy', 'Crests with depth and meaning', 'The rank crests are solid now: thick metal with bevelled edges, rivets and engraving, and a sunken panel with a symbol cast in relief, telling the way up: a seedling, an anvil, a barbell, a flame, a summit, a diamond, a trophy, Atlas carrying the sky and a thunderbolt. From Gold up a cut gem sits in the frame; wings have layered feathers, and each crest casts a shadow.']
  ] },
  { v: 51, items: [
    ['trophy', 'Ranks, redesigned', 'Every rank has a new crest: flat planes of metal with a cut gem at its heart, and a shape that climbs with the rank, from a plain plaque through chevrons and stars to wings, a crown, horns and, at the top, a sun and laurels. Your rank on Progress shows the crest in its own light, what it stands for and the nine steps of the climb; Your ranks and each exercise’s rank follow the same look.']
  ] },
  { v: 50, items: [
    ['trophy', 'Medals worth earning', 'The medal at the end of a workout is a real one now: a scalloped coin with a bevelled rim and fine engraving, a laurel branch either side and ribbon tails below. The milestone card’s medal has an enamel face, a laurel wreath rising from a banner, a star over the number and light across it. The glow behind them is round again, all the way to the top of the screen.']
  ] },
  { v: 49, items: [
    ['trophy', 'Ranks that mean something', 'Each rank has a symbol of its own now, telling the way up: a seedling, an anvil, a barbell, a sun, a summit, a diamond, a trophy, Atlas carrying the sky and a thunderbolt. Tap a rank under Your ranks to see what it stands for; an exercise’s rank says it too.']
  ] },
  { v: 48, items: [
    ['flame', 'A better-looking finish', 'The end of a workout is cleaner: light in your own accent colour with gold close around the medal, running right up under the status bar. The cards follow your background colour, with finer rays and a glassy edge, the workout’s numbers sit on tiles, and each record has a row of its own.'],
    ['dumbbell', 'The body, redrawn', 'On the cards the muscles you worked are one colour that gets clearer with more sets, in place of the see-through orange that turned brown. Everywhere, a highlighted muscle keeps its shape and fibres under the colour, and its glow stays close instead of fogging out past the body.']
  ] },
  { v: 47, items: [
    ['trophy', 'Ranks from what lifters really log', 'The standards for 29 common exercises (machine fly, chest press, pulldown, rows, leg press, leg extension, leg curls, curls, pushdowns, lateral raises, calf raises and more) now come from millions of lifts logged on Strength Level, matched level for level against the same lifters’ squat, bench press or deadlift. Calf raises and the hip machines get a rank too.'],
    ['flask', 'Honest about it', 'The old rules of thumb were too easy on isolation machines, so some of your ranks will drop: a leg extension is about 76% of a squat, not 60%, and a machine lateral raise about 60% of a bench press, not 45%. Each exercise says where its standard comes from, and that logged lifts are self-reported.']
  ] },
  { v: 46, items: [
    ['order', 'Move exercises around', 'In a workout, Reorder (at the end of the exercise strip, under the list and in the ⋯ menus) opens the order: drag an exercise by its handle or press and hold it, or tap one and then tap where it should go. A long press on an exercise in the strip picks it up.'],
    ['edit', 'Change the template as you go', 'Add, remove or replace an exercise in a workout that came from a template and it asks: just today, or in the template too? Yes changes the template there and then, with Undo. A new order can be kept in the template as well. Settings can turn the question off.'],
    ['layout', 'A better-looking template editor', 'Editing a template looks like a workout now: a picture and a card for each exercise, calm number boxes, and its rest as a chip.'],
    ['check', 'Smaller things', 'A message at the bottom goes with a swipe up, down or sideways, and one with Undo stays 6 seconds. Sample workouts no longer count towards your week’s goal, a finished block’s summary or the spreadsheet export.']
  ] },
  { v: 45, items: [
    ['play', 'Start without scrolling', 'On Train, Start sits right under today’s workout, above its list of exercises. Settings has shortcuts at the top to jump to each section.'],
    ['flame', 'A goal for the week', 'The week on Train counts your workouts against what your split plans, with a bar that fills and a badge when you reach it.'],
    ['sliders', 'Bigger text, stronger contrast', 'Settings → Look → Text size makes every word and number bigger (Large or Larger). Grey text is easier to read, and with Increase Contrast on in your phone’s settings it gets stronger still. Small buttons take a tap from further out, and Undo messages stay up longer.'],
    ['info', 'Better with VoiceOver', 'Every switch says what it’s for and whether it’s on. A sheet is read from its top when it opens, and closing it takes you back to where you were.'],
    ['check', 'Fixes', 'On a small iPhone the number pad no longer covers the number you’re typing the first time it opens. Backup and export files carry your date, not yesterday’s late at night.']
  ] },
  { v: 44, items: [
    ['reset', 'A new block feels new', 'Reset progression asks why you’re starting fresh; after a break or an injury, each lift’s first session suggests 10% or 20% lighter weights. Starting it shows the block you finished and its biggest gains, Train shows the new block until its first workout, each exercise says it’s a fresh start, and the finish screen shows your new baselines.'],
    ['dumbbell', 'Muscles, clearer', 'In an exercise’s details the rest of the body steps back and each worked muscle gets a rim of light. A key under the body lists the main muscle and the ones that help: tap one to find it on the body.'],
    ['download', 'Export to a spreadsheet', 'Settings, under Your data, saves every set you’ve logged as a CSV file for Numbers, Excel or Google Sheets.'],
    ['check', 'Fixes', 'About 20 squats, leg presses and lunges now name the quads as their main muscle, with the glutes helping. Two dumbbell presses now count for the chest, and the narrow-grip chin-up for the lats.']
  ] },
  { v: 43, items: [
    ['flask', 'Ranks, with their sources', 'How ranks work now lists the 35 studies and datasets behind the ranks, by topic: the standards, your bodyweight, age, women and men, the 1RM estimate, other exercises and machines, each with what it found and a link.'],
    ['trophy', 'Each rank shows its evidence', 'An exercise’s rank names the studies behind its own standard (an incline bench, the study that measured the bench at each angle), or says plainly when its ratio is a rule of thumb.']
  ] },
  { v: 42, items: [
    ['flame', 'A bigger finish', 'Finishing a workout is a show now: spotlights sweep the stage, the medal spins in and lands with a flash, rings of light and confetti, the cards are dealt in and fireworks go off. Tap to skip ahead.'],
    ['sliders', 'Y2K, easier to read', 'The numbers a set will log are clear now, and in light mode the scores, notes, number pad and terminal read properly again.'],
    ['check', 'Fixes', 'A record banner no longer covers the end of a workout, numbers typed on an Arabic keyboard (٨٢٫٥) count, and the weekly stats terminal reads left to right in Arabic.']
  ] },
  { v: 41, items: [
    ['dumbbell', 'A new body in every muscle picture', 'A detailed anatomy drawing, front and back, with every muscle you train: erectors, rotator cuff, serratus, adductors, the outer hip and more. Worked muscles glow and fade softly at their edges.'],
    ['layout', 'Bigger and clearer', 'An exercise without a picture now shows the part of the body it works, big, front and back. The end-of-workout cards and your ranks use the same body.'],
    ['sliders', 'A man’s or a woman’s build', 'Pick the body in the pictures in Settings, under Look. Lift ranks with women’s standards pick it for you.'],
    ['trophy', 'Ranks, refined', 'Each rank has its own emblem shape in its own metal, with gems from Gold up. A rank-up breaks the old emblem and lands the new one with a burst of light, and its card shows the muscle that earned it.']
  ] },
  { v: 40, items: [
    ['check', 'The RIR step logs the set', 'On the number pad, picking the RIR (or pressing Next on it) now logs the set and starts the rest timer.'],
    ['sliders', 'Colours for each theme', 'Dark mode and light mode keep their own colours, as do Clean and Y2K: a change to one never touches another. Copy colours across in one tap.'],
    ['trophy', 'Your rank as you train', 'Each exercise shows its rank and the next one as a set to beat, like “Platinum at 95 kg × 6”.'],
    ['flame', 'Bigger rank-ups', 'A new rank fills the screen for a moment. Share any lift’s rank card, see every rank-up you’ve had, and spot your ranks in the exercise list.'],
    ['chart', 'Bodyweight over time', 'Each bodyweight you give is kept with its day, so older workouts are ranked at the bodyweight you had then.']
  ] },
  { v: 39, items: [
    ['trophy', 'Lift ranks', 'Every lift gets a rank, Wood to Olympian, from how much you lift for your bodyweight. The standards come from 659,000 competition results. Optional: turn them on in Progress or Settings.'],
    ['chart', 'Your muscles by rank', 'Progress shows your body in rank colours, from where you started to now, with each lift’s ladder in its details.'],
    ['flame', 'Rank-ups', 'Beat your rank mid-workout and the banner shows your new emblem; the end screen opens with a rank-up card to share.']
  ] },
  { v: 38, items: [
    ['sliders', 'Every colour is yours', 'Background, cards, text, greys, the delete red and each set type, for dark and light mode. Ready-made looks too, like X Dim, Graphite and Midnight.'],
    ['layout', 'Y2K gets its own colours', 'Change its frame, neon and highlight, or pick a look like Vaporwave, Matrix or Amber. The Clean style keeps its own.'],
    ['check', 'Log logs straight away', 'On the number pad, Log logs the set at once. The RIR step still comes up when you press Next.'],
    ['info', 'This note', 'It shows once after each update. Find it again in Settings, under Guide.']
  ] },
  { v: 37, items: [
    ['sliders', 'Your own colours', 'Pick the accent, done, sides, records and background colours, with a live preview.'],
    ['chart', 'More to see at the end', 'A body map of the muscles you worked, your exercises with pictures, and how much stronger you got.']
  ] },
  { v: 36, items: [
    ['trophy', 'A new end of workout', 'A full-screen celebration with cards to share: your workout, records, streak and more.'],
    ['flame', 'Records feel like records', 'Beat one and a gold banner, confetti and a fanfare tell you, right as you log the set.']
  ] }
];
let firstRun = false;
const seenVersion = () => { try { return +localStorage.getItem(NEWS_KEY) || 0; } catch (e) { return APP_VERSION; } };
const markSeen = () => { try { localStorage.setItem(NEWS_KEY, String(APP_VERSION)); } catch (e) { /* shown again next time */ } };
function newsSheet(all) {
  // nothing seen yet: an update from v37 or before (the last versions without this note)
  const since = seenVersion() || 37;
  const list = all ? CHANGELOG : CHANGELOG.filter(c => c.v > since && c.v <= APP_VERSION).slice(0, 3);
  markSeen();
  return openSheet({
    cls: 'news-sheet',
    label: T('What’s new'),
    render: () => `${sheetHead(T('What’s new'))}
      <div class="sheet-body pad">${list.map((c, i) => `<section class="news-v">
        <p class="news-vh"><span>${i === 0 && (c.v === APP_VERSION || c.v > since) ? T('In this update') : T('Earlier')}</span><i>${verName(c.v)}</i></p>
        ${c.items.map(([ic, h, txt]) => `<div class="news-item"><span class="news-ic">${icon(ic)}</span><div><b>${T(h)}</b><p>${T(txt)}</p></div></div>`).join('')}</section>`).join('')}
        <button class="btn primary wide news-ok" data-a="sheetClose">${T('Got it')}</button></div>`
  });
}
// once after an update, when nothing else is open; a first launch starts at this version with nothing to show
function maybeNews() {
  if (firstRun || saveBlocked) { markSeen(); return; }
  if (seenVersion() >= APP_VERSION || state.active || sheets.length) return;
  if (CHANGELOG[0].v <= seenVersion()) { markSeen(); return; } // a small fix has no notes: nothing pops up for it
  newsSheet(false);
}
function exportData() {
  return JSON.stringify({ app: 'liftingsanity', version: 1, exported: Date.now(), data: { ...state, rest: null }, photos: Object.fromEntries(photos) });
}
/* ----- backups: when you last made one, a nudge when it's been a while, and automatic copies on the device ----- */
// your own workouts (not the samples), and how many came after the last backup
function backupInfo() {
  const real = state.workouts.filter(w => !w.demo).length, at = state.flags.backup || 0;
  return { real, at, since: at ? Math.max(0, real - (state.flags.backupN || 0)) : real, days: at ? Math.floor((Date.now() - at) / DAY) : null };
}
function markBackedUp() {
  const b = backupInfo();
  state.flags.backup = Date.now(); state.flags.backupN = b.real; delete state.flags.backupSnooze;
  save(true); render();
}
function backupText() {
  const b = backupInfo();
  if (!b.at) return b.real ? TN(b.real, 'Never backed up. Your {n} workout is only on this device.', 'Never backed up. Your {n} workouts are only on this device.') : T('Save everything to a file in Files or iCloud Drive.');
  return `${b.days === 0 ? T('Last backup today') : b.days === 1 ? T('Last backup yesterday') : TN(b.days, 'Last backup {n} day ago', 'Last backup {n} days ago')}${b.since ? ` · ${TN(b.since, '{n} workout since', '{n} workouts since')}` : ` · ${T('nothing new since')}`}.`;
}
// a gentle nudge on the Train page: a few workouts in and never backed up, or a week and something new since
function backupNudge() {
  const b = backupInfo();
  if (state.active || b.real < 3 || (state.flags.backupSnooze || 0) > Date.now()) return '';
  if (b.at && !(b.days >= 7 && b.since >= 1) && b.since < 8) return '';
  return `<div class="notice backup-nudge">${icon('download')}<p><b>${b.at ? TN(b.since, '{n} workout since your last backup.', '{n} workouts since your last backup.') : TN(b.real, 'Your {n} workout is only on this device.', 'Your {n} workouts are only on this device.')}</b> ${T('Save a copy to Files or iCloud Drive, so losing your phone doesn’t lose them.')}</p>
    <div class="nudge-btns"><button class="btn sm primary" data-a="exportFile">${T('Back up now')}</button><button class="btn sm ghost" data-a="backupLater">${T('Later')}</button></div></div>`;
}
// one copy of your data a day on this device, for the last few days: a way back from a mistake or a damaged save.
// It's on this device only, so it doesn't replace a backup file
const COPY_DAYS = 5;
function copyDB() {
  return new Promise(res => {
    try {
      const rq = indexedDB.open('liftingsanity-copies', 1);
      rq.onupgradeneeded = () => rq.result.createObjectStore('copies');
      rq.onsuccess = () => res(rq.result);
      rq.onerror = rq.onblocked = () => res(null);
    } catch (e) { res(null); }
  });
}
const idbDone = rq => new Promise((res, rej) => { rq.onsuccess = () => res(rq.result); rq.onerror = () => rej(rq.error); });
async function listCopies() {
  const db = await copyDB();
  if (!db) return [];
  try { return (await idbDone(db.transaction('copies').objectStore('copies').getAll())).sort((a, b) => b.at - a.at); } catch (e) { return []; } finally { db.close(); }
}
async function keepCopy() {
  if (saveBlocked || !state.workouts.some(w => !w.demo)) return;
  const db = await copyDB();
  if (!db) return;
  try {
    const d = new Date(), key = `${d.getFullYear()}-${String(d.getMonth() + 1).padStart(2, '0')}-${String(d.getDate()).padStart(2, '0')}`;
    await idbDone(db.transaction('copies', 'readwrite').objectStore('copies').put({ key, at: Date.now(), n: backupInfo().real, json: JSON.stringify({ ...state, rest: null }) }, key));
    const all = (await idbDone(db.transaction('copies').objectStore('copies').getAll())).sort((a, b) => b.at - a.at);
    // the last few days, plus the fullest of the older copies, so a wiped or damaged save can't push every good copy out
    // (picked among the older ones only: there's always one older copy to go back to, however full the recent ones are)
    const older = all.slice(COPY_DAYS);
    const fullest = older.reduce((m, c) => (c.n > m.n ? c : m), older[0]);
    const st = db.transaction('copies', 'readwrite').objectStore('copies');
    for (const c of older) if (c !== fullest) st.delete(c.key);
  } catch (e) { /* copies are a safety net; they never get in the way */ } finally { db.close(); }
}
async function copiesSheet() {
  const list = await listCopies();
  openSheet({
    cls: 'small',
    render: () => `${sheetHead(T('Copies on this device'))}<div class="sheet-body pad">
      <p class="muted">${TN(COPY_DAYS, 'Each day you use the app it keeps a copy of your data here, for the last {n} day. Going back to one replaces what’s on the device now (that’s set aside first, and your photos stay). They’re on this device only, so they don’t replace a backup file.', 'Each day you use the app it keeps a copy of your data here, for the last {n} days. Going back to one replaces what’s on the device now (that’s set aside first, and your photos stay). They’re on this device only, so they don’t replace a backup file.')}</p>
      ${list.length ? `<div class="card list-card copies">${list.map((c, i) => `<button class="menu-item" data-a="useCopy" data-i="${i}">${icon('clock')}<span><b>${esc(relDay(c.at).replace(/^./, m => m.toUpperCase()))} · ${esc(fmtShort(c.at))}, ${esc(fmtTime(c.at))}</b><small>${TN(c.n, '{n} workout', '{n} workouts')}</small></span></button>`).join('')}</div>` : `<p class="muted">${T('No copies yet. The first one is made once you have a workout logged.')}</p>`}
    </div>`,
    actions: { useCopy: (b, def) => { const c = list[+b.dataset.i]; let data = null; try { data = JSON.parse(c.json); } catch (e) { /* checked below */ } importText(JSON.stringify({ app: 'liftingsanity', version: 1, exported: c.at, data }), { copy: true }); } }
  });
}
async function exportFile() {
  if (!photosLoaded) { toast(T('Your photos are still loading. Try again in a second.')); return; }
  const name = `lifting-sanity-backup-${fileDay()}.json`;
  if (await saveBlob(new Blob([exportData()], { type: 'application/json' }), name, T('Lifting Sanity backup'))) { markBackedUp(); toast(T('Backup saved.')); }
}
// a file to the share sheet (Save to Files) where there is one, else downloaded; true once it's saved. Inside claude.ai
// the page can't download on its own, so the viewer saves through the host
async function saveBlob(blob, name, title) {
  const host = window.claude && window.claude.use ? await window.claude.use('downloads').catch(() => null) : null;
  if (host) {
    try { await host.save({ filename: name, data: blob }); return true; }
    catch (e) { if (!e || e.code !== 'declined') toast(T('Saving isn’t available here. Use Copy instead.')); return false; }
  }
  try {
    const file = new File([blob], name, { type: blob.type });
    if (navigator.canShare && navigator.canShare({ files: [file] })) { await navigator.share({ files: [file], title }); return true; }
  } catch (e) { if (e && e.name === 'AbortError') return false; }
  const a = document.createElement('a');
  a.href = URL.createObjectURL(blob);
  a.download = name;
  document.body.append(a);
  a.click();
  setTimeout(() => { URL.revokeObjectURL(a.href); a.remove(); }, 1000);
  return true;
}
// every logged set as a spreadsheet row (Numbers, Excel, Google Sheets), in your units, oldest first
function csvText() {
  const q = v => { const t = v == null ? '' : String(v); return /[",\n\r]/.test(t) || /^[=+\-@]/.test(t) ? `"${(/^[=+\-@]/.test(t) ? "'" : '') + t.replace(/"/g, '""')}"` : t; };
  const pad = n => String(n).padStart(2, '0'), when = ms => { const d = new Date(ms); return `${d.getFullYear()}-${pad(d.getMonth() + 1)}-${pad(d.getDate())} ${pad(d.getHours())}:${pad(d.getMinutes())}`; };
  const rows = [['Date', 'Workout', 'Exercise', 'Set', 'Type', `Weight (${isLb() ? 'lb' : 'kg'})`, 'Reps', state.settings.effort === 'rpe' ? 'RPE' : 'RIR', 'Side', 'Seconds', 'Distance', 'Distance unit', 'Note', 'Felt (1 to 5)']];
  for (const w of mine(state.workouts).sort((a, b) => a.start - b.start)) for (const x of w.ex) {
    const e = getEx(x.exId), k = e.k;
    let n = 0;
    for (const st of x.sets) {
      if (st.done === false) continue;
      n++;
      rows.push([when(w.start), w.name || '', e.en || e.name, n, (SET_TYPES[st.t] || SET_TYPES.N).label,
        hasWeight(k) && st.w != null ? dispW(st.w) : '', hasReps(k) && st.r != null ? st.r : '',
        st.rir != null && hasReps(k) ? (state.settings.effort === 'rpe' ? 10 - st.rir : st.rir) : '', st.side || '',
        hasTime(k) && st.sec ? st.sec : '', hasDist(k) && st.dist ? dispDist(st.dist, k) : '', hasDist(k) && st.dist ? (k === 'wdist' ? (isLb() ? 'yd' : 'm') : (isLb() ? 'mi' : 'km')) : '', n === 1 ? (x.note || '') : '', w.feel || '']);
    }
  }
  return '\ufeff' + rows.map(r => r.map(q).join(',')).join('\r\n') + '\r\n';
}
async function exportCSV() {
  if (!mine(state.workouts).length) { toast(T('Nothing logged yet.')); return; }
  const name = `lifting-sanity-sets-${fileDay()}.csv`;
  if (await saveBlob(new Blob([csvText()], { type: 'text/csv' }), name, T('Lifting Sanity sets'))) toast(T('Spreadsheet saved.'));
}
// the shape a backup must have before anything on the device is touched
function backupProblem(d) {
  const arr = v => Array.isArray(v), obj = v => v && typeof v === 'object' && !Array.isArray(v);
  if (!obj(d) || !arr(d.workouts)) return T('it has no workouts list');
  for (const w of d.workouts) if (!obj(w) || !arr(w.ex) || !isFinite(w.start) || w.ex.some(x => !obj(x) || typeof x.exId !== 'string' || !arr(x.sets) || x.sets.some(s => !obj(s)))) return T('a workout in it is damaged');
  for (const k of ['templates', 'splits', 'custom']) if (d[k] != null && !arr(d[k])) return k === 'templates' ? T('its templates are damaged') : k === 'splits' ? T('its splits are damaged') : T('its custom are damaged');
  if ((d.templates || []).some(t => !obj(t) || !arr(t.ex))) return T('a template in it is damaged');
  for (const k of ['settings', 'exPrefs', 'exResets']) if (d[k] != null && !obj(d[k])) return k === 'exPrefs' ? T('its exercise settings are damaged') : k === 'exResets' ? T('its resets are damaged') : T('its settings are damaged');
  return '';
}
// opts.copy: going back to an automatic copy (it has no photos, so the ones on the device stay)
function importText(text, opts = {}) {
  let obj;
  try { obj = JSON.parse(text); } catch (e) { toast(T('That isn’t a Lifting Sanity backup. The text isn’t valid JSON.')); return; }
  const data = obj && obj.app === 'liftingsanity' ? obj.data : null;
  if (!data) { toast(T('That file isn’t a Lifting Sanity backup.')); return; }
  // check and convert a copy first: a damaged backup changes nothing
  let next = null, problem = backupProblem(data);
  if (!problem) try { next = migrate(JSON.parse(JSON.stringify(data))); } catch (e) { problem = T('it couldn’t be read'); }
  if (problem) { toast(T('This backup can’t be restored: {problem}. Nothing was changed.', { problem })); return; }
  const pics = obj.photos && typeof obj.photos === 'object' ? Object.entries(obj.photos).filter(([id, url]) => typeof url === 'string' && url.startsWith('data:image/')) : [];
  const has = { w: TN(next.workouts.length, '<b>{n}</b> workout', '<b>{n}</b> workouts'), t: TN(next.templates.length, '<b>{n}</b> template', '<b>{n}</b> templates'), p: TN(pics.length, '<b>{n}</b> photo', '<b>{n}</b> photos'), date: obj.exported ? esc(fmtDateY(obj.exported)) : '' };
  confirmSheet({
    title: opts.copy ? T('Go back to this copy?') : T('Restore this backup?'),
    text: pics.length
      ? (obj.exported ? T('It has {w}, {t} and {p}, saved {date}. Everything on this device is replaced.', has) : T('It has {w}, {t} and {p}. Everything on this device is replaced.', has))
      : (obj.exported ? T('It has {w}, {t}, saved {date}. Everything on this device is replaced.', has) : T('It has {w}, {t}. Everything on this device is replaced.', has)),
    ok: T('Restore'), danger: true,
    onOk: () => {
      const before = state;
      try { localStorage.setItem(KEY + ':before-restore', JSON.stringify(state)); } catch (e) { /* storage full */ }
      try { state = next; state.active = null; ensureSplits(); rebuildCustom(); } catch (e) {
        state = before; rebuildCustom();
        toast(T('This backup can’t be restored: it couldn’t be read. Nothing was changed.'));
        return;
      }
      // photos too, once the data is in place: the backup's photos replace the ones on the device (none are left over from before)
      if (!opts.copy) {
        const keep = new Set(pics.map(([id]) => id));
        for (const id of [...photos.keys()]) if (!keep.has(id)) storePhoto(id, null);
        for (const [id, url] of pics) storePhoto(id, url);
      }
      rebuildCustom(); applyTheme(); save(true); renderWorkout(); renderRest(); render();
      toast(storageOK ? T('Backup restored.') : T('Backup loaded, but this device couldn’t save it. Free some space and restore again.'));
    }
  });
}
function loadSamples() {
  const p = PROGRAMS.find(x => x.id === 'ppl');
  const base = {
    'barbell-bench-press': [60, 2.5], 'incline-dumbbell-press': [22, 1], 'seated-dumbbell-shoulder-press': [18, 1], 'cable-lateral-raise': [7.5, 0.5],
    'rope-pushdown': [20, 1.25], 'overhead-cable-triceps-extension': [15, 1], 'pull-up': [0, 0], 'barbell-row': [55, 2.5], 'seated-cable-row': [50, 2.5],
    'face-pull': [15, 1], 'barbell-curl': [25, 1.25], 'hammer-curl': [12, 0.5], 'back-squat': [80, 2.5], 'romanian-deadlift': [70, 2.5],
    'leg-press': [140, 5], 'lying-leg-curl': [35, 1.25], 'leg-extension': [45, 1.25], 'standing-calf-raise': [60, 2.5]
  };
  let seed = 7;
  const rnd = () => { seed = (seed * 16807) % 2147483647; return (seed - 1) / 2147483646; };
  const days = p.days.map(([n, text]) => programDay(n, text, p.name));
  const start0 = dayStart(Date.now()) - 56 * DAY;
  let k = 0;
  for (let d = 0; d < 56; d++) {
    if (![0, 2, 4].includes(d % 7)) continue;
    const t = days[k % 3], cycle = Math.floor(k / 3);
    k++;
    const st = start0 + d * DAY + (17 + rnd() * 2) * 3600e3;
    const w = { id: uid(), name: t.name, start: st, end: st + (52 + rnd() * 20) * 60000, tplId: null, splitId: null, day: null, note: '', demo: true, ex: [] };
    for (const tx of t.ex) {
      const [b0, inc] = base[tx.exId] || [20, 1];
      const top = b0 + inc * Math.floor(cycle * 0.85);
      const x = { id: uid(), exId: tx.exId, rest: tx.rest, uni: getEx(tx.exId).uni, ss: null, note: '', sets: [] };
      const [lo, hi] = (tx.sets.find(s => s.t !== 'W') || { tr: '8-12' }).tr.split('-').map(Number);
      tx.sets.forEach((s, j) => {
        const set = { id: uid(), t: s.t, done: true };
        const reps = s.t === 'W' ? 8 - j * 2 : Math.round(lo + rnd() * ((hi || lo) - lo));
        if (getEx(tx.exId).k === 'bw') set.r = Math.round(6 + cycle * 0.6 + rnd() * 2);
        else {
          set.w = s.t === 'W' ? Math.round(top * (0.45 + j * 0.2) / 2.5) * 2.5 : s.t === 'D' ? Math.round(top * 0.7 / 1.25) * 1.25 : top;
          set.r = reps;
        }
        if (s.t !== 'W') set.rir = Math.round(rnd() * 3);
        if (x.uni) {
          const pr = uid(), other = { ...set, id: uid(), side: 'R', pair: pr };
          if (other.r) other.r = Math.max(1, other.r - (rnd() < 0.3 ? 1 : 0));
          x.sets.push({ ...set, side: 'L', pair: pr }, other);
        } else x.sets.push(set);
      });
      w.ex.push(x);
    }
    state.workouts.push(w);
  }
  state.workouts.sort((a, b) => a.start - b.start);
  recalcPRs();
  save(true); render();
  toast(T('Loaded 24 sample workouts. Remove them any time in Settings.'));
}

/* ============================== Actions ============================== */

const ACT = {
  tab: b => go(b.dataset.tab),
  toastAct: () => { const a = toast.action; $('#toast').classList.remove('in'); if (a) a.fn(); },
  resume: () => { ui.woHidden = false; renderWorkout(); wake(true); },
  nextOpen: () => { ui.nextOpen = !ui.nextOpen; render(); },
  plansOpen: () => showPlans(),
  // a new language takes effect on a fresh start of the page (everything is drawn in it from the beginning)
  openGuide: () => guideSheet(),
  tipDone: b => { (state.flags.tipSeen = state.flags.tipSeen || {})[b.dataset.id] = 1; save(); render(); renderWorkout(); },
  tipsOff: () => { state.flags.tips = 0; save(); render(); renderWorkout(); toast(T('Tips are off. Settings → Guide turns them back on.')); },
  setLang: b => { if (b.dataset.v === LANG) return; setLang(b.dataset.v); persist(); location.reload(); },
  setArNames: b => { const on = b.dataset.v === 'ar'; if (on === !!window.AR_NAMES) return; setPref('arNames', on); persist(); location.reload(); },
  setArTerms: b => { const on = b.dataset.v === 'ar'; if (on === !!window.AR_TERMS) return; setPref('arTerms', on); persist(); location.reload(); },
  backupLater: () => { state.flags.backupSnooze = Date.now() + 3 * DAY; save(); render(); },
  copies: () => copiesSheet(),
  dismissInstall: () => { state.settings.installHint = false; save(); render(); },
  startEmpty: () => startEmpty(),
  repeatLast: () => repeatWorkout(lastOwn()),
  sugApply: () => { const sg = tplSuggestion(); if (sg) keepTplChanges({ t: sg.t, next: sg.next }, T('“{name}” now matches your last session.', { name: sg.t.name })); },
  sugSkip: () => { const w = lastOwn(); if (w) state.flags.tplSugSkip = w.id; save(); render(); },
  startDay: b => startFromTemplate(splitById(b.dataset.split).days[+b.dataset.day], b.dataset.split, +b.dataset.day),
  dayPreview: b => tplPreviewSheet(splitById(b.dataset.split).days[+b.dataset.day], b.dataset.split, +b.dataset.day),
  tplPreview: b => tplPreviewSheet(b.dataset.id),
  tplStart: b => startFromTemplate(b.dataset.id),
  tplMenu: b => tplMenu(b.dataset.id),
  newTpl: () => templateEditor(null),
  splitSwitch: () => splitSwitcher(),
  splitEdit: b => splitEditor(b.dataset.id),
  planF: b => {
    const f = planFilter(), k = b.dataset.k, v = b.dataset.v;
    if (k === 'all') { f.days = 0; f.level = ''; } else f[k] = k === 'days' ? +v : v;
    const def = sheetFor(b);
    if (def) refreshSheet(def); else render();
    // the same choice keeps the focus after the list is drawn again
    const again = $(`${def ? `[data-sheet="${def.id}"] ` : '#view '}[data-a="planF"][data-k="${k === 'all' ? 'days' : k}"][data-v="${k === 'all' ? 0 : v}"]`);
    if (again) again.focus();
  },
  planOpen: b => planSheet(b.dataset.id),
  splitVersion: b => splitVersionSheet(splitById(b.dataset.id)),
  // workout
  woMin: () => { ui.woHidden = true; render(); renderWorkout(); },
  woRename: () => renameWorkout(),
  woMenu: () => woMenu(),
  woFinish: () => finishPrompt(),
  woGo: b => woGo(+b.dataset.i),
  woPrev: () => woGo(A().cur - 1, true),
  woNext: () => { const w = A(); const n = nextExIndex(w, w.cur); woGo(n == null ? w.cur + 1 : n, true); },
  woAddEx: () => addExercisesToWorkout(),
  woOrder: () => orderSheet(),
  woRest: () => restChooser({ title: T('Start a rest timer'), current: state.rest ? state.rest.total : null, onPick: v => startRest(v) }),
  exMenu: b => exMenu(+b.dataset.e),
  exInfo: b => exerciseSheet(A().ex[+b.dataset.e].exId),
  exNote: b => exNote(+b.dataset.e),
  exRest: b => {
    const x = A().ex[+b.dataset.e];
    restChooser({ title: T('Rest · {name}', { name: getEx(x.exId).name }), current: x.rest || state.settings.rest, onPick: v => {
      x.rest = v; (state.exPrefs[x.exId] = state.exPrefs[x.exId] || {}).rest = v;
      if (state.rest && !state.rest.alerted) startRest(v, state.rest.next);
      save(); renderWorkout();
    } });
  },
  exUni: b => uniSheet(+b.dataset.e),
  noteOpen: b => exNote(+b.dataset.e),
  noteDone: () => { ui.noteOpen = null; renderWorkout(); },
  setupOpen: b => exSetup(+b.dataset.e),
  setupDone: () => { ui.setupOpen = null; renderWorkout(); },
  setupClear: () => { const w = A(), x = w && w.ex.find(o => o.id === ui.setupOpen); if (x && state.exPrefs[x.exId]) { delete state.exPrefs[x.exId].note; save(); } ui.setupOpen = null; renderWorkout(); },
  // add a part to the setup and leave the cursor after it, ready for its number
  setupChip: b => {
    const t = $(`#workout input[data-note="setup"][data-e="${b.dataset.e}"]`);
    if (!t) return;
    const v = t.value.replace(/[\s,·]+$/, '');
    t.value = (v ? v + ', ' : '') + b.dataset.v + ' ';
    noteInput(t);
    t.focus(); t.setSelectionRange(t.value.length, t.value.length);
  },
  noteChip: b => {
    const x = A().ex[+b.dataset.e], c = b.dataset.v, parts = noteParts(x.note);
    // the same word saved in English or in the language shown counts as one
    const en = (NOTE_CHIPS.find(o => o[1] === c) || [c])[0], same = p => p === c || p === en;
    x.note = (parts.some(same) ? parts.filter(p => !same(p)) : [...parts, c]).join(', ');
    save(); renderWorkout();
  },
  addSet: b => addSet(+b.dataset.e),
  toggleBoth: b => toggleBoth(+b.dataset.e, +b.dataset.s),
  delMode: b => { const x = A().ex[+b.dataset.e]; ui.delMode = ui.delMode === x.id ? null : x.id; ui.kp = null; ui.effOpen = null; renderWorkout(); },
  repeatSet: b => repeatSet(+b.dataset.e),
  rowDel: b => { const x = A().ex[+b.dataset.e], s = x && x.sets[+b.dataset.s]; if (s) deleteRows(x, setRows(x, s)); },
  copyAbove: b => {
    const x = A().ex[+b.dataset.e], s = x.sets[+b.dataset.s];
    for (const row of isCompact(x) ? setRows(x, s) : [s]) {
      const o = setAbove(x, x.sets.indexOf(row));
      if (o) for (const f of ['w', 'r', 'sec', 'dist']) { if (o[f] != null) row[f] = o[f]; else delete row[f]; }
    }
    save(); renderWorkout();
  },
  addWarm: b => warmMenu(+b.dataset.e),
  plates: b => { const x = A().ex[+b.dataset.e]; const s = x.sets.find(o => !o.done && o.t !== 'W'); plateSheet(s && s.w != null ? s.w : (x.sets.filter(o => o.w != null).pop() || {}).w); },
  setType: b => setTypeSheet(+b.dataset.e, +b.dataset.s),
  toggleSet: b => toggleSet(+b.dataset.e, +b.dataset.s),
  usePrev: b => {
    const w = A(), i = +b.dataset.e, j = +b.dataset.s, x = w.ex[i];
    const prev = exCtx(w, x).prevSets;
    for (const s of isCompact(x) ? setRows(x, x.sets[j]) : [x.sets[j]]) {
      const p = prev[x.sets.indexOf(s)];
      if (p) for (const f of ['w', 'r', 'sec', 'dist']) { if (p[f] != null) s[f] = p[f]; }
    }
    save(); renderWorkout();
  },
  effort: b => {
    const key = `${b.dataset.e}:${b.dataset.s}`, x = A().ex[+b.dataset.e];
    ui.effOpen = ui.effOpen === key ? null : key;
    ui.effSid = ui.effOpen ? [x.id, x.sets[+b.dataset.s].id] : null;
    ui.kp = null; renderWorkout();
  },
  kp: b => {
    ui.kp = kpOpen(+b.dataset.e, +b.dataset.s, b.dataset.f);
    ui.effOpen = null;
    // the picker is taken off by hand, so its card is redrawn in full next time (it can open again)
    $$('#workout .eff-pick').forEach(n => { const c = n.closest('.exc'); if (c) c._h = null; n.remove(); });
    renderKeypad(); markKpCell(true);
  },
  kpKey: b => {
    if (!kpField() || ui.kp.f === 'rir') return;
    const ch = b.dataset.k;
    let buf = ui.kp.fresh ? '' : (ui.kp.buf ?? kpCurrent());
    ui.kp.fresh = false;
    if (ch === '.' && buf.includes('.')) return;
    if (ch === '.' && !buf) buf = '0';
    if (ch === ':' && (!buf || buf.split(':').length > 2)) return;
    if (buf.length >= 8) return;
    kpSet(buf + ch);
  },
  kpBack: () => {
    if (!kpField() || ui.kp.f === 'rir') return;
    const buf = ui.kp.fresh ? '' : (ui.kp.buf ?? kpCurrent()).slice(0, -1);
    ui.kp.fresh = false;
    kpSet(buf);
  },
  kpStep: b => {
    const fld = kpField();
    if (!fld || ui.kp.f === 'rir') return;
    const d = +b.dataset.d, f = ui.kp.f, k = fld.k;
    const cur = fld.set[f] ?? placeholder(fld.x, ui.kp.s, exCtx(fld.w, fld.x))[f] ?? 0;
    let buf;
    if (f === 'w') buf = trimNum(Math.max(0, (+dispW(cur) || 0) + d * state.settings.step));
    else if (f === 'sec') buf = fmtClock(Math.max(0, cur + d * 15));
    else if (f === 'dist') buf = trimNum(Math.max(0, (+dispDist(cur, k) || 0) + d * (k === 'wdist' ? 5 : 0.1)));
    else buf = String(Math.max(0, Math.round(cur) + d));
    kpSet(buf);
    ui.kp.fresh = true;
  },
  // across the row and on to the next set: weight, reps, then RIR (unless that's turned off, or it's a warm-up)
  kpNext: () => {
    const fld = kpField();
    if (!fld) { kpClose(); return; }
    kpShow(kpCurrent());
    const { x } = fld, sides = sidesInOrder(x, fld.set);
    if (ui.kp.f === 'rir') {
      if (sides.length > 1 && sides[0] === fld.set) { kpGo(x.sets.indexOf(sides[1]), 'rir'); return; }
      // the end of a set: Next logs it with the RIR shown (the target, unless one was picked), like ✓
      if (!sides.every(o => o.done)) { ACT.kpLog(); return; }
    }
    const cells = $$(`#workout .exc[data-e="${ui.kp.e}"] .cell[data-a="kp"]`);
    const nx = cells.slice(cells.indexOf(kpCell()) + 1).find(c => c.dataset.f !== 'rir' || rirStep(x, x.sets[+c.dataset.s]));
    if (!nx) { kpClose(); return; }
    kpGo(+nx.dataset.s, nx.dataset.f);
  },
  // Log logs the set straight away (the RIR comes up on Next); a target RIR shown is logged with it, like ✓
  kpLog: () => {
    const fld = kpField();
    if (!fld) { kpClose(); return; }
    const { x } = fld, rows = sidesInOrder(x, fld.set), two = rows.length > 1;
    if (fld.set.done && !two) { kpClose(); return; }
    if (rows.every(o => o.done)) { kpClose(); return; }
    if (two) toggleBoth(ui.kp.e, Math.min(...rows.map(o => x.sets.indexOf(o))), true);
    else toggleSet(ui.kp.e, ui.kp.s, true);
  },
  // a RIR choice on the pad: then the other side of a one-row set; the RIR being the last thing in a set, the choice
  // logs it (rest timer and all). A set logged already just takes the new RIR
  kpEff: b => {
    const fld = kpField();
    if (!fld || ui.kp.f !== 'rir') return;
    const { x, set } = fld;
    if (b.dataset.v === '') { delete set.rir; save(); renderWorkout(); return; }
    set.rir = +b.dataset.v;
    save(); renderWorkout();
    const sides = sidesInOrder(x, set), mate = sides.length > 1 && sides[0] === set ? sides[1] : null;
    if (mate) { kpGo(x.sets.indexOf(mate), 'rir'); return; }
    if (!sides.every(o => o.done)) { ACT.kpLog(); return; }
    if (state.settings.padRir !== false) ACT.kpNext();
    else kpClose();
  },
  kpClose: () => kpClose(),
  prfxHide: () => prHide(),
  rankfxHide: () => rankfxHide(),
  rankShare: b => shareRank(b.dataset.id),
  effPick: b => {
    const x = A().ex[+b.dataset.e], s = x.sets[+b.dataset.s];
    // data-one: just this side (one-row left/right), and the choices stay open until both sides have one
    for (const o of b.dataset.one ? [s] : isCompact(x) ? setRows(x, s) : [s]) { o.rir = b.dataset.v === '' ? null : +b.dataset.v; if (o.rir == null) delete o.rir; }
    if (!b.dataset.one || setRows(x, s).every(o => o.rir != null)) ui.effOpen = null;
    save(); renderWorkout();
  },
  restAdj: b => { const r = state.rest; if (!r) return; r.end += +b.dataset.d * 1000; r.total = Math.max(r.total, Math.ceil((r.end - Date.now()) / 1000)); if (r.end > Date.now()) { r.alerted = false; $('#restbar').classList.remove('over'); const l = $('.rb-label', $('#restbar')); if (l) l.textContent = T('Rest'); } save(); tickRest(); },
  restSkip: () => { state.rest = null; save(); renderRest(); },
  restPresets: () => restChooser({ title: T('Rest length'), current: state.rest ? state.rest.total : null, onPick: v => startRest(v, state.rest ? state.rest.next : '') }),
  // history
  histMonth: b => { const d = new Date(ui.hist.month); d.setMonth(d.getMonth() + +b.dataset.d); ui.hist.month = d.getTime(); render(); slideIn($('#view .cal-grid'), +b.dataset.d * (RTL ? -1 : 1)); },
  histDay: b => { const v = b.dataset.v; ui.hist.day = v ? (ui.hist.day === +v ? null : +v) : null; ui.histLimit = null; render(); },
  openWorkout: b => workoutSheet(b.dataset.id),
  logPast: () => logPastWorkout(),
  // library
  libG: b => { ui.lib.g = b.dataset.v; ui.lib.m = 'all'; ui.libLimit = PAGE; render(); },
  libM: b => { ui.lib.m = b.dataset.v; ui.libLimit = PAGE; render(); },
  libS: b => { ui.lib.sort = b.dataset.v; ui.libLimit = PAGE; render(); },
  histMore: () => { const y = scrollY; ui.histLimit = (ui.histLimit || HIST_PAGE) + HIST_PAGE; render(); scrollTo(0, y); },
  libMore: b => {
    const from = ui.libLimit || PAGE, all = filterExercises(ui.lib);
    ui.libLimit = from + PAGE;
    b.outerHTML = libRows(all.slice(from, ui.libLimit)) + moreButton(ui.libLimit, all.length, 'libMore');
  },
  libNew: () => customExerciseSheet(null, ui.lib.q, id => exerciseSheet(id)),
  openEx: b => exerciseSheet(b.dataset.id),
  planReview: b => { const sp = state.splits.find(s => s.id === b.dataset.id); if (sp) planReview(sp); },
  resetAny: () => pickExercises({ single: true, title: T('Reset which exercise?'), onPick: ([id]) => resetExercise(id) }),
  // progress
  blockReset: () => blockResetSheet(),
  hlMuscle: b => hlMuscle(b),
  b3Play: () => b3Play(), b3Slow: b => b3Slow(b),
  setLive: b => { state.settings.live3d = b.dataset.v === 'on'; if (state.settings.live3d) { try { localStorage.removeItem(B3_TRY); localStorage.removeItem(B3_SLOW); } catch (e) { /* no storage */ } if (B3.st === 'fail') B3.st = ''; if (R3.st === 'fail') R3.st = ''; } save(); b3Drop(); r3Drop(); render(); renderWorkout(); },
  shareWeek: async () => {
    const text = ['LIFTING-SANITY', '$ cat weekly_stats.log', ...weekLines().map(l => '> ' + l)].join('\n');
    try { if (navigator.share && !inFrame) { await navigator.share({ text }); return; } } catch (e) { if (e && e.name === 'AbortError') return; }
    if (navigator.clipboard && navigator.clipboard.writeText) navigator.clipboard.writeText(text).then(() => toast(T('Copied your week. Paste it anywhere.')), () => showCopyBox(text));
    else showCopyBox(text);
  },
  blockUndo: () => {
    const b = curBlock();
    if (state.blocks.length < 2) return;
    confirmSheet({ title: T('Undo {name}?', { name: blkName(b) }), text: T('{name} merges back into {prev}. No workouts are changed.', { name: esc(blkName(b)), prev: esc(blkName(state.blocks[state.blocks.length - 2])) }), ok: T('Undo reset'),
      onOk: () => { const i = state.blocks.indexOf(b); if (i > 0) { state.blocks.splice(i, 1); recalcPRs(); save(); refreshAll(); } } });
  },
  blockRename: () => { const b = curBlock(); inputSheet({ title: T('Rename block'), label: T('Name'), value: blkName(b), onOk: v => { if (v) { b.name = v; save(); render(); } } }); },
  openBlock: b => blockSheet(b.dataset.id),
  // settings
  setUnit: b => {
    const s = state.settings, to = b.dataset.v;
    if (s.unit === to) return;
    s.unit = to;
    s.bar = to === 'lb' ? 45 : 20;
    s.step = to === 'lb' ? 5 : 2.5;
    save(); render();
  },
  setEffort: b => { state.settings.effort = b.dataset.v; save(); render(); },
  setView: b => { state.settings.view = b.dataset.v; save(); render(); },
  setTplKeep: b => { state.settings.tplKeep = b.dataset.v; save(); render(); },
  setKeypad: b => { state.settings.keypad = b.dataset.v; save(); render(); },
  setUniStyle: b => { state.settings.uniStyle = b.dataset.v; for (const p of Object.values(state.exPrefs)) delete p.uniStyle; save(); render(); },
  setTheme: b => { state.settings.theme = b.dataset.v; applyTheme(); save(); render(); },
  setJump: b => { const el = document.getElementById('set-' + b.dataset.v); if (el) el.scrollIntoView({ behavior: calm() ? 'auto' : 'smooth', block: 'start' }); },
  setText: b => { if (b.dataset.v === 'm') delete state.settings.text; else state.settings.text = b.dataset.v; applyText(); save(); render(); renderWorkout(); },
  profSet: b => {
    const id = b.dataset.id, v = b.dataset.v, p = state.exPrefs[id] = state.exPrefs[id] || {};
    if (!v) delete p.profile;
    else if (v !== 'custom') p.profile = v;
    else if (sciOf(id).profile !== 'custom') { const a = sciOf(id); p.profile = a && a.curve ? [0, 6, 12, 18, 24].map(k => Math.round(Math.max(0.05, a.curve[k]) * 100) / 100) : PROF_START.slice(); }
    save(); refreshAll();
  },
  setMotion: b => { state.settings.motion = b.dataset.v === 'on'; save(); mvStopAll(); b3Drop(); render(); renderWorkout(); },
  openColors: () => colorsSheet(),
  openNews: () => newsSheet(true),
  rankSetup: () => rankSetup(),
  rankAll: () => ranksSheet(),
  rankSee: b => ranksSheet(+b.dataset.i),
  rankPromoOff: () => { state.flags.rankPromoOff = 1; save(); render(); },
  meOpen: () => meSheet(),
  rankToggle: () => { if (rankOn()) { state.settings.ranks = false; save(); render(); } else if (state.body && state.body.bw > 0) { state.settings.ranks = true; save(); render(); } else rankSetup(); },
  setName: () => inputSheet({ title: T('Your name'), label: T('What should the app call you?'), value: myName(), placeholder: T('Your first name'), onOk: v => { const n = String(v || '').trim().slice(0, 24); if (n) state.settings.name = n; else delete state.settings.name; save(); render(); } }),
  setStyle: b => { state.settings.style = b.dataset.v; applyTheme(); save(); render(); renderWorkout(); },
  setFigure: b => { state.settings.figure = b.dataset.v; bodySprite(); b3Drop(); save(); render(); renderWorkout(); },
  tgl: b => { const k = b.dataset.k; state.settings[k] = !state.settings[k]; save(); render(); if (k === 'wake') wake(state.settings.wake); },
  testSound: () => { unlockAudio(); const s = state.settings.sound; state.settings.sound = true; beep(); state.settings.sound = s; },
  exportFile: () => exportFile(),
  exportCSV: () => exportCSV(),
  exportCopy: () => {
    if (!photosLoaded) { toast(T('Your photos are still loading. Try again in a second.')); return; }
    const text = exportData();
    const done = () => { markBackedUp(); toast(T('Backup copied. Paste it into Notes or Files to keep it.')); };
    if (navigator.clipboard && navigator.clipboard.writeText) navigator.clipboard.writeText(text).then(done, () => showCopyBox(text)); else showCopyBox(text);
  },
  importPaste: () => openSheet({
    cls: 'small', focus: '#pasteBox',
    render: () => `<div class="sheet-body pad confirm"><h2>${T('Paste a backup')}</h2><label class="field"><span>${T('Backup text')}</span><textarea id="pasteBox" rows="6" placeholder='{"app":"liftingsanity", …}'></textarea></label>
      <div class="row-btns"><button class="btn" data-a="sheetClose">${T('Cancel')}</button><button class="btn primary" data-a="ok">${T('Continue')}</button></div></div>`,
    actions: { ok: (b, def) => { const t = $('#pasteBox', def.el).value; closeSheet(def); importText(t); } }
  }),
  demoOn: () => loadSamples(),
  demoOff: () => { dropSamples(); render(); toast(T('Sample workouts removed.')); },
  eraseAll: () => confirmSheet({
    title: T('Erase everything?'), text: T('All workouts, templates, splits and settings on this device are deleted. Type <b>ERASE</b> to confirm.'),
    extra: `<label class="field"><span class="sr">${T('Type ERASE')}</span><input id="eraseBox" autocomplete="off" autocapitalize="characters"></label>`,
    ok: T('Erase everything'), danger: true,
    onOk: def => {
      if ($('#eraseBox', def.el).value.trim().toUpperCase() !== 'ERASE') { toast(T('Type ERASE to confirm.')); return false; }
      for (const id of [...photos.keys()]) storePhoto(id, null);
      // the copies kept before a restore or of unreadable data go too
      try { for (const k of Object.keys(localStorage)) if (k.startsWith(KEY + ':')) localStorage.removeItem(k); } catch (e) { /* nothing stored */ }
      try { indexedDB.deleteDatabase('liftingsanity-copies'); } catch (e) { /* none kept */ }
      saveBlocked = false;
      state = defaults(); ensureSplits(); rebuildCustom(); applyTheme(); save(true); renderWorkout(); renderRest(); render();
      toast(T('Everything was erased.'));
    }
  })
};
function showCopyBox(text) {
  openSheet({ cls: 'small', render: () => `<div class="sheet-body pad confirm"><h2>${T('Copy your backup')}</h2><p class="muted">${T('Select all of the text and copy it.')}</p><textarea id="copyBox" rows="8" readonly>${esc(text)}</textarea><div class="row-btns"><button class="btn primary" data-a="sheetClose">${T('Done')}</button></div></div>`,
    focus: '#copyBox' });
  setTimeout(() => { const t = $('#copyBox'); if (t) t.select(); }, 300);
}

/* ============================== Events ============================== */

function sheetFor(el) { const w = el.closest('[data-sheet]'); return w ? sheets.find(s => s.id === w.dataset.sheet) : null; }

// long lists draw a page at a time; the next page comes in as you scroll near the end
let moreQueued = false;
document.addEventListener('scroll', () => {
  if (moreQueued) return;
  moreQueued = true;
  requestAnimationFrame(() => {
    moreQueued = false;
    for (const b of $$('[data-auto]')) if (b.isConnected && b.getBoundingClientRect().top < innerHeight + 400) { b.removeAttribute('data-auto'); b.click(); }
  });
}, { capture: true, passive: true });
// an illustration that can't load (offline and never seen) falls back to the muscle map
document.addEventListener('error', ev => {
  const img = ev.target;
  if (!(img instanceof HTMLImageElement)) return;
  if (img.dataset.pose !== undefined) { // no signal yet: the plain body, or without this muscle's glow
    const p = img.closest('.pose'), k = img.dataset.pose;
    if (!k || !p) { img.remove(); return; }
    p.className = 'pose plain'; p.innerHTML = figureOf(k === 'bdb' ? 'back' : 'front', poseLit[k] || { main: [], help: [] }, 'full', true); return;
  }
  if (img.dataset.drawing) { artFailed.add('d:' + img.dataset.drawing); const f = img.closest('figure'); if (f) f.remove(); return; }
  if (!img.dataset.art) return;
  const exId = img.dataset.art, box = img.closest('.thumb, .mv-pic, .exc-hero');
  artFailed.add(exId);
  if (!box) return;
  if (box.classList.contains('exc-hero')) { box.classList.replace('art', 'maps'); const n = box.querySelector('.hero-note'), p = box.querySelector('.hero-pic'); if (n) n.remove(); if (p) p.outerHTML = heroMaps(getEx(exId)); }
  else { box.remove(); const f = b3Can() ? null : $('.exd-mv'); if (f) f.remove(); }
}, true);
// keep the pictures for your current split on the device, so they show at the gym without signal
function warmArt() {
  const sp = state.splits.find(s => s.id === state.activeSplit);
  if (!sp || !navigator.onLine) return;
  const ids = new Set(sp.days.filter(d => !isRest(d)).flatMap(d => (tplById(d) || { ex: [] }).ex.map(x => x.exId)));
  const poses = figSex() !== 'male' ? [] : sp.days.filter(d => !isRest(d)).map(d => tplById(d)).filter(Boolean).flatMap(t => { const lit = litOf(planned(t)); return lit ? Object.keys(POSE).flatMap(k => poseImgs(k, lit).map(p => p[0])) : []; });
  for (const u of new Set(poses)) { const im = new Image(); im.decoding = 'async'; im.src = u; }
  for (const id of ids) for (const u of artOf(id) || []) { const im = new Image(); im.decoding = 'async'; im.src = u; }
}
document.addEventListener('click', ev => {
  if (ui.dragged && ev.timeStamp - ui.dragged < 450) { ui.dragged = 0; return; }
  if (ui.held) { ui.held = false; return; } // the finger coming up after a press-and-hold isn't a tap
  // a screen on its way out (a closing sheet, the workout sliding away) takes no taps
  if (ev.target.closest && ev.target.closest('[inert]')) return;
  if (!ev.target.closest('.row-del')) closeSwipes();
  const t = ev.target.closest('[data-a]');
  if (!t || t.disabled) return;
  const a = t.dataset.a;
  const def = sheetFor(t);
  if (def) {
    if (a === 'sheetClose') { closeSheet(def); return; }
    if (def.actions && def.actions[a]) { def.actions[a](t, def, ev); return; }
  }
  if (ACT[a]) ACT[a](t, ev);
});
document.addEventListener('pointerdown', unlockAudio, { passive: true });
document.addEventListener('input', ev => {
  const el = ev.target;
  if ((el.tagName === 'SELECT' || el.type === 'checkbox' || el.type === 'file')) return;
  handleInput(el, ev);
});
document.addEventListener('change', ev => {
  const el = ev.target;
  if (el.tagName === 'SELECT' || el.type === 'checkbox' || el.type === 'file') { handleInput(el, ev); return; }
  // tidy up times and distances once the field is left
  if (el.closest('#workout') && (el.dataset.f === 'sec' || el.dataset.f === 'dist')) {
    const x = A() && A().ex[+el.dataset.e], s = x && x.sets[+el.dataset.s];
    if (s && el.dataset.f === 'sec' && s.sec != null) el.value = fmtClock(s.sec);
    if (s && el.dataset.f === 'dist' && s.dist != null) el.value = dispDist(s.dist, getEx(x.exId).k);
  }
});
function handleInput(el, ev) {
  if (el.closest('[inert]')) return;
  const def = sheetFor(el);
  if (def) { if (def.onInput) def.onInput(el, def, ev); return; }
  if (el.closest('#workout')) { if (A()) woInput(el); return; }
  const f = el.dataset.f;
  if (f === 'libq') { ui.lib.q = el.value; ui.libLimit = PAGE; typed(() => { const l = $('#libList'); if (l) l.innerHTML = libListHTML(); }); }
  else if (f === 'libeq') { ui.lib.eq = el.value; ui.libLimit = PAGE; $('#libList').innerHTML = libListHTML(); }
  else if (f === 'rest' || f === 'bar' || f === 'step') { state.settings[f] = +el.value; save(); }
  else if (f === 'importFile') readBackupFile(el);
}
function readBackupFile(el) {
  const file = el.files && el.files[0];
  if (!file) return;
  const r = new FileReader();
  r.onload = () => importText(String(r.result));
  r.readAsText(file);
  el.value = '';
}
document.addEventListener('focusin', ev => {
  const el = ev.target;
  if (el.classList && el.classList.contains('cell') && el.tagName === 'INPUT' && !el.readOnly) setTimeout(() => { try { el.select(); } catch (e) { /* not selectable */ } }, 0);
});
document.addEventListener('keydown', ev => {
  const top = sheets[sheets.length - 1];
  if (ev.key === 'Escape' && top) { closeSheet(top); return; }
  if (top && top.onKey) top.onKey(ev, top);
  if (ev.key === 'Enter' && ev.target.classList && ev.target.classList.contains('cell') && ev.target.closest('#workout')) ev.target.blur();
  if ((ev.key === 'Enter' || ev.key === ' ') && ev.target.matches && ev.target.matches('a[role="button"][data-a]')) { ev.preventDefault(); ev.target.click(); }
});
// swipe a set row left to show Delete
let rowSwipe = null;
function closeSwipes(except) { for (const el of $$('#workout .set-row.swiped')) if (el !== except) { el.classList.remove('swiped'); el.style.transform = ''; } }
document.addEventListener('touchstart', ev => {
  if (ev.target.closest('.row-del')) { rowSwipe = null; return; } // tapping the revealed Delete: leave the row open so the tap lands
  const row = ev.target.closest('#workout .row-wrap > .set-row');
  closeSwipes(row);
  rowSwipe = row && ev.touches.length === 1 ? { row, x: ev.touches[0].clientX, y: ev.touches[0].clientY, active: false, off: 0, base: row.classList.contains('swiped') ? (RTL ? 92 : -92) : 0 } : null;
}, { passive: true });
document.addEventListener('touchmove', ev => {
  const r = rowSwipe;
  if (!r) return;
  const dx = ev.touches[0].clientX - r.x, dy = ev.touches[0].clientY - r.y;
  if (!r.active) {
    if (Math.abs(dy) > 12 && Math.abs(dy) > Math.abs(dx)) { rowSwipe = null; return; }
    if (Math.abs(dx) < 12) return;
    r.active = true;
  }
  // Delete sits at the end of the row: swipe left to reach it in English, right in Arabic
  r.off = RTL ? Math.min(120, Math.max(0, r.base + dx)) : Math.max(-120, Math.min(0, r.base + dx));
  r.row.style.transition = 'none';
  r.row.style.transform = `translateX(${r.off}px)`;
}, { passive: true });
document.addEventListener('touchend', () => {
  const r = rowSwipe;
  rowSwipe = null;
  if (!r || !r.active) return;
  r.row.style.transition = '';
  const open = RTL ? r.off > 46 : r.off < -46;
  r.row.style.transform = open ? `translateX(${RTL ? 92 : -92}px)` : '';
  r.row.classList.toggle('swiped', open);
});
// one-at-a-time layout: the card follows your finger sideways; let go past a quarter of the way (or flick) for the next exercise
let cardDrag = null;
document.addEventListener('pointerdown', ev => {
  cardDrag = null;
  if (ev.pointerType !== 'touch' || !ev.isPrimary || !A()) return;
  const m = ev.target.closest('.wo.focus .wo-main');
  if (!m || ev.target.closest('input,textarea,.eff-pick,.chart,.row-wrap,.sci-curve-box,.kp')) return;
  const card = m.querySelector(':scope > .exc');
  if (card) cardDrag = { id: ev.pointerId, x: ev.clientX, y: ev.clientY, card, on: false, dx: 0, v: 0, t: ev.timeStamp };
}, { passive: true });
document.addEventListener('pointermove', ev => {
  const d = cardDrag;
  if (!d || ev.pointerId !== d.id) return;
  const dx = ev.clientX - d.x, dy = ev.clientY - d.y;
  if (!d.on) {
    if (Math.abs(dx) < 10 && Math.abs(dy) < 10) return;
    if (Math.abs(dx) < Math.abs(dy) * 1.2 || !d.card.isConnected) { cardDrag = null; return; }
    d.on = true;
    d.x += Math.sign(dx) * 10; // starts from where it is, no jump
    closeSwipes();
  }
  const w = A(), nx = ev.clientX - d.x;
  // the first and last exercise only give a little
  // the next exercise is the way you read: dragging left in English, right in Arabic
  const fwd = RTL ? -nx : nx;
  const off = w && ((fwd < 0 && w.cur >= w.ex.length - 1) || (fwd > 0 && w.cur <= 0)) ? nx * .22 : nx;
  if (ev.timeStamp > d.t) { d.v = (off - d.dx) / (ev.timeStamp - d.t); d.t = ev.timeStamp; }
  d.dx = off;
  d.card.style.transform = `translateX(${off.toFixed(1)}px)`;
  d.card.style.opacity = String(1 - Math.min(.4, Math.abs(off) / innerWidth * .5));
}, { passive: true });
function cardRelease(ev) {
  const d = cardDrag;
  if (!d || ev.pointerId !== d.id) return;
  cardDrag = null;
  if (!d.on) return;
  ui.dragged = ev.timeStamp;
  const w = A(), W = d.card.offsetWidth || innerWidth, i = w ? w.cur + ((RTL ? -d.dx : d.dx) < 0 ? 1 : -1) : -1;
  const far = Math.abs(d.dx) > W * .25 || (Math.abs(d.v) > .4 && Math.sign(d.v) === Math.sign(d.dx));
  if (ev.type === 'pointerup' && w && d.card.isConnected && i >= 0 && i < w.ex.length && far) { woGo(i, true); return; }
  // not far enough: it settles back
  const from = d.card.style.transform || 'none', op = d.card.style.opacity || '1';
  d.card.style.transform = ''; d.card.style.opacity = '';
  if (d.card.animate && d.card.isConnected) d.card.animate([{ transform: from, opacity: op }, { transform: 'none', opacity: 1 }], { duration: 360, easing: EASE });
}
document.addEventListener('pointerup', cardRelease, { passive: true });
document.addEventListener('pointercancel', cardRelease, { passive: true });
// pull a sheet down to close it: from its top bar, or from anywhere when its content is scrolled to the top
let sheetDrag = null;
const sheetHost = document.getElementById('sheets');
sheetHost.addEventListener('touchstart', ev => {
  sheetDrag = null;
  if (ev.touches.length !== 1 || matchMedia('(min-width: 760px)').matches) return;
  const panel = ev.target.closest('.sheet'), def = sheets[sheets.length - 1];
  if (!panel || !def || def.el !== panel.parentElement || ev.target.closest('input,textarea,select,.chart,.sci-curve-box,.prof-pick,.ord-list,.r3-cv')) return;
  sheetDrag = { def, panel, back: $('.sheet-backdrop', def.el), body: ev.target.closest('.sheet-body'), him: !!ev.target.closest('.b3-cv'), x: ev.touches[0].clientX, y: ev.touches[0].clientY, on: false, dy: 0, v: 0, t: ev.timeStamp };
}, { passive: true });
sheetHost.addEventListener('touchmove', ev => {
  const d = sheetDrag;
  if (!d) return;
  const dx = ev.touches[0].clientX - d.x, dy = ev.touches[0].clientY - d.y;
  if (!d.on) {
    if (ev.defaultPrevented) { sheetDrag = null; return; }
    if (d.him && Math.hypot(dx, dy) < 9) { if (dy > Math.abs(dx) && d.body.scrollTop <= 0 && ev.cancelable) ev.preventDefault(); return; }
    // decided on the first movement: a pull downwards with nothing above to scroll back to
    if (dy <= 0 || Math.abs(dx) > dy || (d.body && d.body.scrollTop > 0)) { sheetDrag = null; return; }
    d.on = true;
    d.panel.style.transition = 'none';
    d.back.style.transition = 'none';
  }
  ev.preventDefault();
  const y = Math.max(0, dy);
  if (ev.timeStamp > d.t) { d.v = (y - d.dy) / (ev.timeStamp - d.t); d.t = ev.timeStamp; }
  d.dy = y;
  d.panel.style.transform = `translateY(${y}px)`;
  d.back.style.opacity = String(Math.max(0, 1 - y / (d.panel.offsetHeight || 600)));
}, { passive: false });
function sheetRelease() {
  const d = sheetDrag;
  sheetDrag = null;
  if (!d || !d.on) return;
  d.panel.style.transition = ''; d.back.style.transition = ''; d.back.style.opacity = '';
  if (d.dy > Math.min(140, d.panel.offsetHeight * .3) || d.v > .5) closeSheet(d.def);
  d.panel.style.transform = '';
}
sheetHost.addEventListener('touchend', sheetRelease, { passive: true });
sheetHost.addEventListener('touchcancel', sheetRelease, { passive: true });
document.addEventListener('visibilitychange', () => {
  if (document.visibilityState === 'hidden') persist();
  else { wake(true); tickRest(); fitSoon(100); }
});
window.addEventListener('pagehide', persist);
// another tab saved: take its data, unless this one has changes not written yet (those are written out instead of dropped)
window.addEventListener('storage', ev => {
  if (ev.key !== KEY || !ev.newValue) return;
  if (saveTimer) { persist(); return; }
  let next;
  try { next = migrate(JSON.parse(ev.newValue)); } catch (e) { return; }
  state = next;
  closeAllSheets(); rebuildCustom(); applyTheme(); renderWorkout(); renderRest(); render();
});
let resizeT;
let padMode = null;
window.addEventListener('resize', () => {
  clearTimeout(resizeT);
  resizeT = setTimeout(() => {
    drawCharts(document);
    placePill(true);
    const m = useKeypad();
    if (padMode !== null && m !== padMode && A() && !ui.woHidden) { ui.kp = null; renderWorkout(); }
    padMode = m;
    fitScreen();
  }, 150);
});
// iPhone Home Screen app: iOS can lay the page out shorter than the screen (after the keyboard has been up, and on
// some phones by the height of the status bar), which showed as a dark strip under the workout and the tab bar.
// Taking the page out of layout for a moment makes iOS measure it again; while it's still short, the parts on the
// bottom edge reach down to the real edge. What it finds is shown at the bottom of Settings.
let fitTried = 0, fitT, fitProbe = null;
const fitInfo = { app: false, screen: '', page: '', box: '', gap: 0 };
const homeScreenApp = () => navigator.standalone === true || matchMedia('(display-mode: standalone), (display-mode: fullscreen), (display-mode: minimal-ui)').matches;
// the box that fixed things (the workout, the tab bar) are placed in, measured directly
function pageBox() {
  if (!fitProbe || !fitProbe.isConnected) { fitProbe = document.createElement('div'); fitProbe.style.cssText = 'position:fixed;inset:0;visibility:hidden;pointer-events:none;z-index:-1'; document.body.append(fitProbe); }
  return { w: fitProbe.offsetWidth, h: fitProbe.offsetHeight };
}
function screenGap() {
  const box = pageBox(), long = Math.max(screen.width, screen.height), short = Math.min(screen.width, screen.height), land = box.w > box.h;
  Object.assign(fitInfo, { app: homeScreenApp(), screen: `${land ? long : short}×${land ? short : long}`, page: `${innerWidth}×${innerHeight}`, box: `${box.w}×${box.h}` });
  if (!fitInfo.app) return 0;
  const el = document.activeElement;
  if (el && el.matches('input:not([readonly]), textarea:not([readonly]), [contenteditable]')) return 0; // the keyboard may be up
  if (Math.abs(box.w - (land ? long : short)) > 1) return 0; // not the whole width, e.g. an iPad window beside another app
  const gap = (land ? short : long) - Math.min(box.h, innerHeight);
  return gap > 0 && gap < 160 ? gap : 0;
}
function fitScreen() {
  let gap = screenGap();
  if (gap && fitTried !== innerHeight) {
    fitTried = innerHeight;
    const keep = [document.scrollingElement, ...$$('.wo-main, .wo-nav, .sheet-body')].filter(Boolean).map(el => [el, el.scrollTop, el.scrollLeft]);
    const b = document.body;
    b.style.display = 'none'; void b.offsetHeight; b.style.display = ''; void b.offsetHeight;
    for (const [el, top, left] of keep) { el.scrollTop = top; el.scrollLeft = left; }
    gap = screenGap();
  }
  if (!gap) fitTried = 0;
  fitInfo.gap = gap;
  document.documentElement.classList.toggle('vfix', gap > 0);
  document.documentElement.style.setProperty('--vgap', gap + 'px');
  const out = $('#fitInfo'); if (out) out.textContent = fitLine();
}
// while a workout is open the page behind it is held still: it can't scroll or bounce (dragging the rest timer used
// to move it). In the Home Screen app the workout is also placed as part of the page rather than pinned to the
// screen, because iOS can keep a hidden toolbar's worth of the bottom where it won't draw pinned things (that was the
// strip under the workout); it sits where the page is scrolled to, so nothing moves
function woLock(on) {
  const root = document.documentElement;
  if (on === root.classList.contains('wo-lock')) return;
  if (on) root.style.setProperty('--wo-top', (window.scrollY || 0) + 'px');
  root.classList.toggle('wo-lock', on);
}
// the version and what the screen check found, for the bottom of Settings
// (with every height iOS reports, so a screenshot of it tells what a phone is doing)
function fitLine() {
  const probe = css => { const d = document.createElement('div'); d.style.cssText = 'position:fixed;top:0;left:0;width:0;visibility:hidden;pointer-events:none;' + css; document.body.append(d); const cs = getComputedStyle(d), r = [d.offsetHeight, parseFloat(cs.paddingTop) || 0, parseFloat(cs.paddingBottom) || 0]; d.remove(); return r; };
  const lvh = probe('height:100lvh')[0], svh = probe('height:100svh')[0], dvh = probe('height:100dvh')[0], [, st, sb] = probe('height:0;padding:env(safe-area-inset-top,0px) 0 env(safe-area-inset-bottom,0px)');
  const vv = window.visualViewport ? Math.round(visualViewport.height) : '–';
  const how = navigator.standalone === true ? 'standalone' : matchMedia('(display-mode: standalone)').matches ? 'display-mode' : 'browser';
  return `${verName(APP_VERSION)} · screen ${fitInfo.screen} · page ${fitInfo.page} · fixed ${fitInfo.box} · lvh ${lvh} · svh ${svh} · dvh ${dvh} · vv ${vv} · safe ${st}/${sb} · ${fitInfo.app ? 'Home Screen app' : 'browser'} (${how})${fitInfo.gap ? ` · filled ${fitInfo.gap}` : ' · nothing filled'}`;
}
const fitSoon = (ms = 600) => { clearTimeout(fitT); fitT = setTimeout(fitScreen, ms); };
document.addEventListener('focusout', () => fitSoon());
if (window.visualViewport) visualViewport.addEventListener('resize', () => fitSoon(250));
window.addEventListener('pageshow', () => fitSoon(100));

setInterval(() => {
  const w = state.active;
  if (w && w.mode !== 'edit' && !document.hidden) for (const el of $$('[data-clock]')) setText(el, fmtClock((Date.now() - w.start) / 1000));
}, 1000);
setInterval(() => { if (state.rest && !document.hidden) tickRest(); }, 250);

/* ============================== Start ============================== */

// the display font loads without holding up the first screen (system font until it arrives)
for (const l of $$('link[data-font]')) l.media = 'all';
load();
rebuildCustom();
// once: older saves get their record flags worked out the current way
if (!state.flags.prs2) { try { recalcPRs(); state.flags.prs2 = 1; save(); } catch (e) { /* flags stay as saved */ } }
loadPhotos();
applyTheme();
render();
if (state.active) { ui.woHidden = false; renderWorkout(true); wake(true); }
renderRest();
mvWatch();
requestAnimationFrame(() => { ui.booted = true; placePill(true); });
// the welcome stays until it's used or skipped (switching language on it starts the page again with it open)
if (state.flags.newUser && !state.flags.welcomed) setTimeout(welcomeSheet, 350);
setTimeout(maybeNews, 900);
setTimeout(keepCopy, 2000);
fitSoon(500);
document.documentElement.classList.toggle('ios-app', homeScreenApp());
if (navigator.storage && navigator.storage.persist) navigator.storage.persist().catch(() => {});
// https, or a local copy on this computer (how the tests run it)
if ('serviceWorker' in navigator && (location.protocol === 'https:' || location.hostname === 'localhost') && !inFrame) {
  // a new version installs in the background; offer to switch to it (the saved copy keeps opening instantly until then)
  // one that arrives while the app is starting, before you've touched anything, switches over at once (your data is
  // saved first and the open workout comes back), so fixes reach you the next time you open the app
  const hadWorker = !!navigator.serviceWorker.controller;
  let touched = false;
  for (const ev of ['pointerdown', 'keydown']) document.addEventListener(ev, () => { touched = true; }, { once: true, passive: true });
  navigator.serviceWorker.addEventListener('controllerchange', () => {
    if (!hadWorker) return;
    if (!touched && performance.now() < 6000) { persist(); location.reload(); return; }
    toast(T('Lifting Sanity has been updated.'), { label: T('Reload'), fn: () => { persist(); location.reload(); } });
  });
  navigator.serviceWorker.register('sw.js').then(() => navigator.serviceWorker.ready).then(() => setTimeout(warmArt, 3000)).catch(() => {});
}

/* ----- self-check: run LiftingSanity.selfCheck() in the browser console. It runs the app's own calculation functions on
   made-up sets (your saved workouts are never touched) and lists what passed. ----- */
function selfCheck() {
  const out = [], check = (name, fn) => { try { const r = fn(); out.push({ check: name, passed: r === true, detail: r === true ? '' : String(r) }); } catch (e) { out.push({ check: name, passed: false, detail: String(e) }); } };
  const side = (side, w, r, done, rir) => ({ id: uid(), t: 'N', side, pair: 'p1', w, r, done, ...(rir != null ? { rir } : {}) });
  const ex = (sets, uni = true) => ({ exId: 'barbell-curl', uni, sets: clone(sets) });
  const vals = sets => JSON.stringify(sets.map(o => [o.side || '', o.w ?? null, o.r ?? null, o.rir ?? null, !!o.done]));
  check('Left/right off never mixes the two sides into a set nobody did', () => {
    const x = ex([side('L', 25, 8, false), side('R', 20, 12, false)]); setUni(x, false);
    return x.sets.length === 1 && x.sets[0].w === 25 && x.sets[0].r === 8 || vals(x.sets);
  });
  check('Switching left/right back on restores both sides exactly', () => {
    const x = ex([side('L', 25, 8, false, 2), side('R', 20, 12, false, 1)]), before = vals(x.sets);
    for (let n = 0; n < 20; n++) { setUni(x, false); setUni(x, true); }
    return vals(x.sets) === before || vals(x.sets);
  });
  check('Done left/right sets stay exactly as done when switching off', () => {
    const x = ex([side('L', 25, 8, true), side('R', 20, 12, true)]), before = vals(x.sets); setUni(x, false);
    return vals(x.sets) === before || vals(x.sets);
  });
  check('A set done with both sides at once is never doubled when switching on', () => {
    const x = ex([{ id: uid(), t: 'N', w: 20, r: 10, done: true }], false), vol = sum(x.sets, o => setVolume(x, o)); setUni(x, true);
    return x.sets.length === 1 && sum(x.sets, o => setVolume(x, o)) === vol || vals(x.sets);
  });
  check('A left + right pair counts as one set; half-done pairs are not done', () => {
    const t1 = setTally(ex([side('L', 20, 8, true), side('R', 20, 8, true)])), t2 = setTally(ex([side('L', 20, 8, true), side('R', 20, 8, false)]));
    return t1.done === 1 && t1.total === 1 && t2.done === 0 && t2.total === 1 || JSON.stringify([t1, t2]);
  });
  check('Warm-ups never count as working sets, records or 1RM', () => {
    const x = ex([{ id: uid(), t: 'W', w: 200, r: 1, done: true }, { id: uid(), t: 'N', w: 50, r: 5, done: true }], false), rec = emptyRec();
    for (const o of x.sets) addToRec(rec, x, o, 'wr');
    const w = { ex: [x] };
    return setTally(x).total === 1 && workingSets(w) === 1 && rec.w === 50 && Math.abs(rec.e1rm - e1rm(50, 5)) < 1e-9 || JSON.stringify(rec);
  });
  check('Plan and summary volume count a pair as one set per muscle', () => {
    const m = muscleSets([{ ex: [ex([side('L', 20, 8, true), side('R', 20, 8, true)])] }]);
    return m.length && m[0][0] === 'biceps' && m[0][1] === 1 || JSON.stringify(m);
  });
  check('Est. 1RM only from 1–12 reps with a real weight', () => {
    const ok = e1rm(100, 1) === 100 && Math.abs(e1rm(100, 10) - 133.333) < 0.01 && e1rm(100, 12) > 0 && e1rm(100, 13) === 0 && e1rm(0, 5) === 0 && e1rm(-5, 5) === 0 && e1rm(100, 0) === 0 && e1rm(100, NaN) === 0;
    return ok || [e1rm(100, 13), e1rm(-5, 5), e1rm(100, 0)].join(',');
  });
  check('kg ↔ lb only changes what is shown, never what is stored', () => {
    const was = state.settings.unit;
    try {
      state.settings.unit = 'lb'; const lb = dispW(100), typed = toKg(225), back = dispW(typed);
      state.settings.unit = 'kg'; const kg = dispW(100);
      let x = 100; for (let n = 0; n < 100; n++) { state.settings.unit = n % 2 ? 'kg' : 'lb'; dispW(x); }
      return lb === '220.5' && kg === '100' && back === '225' && x === 100 || [lb, kg, back].join(' / ');
    } finally { state.settings.unit = was; }
  });
  check('Numbers typed on an Arabic or Persian keyboard read the same as 0–9', () => {
    const got = [parseNum('٨٢٫٥'), parseNum('۸۲,۵'), parseNum('82,5'), parseTime('١:٣٠'), parseTime('٩٠'), parseNum('١٬٢٠٠')];
    return JSON.stringify(got) === JSON.stringify([82.5, 82.5, 82.5, 90, 90, 1200]) || JSON.stringify(got);
  });
  check('A thousands comma or a decimal comma reads the way it was meant', () => {
    const got = [parseNum('1,000.5'), parseNum('1.000,5'), parseNum('1,000'), parseNum('62,5'), parseNum('2.5')];
    return JSON.stringify(got) === JSON.stringify([1000.5, 1000.5, 1000, 62.5, 2.5]) || JSON.stringify(got);
  });
  check('A damaged backup is refused before anything changes', () => {
    const bad = backupProblem({ workouts: [{ start: 1, ex: 'oops' }] }), good = backupProblem(clone({ ...state, active: null }));
    return !!bad && !good || `bad: "${bad}", current data: "${good}"`;
  });
  console.table(out);
  return out;
}
window.LiftingSanity = { get state() { return state; }, save: () => save(true), selfCheck };
})();
