// Jelly Cat — geometry: signed-distance cat → surface-nets meshes + snapped tet lattice.
// Everything here runs once at startup on the CPU. No libraries.

// ---------- SDF primitives ----------
const hypot3 = (x, y, z) => Math.sqrt(x * x + y * y + z * z);

function sdEllipsoid(x, y, z, cx, cy, cz, rx, ry, rz) {
  const px = (x - cx) / rx, py = (y - cy) / ry, pz = (z - cz) / rz;
  const k0 = hypot3(px, py, pz);
  const k1 = hypot3(px / rx, py / ry, pz / rz);
  return k1 < 1e-9 ? -Math.min(rx, ry, rz) : (k0 * (k0 - 1)) / k1;
}
function sdSphere(x, y, z, cx, cy, cz, r) {
  return hypot3(x - cx, y - cy, z - cz) - r;
}
// tapered capsule (good-enough round cone)
function sdCone(x, y, z, ax, ay, az, bx, by, bz, ra, rb) {
  const pax = x - ax, pay = y - ay, paz = z - az;
  const bax = bx - ax, bay = by - ay, baz = bz - az;
  let h = (pax * bax + pay * bay + paz * baz) / (bax * bax + bay * bay + baz * baz);
  h = h < 0 ? 0 : h > 1 ? 1 : h;
  return hypot3(pax - bax * h, pay - bay * h, paz - baz * h) - (ra + (rb - ra) * h);
}
function smin(a, b, k) {
  const h = Math.max(k - Math.abs(a - b), 0) / k;
  return Math.min(a, b) - h * h * k * 0.25;
}

// Tail: a curl that wraps around the cat's right side and rests on the floor.
const TAIL = [
  [-0.62, 0.24, 0.0, 0.075],
  [-0.86, 0.12, 0.1, 0.07],
  [-0.82, 0.075, 0.38, 0.066],
  [-0.52, 0.068, 0.54, 0.062],
  [-0.14, 0.064, 0.58, 0.058],
  [0.2, 0.062, 0.5, 0.052],
];

// The cat, lying on its belly (a "loaf" with its head up), facing +x.
export function catSDF(x, y, z) {
  const az = Math.abs(z);
  // body: a loaf with hips
  let d = sdEllipsoid(x, y, z, -0.04, 0.29, 0, 0.55, 0.275, 0.3);
  d = smin(d, sdSphere(x, y, z, -0.36, 0.3, 0, 0.26), 0.14); // rump
  d = smin(d, sdEllipsoid(x, y, az, -0.3, 0.24, 0.17, 0.25, 0.22, 0.17), 0.12); // hips / haunches
  d = smin(d, sdEllipsoid(x, y, z, 0.3, 0.33, 0, 0.26, 0.27, 0.27), 0.12); // chest
  // head
  let head = sdEllipsoid(x, y, z, 0.64, 0.64, 0, 0.235, 0.215, 0.255);
  head = smin(head, sdEllipsoid(x, y, z, 0.72, 0.565, 0, 0.15, 0.115, 0.215), 0.08); // cheeks
  head = smin(head, sdSphere(x, y, az, 0.83, 0.572, 0.045, 0.058), 0.04); // whisker pads
  head = smin(head, sdSphere(x, y, z, 0.8, 0.51, 0, 0.045), 0.05); // chin
  head = smin(head, sdCone(x, y, az, 0.59, 0.78, 0.125, 0.62, 0.955, 0.18, 0.092, 0.024), 0.045); // ears
  d = smin(d, head, 0.1);
  // front legs, tucked forward
  d = smin(d, sdCone(x, y, az, 0.38, 0.09, 0.15, 0.76, 0.072, 0.155, 0.078, 0.074), 0.07);
  // hind legs, folded along the belly
  d = smin(d, sdCone(x, y, az, -0.4, 0.08, 0.255, -0.05, 0.064, 0.29, 0.072, 0.066), 0.06);
  // tail
  let t = 1e9;
  for (let i = 0; i < TAIL.length - 1; i++) {
    const a = TAIL[i], b = TAIL[i + 1];
    t = Math.min(t, sdCone(x, y, z, a[0], a[1], a[2], b[0], b[1], b[2], a[3], b[3]));
  }
  d = smin(d, t, 0.06);
  return d;
}

