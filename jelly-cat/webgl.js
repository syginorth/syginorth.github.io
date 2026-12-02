// Jelly Cat — lite fallback: same solver on the CPU, WebGL2 shading (no WebGPU needed).
import { CpuSim } from './sim-cpu.js';

const VS = `#version 300 es
layout(location=0) in vec4 aPos;
layout(location=1) in vec4 aNrm;
uniform mat4 uVP;
out vec3 vW; out vec3 vN; flat out float vMat;
void main(){ vW = aPos.xyz; vN = aNrm.xyz; vMat = aPos.w; gl_Position = uVP * vec4(aPos.xyz, 1.0); }`;

const FS = `#version 300 es
precision highp float;
in vec3 vW; in vec3 vN; flat in float vMat;
uniform vec3 uCam, uL; uniform vec4 uAbs, uCore, uGlow; uniform vec4 uAO[32]; uniform int uAOn; uniform int uPass;
out vec4 o;
vec3 env(vec3 d){
  vec3 c = mix(vec3(0.62,0.6,0.58), vec3(1.0,0.99,0.97), smoothstep(-0.25,0.7,d.y));
  c += vec3(7.0,6.9,6.6) * smoothstep(0.94,0.975,dot(d, normalize(vec3(-0.35,1.0,0.55))));
  c += vec3(2.6,2.75,3.0) * smoothstep(0.955,0.985,dot(d, normalize(vec3(1.0,0.3,-0.45))));
  return c;
}
float ao(vec3 p, vec3 n){
  float occ = 0.0;
  for(int i=0;i<32;i++){ if(i>=uAOn) break; vec4 s=uAO[i]; vec3 d=s.xyz-p; float l=max(length(d), s.w*0.6);
    occ += max(dot(n,d/l),0.0)*(s.w*s.w)/(l*l); }
  return clamp(1.0-occ*0.55,0.0,1.0);
}
float sphShadow(vec3 p, vec3 L){
  float s = 1.0;
  for(int i=0;i<32;i++){ if(i>=uAOn) break; vec4 q=uAO[i]; vec3 d=q.xyz-p; float t=dot(d,L); if(t<=0.0) continue;
    float perp=length(d-L*t); float r=q.w*0.8; float soft=r*0.4+t*0.09;
    s *= 1.0 - 0.8*(1.0-smoothstep(r-soft, r+soft, perp)); }
  return s;
}
float spec(vec3 N, vec3 V, vec3 L, float r){ vec3 H=normalize(L+V); return pow(max(dot(N,H),0.0), r); }
vec3 tone(vec3 c){ c = c/(1.0+c*0.35); return pow(clamp(c,0.0,1.0), vec3(1.0/2.2)); }
void main(){
  vec3 N = normalize(vN), V = normalize(uCam - vW), L = uL;
  vec3 col; float a = 1.0;
  if (vMat > 8.5) {
    float A = ao(vW, N);
    vec3 tint = exp(-uAbs.rgb*0.22)*0.62+0.08;
    // fake soft shadow: AO pushed along the light
    float sh = sphShadow(vW, L);
    vec3 lc = mix(tint, vec3(1.0), sh);
    col = vec3(0.95,0.935,0.915) * (vec3(0.5,0.51,0.55)*A + lc*max(dot(N,L),0.0)*1.05);
    col *= mix(1.0,0.8,smoothstep(0.3,5.0,vW.y));
    col *= 1.0 - 0.3*smoothstep(2.5,9.0,length(vW.xz-vec2(0.0,0.6)));
  } else if (vMat < 0.5) {
    float fr = 0.03 + 0.97*pow(1.0-max(dot(N,V),0.0),5.0);
    float wrap = max((dot(N,L)+0.5)/1.5,0.0);
    vec3 trans = exp(-uAbs.rgb*0.35);
    col = mix(uGlow.rgb, uCore.rgb, 0.35)*(0.45+0.55*wrap) + env(reflect(-V,N))*fr + vec3(3.0)*spec(N,V,L,180.0);
    a = clamp(0.4 + fr*0.6, 0.0, 1.0);
  } else if (vMat < 1.5) {
    float wrap = max((dot(N,L)+0.6)/1.6,0.0);
    col = uCore.rgb*(0.35+1.0*wrap) + vec3(0.25)*spec(N,V,L,40.0);
  } else if (vMat < 2.5) {
    float fr = 0.04 + 0.96*pow(1.0-max(dot(N,V),0.0),5.0);
    vec3 iris = mix(vec3(0.18,0.42,0.04), vec3(0.85,0.78,0.12), smoothstep(-0.3,0.6,dot(N,L)));
    col = iris*(0.3+0.8*max((dot(N,L)+0.4)/1.4,0.0)) + env(reflect(-V,N))*mix(0.05,1.0,fr) + vec3(2.0)*spec(N,V,L,300.0);
  } else if (vMat < 3.5) {
    col = vec3(1.0,0.42,0.55)*(0.35+0.8*max((dot(N,L)+0.5)/1.5,0.0));
  } else if (vMat < 4.5) {
    float fr = 0.04 + 0.96*pow(1.0-max(dot(N,V),0.0),5.0);
    col = vec3(0.01) + env(reflect(-V,N))*mix(0.04,0.8,fr) + vec3(2.5)*spec(N,V,L,400.0);
  } else if (vMat < 5.5) {
    col = vec3(0.98,0.96,0.92)*(0.6+0.5*max((dot(N,L)+0.7)/1.7,0.0));
  } else {
    float fr = pow(1.0-max(dot(N,V),0.0),1.5);
    col = mix(vec3(1.05,1.03,1.0), vec3(2.2), fr) + vec3(0.8)*spec(N,V,L,120.0);
  }
  o = vec4(tone(col), a);
}`;

