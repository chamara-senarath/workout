// How every exercise moves. Each one goes from pose a to pose b and back.
// view: best camera [turn, tilt]. t: seconds [going, holding, returning]. first: breath while going.
// gear(s): equipment for a solved pose s. steps: [title, what to do, how to check yourself],
// in the order set up, going, holding, returning.
import { add, sub, mul, mid, unit, tilt, apply, solve, along, BASE, armSpan } from './rig.js';

const RADIAN = Math.PI / 180;

/* ---------- helpers ---------- */
// A point on the straight torso, in torso coordinates, placed in the world.
const on = (p, pitch, v) => add([0, p[0], p[1]], apply(tilt(pitch), sub(v, [0, .95, 0])));
const rod = (a, b, r = .014, c = 'metal') => ['rod', a, b, r, c];
const box = (o, h, deg = 0, c = 'pad') => ['box', o, h, deg, c];
const FLOOR = ['floor', [0, .002, 0], 1.25];
const floorAt = z => ['floor', [0, .002, z], 1.35];
const cable = (a, b) => rod(a, b, .006, 'cable');
const post = (x, z, top, r = .025) => rod([x, 0, z], [x, top, z], r, 'frame');
const hands = s => mid(s.R.G, s.L.G);
function bar(s, half = .72, plate = .13) {
  const c = hands(s), d = unit(sub(s.R.G, s.L.G)), at = k => add(c, d, k), out = [rod(at(-half), at(half))];
  if (plate) for (const k of [-1, 1]) out.push(rod(at(k * (half - .13)), at(k * (half - .07)), plate, 'plate'), rod(at(k * (half - .06)), at(k * (half - .02)), plate * .75, 'plate'));
  return out;
}
const ez = s => bar(s, .5, .1);
// A dumbbell lies along the thumb-to-little-finger line of the hand.
const bell = (h, along) => { const d = unit(along), at = k => add(h.G, d, k); return [rod(at(-.13), at(.13), .013), rod(at(-.14), at(-.06), .048, 'plate'), rod(at(.06), at(.14), .048, 'plate')]; };
const bells = (s, along) => [...bell(s.R, along || s.R.thumb), ...bell(s.L, along || s.L.thumb)];
// A pad behind (or in front of) a tilted torso, between two heights on the body.
const pad = (p, pitch, from, to, z, w = .14) => box(on(p, pitch, [0, (from + to) / 2, z]), [w, (to - from) / 2, .035], pitch);
const legs = (y, ...zs) => zs.map(z => box([0, y / 2, z], [.03, y / 2, .03], 0, 'frame'));
const seat = (y, z, l = .17) => [box([0, y - .035, z], [.16, .035, l]), ...legs(y - .07, z)];

// Move the hand along its line from the shoulder until the elbow is almost straight.
function straight(pose, bend = 10) {
  let P = pose;
  for (let i = 0; i < 6; i++) { const s = solve(P).R; P = { ...P, hand: add(s.S, unit(sub(P.hand, s.S)), armSpan(bend)) }; }
  return P;
}
/* ---------- common starting shapes ---------- */
const STAND = { p: [.945, 0], foot: [.13, .085, -.012], toe: [.18, 0, 1], kp: [.15, 0, 1] };
const FLAT = { p: [.56, 0], pitch: -90, neck: 4, foot: [.25, .085, .4], toe: [.3, 0, 1], kp: [.35, 1, .5] };
const INC = { p: [.54, 0], pitch: -60, neck: 8, foot: [.25, .085, .42], toe: [.3, 0, 1], kp: [.3, 1, .4] };
const IN = [-1, 0, 0], OUT = [1, 0, 0];
const flatBench = [box([0, .405, -.49], [.14, .035, .56]), ...legs(.37, -.9, -.05), floorAt(-.3)];
const incBench = [pad(INC.p, -60, .92, 1.82, -.15), box([0, .385, .06], [.15, .035, .17]), ...legs(.35, .05), rod([0, .05, -.6], on(INC.p, -60, [0, 1.6, -.17]), .025, 'frame'), floorAt(-.2)];
const SEATED = { foot: [.17, .085, .42], toe: [.2, 0, 1], kp: [.2, 1, .8] };
const tower = (z, top = 2.05, x = 0) => [post(x, z, top), rod([x - .22, .02, z], [x + .22, .02, z], .025, 'frame')];

/* ---------- shapes used by more than one exercise ---------- */
const curl = (over, from = 10, to = 132) => ({ a: { ...STAND, a: 6, b: 7, e: from, ...over }, b: { ...STAND, a: 12, b: 7, e: to, ...over } });
const INC60 = { p: [.6, 0], pitch: -30, foot: [.2, .085, .44], toe: [.2, 0, 1], kp: [.3, 1, .6], neck: 6 };
const inc60Bench = [pad(INC60.p, -30, .95, 1.62, -.15), ...seat(.475, .06), floorAt(0)];
const incPress = (z = 0) => ({ a: straight({ ...INC, hand: [.36, 1.35, -.37 + z], ep: [1, -1, .4], thumb: IN }), b: { ...INC, hand: add(on(INC.p, -60, [.36, 1.36, .125]), [0, 0, z]), ep: [1, -1, .35], thumb: IN } });
const ROWP = [.48, 0], PULL = { ...SEATED, p: [.6, 0], foot: [.15, .085, .4] };
const wideRow = { foot: [.13, .33, .79], toe: [.1, 1, .45], kp: [.15, 1, .1] };

