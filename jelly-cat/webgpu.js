// Jelly Cat — WebGPU backend. Solver, skinning, normals, AO proxies and all shading in WGSL.

const SIM_WGSL = /* wgsl */ `
struct Sim {
  dt: f32, gravity: f32, stiffness: f32, volAlpha: f32,
  damping: f32, friction: f32, grabActive: f32, grabStiff: f32,
  grabCenter: vec4f,
  grabQuat: vec4f,
  impulse: vec4f,     // xyz centre, w radius
  impulseVel: vec4f,  // xyz velocity kick, w vertical shift
  impulseSpin: vec4f, // xyz angular velocity kick
};
@group(0) @binding(0) var<uniform> P: Sim;
@group(0) @binding(1) var<storage, read_write> pos: array<vec4f>;
@group(0) @binding(2) var<storage, read_write> prev: array<vec4f>;
@group(0) @binding(3) var<storage, read> tets: array<vec4u>;
@group(0) @binding(4) var<storage, read> restQ: array<vec4f>;
@group(0) @binding(5) var<storage, read_write> quats: array<vec4f>;
@group(0) @binding(6) var<storage, read_write> deltas: array<vec4f>;
@group(0) @binding(7) var<storage, read> inc: array<u32>;   // [n+1 offsets | slot list]
@group(0) @binding(8) var<storage, read> grab: array<vec4f>;

fn quatMat(q: vec4f) -> mat3x3f {
  let x = q.x; let y = q.y; let z = q.z; let w = q.w;
  return mat3x3f(
    vec3f(1.0 - 2.0*(y*y + z*z), 2.0*(x*y + z*w), 2.0*(x*z - y*w)),
    vec3f(2.0*(x*y - z*w), 1.0 - 2.0*(x*x + z*z), 2.0*(y*z + x*w)),
    vec3f(2.0*(x*z + y*w), 2.0*(y*z - x*w), 1.0 - 2.0*(x*x + y*y)));
}
fn quatMul(a: vec4f, b: vec4f) -> vec4f {
  return vec4f(a.w*b.xyz + b.w*a.xyz + cross(a.xyz, b.xyz), a.w*b.w - dot(a.xyz, b.xyz));
}

@compute @workgroup_size(64)
fn predict(@builtin(global_invocation_id) id: vec3u) {
  let i = id.x;
  if (i >= arrayLength(&pos)) { return; }
  var x = pos[i].xyz;
  var v = (x - prev[i].xyz) / P.dt * P.damping;
  let d = length(x - P.impulse.xyz);
  v += (P.impulseVel.xyz + cross(P.impulseSpin.xyz, x - P.impulse.xyz)) * max(0.0, 1.0 - d / max(P.impulse.w, 1e-4));
  v.y -= P.gravity * P.dt;
  let sp = length(v);
  if (sp > 12.0) { v *= 12.0 / sp; }
  x.y += P.impulseVel.w;
  prev[i] = vec4f(x, 0.0);
  pos[i] = vec4f(x + v * P.dt, 0.0);
}

@compute @workgroup_size(64)
fn solveTets(@builtin(global_invocation_id) id: vec3u) {
  let t = id.x;
  if (t >= arrayLength(&tets)) { return; }
  let ix = tets[t];
  var x = array<vec3f, 4>(pos[ix.x].xyz, pos[ix.y].xyz, pos[ix.z].xyz, pos[ix.w].xyz);
  let c = (x[0] + x[1] + x[2] + x[3]) * 0.25;
  var A = mat3x3f(vec3f(0.0), vec3f(0.0), vec3f(0.0));
  for (var k = 0u; k < 4u; k++) {
    let q = restQ[t * 4u + k].xyz;
    let r = x[k] - c;
    A += mat3x3f(r * q.x, r * q.y, r * q.z);
  }
  // co-rotational: extract rotation from A (warm-started quaternion iteration)
  var qt = quats[t];
  for (var it = 0; it < 4; it++) {
    let R = quatMat(qt);
    let om = (cross(R[0], A[0]) + cross(R[1], A[1]) + cross(R[2], A[2])) /
             (abs(dot(R[0], A[0]) + dot(R[1], A[1]) + dot(R[2], A[2])) + 1e-9);
    let w = length(om);
    if (w < 1e-9) { break; }
    qt = normalize(quatMul(vec4f(om / w * sin(w * 0.5), cos(w * 0.5)), qt));
  }
  quats[t] = qt;
  let R = quatMat(qt);
  var p: array<vec3f, 4>;
  for (var k = 0u; k < 4u; k++) {
    let g = c + R * restQ[t * 4u + k].xyz;
    p[k] = mix(x[k], g, P.stiffness);
  }
  // volume preservation (XPBD)
  let e1 = p[1] - p[0]; let e2 = p[2] - p[0]; let e3 = p[3] - p[0];
  let g1 = cross(e2, e3) / 6.0;
  let g2 = cross(e3, e1) / 6.0;
  let g3 = cross(e1, e2) / 6.0;
  let g0 = -(g1 + g2 + g3);
  let C = dot(e1, g1) - restQ[t * 4u].w;
  let wsum = dot(g0, g0) + dot(g1, g1) + dot(g2, g2) + dot(g3, g3) + P.volAlpha;
  let lam = -C / (wsum + 1e-12);
  deltas[t * 4u + 0u] = vec4f(p[0] + lam * g0 - x[0], 0.0);
  deltas[t * 4u + 1u] = vec4f(p[1] + lam * g1 - x[1], 0.0);
  deltas[t * 4u + 2u] = vec4f(p[2] + lam * g2 - x[2], 0.0);
  deltas[t * 4u + 3u] = vec4f(p[3] + lam * g3 - x[3], 0.0);
}

@compute @workgroup_size(64)
fn solveParticles(@builtin(global_invocation_id) id: vec3u) {
  let i = id.x;
  let n = arrayLength(&pos);
  if (i >= n) { return; }
  let a = inc[i]; let b = inc[i + 1u];
  var s = vec3f(0.0);
  for (var j = a; j < b; j++) { s += deltas[inc[n + 1u + j]].xyz; }
  var x = pos[i].xyz + s / f32(max(1u, b - a));
  let gw = grab[i];
  if (P.grabActive > 0.5 && gw.w > 0.0) {
    let goal = P.grabCenter.xyz + quatMat(P.grabQuat) * gw.xyz;
    x = mix(x, goal, gw.w * P.grabStiff);
  }
  if (x.y < 0.0) {
    let pen = -x.y;
    x.y = 0.0;
    let pv = prev[i].xyz;
    let dxz = vec2f(x.x - pv.x, x.z - pv.z);
    let dl = length(dxz);
    if (dl < P.friction * pen * 1.5) { x.x = pv.x; x.z = pv.z; }
    else if (dl > 0.0) { let f = min(1.0, P.friction * pen / dl); x.x -= dxz.x * f; x.z -= dxz.y * f; }
  }
  x = clamp(x, vec3f(-3.5, 0.0, -1.6), vec3f(3.5, 4.0, 3.5));
  pos[i] = vec4f(x, 0.0);
}
`;

