import * as L from './logic.js';
import { GUIDE, LABELS } from './guide.js';
import { body } from './body.js';
import { MOVES, moment, stage } from './moves.js';
import { solve, along } from './rig.js';

/* ---------- storage ---------- */
const read = (k, d) => { try { return JSON.parse(localStorage.getItem('gym.' + k)) ?? d; } catch { return d; } };
const write = (k, v) => localStorage.setItem('gym.' + k, JSON.stringify(v));
const S = { cfg: read('cfg', null), data: read('data', null), draft: read('draft', null), queue: read('queue', []) };
const saveDraft = () => write('draft', S.draft);
let view = S.draft ? 'workout' : 'home';
let status = '', syncing = false, editing = null, finish = null, pick = null, warn = '', info = null, lesson = null;

/* ---------- tiny DOM helper (text only, never HTML) ---------- */
function h(tag, props = {}, ...kids) {
  const el = document.createElement(tag);
  for (const [k, v] of Object.entries(props)) {
    if (k.startsWith('on')) el.addEventListener(k.slice(2), v);
    else if (k === 'class') el.className = v;
    else if (v !== false && v != null) el.setAttribute(k, v === true ? '' : v);
  }
  el.append(...kids.flat().filter(x => x != null && x !== false && x !== ''));
  return el;
}
const btn = (label, cls, onclick, extra = {}) => h('button', { type: 'button', class: cls, onclick, ...extra }, label);
const fmt = n => String(Math.round(n * 100) / 100);

/* ---------- Google Sheet ---------- */
async function call(body) {
  const ctl = new AbortController(), t = setTimeout(() => ctl.abort(), 30000);
  try {
    // text/plain keeps this a simple request, which is all Apps Script accepts.
    const res = await fetch(S.cfg.url, {
      method: 'POST', headers: { 'Content-Type': 'text/plain;charset=utf-8' },
      body: JSON.stringify({ key: S.cfg.key, ...body }), signal: ctl.signal,
    });
    const out = await res.json();
    if (!out.ok) throw Object.assign(new Error(out.error === 'bad_key' ? 'The key was rejected. Check it in Settings.' : out.error), { server: true });
    return out;
  } finally { clearTimeout(t); }
}

async function sync() {
  if (syncing || !S.cfg) return;
  syncing = true; status = ''; paintStatus();
  try {
    while (S.queue.length) {
      await call({ action: 'save', session: S.queue[0] });
      const sent = S.queue[0];
      // Keep local data in step before dropping the workout from the queue.
      if (S.data) {
        const s = S.data.sessions.find(x => x.id === sent.id);
        if (s) { s.date = sent.date; s.minutes = sent.minutes; }
        S.data.history = L.allHistory(S.data, [sent]);
        write('data', S.data);
      }
      S.queue = S.queue.slice(1); write('queue', S.queue);
    }
    const { plan, sessions, history } = await call({ action: 'load' });
    S.data = { plan, sessions, history }; write('data', S.data);
    status = 'Up to date';
  } catch (e) {
    status = e.server ? e.message : S.data ? 'Offline. Your workouts are safe on this phone.' : 'Could not reach your sheet. Check the link and your signal.';
  }
  syncing = false;
  if (view === 'home') render(); else paintStatus();
}
function statusText() {
  if (syncing) return 'Syncing…';
  const n = S.queue.length;
  return [n ? `${n} workout${n > 1 ? 's' : ''} waiting to send.` : '', status].filter(Boolean).join(' ');
}
const paintStatus = () => { const el = document.getElementById('status'); if (el) el.textContent = statusText(); };