export function gradient(sdf, x, y, z, e = 1e-3) {
  const gx = sdf(x + e, y, z) - sdf(x - e, y, z);
  const gy = sdf(x, y + e, z) - sdf(x, y - e, z);
  const gz = sdf(x, y, z + e) - sdf(x, y, z - e);
  const l = hypot3(gx, gy, gz) || 1;
  return [gx / l, gy / l, gz / l];
}

// ---------- Surface nets ----------
export function surfaceNets(sdf, bmin, bmax, step) {
  const nx = Math.ceil((bmax[0] - bmin[0]) / step) + 1;
  const ny = Math.ceil((bmax[1] - bmin[1]) / step) + 1;
  const nz = Math.ceil((bmax[2] - bmin[2]) / step) + 1;
  const vals = new Float32Array(nx * ny * nz);
  const P = (i, j, k) => i + nx * (j + ny * k);
  for (let k = 0; k < nz; k++)
    for (let j = 0; j < ny; j++)
      for (let i = 0; i < nx; i++)
        vals[P(i, j, k)] = sdf(bmin[0] + i * step, bmin[1] + j * step, bmin[2] + k * step);

  const cellVert = new Int32Array((nx - 1) * (ny - 1) * (nz - 1)).fill(-1);
  const C = (i, j, k) => i + (nx - 1) * (j + (ny - 1) * k);
  const pos = [];
  const corner = new Float32Array(8);
  const EDGES = [
    [0, 1], [2, 3], [4, 5], [6, 7], [0, 2], [1, 3], [4, 6], [5, 7], [0, 4], [1, 5], [2, 6], [3, 7],
  ];
  const co = (c) => [c & 1, (c >> 1) & 1, (c >> 2) & 1];
  for (let k = 0; k < nz - 1; k++)
    for (let j = 0; j < ny - 1; j++)
      for (let i = 0; i < nx - 1; i++) {
        let mask = 0;
        for (let c = 0; c < 8; c++) {
          const [a, b, e] = co(c);
          corner[c] = vals[P(i + a, j + b, k + e)];
          if (corner[c] < 0) mask |= 1 << c;
        }
        if (mask === 0 || mask === 255) continue;
        let sx = 0, sy = 0, sz = 0, n = 0;
        for (const [a, b] of EDGES) {
          const va = corner[a], vb = corner[b];
          if (va < 0 === vb < 0) continue;
          const t = va / (va - vb);
          const A = co(a), B = co(b);
          sx += A[0] + (B[0] - A[0]) * t;
          sy += A[1] + (B[1] - A[1]) * t;
          sz += A[2] + (B[2] - A[2]) * t;
          n++;
        }
        cellVert[C(i, j, k)] = pos.length / 3;
        pos.push(bmin[0] + (i + sx / n) * step, bmin[1] + (j + sy / n) * step, bmin[2] + (k + sz / n) * step);
      }

  const idx = [];
  const quad = (a, b, c, d) => {
    if (a < 0 || b < 0 || c < 0 || d < 0) return;
    idx.push(a, b, c, a, c, d);
  };
  for (let k = 1; k < nz - 1; k++)
    for (let j = 1; j < ny - 1; j++)
      for (let i = 1; i < nx - 1; i++) {
        const v0 = vals[P(i, j, k)] < 0;
        if (i < nx - 1 && v0 !== vals[P(i + 1, j, k)] < 0)
          quad(cellVert[C(i, j - 1, k - 1)], cellVert[C(i, j, k - 1)], cellVert[C(i, j, k)], cellVert[C(i, j - 1, k)]);
        if (j < ny - 1 && v0 !== vals[P(i, j + 1, k)] < 0)
          quad(cellVert[C(i - 1, j, k - 1)], cellVert[C(i, j, k - 1)], cellVert[C(i, j, k)], cellVert[C(i - 1, j, k)]);
        if (k < nz - 1 && v0 !== vals[P(i, j, k + 1)] < 0)
          quad(cellVert[C(i - 1, j - 1, k)], cellVert[C(i, j - 1, k)], cellVert[C(i, j, k)], cellVert[C(i - 1, j, k)]);
      }

  const position = new Float32Array(pos);
  const index = new Uint32Array(idx);
  // Fix winding so every triangle faces outward (along the SDF gradient).
  for (let t = 0; t < index.length; t += 3) {
    const a = index[t] * 3, b = index[t + 1] * 3, c = index[t + 2] * 3;
    const e1 = [position[b] - position[a], position[b + 1] - position[a + 1], position[b + 2] - position[a + 2]];
    const e2 = [position[c] - position[a], position[c + 1] - position[a + 1], position[c + 2] - position[a + 2]];
    const nx_ = e1[1] * e2[2] - e1[2] * e2[1], ny_ = e1[2] * e2[0] - e1[0] * e2[2], nz_ = e1[0] * e2[1] - e1[1] * e2[0];
    const cx = (position[a] + position[b] + position[c]) / 3;
    const cy = (position[a + 1] + position[b + 1] + position[c + 1]) / 3;
    const cz = (position[a + 2] + position[b + 2] + position[c + 2]) / 3;
    const g = gradient(sdf, cx, cy, cz);
    if (nx_ * g[0] + ny_ * g[1] + nz_ * g[2] < 0) {
      const tmp = index[t + 1];
      index[t + 1] = index[t + 2];
      index[t + 2] = tmp;
    }
  }
  return { position, index };
}

