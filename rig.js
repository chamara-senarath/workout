// The skeleton. Turns a pose (a few numbers) into joint positions and bone matrices.
// Units are metres. The body stands at the origin: x is its left/right, y is up, z is forward.
// Poses describe the +x side; the other side mirrors it unless pose.L says otherwise.
export const add = (a, b, k = 1) => [a[0] + b[0] * k, a[1] + b[1] * k, a[2] + b[2] * k];
export const sub = (a, b) => add(a, b, -1);
export const mul = (a, k) => [a[0] * k, a[1] * k, a[2] * k];
export const dot = (a, b) => a[0] * b[0] + a[1] * b[1] + a[2] * b[2];
export const cross = (a, b) => [a[1] * b[2] - a[2] * b[1], a[2] * b[0] - a[0] * b[2], a[0] * b[1] - a[1] * b[0]];
export const len = a => Math.hypot(...a);
export const unit = a => mul(a, 1 / (len(a) || 1));
export const mid = (a, b, t = .5) => a.map((v, i) => v + (b[i] - v) * t);
export const RAD = Math.PI / 180;
const clamp = (x, a, b) => Math.min(b, Math.max(a, x));
const smooth = (a, b, x) => { const t = clamp((x - a) / (b - a), 0, 1); return t * t * (3 - 2 * t); };
// Matrices are three column vectors.
export const apply = (M, v) => [0, 1, 2].map(i => M[0][i] * v[0] + M[1][i] * v[1] + M[2][i] * v[2]);
const times = (A, B) => B.map(c => apply(A, c));
export const tilt = deg => { const c = Math.cos(deg * RAD), s = Math.sin(deg * RAD); return [[1, 0, 0], [0, c, s], [0, -s, c]]; };
const basis = (axis, ref) => { const y = unit(axis), x = unit(cross(y, ref)); return [x, y, cross(x, y)]; };
const between = (fromAxis, fromRef, toAxis, toRef) => {
  const F = basis(fromAxis, fromRef), T = basis(toAxis, toRef);
  return [0, 1, 2].map(i => [0, 1, 2].map(r => T[0][r] * F[0][i] + T[1][r] * F[1][i] + T[2][r] * F[2][i]));
};
const flip = v => [-v[0], v[1], v[2]];

// Joints of the standing figure in body.bin.
export const J = {
  pelvis: [0, .95, 0], spine: [0, 1.03, -.01], chest: [0, 1.17, -.01], neck: [0, 1.5, -.012], crown: [0, 1.79, 0],
  shoulder: [.195, 1.405, -.005], elbow: [.283, 1.139, -.012], wrist: [.342, .888, .03], grip: [.357, .826, .042],
  hip: [.092, .92, 0], knee: [.11, .51, 0], ankle: [.115, .085, -.012], ball: [.12, .02, .11],
};
export const BONES = ['pelvis', 'spine', 'chest', 'head', 'clavR', 'armR', 'foreR', 'handR', 'thighR', 'shinR', 'footR', 'clavL', 'armL', 'foreL', 'handL', 'thighL', 'shinL', 'footL'];
const UP = len(sub(J.elbow, J.shoulder)), FORE = len(sub(J.wrist, J.elbow)), PALM = len(sub(J.grip, J.wrist)), THIGH = len(sub(J.knee, J.hip)), SHIN = len(sub(J.ankle, J.knee));
export const armSpan = bend => Math.sqrt(UP * UP + (FORE + PALM) ** 2 + 2 * UP * (FORE + PALM) * Math.cos(bend * RAD));
export const REACH = { arm: UP + FORE + PALM, leg: THIGH + SHIN };

// Two bones reaching for a target, bending towards the pole.
function reach(root, target, a, b, pole) {
  const d = sub(target, root), want = len(d), dist = clamp(want, Math.abs(a - b) + .001, a + b - .0005), dir = unit(d);
  let p = sub(pole, mul(dir, dot(pole, dir))); p = unit(p);
  const along = (a * a - b * b + dist * dist) / (2 * dist), h = Math.sqrt(Math.max(0, a * a - along * along));
  const joint = add(add(root, dir, along), p, h);
  return { joint, end: add(root, dir, dist), miss: Math.abs(want - dist), bend: p };
}

export const BASE = { p: [.95, 0], pitch: 0, spine: 0, neck: 0, shrug: 0, prot: 0, foot: [.115, .085, -.012], kp: [.1, 0, 1], toe: [.12, 0, 1], a: 0, b: 12, e: 8, r: 0, thumb: 'n', ep: [.5, -1, -.5], wr: null };