/* ---------- rest timer ---------- */
let audio = null, lock = null;
function unlockAudio() {
  try { audio ??= new AudioContext(); if (audio.state !== 'running') audio.resume(); } catch { /* silent timer */ }
}
function beep() {
  if (!audio) return;
  [0, 0.25, 0.5].forEach(t => {
    const o = audio.createOscillator(), g = audio.createGain();
    o.frequency.value = 880; g.gain.value = 0.25; o.connect(g).connect(audio.destination);
    o.start(audio.currentTime + t); o.stop(audio.currentTime + t + 0.15);
  });
}
async function keepAwake() {
  try { if (S.draft && !document.hidden && (!lock || lock.released)) lock = await navigator.wakeLock.request('screen'); } catch { /* not supported */ }
}
setInterval(() => {
  const d = S.draft;
  if (!d || !d.restUntil) return;
  const left = d.restUntil - Date.now();
  if (left <= 0) {
    if (left > -3000 && !document.hidden) beep();
    d.restUntil = null; saveDraft();
    // Also shown on coming back to the app, unless the rest ended long ago.
    if (left > -600000) restOver();
    if (view === 'workout') document.getElementById('rest')?.replaceWith(restBar());
    return;
  }
  const el = document.getElementById('clock'); if (el) el.textContent = clock(left);
}, 250);
let alertTimer = null;
function restOver() {
  const d = S.draft, e = d.entries[d.at], i = e.sets.findIndex(s => !s.done), s = e.sets[i];
  const box = document.getElementById('alert'), close = () => { clearTimeout(alertTimer); box.replaceChildren(); };
  box.replaceChildren(h('button', { type: 'button', class: 'over', onclick: close },
    h('strong', {}, 'Rest over'), h('span', {}, s ? `Set ${i + 1} · ${e.name}` : e.name),
    s && s.w != null && h('b', {}, `${fmt(s.w)} kg × ${s.r}`)));
  clearTimeout(alertTimer); alertTimer = setTimeout(close, 5000);
}
const clock = ms => { const s = Math.ceil(ms / 1000); return `${Math.floor(s / 60)}:${String(s % 60).padStart(2, '0')}`; };
function restBar() {
  const d = S.draft, on = d.restUntil && d.restUntil > Date.now();
  if (!on) return h('div', { id: 'rest', class: 'rest' });
  const shift = s => {
    const e = d.entries[d.restFor];
    e.rest = Math.max(0.25, e.rest + s / 60); d.restUntil += s * 1000; saveDraft();
    document.getElementById('rest').replaceWith(restBar());
  };
  return h('div', { id: 'rest', class: 'rest' },
    btn('−15', 'chip', () => shift(-15), { 'aria-label': '15 seconds less rest' }),
    h('div', {}, h('small', {}, 'Rest'), h('strong', { id: 'clock' }, clock(d.restUntil - Date.now()))),
    btn('+15', 'chip', () => shift(15), { 'aria-label': '15 seconds more rest' }),
    btn('Skip', 'chip', () => { d.restUntil = null; saveDraft(); document.getElementById('rest').replaceWith(restBar()); }));
}

/* ---------- screens ---------- */
function setup() {
  const url = h('input', { id: 'url', type: 'url', autocomplete: 'off', autocapitalize: 'off', placeholder: 'https://script.google.com/macros/s/…/exec', value: S.cfg?.url || '' });
  const key = h('input', { id: 'key', type: 'password', autocomplete: 'off', autocapitalize: 'off', placeholder: S.cfg ? 'Leave empty to keep the current key' : '' });
  const msg = h('p', { class: 'warn', role: 'alert' });
  const save = async () => {
    const u = url.value.trim(), k = key.value.trim() || S.cfg?.key || '';
    const local = ['localhost', '127.0.0.1'].includes(location.hostname);
    if (!/^https:\/\/script\.google\.com\/macros\/s\/[\w-]+\/exec$/.test(u) && !local) { msg.textContent = 'The link should start with https://script.google.com/macros/s/ and end with /exec.'; return; }
    if (!k) { msg.textContent = 'Paste the key too.'; return; }
    const old = S.cfg; S.cfg = { url: u, key: k }; msg.textContent = 'Connecting…';
    await sync();
    if (status !== 'Up to date') { msg.textContent = status; S.cfg = old; return; }
    write('cfg', S.cfg); view = 'home'; render();
  };
  return h('main', {}, h('h1', {}, 'Connect your sheet'),
    h('label', { for: 'url' }, 'Web app link'), url, h('label', { for: 'key' }, 'Key'), key, msg,
    btn('Connect', 'primary', save), S.cfg && btn('Back', 'quiet', () => { view = 'home'; render(); }));
}

