// CPU twin of the WGSL solver (used by the WebGL fallback). Same algorithm:
// Jacobi XPBD with per-tet co-rotational shape matching + volume constraints,
// soft grab with twist, floor contact with friction.

export class CpuSim {
  constructor(g) {
    this.g = g;
    this.n = g.particles.length / 3;
    this.nT = g.tets.length / 4;
    this.x = new Float32Array(g.particles);
    this.prev = new Float32Array(g.particles);
    this.q = new Float32Array(this.nT * 4);
    for (let t = 0; t < this.nT; t++) this.q[t * 4 + 3] = 1;
    this.delta = new Float32Array(this.nT * 12);
    this.grab = new Float32Array(this.n * 4);
  }
  // p: { dt, substeps, gravity, stiffness, damping, friction, grab:{active,center,quat,stiffness}, shift, impulse }
  step(p) {
    const { x, prev, q, delta, g } = this;
    const n = this.n, nT = this.nT, T = g.tets, R0 = g.restQ;
    const dt = p.dt / p.substeps;
    for (let s = 0; s < p.substeps; s++) {
      // predict
      for (let i = 0; i < n; i++) {
        const i3 = i * 3;
        let vx = (x[i3] - prev[i3]) / dt, vy = (x[i3 + 1] - prev[i3 + 1]) / dt, vz = (x[i3 + 2] - prev[i3 + 2]) / dt;
        vx *= p.damping; vy *= p.damping; vz *= p.damping;
        if (s === 0 && p.impulse) {
          const im = p.impulse;
          const dx = x[i3] - im[0], dy = x[i3 + 1] - im[1], dz = x[i3 + 2] - im[2];
          const w = Math.max(0, 1 - Math.sqrt(dx * dx + dy * dy + dz * dz) / im[3]);
          const wx = im[7] || 0, wy = im[8] || 0, wz = im[9] || 0;
          vx += (im[4] + wy * dz - wz * dy) * w; vy += (im[5] + wz * dx - wx * dz) * w; vz += (im[6] + wx * dy - wy * dx) * w;
        }
        vy -= p.gravity * dt;
        const sp = Math.hypot(vx, vy, vz);
        if (sp > 12) { vx *= 12 / sp; vy *= 12 / sp; vz *= 12 / sp; }
        if (s === 0 && p.shift) x[i3 + 1] += p.shift;
        prev[i3] = x[i3]; prev[i3 + 1] = x[i3 + 1]; prev[i3 + 2] = x[i3 + 2];
        x[i3] += vx * dt; x[i3 + 1] += vy * dt; x[i3 + 2] += vz * dt;
      }
      // tets
      const k = p.stiffness;
      const alpha = p.volCompliance / (dt * dt);
      const px = this._px || (this._px = new Float32Array(12));
      const A = this._A || (this._A = new Float64Array(9));
      const Rm = this._Rm || (this._Rm = new Float32Array(9));
      const p0 = this._p0 || (this._p0 = new Float32Array(12));
      const gs = this._gs || (this._gs = new Float32Array(12));
      for (let t = 0; t < nT; t++) {
        let cx = 0, cy = 0, cz = 0;
        for (let v = 0; v < 4; v++) {
          const a = T[t * 4 + v] * 3;
          px[v * 3] = x[a]; px[v * 3 + 1] = x[a + 1]; px[v * 3 + 2] = x[a + 2];
          cx += x[a]; cy += x[a + 1]; cz += x[a + 2];
        }
        cx /= 4; cy /= 4; cz /= 4;
        // A = sum (x - c) q^T  (column-major a[col*3+row])
        A.fill(0);
        for (let v = 0; v < 4; v++) {
          const dx = px[v * 3] - cx, dy = px[v * 3 + 1] - cy, dz = px[v * 3 + 2] - cz;
          const o = t * 16 + v * 4;
          for (let c = 0; c < 3; c++) {
            A[c * 3] += dx * R0[o + c]; A[c * 3 + 1] += dy * R0[o + c]; A[c * 3 + 2] += dz * R0[o + c];
          }
        }
        // rotation extraction (Müller et al. 2016), warm-started quaternion
        let qx = q[t * 4], qy = q[t * 4 + 1], qz = q[t * 4 + 2], qw = q[t * 4 + 3];
        for (let it = 0; it < 4; it++) {
          quatToMat(qx, qy, qz, qw, Rm);
          let ox = 0, oy = 0, oz = 0, dd = 0;
          for (let c = 0; c < 3; c++) {
            const rx = Rm[c * 3], ry = Rm[c * 3 + 1], rz = Rm[c * 3 + 2];
            const ax = A[c * 3], ay = A[c * 3 + 1], az = A[c * 3 + 2];
            ox += ry * az - rz * ay; oy += rz * ax - rx * az; oz += rx * ay - ry * ax;
            dd += rx * ax + ry * ay + rz * az;
          }
          const inv = 1 / (Math.abs(dd) + 1e-9);
          ox *= inv; oy *= inv; oz *= inv;
          const w = Math.hypot(ox, oy, oz);
          if (w < 1e-9) break;
          const sh = Math.sin(w * 0.5) / w, ch = Math.cos(w * 0.5);
          const ax_ = ox * sh, ay_ = oy * sh, az_ = oz * sh;
          // q = dq * q
          const nx = ch * qx + ax_ * qw + ay_ * qz - az_ * qy;
          const ny = ch * qy - ax_ * qz + ay_ * qw + az_ * qx;
          const nz = ch * qz + ax_ * qy - ay_ * qx + az_ * qw;
          const nw = ch * qw - ax_ * qx - ay_ * qy - az_ * qz;
          const l = Math.hypot(nx, ny, nz, nw);
          qx = nx / l; qy = ny / l; qz = nz / l; qw = nw / l;
        }
        q[t * 4] = qx; q[t * 4 + 1] = qy; q[t * 4 + 2] = qz; q[t * 4 + 3] = qw;
        quatToMat(qx, qy, qz, qw, Rm);
        for (let v = 0; v < 4; v++) {
          const o = t * 16 + v * 4;
          const gx = cx + Rm[0] * R0[o] + Rm[3] * R0[o + 1] + Rm[6] * R0[o + 2];
          const gy = cy + Rm[1] * R0[o] + Rm[4] * R0[o + 1] + Rm[7] * R0[o + 2];
          const gz = cz + Rm[2] * R0[o] + Rm[5] * R0[o + 1] + Rm[8] * R0[o + 2];
          p0[v * 3] = px[v * 3] + (gx - px[v * 3]) * k;
          p0[v * 3 + 1] = px[v * 3 + 1] + (gy - px[v * 3 + 1]) * k;
          p0[v * 3 + 2] = px[v * 3 + 2] + (gz - px[v * 3 + 2]) * k;
        }
        // volume
        const e1x = p0[3] - p0[0], e1y = p0[4] - p0[1], e1z = p0[5] - p0[2];
        const e2x = p0[6] - p0[0], e2y = p0[7] - p0[1], e2z = p0[8] - p0[2];
        const e3x = p0[9] - p0[0], e3y = p0[10] - p0[1], e3z = p0[11] - p0[2];
        gs[3] = (e2y * e3z - e2z * e3y) / 6; gs[4] = (e2z * e3x - e2x * e3z) / 6; gs[5] = (e2x * e3y - e2y * e3x) / 6;
        gs[6] = (e3y * e1z - e3z * e1y) / 6; gs[7] = (e3z * e1x - e3x * e1z) / 6; gs[8] = (e3x * e1y - e3y * e1x) / 6;
        gs[9] = (e1y * e2z - e1z * e2y) / 6; gs[10] = (e1z * e2x - e1x * e2z) / 6; gs[11] = (e1x * e2y - e1y * e2x) / 6;
        gs[0] = -(gs[3] + gs[6] + gs[9]); gs[1] = -(gs[4] + gs[7] + gs[10]); gs[2] = -(gs[5] + gs[8] + gs[11]);
        const V = e1x * gs[3] + e1y * gs[4] + e1z * gs[5];
        const C = V - R0[t * 16 + 3];
        let wsum = alpha;
        for (let j = 0; j < 12; j++) wsum += gs[j] * gs[j];
        const lam = -C / (wsum + 1e-12);
        for (let j = 0; j < 12; j++) delta[t * 12 + j] = p0[j] + lam * gs[j] - px[j];
      }
      // particles
      const off = g.incOffsets, lst = g.incList, gr = this.grab, G = p.grab;
      for (let i = 0; i < n; i++) {
        const i3 = i * 3;
        let sx = 0, sy = 0, sz = 0;
        const a = off[i], b = off[i + 1];
        for (let j = a; j < b; j++) { const d = lst[j] * 3; sx += delta[d]; sy += delta[d + 1]; sz += delta[d + 2]; }
        const cnt = Math.max(1, b - a);
        let X = x[i3] + sx / cnt, Y = x[i3 + 1] + sy / cnt, Z = x[i3 + 2] + sz / cnt;
        if (G && G.active && gr[i * 4 + 3] > 0) {
          const o = rotate(G.quat, gr[i * 4], gr[i * 4 + 1], gr[i * 4 + 2]);
          const w = gr[i * 4 + 3] * G.stiffness;
          X += (G.center[0] + o[0] - X) * w; Y += (G.center[1] + o[1] - Y) * w; Z += (G.center[2] + o[2] - Z) * w;
        }
        if (Y < 0) {
          const pen = -Y;
          Y = 0;
          const dx = X - prev[i3], dz = Z - prev[i3 + 2];
          const dl = Math.hypot(dx, dz);
          if (dl < p.friction * pen * 1.5) { X = prev[i3]; Z = prev[i3 + 2]; }
          else if (dl > 0) { const f = Math.min(1, (p.friction * pen) / dl); X -= dx * f; Z -= dz * f; }
        }
        X = Math.max(-3.5, Math.min(3.5, X)); Z = Math.max(-1.6, Math.min(3.5, Z)); Y = Math.min(Y, 4);
        x[i3] = X; x[i3 + 1] = Y; x[i3 + 2] = Z;
      }
    }
  }
}

export function quatToMat(x, y, z, w, m) {
  m[0] = 1 - 2 * (y * y + z * z); m[1] = 2 * (x * y + z * w); m[2] = 2 * (x * z - y * w);
  m[3] = 2 * (x * y - z * w); m[4] = 1 - 2 * (x * x + z * z); m[5] = 2 * (y * z + x * w);
  m[6] = 2 * (x * z + y * w); m[7] = 2 * (y * z - x * w); m[8] = 1 - 2 * (x * x + y * y);
  return m;
}
export function rotate(q, x, y, z) {
  const m = quatToMat(q[0], q[1], q[2], q[3], new Float32Array(9));
  return [m[0] * x + m[3] * y + m[6] * z, m[1] * x + m[4] * y + m[7] * z, m[2] * x + m[5] * y + m[8] * z];
}
