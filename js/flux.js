/* Research figure: live superposition of two FEM solutions (magnetizing and leakage) of a planar transformer (data: assets/figures/planar.*). */
(async function () {
  const host = document.querySelector('.scene.flux'); if (!host) return; const cv = host.querySelector('canvas'), out = host.querySelector('.probe');
  const gl = cv.getContext('webgl2', { antialias: true, alpha: false }); if (!gl) return;
  const base = document.currentScript?.dataset.base || '';
  const [m, buf] = await Promise.all([fetch(base + 'planar.json').then(r => r.json()), fetch(base + 'planar.bin').then(r => r.arrayBuffer())]);
  let o = 0; const P = new Int16Array(buf, o, m.n * 2); o += m.n * 4; const A = new Float32Array(buf, o, m.n * 2); o += m.n * 8; const T = new Uint16Array(buf, o, m.m * 3); o += m.m * 6; const R = new Uint8Array(buf, o, m.m);
  // per-element B for both modes (tesla), expanded to unshared vertices so each element keeps its own flat value too
  const X = i => P[2 * i] / 32767 * m.dx, Y = i => P[2 * i + 1] / 32767 * m.dy, v = m.m * 3;
  const pos = new Float32Array(v * 2), a = new Float32Array(v * 2), bf = new Float32Array(v * 4), bs = new Float32Array(v * 4), bc = new Float32Array(v * 3), rg = new Float32Array(v);
  const E = new Float32Array(m.m * 4), acc = new Float32Array(m.n * 4 * 4), wt = new Float32Array(m.n * 4);
  for (let e = 0; e < m.m; e++) {
    const [i, j, k] = [T[3 * e], T[3 * e + 1], T[3 * e + 2]], b1 = Y(j) - Y(k), b2 = Y(k) - Y(i), b3 = Y(i) - Y(j), c1 = X(k) - X(j), c2 = X(i) - X(k), c3 = X(j) - X(i), S2 = Math.abs(c3 * b2 - c2 * b3) * 1e-3;
    for (let q = 0; q < 2; q++) { const s = q ? m.a1 : m.a0; E[4 * e + 2 * q] = (A[2 * i + q] * c1 + A[2 * j + q] * c2 + A[2 * k + q] * c3) * s / S2; E[4 * e + 2 * q + 1] = -(A[2 * i + q] * b1 + A[2 * j + q] * b2 + A[2 * k + q] * b3) * s / S2; }
    const g = R[e] > 1 ? 0 : R[e]; for (const n of [i, j, k]) { const z = n * 4 + g; wt[z] += S2; for (let c = 0; c < 4; c++) acc[z * 4 + c] += E[4 * e + c] * S2; }
  }
  for (let e = 0; e < m.m; e++) for (let c = 0; c < 3; c++) {
    const n = T[3 * e + c], q = 3 * e + c, z = n * 4 + (R[e] > 1 ? 0 : R[e]); pos[2 * q] = X(n); pos[2 * q + 1] = Y(n); a[2 * q] = A[2 * n]; a[2 * q + 1] = A[2 * n + 1]; bc[3 * q + c] = 1; rg[q] = R[e];
    for (let d = 0; d < 4; d++) { bf[4 * q + d] = E[4 * e + d]; bs[4 * q + d] = acc[z * 4 + d] / wt[z]; }
  }
  const p = GLX.prog(gl, `in vec2 pos,a;in vec4 bs;in vec4 bf;in vec3 bc;in float rg;uniform vec4 V;out vec2 A,Q;out vec4 S;out vec3 C;flat out vec4 F;flat out float G;
    void main(){A=a;S=bs;F=bf;C=bc;G=rg;Q=pos;gl_Position=vec4((pos-V.xy)*V.zw,0,1);}`,
   `in vec2 A,Q;in vec4 S;in vec3 C;flat in vec4 F;flat in float G;uniform vec2 I,amp;uniform vec2 bs2;out vec4 o;
    vec3 ramp(float t){t=clamp(t,0.,1.);vec3 a=vec3(1.),b=vec3(.66,.82,.86),c=vec3(.13,.47,.66),d=vec3(.07,.17,.42),e=vec3(.86,.29,.13),f=vec3(1.,.70,.28);
     return t<.18?mix(a,b,t/.18):t<.42?mix(b,c,(t-.18)/.24):t<.66?mix(c,d,(t-.42)/.24):t<.86?mix(d,e,(t-.66)/.20):mix(e,f,(t-.86)/.14);}
    void main(){ bool core=G>.5&&G<1.5; vec2 Bs=S.xy*I.x+S.zw*I.y,Bf=F.xy*I.x+F.zw*I.y;
     // left part shows the flat element values with the mesh, right part the smoothed field
     float k=smoothstep(2.5,-2.5,Q.x+3.*sin(Q.y*.12)); float b=mix(length(Bs),length(Bf),k); float t=core?.16+b/bs2.x*.76:b/bs2.y*.5; if(!core)t=min(t,.50); vec3 c=ramp(pow(t,.85));
     float f=A.x*amp.x*I.x+A.y*amp.y*I.y; float u=f*15.; float w=fwidth(u); float l=1.-smoothstep(.55,1.45,abs(fract(u)-.5)/w*1.0); l*=1.-smoothstep(.35,.9,w);
     vec3 lc=core?vec3(1.):vec3(.07,.17,.42); c=mix(c,lc,l*(core?.62:.42));
     vec3 e=C/fwidth(C); float ed=1.-smoothstep(.2,1.1,min(e.x,min(e.y,e.z))); float far=smoothstep(100.,36.,length(Q*vec2(1.,1.4))); c=mix(c,core?vec3(1.):vec3(.10,.22,.42),ed*(core?.34:.26)*mix(.0,1.,k)*mix(.55,1.,far));
     if(G>1.5){ float cur=G<2.5?I.x+3.*I.y:-3.*I.y; vec3 cu=mix(vec3(.72,.42,.25),vec3(.93,.60,.36),.5+.5*clamp(cur/2.4,-1.,1.)); float n=G<2.5?6.:3.; float q=abs(fract((abs(Q.x)-10.4)/15.2*n)-.5)*15.2/n; float edge=7.6/n-q, aw=fwidth(Q.x); c=mix(c,cu,smoothstep(.16-aw,.16+aw,edge)); }
     o=vec4(c,1.);}`);
  gl.useProgram(p.p); GLX.attr(gl, p, 'pos', pos, 2); GLX.attr(gl, p, 'a', a, 2); GLX.attr(gl, p, 'bs', bs, 4); GLX.attr(gl, p, 'bf', bf, 4); GLX.attr(gl, p, 'bc', bc, 3); GLX.attr(gl, p, 'rg', rg, 1);
  let I = [1, 0], mouse = null, view = null;
  function draw(t) {
    GLX.fit(cv); const w = cv.width, h = cv.height, fx = +(getComputedStyle(host).getPropertyValue('--fx') || .5), zoom = +(getComputedStyle(host).getPropertyValue('--zoom') || 1);
    // keep the air domain covering the canvas; --fx places the core horizontally
    let s = Math.max(h / (2 * m.dy), w / (2 * m.dx)) * zoom, cx = -(fx - .5) * w / s; cx = Math.max(-m.dx + w / s / 2, Math.min(m.dx - w / s / 2, cx));
    view = { s, cx, w, h }; const th = t * .5 - .75; I = [Math.cos(th), .55 * Math.sin(th)];
    gl.viewport(0, 0, w, h); gl.clearColor(1, 1, 1, 1); gl.clear(gl.COLOR_BUFFER_BIT); gl.uniform4f(p.u('V'), cx, 0, 2 * s / w, 2 * s / h); gl.uniform2f(p.u('I'), ...I); gl.uniform2f(p.u('amp'), 1, m.a1 / m.a0); gl.uniform2f(p.u('bs2'), m.bcore, m.bair);
    gl.drawArrays(gl.TRIANGLES, 0, v); probe();
  }
  function probe() {
    if (!mouse || !out || !view) { return; } const r = cv.getBoundingClientRect(), d = cv.width / r.width, x = ((mouse[0] - r.left) * d - view.w / 2) / view.s + view.cx, y = -((mouse[1] - r.top) * d - view.h / 2) / view.s;
    for (let e = 0; e < m.m; e++) { const q = 6 * e, x1 = pos[q], y1 = pos[q + 1], x2 = pos[q + 2], y2 = pos[q + 3], x3 = pos[q + 4], y3 = pos[q + 5], D = (y2 - y3) * (x1 - x3) + (x3 - x2) * (y1 - y3), u = ((y2 - y3) * (x - x3) + (x3 - x2) * (y - y3)) / D, w = ((y3 - y1) * (x - x3) + (x1 - x3) * (y - y3)) / D;
      if (u >= 0 && w >= 0 && u + w <= 1) { const B = Math.hypot(E[4 * e] * I[0] + E[4 * e + 2] * I[1], E[4 * e + 1] * I[0] + E[4 * e + 3] * I[1]) * 1e3; out.textContent = ['Air', 'Core', 'Primary', 'Secondary'][R[e]] + '  ' + B.toFixed(B < 10 ? 2 : 1) + ' mT'; out.hidden = false; out.style.transform = `translate(${mouse[0] - r.left + 16}px,${mouse[1] - r.top + 16}px)`; return; } }
    out.hidden = true;
  }
  host.addEventListener('pointermove', e => { mouse = e.target.closest('a,button') ? null : [e.clientX, e.clientY]; if (!mouse && out) out.hidden = true; probe(); }); host.addEventListener('pointerleave', () => { mouse = null; if (out) out.hidden = true; });
  const S = Scene(host, draw); addEventListener('resize', () => S.redraw()); host.classList.add('live');
})();