function home() {
  if (!S.data) return h('main', {}, h('h1', {}, 'Workout'), h('p', { id: 'status', role: 'status' }, statusText()), btn('Try again', 'primary', sync), btn('Settings', 'quiet', () => { view = 'setup'; render(); }));
  const open = S.data.sessions.filter(s => !s.date && !S.queue.some(q => q.id === s.id));
  const s = open.find(x => x.id === pick) || L.nextSession(S.data, S.queue);
  const foot = [h('p', { id: 'status', class: 'dim', role: 'status' }, statusText()),
    h('div', { class: 'row' }, btn('Sync now', 'quiet', sync), btn('Settings', 'quiet', () => { view = 'setup'; render(); }))];
  if (!s) return h('main', {}, h('h1', {}, 'All 24 sessions done'), h('p', {}, 'Make a new copy of your tracker to start the next block.'), foot);
  const plan = L.planFor(S.data, s.day);
  const start = () => {
    unlockAudio(); S.draft = L.newDraft(s, S.data, S.queue, Date.now()); saveDraft(); pick = null;
    view = 'workout'; render(); keepAwake();
  };
  return h('main', {},
    h('p', { class: 'dim' }, `Week ${s.week} · ${s.id}${s.week === L.DELOAD_WEEK ? ' · Deload' : ''}`),
    h('h1', {}, s.day), h('p', { class: 'sub' }, plan[0]?.split || ''),
    h('ol', { class: 'list' }, plan.map(p => h('li', {}, h('button', { type: 'button', onclick: () => openInfo(p.name) }, h('span', {}, p.name, p.optional && h('small', {}, ' optional')), h('span', { class: 'dim' }, `${p.reps.length} sets`))))),
    h('label', { for: 'pick' }, 'Session'),
    h('select', { id: 'pick', onchange: e => { pick = e.target.value; render(); } },
      open.map(o => h('option', { value: o.id, selected: o.id === s.id }, `${o.id} · Week ${o.week} · ${o.day}`))),
    foot, h('div', { class: 'dock' }, btn(`Start ${s.day}`, 'primary', start, { disabled: !plan.length })));
}

function stepper(label, set, field, step, min) {
  const input = h('input', {
    type: 'text', inputmode: field === 'w' ? 'decimal' : 'numeric', 'aria-label': label, id: 'in-' + field,
    value: set[field] == null ? '' : fmt(set[field]), placeholder: '–',
    onfocus: e => e.target.select(),
    // Saved while typing and never redrawn here, so a tap on Done is not lost.
    oninput: e => {
      const raw = e.target.value.replace(',', '.').trim(), n = Number(raw);
      set[field] = raw !== '' && Number.isFinite(n) && n >= min ? (field === 'r' ? Math.round(n) : n) : null;
      saveDraft();
    },
  });
  const bump = d => { set[field] = Math.max(min, (set[field] ?? 0) + d); input.value = fmt(set[field]); saveDraft(); };
  return h('div', { class: 'step' }, h('small', {}, label),
    h('div', { class: 'row' }, btn('−', 'round', () => bump(-step), { 'aria-label': `Less ${label}` }), input,
      btn('+', 'round', () => bump(step), { 'aria-label': `More ${label}` })));
}