function arm(P, chest) {
  const elevate = d => smooth(60, 170, Math.acos(clamp(-dot(unit(d), chest.M[1]), -1, 1)) / RAD);
  const at = up => chest.at([J.shoulder[0] - .018 * up, J.shoulder[1] + P.shrug + .05 * up, J.shoulder[2] + P.prot]);
  const target = P.handC ? chest.at(P.handC) : P.handH ? chest.head(P.handH) : P.hand;
  const ep = P.epC ? apply(chest.M, P.ep) : P.ep;
  let S, E, W, G, bend, miss = 0;
  if (target) {
    S = at(elevate(sub(target, at(0))));
    if (P.wr == null) {
      const r = reach(S, target, UP, FORE + PALM, ep); E = r.joint; G = r.end; bend = r.bend; miss = r.miss;
      W = add(E, unit(sub(G, E)), FORE);
    } else {
      const r = reach(S, target, UP, FORE, ep); E = r.joint; W = r.end; bend = r.bend; miss = r.miss;
      G = add(W, apply(tilt(-P.wr), unit(sub(W, E))), PALM);
    }
  } else {
    // a: raise forward, b: raise sideways, e: elbow bend, r: turn the bend inwards.
    const a = P.a * RAD, b = P.b * RAD, r = P.r * RAD, e = P.e * RAD;
    const d = [Math.sin(b), -Math.cos(b) * Math.cos(a), Math.cos(b) * Math.sin(a)];
    const f0 = [0, Math.sin(a), Math.cos(a)], f1 = [-Math.cos(b), -Math.sin(b) * Math.cos(a), Math.sin(b) * Math.sin(a)];
    const f = add(mul(f0, Math.cos(r)), f1, Math.sin(r)), D = apply(chest.M, d), F = apply(chest.M, f);
    S = at(elevate(D)); E = add(S, D, UP);
    const fd = add(mul(D, Math.cos(e)), F, Math.sin(e));
    W = add(E, fd, FORE); G = add(W, fd, PALM); bend = mul(F, -1);
  }
  const u = unit(sub(E, S)), f = unit(sub(W, E)), h = unit(sub(G, W));
  let front = sub(f, mul(u, dot(f, u))); front = len(front) > .02 ? unit(front) : mul(bend, -1);
  const plane = unit(sub(mul(u, -1), mul(f, -dot(u, f)))), inner = len(sub(f, u)) > .02 ? plane : front;
  const thumb = P.thumb === 'n' ? inner : P.thumb;
  return { S, E, W, G, miss, elbow: Math.acos(clamp(dot(u, f), -1, 1)) / RAD, thumb: unit(sub(thumb, mul(h, dot(thumb, h)))),
    M: { arm: between(sub(J.elbow, J.shoulder), [0, 0, 1], u, front), fore: between(sub(J.wrist, J.elbow), [0, 0, 1], f, inner), hand: between(sub(J.grip, J.wrist), [0, 0, 1], h, thumb) } };
}

function leg(P, pelvis) {
  const H = pelvis.at(J.hip); let K, A, pole, miss = 0;
  if (P.h != null) {
    const h = P.h * RAD, b = (P.hb ?? 3) * RAD, k = P.k * RAD;
    const d = apply(pelvis.M, [Math.sin(b), -Math.cos(b) * Math.cos(h), Math.cos(b) * Math.sin(h)]), back = apply(pelvis.M, [0, -Math.sin(h), -Math.cos(h)]);
    K = add(H, d, THIGH); A = add(K, add(mul(d, Math.cos(k)), back, Math.sin(k)), SHIN); pole = mul(back, -1);
  } else { const r = reach(H, P.foot, THIGH, SHIN, P.kp); K = r.joint; A = r.end; pole = r.bend; miss = r.miss; }
  const t = unit(sub(K, H)), s = unit(sub(A, K));
  let front = sub(mul(s, -1), mul(t, -dot(s, t))); front = len(front) > .02 ? unit(front) : pole;
  let shinFront = sub(t, mul(s, dot(s, t))); shinFront = len(shinFront) > .02 ? unit(shinFront) : front;
  // toe 'n' keeps the foot square to the shin.
  const toe = P.toe === 'n' ? shinFront : unit(P.toe);
  return { H, K, A, miss, knee: Math.acos(clamp(dot(t, s), -1, 1)) / RAD, toe,
    M: { thigh: between(sub(J.knee, J.hip), [0, 0, 1], t, front), shin: between(sub(J.ankle, J.knee), [0, 0, 1], s, shinFront), foot: between([0, 0, 1], [0, 1, 0], toe, P.toe === 'n' ? mul(s, -1) : [0, 1, 0]) } };
}

const mirrorPose = P => ({ ...P, ...(P.L || {}) });
const mirrorMatrix = M => [[M[0][0], -M[0][1], -M[0][2]], [-M[1][0], M[1][1], M[1][2]], [-M[2][0], M[2][1], M[2][2]]];

