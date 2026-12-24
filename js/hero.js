/* Home banner: a small trained network proposes a transformer core, and the core shows its finite element field.
   Data (assets/figures/hero.*): six cores solved offline on one shared triangle mesh, plus the network weights.
   The browser only draws triangles and blends solutions while one core changes into the next.
   Slow or missing GPU: a still picture (hero.webp, hero-phone.webp) is used. */
(function () {
  const host = document.querySelector('.scene.design'); if (!host) return;
  const [cv, nv] = host.querySelectorAll('canvas'), PERIOD = 6.5, SOLVE = 2.1, MORPH = 1.7;
  const ease = x => { x = Math.min(1, Math.max(0, x)); return x * x * (3 - 2 * x); };
  const mix = (a, b, k) => a + (b - a) * k;

  const VS = `in vec2 pos;in vec2 a0,a1;in vec4 b0,b1;in vec3 bc;in float rg;
uniform vec4 V;uniform float RX[5],RY[5],BX[5],BY[5],K;out vec2 A,Q;out vec4 S;out vec3 C;flat out float G;
float mp(float v,float r[5],float b[5]){float x=abs(v),l=0.,m=0.;for(int i=0;i<5;i++){if(x<=r[i]+1e-3)return sign(v)*(m+(x-l)/(r[i]-l)*(b[i]-m));l=r[i];m=b[i];}return sign(v)*m;}
void main(){A=mix(a0,a1,K);S=mix(b0,b1,K);C=bc;G=rg;Q=vec2(mp(pos.x,RX,BX),mp(pos.y,RY,BY));gl_Position=vec4((Q-V.xy)*V.zw,0,1);}`;
  const FS = `in vec2 A,Q;in vec4 S;in vec3 C;flat in float G;uniform vec2 I,HP;uniform vec4 W4;uniform float mm,leg,HW;out vec4 o;
const vec3 BG=vec3(.973,.980,.984);
vec3 ramp(float t){t=clamp(t,0.,1.);vec3 a=vec3(.93,.965,.975),b=vec3(.66,.82,.86),c=vec3(.13,.47,.66),d=vec3(.07,.17,.42),e=vec3(.86,.29,.13),f=vec3(1.,.70,.28);
 return t<.18?mix(a,b,t/.18):t<.42?mix(b,c,(t-.18)/.24):t<.66?mix(c,d,(t-.42)/.24):t<.86?mix(d,e,(t-.66)/.20):mix(e,f,(t-.86)/.14);}
void main(){bool core=G>.5&&G<1.5;float f=A.x*I.x+A.y*I.y;
 vec2 g=vec2(dFdx(f),dFdy(f))*mm*leg;                    // the potential is linear in a triangle, so this is its exact flux density
 float k=smoothstep(.10,-.25,Q.x/HP.x+.10*sin(Q.y/HP.y*2.6));
 float b=mix(length(S.xy*I.x+S.zw*I.y),length(g),k);
 vec3 c=core?ramp(.10+b*.76):mix(BG,ramp(.18+min(b*1.6,.36)),smoothstep(0.,.55,b*1.8));
 float u=f*12.,w=fwidth(u),l=(1.-smoothstep(.55,1.45,abs(fract(u)-.5)/w))*(1.-smoothstep(.35,.9,w));
 float r=length(max(abs(Q)-HP,0.))/HP.y;                 // distance from the core
 c=mix(c,core?vec3(1.):vec3(.07,.17,.42),l*(core?.62:.34*exp(-r*1.5)));
 vec3 e=C/fwidth(C);float ed=1.-smoothstep(.2,1.1,min(e.x,min(e.y,e.z)));
 float far=.62*exp(-r*2.3)*(1.-smoothstep(0.,.9,Q.x/HP.x));
 c=mix(c,core?vec3(1.):vec3(.16,.29,.48),ed*(core?.36*k:max(k*.42*step(r,.001),.52*far)));
 // round wires: two layers by eighteen turns in each winding
 float x=abs(Q.x);vec2 pk=x<(W4.y+W4.z)*.5?W4.xy:W4.zw,pt=vec2((pk.y-pk.x)/2.,2.*HW/18.),q=vec2(x-pk.x,Q.y+HW)/pt;
 if(!core&&q.x>0.&&q.x<2.&&q.y>0.&&q.y<18.){vec2 h=(fract(q)-.5)*pt;float R=min(pt.x,pt.y)*.47,d=length(h),aw=1./mm;
  vec2 n=vec2(h.x*sign(Q.x),h.y)/R;float sh=clamp(.62+.42*dot(n,vec2(-.5,.62))+.2*(1.-dot(n,n)),0.,1.);
  c=mix(c,mix(vec3(.55,.28,.14),vec3(.96,.66,.42),sh),smoothstep(R+aw*.6,R-aw*.6,d));}
 o=vec4(c,1.);}`;

  // compiles in the background where possible, so the page does not freeze
  async function program(gl) {
    const par = gl.getExtension('KHR_parallel_shader_compile'), p = gl.createProgram();
    for (const [t, s] of [[gl.VERTEX_SHADER, VS], [gl.FRAGMENT_SHADER, FS]]) { const o = gl.createShader(t); gl.shaderSource(o, '#version 300 es\nprecision highp float;\n' + s); gl.compileShader(o); gl.attachShader(p, o); }
    gl.linkProgram(p);
    if (par) while (!gl.isContextLost() && !gl.getProgramParameter(p, par.COMPLETION_STATUS_KHR)) await new Promise(ok => setTimeout(ok, 30));
    if (!gl.getProgramParameter(p, gl.LINK_STATUS)) throw new Error('shader ' + (gl.getAttachedShaders(p) || []).map(s => gl.getShaderInfoLog(s)).join(' '));
    return p;
  }

  // forward pass of the 3-8-8-4 network; returns the values of every layer
  function forward(net, x) {
    const h = [x];
    net.W.forEach((w, i) => { const v = h[i]; h.push(w.map((row, r) => { let s = net.b[i][r]; for (let c = 0; c < row.length; c++) s += row[c] * v[c]; return i < 2 ? Math.tanh(s) : s; })); });
    return h;
  }

  async function start() {
    const gl = cv.getContext('webgl2', { alpha: false, antialias: true, depth: false, powerPreference: 'low-power', failIfMajorPerformanceCaveat: true }); if (!gl) return still();
    const info = gl.getExtension('WEBGL_debug_renderer_info');
    if (/swiftshader|llvmpipe|software|basic render/i.test(gl.getParameter(info ? info.UNMASKED_RENDERER_WEBGL : gl.RENDERER))) return still();
    const get = async (f, k) => { const r = await fetch('assets/figures/' + f); if (!r.ok) throw new Error(f); return r[k](); };
    const [m, buf, p] = await Promise.all([get('hero.json', 'json'), get('hero.bin', 'arrayBuffer'), program(gl)]);
    const D = m.bp.length, v = m.m * 3; let o = 0; const take = (T, n) => { const a = new T(buf, o, n); o += a.byteLength; return a; };
    const P = take(Int16Array, m.n * 2), Z = m.bp.map(() => take(Int16Array, m.n * 2)), T = take(Uint16Array, v), R = take(Uint8Array, m.m);
    const full = m.bp.map(b => [[b[0], b[1], b[2], m.fx], [b[3], b[4], b[5], m.fy]]); // half sizes: leg, window, core, air
    const map = (x, r, b) => { const s = Math.sign(x); x = Math.abs(x); let l = 0, q = 0; for (let i = 0; i < 4; i++) { if (x <= r[i] + 1e-3) return s * (q + (x - l) / (r[i] - l) * (b[i] - q)); l = r[i]; q = b[i]; } return s * q; };
    const X0 = new Float32Array(m.n), Y0 = new Float32Array(m.n); for (let i = 0; i < m.n; i++) { X0[i] = P[2 * i] / 32767 * m.DX; Y0[i] = P[2 * i + 1] / 32767 * m.DY; }

    gl.useProgram(p);
    const put = data => { const b = gl.createBuffer(); gl.bindBuffer(gl.ARRAY_BUFFER, b); gl.bufferData(gl.ARRAY_BUFFER, data, gl.STATIC_DRAW); return b; };
    const bind = (b, n, s) => { const l = gl.getAttribLocation(p, n); gl.bindBuffer(gl.ARRAY_BUFFER, b); gl.enableVertexAttribArray(l); gl.vertexAttribPointer(l, s, gl.FLOAT, false, 0, 0); };
    const pos = new Float32Array(v * 2), bc = new Float32Array(v * 3), rg = new Float32Array(v);
    for (let q = 0; q < v; q++) { pos[2 * q] = X0[T[q]]; pos[2 * q + 1] = Y0[T[q]]; bc[3 * q + q % 3] = 1; rg[q] = R[(q / 3) | 0]; }
    bind(put(pos), 'pos', 2); bind(put(bc), 'bc', 3); bind(put(rg), 'rg', 1);

    // per core: potential and node-averaged flux density for both current modes; core and surroundings are averaged apart
    const sets = [];
    for (let k = 0; k < D; k++) {
      const [bx, by] = full[k], X = X0.map(x => map(x, m.RX, bx)), Y = Y0.map(y => map(y, m.RY, by)), z = Z[k], a = new Float32Array(v * 2), b = new Float32Array(v * 4), acc = new Float32Array(m.n * 8), wt = new Float32Array(m.n * 2);
      const pot = (n, q) => z[2 * n + q] / 32767 * (q ? m.a1 : m.a0);
      for (let e = 0; e < m.m; e++) {
        const i = T[3 * e], j = T[3 * e + 1], l = T[3 * e + 2], g = R[e] === 1 ? 1 : 0, b1 = Y[j] - Y[l], b2 = Y[l] - Y[i], b3 = Y[i] - Y[j], c1 = X[l] - X[j], c2 = X[i] - X[l], c3 = X[j] - X[i], S = Math.abs(c3 * b2 - c2 * b3), E = [];
        for (let q = 0; q < 2; q++) { const A = pot(i, q), B = pot(j, q), C = pot(l, q); E.push(A * c1 + B * c2 + C * c3, -(A * b1 + B * b2 + C * b3)); }
        for (const n of [i, j, l]) { wt[2 * n + g] += S; for (let c = 0; c < 4; c++) acc[8 * n + 4 * g + c] += E[c]; }
      }
      for (let q = 0; q < v; q++) { const n = T[q], g = R[(q / 3) | 0] === 1 ? 1 : 0; a[2 * q] = pot(n, 0); a[2 * q + 1] = pot(n, 1); for (let c = 0; c < 4; c++) b[4 * q + c] = acc[8 * n + 4 * g + c] / wt[2 * n + g] * bx[0]; }
      sets.push([put(a), put(b)]);
      await new Promise(ok => setTimeout(ok)); // keep the page responsive while preparing
    }

    const H = m.net.x.map(x => forward(m.net, x)), dims = H.map(h => h[3].map((q, i) => Math.exp(q * m.net.ys[i] + m.net.ym[i]))); // mm: half leg, window width, window height, gap
    host.dataset.check = Math.max(...dims.flatMap((d, k) => [d[0] - m.bp[k][0], d[0] + d[1] - m.bp[k][1], d[2] / 2 - m.bp[k][4], d[3] / 2 - m.bp[k][3]].map(Math.abs))).toFixed(4); // network output against the solved cores
    const u = Object.fromEntries(['V', 'K', 'I', 'HP', 'W4', 'mm', 'leg', 'HW', 'RX', 'RY', 'BX', 'BY'].map(n => [n, gl.getUniformLocation(p, n)])), x = nv.getContext('2d');
    gl.uniform1fv(u.RX, [...m.RX, 1e6]); gl.uniform1fv(u.RY, [...m.RY, 1e6]);
    const maxH = Math.max(...m.bp.map(b => b[5])), maxW = Math.max(...m.bp.map(b => b[2]));
    let scale = 1, gaps = [], n = 0, prev = 0, done = false, dead = false, cur = -1;

    function draw(t, dt) {
      if (dead) return;
      const w = host.clientWidth, h = host.clientHeight, dpr = Math.min(devicePixelRatio || 1, 2), d = Math.min(dpr, 2200 / w) * scale, W = Math.round(w * d), Hh = Math.round(h * d);
      if (cv.width !== W || cv.height !== Hh) { cv.width = W; cv.height = Hh; }
      if (nv.width !== Math.round(w * dpr) || nv.height !== Math.round(h * dpr)) { nv.width = Math.round(w * dpr); nv.height = Math.round(h * dpr); }
      const i = Math.floor(t / PERIOD), tt = t - i * PERIOD, a = (i + D - 1) % D, b = i % D, k = i ? ease((tt - SOLVE) / MORPH) : 1;
      // layout in CSS pixels: core on the right on wide screens, below the network on phones
      const small = w < 960, s = small ? Math.min((w - 48) / (2 * maxW), h * .32 / (2 * maxH)) : Math.min(h * .68 / (2 * maxH), w * .40 / (2 * maxW));
      const cx = small ? w / 2 : w - maxW * s - Math.max(24, w * .05), cy = small ? h * .47 : h * .5;
      const bx = full[a][0].map((q, j) => mix(q, full[b][0][j], k)), by = full[a][1].map((q, j) => mix(q, full[b][1][j], k));
      if (cur !== i) { bind(sets[a][0], 'a0', 2); bind(sets[b][0], 'a1', 2); bind(sets[a][1], 'b0', 4); bind(sets[b][1], 'b1', 4); cur = i; }
      // the air is stretched if needed, so the mesh always reaches the edge of the banner
      const ex = Math.max(m.fx, (Math.max(cx, w - cx) + 4) / s), ey = Math.max(m.fy, (Math.max(cy, h - cy) + 4) / s), th = t * .75 + .5;
      const wx = q => mix(bx[0], bx[1], (q - m.RX[0]) / (m.RX[1] - m.RX[0]));
      gl.viewport(0, 0, W, Hh); gl.clearColor(.973, .980, .984, 1); gl.clear(gl.COLOR_BUFFER_BIT);
      gl.uniform4f(u.V, (w / 2 - cx) / s, (cy - h / 2) / s, 2 * s / w, 2 * s / h); gl.uniform1f(u.K, k); gl.uniform1f(u.mm, s * W / w); gl.uniform1f(u.leg, bx[0]); gl.uniform1f(u.HW, m.HW / m.RY[1] * by[1]);
      gl.uniform1fv(u.BX, [bx[0], bx[1], bx[2], ex, 1e6]); gl.uniform1fv(u.BY, [by[0], by[1], by[2], ey, 1e6]);
      gl.uniform2f(u.I, .72 + .28 * Math.cos(th), .30 * Math.sin(th)); gl.uniform2f(u.HP, bx[2], by[2]); gl.uniform4f(u.W4, wx(m.P[0]), wx(m.P[1]), wx(m.Q[0]), wx(m.Q[1]));
      gl.drawArrays(gl.TRIANGLES, 0, v);
      network(x, dpr, w, h, small, { net: m.net, a, b, tt: i ? tt : 9, H, dims, cx, cy, s, bx, by });
      if (!dt || done) return;
      // speed check: median time between frames; first a smaller canvas, then the still picture
      const now = performance.now(); if (prev && now - prev < 1000 && ++n > 4) gaps.push(now - prev); prev = now;
      if (gaps.length < 15) return;
      const mid = gaps.sort((p, q) => p - q)[7]; gaps = []; n = 0;
      if (mid < 50) done = true; else if (scale === 1) scale = .6; else { dead = true; still(); }
    }
    cv.addEventListener('webglcontextlost', () => { dead = true; still(); });
    host.dataset.mode = 'live'; const S = Scene(host, draw, 30, .75); requestAnimationFrame(() => host.classList.add('on'));
    addEventListener('resize', () => S.redraw());
  }

  /* The network: line width and colour are weight times input value, node colour is the node value */
  const NAVY = '29,69,102', RUST = '184,72,29', INK = '#12263a', MUTED = '#566574';
  function network(x, dpr, w, h, small, q) {
    x.setTransform(dpr, 0, 0, dpr, 0, 0); x.clearRect(0, 0, w, h);
    const net = q.net, pad = Math.min(80, Math.max(20, w * .05)), left = small ? pad + 6 : pad + 104, coreL = q.cx - Math.max(...q.dims.map(d => 2 * d[0] + d[1])) * q.s;
    const right = small ? w - pad - 6 : coreL - Math.max(170, w * .125), top = small ? 78 : h * .135, bot = small ? h * .27 : h * .52, my = (top + bot) / 2;
    if (right - left < 150) return; // no room beside the core
    const N = [3, 8, 8, 4], X = l => mix(left, right, l / 3), Y = (l, i) => my + (i - (N[l] - 1) / 2) * (bot - top) / (l % 3 ? 7 : 4.4), r = small ? 5 : Math.min(9, h * .0115);
    // the signal moves one layer every .55 s; layers behind its front already hold the new values
    const f = q.tt / .55, on = l => ease((f - l) * 1.6 + .2), val = (l, i) => mix(q.H[q.a][l][i], q.H[q.b][l][i], on(l));
    const line = (x0, y0, x1, y1) => { x.beginPath(); x.moveTo(x0, y0); x.lineTo(x1, y1); x.stroke(); };
    x.lineCap = 'round';
    for (let l = 0; l < 3; l++) for (let j = 0; j < N[l + 1]; j++) for (let i = 0; i < N[l]; i++) {
      const c = net.W[l][j][i] * val(l, i), m = Math.min(1, Math.abs(c) / 1.1), x0 = X(l), y0 = Y(l, i), x1 = X(l + 1), y1 = Y(l + 1, j), col = c > 0 ? NAVY : RUST, g = f - l;
      x.strokeStyle = `rgba(${col},${.10 + .5 * m})`; x.lineWidth = .7 + 1.7 * m; line(x0, y0, x1, y1);
      if (g > 0 && g < 1.25 && m > .08) { const p = Math.min(1, g), z = Math.max(0, g - .25); x.strokeStyle = `rgba(${col},.95)`; x.lineWidth = 1.2 + 2 * m; line(mix(x0, x1, z), mix(y0, y1, z), mix(x0, x1, p), mix(y0, y1, p)); }
    }
    if (!small) { // leaders from the outputs to the dimension each one sets
      const L = q.cx, C = q.cy, s = q.s, up = C - q.by[2] * s - 14, xh = L - q.bx[2] * s - 16, sx = X(3) + r + 108;
      const dim = (ax, ay, bx, by) => { const v = ax === bx ? 5 : 0, u = 5 - v; line(ax, ay, bx, by); line(ax - v, ay - u, ax + v, ay + u); line(bx - v, by - u, bx + v, by + u); };
      x.strokeStyle = INK; x.lineWidth = 1.2; dim(L - q.bx[0] * s, up, L + q.bx[0] * s, up); dim(L - q.bx[1] * s, up, L - q.bx[0] * s - 6, up); dim(xh, C - q.by[1] * s, xh, C + q.by[1] * s);
      const lead = pts => { x.beginPath(); x.moveTo(...pts[0]); for (let i = 1; i < pts.length - 1; i++) { const [p, c, n] = [pts[i - 1], pts[i], pts[i + 1]]; x.arcTo(...c, ...n, Math.min(7, Math.hypot(p[0] - c[0], p[1] - c[1]) / 2, Math.hypot(n[0] - c[0], n[1] - c[1]) / 2)); } x.lineTo(...pts[pts.length - 1]); x.strokeStyle = 'rgba(248,250,251,.9)'; x.lineWidth = 4; x.stroke(); x.strokeStyle = INK; x.lineWidth = 1.2; x.stroke(); };
      const x0 = sx + 14, wc = L - (q.bx[0] + q.bx[1]) / 2 * s, y0 = i => Y(3, i);
      lead([[sx, y0(0)], [x0, y0(0)], [x0, up - 26], [L, up - 26], [L, up]]); lead([[sx, y0(1)], [x0 + 14, y0(1)], [x0 + 14, up - 14], [wc, up - 14], [wc, up]]);
      lead([[sx, y0(2)], [xh, y0(2)]]); lead([[sx, y0(3)], [x0, y0(3)], [x0, C], [L - q.bx[0] * s, C]]);
      x.fillStyle = INK; x.beginPath(); x.arc(L - q.bx[0] * s, C, 3, 0, 7); x.fill();
    }
    x.lineWidth = 1.2; x.strokeStyle = INK;
    for (let l = 0; l < 4; l++) for (let i = 0; i < N[l]; i++) { const a = Math.max(-1, Math.min(1, val(l, i))); x.beginPath(); x.arc(X(l), Y(l, i), r, 0, 7); x.fillStyle = '#fff'; x.fill(); x.fillStyle = `rgba(${a > 0 ? NAVY : RUST},${.12 + .85 * Math.abs(a)})`; x.fill(); x.stroke(); }
    if (small) return;
    x.font = `500 ${Math.round(Math.min(15, Math.max(13, w * .0098)))}px 'Pretendard Variable',Pretendard,sans-serif`; x.textBaseline = 'middle';
    const label = (a, b, tx, ty) => { x.fillStyle = INK; x.fillText(a, tx, ty - 9); x.fillStyle = MUTED; x.fillText(b, tx, ty + 10); };
    const inp = j => { const g = o => mix(net.xl[j], net.xh[j], (net.x[o][j] + 1) / 2); return mix(g(q.a), g(q.b), on(0)); }, out = j => mix(q.dims[q.a][j], q.dims[q.b][j], on(3));
    x.textAlign = 'right';
    label('Power', (Math.exp(inp(0)) / 1e3).toFixed(1) + ' kW', left - r - 10, Y(0, 0)); label('Frequency', (Math.exp(inp(1)) / 1e3).toFixed(0) + ' kHz', left - r - 10, Y(0, 1)); label('Loss weight', inp(2).toFixed(2), left - r - 10, Y(0, 2));
    x.textAlign = 'left';
    [['Centre leg', 2 * out(0), 1], ['Window width', out(1), 1], ['Window height', out(2), 1], ['Air gap', out(3), 2]].forEach(([a, b, c], i) => label(a, b.toFixed(c) + ' mm', right + r + 10, Y(3, i)));
  }

  function still() {
    host.dataset.mode = 'still'; const b = host.querySelector('.pause'); if (b) b.remove(); if (host.querySelector('.still')) return;
    const i = new Image(); i.className = 'still'; i.alt = ''; i.onload = () => { cv.remove(); nv.remove(); }; i.src = 'assets/images/' + (innerWidth < 960 ? 'hero-phone.webp' : 'hero.webp'); host.prepend(i);
  }
  const go = () => start().catch(e => { console.warn(e); still(); });
  if (document.readyState === 'complete') go(); else addEventListener('load', go);
})();
