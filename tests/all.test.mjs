import test from 'node:test';
import assert from 'node:assert/strict';
import { makeGoogle } from './fake-google.mjs';
import * as L from '../logic.js';
import { MOVES, parts, moment, stage } from '../moves.js';
import { solve, along, sub, len, unit, dot } from '../rig.js';
const T0 = new Date(2026, 11, 28, 18, 0).getTime(), MIN = 60000;
function boot() { const g = makeGoogle(); g.ctx.createKey(); const key = g.props.APP_KEY; const call = b => JSON.parse(g.post({ key, ...b })); return { g, key, call }; }
function train(data, id, w = 40, reps) {
  const s = data.sessions.find(x => x.id === id), d = L.newDraft(s, data, [], T0);
  d.entries.forEach(e => e.sets.forEach((x, i) => { if (!e.item.bodyweight) x.w = w + i * 2.5; if (reps) x.r = reps; L.completeSet(d, e, i, T0 + 75 * MIN); }));
  return d;
}
test('rejects missing, wrong and non-text keys', () => {
  const { g } = boot();
  for (const key of [undefined, '', 'x', null, {}]) assert.equal(JSON.parse(g.post({ key, action: 'load' })).error, 'bad_key');
  assert.equal(JSON.parse(g.post('junk')).ok, false);
  assert.equal(JSON.parse(makeGoogle().post({ key: 'null', action: 'load' })).error, 'bad_key');
  assert.equal(g.writes.length, 0);
});
test('full workout lands in the right cells, formulas untouched', () => {
  const { g, call } = boot(); const data = call({ action: 'load' });
  const d = train(data, 'S01'); L.swapExercise(d.entries[6], data.sessions[0], data, []);
  const p = L.toPayload(d, L.minutesOf(d), '=HYPERLINK("x")');
  assert.deepEqual(call({ action: 'save', session: p }), { ok: true, id: 'S01' });
  const row = g.tabs['Workout log'][7];
  assert.deepEqual(row.slice(0, 20), ['S01','=B','Barbell Bench Press','Linear progression (LP)',1,4,'10 / 10 / 10 / 10','6 / 7 / 8 / 9',40,10,42.5,10,45,10,47.5,10,'','','6 / 7 / 8 / 9',2.5]);
  assert.deepEqual(row.slice(20, 22), ['=U', '=V']);
  assert.equal(g.tabs['Workout log'][13][2], 'Cable Row, Wide Elbows');
  assert.ok(g.writes.filter(w => w[0] === 'Workout log').every(w => ![1, 2, 21, 22].includes(w[2]) && w[1] >= 8 && w[1] <= 16));
  const s = g.tabs.Sessions[9]; assert.equal(s[3], 46384); assert.equal(s[6], 75); assert.equal(s[10], '=HYPERLINK("x")');
  assert.deepEqual(s.slice(7, 10), ['=F', '=F', '=F']);
  const after = call({ action: 'load' });
  assert.equal(after.sessions[0].date, '2026-12-28'); assert.equal(L.nextSession(after, []).id, 'S02'); assert.equal(after.history.length, 9);
});
test('saving twice changes nothing', () => {
  const { g, call } = boot(); const p = L.toPayload(train(call({ action: 'load' }), 'S03'), 60, '');
  call({ action: 'save', session: p }); const a = JSON.stringify(g.tabs); call({ action: 'save', session: p }); assert.equal(JSON.stringify(g.tabs), a);
});
test('bad data is refused before anything is written', () => {
  const { g, call } = boot(); const p = () => L.toPayload(train(call({ action: 'load' }), 'S01'), 60, '');
  for (const f of [x => { x.id = 'S99'; }, x => { x.date = '28/12/2026'; }, x => { x.entries[0].sets[0].w = -1; }, x => { x.entries[8].sets[0].r = 0; }, x => { x.entries[0].sets[0].w = '40'; }, x => { x.entries = []; }, x => { x.entries = Array(11).fill(x.entries[0]); }]) {
    const x = p(); f(x); assert.equal(call({ action: 'save', session: x }).ok, false);
  }
  assert.equal(g.writes.length, 0);
});
test('skipped and partly done exercises', () => {
  const { g, call } = boot(); const data = call({ action: 'load' }), d = L.newDraft(data.sessions[0], data, [], T0);
  d.entries[0].sets[0].w = 50; L.completeSet(d, d.entries[0], 0, T0 + MIN); d.entries[1].skipped = true;
  assert.equal(d.entries[0].sets[3].w, 50, 'weight carries forward');
  assert.equal(call({ action: 'save', session: L.toPayload(d, 5, '') }).ok, true);
  assert.deepEqual(g.tabs['Workout log'][7].slice(8, 12), [50, 10, '', '']); assert.equal(g.tabs['Workout log'][7][18], '6');
  assert.equal(g.tabs['Workout log'][8][22], 'Skipped'); assert.equal(g.tabs['Workout log'][8][19], '');
});
test('suggestions: same day, other day, unsent queue, deload', () => {
  const { call } = boot(); let data = call({ action: 'load' });
  const p = L.toPayload(train(data, 'S01'), 60, '');
  const bench = L.planFor(data, 'Day 1')[0], s5 = data.sessions[4];
  assert.deepEqual(L.suggest(bench, bench.name, s5, data, []).weights, [null, null, null, null]);
  const q = L.suggest(bench, bench.name, s5, data, [p]);
  assert.deepEqual(q.weights, [40, 42.5, 45, 47.5]); assert.match(q.hint, /every rep last time/);
  call({ action: 'save', session: p }); data = call({ action: 'load' });
  assert.deepEqual(L.suggest(bench, bench.name, s5, data, []), q);
  const missed = L.toPayload(train(data, 'S05', 40, 8), 60, ''); call({ action: 'save', session: missed }); data = call({ action: 'load' });
  assert.match(L.suggest(bench, bench.name, data.sessions[8], data, []).hint, /^Repeat/);
  assert.deepEqual(L.suggest(bench, bench.name, data.sessions[20], data, []).weights, [27.5, 30, 32.5, 32.5]);
  const lat4 = L.planFor(data, 'Day 4')[0]; assert.match(L.suggest(lat4, lat4.name, data.sessions[3], data, []).hint, /different day/);
  const legs = L.planFor(data, 'Day 1')[8]; assert.deepEqual(L.newDraft(data.sessions[0], { ...data, history: [] }, [], T0).entries[8].sets.map(x => x.w), [0,0,0,0]); assert.ok(legs.bodyweight);
});
import { GUIDE, LABELS } from '../guide.js';
import { REGIONS } from '../body.js';
import { version, stamped } from '../tools/stamp.mjs';
test('guides are complete, short and use real muscles', () => {
  // Every exercise and alternative in the Plan tab.
  const plan = 'Barbell Bench Press|Lat Pulldown|Incline Dumbbell Press|Cable Row|Cable Crossover|Hyperextension|T-Bar Row|Cable Row, Wide Elbows|Cable Lat Pullover|Lying Leg Raises|Barbell Squat|Leg Press|Leg Extension|Leg Curl|Calf Raises|Cable Lateral Raise|Forearm Wrist Curls|Dumbbell Hammer Curl|Dumbbell Shrugs|Cable Ab Crunch|Ab Crunch|Barbell Overhead Press|Dumbbell Curl|Barbell Curl|EZ Bar Skull Crusher|Incline Dumbbell Curl|Incline Cable Curl|Pole Tricep Pushdown|Dumbbell Lateral Raise|EZ Bar Preacher Curl|Cable Face Pull|Incline Barbell Press|Smith Incline Press|Decline Barbell Press|Neck Curls, Up and Down'.split('|');
  assert.deepEqual(Object.keys(GUIDE).sort(), plan.sort());
  for (const [name, x] of Object.entries(GUIDE)) {
    for (const m of [...x.main, ...x.also]) assert.ok(REGIONS.includes(m) && LABELS[m], `${name}: ${m}`);
    assert.ok(!x.main.some(m => x.also.includes(m)), name);
    assert.deepEqual([x.how.length, x.no.length, x.tip.length], [4, 3, 2], name);
    for (const t of [...x.how, ...x.no, ...x.tip]) assert.ok(t.length <= 66, `${name}: ${t}`);
    assert.ok(x.in && x.out);
  }
});
test('offline version matches the files (run node tools/stamp.mjs)', () => assert.equal(stamped(), version()));