const SKIN_WGSL = /* wgsl */ `
@group(0) @binding(0) var<storage, read> pos: array<vec4f>;
@group(0) @binding(1) var<storage, read> tets: array<vec4u>;
@group(0) @binding(2) var<storage, read> skin: array<vec4f>;
@group(0) @binding(3) var<storage, read_write> outPos: array<vec4f>;
@compute @workgroup_size(64)
fn main(@builtin(global_invocation_id) id: vec3u) {
  let v = id.x;
  if (v >= arrayLength(&skin)) { return; }
  let s = skin[v];
  let ix = tets[bitcast<u32>(s.w)];
  let b3 = 1.0 - s.x - s.y - s.z;
  let p = pos[ix.x].xyz * s.x + pos[ix.y].xyz * s.y + pos[ix.z].xyz * s.z + pos[ix.w].xyz * b3;
  outPos[v] = vec4f(p, outPos[v].w);
}`;

const NORMAL_WGSL = /* wgsl */ `
@group(0) @binding(0) var<storage, read> P: array<vec4f>;
@group(0) @binding(1) var<storage, read> idx: array<u32>;
@group(0) @binding(2) var<storage, read> adj: array<u32>;   // [nV+1 offsets | tri list]
@group(0) @binding(3) var<storage, read_write> outN: array<vec4f>;
@compute @workgroup_size(64)
fn main(@builtin(global_invocation_id) id: vec3u) {
  let v = id.x;
  let n = arrayLength(&outN);
  if (v >= n) { return; }
  var acc = vec3f(0.0);
  for (var j = adj[v]; j < adj[v + 1u]; j++) {
    let t = adj[n + 1u + j] * 3u;
    let a = P[idx[t]].xyz; let b = P[idx[t + 1u]].xyz; let c = P[idx[t + 2u]].xyz;
    acc += cross(b - a, c - a);
  }
  outN[v] = vec4f(normalize(acc + vec3f(0.0, 1e-9, 0.0)), 0.0);
}`;

const AO_WGSL = /* wgsl */ `
@group(0) @binding(0) var<storage, read> pos: array<vec4f>;
@group(0) @binding(1) var<storage, read> cl: array<u32>;    // [K+1 offsets | particle list]
@group(0) @binding(2) var<storage, read> rad: array<f32>;
@group(0) @binding(3) var<storage, read_write> outS: array<vec4f>;
@compute @workgroup_size(64)
fn main(@builtin(global_invocation_id) id: vec3u) {
  let c = id.x;
  let K = arrayLength(&rad);
  if (c >= K) { return; }
  var s = vec3f(0.0);
  for (var j = cl[c]; j < cl[c + 1u]; j++) { s += pos[cl[K + 1u + j]].xyz; }
  outS[c] = vec4f(s / f32(max(1u, cl[c + 1u] - cl[c])), rad[c]);
}`;

