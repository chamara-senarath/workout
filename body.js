// Draws the rotatable 3D figure and gym equipment.
// The shape comes from body.bin (see tools/bake-body.mjs), its movement from rig.js.
import { solve, BONES, sub, add, mul, unit, cross, tilt, apply } from './rig.js';
export const REGIONS = ['skin', 'chest', 'front', 'side', 'rear', 'traps', 'upper', 'lats', 'lower', 'abs', 'obliques', 'hip',
  'glutes', 'quads', 'hams', 'inner', 'calves', 'biceps', 'triceps', 'forearms', 'neck'];

const CAMERA = `uniform vec4 cam; uniform vec2 r; uniform vec2 zoom; varying vec3 vn;
vec3 turn(vec3 v){ float c=cos(r.x),s=sin(r.x); v=vec3(c*v.x+s*v.z,v.y,-s*v.x+c*v.z); c=cos(r.y); s=sin(r.y); return vec3(v.x,c*v.y-s*v.z,s*v.y+c*v.z); }
vec4 place(vec3 p){ vec3 q=turn(p-cam.xyz); float d=6.-q.z; return vec4(q.x*zoom.x*6.,q.y*zoom.y*6.,(d-6.)*d*.3,d); }`;
const LIGHT = `float light(vec3 n){ return .42+.5*max(dot(n,normalize(vec3(-.45,.6,.7))),0.)+.16*max(dot(n,normalize(vec3(.8,.1,.3))),0.); }`;
const SKIN_VS = `attribute vec3 p; attribute vec3 n; attribute vec2 w; attribute vec4 bi; attribute vec4 bw; uniform mat4 bone[${BONES.length}]; varying vec2 vw; ${CAMERA}
void main(){ vec4 k=bw/dot(bw,vec4(1.)); mat4 m=bone[int(bi.x)]*k.x+bone[int(bi.y)]*k.y+bone[int(bi.z)]*k.z+bone[int(bi.w)]*k.w;
gl_Position=place((m*vec4(p*3.2767,1.)).xyz); vn=turn(mat3(m[0].xyz,m[1].xyz,m[2].xyz)*n); vw=w; }`;
const SKIN_FS = `precision mediump float; varying vec3 vn; varying vec2 vw; uniform float heat; ${LIGHT}
void main(){ vec3 n=normalize(vn), skin=vec3(.64,.66,.60);
vec3 c=mix(skin,vec3(.97,.70,.30),smoothstep(.42,.58,vw.y)*(.55+.45*heat)); c=mix(c,vec3(.93,.29,.16),smoothstep(.42,.58,vw.x)*(.6+.4*heat));
gl_FragColor=vec4(c*light(n)+.10*pow(1.-max(n.z,0.),2.),1.); }`;
const GEAR_VS = `attribute vec3 p; attribute vec3 n; attribute vec4 c; varying vec4 vc; ${CAMERA} void main(){ gl_Position=place(p); vn=turn(n); vc=c; }`;
const GEAR_FS = `precision mediump float; varying vec3 vn; varying vec4 vc; ${LIGHT} void main(){ float l=vc.a<.99?1.:light(normalize(vn)); gl_FragColor=vec4(vc.rgb*l*vc.a,vc.a); }`;

/* Equipment is a list of simple parts:
   ['rod', from, to, radius, colour] and ['box', centre, half sizes, tilt, colour] and ['floor', centre, radius] */