// UV sphere (eyes, nose bead)
function uvSphere(cx, cy, cz, rx, ry, rz, seg = 18, rings = 12) {
  const pos = [], idx = [];
  for (let r = 0; r <= rings; r++) {
    const th = (r / rings) * Math.PI;
    for (let s = 0; s <= seg; s++) {
      const ph = (s / seg) * Math.PI * 2;
      pos.push(cx + rx * Math.sin(th) * Math.cos(ph), cy + ry * Math.cos(th), cz + rz * Math.sin(th) * Math.sin(ph));
    }
  }
  for (let r = 0; r < rings; r++)
    for (let s = 0; s < seg; s++) {
      const a = r * (seg + 1) + s, b = a + seg + 1;
      idx.push(a, a + 1, b, a + 1, b + 1, b);
    }
  return { position: new Float32Array(pos), index: new Uint32Array(idx) };
}

// thin tapered tube along a gentle curve (whiskers)
function tube(a, b, bend, r0, r1, seg = 8, sides = 6) {
  const pos = [], idx = [];
  const dir = [b[0] - a[0], b[1] - a[1], b[2] - a[2]];
  const L = Math.hypot(...dir);
  const f = dir.map((v) => v / L);
  let u = Math.abs(f[1]) < 0.9 ? [0, 1, 0] : [1, 0, 0];
  const cr = (p, q) => [p[1] * q[2] - p[2] * q[1], p[2] * q[0] - p[0] * q[2], p[0] * q[1] - p[1] * q[0]];
  const nv = (p) => { const l = Math.hypot(...p); return p.map((v) => v / l); };
  const s1 = nv(cr(f, u)), s2 = cr(s1, f);
  for (let i = 0; i <= seg; i++) {
    const t = i / seg, r = r0 + (r1 - r0) * t, sag = bend * t * t;
    const c = [a[0] + dir[0] * t, a[1] + dir[1] * t - sag, a[2] + dir[2] * t];
    for (let k = 0; k < sides; k++) {
      const an = (k / sides) * Math.PI * 2, ca = Math.cos(an) * r, sa = Math.sin(an) * r;
      pos.push(c[0] + s1[0] * ca + s2[0] * sa, c[1] + s1[1] * ca + s2[1] * sa, c[2] + s1[2] * ca + s2[2] * sa);
    }
  }
  for (let i = 0; i < seg; i++)
    for (let k = 0; k < sides; k++) {
      const a0 = i * sides + k, a1 = i * sides + ((k + 1) % sides), b0 = a0 + sides, b1 = a1 + sides;
      idx.push(a0, b0, a1, a1, b0, b1, a0, a1, b0, a1, b1, b0); // double-sided
    }
  return { position: new Float32Array(pos), index: new Uint32Array(idx) };
}