export const RENDER_WGSL = /* wgsl */ `
struct Frame {
  viewProj: mat4x4f,
  lightViewProj: mat4x4f,
  view: mat4x4f,
  camPos: vec4f,
  camFwd: vec4f,
  lightDir: vec4f,
  screen: vec4f,
  absorb: vec4f,
  core: vec4f,
  glow: vec4f,
  misc: vec4f,   // time, aoCount, exposure, unused
};
@group(0) @binding(0) var<uniform> F: Frame;
@group(0) @binding(1) var<storage, read> aoS: array<vec4f>;
@group(1) @binding(0) var shadowTex: texture_depth_2d;
@group(1) @binding(1) var shadowSmp: sampler_comparison;
@group(1) @binding(2) var backTex: texture_2d<f32>;
@group(1) @binding(3) var sceneTex: texture_2d<f32>;
@group(1) @binding(4) var linSmp: sampler;

struct VIn { @location(0) pos: vec4f, @location(1) nrm: vec4f };
struct VOut {
  @builtin(position) clip: vec4f,
  @location(0) wp: vec3f,
  @location(1) n: vec3f,
  @location(2) @interpolate(flat) mat: f32,
};

@vertex fn vsShadow(v: VIn) -> @builtin(position) vec4f {
  return F.lightViewProj * vec4f(v.pos.xyz, 1.0);
}
@vertex fn vsMesh(v: VIn) -> VOut {
  var o: VOut;
  o.clip = F.viewProj * vec4f(v.pos.xyz, 1.0);
  o.wp = v.pos.xyz;
  o.n = v.nrm.xyz;
  o.mat = v.pos.w;
  return o;
}
@fragment fn fsBack(i: VOut) -> @location(0) vec4f {
  return vec4f(dot(i.wp - F.camPos.xyz, F.camFwd.xyz), 0.0, 0.0, 1.0);
}

fn shadowAt(wp: vec3f, n: vec3f) -> f32 {
  let p = F.lightViewProj * vec4f(wp + n * 0.012, 1.0);
  let uv = p.xy * vec2f(0.5, -0.5) + 0.5;
  let z = p.z - 0.0015;
  let texel = 1.0 / 2048.0;
  var s = 0.0;
  for (var y = -1; y <= 1; y++) {
    for (var x = -1; x <= 1; x++) {
      s += textureSampleCompareLevel(shadowTex, shadowSmp, uv + vec2f(f32(x), f32(y)) * texel * 2.2, z);
    }
  }
  s /= 9.0;
  if (any(uv < vec2f(0.0)) || any(uv > vec2f(1.0)) || p.z > 1.0) { s = 1.0; }
  return s;
}

fn contactAO(p: vec3f, n: vec3f) -> f32 {
  var occ = 0.0;
  let cnt = u32(F.misc.y);
  for (var i = 0u; i < cnt; i++) {
    let s = aoS[i];
    let d = s.xyz - p;
    let l = max(length(d), s.w * 0.6);
    occ += max(dot(n, d / l), 0.0) * (s.w * s.w) / (l * l);
  }
  return clamp(1.0 - occ * 0.55, 0.0, 1.0);
}

fn env(d: vec3f) -> vec3f {
  var c = mix(vec3f(0.62, 0.6, 0.58), vec3f(1.0, 0.99, 0.97), smoothstep(-0.25, 0.7, d.y));
  let k = dot(d, normalize(vec3f(-0.35, 1.0, 0.55)));
  c += vec3f(7.0, 6.9, 6.6) * smoothstep(0.94, 0.975, k);
  let r = dot(d, normalize(vec3f(1.0, 0.3, -0.45)));
  c += vec3f(2.6, 2.75, 3.0) * smoothstep(0.955, 0.985, r);
  let f = dot(d, normalize(vec3f(0.2, 0.25, 1.0)));
  c += vec3f(0.9) * smoothstep(0.9, 0.99, f);
  return c;
}

fn ggx(N: vec3f, V: vec3f, L: vec3f, rough: f32) -> f32 {
  let H = normalize(L + V);
  let a = rough * rough;
  let nh = max(dot(N, H), 0.0);
  let dd = nh * nh * (a * a - 1.0) + 1.0;
  let D = a * a / (3.14159 * dd * dd);
  let nl = max(dot(N, L), 0.0);
  let nv = max(dot(N, V), 0.05);
  let k = a * 0.5;
  let G = nl / (nl * (1.0 - k) + k) * nv / (nv * (1.0 - k) + k);
  return D * G / (4.0 * nv) ;
}

fn transmitTint() -> vec3f { return exp(-F.absorb.rgb * F.absorb.w * 0.22); }

@fragment fn fsScene(i: VOut) -> @location(0) vec4f {
  let N = normalize(i.n);
  let L = F.lightDir.xyz;
  let V = normalize(F.camPos.xyz - i.wp);
  let s = shadowAt(i.wp, N);
  var col: vec3f;
  if (i.mat > 8.5) {
    // pale studio sweep
    let ao = contactAO(i.wp, N);
    let ndl = max(dot(N, L), 0.0);
    let lightCol = mix(transmitTint() * 0.62 + 0.08, vec3f(1.0), s);
    let base = vec3f(0.95, 0.935, 0.915);
    let amb = vec3f(0.5, 0.51, 0.55) * (0.55 + 0.45 * ao) * ao;
    col = base * (amb + lightCol * ndl * 1.05 * mix(1.0, ao, 0.4));
    col *= mix(1.0, 0.8, smoothstep(0.3, 5.0, i.wp.y));
    col *= 1.0 - 0.3 * smoothstep(2.5, 9.0, length(i.wp.xz - vec2f(0.0, 0.6)));
  } else if (i.mat < 1.5) {
    // inner jelly core
    let wrap = max((dot(N, L) + 0.6) / 1.6, 0.0);
    col = F.core.rgb * (0.3 + 1.1 * wrap * mix(0.35, 1.0, s));
    col += vec3f(1.0) * ggx(N, V, L, 0.3) * s * 0.25;
  } else if (i.mat < 2.5) {
    // iris: glossy green-gold glass
    let fr = 0.04 + 0.96 * pow(1.0 - max(dot(N, V), 0.0), 5.0);
    let wrap = max((dot(N, L) + 0.4) / 1.4, 0.0);
    let iris = mix(vec3f(0.18, 0.42, 0.04), vec3f(0.85, 0.78, 0.12), smoothstep(-0.3, 0.6, dot(N, L)));
    col = iris * (0.25 + 0.9 * wrap) + env(reflect(-V, N)) * mix(0.05, 1.0, fr) + ggx(N, V, L, 0.1) * s * 2.5;
  } else if (i.mat < 3.5) {
    // pink bits: nose, inner ears
    let wrap = max((dot(N, L) + 0.5) / 1.5, 0.0);
    col = vec3f(1.0, 0.42, 0.55) * (0.35 + 0.85 * wrap) + ggx(N, V, L, 0.25) * s * 0.6;
  } else if (i.mat < 4.5) {
    // pupil: slit, very dark and glossy
    let fr = 0.04 + 0.96 * pow(1.0 - max(dot(N, V), 0.0), 5.0);
    col = vec3f(0.008) + env(reflect(-V, N)) * mix(0.04, 0.8, fr) + ggx(N, V, L, 0.08) * s * 3.0;
  } else if (i.mat < 5.5) {
    // whiskers
    let wrap = max((dot(N, L) + 0.7) / 1.7, 0.0);
    col = vec3f(0.98, 0.96, 0.92) * (0.55 + 0.6 * wrap * mix(0.5, 1.0, s));
  } else {
    // air bubbles: bright rims, clear-ish centre tinted by the core
    let fr = pow(1.0 - max(dot(N, V), 0.0), 1.5);
    col = mix(vec3f(1.05, 1.03, 1.0), vec3f(2.2), fr) + ggx(N, V, L, 0.15) * s * 0.8;
  }
  return vec4f(col, 1.0);
}

@fragment fn fsShell(i: VOut) -> @location(0) vec4f {
  let N = normalize(i.n);
  let V = normalize(F.camPos.xyz - i.wp);
  let L = F.lightDir.xyz;
  let s = shadowAt(i.wp, N);
  let front = dot(i.wp - F.camPos.xyz, F.camFwd.xyz);
  let back = textureLoad(backTex, vec2i(i.clip.xy), 0).r;
  var T = back - front;
  if (back <= 0.0) { T = 0.03; }
  T = clamp(T, 0.0, 2.0);

  // refraction: bend the screen lookup by the view-space normal, a bit more for thick jelly
  let nv = (F.view * vec4f(N, 0.0)).xyz;
  let uv = i.clip.xy * F.screen.zw;
  let off = vec2f(-nv.x, nv.y) * (0.012 + 0.035 * T);
  let refr = vec3f(
    textureSampleLevel(sceneTex, linSmp, uv + off * 0.96, 0.0).r,
    textureSampleLevel(sceneTex, linSmp, uv + off, 0.0).g,
    textureSampleLevel(sceneTex, linSmp, uv + off * 1.05, 0.0).b);

  // Beer–Lambert absorption through the measured thickness
  let trans = exp(-F.absorb.rgb * F.absorb.w * T);
  let fr = 0.03 + 0.97 * pow(1.0 - max(dot(N, V), 0.0), 5.0);
  let wrap = max((dot(N, L) + 0.5) / 1.5, 0.0);
  let thin = exp(-T * 14.0);
  let glow = F.glow.rgb * thin * (0.3 + 0.7 * s) * 0.3;
  let scatter = F.glow.rgb * (1.0 - trans) * (0.03 + 0.12 * wrap * mix(0.4, 1.0, s));
  let refl = env(reflect(-V, N));
  let spec = ggx(N, V, L, 0.11) * s * 3.2;
  let col = refr * trans * (1.0 - fr) + scatter + glow + refl * fr + spec;
  return vec4f(col, 1.0);
}

struct FsOut { @builtin(position) clip: vec4f, @location(0) uv: vec2f };
@vertex fn vsFull(@builtin(vertex_index) vi: u32) -> FsOut {
  var o: FsOut;
  let p = vec2f(f32((vi << 1u) & 2u), f32(vi & 2u));
  o.clip = vec4f(p * 2.0 - 1.0, 0.0, 1.0);
  o.uv = vec2f(p.x, 1.0 - p.y);
  return o;
}
@fragment fn fsBlit(i: FsOut) -> @location(0) vec4f {
  return textureSampleLevel(sceneTex, linSmp, i.uv, 0.0);
}
`;