const S = (...x) => x;
export const MOVES = {
  'Barbell Bench Press': { view: [.72, .32], t: [2.2, .5, 1.2], first: 'in',
    a: straight({ ...FLAT, hand: [.36, 1.12, -.43], ep: [1, -1, .45], thumb: IN }), b: { ...FLAT, hand: on(FLAT.p, -90, [.35, 1.22, .125]), ep: [1, -1, 1.2], thumb: IN },
    gear: s => [...bar(s), ...flatBench],
    steps: S(['Set up', 'Eyes under the bar, feet flat, shoulder blades squeezed together. Arms straight above your shoulders.', 'Bar is above your shoulders, not your face.'], ['Lower', 'Bring the bar down slowly to the lower half of your chest.', 'Elbows tucked a little, not straight out to the sides.'], ['Touch', 'Touch your chest lightly and stay tight.', 'Wrists straight and right above your elbows.'], ['Push', 'Push up and slightly back until your arms are straight.', 'Hips stay on the bench.']) },
  'Incline Barbell Press': { view: [.75, .2], t: [2.2, .5, 1.2], first: 'in', ...incPress(), gear: s => [...bar(s), ...incBench],
    steps: S(['Set up', 'Sit back on a low slope, about 30°. Arms straight, bar above your shoulders.', 'Shoulder blades squeezed back into the bench.'], ['Lower', 'Bring the bar down slowly to your upper chest.', 'Bar comes down just below your collarbone.'], ['Touch', 'Touch lightly and stay tight.', 'Forearms point straight up.'], ['Push', 'Push straight up until your arms are straight.', 'Your back stays on the bench.']) },
  'Smith Incline Press': { view: [.75, .2], t: [2.2, .5, 1.2], first: 'in',
    a: { ...INC, hand: [.36, 1.345, -.29], ep: [1, -1, .4], thumb: IN }, b: { ...INC, hand: [.36, on(INC.p, -60, [0, 1.36, .125])[1], -.29], ep: [1, -1, .35], thumb: IN },
    gear: s => [...bar(s), post(.52, -.29, 1.9, .018), post(-.52, -.29, 1.9, .018), rod([-.52, 1.9, -.29], [.52, 1.9, -.29], .018, 'frame'), ...incBench],
    steps: S(['Set up', 'Place the bench so the bar comes down on your upper chest. Turn the bar to unlock it.', 'Test the position with an empty bar first.'], ['Lower', 'Lower the bar slowly to your upper chest.', 'Elbows are a little tucked, not straight out.'], ['Touch', 'Touch lightly and stay tight.', 'Forearms point straight up.'], ['Push', 'Push up along the rails until your arms are straight.', 'Shoulders stay down, away from your ears.']) },
  'Incline Dumbbell Press': { view: [.9, .2], t: [2.2, .5, 1.2], first: 'in',
    a: { ...INC, hand: [.17, 1.38, -.38], ep: [1, -.6, .4], thumb: IN }, b: { ...INC, hand: add(on(INC.p, -60, [.38, 1.36, .1]), [0, .02, 0]), ep: [1, -1, .35], thumb: IN },
    gear: s => [...bells(s, OUT), ...incBench],
    steps: S(['Set up', 'Sit back on a low slope with the dumbbells above your upper chest.', 'Palms face your feet.'], ['Lower', 'Lower both slowly to the sides of your chest.', 'Forearms stay upright all the way.'], ['Stretch', 'Pause when you feel a stretch across your chest.', 'It should never hurt in your shoulders.'], ['Push', 'Push up and slightly together.', 'Stop just before the dumbbells touch.']) },
  'Decline Barbell Press': { see: s => [-.62, .62].map(x => [x, s.R.G[1], s.R.G[2]]), view: [.8, .3], t: [2.2, .5, 1.2], first: 'in',
    ...(() => { const D = { p: [.66, 0], pitch: -108, neck: 6, h: 22, k: 105, hb: 8, toe: 'n' }; return { a: straight({ ...D, hand: [.36, 1.03, -.42], ep: [1, -1, .45], thumb: IN }), b: { ...D, hand: on(D.p, -108, [.35, 1.2, .122]), ep: [1, -1, 1.2], thumb: IN } }; })(),
    gear: s => { const p = [.66, 0], a = mid(s.R.A, s.L.A), k = mid(s.R.K, s.L.K), r = (c, y, z) => rod(add(c, [-.24, y, z]), add(c, [.24, y, z]), .045, 'pad'); return [...bar(s), pad(p, -108, .9, 1.82, -.15), r(k, -.1, -.03), r(a, .06, .1), rod([0, 0, k[2] - .03], [0, k[1] - .1, k[2] - .03], .03, 'frame'), box([0, .13, -.72], [.03, .13, .03], 0, 'frame'), floorAt(-.3)]; },
    steps: S(['Set up', 'Hook your legs in, then lie back. Arms straight, bar above your shoulders.', 'Legs are locked in before you take the weight.'], ['Lower', 'Bring the bar down slowly to your lower chest.', 'Bar goes to the bottom of your chest, never to your neck.'], ['Touch', 'Touch lightly and stay tight.', 'Forearms point straight up.'], ['Push', 'Push up until your arms are straight.', 'Shoulder blades stay squeezed together.']) },
  'Cable Crossover': { view: [.55, .12], t: [1.4, .8, 2.2], first: 'out',
    ...(() => { const C = { p: [.93, -.02], pitch: 12, foot: [.12, .085, .2], kp: [.1, 0, 1], L: { foot: [.12, .12, -.32], toe: [.1, -.35, 1] }, e: 22, r: 80, thumb: 'n' }; return { a: { ...C, a: 78, b: 72 }, b: { ...C, a: 66, b: -9 } }; })(),
    gear: s => [cable([1.05, 1.85, -.25], s.R.G), cable([-1.05, 1.85, -.25], s.L.G), post(1.05, -.25, 1.95), post(-1.05, -.25, 1.95), FLOOR],
    steps: S(['Set up', 'Stand in the middle with one foot forward. Arms wide, elbows slightly bent.', 'Hands are not behind your shoulders.'], ['Hug', 'Bring your hands together in front of you in a wide arc.', 'Your elbow bend never changes.'], ['Squeeze', 'Hold for a second and squeeze your chest.', 'Shoulders stay low.'], ['Open', 'Open your arms slowly until you feel a stretch.', 'Your body stays still.']) },
  'Lat Pulldown': { focus: 'top', view: [2.45, .1], t: [1.3, .7, 2.2], first: 'out',
    a: straight({ ...PULL, pitch: -6, shrug: .03, hand: [.4, 1.63, .1], ep: [1, -1, -.2], thumb: IN }), b: { ...PULL, pitch: -16, shrug: -.01, neck: 6, hand: [.4, 1.05, .09], ep: [.9, -1, -.35], thumb: IN },
    gear: s => [rod(add(s.L.G, [-.12, -.03, 0]), s.L.G), rod(s.L.G, s.R.G), rod(s.R.G, add(s.R.G, [.12, -.03, 0])), cable([0, 2.1, .16], hands(s)), ...seat(.475, .02), rod([-.26, .735, .27], [.26, .735, .27], .05, 'pad'), ...tower(.68, 2.1), rod([0, 2.1, .1], [0, 2.1, .68], .025, 'frame'), FLOOR],
    steps: S(['Set up', 'Thighs under the pad, hands wider than your shoulders, arms straight up.', 'You feel a stretch down your sides.'], ['Pull', 'Pull your elbows down until the bar reaches your upper chest.', 'Elbows go down, and the bar stays in front of your face.'], ['Squeeze', 'Hold for a moment with your chest up.', 'You lean back only a little.'], ['Release', 'Let the bar rise slowly until your arms are straight.', 'Go all the way up on every rep.']) },
  'Cable Row': { view: [1.95, .12], t: [1.2, .7, 2.0], first: 'out',
    a: straight({ ...wideRow, p: ROWP, pitch: 8, prot: .02, neck: -4, hand: [.05, .78, .66], ep: [.3, -1, -.3], thumb: [0, 1, 0] }), b: { ...wideRow, p: ROWP, pitch: -3, prot: -.02, hand: [.05, .64, .165], ep: [.25, -.3, -1], thumb: [0, 1, 0] },
    gear: s => [rod(s.L.G, s.R.G), cable([0, .62, 1.35], hands(s)), box([0, .325, -.02], [.17, .035, .24]), ...legs(.29, -.15, .15), box([0, .3, .86], [.24, .17, .02], -24, 'frame'), ...tower(1.4, 1.5), floorAt(.4)],
    steps: S(['Set up', 'Sit tall, knees slightly bent, arms straight in front.', 'Your back is flat, not rounded.'], ['Pull', 'Pull the handle to your belly button.', 'Elbows slide back close to your sides.'], ['Squeeze', 'Squeeze your shoulder blades together.', 'Shoulders stay down, chest up.'], ['Reach', 'Reach forward slowly until your arms are straight.', 'Only your arms and shoulder blades move much.']) },
  'Cable Row, Wide Elbows': { view: [2.3, .2], t: [1.2, .7, 2.0], first: 'out',
    a: straight({ ...wideRow, p: ROWP, pitch: 5, prot: .02, neck: -2, hand: [.36, .86, .6], ep: [1, .1, -.2], thumb: IN }), b: { ...wideRow, p: ROWP, pitch: -3, prot: -.025, hand: [.36, .79, .15], ep: [1, .12, -.9], thumb: IN },
    gear: s => [...bar(s, .48, 0), cable([0, .85, 1.35], hands(s)), box([0, .325, -.02], [.17, .035, .24]), ...legs(.29, -.15, .15), box([0, .3, .86], [.24, .17, .02], -24, 'frame'), ...tower(1.4, 1.5), floorAt(.4)],
    steps: S(['Set up', 'Hold a wide bar, sit tall, arms straight in front.', 'Your back is flat and your chest is up.'], ['Pull', 'Pull to your lower chest with your elbows high and wide.', 'Elbows point out to the sides, not down.'], ['Squeeze', 'Squeeze your upper back for a moment.', 'Shoulders stay away from your ears.'], ['Reach', 'Reach forward slowly until your arms are straight.', 'Your body does not rock.']) },
  'T-Bar Row': { view: [1.25, .12], t: [1.2, .6, 2.0], first: 'out',
    ...(() => { const T = { p: [.79, -.24], pitch: 52, neck: -28, foot: [.2, .085, -.06], toe: [.25, 0, 1], kp: [.25, 0, 1], thumb: [0, .3, 1] }; 
      // The handle moves on a circle around the end of the bar.
      const a = straight({ ...T, prot: .01, hand: [.05, .46, .12], ep: [.3, 0, -1] }), piv = [.05, .06, -1.25], far = Math.hypot(...sub(a.hand, piv));
      return { a, b: { ...T, prot: -.02, hand: add(piv, unit(sub([.05, .755, 0], piv)), far), ep: [.35, .3, -1] } }; })(),
    gear: s => { const h = hands(s), piv = [0, .06, -1.25], d = unit(sub(h, piv)), at = k => add(piv, d, k); return [rod(piv, at(1.85), .018), rod(s.L.G, s.R.G, .016), rod(at(1.66), at(1.74), .17, 'plate'), box(piv, [.08, .06, .08], 0, 'frame'), floorAt(-.1)]; },
    steps: S(['Set up', 'Bend your knees and push your hips back. Back flat, arms straight.', 'You could balance a stick along your back.'], ['Pull', 'Pull the bar towards your stomach.', 'Elbows go back, close to your body.'], ['Squeeze', 'Squeeze your shoulder blades together.', 'Your chest has not lifted.'], ['Lower', 'Lower slowly until your arms are straight.', 'Your back stays flat the whole time.']) },
  'Cable Lat Pullover': { view: [1.3, .1], t: [1.4, .7, 2.2], first: 'out',
    a: { ...STAND, p: [.92, -.1], pitch: 24, neck: -8, a: 150, b: 4, e: 12, thumb: IN }, b: { ...STAND, p: [.925, -.08], pitch: 18, neck: -8, a: 36, b: 4, e: 10, thumb: IN },
    gear: s => [...bar(s, .32, 0), cable([0, 2.1, .85], hands(s)), ...tower(.95, 2.1), rod([0, 2.1, .82], [0, 2.1, .95], .025, 'frame'), floorAt(.2)],
    steps: S(['Set up', 'Step back and lean forward a little. Arms almost straight, reaching up.', 'You feel a stretch below your armpits.'], ['Sweep', 'Sweep the bar down in an arc to your thighs.', 'Your elbows stay almost straight.'], ['Squeeze', 'Hold for a moment with the bar at your thighs.', 'Chest up, shoulders down.'], ['Rise', 'Let the bar rise slowly along the same arc.', 'Your body does not bob up and down.']) },
  'Hyperextension': { view: [1.35, .1], t: [2.2, .4, 1.5], first: 'in',
    ...(() => {
      const foot = [.1, .3, -.46], hip = [0, .3 + .828 * Math.SQRT1_2, -.46 + .828 * Math.SQRT1_2];
      const pose = (pitch, spine) => { const q = apply(tilt(pitch), [0, .03, 0]); return { p: [hip[1] + q[1], hip[2] + q[2]], pitch, spine, neck: spine ? 6 : 0, foot, toe: [.05, -.7, .7], kp: [0, -1, 1], handC: [-.07, 1.33, .155], ep: [.55, -1, .15], epC: true, thumb: [0, 1, 0] }; };
      return { a: pose(45, 0), b: pose(116, 10) };
    })(),
    gear: s => { const k = mid(s.R.K, s.L.K), h = mid(s.R.H, s.L.H), a = mid(s.R.A, s.L.A), up = [0, .707, .707], n = [0, -.707, .707]; return [box(add(add(h, up, -.13), n, .125), [.2, .1, .035], 45), rod(add(add(a, n, -.09), up, .06).map((v, i) => (i ? v : -.2)), add(add(a, n, -.09), up, .06).map((v, i) => (i ? v : .2)), .045, 'pad'), box(add(a, up, -.1), [.2, .012, .12], 45, 'frame'), rod([0, .02, -.75], add(add(k, n, .2), up, .3), .025, 'frame'), rod([0, .02, .45], add(add(h, up, -.16), n, .16), .025, 'frame'), rod([0, .02, -.75], [0, .02, .45], .025, 'frame'), floorAt(0)]; },
    steps: S(['Set up', 'Pad just below your hips, arms crossed, body in one straight line.', 'Your hips can bend freely over the pad.'], ['Lower', 'Bend at your hips and lower slowly.', 'Your back stays flat. The bend comes from your hips.'], ['Stretch', 'Pause when you feel a stretch behind your thighs.', 'You are not hanging loose.'], ['Rise', 'Squeeze your glutes and come up.', 'Stop when your body is straight. Do not bend back.']) },
  'Lying Leg Raises': { view: [1.15, .18], t: [1.4, .4, 2.6], first: 'out',
    ...(() => { const L = { p: [.12, 0], pitch: -90, neck: 6, hand: [.13, .035, .02], ep: [1, .1, 0], thumb: IN, k: 6, hb: 1, toe: 'n' }; return { a: { ...L, h: 8 }, b: { ...L, h: 86, spine: 3 } }; })(),
    gear: () => [box([0, .006, -.3], [.3, .006, .95]), floorAt(0)],
    steps: S(['Set up', 'Lie flat, hands under your hips, feet just above the floor.', 'Your lower back presses into the floor.'], ['Lift', 'Lift your legs until they point up.', 'Your legs stay together and almost straight.'], ['Hold', 'Stop at the top with your abs tight.', 'No swinging.'], ['Lower', 'Lower slowly and stop just above the floor.', 'If your back lifts off the floor, stop higher.']) },
  'Cable Ab Crunch': { view: [1.3, .1], t: [1.4, .8, 2.0], first: 'out',
    ...(() => { const K = { foot: [.11, .095, -.46], toe: [.05, -.15, -1], kp: [.1, -1, .6], ep: [.4, -1, .5], thumb: [0, 1, 0], handH: [.1, 1.64, .12] }; return { a: { ...K, p: [.5, -.06], pitch: 12, spine: 8, neck: 4 }, b: { ...K, p: [.49, -.09], pitch: 26, spine: 74, neck: 16 } }; })(),
    gear: s => [cable([0, 2.0, .5], add(hands(s), [0, .12, .05])), rod(add(hands(s), [0, .12, .05]), s.R.G, .012, 'cable'), rod(add(hands(s), [0, .12, .05]), s.L.G, .012, 'cable'), ...tower(.85, 2.0), rod([0, 2.0, .5], [0, 2.0, .85], .025, 'frame'), box([0, .006, -.2], [.3, .006, .4]), FLOOR],
    steps: S(['Set up', 'Kneel facing the cable, rope beside your head, back tall.', 'Hips are above your knees.'], ['Curl', 'Curl your ribs down towards your hips.', 'Your back rounds. Your hips stay still.'], ['Squeeze', 'Hold for one second and squeeze your abs.', 'Your arms have not pulled.'], ['Rise', 'Come up slowly until your back is tall again.', 'Keep some tension at the top.']) },
  'Ab Crunch': { view: [1.15, .18], t: [1.2, .6, 1.8], first: 'out',
    ...(() => { const L = { p: [.12, 0], pitch: -90, foot: [.12, .085, .5], kp: [.1, 1, .2], handH: [.105, 1.67, -.02], ep: [1, .1, .3], thumb: [0, 1, 0] }; return { a: { ...L, neck: 4 }, b: { ...L, spine: 30, neck: 10 } }; })(),
    gear: () => [box([0, .006, -.3], [.3, .006, .95]), floorAt(0)],
    steps: S(['Set up', 'Lie down, knees bent, feet flat, fingers lightly by your ears.', 'Your lower back touches the floor.'], ['Curl', 'Curl your shoulders off the floor.', 'Ribs move towards hips. Elbows stay wide.'], ['Squeeze', 'Hold for a moment and squeeze your abs.', 'Your lower back is still on the floor.'], ['Lower', 'Lower slowly, one part of your back at a time.', 'You are not pulling on your neck.']) },
  'Barbell Squat': { view: [1.05, .08], t: [2.4, .4, 1.5], first: 'in',
    ...(() => { const Q = { foot: [.2, .085, -.12], toe: [.42, 0, 1], kp: [.45, 0, 1], handC: [.38, 1.44, -.1], ep: [.3, -1, -.3], thumb: IN }; return { a: { ...Q, p: [.935, -.035], pitch: 8, neck: -5 }, b: { ...Q, p: [.5, -.35], pitch: 44, spine: 2, neck: -26 } }; })(),
    gear: s => { const c = s.at([0, 1.455, -.118]), o = k => add(c, [k, 0, 0]); return [rod(o(-.74), o(.74)), ...[-1, 1].flatMap(k => [rod(o(k * .59), o(k * .65), .15, 'plate'), rod(o(k * .66), o(k * .7), .11, 'plate')]), FLOOR]; },
    steps: S(['Set up', 'Bar on your upper back. Feet shoulder width, toes slightly out.', 'The bar is on muscle, not on your neck.'], ['Sit down', 'Push your hips back and bend your knees together.', 'Knees go out over your toes, heels stay down.'], ['Bottom', 'Stop when your thighs are about level.', 'Chest up, back flat, bar over the middle of your feet.'], ['Stand', 'Push through your whole foot and stand up.', 'Hips and chest rise at the same speed.']) },
  'Leg Press': { see: s => [[-.42, 0, 0], [.42, 0, 0]].map(o => add(add(mid(s.R.A, s.L.A), [0, .707, .707], .26), o)), view: [1.15, .12], t: [2.4, .4, 1.4], first: 'in',
    ...(() => {
      const P = { p: [.4, -.1], pitch: -48, neck: 8, toe: [.12, .72, -.69], kp: [.45, 1, -.6], hand: [.27, .36, .06], ep: [.6, .4, -1], thumb: [0, 0, 1] };
      const hip = on(P.p, -48, [0, .92, 0]), foot = d => [.17, hip[1] + d * .707, hip[2] + d * .707];
      return { a: { ...P, foot: foot(.82) }, b: { ...P, foot: foot(.53) } };
    })(),
    gear: s => { const a = mid(s.R.A, s.L.A), u = [0, .707, .707]; return [box(add(a, u, .105), [.3, .2, .02], -45, 'frame'), ...[-1, 1].map(k => rod(add(add(a, u, .26), [k * .34, 0, 0]), add(add(a, u, .26), [k * .42, 0, 0]), .12, 'plate')), rod(add(add(a, u, .26), [-.42, 0, 0]), add(add(a, u, .26), [.42, 0, 0]), .018), rod(add(a, u, .12), add(a, u, .26), .03, 'frame'), pad([.4, -.1], -48, .98, 1.8, -.15, .17), box([0, .235, -.02], [.17, .035, .15], -12), ...[-1, 1].map(k => rod([k * .36, .03, .1], [k * .36, 1.25, 1.32], .02, 'frame')), ...[-1, 1].map(k => rod([k * .27, .28, .06], [k * .27, .42, .06], .014)), floorAt(.2)]; },
    steps: S(['Set up', 'Feet shoulder width on the plate, back and hips flat on the pad.', 'Knees are straight but not locked.'], ['Lower', 'Bend your knees and lower the weight slowly.', 'Knees follow the direction of your toes.'], ['Bottom', 'Stop when your knees are bent about 90°.', 'Your hips have not curled off the pad.'], ['Push', 'Push through your whole foot.', 'Stop just before your knees lock.']) },
  'Leg Extension': { view: [1.15, .1], t: [1.3, .8, 2.2], first: 'out',
    ...(() => { const X = { p: [.64, 0], pitch: -10, hb: 2, toe: 'n', hand: [.25, .56, .06], ep: [.5, .2, -1], thumb: [0, 0, 1] }; return { a: { ...X, h: 80, k: 98 }, b: { ...X, h: 80, k: 6 } }; })(),
    gear: s => { const d = mid(s.R.A, s.L.A), k = mid(s.R.K, s.L.K), sh = unit(sub(d, k)), f = [0, sh[2], -sh[1]], c = add(add(k, sh, .36), f, .085); return [rod(add(c, [-.2, 0, 0]), add(c, [.2, 0, 0]), .045, 'pad'), rod(add(k, [.24, 0, 0]), add(c, [.24, 0, 0]), .018), rod(add(c, [.2, 0, 0]), add(c, [.24, 0, 0]), .018), box([0, .485, .14], [.17, .035, .22]), pad([.64, 0], -10, .98, 1.5, -.15), ...legs(.45, .0, .25), ...[-1, 1].map(j => rod([j * .25, .46, .06], [j * .25, .6, .06], .014)), FLOOR]; },
    steps: S(['Set up', 'Knees level with the machine’s hinge, pad just above your feet.', 'Your back and hips touch the seat.'], ['Lift', 'Straighten your legs smoothly.', 'No kicking. Speed stays even.'], ['Squeeze', 'Hold for one second at the top.', 'The front of your thighs feels hard.'], ['Lower', 'Lower slowly until your knees are bent again.', 'The weight stack does not slam.']) },
  'Leg Curl': { view: [1.15, .18], t: [1.3, .7, 2.4], first: 'out',
    ...(() => { const X = { p: [.62, 0], pitch: 90, neck: -14, h: 0, hb: 1, toe: 'n', hand: [.2, .42, .62], ep: [1, 0, -.3], thumb: [0, 0, 1] }; return { a: { ...X, k: 6 }, b: { ...X, k: 118 } }; })(),
    gear: s => { const d = mid(s.R.A, s.L.A), k = mid(s.R.K, s.L.K), sh = unit(sub(d, k)), f = [0, -sh[2], sh[1]], c = add(add(k, sh, .37), f, .08); return [rod(add(c, [-.2, 0, 0]), add(c, [.2, 0, 0]), .045, 'pad'), rod(add(k, [.24, 0, 0]), add(c, [.24, 0, 0]), .018), rod(add(c, [.2, 0, 0]), add(c, [.24, 0, 0]), .018), box([0, .465, .14], [.17, .035, .52]), ...legs(.43, -.25, .5), ...[-1, 1].map(j => rod([j * .2, .36, .62], [j * .2, .44, .62], .014)), floorAt(.1)]; },
    steps: S(['Set up', 'Lie face down, knees just past the edge, pad above your heels.', 'Knees line up with the machine’s hinge.'], ['Curl', 'Bend your knees and bring your heels towards you.', 'Your hips stay pressed down.'], ['Squeeze', 'Hold for a moment at the top.', 'The back of your thighs feels hard.'], ['Lower', 'Straighten your legs slowly, about 3 seconds.', 'Go nearly straight on every rep.']) },
  'Calf Raises': { focus: 'legs', view: [1.2, .08], t: [1.2, 1.0, 2.2], first: 'out',
    ...(() => {
      const edge = [.1, .17, .1], pose = deg => { const q = apply(tilt(-deg), [0, .065, -.122]), foot = add(edge, [0, q[1], q[2]]); return { foot: [.1, foot[1], foot[2]], toe: [0, Math.sin(deg * RADIAN), Math.cos(deg * RADIAN)], p: [foot[1] + .86, foot[2] + .012], kp: [.05, 0, 1], hand: [.25, 1.3, .34], ep: [.6, -1, -.2], thumb: IN }; };
      return { a: pose(18), b: pose(-38) };
    })(),
    gear: s => [box([0, .085, .19], [.28, .085, .13], 0, 'frame'), ...[-1, 1].map(k => rod(s.at([k * .13, 1.495, -.09]), s.at([k * .13, 1.485, .1]), .04, 'pad')), rod(s.at([-.3, 1.52, -.13]), s.at([.3, 1.52, -.13]), .02), ...[-1, 1].map(k => rod(s.at([k * .13, 1.5, -.1]), s.at([k * .13, 1.52, -.13]), .018)), rod([-.35, 1.3, .34], [.35, 1.3, .34], .016, 'frame'), post(.35, .34, 1.3, .018), post(-.35, .34, 1.3, .018), FLOOR],
    steps: S(['Set up', 'Balls of your feet on the edge, heels hanging low.', 'You feel a stretch in your calves.'], ['Rise', 'Push up onto your toes as high as you can.', 'Knees stay straight and still.'], ['Hold', 'Hold at the top for one second.', 'Your weight is over your big toes.'], ['Lower', 'Lower your heels slowly below the edge.', 'No bouncing at the bottom.']) },
  'Barbell Overhead Press': { focus: 'top', view: [.75, .08], t: [1.4, .5, 2.0], first: 'out',
    ...(() => { const B = { ...STAND, foot: [.15, .085, -.012] }; return { a: { ...B, hand: [.285, 1.415, .165], ep: [.4, -1, .5], thumb: IN, neck: -8 }, via: { ...B, pitch: -4, hand: [.275, 1.72, .135], ep: [.8, -.8, .4], thumb: IN, neck: -8, shrug: .01 }, b: straight({ ...B, hand: [.28, 2.03, -.0], ep: [1, -.3, .3], thumb: IN, neck: 4, shrug: .03 }) }; })(),
    gear: s => [...bar(s), FLOOR],
    steps: S(['Set up', 'Bar at your collarbone, hands just outside your shoulders. Belly and glutes tight.', 'Elbows are slightly in front of the bar.'], ['Push', 'Push straight up, moving your head back a little.', 'The bar passes close to your face.'], ['Top', 'Finish with the bar over the middle of your head.', 'Arms straight, ribs down, no big lean.'], ['Lower', 'Bring the bar back down slowly to your collarbone.', 'Your knees never bend to help.']) },
  'Cable Lateral Raise': { focus: 'top', view: [.35, .06], t: [1.3, .5, 2.2], first: 'out',
    ...(() => { const C = { ...STAND, thumb: 'n', L: { hand: [.58, 1.12, .12], ep: [.2, -1, -.4], thumb: [0, 1, 0] } }; return { a: { ...C, a: 16, b: -12, e: 14, r: 0 }, b: { ...C, a: 14, b: 84, e: 14, r: 0, L: { ...C.L } } }; })(),
    gear: s => [cable([-.6, .12, .2], s.R.G), rod(add(s.R.G, s.R.thumb, .06), add(s.R.G, s.R.thumb, -.06), .014), ...tower(.22, 1.95, -.6), FLOOR],
    steps: S(['Set up', 'Stand side-on to a low cable. Hold the handle in the far hand.', 'The cable crosses in front of your legs.'], ['Lift', 'Lift your arm out to the side.', 'Your elbow leads and stays slightly bent.'], ['Hold', 'Stop at shoulder height for a moment.', 'Your shoulder has not moved up to your ear.'], ['Lower', 'Lower slowly across your body.', 'You stand still, no leaning. Then swap sides.']) },
  'Dumbbell Lateral Raise': { focus: 'top', view: [.35, .06], t: [1.3, .5, 2.2], first: 'out',
    a: { ...STAND, a: 8, b: 13, e: 12 }, b: { ...STAND, a: 16, b: 84, e: 14 }, gear: s => [...bells(s), FLOOR],
    steps: S(['Set up', 'Stand tall, dumbbells at your sides, elbows slightly bent.', 'Palms face your body.'], ['Lift', 'Lift both arms out to the sides.', 'Your elbows lead, not your hands.'], ['Hold', 'Stop at shoulder height for a moment.', 'Shoulders stay away from your ears.'], ['Lower', 'Lower slowly.', 'No swinging into the next rep.']) },
  'Cable Face Pull': { focus: 'top', view: [2.2, .15], t: [1.3, .8, 2.0], first: 'out',
    a: { ...STAND, foot: [.13, .085, -.03], pitch: -2, prot: .02, hand: [.05, 1.5, .58], ep: [1, -.5, 0], thumb: [0, 0, -1] }, b: { ...STAND, foot: [.13, .085, -.03], pitch: -5, prot: -.02, hand: [.2, 1.63, .13], ep: [1, .15, -.55], thumb: [0, .4, -1] },
    gear: s => { const c = add(hands(s), [0, 0, .14]), k = [0, c[1], Math.max(c[2], .3)]; return [cable([0, 1.6, 1.25], k), rod(k, s.R.G, .012, 'cable'), rod(k, s.L.G, .012, 'cable'), ...tower(1.3, 2.0), floorAt(.4)]; },
    steps: S(['Set up', 'Cable at face height. Step back with your arms straight.', 'Thumbs point back towards you.'], ['Pull', 'Pull the rope towards your face with your elbows high.', 'Elbows stay level with your shoulders.'], ['Squeeze', 'Pull the ends of the rope apart and hold.', 'Your hands are beside your ears.'], ['Return', 'Straighten your arms slowly.', 'You are not leaning back.']) },
  'Dumbbell Shrugs': { focus: 'top', view: [.6, .06], t: [1.0, 1.0, 1.8], first: 'out',
    a: { ...STAND, a: 2, b: 14, e: 3, shrug: -.012 }, b: { ...STAND, a: 2, b: 14, e: 3, shrug: .062 }, gear: s => [...bells(s), FLOOR],
    steps: S(['Set up', 'Stand tall with the dumbbells at your sides.', 'Your arms hang loose, like ropes.'], ['Lift', 'Lift your shoulders straight up to your ears.', 'Straight up, no rolling.'], ['Hold', 'Hold for one second.', 'Your elbows are still straight.'], ['Lower', 'Lower slowly until you feel a stretch.', 'Your head stays in line, not forward.']) },
  'Dumbbell Hammer Curl': { focus: 'top', view: [.85, .08], t: [1.2, .5, 2.2], first: 'out', ...curl({ b: 9 }), gear: s => [...bells(s), FLOOR],
    steps: S(['Set up', 'Stand tall, dumbbells at your sides, palms facing each other.', 'Elbows are beside your ribs.'], ['Curl', 'Lift the dumbbells without turning your hands.', 'Thumbs point up all the way.'], ['Squeeze', 'Hold for a moment at the top.', 'Your elbows are still by your sides.'], ['Lower', 'Lower slowly until your arms are straight.', 'Your body does not swing.']) },
  'Dumbbell Curl': { focus: 'top', view: [.75, .08], t: [1.2, .5, 2.2], first: 'out', ...curl({ thumb: OUT, b: 9 }), gear: s => [...bells(s, OUT), FLOOR],
    steps: S(['Set up', 'Stand tall, dumbbells at your sides, palms facing forward.', 'Elbows are beside your ribs.'], ['Curl', 'Curl both dumbbells up towards your shoulders.', 'Only your forearms move.'], ['Squeeze', 'Hold for a moment and squeeze.', 'Your elbows have not moved far forward.'], ['Lower', 'Lower slowly until your arms are straight.', 'Go all the way down.']) },
  'Barbell Curl': { focus: 'top', view: [.85, .08], t: [1.2, .5, 2.2], first: 'out', ...curl({ thumb: OUT, b: 5 }, 14), gear: s => [...bar(s, .62, .11), FLOOR],
    steps: S(['Set up', 'Stand tall, hands shoulder width, palms forward.', 'Elbows are beside your ribs.'], ['Curl', 'Curl the bar up in an arc.', 'Your body stays upright, no leaning back.'], ['Squeeze', 'Hold for a moment and squeeze.', 'Wrists stay straight.'], ['Lower', 'Lower slowly until your arms are straight.', 'Take about 2 seconds.']) },
  'Incline Dumbbell Curl': { view: [1.1, .1], t: [1.2, .5, 2.4], first: 'out',
    a: { ...INC60, a: -30, b: 14, e: 6, thumb: OUT }, b: { ...INC60, a: -26, b: 14, e: 128, thumb: OUT }, gear: s => [...bells(s, OUT), ...inc60Bench],
    steps: S(['Set up', 'Sit back on a steep bench, about 60°. Let your arms hang straight down.', 'Head and back touch the bench.'], ['Curl', 'Curl up, keeping your elbows back.', 'Your upper arms keep pointing at the floor.'], ['Squeeze', 'Hold for a moment and squeeze.', 'Shoulders stay on the bench.'], ['Lower', 'Lower slowly to a full stretch.', 'Arms go completely straight.']) },
  'Incline Cable Curl': { view: [1.1, .1], t: [1.2, .5, 2.4], first: 'out',
    a: { ...INC60, a: -40, b: 14, e: 8, thumb: OUT }, b: { ...INC60, a: -32, b: 14, e: 128, thumb: OUT },
    gear: s => [cable([.42, .12, -.95], s.R.G), cable([-.42, .12, -.95], s.L.G), ...[s.R, s.L].map(h => rod(add(h.G, [-.06, 0, 0]), add(h.G, [.06, 0, 0]))), post(.42, -1, 1.7), post(-.42, -1, 1.7), ...inc60Bench],
    steps: S(['Set up', 'Bench in front of two low cables. Arms hang slightly behind you.', 'You feel a light stretch in your biceps.'], ['Curl', 'Curl up without moving your elbows forward.', 'Your upper arms stay still.'], ['Squeeze', 'Hold for a moment and squeeze.', 'Your back stays on the bench.'], ['Lower', 'Lower slowly to a full stretch.', 'Do not let the cable pull you fast.']) },
  'EZ Bar Preacher Curl': { focus: 'top', view: [.8, .12], t: [1.2, .5, 2.6], first: 'out',
    ...(() => { const X = { ...SEATED, foot: [.3, .085, .3], kp: [.8, 1, .5], p: [.6, 0], pitch: 14, neck: 4, a: 62, b: 2, thumb: OUT }; return { a: { ...X, e: 14 }, b: { ...X, e: 122 } }; })(),
    gear: s => { const e = mid(s.R.E, s.L.E), u = unit(sub(e, mid(s.R.S, s.L.S))), n = [0, -u[2], u[1]], down = n[1] < 0 ? n : mul(n, -1), c = add(add(e, u, -.07), down, .085), deg = Math.atan2(-u[1], u[2]) / RADIAN; return [...ez(s), box(c, [.26, .035, .17], deg), rod([0, .02, c[2] + .02], c, .03, 'frame'), rod([0, .02, 0], [0, .02, c[2] + .02], .025, 'frame'), ...seat(.475, 0), FLOOR]; },
    steps: S(['Set up', 'Armpits at the top of the pad, backs of your arms flat on it.', 'Your arms are almost straight, not locked.'], ['Curl', 'Curl the bar up towards your shoulders.', 'Your upper arms stay on the pad.'], ['Squeeze', 'Hold for a moment and squeeze.', 'You are still sitting down.'], ['Lower', 'Lower very slowly until your arms are almost straight.', 'Extra care at the bottom. Never drop.']) },
  'EZ Bar Skull Crusher': { view: [1.0, .2], t: [2.0, .4, 1.3], first: 'in',
    a: { ...FLAT, a: 98, b: 0, e: 4, thumb: IN }, b: { ...FLAT, a: 96, b: 0, e: 112, thumb: IN }, gear: s => [...ez(s), ...flatBench],
    steps: S(['Set up', 'Lie down with the bar above your shoulders, arms straight.', 'Hands are about shoulder width.'], ['Lower', 'Bend only your elbows and lower the bar to your forehead.', 'Elbows point up and do not spread.'], ['Stretch', 'Stop just above your forehead.', 'Your upper arms have not moved.'], ['Straighten', 'Straighten your arms.', 'The bar moves in an arc, not a press.']) },
  'Pole Tricep Pushdown': { focus: 'top', view: [1.0, .1], t: [1.1, .8, 2.0], first: 'out',
    a: { ...STAND, pitch: 8, p: [.94, -.04], a: 14, b: 2, e: 98, thumb: IN }, b: { ...STAND, pitch: 8, p: [.94, -.04], a: 12, b: 2, e: 4, thumb: IN },
    gear: s => [...bar(s, .28, 0), cable([0, 2.05, .4], hands(s)), ...tower(.7, 2.05), rod([0, 2.05, .4], [0, 2.05, .7], .025, 'frame'), floorAt(.15)],
    steps: S(['Set up', 'Stand close to the cable, elbows by your sides, forearms level.', 'You lean forward only a little.'], ['Push', 'Push the bar down until your arms are straight.', 'Your elbows stay in one place.'], ['Squeeze', 'Hold for one second.', 'Wrists stay straight.'], ['Rise', 'Let the bar rise until your forearms are level.', 'Your elbows do not drift forward.']) },
  'Forearm Wrist Curls': { focus: 'top', view: [1.1, .16], t: [1.0, .7, 1.8], first: 'out',
    ...(() => { const X = { p: [.56, -.05], pitch: 34, spine: 10, neck: -12, foot: [.15, .085, .36], toe: [.1, 0, 1], kp: [.12, 1, .6], hand: [.145, .64, .47], ep: [.4, -.2, -1], thumb: OUT }; return { a: { ...X, wr: -48 }, b: { ...X, wr: 52 } }; })(),
    gear: s => [...bar(s, .42, .09), box([0, .4, -.12], [.18, .035, .24]), ...legs(.365, -.22, .0), FLOOR],
    steps: S(['Set up', 'Forearms on your thighs, palms up, hands past your knees.', 'Only your hands hang free.'], ['Curl', 'Curl your wrists up as far as you can.', 'Your forearms stay on your thighs.'], ['Squeeze', 'Hold for a moment at the top.', 'You feel it inside your forearms.'], ['Lower', 'Lower your hands slowly.', 'Small, smooth movement.']) },
  'Neck Curls, Up and Down': { focus: 'neck', view: [1.2, .16], first: 'out',
    ...(() => { const U = { ...FLAT, hand: [.1, .69, -.12], ep: [1, -.2, 0], thumb: [0, 0, -1] }, D = { p: [.555, .0], pitch: 90, h: 0, hb: 2, k: 8, toe: 'n', hand: [.24, .3, .42], ep: [1, .2, 0], thumb: [0, 0, 1] }; return { a: { ...U, neck: -14 }, b: { ...U, neck: 42 }, c: { ...D, neck: 34 }, d: { ...D, neck: -4 } }; })(),
    gear: s => s.P.pitch < 0 ? [box([0, .405, -.23], [.14, .035, .29]), ...legs(.37, -.42, -.02), floorAt(-.2)] : [box([0, .405, -.02], [.14, .035, .5]), ...legs(.37, -.35, .3), floorAt(0)],
    phases: [['a', 'a', 0, null], ['a', 'b', 1.8, 'out'], ['b', 'a', 2.4, 'in'], ['c', 'd', 1.8, 'out', true], ['d', 'c', 2.4, 'in', true]],
    steps: S(['Set up', 'Lie face up with your head just off the end of the bench.', 'Your shoulders are supported. Use no weight at first.'], ['Chin to chest', 'Bring your chin slowly to your chest.', 'Only your head moves.'], ['Lower back', 'Lower your head slowly until it is level.', 'Do not let it fall back.'], ['Face down: lift', 'Turn over. Lift your head until it is level.', 'Stop in line with your back.'], ['Face down: lower', 'Lower your head slowly.', 'Stop at once if you feel pain or dizziness.']) },
};