function surfaceAlong(sdf, ox, oy, oz, dx, dy, dz) {
  let t = 0;
  for (let i = 0; i < 400; i++) {
    if (sdf(ox + dx * t, oy + dy * t, oz + dz * t) > 0) break;
    t += 0.002;
  }
  return [ox + dx * t, oy + dy * t, oz + dz * t];
}

// ---------- Lattice: snapped hex cells, 5 tets per cell ----------
const TETS_EVEN = [[0, 1, 2, 4], [3, 2, 1, 7], [5, 1, 4, 7], [6, 2, 7, 4], [1, 2, 4, 7]];
const TETS_ODD = [[1, 0, 3, 5], [2, 0, 6, 3], [4, 0, 5, 6], [7, 3, 6, 5], [0, 3, 5, 6]];

function tetVol(p, a, b, c, d) {
  const ax = p[b * 3] - p[a * 3], ay = p[b * 3 + 1] - p[a * 3 + 1], az = p[b * 3 + 2] - p[a * 3 + 2];
  const bx = p[c * 3] - p[a * 3], by = p[c * 3 + 1] - p[a * 3 + 1], bz = p[c * 3 + 2] - p[a * 3 + 2];
  const cx = p[d * 3] - p[a * 3], cy = p[d * 3 + 1] - p[a * 3 + 1], cz = p[d * 3 + 2] - p[a * 3 + 2];
  return ((ay * bz - az * by) * cx + (az * bx - ax * bz) * cy + (ax * by - ay * bx) * cz) / 6;
}