function workout() {
  const d = S.draft, e = d.entries[d.at], n = d.entries.length;
  const cur = editing ?? e.sets.findIndex(s => !s.done), set = e.sets[cur];
  const go = i => { d.at = i; editing = null; warn = ''; saveDraft(); render(); };
  const onward = () => {
    let i = d.entries.findIndex((x, j) => j > d.at && !L.isFinished(x));
    if (i < 0) i = d.entries.findIndex(x => !L.isFinished(x));
    if (i < 0) { openFinish(); return; }
    go(i);
  };
  const done = () => {
    unlockAudio();
    document.getElementById('alert').replaceChildren();
    if (set.w == null || !set.r) { warn = set.w == null ? 'Enter the weight first (0 for bodyweight).' : 'Enter the reps first.'; render(); document.getElementById(set.w == null ? 'in-w' : 'in-r').focus(); return; }
    const redo = set.done; warn = '';
    L.completeSet(d, e, cur, redo ? d.lastDoneAt : Date.now());
    if (!redo) { d.restUntil = Date.now() + e.rest * 60000; d.restFor = d.at; }
    editing = null; saveDraft();
    if (!redo && L.isFinished(e)) onward(); else render();
  };
  const session = S.data.sessions.find(x => x.id === d.id);
  const panel = set ? h('section', { class: 'panel' },
    h('p', {}, h('b', {}, `Set ${cur + 1}`), ` · target ${e.item.reps[cur]} reps, RPE ${e.item.rpe[cur]}`),
    stepper('kg', set, 'w', 2.5, 0), stepper('reps', set, 'r', 1, 1),
    h('div', { class: 'step' }, h('small', {}, 'RPE'), h('div', { class: 'row rpe', role: 'group', 'aria-label': 'RPE' },
      [5, 6, 7, 8, 9, 10].map(v => btn(String(v), 'chip' + (set.rpe === v ? ' on' : ''), () => { set.rpe = v; saveDraft(); render(); }, { 'aria-pressed': String(set.rpe === v) })))),
    warn && h('p', { class: 'warn', role: 'alert' }, warn)) : null;
  return h('main', { class: 'train' },
    h('div', { class: 'top' }, btn('‹', 'round', () => go(d.at - 1), { disabled: d.at === 0, 'aria-label': 'Previous exercise' }),
      h('span', {}, `${d.day} · ${d.at + 1} of ${n}`),
      btn('›', 'round', () => go(d.at + 1), { disabled: d.at === n - 1, 'aria-label': 'Next exercise' })),
    h('div', { class: 'bar' }, d.entries.map((x, i) => h('i', { class: L.isFinished(x) ? 'full' : i === d.at ? 'now' : '' }))),
    h('div', { class: 'title' }, h('h1', { class: 'fit' }, e.name), btn('', 'info play', () => openLesson(e.name), { 'aria-label': `Tutorial for ${e.name}` }), btn('i', 'info', () => openInfo(e.name), { 'aria-label': `How to do ${e.name}` })),
    h('p', { class: 'sub line' }, (e.item.prog.startsWith('Asc') ? 'Fewer reps, more weight each set' : 'Same reps, more weight each set') + (e.item.note.startsWith('Reps are both') ? ' · count both arms' : '')),
    e.hint && h('p', { class: 'hint line' }, e.hint),
    e.item.warmups > 0 && h('label', { class: 'warm' }, h('input', { type: 'checkbox', checked: e.warm, onchange: ev => { e.warm = ev.target.checked; saveDraft(); } }), `Warm-up: ${e.item.warmups} set of ${e.item.warmReps} reps`),
    h('ul', { class: 'sets' }, e.sets.map((s, i) => h('li', { class: (s.done ? 'done' : '') + (i === cur ? ' now' : '') },
      btn('', 'set', () => { editing = s.done || i === cur ? i : null; warn = ''; render(); }, { 'aria-label': `Set ${i + 1}${s.done ? ', done, edit' : ''}` })))),
    e.skipped ? h('p', { class: 'hint' }, 'Skipped') : panel || h('p', { class: 'hint' }, 'All sets done. Tap a set to change it.'),
    h('div', { class: 'row links' },
      e.item.alt && btn('Swap', 'quiet', () => { L.swapExercise(e, session, S.data, S.queue); saveDraft(); render(); }, { disabled: e.sets.some(s => s.done), 'aria-label': `Swap to ${e.name === e.item.name ? e.item.alt : e.item.name}` }),
      btn(e.skipped ? 'Unskip' : e.sets.some(s => s.done) ? 'Skip remaining' : 'Skip exercise', 'quiet', () => { e.skipped = !e.skipped; editing = null; saveDraft(); if (e.skipped) onward(); else render(); }),
      btn('Finish workout', 'quiet', openFinish)),
    h('div', { class: 'dock' }, restBar(), panel && !e.skipped
      ? btn(set.done ? `Update set ${cur + 1}` : `Done · set ${cur + 1}`, 'primary', done)
      : btn('Next', 'primary', onward)));
}
// Fill the set rows after building, so the button holds three aligned columns.
function fillSets() {
  if (view !== 'workout') return;
  const e = S.draft.entries[S.draft.at];
  document.querySelectorAll('.set').forEach((b, i) => {
    const s = e.sets[i];
    b.append(h('span', {}, s.done ? '✓' : String(i + 1)), h('span', {}, s.w == null ? '–' : `${fmt(s.w)} kg`), h('span', {}, `× ${s.r ?? '–'}`), h('span', { class: 'dim' }, `RPE ${s.rpe}`));
  });
}