/* ---------- timing ---------- */
// spin: the body lies the other way round. The parts of a rep: [poses to pass through, seconds, breath, work]. Part 0 is the set-up.
export function parts(raw) {
  const m = { ...raw }; for (const k of ['a', 'b', 'c', 'd', 'via']) if (raw[k]) m[k] = { ...BASE, ...raw[k] };
  if (m.phases) return m.phases.map(([a, b, s, breath, spin = false]) => ({ spin, path: [m[a], m[b]], secs: s || 3, breath, work: breath === 'out' ? 1 : .5 }));
  const go = m.via ? [m.a, m.via, m.b] : [m.a, m.b], back = m.first === 'in' ? 'out' : 'in';
  return [{ path: [m.a, m.a], secs: 3, breath: null, work: 0 }, { path: go, secs: m.t[0], breath: m.first, work: m.first === 'out' ? 1 : .5 },
    { path: [m.b, m.b], secs: m.t[1], breath: 'hold', work: 1 }, { path: go.slice().reverse(), secs: m.t[2], breath: back, work: back === 'out' ? 1 : .5 }];
}
// Where the figure is at a given time. step is null for the full movement, or a part number to repeat.
export function moment(m, step, time) {
  const list = parts(m), at = (i, u) => ({ step: i, u, part: list[i] });
  if (step != null) {
    const p = list[step], still = p.path[0] === p.path[p.path.length - 1], pause = still ? 0 : .7, fade = still ? 0 : .22, all = p.secs + pause + fade * 2, t = time % all;
    const alpha = still ? 1 : Math.min(1, t / fade, (all - t) / fade);
    return { ...at(step, Math.min(1, Math.max(0, (t - fade) / p.secs))), alpha: Math.max(0, alpha) };
  }
  const intro = 1.6; if (time < intro) return { ...at(0, 0), alpha: 1 };
  const rep = list.slice(1), rest = .35, all = rep.reduce((s, p) => s + p.secs, 0) + rest; let t = (time - intro) % all;
  for (let i = 0; i < rep.length; i++) { if (t < rep[i].secs) return { ...at(i + 1, t / rep[i].secs), alpha: 1 }; t -= rep[i].secs; }
  return { ...at(rep.length, 1), alpha: 1 };
}
// What the camera must keep in view: the whole body through the whole movement.
export function stage(m) {
  const points = [], lo = [9, 9, 9], hi = [-9, -9, -9];
  for (const p of parts(m)) for (const u of [0, .5, 1]) {
    const s = solve(along(p.path, u)), keep = (q, r) => { for (const i of [0, 1, 2]) { lo[i] = Math.min(lo[i], q[i] - r); hi[i] = Math.max(hi[i], q[i] + r); } points.push(add(q, [r, r, 0]), add(q, [-r, -r, 0]), add(q, [0, 0, r]), add(q, [0, 0, -r])); };
    const see = (q, r) => keep(p.spin ? [-q[0], q[1], -q[2]] : q, r);
    const f = m.focus || 'body', legs = f === 'body' || f === 'legs', arms = f !== 'legs';
    if (f !== 'legs') see(s.crown, .08);
    if (f === 'body' || f === 'top') see(s.pelvis, .15);
    if (f === 'neck') see(s.chest, .22);
    for (const h of [s.R, s.L]) { if (arms) { see(h.S, .08); see(h.E, .06); if (f !== 'neck') see(h.G, .13); } if (f !== 'neck') see(h.K, .07); if (legs) { see(h.ball, .07); see(h.A, .08); } }
    for (const q of m.see ? m.see(s) : []) see(q, .1);
  }
  return { cam: mid(lo, hi), points };
}