const TONEMAP_WGSL = /* wgsl */ `
@group(0) @binding(0) var hdr: texture_2d<f32>;
@group(0) @binding(1) var smp: sampler;
@group(0) @binding(2) var<uniform> U: vec4f; // exposure, time, w, h
struct FsOut { @builtin(position) clip: vec4f, @location(0) uv: vec2f };
@vertex fn vs(@builtin(vertex_index) vi: u32) -> FsOut {
  var o: FsOut;
  let p = vec2f(f32((vi << 1u) & 2u), f32(vi & 2u));
  o.clip = vec4f(p * 2.0 - 1.0, 0.0, 1.0);
  o.uv = vec2f(p.x, 1.0 - p.y);
  return o;
}
// Khronos PBR Neutral tone mapping
fn neutral(c0: vec3f) -> vec3f {
  let start = 0.76; let desat = 0.15;
  let x = min(c0.r, min(c0.g, c0.b));
  let offset = select(0.04, x - 6.25 * x * x, x < 0.08);
  var c = c0 - offset;
  let peak = max(c.r, max(c.g, c.b));
  if (peak < start) { return c; }
  let d = 1.0 - start;
  let np = 1.0 - d * d / (peak + d - start);
  c *= np / peak;
  let g = 1.0 - 1.0 / (desat * (peak - np) + 1.0);
  return mix(c, vec3f(np), g);
}
fn srgb(c: vec3f) -> vec3f {
  return select(1.055 * pow(c, vec3f(1.0 / 2.4)) - 0.055, c * 12.92, c <= vec3f(0.0031308));
}
@fragment fn fs(i: FsOut) -> @location(0) vec4f {
  var c = textureSampleLevel(hdr, smp, i.uv, 0.0).rgb * U.x;
  c = min(c, vec3f(24.0));
  c = clamp(neutral(c), vec3f(0.0), vec3f(1.0));
  let v = i.uv - 0.5;
  c *= 1.0 - 0.22 * dot(v, v) * 1.6;
  let n = fract(sin(dot(i.clip.xy + U.y, vec2f(12.9898, 78.233))) * 43758.5453) - 0.5;
  return vec4f(srgb(c) + n / 255.0, 1.0);
}`;