/* ---------- tutorials ---------- */
const frames = (m, f) => parts(m).forEach((p, i) => { for (let u = 0; u <= 1.0001; u += .05) f(solve(along(p.path, u)), i, u, p); });
test('every exercise has a tutorial with matching steps', () => {
  assert.deepEqual(Object.keys(MOVES).sort(), Object.keys(GUIDE).sort());
  for (const [n, m] of Object.entries(MOVES)) {
    assert.equal(m.steps.length, parts(m).length, n); assert.ok(m.steps.every(s => s.length === 3 && s[1].length <= 105 && s[2].length <= 75), n);
    assert.ok(stage(m).points.flat().every(Number.isFinite), n);
  }
});
test('bodies stay within human limits and above the floor', () => {
  for (const [n, m] of Object.entries(MOVES)) frames(m, (s, i, u) => { for (const h of [s.R, s.L]) {
    const at = `${n} part ${i} at ${u.toFixed(2)}`;
    assert.ok(h.miss.arm < .012 && h.miss.leg < .012, at + ': cannot reach'); assert.ok(h.elbow <= 145 && h.knee <= 140, `${at}: bent too far ${h.elbow} ${h.knee}`);
    for (const k of ['E', 'G', 'K', 'A', 'ball']) assert.ok(h[k][1] > 0, `${at}: ${k} below the floor`);
    assert.ok(m.gear(s).flat(3).every(v => typeof v === 'string' || Number.isFinite(v)), at + ': equipment');
  } });
});
test('movement is smooth: no jumps inside a step or between steps', () => {
  for (const [n, m] of Object.entries(MOVES)) {
    let old = null; frames(m, (s, i, u, p) => {
      const now = [s.R.G, s.R.E, s.R.K, s.R.A, s.crown];
      if (old && old.spin === p.spin) now.forEach((q, k) => assert.ok(len(sub(q, old.now[k])) < .16, `${n} part ${i} at ${u.toFixed(2)} point ${k}`)); old = { now, spin: p.spin };
    });
  }
});
test('planted feet do not slide and the form rules hold', () => {
  const pose = (n, k) => solve(parts(MOVES[n])[{ a: 1, b: 2 }[k]].path[0]), near = (a, b, d, w) => assert.ok(Math.abs(a - b) <= d, `${w}: ${a} vs ${b}`);
  for (const n of ['Barbell Squat', 'T-Bar Row', 'Barbell Bench Press', 'Barbell Overhead Press', 'Barbell Curl', 'Cable Lat Pullover']) { const a = pose(n, 'a'), b = pose(n, 'b'); assert.ok(len(sub(a.R.A, b.R.A)) < .003, n); }
  for (const k of ['a', 'b']) { const s = pose('Barbell Squat', k); near(s.at([0, 1.455, -.118])[2], (s.R.A[2] + s.R.ball[2]) / 2, .06, 'squat bar over mid foot'); }
  const q = pose('Barbell Squat', 'b'); near(q.R.H[1], q.R.K[1], .05, 'thighs level'); assert.ok(q.R.K[0] > .2, 'knees out');
  for (const n of ['Barbell Bench Press', 'Incline Barbell Press', 'Decline Barbell Press', 'Smith Incline Press']) { const s = pose(n, 'b'); near(s.R.G[2], s.R.E[2], .12, n + ' forearm upright'); near(s.R.G[0], s.R.E[0], .13, n + ' forearm upright');
    const tuck = Math.acos(dot(unit(sub(s.R.E, s.R.S)), unit(sub(s.pelvis, s.chest)))) * 180 / Math.PI; assert.ok(tuck > 35 && tuck < 68, `${n} elbows ${tuck}`); }
  for (const n of ['Dumbbell Curl', 'Barbell Curl', 'Dumbbell Hammer Curl', 'Pole Tricep Pushdown', 'EZ Bar Skull Crusher', 'EZ Bar Preacher Curl']) assert.ok(len(sub(pose(n, 'a').R.E, pose(n, 'b').R.E)) < .05, n + ' elbow stays put');
  for (const n of ['Dumbbell Lateral Raise', 'Cable Lateral Raise']) near(pose(n, 'b').R.E[1], pose(n, 'b').R.S[1], .06, n + ' stops at shoulder height');
  const o = pose('Barbell Overhead Press', 'b'); near(o.R.G[2], o.crown[2], .06, 'bar over head');
  for (const n of ['Barbell Bench Press', 'Lat Pulldown', 'Cable Row', 'Cable Row, Wide Elbows', 'T-Bar Row']) assert.ok(pose(n, 'a').R.elbow < 15, n + ' starts with straight arms');
});
test('repeating one step shows only that step', () => {
  for (const m of Object.values(MOVES)) for (let i = 0; i < m.steps.length; i++) for (let t = 0; t < 12; t += .7) assert.equal(moment(m, i, t).step, i);
  const seen = new Set(); for (let t = 0; t < 14; t += .1) seen.add(moment(MOVES['Barbell Squat'], null, t).step); assert.deepEqual([...seen], [0, 1, 2, 3]);
});