function openFinish() { finish = { minutes: L.minutesOf(S.draft) }; view = 'finish'; render(); }
function finishScreen() {
  const d = S.draft, sets = d.entries.flatMap(e => e.sets.filter(s => s.done));
  const planned = d.entries.reduce((a, e) => a + e.sets.length, 0);
  const min = h('strong', {}, `${finish.minutes} min`);
  const bump = x => { finish.minutes = Math.min(1440, Math.max(1, finish.minutes + x)); min.textContent = `${finish.minutes} min`; };
  const send = () => {
    const p = L.toPayload(d, finish.minutes, '');
    S.queue = [...S.queue.filter(q => q.id !== p.id), p]; write('queue', S.queue);
    S.draft = null; saveDraft(); lock?.release?.(); view = 'home'; render(); sync();
  };
  return h('main', {}, h('h1', {}, d.entries.every(L.isFinished) ? 'Workout done' : 'Finish early?'),
    h('p', { class: 'sub' }, `${sets.length} of ${planned} sets · ${Math.round(sets.reduce((a, s) => a + s.w * s.r, 0)).toLocaleString()} kg total`),
    h('div', { class: 'step' }, h('small', {}, 'Time'), h('div', { class: 'row' }, btn('−', 'round', () => bump(-5), { 'aria-label': '5 minutes less' }), min, btn('+', 'round', () => bump(5), { 'aria-label': '5 minutes more' }))),
    h('div', { class: 'row links' }, btn('Keep training', 'quiet', () => { view = 'workout'; render(); }),
      btn('Discard workout', 'quiet danger', () => { if (confirm('Discard this workout? Its sets will be lost.')) { S.draft = null; saveDraft(); lock?.release?.(); view = 'home'; render(); } })),
    h('div', { class: 'dock' }, btn('Save to sheet', 'primary', send, { disabled: !sets.length })));
}