export function buildLattice(sdf, bmin, bmax, h) {
  const nx = Math.ceil((bmax[0] - bmin[0]) / h), ny = Math.ceil((bmax[1] - bmin[1]) / h), nz = Math.ceil((bmax[2] - bmin[2]) / h);
  const nodeId = new Map();
  const nodes = [];
  const node = (i, j, k) => {
    const key = i + (nx + 1) * (j + (ny + 1) * k);
    let id = nodeId.get(key);
    if (id === undefined) {
      id = nodes.length / 3;
      nodeId.set(key, id);
      nodes.push(bmin[0] + i * h, bmin[1] + j * h, bmin[2] + k * h);
    }
    return id;
  };
  const tets = [];
  const cellTets = new Map(); // cell key -> [tet ids]
  for (let k = 0; k < nz; k++)
    for (let j = 0; j < ny; j++)
      for (let i = 0; i < nx; i++) {
        const cx = bmin[0] + (i + 0.5) * h, cy = bmin[1] + (j + 0.5) * h, cz = bmin[2] + (k + 0.5) * h;
        if (sdf(cx, cy, cz) > h * 0.8) continue;
        const c = [];
        for (let q = 0; q < 8; q++) c.push(node(i + (q & 1), j + ((q >> 1) & 1), k + ((q >> 2) & 1)));
        const list = [];
        for (const t of (i + j + k) & 1 ? TETS_ODD : TETS_EVEN) {
          list.push(tets.length / 4);
          tets.push(c[t[0]], c[t[1]], c[t[2]], c[t[3]]);
        }
        cellTets.set(i + nx * (j + ny * k), list);
      }
  const P = new Float32Array(nodes);
  const T = new Uint32Array(tets);
  const nT = T.length / 4;
  // orient all tets positively
  for (let t = 0; t < nT; t++) {
    if (tetVol(P, T[t * 4], T[t * 4 + 1], T[t * 4 + 2], T[t * 4 + 3]) < 0) {
      const s = T[t * 4 + 2];
      T[t * 4 + 2] = T[t * 4 + 3];
      T[t * 4 + 3] = s;
    }
  }
  const nP = P.length / 3;
  const nodeTets = Array.from({ length: nP }, () => []);
  for (let t = 0; t < nT; t++) for (let k = 0; k < 4; k++) nodeTets[T[t * 4 + k]].push(t);

  // Snap outside nodes onto the surface (keeping every tet healthy).
  const minVol = (h * h * h) / 6 * 0.18;
  for (let pass = 0; pass < 2; pass++)
    for (let n = 0; n < nP; n++) {
      const x = P[n * 3], y = P[n * 3 + 1], z = P[n * 3 + 2];
      const d = sdf(x, y, z);
      if (d <= 0) continue;
      const g = gradient(sdf, x, y, z);
      for (const f of [1, 0.75, 0.5, 0.25]) {
        P[n * 3] = x - g[0] * d * f;
        P[n * 3 + 1] = y - g[1] * d * f;
        P[n * 3 + 2] = z - g[2] * d * f;
        let ok = true;
        for (const t of nodeTets[n]) if (tetVol(P, T[t * 4], T[t * 4 + 1], T[t * 4 + 2], T[t * 4 + 3]) < minVol) { ok = false; break; }
        if (ok) break;
        P[n * 3] = x; P[n * 3 + 1] = y; P[n * 3 + 2] = z;
      }
    }

  return { P, T, nx, ny, nz, h, bmin, cellTets };
}

function baryIn(P, T, t, x, y, z, res) {
  const a = T[t * 4] * 3, b = T[t * 4 + 1] * 3, c = T[t * 4 + 2] * 3, d = T[t * 4 + 3] * 3;
  const m00 = P[b] - P[a], m10 = P[b + 1] - P[a + 1], m20 = P[b + 2] - P[a + 2];
  const m01 = P[c] - P[a], m11 = P[c + 1] - P[a + 1], m21 = P[c + 2] - P[a + 2];
  const m02 = P[d] - P[a], m12 = P[d + 1] - P[a + 1], m22 = P[d + 2] - P[a + 2];
  const rx = x - P[a], ry = y - P[a + 1], rz = z - P[a + 2];
  const det = m00 * (m11 * m22 - m12 * m21) - m01 * (m10 * m22 - m12 * m20) + m02 * (m10 * m21 - m11 * m20);
  const l1 = (rx * (m11 * m22 - m12 * m21) - m01 * (ry * m22 - m12 * rz) + m02 * (ry * m21 - m11 * rz)) / det;
  const l2 = (m00 * (ry * m22 - m12 * rz) - rx * (m10 * m22 - m12 * m20) + m02 * (m10 * rz - ry * m20)) / det;
  const l3 = (m00 * (m11 * rz - ry * m21) - m01 * (m10 * rz - ry * m20) + rx * (m10 * m21 - m11 * m20)) / det;
  res[0] = 1 - l1 - l2 - l3; res[1] = l1; res[2] = l2; res[3] = l3;
  return Math.min(res[0], l1, l2, l3);
}

