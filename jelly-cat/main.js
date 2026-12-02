import { buildCat } from './geometry.js';

// ---------- tiny mat4 (column-major) ----------
const M = {
  mul(a, b) {
    const o = new Float32Array(16);
    for (let c = 0; c < 4; c++) for (let r = 0; r < 4; r++) {
      let s = 0;
      for (let k = 0; k < 4; k++) s += a[k * 4 + r] * b[c * 4 + k];
      o[c * 4 + r] = s;
    }
    return o;
  },
  lookAt(e, t, up = [0, 1, 0]) {
    const z = norm(sub(e, t)), x = norm(cross(up, z)), y = cross(z, x);
    return new Float32Array([x[0], y[0], z[0], 0, x[1], y[1], z[1], 0, x[2], y[2], z[2], 0, -dot(x, e), -dot(y, e), -dot(z, e), 1]);
  },
  persp(fovy, aspect, n, f, gl) {
    const t = 1 / Math.tan(fovy / 2), m = new Float32Array(16);
    m[0] = t / aspect; m[5] = t; m[11] = -1;
    if (gl) { m[10] = (f + n) / (n - f); m[14] = (2 * f * n) / (n - f); }
    else { m[10] = f / (n - f); m[14] = (n * f) / (n - f); }
    return m;
  },
  ortho(l, r, b, t, n, f, gl) {
    const m = new Float32Array(16);
    m[0] = 2 / (r - l); m[5] = 2 / (t - b); m[12] = -(r + l) / (r - l); m[13] = -(t + b) / (t - b); m[15] = 1;
    if (gl) { m[10] = -2 / (f - n); m[14] = -(f + n) / (f - n); }
    else { m[10] = 1 / (n - f); m[14] = n / (n - f); }
    return m;
  },
};
const sub = (a, b) => [a[0] - b[0], a[1] - b[1], a[2] - b[2]];
const add = (a, b) => [a[0] + b[0], a[1] + b[1], a[2] + b[2]];
const scl = (a, s) => [a[0] * s, a[1] * s, a[2] * s];
const dot = (a, b) => a[0] * b[0] + a[1] * b[1] + a[2] * b[2];
const cross = (a, b) => [a[1] * b[2] - a[2] * b[1], a[2] * b[0] - a[0] * b[2], a[0] * b[1] - a[1] * b[0]];
const norm = (a) => scl(a, 1 / (Math.hypot(a[0], a[1], a[2]) || 1));

// ---------- studio sweep ----------
function buildSweep() {
  // A seamless photo-studio bowl: flat floor that curves up into a wall all the way around,
  // so there is no edge to find whichever way you orbit.
  const prof = [[0, 0, 0, 1], [6, 0, 0, 1], [12, 0, 0, 1]]; // [r, y, nr(outward), ny]
  const r0 = 12, R = 4, seg = 24;
  for (let i = 1; i <= seg; i++) {
    const a = (i / seg) * (Math.PI / 2);
    prof.push([r0 + R * Math.sin(a), R - R * Math.cos(a), -Math.sin(a), Math.cos(a)]);
  }
  prof.push([r0 + R, 60, -1, 0]);
  const around = 96;
  const pos = [], nrm = [], idx = [];
  for (const p of prof)
    for (let j = 0; j <= around; j++) {
      const t = (j / around) * Math.PI * 2, c = Math.cos(t), sn = Math.sin(t);
      pos.push(p[0] * c, p[1], p[0] * sn, 9);
      nrm.push(p[2] * c, p[3], p[2] * sn, 0);
    }
  const W = around + 1;
  for (let r = 0; r < prof.length - 1; r++)
    for (let c = 0; c < around; c++) {
      const a = r * W + c, b = a + W;
      idx.push(a, b, a + 1, a + 1, b, b + 1);
    }
  // make sure triangles face inward/up (check one floor triangle)
  const P = (k) => [pos[k * 4], pos[k * 4 + 1], pos[k * 4 + 2]];
  const [A, B, C] = [P(idx[W * 3]), P(idx[W * 3 + 1]), P(idx[W * 3 + 2])];
  const ny = (B[2] - A[2]) * (C[0] - A[0]) - (B[0] - A[0]) * (C[2] - A[2]);
  if (ny < 0) for (let i = 0; i < idx.length; i += 3) [idx[i + 1], idx[i + 2]] = [idx[i + 2], idx[i + 1]];
  return { pos: new Float32Array(pos), nrm: new Float32Array(nrm), index: new Uint32Array(idx) };
}