export function solve(pose) {
  const P = { ...BASE, ...pose }, bones = {};
  const put = (name, M, pivot, to) => { bones[name] = { M, o: sub(to, apply(M, pivot)) }; };
  const root = [0, P.p[0], P.p[1]], Mp = tilt(P.pitch), Ms = tilt(P.pitch + P.spine * .5), Mc = tilt(P.pitch + P.spine), Mh = tilt(P.pitch + P.spine + P.neck);
  const pelvis = { M: Mp, at: v => add(root, apply(Mp, sub(v, J.pelvis))) };
  const s0 = pelvis.at(J.spine), c0 = add(s0, apply(Ms, sub(J.chest, J.spine)));
  const chest = { M: Mc, at: v => add(c0, apply(Mc, sub(v, J.chest))) }, n0 = chest.at(J.neck);
  const head = v => add(n0, apply(Mh, sub(v, J.neck))); chest.head = head;
  put('pelvis', Mp, J.pelvis, root); put('spine', Ms, J.spine, s0); put('chest', Mc, J.chest, c0); put('head', Mh, J.neck, n0);
  const side = (Q, tag) => {
    const A = arm(Q, chest), L = leg(Q, pelvis), local = {};
    const p = (n, M, piv, to) => { local[n] = { M, o: sub(to, apply(M, piv)) }; };
    p('clav', Mc, J.shoulder, A.S); p('arm', A.M.arm, J.shoulder, A.S); p('fore', A.M.fore, J.elbow, A.E); p('hand', A.M.hand, J.wrist, A.W);
    p('thigh', L.M.thigh, J.hip, L.H); p('shin', L.M.shin, J.knee, L.K); p('foot', L.M.foot, J.ankle, L.A);
    for (const [n, b] of Object.entries(local)) bones[n + tag] = tag === 'R' ? b : { M: mirrorMatrix(b.M), o: flip(b.o) };
    const ball = add(L.A, apply(L.M.foot, sub(J.ball, J.ankle)));
    const out = { S: A.S, E: A.E, W: A.W, G: A.G, thumb: A.thumb, H: L.H, K: L.K, A: L.A, ball, toe: L.toe };
    const world = tag === 'R' ? out : Object.fromEntries(Object.entries(out).map(([k, v]) => [k, flip(v)]));
    return { ...world, elbow: A.elbow, knee: L.knee, miss: { arm: A.miss, leg: L.miss } };
  };
  const R = side(P, 'R'), Lm = side(mirrorPose(P), 'L');
  return { R, L: Lm, bones, pelvis: root, chest: c0, neck: n0, crown: head(J.crown), at: chest.at, hipAt: pelvis.at, headAt: head, P };
}

// Blend two poses. Numbers blend; anything else switches at the end.
export function blend(a, b, t) {
  if (t <= 0 || a === b) return a; if (t >= 1) return b;
  if (typeof a === 'number' && typeof b === 'number') return a + (b - a) * t;
  if (Array.isArray(a) && Array.isArray(b)) return a.map((v, i) => blend(v, b[i], t));
  if (a && b && typeof a === 'object' && typeof b === 'object') return Object.fromEntries(Object.keys({ ...a, ...b }).map(k => [k, k in a && k in b ? blend(a[k], b[k], t) : k in a ? a[k] : b[k]]));
  return a;
}

// How much each bone pulls on a point of the standing skin (used when baking).
export function weights([px, y, z]) {
  const x = Math.abs(px), w = Object.fromEntries(BONES.map(b => [b, 0])), s = px < 0 ? 'L' : 'R';
  const edge = y > 1.36 ? .163 : .163 + (1.36 - y) * .22, soft = y > 1.33 ? .034 : .012;
  const a = y > .75 ? smooth(edge - soft, edge + soft, x) : 0;
  if (a > 0) {
    const d = unit(sub(J.elbow, J.shoulder)), t = dot(sub([x, y, z], J.shoulder), d), f = smooth(-.045, .045, t - UP), h = smooth(-.025, .025, t - UP - FORE * .985);
    w['arm' + s] = a * (1 - f); w['fore' + s] = a * f * (1 - h); w['hand' + s] = a * h;
  }
  const rest = 1 - a, l = y < 1 ? smooth(-.06, .075, .92 - y + Math.min(0, z + .02) * .35) : 0;
  if (l > 0) {
    const k = smooth(-.055, .055, .51 - y), f = smooth(-.035, .035, .1 - y);
    w['thigh' + s] = rest * l * (1 - k); w['shin' + s] = rest * l * k * (1 - f); w['foot' + s] = rest * l * k * f;
  }
  const trunk = rest * (1 - l), sp = smooth(.97, 1.09, y), ch = smooth(1.09, 1.24, y), hd = smooth(1.475, 1.57, y) * (1 - smooth(.07, .1, x));
  const cl = ch * smooth(.045, .15, x) * smooth(1.3, 1.42, y) * .85;
  w.pelvis += trunk * (1 - sp); w.spine += trunk * sp * (1 - ch); w.head += trunk * ch * hd; w['clav' + s] += trunk * ch * (1 - hd) * cl; w.chest += trunk * ch * (1 - hd) * (1 - cl);
  return BONES.map(b => w[b]);
}

// A pose part of the way along a path of poses, with a soft start and stop.
export function along(path, u) {
  const e = u <= 0 ? 0 : u >= 1 ? 1 : .5 - Math.cos(u * Math.PI) / 2, n = path.length - 1, k = Math.min(n - 1, Math.floor(e * n)), t = e * n - k;
  return blend(path[k], path[k + 1], t);
}