// Barycentric embedding of render vertices into the lattice tets.
function embed(lat, position) {
  const { P, T, nx, ny, nz, h, bmin, cellTets } = lat;
  const nV = position.length / 3;
  const out = new Float32Array(nV * 4);
  const outU = new Uint32Array(out.buffer);
  const bary = (t, x, y, z, res) => baryIn(P, T, t, x, y, z, res);
  const r = [0, 0, 0, 0];
  let worst = 0;
  for (let v = 0; v < nV; v++) {
    const x = position[v * 3], y = position[v * 3 + 1], z = position[v * 3 + 2];
    const ci = Math.floor((x - bmin[0]) / h), cj = Math.floor((y - bmin[1]) / h), ck = Math.floor((z - bmin[2]) / h);
    let best = -1e9, bt = 0, bb = [0, 0, 0, 0];
    for (let rad = 1; rad <= 3 && best < -0.05; rad++) {
      for (let dk = -rad; dk <= rad; dk++)
        for (let dj = -rad; dj <= rad; dj++)
          for (let di = -rad; di <= rad; di++) {
            const i = ci + di, j = cj + dj, k = ck + dk;
            if (i < 0 || j < 0 || k < 0 || i >= nx || j >= ny || k >= nz) continue;
            const list = cellTets.get(i + nx * (j + ny * k));
            if (!list) continue;
            for (const t of list) {
              const m = bary(t, x, y, z, r);
              if (m > best) { best = m; bt = t; bb = r.slice(); }
            }
          }
    }
    worst = Math.min(worst, best);
    out[v * 4] = bb[0]; out[v * 4 + 1] = bb[1]; out[v * 4 + 2] = bb[2];
    outU[v * 4 + 3] = bt;
  }
  return { skin: out, worst };
}