export async function createWebGPU(canvas, geo, backdrop) {
  if (!navigator.gpu) throw new Error('no navigator.gpu');
  const adapter = await navigator.gpu.requestAdapter({ powerPreference: 'high-performance' });
  if (!adapter) throw new Error('no adapter');
  const device = await adapter.requestDevice();
  device.addEventListener('uncapturederror', (e) => console.error('WebGPU error:', e.error.message));
  device.pushErrorScope('validation');
  const ctx = canvas.getContext('webgpu');
  const format = navigator.gpu.getPreferredCanvasFormat();
  const CAPTURE = /[?&]capture/.test(location.search); // headless test hook: render offscreen, read pixels back
  if (!CAPTURE) ctx.configure({ device, format, alphaMode: 'opaque' });

  const S = GPUBufferUsage.STORAGE, CD = GPUBufferUsage.COPY_DST, CS = GPUBufferUsage.COPY_SRC;
  const buf = (data, usage) => {
    const b = device.createBuffer({ size: Math.max(16, (data.byteLength + 3) & ~3), usage, mappedAtCreation: true });
    new data.constructor(b.getMappedRange()).set(data);
    b.unmap();
    return b;
  };
  const nP = geo.particles.length / 3, nT = geo.tets.length / 4, nV = geo.position.length / 3;
  const p4 = new Float32Array(nP * 4);
  for (let i = 0; i < nP; i++) p4.set(geo.particles.subarray(i * 3, i * 3 + 3), i * 4);
  const restP4 = p4.slice();
  const posBuf = buf(p4, S | CD | CS);
  const prevBuf = buf(p4, S | CD);
  const tetBuf = buf(geo.tets, S);
  const restBuf = buf(geo.restQ, S);
  const qInit = new Float32Array(nT * 4);
  for (let t = 0; t < nT; t++) qInit[t * 4 + 3] = 1;
  const quatBuf = buf(qInit, S | CD);
  const deltaBuf = device.createBuffer({ size: nT * 64, usage: S });
  const inc = new Uint32Array(geo.incOffsets.length + geo.incList.length);
  inc.set(geo.incOffsets); inc.set(geo.incList, geo.incOffsets.length);
  const incBuf = buf(inc, S);
  const grabBuf = device.createBuffer({ size: nP * 16, usage: S | CD });
  const simU = device.createBuffer({ size: 112, usage: GPUBufferUsage.UNIFORM | CD });
  const simU0 = device.createBuffer({ size: 112, usage: GPUBufferUsage.UNIFORM | CD });

  // render vertex data (written by compute every frame)
  const vp = new Float32Array(nV * 4);
  for (let i = 0; i < nV; i++) { vp.set(geo.position.subarray(i * 3, i * 3 + 3), i * 4); vp[i * 4 + 3] = geo.material[i]; }
  const vPosBuf = buf(vp, S | GPUBufferUsage.VERTEX);
  const vNrmBuf = device.createBuffer({ size: nV * 16, usage: S | GPUBufferUsage.VERTEX });
  const idxBuf = buf(geo.index, S | GPUBufferUsage.INDEX);
  const skinBuf = buf(geo.skin, S);
  const adj = new Uint32Array(geo.adjOffsets.length + geo.adjList.length);
  adj.set(geo.adjOffsets); adj.set(geo.adjList, geo.adjOffsets.length);
  const adjBuf = buf(adj, S);
  const cl = new Uint32Array(geo.ao.offsets.length + geo.ao.list.length);
  cl.set(geo.ao.offsets); cl.set(geo.ao.list, geo.ao.offsets.length);
  const clBuf = buf(cl, S);
  const radBuf = buf(geo.ao.radius, S);
  const aoBuf = device.createBuffer({ size: geo.ao.K * 16, usage: S });

  // backdrop (sweep) buffers
  const bdPos = buf(backdrop.pos, GPUBufferUsage.VERTEX);
  const bdNrm = buf(backdrop.nrm, GPUBufferUsage.VERTEX);
  const bdIdx = buf(backdrop.index, GPUBufferUsage.INDEX);

  // ---- compute pipelines ----
  const simMod = device.createShaderModule({ code: SIM_WGSL });
  const ro = { type: 'read-only-storage' }, rw = { type: 'storage' };
  const simLayout = device.createBindGroupLayout({
    entries: [{ type: 'uniform' }, rw, rw, ro, ro, rw, rw, ro, ro].map((b, i) => ({ binding: i, visibility: GPUShaderStage.COMPUTE, buffer: b })),
  });
  const simPL = device.createPipelineLayout({ bindGroupLayouts: [simLayout] });
  const cp = (module, entryPoint, layout = 'auto') => device.createComputePipeline({ layout, compute: { module, entryPoint } });
  const pPredict = cp(simMod, 'predict', simPL), pTets = cp(simMod, 'solveTets', simPL), pParts = cp(simMod, 'solveParticles', simPL);
  const simBG = (u) => device.createBindGroup({
    layout: simLayout,
    entries: [u, posBuf, prevBuf, tetBuf, restBuf, quatBuf, deltaBuf, incBuf, grabBuf].map((b, i) => ({ binding: i, resource: { buffer: b } })),
  });
  const bgSim = simBG(simU), bgSim0 = simBG(simU0);
  const pSkin = cp(device.createShaderModule({ code: SKIN_WGSL }), 'main');
  const pNrm = cp(device.createShaderModule({ code: NORMAL_WGSL }), 'main');
  const pAO = cp(device.createShaderModule({ code: AO_WGSL }), 'main');
  const bgFor = (pipe, bufs) => device.createBindGroup({ layout: pipe.getBindGroupLayout(0), entries: bufs.map((b, i) => ({ binding: i, resource: { buffer: b } })) });
  const bgSkin = bgFor(pSkin, [posBuf, tetBuf, skinBuf, vPosBuf]);
  const bgNrm = bgFor(pNrm, [vPosBuf, idxBuf, adjBuf, vNrmBuf]);
  const bgAO = bgFor(pAO, [posBuf, clBuf, radBuf, aoBuf]);

  // ---- render pipelines ----
  const rMod = device.createShaderModule({ code: RENDER_WGSL });
  const frameU = device.createBuffer({ size: 320, usage: GPUBufferUsage.UNIFORM | CD });
  const L0 = device.createBindGroupLayout({
    entries: [
      { binding: 0, visibility: GPUShaderStage.VERTEX | GPUShaderStage.FRAGMENT, buffer: { type: 'uniform' } },
      { binding: 1, visibility: GPUShaderStage.FRAGMENT, buffer: { type: 'read-only-storage' } },
    ],
  });
  const L1scene = device.createBindGroupLayout({
    entries: [
      { binding: 0, visibility: GPUShaderStage.FRAGMENT, texture: { sampleType: 'depth' } },
      { binding: 1, visibility: GPUShaderStage.FRAGMENT, sampler: { type: 'comparison' } },
    ],
  });
  const L1shell = device.createBindGroupLayout({
    entries: [
      { binding: 0, visibility: GPUShaderStage.FRAGMENT, texture: { sampleType: 'depth' } },
      { binding: 1, visibility: GPUShaderStage.FRAGMENT, sampler: { type: 'comparison' } },
      { binding: 2, visibility: GPUShaderStage.FRAGMENT, texture: { sampleType: 'unfilterable-float' } },
      { binding: 3, visibility: GPUShaderStage.FRAGMENT, texture: { sampleType: 'float' } },
      { binding: 4, visibility: GPUShaderStage.FRAGMENT, sampler: { type: 'filtering' } },
    ],
  });
  const bg0 = device.createBindGroup({ layout: L0, entries: [{ binding: 0, resource: { buffer: frameU } }, { binding: 1, resource: { buffer: aoBuf } }] });
  const vbuffers = [
    { arrayStride: 16, attributes: [{ shaderLocation: 0, offset: 0, format: 'float32x4' }] },
    { arrayStride: 16, attributes: [{ shaderLocation: 1, offset: 0, format: 'float32x4' }] },
  ];
  const HDR = 'rgba16float';
  const pipe = (layouts, vs, fs, targets, cull, depth) => device.createRenderPipeline({
    layout: device.createPipelineLayout({ bindGroupLayouts: layouts }),
    vertex: { module: rMod, entryPoint: vs, buffers: vs === 'vsFull' ? [] : vbuffers },
    fragment: fs ? { module: rMod, entryPoint: fs, targets } : undefined,
    primitive: { topology: 'triangle-list', cullMode: cull },
    depthStencil: depth,
  });
  const pShadow = pipe([L0], 'vsShadow', null, [], 'none', { format: 'depth32float', depthWriteEnabled: true, depthCompare: 'less', depthBias: 2, depthBiasSlopeScale: 2 });
  const pBack = pipe([L0], 'vsMesh', 'fsBack', [{ format: 'r32float' }], 'front', { format: 'depth24plus', depthWriteEnabled: true, depthCompare: 'less' });
  const pScene = pipe([L0, L1scene], 'vsMesh', 'fsScene', [{ format: HDR }], 'back', { format: 'depth24plus', depthWriteEnabled: true, depthCompare: 'less' });
  const pBlit = pipe([L0, L1shell], 'vsFull', 'fsBlit', [{ format: HDR }], 'none', { format: 'depth24plus', depthWriteEnabled: false, depthCompare: 'always' });
  const pShell = pipe([L0, L1shell], 'vsMesh', 'fsShell', [{ format: HDR }], 'back', { format: 'depth24plus', depthWriteEnabled: true, depthCompare: 'less' });
  const tmMod = device.createShaderModule({ code: TONEMAP_WGSL });
  const pTone = device.createRenderPipeline({
    layout: 'auto',
    vertex: { module: tmMod, entryPoint: 'vs' },
    fragment: { module: tmMod, entryPoint: 'fs', targets: [{ format: CAPTURE ? 'rgba8unorm' : format }] },
    primitive: { topology: 'triangle-list' },
  });
  const toneU = device.createBuffer({ size: 16, usage: GPUBufferUsage.UNIFORM | CD });

  const shadowTex = device.createTexture({ size: [2048, 2048], format: 'depth32float', usage: GPUTextureUsage.RENDER_ATTACHMENT | GPUTextureUsage.TEXTURE_BINDING });
  const cmpSmp = device.createSampler({ compare: 'less', magFilter: 'linear', minFilter: 'linear' });
  const linSmp = device.createSampler({ magFilter: 'linear', minFilter: 'linear', addressModeU: 'clamp-to-edge', addressModeV: 'clamp-to-edge' });
  const bgScene1 = device.createBindGroup({ layout: L1scene, entries: [{ binding: 0, resource: shadowTex.createView() }, { binding: 1, resource: cmpSmp }] });

  let capTex, capBuf;
  let W = 0, H = 0, depthTex, backTex, hdrA, hdrB, bgShell1, bgTone;
  const ensureSize = () => {
    const w = canvas.width, h = canvas.height;
    if (w === W && h === H) return;
    W = w; H = h;
    for (const t of [depthTex, backTex, hdrA, hdrB]) t && t.destroy();
    const RA = GPUTextureUsage.RENDER_ATTACHMENT, TB = GPUTextureUsage.TEXTURE_BINDING;
    depthTex = device.createTexture({ size: [w, h], format: 'depth24plus', usage: RA });
    backTex = device.createTexture({ size: [w, h], format: 'r32float', usage: RA | TB });
    hdrA = device.createTexture({ size: [w, h], format: HDR, usage: RA | TB });
    hdrB = device.createTexture({ size: [w, h], format: HDR, usage: RA | TB });
    if (CAPTURE) {
      capTex = device.createTexture({ size: [w, h], format: 'rgba8unorm', usage: RA | GPUTextureUsage.COPY_SRC });
      capBuf = device.createBuffer({ size: Math.ceil((w * 4) / 256) * 256 * h, usage: GPUBufferUsage.MAP_READ | GPUBufferUsage.COPY_DST });
    }
    bgShell1 = device.createBindGroup({
      layout: L1shell,
      entries: [
        { binding: 0, resource: shadowTex.createView() }, { binding: 1, resource: cmpSmp },
        { binding: 2, resource: backTex.createView() }, { binding: 3, resource: hdrA.createView() }, { binding: 4, resource: linSmp },
      ],
    });
    bgTone = device.createBindGroup({
      layout: pTone.getBindGroupLayout(0),
      entries: [{ binding: 0, resource: hdrB.createView() }, { binding: 1, resource: linSmp }, { binding: 2, resource: { buffer: toneU } }],
    });
  };

  // particle readback for picking
  const readBuf = [0, 1].map(() => device.createBuffer({ size: nP * 16, usage: GPUBufferUsage.MAP_READ | CD }));
  const readBusy = [false, false];
  let readIdx = 0;
  const particles = new Float32Array(geo.particles);

  const initErr = await device.popErrorScope();
  if (initErr) { device.destroy(); throw new Error(initErr.message); }
  let lost = false;
  device.lost.then((info) => { lost = true; console.warn('WebGPU device lost', info.reason, info.message); });

  const simData = new Float32Array(28);
  const writeSim = (u, p, first) => {
    const dt = p.dt / p.substeps;
    simData.set([dt, p.gravity, p.stiffness, p.volCompliance / (dt * dt), p.damping, p.friction, p.grab.active ? 1 : 0, p.grab.stiffness]);
    simData.set([...p.grab.center, 0], 8);
    simData.set(p.grab.quat, 12);
    const im = first && p.impulse ? p.impulse : [0, -100, 0, 0, 0, 0, 0, 0, 0, 0];
    simData.set([im[0], im[1], im[2], im[3]], 16);
    simData.set([im[4], im[5], im[6], first ? p.shift || 0 : 0], 20);
    simData.set([im[7] || 0, im[8] || 0, im[9] || 0, 0], 24);
    device.queue.writeBuffer(u, 0, simData);
  };

  return {
    name: 'WebGPU',
    get lost() { return lost; },
    particles,
    setGrab(arr) { device.queue.writeBuffer(grabBuf, 0, arr); },
    reset() {
      device.queue.writeBuffer(posBuf, 0, restP4);
      device.queue.writeBuffer(prevBuf, 0, restP4);
      device.queue.writeBuffer(quatBuf, 0, qInit);
    },
    frame(p, cam) {
      ensureSize();
      writeSim(simU, p, false);
      writeSim(simU0, p, true);
      const enc = device.createCommandEncoder();
      const cpass = enc.beginComputePass();
      const gP = Math.ceil(nP / 64), gT = Math.ceil(nT / 64);
      for (let s = 0; s < p.substeps; s++) {
        cpass.setBindGroup(0, s === 0 ? bgSim0 : bgSim);
        cpass.setPipeline(pPredict); cpass.dispatchWorkgroups(gP);
        cpass.setPipeline(pTets); cpass.dispatchWorkgroups(gT);
        cpass.setPipeline(pParts); cpass.dispatchWorkgroups(gP);
      }
      cpass.setPipeline(pSkin); cpass.setBindGroup(0, bgSkin); cpass.dispatchWorkgroups(Math.ceil(nV / 64));
      cpass.setPipeline(pNrm); cpass.setBindGroup(0, bgNrm); cpass.dispatchWorkgroups(Math.ceil(nV / 64));
      cpass.setPipeline(pAO); cpass.setBindGroup(0, bgAO); cpass.dispatchWorkgroups(Math.ceil(geo.ao.K / 64));
      cpass.end();

      // frame uniforms
      const f = new Float32Array(80);
      f.set(cam.viewProj, 0); f.set(cam.lightViewProj, 16); f.set(cam.view, 32);
      f.set([...cam.pos, 1], 48); f.set([...cam.fwd, 0], 52); f.set([...cam.light, 0], 56);
      f.set([W, H, 1 / W, 1 / H], 60);
      f.set(cam.flavor.absorb, 64); f.set(cam.flavor.core, 68); f.set(cam.flavor.glow, 72);
      f.set([cam.time, geo.ao.K, 1, 0], 76);
      device.queue.writeBuffer(frameU, 0, f);
      device.queue.writeBuffer(toneU, 0, new Float32Array([cam.exposure, (cam.time * 60) % 97, W, H]));

      const drawCat = (pass, shellOnly, coreOnly) => {
        pass.setVertexBuffer(0, vPosBuf); pass.setVertexBuffer(1, vNrmBuf);
        pass.setIndexBuffer(idxBuf, 'uint32');
        if (shellOnly) pass.drawIndexed(geo.shellIndexCount, 1, 0);
        else if (coreOnly) pass.drawIndexed(geo.index.length - geo.shellIndexCount, 1, geo.shellIndexCount);
      };
      // 1. shadow map
      let pass = enc.beginRenderPass({ colorAttachments: [], depthStencilAttachment: { view: shadowTex.createView(), depthClearValue: 1, depthLoadOp: 'clear', depthStoreOp: 'store' } });
      pass.setPipeline(pShadow); pass.setBindGroup(0, bg0); drawCat(pass, true);
      pass.end();
      // 2. back faces → thickness
      pass = enc.beginRenderPass({
        colorAttachments: [{ view: backTex.createView(), clearValue: [0, 0, 0, 0], loadOp: 'clear', storeOp: 'store' }],
        depthStencilAttachment: { view: depthTex.createView(), depthClearValue: 1, depthLoadOp: 'clear', depthStoreOp: 'store' },
      });
      pass.setPipeline(pBack); pass.setBindGroup(0, bg0); drawCat(pass, true);
      pass.end();
      // 3. studio sweep + jelly core + eyes
      pass = enc.beginRenderPass({
        colorAttachments: [{ view: hdrA.createView(), clearValue: [0.8, 0.8, 0.8, 1], loadOp: 'clear', storeOp: 'store' }],
        depthStencilAttachment: { view: depthTex.createView(), depthClearValue: 1, depthLoadOp: 'clear', depthStoreOp: 'store' },
      });
      pass.setPipeline(pScene); pass.setBindGroup(0, bg0); pass.setBindGroup(1, bgScene1);
      pass.setVertexBuffer(0, bdPos); pass.setVertexBuffer(1, bdNrm); pass.setIndexBuffer(bdIdx, 'uint32');
      pass.drawIndexed(backdrop.index.length);
      drawCat(pass, false, true);
      pass.end();
      // 4. outer jelly: refraction of pass 3, absorption, glow, reflections
      pass = enc.beginRenderPass({
        colorAttachments: [{ view: hdrB.createView(), clearValue: [0, 0, 0, 1], loadOp: 'clear', storeOp: 'store' }],
        depthStencilAttachment: { view: depthTex.createView(), depthLoadOp: 'load', depthStoreOp: 'store' },
      });
      pass.setBindGroup(0, bg0); pass.setBindGroup(1, bgShell1);
      pass.setPipeline(pBlit); pass.draw(3);
      pass.setPipeline(pShell); drawCat(pass, true);
      pass.end();
      // 5. tone map
      pass = enc.beginRenderPass({ colorAttachments: [{ view: CAPTURE ? capTex.createView() : ctx.getCurrentTexture().createView(), clearValue: [1, 1, 1, 1], loadOp: 'clear', storeOp: 'store' }] });
      pass.setPipeline(pTone); pass.setBindGroup(0, bgTone); pass.draw(3);
      pass.end();

      // async particle readback (for picking)
      const rb = readIdx;
      if (CAPTURE && globalThis.__capture && capBuf.mapState === 'unmapped') {
        const bpr = Math.ceil((W * 4) / 256) * 256;
        enc.copyTextureToBuffer({ texture: capTex }, { buffer: capBuf, bytesPerRow: bpr }, [W, H]);
        globalThis.__capture = false;
        const cw = W, ch = H;
        queueMicrotask(() => capBuf.mapAsync(GPUMapMode.READ).then(() => {
          const src = new Uint8Array(capBuf.getMappedRange());
          const img = new ImageData(cw, ch);
          for (let y = 0; y < ch; y++) img.data.set(src.subarray(y * bpr, y * bpr + cw * 4), y * cw * 4);
          capBuf.unmap();
          globalThis.__pixels = img;
        }));
      }
      if (!readBusy[rb]) enc.copyBufferToBuffer(posBuf, 0, readBuf[rb], 0, nP * 16);
      device.queue.submit([enc.finish()]);
      if (!readBusy[rb]) {
        readBusy[rb] = true;
        readBuf[rb].mapAsync(GPUMapMode.READ).then(() => {
          const a = new Float32Array(readBuf[rb].getMappedRange());
          for (let i = 0; i < nP; i++) { particles[i * 3] = a[i * 4]; particles[i * 3 + 1] = a[i * 4 + 1]; particles[i * 3 + 2] = a[i * 4 + 2]; }
          readBuf[rb].unmap();
          readBusy[rb] = false;
        }).catch(() => { readBusy[rb] = false; });
        readIdx = 1 - readIdx;
      }
    },
  };
}
