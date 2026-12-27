// Builds body.bin, the 3D figure: node tools/bake-body.mjs
// The body is a set of soft blobs merged into one skin. Units are metres, y is up, z is forward.
import { writeFileSync } from 'node:fs';
import { REGIONS } from '../body.js';
import { weights } from '../rig.js';
const ell = (c, r) => ([x, y, z]) => {
  const a = (x - c[0]) / r[0], b = (y - c[1]) / r[1], d = (z - c[2]) / r[2];
  const k0 = Math.hypot(a, b, d), k1 = Math.hypot(a / r[0], b / r[1], d / r[2]);
  return k1 < 1e-9 ? -Math.min(...r) : (k0 * (k0 - 1)) / k1;
};
const cap = (a, b, r1, r2) => p => {
  const ba = b.map((v, i) => v - a[i]), pa = p.map((v, i) => v - a[i]);
  const t = Math.min(1, Math.max(0, ba.reduce((s, v, i) => s + v * pa[i], 0) / ba.reduce((s, v) => s + v * v, 0)));
  return Math.hypot(...pa.map((v, i) => v - ba[i] * t)) - (r1 + (r2 - r1) * t);
};
const skin = [
  ell([0, 1.69, .005], [.073, .1, .09]), ell([0, 1.63, .03], [.052, .055, .058]), cap([0, 1.48, -.015], [0, 1.6, 0], .052, .05),
  ell([0, 1.29, -.005], [.158, .2, .098]), ell([0, 1.08, 0], [.122, .17, .083]), ell([0, .95, 0], [.15, .11, .098]),
  cap([.05, 1.44, -.01], [.18, 1.41, -.008], .05, .046),
  cap([.2, 1.41, -.005], [.285, 1.14, -.01], .042, .034), cap([.285, 1.14, -.01], [.345, .9, .03], .034, .023),
  ell([.357, .828, .042], [.027, .04, .036]), cap([.345, .862, .062], [.34, .826, .078], .014, .012),
  cap([.092, .92, 0], [.11, .51, 0], .078, .049), cap([.11, .51, 0], [.115, .08, -.012], .046, .031),
  ell([.122, .038, .05], [.042, .038, .118]), ell([.11, .5, .03], [.036, .045, .03]),
];
const muscles = {
  chest: [ell([.075, 1.335, .07], [.082, .068, .038]), ell([.12, 1.37, .055], [.06, .045, .034])],
  front: [ell([.182, 1.39, .03], [.046, .078, .036])],
  side: [ell([.212, 1.385, -.006], [.04, .088, .04])],
  rear: [ell([.18, 1.392, -.04], [.05, .07, .034])],
  traps: [cap([.032, 1.545, -.03], [.15, 1.445, -.028], .032, .024), ell([.045, 1.46, -.062], [.07, .075, .03])],
  upper: [ell([.062, 1.335, -.08], [.07, .1, .03])],
  lats: [ell([.108, 1.225, -.045], [.062, .14, .05]), ell([.06, 1.16, -.066], [.06, .1, .026])],
  lower: [ell([.034, 1.05, -.07], [.028, .1, .026])],
  abs: [1.2, 1.135, 1.07].map(y => ell([.034, y, .083], [.032, .034, .019])).concat(ell([.03, .985, .083], [.032, .06, .018])),
  obliques: [ell([.103, 1.08, .025], [.032, .095, .055])],
  hip: [ell([.082, .925, .072], [.035, .045, .025])],
  glutes: [ell([.074, .915, -.062], [.076, .086, .058])],
  quads: [ell([.1, .74, .038], [.06, .19, .052]), ell([.07, .58, .035], [.03, .055, .032]), ell([.137, .7, .02], [.038, .17, .045])],
  hams: [ell([.075, .7, -.045], [.036, .17, .042]), ell([.125, .7, -.043], [.036, .17, .042])],
  inner: [ell([.045, .8, -.002], [.036, .11, .05])],
  calves: [ell([.09, .37, -.038], [.032, .1, .037]), ell([.137, .38, -.034], [.03, .09, .034])],
  biceps: [cap([.225, 1.335, .022], [.27, 1.195, .02], .029, .024)],
  triceps: [cap([.228, 1.345, -.034], [.276, 1.19, -.034], .031, .023)],
  forearms: [cap([.293, 1.115, 0], [.325, .985, .014], .036, .026)],
  neck: [cap([.045, 1.6, -.012], [.02, 1.49, .028], .017, .015)],
};
const smin = (a, b, k) => { const h = Math.max(k - Math.abs(a - b), 0) / k; return Math.min(a, b) - h * h * k * .25; };
const all = Object.entries(muscles).flatMap(([n, fs]) => fs.map(f => ({ id: REGIONS.indexOf(n), f })));
if (all.some(m => m.id < 1)) throw new Error('Unknown region');
const field = (x, y, z) => {
  const p = [Math.abs(x), y, z]; let d = 9;
  for (const f of skin) d = smin(d, f(p), .035);
  for (const m of all) d = smin(d, m.f(p), .02);
  return d;
};
const region = (x, y, z) => {
  const p = [Math.abs(x), y, z]; let best = .011, id = 0;
  for (const m of all) { const d = m.f(p); if (d < best) { best = d; id = m.id; } }
  return id;
};
// Surface nets: one vertex per cell that the skin passes through.
const S = .0115, O = [-.41, -.02, -.17], N = [72, 160, 32], I = (i, j, k) => i + N[0] * (j + N[1] * k);
const g = new Float32Array(N[0] * N[1] * N[2]);
for (let k = 0; k < N[2]; k++) for (let j = 0; j < N[1]; j++) for (let i = 0; i < N[0]; i++) g[I(i, j, k)] = field(O[0] + i * S, O[1] + j * S, O[2] + k * S);
const cell = new Int32Array(g.length).fill(-1), V = [], T = [];
for (let k = 0; k < N[2] - 1; k++) for (let j = 0; j < N[1] - 1; j++) for (let i = 0; i < N[0] - 1; i++) {
  const s = [0, 0, 0]; let n = 0;
  const at = c => g[I(i + (c & 1), j + (c >> 1 & 1), k + (c >> 2))];
  for (let a = 0; a < 8; a++) for (const ax of [1, 2, 4]) if (!(a & ax)) {
    const u = at(a), v = at(a | ax); if (u < 0 === v < 0) continue;
    const t = u / (u - v), q = [a & 1, a >> 1 & 1, a >> 2]; q[ax >> 1] += t; q.forEach((x, m) => { s[m] += x; }); n++;
  }
  if (!n) continue;
  let p = [i, j, k].map((v, m) => O[m] + (v + s[m] / n) * S);
  const e = .003, grad = p => { const v = [0, 1, 2].map(m => { const a = [...p], b = [...p]; a[m] += e; b[m] -= e; return field(...a) - field(...b); }), l = Math.hypot(...v); return v.map(x => x / l); };
  let nr = grad(p); for (let r = 0; r < 2; r++) { const d = field(...p); p = p.map((v, m) => v - nr[m] * d); nr = grad(p); }
  cell[I(i, j, k)] = V.length; V.push([...p, ...nr, region(...p)]);
}
const quad = (a, b, c, d, flip) => { if ([a, b, c, d].some(x => x < 0)) throw new Error('Grid is too small'); T.push(...(flip ? [a, c, b, a, d, c] : [a, b, c, a, c, d])); };
for (let k = 1; k < N[2] - 1; k++) for (let j = 1; j < N[1] - 1; j++) for (let i = 1; i < N[0] - 1; i++) {
  const u = g[I(i, j, k)] < 0, c = (a, b, d) => cell[I(i - a, j - b, k - d)];
  if (u !== g[I(i + 1, j, k)] < 0) quad(c(0, 1, 1), c(0, 0, 1), c(0, 0, 0), c(0, 1, 0), !u);
  if (u !== g[I(i, j + 1, k)] < 0) quad(c(1, 0, 1), c(1, 0, 0), c(0, 0, 0), c(0, 0, 1), !u);
  if (u !== g[I(i, j, k + 1)] < 0) quad(c(1, 1, 0), c(0, 1, 0), c(0, 0, 0), c(1, 0, 0), !u);
}
if (V.length > 65535) throw new Error('Too many points');
// Smooth the bone weights over the skin, then keep the strongest four.
let W = V.map(weights);
for (let pass = 0; pass < 5; pass++) {
  const sum = W.map(w => w.slice()), n = W.map(() => 1);
  for (let t = 0; t < T.length; t += 3) for (let e = 0; e < 3; e++) { const a = T[t + e], b = T[t + (e + 1) % 3]; for (let i = 0; i < W[a].length; i++) { sum[a][i] += W[b][i]; sum[b][i] += W[a][i]; } n[a]++; n[b]++; }
  W = sum.map((w, i) => w.map(x => x / n[i]));
}
const SIZE = 20, buf = Buffer.alloc(8 + V.length * SIZE + T.length * 2);
buf.writeUInt32LE(V.length, 0); buf.writeUInt32LE(T.length, 4);
V.forEach((v, n) => {
  const o = 8 + n * SIZE; for (let m = 0; m < 3; m++) { buf.writeInt16LE(Math.round(v[m] * 10000), o + m * 2); buf.writeInt8(Math.round(v[3 + m] * 127), o + 8 + m); } buf.writeUInt8(v[6], o + 11);
  const top = W[n].map((w, i) => [w, i]).sort((a, b) => b[0] - a[0]).slice(0, 4), total = top.reduce((s, t) => s + t[0], 0);
  top.forEach(([w, i], m) => { buf.writeUInt8(i, o + 12 + m); buf.writeUInt8(Math.round(w / total * 255), o + 16 + m); });
});
T.forEach((t, n) => buf.writeUInt16LE(t, 8 + V.length * SIZE + n * 2));
writeFileSync(new URL('../body.bin', import.meta.url), buf);
const used = new Set(V.map(v => v[6]));
console.log(V.length, 'points', T.length / 3, 'triangles', buf.length, 'bytes; empty regions:', REGIONS.filter((_, i) => !used.has(i)));