function openInfo(name) { info = { name, from: view, tab: 'how' }; view = 'info'; render(); }
function infoScreen() {
  const x = GUIDE[info.name], back = btn('‹', 'round', () => { view = info.from; render(); }, { 'aria-label': 'Back' });
  const head = h('div', { class: 'title' }, back, h('h1', { class: 'fit' }, info.name));
  if (!x) return h('main', { class: 'guide' }, head, h('p', {}, 'No guide for this exercise yet.'));
  const list = () => h('ol', { class: 'steps ' + info.tab, role: 'tabpanel' }, x[info.tab].map((t, i) => h('li', {}, h('i', { 'aria-hidden': 'true' }, { how: String(i + 1), no: '✕', tip: '★' }[info.tab]), h('span', {}, t))));
  const tabs = h('div', { class: 'tabs', role: 'tablist' }, [['how', 'How to'], ['no', 'Avoid'], ['tip', 'Tips']].map(([k, t]) =>
    btn(t, 'tab', e => { info.tab = k; for (const b of tabs.children) b.setAttribute('aria-selected', String(b === e.currentTarget)); document.querySelector('.steps').replaceWith(list()); }, { role: 'tab', 'aria-selected': String(info.tab === k) })));
  const figure = h('div', { class: 'figure' }), turn = h('div', { class: 'row' });
  body().then(v => {
    if (!figure.isConnected) return;
    v.canvas.setAttribute('role', 'img'); v.canvas.setAttribute('aria-label', `Body showing ${x.main.map(m => LABELS[m]).join(', ')}`);
    figure.replaceChildren(v.canvas); v.play(null); v.show(x.main, x.also);
    v.look(x.main[0] === 'side' ? -0.8 : BACK.includes(x.main[0]) ? Math.PI - 0.35 : -0.35);
    turn.replaceChildren(btn('Front', 'quiet', () => v.face(false)), btn('Back', 'quiet', () => v.face(true)));
  }).catch(() => { figure.textContent = '3D view is not available.'; });
  const names = ks => ks.map(k => h('span', {}, LABELS[k]));
  return h('main', { class: 'guide' }, head,
    h('div', { class: 'split' }, h('div', { class: 'left' }, figure, turn),
      h('div', { class: 'facts' },
        h('div', { class: 'main' }, h('small', {}, 'Main muscles'), names(x.main)),
        x.also.length > 0 && h('div', { class: 'also' }, h('small', {}, 'Also working'), names(x.also)),
        h('div', { class: 'breath' }, h('small', {}, '↓ Breathe in'), h('span', {}, x.in)),
        h('div', { class: 'breath' }, h('small', {}, '↑ Breathe out'), h('span', {}, x.out)))),
    tabs, list());
}
const BACK = ['lats', 'upper', 'traps', 'rear', 'lower', 'glutes', 'hams', 'calves', 'triceps'];