// ---------- flavours (linear colour) ----------
const FLAVORS = {
  tangerine: { label: 'Tangerine', swatch: '#ff8a3d', absorb: [0.55, 2.3, 5.2, 0.85], core: [1.0, 0.36, 0.06, 1], glow: [1.0, 0.55, 0.18, 1] },
  mint: { label: 'Mint', swatch: '#3fd6a0', absorb: [4.2, 0.55, 1.9, 0.85], core: [0.06, 0.62, 0.36, 1], glow: [0.35, 1.0, 0.7, 1] },
  grape: { label: 'Grape', swatch: '#9b5cff', absorb: [1.7, 4.0, 0.7, 0.85], core: [0.36, 0.08, 0.72, 1], glow: [0.7, 0.45, 1.0, 1] },
  berry: { label: 'Strawberry', swatch: '#ff4d6d', absorb: [0.45, 3.9, 2.7, 0.85], core: [0.95, 0.1, 0.22, 1], glow: [1.0, 0.42, 0.5, 1] },
};

const $ = (s) => document.querySelector(s);
const canvas = $('#c');
const status = $('#status');

async function pickBackend() {
  const force = new URLSearchParams(location.search).get('mode');
  if (force !== 'lite' && navigator.gpu) {
    try {
      const a = await navigator.gpu.requestAdapter();
      if (a) return 'webgpu';
    } catch (e) { /* fall through */ }
  }
  const t = document.createElement('canvas').getContext('webgl2');
  return t ? 'webgl' : 'none';
}

async function start() {
  const mode = await pickBackend();
  if (mode === 'none') {
    status.innerHTML = 'Your browser can’t do WebGPU or WebGL2, so the cat stays in the fridge. Try a recent Chrome, Edge or Safari.';
    document.body.classList.add('nogl');
    return;
  }
  status.textContent = 'Casting the jelly…';
  await new Promise((r) => setTimeout(r, 30));
  const geo = mode === 'webgpu' ? buildCat() : buildCat({ meshStep: 0.02, latticeH: 0.12, aoClusters: 32 });
  const sweep = buildSweep();
  let R;
  try {
    if (mode === 'webgpu') R = await (await import('./webgpu.js')).createWebGPU(canvas, geo, sweep);
  } catch (e) {
    console.warn('WebGPU init failed, using lite mode', e.message);
  }
  if (!R) {
    const g2 = mode === 'webgpu' ? buildCat({ meshStep: 0.02, latticeH: 0.12, aoClusters: 32 }) : geo;
    R = (await import('./webgl.js')).createWebGL(canvas, g2, sweep);
    Object.assign(geo, g2);
    document.body.classList.add('lite');
  }
  status.textContent = '';
  document.body.classList.add('ready');
  run(R, geo);
}