export function createWebGL(canvas, geo, sweep) {
  const gl = canvas.getContext('webgl2', { antialias: true });
  const sh = (t, s) => { const x = gl.createShader(t); gl.shaderSource(x, s); gl.compileShader(x); if (!gl.getShaderParameter(x, gl.COMPILE_STATUS)) throw new Error(gl.getShaderInfoLog(x)); return x; };
  const prog = gl.createProgram();
  gl.attachShader(prog, sh(gl.VERTEX_SHADER, VS)); gl.attachShader(prog, sh(gl.FRAGMENT_SHADER, FS));
  gl.linkProgram(prog);
  if (!gl.getProgramParameter(prog, gl.LINK_STATUS)) throw new Error(gl.getProgramInfoLog(prog));
  const U = {};
  for (const n of ['uVP', 'uCam', 'uL', 'uAbs', 'uCore', 'uGlow', 'uAO', 'uAOn', 'uPass']) U[n] = gl.getUniformLocation(prog, n);

  const sim = new CpuSim(geo);
  const nV = geo.position.length / 3;
  const vpos = new Float32Array(nV * 4), vnrm = new Float32Array(nV * 4);
  for (let i = 0; i < nV; i++) vpos[i * 4 + 3] = geo.material[i];
  const mkVAO = (p, n, idx, dyn) => {
    const vao = gl.createVertexArray(); gl.bindVertexArray(vao);
    const bp = gl.createBuffer(); gl.bindBuffer(gl.ARRAY_BUFFER, bp); gl.bufferData(gl.ARRAY_BUFFER, p, dyn ? gl.DYNAMIC_DRAW : gl.STATIC_DRAW);
    gl.enableVertexAttribArray(0); gl.vertexAttribPointer(0, 4, gl.FLOAT, false, 0, 0);
    const bn = gl.createBuffer(); gl.bindBuffer(gl.ARRAY_BUFFER, bn); gl.bufferData(gl.ARRAY_BUFFER, n, dyn ? gl.DYNAMIC_DRAW : gl.STATIC_DRAW);
    gl.enableVertexAttribArray(1); gl.vertexAttribPointer(1, 4, gl.FLOAT, false, 0, 0);
    const bi = gl.createBuffer(); gl.bindBuffer(gl.ELEMENT_ARRAY_BUFFER, bi); gl.bufferData(gl.ELEMENT_ARRAY_BUFFER, idx, gl.STATIC_DRAW);
    gl.bindVertexArray(null);
    return { vao, bp, bn };
  };
  const cat = mkVAO(vpos, vnrm, geo.index, true);
  const bd = mkVAO(sweep.pos, sweep.nrm, sweep.index, false);
  const aoArr = new Float32Array(32 * 4);
  const K = Math.min(32, geo.ao.K);
  const T = geo.tets, S = geo.skin, SU = new Uint32Array(S.buffer), idx = geo.index;
  const restP = new Float32Array(geo.particles);
  const particles = sim.x;

  const skin = () => {
    const x = sim.x;
    for (let v = 0; v < nV; v++) {
      const t = SU[v * 4 + 3] * 4, b0 = S[v * 4], b1 = S[v * 4 + 1], b2 = S[v * 4 + 2], b3 = 1 - b0 - b1 - b2;
      const a = T[t] * 3, b = T[t + 1] * 3, c = T[t + 2] * 3, d = T[t + 3] * 3;
      vpos[v * 4] = x[a] * b0 + x[b] * b1 + x[c] * b2 + x[d] * b3;
      vpos[v * 4 + 1] = x[a + 1] * b0 + x[b + 1] * b1 + x[c + 1] * b2 + x[d + 1] * b3;
      vpos[v * 4 + 2] = x[a + 2] * b0 + x[b + 2] * b1 + x[c + 2] * b2 + x[d + 2] * b3;
    }
    vnrm.fill(0);
    for (let i = 0; i < idx.length; i += 3) {
      const a = idx[i] * 4, b = idx[i + 1] * 4, c = idx[i + 2] * 4;
      const ex = vpos[b] - vpos[a], ey = vpos[b + 1] - vpos[a + 1], ez = vpos[b + 2] - vpos[a + 2];
      const fx = vpos[c] - vpos[a], fy = vpos[c + 1] - vpos[a + 1], fz = vpos[c + 2] - vpos[a + 2];
      const nx = ey * fz - ez * fy, ny = ez * fx - ex * fz, nz = ex * fy - ey * fx;
      for (const q of [a, b, c]) { vnrm[q] += nx; vnrm[q + 1] += ny; vnrm[q + 2] += nz; }
    }
    for (let k = 0; k < geo.ao.K && k < 32; k++) {
      let sx = 0, sy = 0, sz = 0; const o = geo.ao.offsets;
      for (let j = o[k]; j < o[k + 1]; j++) { const n = geo.ao.list[j] * 3; sx += x[n]; sy += x[n + 1]; sz += x[n + 2]; }
      const c = Math.max(1, o[k + 1] - o[k]);
      aoArr.set([sx / c, sy / c, sz / c, geo.ao.radius[k]], k * 4);
    }
  };

  return {
    name: 'WebGL2',
    lost: false,
    particles,
    setGrab(a) { sim.grab.set(a); },
    reset() {
      sim.x.set(restP); sim.prev.set(restP);
      for (let t = 0; t < sim.nT; t++) sim.q.set([0, 0, 0, 1], t * 4);
    },
    frame(p, cam) {
      sim.step(p);
      skin();
      gl.bindBuffer(gl.ARRAY_BUFFER, cat.bp); gl.bufferSubData(gl.ARRAY_BUFFER, 0, vpos);
      gl.bindBuffer(gl.ARRAY_BUFFER, cat.bn); gl.bufferSubData(gl.ARRAY_BUFFER, 0, vnrm);
      gl.viewport(0, 0, canvas.width, canvas.height);
      gl.clearColor(0.9, 0.9, 0.9, 1); gl.clear(gl.COLOR_BUFFER_BIT | gl.DEPTH_BUFFER_BIT);
      gl.enable(gl.DEPTH_TEST); gl.enable(gl.CULL_FACE); gl.cullFace(gl.BACK);
      gl.useProgram(prog);
      gl.uniformMatrix4fv(U.uVP, false, cam.viewProj);
      gl.uniform3fv(U.uCam, cam.pos); gl.uniform3fv(U.uL, cam.light);
      gl.uniform4fv(U.uAbs, cam.flavor.absorb); gl.uniform4fv(U.uCore, cam.flavor.core); gl.uniform4fv(U.uGlow, cam.flavor.glow);
      gl.uniform4fv(U.uAO, aoArr); gl.uniform1i(U.uAOn, K);
      gl.disable(gl.BLEND);
      gl.bindVertexArray(bd.vao); gl.drawElements(gl.TRIANGLES, sweep.index.length, gl.UNSIGNED_INT, 0);
      gl.bindVertexArray(cat.vao);
      gl.drawElements(gl.TRIANGLES, geo.index.length - geo.shellIndexCount, gl.UNSIGNED_INT, geo.shellIndexCount * 4);
      gl.enable(gl.BLEND); gl.blendFunc(gl.SRC_ALPHA, gl.ONE_MINUS_SRC_ALPHA); gl.depthMask(false);
      gl.drawElements(gl.TRIANGLES, geo.shellIndexCount, gl.UNSIGNED_INT, 0);
      gl.depthMask(true); gl.disable(gl.BLEND);
    },
  };
}