// ---------- Build everything ----------
export function buildCat({ meshStep = 0.015, latticeH = 0.075, aoClusters = 40 } = {}) {
  const t0 = performance.now();
  const bmin = [-1.05, -0.05, -0.45], bmax = [1.02, 1.1, 0.72];
  const shell = surfaceNets(catSDF, bmin, bmax, meshStep);
  // inner core lives in the body only, so the face stays clear jelly
  const coreSDF = (x, y, z) => -smin(-(catSDF(x, y, z) + 0.13), -(x - 0.36), 0.14);
  const core = surfaceNets(coreSDF, bmin, bmax, meshStep);

  // Little things living inside the jelly. Materials: 2 iris, 3 pink (nose, inner ears), 4 pupil, 5 whisker, 6 bubble.
  const beads = [];
  const whiskers = [];
  for (const s of [-1, 1]) {
    const p = surfaceAlong(catSDF, 0.62, 0.69, 0.1 * s, 1, 0, 0.3 * s);
    const n = [1, 0, 0.3 * s].map((v) => v / Math.hypot(1, 0.3));
    const c = [p[0] - n[0] * 0.04, p[1], p[2] - n[2] * 0.04];
    beads.push({ m: uvSphere(c[0], c[1], c[2], 0.03, 0.046, 0.04), mat: 2 });
    beads.push({ m: uvSphere(c[0] + n[0] * 0.024, c[1], c[2] + n[2] * 0.024, 0.012, 0.036, 0.013), mat: 4 });
    // inner ears
    beads.push({ m: uvSphere(0.622, 0.835, 0.148 * s, 0.014, 0.055, 0.036), mat: 3 });
    // whiskers: three per side, rooted in the whisker pad, poking out of the jelly
    for (const [dy, bend, sp] of [[0.03, 0.01, 0.0], [0.0, 0.02, 0.06], [-0.03, 0.035, 0.12]]) {
      const root = [0.84, 0.565 + dy * 0.5, 0.07 * s];
      const tip = [root[0] + 0.12 - sp * 0.4, root[1] + dy * 1.2 - sp * 0.15, root[2] + (0.24 - sp * 0.1) * s];
      whiskers.push({ m: tube(root, tip, bend, 0.0045, 0.0015), mat: 5, root });
    }
  }
  {
    const p = surfaceAlong(catSDF, 0.8, 0.6, 0, 1, 0.12, 0);
    beads.push({ m: uvSphere(p[0] - 0.024, p[1], p[2], 0.022, 0.017, 0.03), mat: 3 });
  }
  // air bubbles trapped in the outer jelly
  let seed = 7;
  const rnd = () => ((seed = (seed * 16807) % 2147483647) / 2147483647);
  for (let n = 0, tries = 0; n < 11 && tries < 5000; tries++) {
    const x = -0.7 + rnd() * 1.5, y = 0.05 + rnd() * 0.85, z = -0.35 + rnd() * 0.7;
    const d = catSDF(x, y, z);
    if (d > -0.04 || d < -0.1) continue;
    const r = 0.006 + rnd() * 0.011;
    beads.push({ m: uvSphere(x, y, z, r, r, r, 10, 7), mat: 6 });
    n++;
  }
  beads.push(...whiskers);

  // Merge: shell first, then core + beads. Material id per vertex: 0 shell, 1 core, 2 eye, 3 nose.
  const parts = [{ m: shell, mat: 0 }, { m: core, mat: 1 }, ...beads];
  let nV = 0, nI = 0;
  for (const p of parts) { nV += p.m.position.length / 3; nI += p.m.index.length; }
  const position = new Float32Array(nV * 3);
  const material = new Float32Array(nV);
  const index = new Uint32Array(nI);
  let vo = 0, io = 0;
  for (const p of parts) {
    position.set(p.m.position, vo * 3);
    material.fill(p.mat, vo, vo + p.m.position.length / 3);
    for (let i = 0; i < p.m.index.length; i++) index[io + i] = p.m.index[i] + vo;
    vo += p.m.position.length / 3;
    io += p.m.index.length;
  }
  const shellIndexCount = shell.index.length;

  const lat = buildLattice(catSDF, [bmin[0], bmin[1], bmin[2]], bmax, latticeH);
  const { skin, worst } = embed(lat, position);
  // Whiskers stick out past the lattice: ride rigidly on the tet holding their root instead of extrapolating per vertex.
  {
    const su = new Uint32Array(skin.buffer);
    let off = 0;
    const r = [0, 0, 0, 0];
    for (const p of parts) {
      const n = p.m.position.length / 3;
      if (p.root) {
        const tmp = embed(lat, new Float32Array(p.root)).skin;
        const t = new Uint32Array(tmp.buffer)[3];
        for (let v = off; v < off + n; v++) {
          baryIn(lat.P, lat.T, t, position[v * 3], position[v * 3 + 1], position[v * 3 + 2], r);
          skin[v * 4] = r[0]; skin[v * 4 + 1] = r[1]; skin[v * 4 + 2] = r[2]; su[v * 4 + 3] = t;
        }
      }
      off += n;
    }
  }

  // Drop everything so the cat rests on y = 0.
  let minY = 1e9;
  for (let i = 0; i < shell.position.length / 3; i++) minY = Math.min(minY, shell.position[i * 3 + 1]);
  for (let i = 0; i < lat.P.length / 3; i++) lat.P[i * 3 + 1] -= minY;
  for (let i = 0; i < nV; i++) position[i * 3 + 1] -= minY;

  const nP = lat.P.length / 3, nT = lat.T.length / 4;
  // rest shape-matching offsets and rest volumes
  const restQ = new Float32Array(nT * 16);
  for (let t = 0; t < nT; t++) {
    let cx = 0, cy = 0, cz = 0;
    for (let k = 0; k < 4; k++) { const n = lat.T[t * 4 + k] * 3; cx += lat.P[n]; cy += lat.P[n + 1]; cz += lat.P[n + 2]; }
    cx /= 4; cy /= 4; cz /= 4;
    for (let k = 0; k < 4; k++) {
      const n = lat.T[t * 4 + k] * 3;
      restQ[t * 16 + k * 4] = lat.P[n] - cx;
      restQ[t * 16 + k * 4 + 1] = lat.P[n + 1] - cy;
      restQ[t * 16 + k * 4 + 2] = lat.P[n + 2] - cz;
    }
    restQ[t * 16 + 3] = tetVol(lat.P, lat.T[t * 4], lat.T[t * 4 + 1], lat.T[t * 4 + 2], lat.T[t * 4 + 3]);
  }
  // particle -> tet-slot incidence (CSR)
  const counts = new Uint32Array(nP + 1);
  for (let i = 0; i < lat.T.length; i++) counts[lat.T[i] + 1]++;
  for (let i = 0; i < nP; i++) counts[i + 1] += counts[i];
  const incOffsets = counts.slice();
  const fill = counts.slice();
  const incList = new Uint32Array(lat.T.length);
  for (let i = 0; i < lat.T.length; i++) incList[fill[lat.T[i]]++] = i;

  // vertex -> triangle adjacency (CSR) for smooth deformed normals
  const vc = new Uint32Array(nV + 1);
  for (let i = 0; i < nI; i++) vc[index[i] + 1]++;
  for (let i = 0; i < nV; i++) vc[i + 1] += vc[i];
  const adjOffsets = vc.slice();
  const vf = vc.slice();
  const adjList = new Uint32Array(nI);
  for (let i = 0; i < nI; i++) adjList[vf[index[i]]++] = (i / 3) | 0;

  // AO proxy spheres: k-means clusters of lattice particles
  const K = aoClusters;
  const centers = new Float32Array(K * 3);
  for (let c = 0; c < K; c++) {
    const n = Math.floor(((c + 0.5) / K) * nP);
    centers.set(lat.P.subarray(n * 3, n * 3 + 3), c * 3);
  }
  const assign = new Uint32Array(nP);
  for (let it = 0; it < 10; it++) {
    for (let n = 0; n < nP; n++) {
      let bd = 1e9;
      for (let c = 0; c < K; c++) {
        const dx = lat.P[n * 3] - centers[c * 3], dy = lat.P[n * 3 + 1] - centers[c * 3 + 1], dz = lat.P[n * 3 + 2] - centers[c * 3 + 2];
        const d = dx * dx + dy * dy + dz * dz;
        if (d < bd) { bd = d; assign[n] = c; }
      }
    }
    const acc = new Float32Array(K * 4);
    for (let n = 0; n < nP; n++) {
      const c = assign[n];
      acc[c * 4] += lat.P[n * 3]; acc[c * 4 + 1] += lat.P[n * 3 + 1]; acc[c * 4 + 2] += lat.P[n * 3 + 2]; acc[c * 4 + 3]++;
    }
    for (let c = 0; c < K; c++) if (acc[c * 4 + 3] > 0) for (let q = 0; q < 3; q++) centers[c * 3 + q] = acc[c * 4 + q] / acc[c * 4 + 3];
  }
  const cc = new Uint32Array(K + 1);
  for (let n = 0; n < nP; n++) cc[assign[n] + 1]++;
  for (let c = 0; c < K; c++) cc[c + 1] += cc[c];
  const aoOffsets = cc.slice();
  const af = cc.slice();
  const aoList = new Uint32Array(nP);
  for (let n = 0; n < nP; n++) aoList[af[assign[n]]++] = n;
  const aoRadius = new Float32Array(K);
  for (let c = 0; c < K; c++) {
    let s = 0;
    for (let q = aoOffsets[c]; q < aoOffsets[c + 1]; q++) {
      const n = aoList[q];
      s += (lat.P[n * 3] - centers[c * 3]) ** 2 + (lat.P[n * 3 + 1] - centers[c * 3 + 1]) ** 2 + (lat.P[n * 3 + 2] - centers[c * 3 + 2]) ** 2;
    }
    const cnt = aoOffsets[c + 1] - aoOffsets[c];
    aoRadius[c] = cnt ? Math.sqrt(s / cnt) * 1.45 + latticeH * 0.4 : 0;
  }

  return {
    particles: lat.P, tets: lat.T, restQ, incOffsets, incList,
    position, material, index, shellIndexCount, skin, embedWorst: worst,
    adjOffsets, adjList,
    ao: { K, offsets: aoOffsets, list: aoList, radius: aoRadius },
    stats: { particles: nP, tets: nT, vertices: nV, triangles: nI / 3, ms: performance.now() - t0 },
  };
}