function run(R, geo) {
  const gpu = R.name === 'WebGPU';
  const nP = geo.particles.length / 3;
  const rest = geo.particles.slice();
  const nearestRest = (p) => {
    let b = 0, bd = 1e9;
    for (let i = 0; i < nP; i++) {
      const d = (rest[i * 3] - p[0]) ** 2 + (rest[i * 3 + 1] - p[1]) ** 2 + (rest[i * 3 + 2] - p[2]) ** 2;
      if (d < bd) { bd = d; b = i; }
    }
    return b;
  };
  let maxY = 0;
  for (let i = 0; i < nP; i++) maxY = Math.max(maxY, rest[i * 3 + 1]);
  const headIdx = nearestRest([0.66, maxY - 0.42, 0]);
  const earIdx = [nearestRest([0.62, maxY, -0.18]), nearestRest([0.62, maxY, 0.18])];
  const tailIdx = nearestRest([0.2, 0.06, 0.5]);
  const bodyIdx = nearestRest([-0.05, 0.3, 0]);

  const params = {
    dt: 1 / 60, substeps: gpu ? 16 : 8, gravity: 9.8, stiffness: gpu ? 0.42 : 0.4, volCompliance: 0,
    damping: gpu ? 0.9985 : 0.996, friction: 0.7, shift: 0, impulse: null,
    grab: { active: false, center: [0, 0, 0], quat: [0, 0, 0, 1], stiffness: 0.3 },
  };
  let flavor = FLAVORS.tangerine;

  // stats
  $('#st-backend').textContent = gpu ? 'WebGPU · WGSL' : 'WebGL2 lite';
  $('#st-p').textContent = nP.toLocaleString('en');
  $('#st-t').textContent = (geo.tets.length / 4).toLocaleString('en');
  $('#st-tri').textContent = Math.round(geo.index.length / 3 / 1000) + 'k';

  // ---- camera ----
  const cam = { yaw: 0.95, pitch: 0.27, dist: 4.5, target: [0.05, 0.36, 0.1], fov: (30 * Math.PI) / 180 };
  const light = norm([-0.35, 1.0, 0.55]);
  let camPos, camTarget, fwd, right, up, aspect = 1;
  const resize = () => {
    const dpr = Math.min(window.devicePixelRatio || 1, gpu ? 2 : 1.5);
    canvas.width = Math.max(1, Math.round(canvas.clientWidth * dpr));
    canvas.height = Math.max(1, Math.round(canvas.clientHeight * dpr));
  };
  window.addEventListener('resize', resize);
  resize();
  const computeCam = () => {
    aspect = canvas.width / canvas.height;
    const narrow = aspect < 1;
    const d = Math.min(13, cam.dist * (narrow ? Math.min(2.1, 1.05 / aspect) : 1));
    const tgt = narrow ? [cam.target[0], cam.target[1] - 0.28, cam.target[2]] : cam.target;
    camTarget = tgt;
    camPos = add(tgt, [d * Math.cos(cam.pitch) * Math.sin(cam.yaw), d * Math.sin(cam.pitch), d * Math.cos(cam.pitch) * Math.cos(cam.yaw)]);
    fwd = norm(sub(tgt, camPos));
    right = norm(cross(fwd, [0, 1, 0]));
    up = cross(right, fwd);
  };

  // ---- grabbing ----
  const grabArr = new Float32Array(nP * 4);
  let grab = null; // { plane point, twist }
  const ray = (cx, cy) => {
    const r = canvas.getBoundingClientRect();
    const x = ((cx - r.left) / r.width) * 2 - 1, y = 1 - ((cy - r.top) / r.height) * 2;
    const t = Math.tan(cam.fov / 2);
    return norm(add(fwd, add(scl(right, x * t * aspect), scl(up, y * t))));
  };
  const pick = (d) => {
    const P = R.particles;
    let best = -1, bt = 1e9;
    for (let i = 0; i < nP; i++) {
      const v = [P[i * 3] - camPos[0], P[i * 3 + 1] - camPos[1], P[i * 3 + 2] - camPos[2]];
      const t = dot(v, d);
      if (t < 0) continue;
      const perp = dot(v, v) - t * t;
      if (perp < 0.075 * 0.075 && t < bt) { bt = t; best = i; }
    }
    return best;
  };
  const planeHit = (d) => {
    const t = dot(sub(grab.point, camPos), fwd) / dot(d, fwd);
    return add(camPos, scl(d, t));
  };
  const twistQuat = (a) => {
    const s = Math.sin(a / 2);
    return [fwd[0] * s, fwd[1] * s, fwd[2] * s, Math.cos(a / 2)];
  };
  const startGrab = (i) => {
    const P = R.particles;
    const c = [P[i * 3], P[i * 3 + 1], P[i * 3 + 2]];
    const Rad = 0.3;
    for (let k = 0; k < nP; k++) {
      const o = [P[k * 3] - c[0], P[k * 3 + 1] - c[1], P[k * 3 + 2] - c[2]];
      const dd = Math.hypot(o[0], o[1], o[2]);
      const w = dd < Rad ? (1 - dd / Rad) ** 1.5 : 0;
      grabArr.set([o[0], o[1], o[2], w], k * 4);
    }
    R.setGrab(grabArr);
    grab = { point: c, twist: 0 };
    params.grab.active = true;
    params.grab.center = c;
    params.grab.quat = [0, 0, 0, 1];
    document.body.classList.add('grabbing');
    poked();
  };
  const endGrab = () => {
    grab = null;
    params.grab.active = false;
    document.body.classList.remove('grabbing');
  };

  const pointers = new Map();
  let orbit = null, pinch = null, tap = null;
  canvas.addEventListener('pointerdown', (e) => {
    canvas.setPointerCapture(e.pointerId);
    pointers.set(e.pointerId, [e.clientX, e.clientY]);
    if (pointers.size === 2) {
      const [a, b] = [...pointers.values()];
      pinch = { ang: Math.atan2(b[1] - a[1], b[0] - a[0]), dist: Math.hypot(b[0] - a[0], b[1] - a[1]), twist0: grab ? grab.twist : 0, camDist: cam.dist };
      orbit = null;
      return;
    }
    computeCam();
    const d = ray(e.clientX, e.clientY);
    const i = pick(d);
    tap = { t: performance.now(), x: e.clientX, y: e.clientY, i, d };
    if (i >= 0) startGrab(i);
    else orbit = { x: e.clientX, y: e.clientY };
  });
  canvas.addEventListener('pointermove', (e) => {
    if (!pointers.has(e.pointerId)) return;
    pointers.set(e.pointerId, [e.clientX, e.clientY]);
    if (pinch && pointers.size === 2) {
      const [a, b] = [...pointers.values()];
      const ang = Math.atan2(b[1] - a[1], b[0] - a[0]);
      if (grab) {
        grab.twist = pinch.twist0 - (ang - pinch.ang);
      } else {
        cam.dist = Math.min(8, Math.max(2.6, (pinch.camDist * pinch.dist) / Math.max(20, Math.hypot(b[0] - a[0], b[1] - a[1]))));
      }
      return;
    }
    if (grab) {
      const h = planeHit(ray(e.clientX, e.clientY));
      h[1] = Math.max(h[1], 0.03);
      params.grab.center = h;
    } else if (orbit) {
      cam.yaw -= (e.clientX - orbit.x) * 0.006;
      cam.pitch = Math.min(1.25, Math.max(0.04, cam.pitch + (e.clientY - orbit.y) * 0.004));
      orbit = { x: e.clientX, y: e.clientY };
    }
  });
  const up_ = (e) => {
    pointers.delete(e.pointerId);
    if (pointers.size < 2) pinch = null;
    if (pointers.size === 0) {
      const wasTap = tap && tap.i >= 0 && performance.now() - tap.t < 250 && Math.hypot(e.clientX - tap.x, e.clientY - tap.y) < 8;
      endGrab(); orbit = null;
      if (wasTap) boop(tap.i, tap.d);
      tap = null;
    }
  };
  canvas.addEventListener('pointerup', up_);
  canvas.addEventListener('pointercancel', up_);
  canvas.addEventListener('wheel', (e) => {
    e.preventDefault();
    if (grab) grab.twist += e.deltaY * 0.004;
    else cam.dist = Math.min(8, Math.max(2.6, cam.dist * Math.exp(e.deltaY * 0.001)));
  }, { passive: false });
  canvas.addEventListener('contextmenu', (e) => e.preventDefault());
  const keys = new Set();
  window.addEventListener('keydown', (e) => keys.add(e.key.toLowerCase()));
  window.addEventListener('keyup', (e) => keys.delete(e.key.toLowerCase()));

  // ---- buttons ----
  let lastPoke = performance.now();
  function poked() { lastPoke = performance.now(); $('#hint').classList.add('gone'); }
  const kicks = []; // queued impulses: { at, i, v, r, w }
  const kick = (delay, i, v, r, w = [0, 0, 0]) => kicks.push({ at: performance.now() + delay, i, v, r, w });
  const impulseAt = (i, v, r) => kick(0, i, v, r);
  const fireKicks = (now) => {
    const k = kicks.findIndex((q) => q.at <= now);
    if (k < 0) return;
    const q = kicks.splice(k, 1)[0];
    const P = R.particles;
    params.impulse = [P[q.i * 3], P[q.i * 3 + 1], P[q.i * 3 + 2], q.r, ...q.v, ...q.w];
  };
  // project a particle to screen space for the little "boop!" popups
  const toScreen = (i) => {
    const P = R.particles, p = [P[i * 3], P[i * 3 + 1], P[i * 3 + 2]];
    const d = sub(p, camPos), z = dot(d, fwd), t = Math.tan(cam.fov / 2);
    const r = canvas.getBoundingClientRect();
    return [r.left + (0.5 + (0.5 * dot(d, right)) / (z * t * aspect)) * r.width, r.top + (0.5 - (0.5 * dot(d, up)) / (z * t)) * r.height];
  };
  const WORDS = ['boop!', 'boing!', 'mrrp!', 'blep', 'wobble', 'squish!', 'mew!', 'sploink'];
  let boops = 0;
  const pop = (i, text) => {
    const [x, y] = toScreen(i);
    const el = document.createElement('div');
    el.className = 'pop';
    el.textContent = text;
    el.style.left = x + 'px'; el.style.top = y + 'px';
    el.style.setProperty('--rot', (Math.random() * 24 - 12).toFixed(1) + 'deg');
    document.body.appendChild(el);
    setTimeout(() => el.remove(), 1200);
    const ring = document.createElement('div');
    ring.className = 'ring';
    ring.style.left = x + 'px'; ring.style.top = y + 'px';
    document.body.appendChild(ring);
    setTimeout(() => ring.remove(), 700);
  };
  // A boop: squash where it was hit, then the whole cat hops, ears flick, tail whips.
  // Every third boop it does a little spin in the air.
  let lastBoop = 0;
  const boop = (i = headIdx, dir = [-0.15, -1, 0]) => {
    const now = performance.now();
    if (now - lastBoop < 450) return;
    lastBoop = now;
    boops++;
    const big = boops % 3 === 0;
    kick(0, i, scl(norm(dir), 5), 0.4);
    kick(90, bodyIdx, [0, big ? 3.4 : 2.5, 0], 3, big ? [0, (Math.random() < 0.5 ? -1 : 1) * 6.5, 0] : [0, 0, 0]);
    kick(240, earIdx[0], [0, 0.8, -3.4], 0.14);
    kick(300, earIdx[1], [0, 0.8, 3.4], 0.14);
    kick(380, tailIdx, [0.6, 3.2, 0.4], 0.28);
    if (big) kick(700, headIdx, [0, -2.5, 0], 0.4);
    pop(i, WORDS[(boops - 1) % WORDS.length]);
    poked();
  };
  $('#b-drop').onclick = () => { params.shift = 1.1; poked(); };
  $('#b-boop').onclick = () => boop();
  $('#b-reset').onclick = () => { R.reset(); endGrab(); params.shift = 0.6; poked(); };
  const wob = $('#wobble');
  const setWobble = () => { const t = wob.value / 100; params.stiffness = 0.78 * Math.pow(0.25, t); };
  wob.oninput = setWobble;
  setWobble();
  const chips = $('#flavors');
  for (const [k, f] of Object.entries(FLAVORS)) {
    const b = document.createElement('button');
    b.className = 'chip' + (k === 'tangerine' ? ' on' : '');
    b.innerHTML = `<i style="background:${f.swatch}"></i>${f.label}`;
    b.onclick = () => {
      flavor = f;
      for (const c of chips.children) c.classList.toggle('on', c === b);
      document.documentElement.style.setProperty('--accent', f.swatch);
      impulseAt(headIdx, [0, 1.6, 0], 0.5);
    };
    chips.appendChild(b);
  }

  // ---- loop ----
  params.shift = 0.6; // entrance: plop!
  let frames = 0, fpsT = performance.now(), t0 = performance.now();
  const loop = () => {
    if (R.lost) { status.textContent = 'The GPU took a nap. Reload to wake the cat.'; return; }
    const now = performance.now();
    computeCam();
    if (grab) {
      const tw = (keys.has('q') ? -1 : 0) + (keys.has('e') ? 1 : 0);
      grab.twist += tw * 0.05;
      params.grab.quat = twistQuat(grab.twist);
    }
    if (!params.impulse) fireKicks(now);
    // idle ear twitch
    if (now - lastPoke > 5000 && !grab) {
      lastPoke = now - Math.random() * 2500;
      impulseAt(earIdx[(Math.random() * 2) | 0], [0, 0.4, (Math.random() - 0.5) * 3.2], 0.13);
    }
    const view = M.lookAt(camPos, camTarget);
    const proj = M.persp(cam.fov, aspect, 0.05, 60, !gpu);
    const lEye = add([0, 0.3, 0.2], scl(light, 6));
    const lView = M.lookAt(lEye, [0, 0.3, 0.2], Math.abs(light[1]) > 0.99 ? [0, 0, 1] : [0, 1, 0]);
    const lProj = M.ortho(-2.4, 2.4, -2.4, 2.4, 0.5, 14, !gpu);
    R.frame(params, {
      viewProj: M.mul(proj, view), view, lightViewProj: M.mul(lProj, lView),
      pos: camPos, fwd, light, flavor, time: (now - t0) / 1000, exposure: 1.0,
    });
    params.shift = 0;
    params.impulse = null;
    frames++;
    if (now - fpsT > 500) {
      $('#st-fps').textContent = Math.round((frames * 1000) / (now - fpsT));
      frames = 0; fpsT = now;
    }
    requestAnimationFrame(loop);
  };
  requestAnimationFrame(loop);
}

start().catch((e) => {
  console.error(e);
  status.textContent = 'Something went wobbly: ' + e.message;
});