const COLORS = { metal: [.62, .65, .68], plate: [.30, .34, .40], pad: [.38, .44, .52], frame: [.47, .49, .50], cable: [.55, .55, .52] };
function gearMesh(parts) {
  const v = [], t = [], push = (p, n, c) => { v.push(...p, ...n, ...c); return v.length / 10 - 1; };
  for (const part of parts) {
    if (part[0] === 'rod') {
      const [, a, b, r, name] = part, c = [...COLORS[name], 1], d = unit(sub(b, a)), u = unit(cross(d, Math.abs(d[1]) < .9 ? [0, 1, 0] : [1, 0, 0])), w = cross(d, u), n = r > .06 ? 28 : 10;
      for (const [end, s] of [[a, -1], [b, 1]]) {
        const hub = push(end, mul(d, s), c), rim = [];
        for (let i = 0; i <= n; i++) { const q = i / n * Math.PI * 2, o = add(mul(u, Math.cos(q)), w, Math.sin(q)); rim.push(push(add(end, o, r), mul(d, s), c)); push(add(end, o, r), o, c); }
        for (let i = 0; i < n; i++) t.push(hub, rim[i], rim[i + 1]);
      }
      const top = v.length / 10 - 2 * (n + 1), low = top - 2 * (n + 1) - 1;
      for (let i = 0; i < n; i++) { const a0 = low + i * 2 + 1, b0 = top + i * 2 + 1; t.push(a0, a0 + 2, b0, b0, a0 + 2, b0 + 2); }
    } else if (part[0] === 'box') {
      const [, o, h, deg, name] = part, M = tilt(deg), c = [...COLORS[name], 1];
      for (let ax = 0; ax < 3; ax++) for (const s of [-1, 1]) {
        const n = [0, 0, 0]; n[ax] = s; const at = [];
        for (const [i, k] of [[-1, -1], [1, -1], [1, 1], [-1, 1]]) { const q = [0, 0, 0]; q[ax] = s * h[ax]; q[(ax + 1) % 3] = i * h[(ax + 1) % 3]; q[(ax + 2) % 3] = k * h[(ax + 2) % 3]; at.push(push(add(o, apply(M, q)), apply(M, n), c)); }
        t.push(at[0], at[1], at[2], at[0], at[2], at[3]);
      }
    } else {
      const [, o, r] = part, hub = push(o, [0, 1, 0], [.45, .47, .42, .3]);
      for (let i = 0; i <= 48; i++) { const q = i / 48 * Math.PI * 2; push(add(o, [Math.cos(q) * r, 0, Math.sin(q) * r]), [0, 1, 0], [.45, .47, .42, 0]); if (i) t.push(hub, hub + i, hub + i + 1); }
    }
  }
  return { v: new Float32Array(v), t: new Uint16Array(t) };
}

