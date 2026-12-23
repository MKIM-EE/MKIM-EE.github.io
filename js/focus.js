/* Research figure: |Bz| above a coil array as a relief surface; the focus follows the pointer, currents are re-solved every frame. */
(function () {
  const host = document.querySelector('.scene.focus'); if (!host) return; const cv = host.querySelector('canvas'), out = host.querySelector('.probe');
  const gl = cv.getContext('webgl2', { antialias: true, alpha: false }); if (!gl) return;
  const M = MFC, n = 141, K = M.coils.length, G = M.basis(n), solve = M.solver(), I = new Float32Array(K), z = new Float32Array(n * n), nz = new Float32Array(n * n * 3);
  const xy = new Float32Array(n * n * 2), idx = new Uint32Array((n - 1) * (n - 1) * 6); let q = 0;
  for (let j = 0; j < n; j++) for (let i = 0; i < n; i++) { xy[2 * (j * n + i)] = i / (n - 1) * 2 - 1; xy[2 * (j * n + i) + 1] = j / (n - 1) * 2 - 1; if (i < n - 1 && j < n - 1) { const a = j * n + i; idx.set([a, a + 1, a + n, a + 1, a + n + 1, a + n], q); q += 6; } }
  const cam = `uniform mat4 VP;`, ramp = `vec3 ramp(float t){t=clamp(t,0.,1.);vec3 a=vec3(.86,.93,.96),b=vec3(.45,.72,.82),c=vec3(.13,.45,.62),d=vec3(.95,.60,.26),e=vec3(.86,.30,.13);return t<.16?mix(a,b,t/.16):t<.42?mix(b,c,(t-.16)/.26):t<.75?mix(c,d,(t-.42)/.33):mix(d,e,(t-.75)/.25);}`;
  const p = GLX.prog(gl, `in vec2 xy;in float z;in vec3 nn;${cam}out vec3 P;out vec3 N;void main(){P=vec3(xy.x,z,xy.y);N=nn;gl_Position=VP*vec4(xy.x,z*.78,xy.y,1);}`,
   `in vec3 P;in vec3 N;uniform vec3 eye;uniform vec2 tg;out vec4 o;${ramp}
    float line(float v,float w){float f=fwidth(v);return (1.-smoothstep(w,w+1.,abs(fract(v-.5)-.5)/f))*(1.-smoothstep(.3,.8,f));}
    void main(){vec3 n=normalize(N),v=normalize(eye-P),l=normalize(vec3(-.5,.8,.25));float t=P.y;vec3 b=ramp(t);float d=max(dot(n,l),0.),r=pow(1.-max(dot(n,v),0.),2.5);
     vec3 c=b*(.72+.36*d)+vec3(1.)*pow(max(dot(reflect(-l,n),v),0.),30.)*.20;
     float g=max(line(P.x*17.5,.25),line(P.z*17.5,.25)),k=line(t*14.,.35); c=mix(c,mix(vec3(.55,.66,.73),vec3(1.),smoothstep(.05,.25,t)),g*.42); c=mix(c,vec3(1.),k*.75*smoothstep(.06,.16,t));
     float e=max(abs(P.x),abs(P.z)); float a=smoothstep(1.,.62,e)*max(smoothstep(.0,.14,t)*.96,g*.55); c=min(c,1.); o=vec4(c*a,a);}`);
  const vao = gl.createVertexArray(); gl.bindVertexArray(vao); GLX.attr(gl, p, 'xy', xy, 2); const bz = GLX.attr(gl, p, 'z', z, 1, 0, 0, 1), bn = GLX.attr(gl, p, 'nn', nz, 3, 0, 0, 1); gl.bindBuffer(gl.ELEMENT_ARRAY_BUFFER, gl.createBuffer()); gl.bufferData(gl.ELEMENT_ARRAY_BUFFER, idx, gl.STATIC_DRAW);
  // coils: flat square loops below the surface, brightness follows the current
  const cp = GLX.prog(gl, `in vec3 c;in float k;${cam}uniform float I[${K}];out float J;out float E;void main(){J=I[int(k)];E=c.z;gl_Position=VP*vec4(c.x,-.40,c.y,1);}`, `in float J;in float E;out vec4 o;void main(){float a=pow(abs(J),.6);vec3 q=mix(vec3(.74,.79,.83),J>0.?vec3(.86,.36,.12):vec3(.08,.42,.58),a);float s=(.75+.25*a)*smoothstep(1.,.45,abs(E));o=vec4(q*s,s);}`);
  const cvtx = [], ck = []; M.coils.forEach((c, k) => { const h = M.SIDE / 2, s = 1 / M.HALF, w = .0032; for (const g of [0, .007, .014]) for (let e = 0; e < 4; e++) { const H = h - g, A = [[-H, -H], [H, -H], [H, H], [-H, H]], a = A[e], b = A[(e + 1) % 4], nx = (b[1] - a[1]) / (2 * H), ny = -(b[0] - a[0]) / (2 * H); const v = (P, t) => cvtx.push((c[0] + P[0] + nx * w * t) * s, (c[1] + P[1] + ny * w * t) * s, t); v(a, -1); v(b, -1); v(a, 1); v(b, -1); v(b, 1); v(a, 1); for (let i = 0; i < 6; i++) ck.push(k); } });
  const vao2 = gl.createVertexArray(); gl.bindVertexArray(vao2); GLX.attr(gl, cp, 'c', new Float32Array(cvtx), 3); GLX.attr(gl, cp, 'k', new Float32Array(ck), 1);
  const mul = (a, b) => { const r = new Float32Array(16); for (let i = 0; i < 4; i++) for (let j = 0; j < 4; j++) for (let k = 0; k < 4; k++) r[i * 4 + j] += b[i * 4 + k] * a[k * 4 + j]; return r; };
  let VP, EYE, tgt = [.05, -.02], cur = [.05, -.02], ptr = 0, last = 0;
  function camera(t) {
    const cs = getComputedStyle(host), fx = +(cs.getPropertyValue('--fx') || .5), zm = +(cs.getPropertyValue('--zoom') || 1), yaw = -.52 + .10 * Math.sin(t * .13), el = .50, D = 3.5 / zm, asp = cv.width / cv.height, f = 1 / Math.tan(.34);
    EYE = [Math.sin(yaw) * Math.cos(el) * D, Math.sin(el) * D, Math.cos(yaw) * Math.cos(el) * D]; const F = EYE.map(v => -v / D), R = [Math.cos(yaw), 0, -Math.sin(yaw)], U = [R[1] * F[2] - R[2] * F[1], R[2] * F[0] - R[0] * F[2], R[0] * F[1] - R[1] * F[0]], dot = (a, b) => a[0] * b[0] + a[1] * b[1] + a[2] * b[2];
    const V = [R[0], U[0], -F[0], 0, R[1], U[1], -F[1], 0, R[2], U[2], -F[2], 0, -dot(R, EYE), -dot(U, EYE), dot(F, EYE), 1], N = .1, Z = 20;
    VP = mul([f / asp, 0, 0, 0, 0, f, 0, 0, -(2 * fx - 1), -.06, -(Z + N) / (Z - N), -1, 0, 0, -2 * Z * N / (Z - N), 0], V);
    camera.ray = (x, y) => { const a = (x - (2 * fx - 1)) * asp / f, b = (y - .06) / f, d = [0, 1, 2].map(i => R[i] * a + U[i] * b + F[i]), s = -(EYE[1] - .12) / d[1]; return s > 0 ? [EYE[0] + d[0] * s, EYE[2] + d[2] * s] : null; };
  }
  function draw(t, dt) {
    GLX.fit(cv); camera(t); if (t - last > 2.2 || !ptr) { ptr = 0; tgt = [.105 * Math.sin(t * .42 + .6), .085 * Math.sin(t * .63 + .3)]; }
    const e = 1 - Math.exp(-(dt || 1) * 4.5); cur[0] += (tgt[0] - cur[0]) * e; cur[1] += (tgt[1] - cur[1]) * e; solve(cur[0], cur[1], I);
    let m = 0, w = 0; z.fill(0); for (let k = 0; k < K; k++) { const g = G[k], c = I[k]; for (let i = 0; i < z.length; i++) z[i] += c * g[i]; } for (let i = 0; i < z.length; i++) { const v = Math.abs(z[i]); if (v > m) { m = v; w = i; } }
    for (let i = 0; i < z.length; i++) { const v = z[i] / m; z[i] = Math.sqrt(v * v + .0004) - .02; }
    const s = (n - 1) / 4 * .78; for (let j = 0; j < n; j++) for (let i = 0; i < n; i++) { const a = j * n + i; nz[3 * a] = -(z[j * n + Math.min(i + 1, n - 1)] - z[j * n + Math.max(i - 1, 0)]) * s; nz[3 * a + 1] = 1; nz[3 * a + 2] = -(z[Math.min(j + 1, n - 1) * n + i] - z[Math.max(j - 1, 0) * n + i]) * s; }
    gl.viewport(0, 0, cv.width, cv.height); gl.clearColor(1, 1, 1, 1); gl.clear(gl.COLOR_BUFFER_BIT | gl.DEPTH_BUFFER_BIT);
    gl.useProgram(cp.p); gl.bindVertexArray(vao2); gl.disable(gl.DEPTH_TEST); gl.enable(gl.BLEND); gl.blendFunc(gl.ONE, gl.ONE_MINUS_SRC_ALPHA); gl.uniformMatrix4fv(cp.u('VP'), false, VP); gl.uniform1fv(cp.u('I'), I); gl.drawArrays(gl.TRIANGLES, 0, ck.length);
    gl.blendFunc(gl.ONE, gl.ONE_MINUS_SRC_ALPHA); gl.enable(gl.DEPTH_TEST); gl.useProgram(p.p); gl.bindVertexArray(vao); gl.bindBuffer(gl.ARRAY_BUFFER, bz); gl.bufferSubData(gl.ARRAY_BUFFER, 0, z); gl.bindBuffer(gl.ARRAY_BUFFER, bn); gl.bufferSubData(gl.ARRAY_BUFFER, 0, nz); gl.uniformMatrix4fv(p.u('VP'), false, VP); gl.uniform3f(p.u('eye'), ...EYE); gl.drawElements(gl.TRIANGLES, idx.length, gl.UNSIGNED_INT, 0);
    if (out) out.textContent = `Focus at (${(cur[0] * 1e3).toFixed(0)}, ${(cur[1] * 1e3).toFixed(0)}) mm, peak ${m.toFixed(2)} \u00b5T per A`;
  }
  const S = Scene(host, (t, d) => { draw.t = t; draw(t, d); });
  host.addEventListener('pointermove', e => { const r = cv.getBoundingClientRect(), g = camera.ray((e.clientX - r.left) / r.width * 2 - 1, 1 - (e.clientY - r.top) / r.height * 2); if (!g) return; const c = v => Math.max(-.15, Math.min(.15, v * M.HALF)); if (Math.abs(g[0]) > 1.2 || Math.abs(g[1]) > 1.2) return; tgt = [c(g[0]), c(g[1])]; ptr = 1; last = draw.t; });
  addEventListener('resize', () => S.redraw()); host.classList.add('live');
})();
