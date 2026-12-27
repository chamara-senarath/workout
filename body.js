// The rotatable 3D figure. The shape comes from body.bin (see tools/bake-body.mjs).
export const REGIONS = ['skin', 'chest', 'front', 'side', 'rear', 'traps', 'upper', 'lats', 'lower', 'abs', 'obliques', 'hip',
  'glutes', 'quads', 'hams', 'inner', 'calves', 'biceps', 'triceps', 'forearms', 'neck'];

const VS = `attribute vec3 p; attribute vec3 n; attribute vec2 w; uniform vec2 r; uniform float a; varying vec3 vn; varying vec2 vw;
vec3 turn(vec3 v){ float c=cos(r.x),s=sin(r.x); v=vec3(c*v.x+s*v.z,v.y,-s*v.x+c*v.z); c=cos(r.y); s=sin(r.y); return vec3(v.x,c*v.y-s*v.z,s*v.y+c*v.z); }
void main(){ vec3 q=turn(vec3(p.x*3.2767,p.y*3.2767-.9,p.z*3.2767)); vn=turn(n); vw=w; float d=5.-q.z; float z=5.2*min(1.,a/.45); gl_Position=vec4(q.x*z/a,q.y*z,(d-5.)*d*.5,d); }`;
const FS = `precision mediump float; varying vec3 vn; varying vec2 vw; uniform vec3 skin; uniform vec3 hot; uniform vec3 warm;
void main(){ vec3 n=normalize(vn); float l=.42+.5*max(dot(n,normalize(vec3(-.45,.6,.7))),0.)+.16*max(dot(n,normalize(vec3(.8,.1,.3))),0.);
vec3 c=mix(skin,warm,smoothstep(.42,.58,vw.y)); c=mix(c,hot,smoothstep(.42,.58,vw.x)); gl_FragColor=vec4(c*l+.10*pow(1.-max(n.z,0.),2.),1.); }`;

let view = null;
async function create() {
  const res = await fetch('body.bin'); if (!res.ok) throw new Error('Body not found');
  const buf = await res.arrayBuffer(), head = new Uint32Array(buf, 0, 2), nv = head[0], ni = head[1], tri = new Uint16Array(buf, 8 + nv * 12, ni);
  const canvas = document.createElement('canvas'), gl = canvas.getContext('webgl', { antialias: true, alpha: true });
  if (!gl) throw new Error('No 3D support');
  const prog = gl.createProgram();
  for (const [t, src] of [[gl.VERTEX_SHADER, VS], [gl.FRAGMENT_SHADER, FS]]) {
    const s = gl.createShader(t); gl.shaderSource(s, src); gl.compileShader(s);
    if (!gl.getShaderParameter(s, gl.COMPILE_STATUS)) throw new Error(gl.getShaderInfoLog(s));
    gl.attachShader(prog, s);
  }
  gl.linkProgram(prog); gl.useProgram(prog); gl.enable(gl.DEPTH_TEST);
  const bind = (name, size, type, norm, stride, off) => { const l = gl.getAttribLocation(prog, name); gl.enableVertexAttribArray(l); gl.vertexAttribPointer(l, size, type, norm, stride, off); };
  gl.bindBuffer(gl.ARRAY_BUFFER, gl.createBuffer()); gl.bufferData(gl.ARRAY_BUFFER, new Uint8Array(buf, 8, nv * 12), gl.STATIC_DRAW);
  bind('p', 3, gl.SHORT, true, 12, 0); bind('n', 3, gl.BYTE, true, 12, 8);
  gl.bindBuffer(gl.ELEMENT_ARRAY_BUFFER, gl.createBuffer()); gl.bufferData(gl.ELEMENT_ARRAY_BUFFER, tri, gl.STATIC_DRAW);
  const glow = gl.createBuffer(); gl.bindBuffer(gl.ARRAY_BUFFER, glow); bind('w', 2, gl.UNSIGNED_BYTE, true, 0, 0);
  const U = n => gl.getUniformLocation(prog, n), bytes = new Uint8Array(buf), state = { yaw: 0, pitch: 0, to: null };
  gl.uniform3f(U('hot'), .93, .29, .16); gl.uniform3f(U('warm'), .97, .70, .30); gl.uniform3f(U('skin'), .64, .66, .60);
  let queued = false;
  const draw = () => {
    queued = false;
    if (!canvas.isConnected) return;
    if (state.to != null) { const d = state.to - state.yaw; state.yaw += d * .2; state.pitch *= .8; if (Math.abs(d) < .01) { state.yaw = state.to; state.to = null; } else ask(); }
    const k = Math.min(devicePixelRatio || 1, 3), w = Math.round(canvas.clientWidth * k), h = Math.round(canvas.clientHeight * k);
    if (!w || !h) return;
    if (canvas.width !== w || canvas.height !== h) { canvas.width = w; canvas.height = h; }
    gl.viewport(0, 0, w, h); gl.clearColor(0, 0, 0, 0); gl.clear(gl.COLOR_BUFFER_BIT | gl.DEPTH_BUFFER_BIT);
    gl.uniform1f(U('a'), w / h); gl.uniform2f(U('r'), state.yaw, state.pitch); gl.drawElements(gl.TRIANGLES, ni, gl.UNSIGNED_SHORT, 0);
  };
  const ask = () => { if (!queued) { queued = true; requestAnimationFrame(draw); } };
  let last = null;
  canvas.addEventListener('pointerdown', e => { last = [e.clientX, e.clientY]; state.to = null; canvas.setPointerCapture(e.pointerId); });
  canvas.addEventListener('pointermove', e => {
    if (!last) return;
    state.yaw += (e.clientX - last[0]) * .012; state.pitch = Math.max(-.6, Math.min(.6, state.pitch + (e.clientY - last[1]) * .006));
    last = [e.clientX, e.clientY]; ask();
  });
  for (const t of ['pointerup', 'pointercancel']) canvas.addEventListener(t, () => { last = null; });
  new ResizeObserver(ask).observe(canvas);
  return {
    canvas,
    lost: () => gl.isContextLost(),
    look(yaw) { state.to = null; state.yaw = yaw; state.pitch = 0; draw(); },
    show(main, also) {
      // Two layers, main and also, each blurred a little so muscle edges look smooth.
      const w = new Uint8Array(nv * 2);
      [main, also].forEach((set, layer) => {
        const on = REGIONS.map(r => (set.includes(r) ? 255 : 0));
        let v = Float32Array.from({ length: nv }, (_, i) => on[bytes[8 + i * 12 + 11]]);
        for (let pass = 0; pass < 3; pass++) {
          const sum = v.slice(), n = new Float32Array(nv).fill(1);
          for (let t = 0; t < ni; t += 3) for (let e = 0; e < 3; e++) { const a = tri[t + e], b = tri[t + (e + 1) % 3]; sum[a] += v[b]; sum[b] += v[a]; n[a]++; n[b]++; }
          v = sum.map((x, i) => x / n[i]);
        }
        v.forEach((x, i) => { w[i * 2 + layer] = x; });
      });
      gl.bindBuffer(gl.ARRAY_BUFFER, glow); gl.bufferData(gl.ARRAY_BUFFER, w, gl.DYNAMIC_DRAW); ask();
    },
    face(back) {
      const goal = back ? Math.PI : 0, turn = Math.PI * 2;
      state.to = goal + Math.round((state.yaw - goal) / turn) * turn; ask();
    },
  };
}
// One canvas is reused: phones only allow a few 3D canvases at a time.
export async function body() {
  if (!view || (await view.catch(() => null))?.lost() !== false) view = create();
  return view;
}