let view = null;
async function create() {
  const res = await fetch('body.bin'); if (!res.ok) throw new Error('Body not found');
  const buf = await res.arrayBuffer(), head = new Uint32Array(buf, 0, 2), nv = head[0], ni = head[1], SIZE = 20, tri = new Uint16Array(buf, 8 + nv * SIZE, ni);
  const canvas = document.createElement('canvas'), gl = canvas.getContext('webgl', { antialias: true, alpha: true });
  if (!gl) throw new Error('No 3D support');
  const program = (vs, fs) => {
    const p = gl.createProgram();
    for (const [t, src] of [[gl.VERTEX_SHADER, vs], [gl.FRAGMENT_SHADER, fs]]) {
      const s = gl.createShader(t); gl.shaderSource(s, src); gl.compileShader(s);
      if (!gl.getShaderParameter(s, gl.COMPILE_STATUS)) throw new Error(gl.getShaderInfoLog(s));
      gl.attachShader(p, s);
    }
    gl.linkProgram(p); if (!gl.getProgramParameter(p, gl.LINK_STATUS)) throw new Error(gl.getProgramInfoLog(p));
    return { p, u: n => gl.getUniformLocation(p, n), a: n => gl.getAttribLocation(p, n) };
  };
  const skin = program(SKIN_VS, SKIN_FS), gear = program(GEAR_VS, GEAR_FS), buffer = () => gl.createBuffer();
  const shape = buffer(), faces = buffer(), glow = buffer(), gearV = buffer(), gearT = buffer();
  gl.bindBuffer(gl.ARRAY_BUFFER, shape); gl.bufferData(gl.ARRAY_BUFFER, new Uint8Array(buf, 8, nv * SIZE), gl.STATIC_DRAW);
  gl.bindBuffer(gl.ELEMENT_ARRAY_BUFFER, faces); gl.bufferData(gl.ELEMENT_ARRAY_BUFFER, tri, gl.STATIC_DRAW);
  gl.enable(gl.DEPTH_TEST); gl.blendFunc(gl.ONE, gl.ONE_MINUS_SRC_ALPHA);
  const bind = (prog, name, size, type, norm, stride, off) => { const l = prog.a(name); gl.enableVertexAttribArray(l); gl.vertexAttribPointer(l, size, type, norm, stride, off); };
  const loose = prog => { for (let i = 0; i < 8; i++) gl.disableVertexAttribArray(i); gl.useProgram(prog.p); };
  const bytes = new Uint8Array(buf), matrices = new Float32Array(BONES.length * 16), standing = solve({});
  BONES.forEach((_, i) => [0, 5, 10, 15].forEach(k => { matrices[i * 16 + k] = 1; }));
  const still = matrices.slice(), NORMAL = { cam: [0, .9, 0], points: null };
  const state = { yaw: 0, pitch: 0, to: null, stage: NORMAL, frame: null, held: false };
  let queued = false;
  const turnTo = v => { const c = Math.cos(state.yaw), s = Math.sin(state.yaw), x = c * v[0] + s * v[2], z = -s * v[0] + c * v[2], k = Math.cos(state.pitch), q = Math.sin(state.pitch); return [x, k * v[1] - q * z, q * v[1] + k * z]; };
  // Keep the whole movement in view at every angle.
  function framing(aspect) {
    if (!state.stage.points) { const z = 1.04 * Math.min(1, aspect / .45); return { cam: state.stage.cam, zoom: z }; }
    let x = .05, y = .05;
    for (const p of state.stage.points) { const q = turnTo(sub(p, state.stage.cam)), k = 6 / (6 - q[2]); x = Math.max(x, Math.abs(q[0]) * k); y = Math.max(y, Math.abs(q[1]) * k); }
    return { cam: state.stage.cam, zoom: Math.min(aspect * .93 / x, .93 / y) };
  }
  const draw = now => {
    queued = false;
    if (!canvas.isConnected) return;
    let f = null;
    if (state.frame) { f = state.frame(now); ask(); }
    if (state.to != null) { const d = state.to - state.yaw; state.yaw += d * .2; state.pitch += ((state.toPitch ?? 0) - state.pitch) * .2; if (Math.abs(d) < .01) { state.yaw = state.to; state.to = null; } ask(); }
    const k = Math.min(devicePixelRatio || 1, f ? 2.5 : 3), w = Math.round(canvas.clientWidth * k), h = Math.round(canvas.clientHeight * k);
    if (!w || !h) return;
    if (canvas.width !== w || canvas.height !== h) { canvas.width = w; canvas.height = h; }
    gl.viewport(0, 0, w, h); gl.clearColor(0, 0, 0, 0); gl.clear(gl.COLOR_BUFFER_BIT | gl.DEPTH_BUFFER_BIT);
    const { cam, zoom } = framing(w / h);
    const camera = p => { gl.uniform4f(p.u('cam'), f?.spin ? -cam[0] : cam[0], cam[1], f?.spin ? -cam[2] : cam[2], 0); gl.uniform2f(p.u('zoom'), zoom * h / w, zoom); gl.uniform2f(p.u('r'), state.yaw + (f?.spin ? Math.PI : 0) + (f?.sway || 0), state.pitch); };
    loose(skin); camera(skin); gl.uniform1f(skin.u('heat'), f ? f.heat : 1);
    if (f) BONES.forEach((b, i) => { const { M, o } = f.body.bones[b]; for (let c = 0; c < 3; c++) matrices.set(M[c], i * 16 + c * 4); matrices.set(o, i * 16 + 12); });
    gl.uniformMatrix4fv(skin.u('bone[0]'), false, f ? matrices : still);
    gl.bindBuffer(gl.ARRAY_BUFFER, shape); bind(skin, 'p', 3, gl.SHORT, true, SIZE, 0); bind(skin, 'n', 3, gl.BYTE, true, SIZE, 8); bind(skin, 'bi', 4, gl.UNSIGNED_BYTE, false, SIZE, 12); bind(skin, 'bw', 4, gl.UNSIGNED_BYTE, true, SIZE, 16);
    gl.bindBuffer(gl.ARRAY_BUFFER, glow); bind(skin, 'w', 2, gl.UNSIGNED_BYTE, true, 0, 0);
    gl.bindBuffer(gl.ELEMENT_ARRAY_BUFFER, faces); gl.drawElements(gl.TRIANGLES, ni, gl.UNSIGNED_SHORT, 0);
    if (f?.gear.length) {
      loose(gear); camera(gear);
      const paint = parts => {
        const m = gearMesh(parts); gl.bindBuffer(gl.ARRAY_BUFFER, gearV); gl.bufferData(gl.ARRAY_BUFFER, m.v, gl.DYNAMIC_DRAW);
        bind(gear, 'p', 3, gl.FLOAT, false, 40, 0); bind(gear, 'n', 3, gl.FLOAT, false, 40, 12); bind(gear, 'c', 4, gl.FLOAT, false, 40, 24);
        gl.bindBuffer(gl.ELEMENT_ARRAY_BUFFER, gearT); gl.bufferData(gl.ELEMENT_ARRAY_BUFFER, m.t, gl.DYNAMIC_DRAW); gl.drawElements(gl.TRIANGLES, m.t.length, gl.UNSIGNED_SHORT, 0);
      };
      const solid = f.gear.filter(p => p[0] !== 'floor'), floor = f.gear.filter(p => p[0] === 'floor');
      if (solid.length) paint(solid);
      if (floor.length) { gl.enable(gl.BLEND); gl.depthMask(false); paint(floor); gl.depthMask(true); gl.disable(gl.BLEND); }
    }
    canvas.style.opacity = f ? f.alpha : 1;
  };
  const ask = () => { if (!queued) { queued = true; requestAnimationFrame(draw); } };
  let last = null;
  canvas.addEventListener('pointerdown', e => { last = [e.clientX, e.clientY]; state.to = null; state.held = true; canvas.setPointerCapture(e.pointerId); });
  canvas.addEventListener('pointermove', e => {
    if (!last) return;
    state.yaw += (e.clientX - last[0]) * .012; state.pitch = Math.max(-.6, Math.min(1.2, state.pitch + (e.clientY - last[1]) * .006));
    last = [e.clientX, e.clientY]; ask();
  });
  for (const t of ['pointerup', 'pointercancel']) canvas.addEventListener(t, () => { last = null; });
  new ResizeObserver(ask).observe(canvas);
  const glide = (goal, pitch) => { const turn = Math.PI * 2; state.to = goal + Math.round((state.yaw - goal) / turn) * turn; state.toPitch = pitch; state.held = false; ask(); };
  return {
    canvas, standing,
    lost: () => gl.isContextLost(),
    look(yaw, pitch = 0) { state.to = null; state.yaw = yaw; state.pitch = pitch; draw(performance.now()); ask(); },
    glide,
    face: back => glide(back ? Math.PI : 0, 0),
    // Show an exercise: stage is { cam, points }, frame(now) gives { body, gear, heat, alpha, spin, sway }.
    play(stage, frame) { state.stage = stage || NORMAL; state.frame = frame || null; state.held = false; ask(); },
    touched: () => state.held,
    show(main, also) {
      // Two layers, main and also, each blurred a little so muscle edges look smooth.
      const w = new Uint8Array(nv * 2);
      [main, also].forEach((set, layer) => {
        const on = REGIONS.map(r => (set.includes(r) ? 255 : 0));
        let v = Float32Array.from({ length: nv }, (_, i) => on[bytes[8 + i * SIZE + 11]]);
        for (let pass = 0; pass < 3; pass++) {
          const sum = v.slice(), n = new Float32Array(nv).fill(1);
          for (let t = 0; t < ni; t += 3) for (let e = 0; e < 3; e++) { const a = tri[t + e], b = tri[t + (e + 1) % 3]; sum[a] += v[b]; sum[b] += v[a]; n[a]++; n[b]++; }
          v = sum.map((x, i) => x / n[i]);
        }
        v.forEach((x, i) => { w[i * 2 + layer] = x; });
      });
      gl.bindBuffer(gl.ARRAY_BUFFER, glow); gl.bufferData(gl.ARRAY_BUFFER, w, gl.DYNAMIC_DRAW); ask();
    },
  };
}
// One canvas is reused: phones only allow a few 3D canvases at a time.
export async function body() {
  if (!view || (await view.catch(() => null))?.lost() !== false) view = create();
  return view;
}