/* ---------- tutorial ---------- */
// step: null plays the full movement, a number repeats that part only.
function openLesson(name) { lesson = { name, from: view, step: null, last: 0, slow: false, paused: false }; view = 'lesson'; render(); }
function lessonScreen() {
  const me = lesson, m = MOVES[me.name], x = GUIDE[me.name], back = btn('‹', 'round', () => { view = me.from; render(); }, { 'aria-label': 'Back' });
  const head = h('div', { class: 'title' }, back, h('h1', { class: 'fit' }, me.name));
  if (!m) return h('main', { class: 'guide' }, head, h('p', {}, 'No tutorial for this exercise yet.'));
  let clock = 0, before = null, heat = .5, shown = '';
  const figure = h('div', { class: 'figure' }), cue = h('div', { class: 'cue' }), tools = h('div', { class: 'tools' }), words = h('div', { class: 'words', role: 'tabpanel' });
  const go = step => { me.step = step; if (step != null) me.last = step; clock = 0; shown = ''; paint(); };
  const tab = (t, on, f) => btn(t, 'tab', f, { role: 'tab', 'aria-selected': String(on) });
  const tabs = h('div', { class: 'tabs', role: 'tablist' });
  const paint = () => {
    const full = me.step == null, s = m.steps[me.step];
    tabs.replaceChildren(tab('Full steps', full, () => go(null)), tab('Breakdown steps', !full, () => full && go(me.last)));
    words.replaceChildren(full
      ? h('ol', { class: 'whole' }, m.steps.map(([t, d], i) => h('li', {}, h('i', { 'aria-hidden': 'true' }, String(i + 1)), h('span', {}, h('b', {}, t + ' '), d))))
      : h('div', { class: 'part' }, h('div', { class: 'row nums' }, m.steps.map(([t], i) => btn(String(i + 1), 'chip' + (i === me.step ? ' on' : ''), () => go(i), { 'aria-label': `Step ${i + 1}: ${t}`, 'aria-pressed': String(i === me.step) }))),
        h('h2', {}, s[0]), h('p', {}, s[1]), h('p', { class: 'check' }, h('b', {}, '✓ Check '), s[2])));
  };
  body().then(v => {
    if (!figure.isConnected) return;
    v.canvas.setAttribute('role', 'img'); v.canvas.setAttribute('aria-label', `3D figure doing ${me.name}`);
    const frame = now => {
      const dt = before == null ? 0 : Math.min(60, now - before) / 1000; before = now;
      if (!me.paused) clock += dt * (me.slow ? .4 : 1);
      const at = moment(m, me.step, clock), s = solve(along(at.part.path, at.u)), still = at.part.path[0] === at.part.path[at.part.path.length - 1];
      heat += ((at.part.work || .35) - heat) * Math.min(1, dt * 6);
      if (shown !== String(at.step)) {
        shown = String(at.step);
        cue.textContent = { in: '↓ Breathe in', out: '↑ Breathe out', hold: 'Hold' }[at.part.breath] || 'Get ready';
        words.querySelectorAll('.whole li').forEach((li, i) => li.classList.toggle('on', i === at.step));
      }
      // Turn a still position slowly from side to side, so its shape is easy to see.
      const sway = me.step != null && still && !v.touched() ? Math.sin(clock * .9) * .45 : 0;
      return { body: s, gear: m.gear(s), heat, alpha: at.alpha, spin: at.part.spin, sway };
    };
    const pause = btn('Pause', 'quiet', () => { me.paused = !me.paused; pause.textContent = me.paused ? 'Play' : 'Pause'; });
    const slow = btn('Slow', 'quiet', () => { me.slow = !me.slow; slow.textContent = me.slow ? 'Normal speed' : 'Slow'; });
    pause.textContent = me.paused ? 'Play' : 'Pause'; slow.textContent = me.slow ? 'Normal speed' : 'Slow';
    tools.replaceChildren(pause, slow, btn('Best angle', 'quiet', () => v.glide(...m.view)));
    figure.replaceChildren(v.canvas, cue); v.show(x.main, x.also); v.play(stage(m), frame); v.look(...m.view);
  }).catch(() => { figure.textContent = '3D view is not available.'; });
  paint();
  return h('main', { class: 'guide lesson' }, head, figure, tools, tabs, words);
}

// Shrink a long name until it fits on one line.
function fitTitle() {
  const el = document.querySelector('.fit'); if (!el) return;
  for (let px = 28; px >= 17; px--) { el.style.fontSize = px + 'px'; if (el.scrollWidth <= el.clientWidth) break; }
}

function render() {
  if (!S.cfg) view = 'setup';
  if ((view === 'workout' || view === 'finish') && !S.draft) view = 'home';
  document.getElementById('app').replaceChildren({ setup, home, workout, info: infoScreen, lesson: lessonScreen, finish: finishScreen }[view]());
  fillSets(); fitTitle();
}

/* ---------- start ---------- */
render(); sync(); keepAwake();
addEventListener('online', sync);
document.addEventListener('visibilitychange', () => { if (!document.hidden) { sync(); keepAwake(); } });
navigator.storage?.persist?.();
if (navigator.serviceWorker) {
  // A new version takes over on the home screen, never in the middle of a workout.
  const updating = !!navigator.serviceWorker.controller;
  navigator.serviceWorker.addEventListener('controllerchange', () => { if (updating && view === 'home') location.reload(); });
  navigator.serviceWorker.register('sw.js', { updateViaCache: 'none' });
}
// Pinch zoom off. iPhones ignore the page setting alone.
for (const t of ['gesturestart', 'gesturechange']) document.addEventListener(t, e => e.preventDefault(), { passive: false });
document.addEventListener('touchmove', e => { if (e.touches.length > 1) e.preventDefault(); }, { passive: false });
// The keyboard can push the page up; put it back when it closes.
document.addEventListener('focusout', () => setTimeout(() => scrollTo(0, 0), 50));
addEventListener('resize', fitTitle);
