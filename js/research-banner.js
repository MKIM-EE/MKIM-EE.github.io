/**
 * research-banner.js
 * Decorative canvas for the Research page: magnetic flux circulating in a transformer core,
 * simulation samples flowing to a neural network, and signals firing through its layers.
 * Honors prefers-reduced-motion (draws one still frame) and pauses when off screen.
 */
(function () {
  const cv = document.getElementById('banner-canvas');
  if (!cv || !cv.getContext) return;
  const ctx = cv.getContext('2d');
  const W = 1000, H = 260;
  const still = window.matchMedia('(prefers-reduced-motion: reduce)').matches;

  const css = getComputedStyle(document.documentElement);
  const col = (n, d) => (css.getPropertyValue(n).trim() || d);
  const ACC = col('--accent', '#1f6f4a'), MUT = col('--muted', '#6b6b66');
  const LINE = col('--line', '#e4e4de'), BG = col('--bg', '#fafaf8');

  function hexRgb(h) {
    const m = /^#?([0-9a-f]{2})([0-9a-f]{2})([0-9a-f]{2})$/i.exec(h);
    return m ? [parseInt(m[1], 16), parseInt(m[2], 16), parseInt(m[3], 16)] : [31, 111, 74];
  }
  const A = hexRgb(ACC);
  const acc = a => `rgba(${A[0]},${A[1]},${A[2]},${a})`;

  // ---- geometry helpers ----
  function roundedRect(x, y, w, h, r) {
    const pts = [];
    const arc = (cx, cy, a0) => {
      for (let i = 0; i <= 8; i++) {
        const a = a0 + (Math.PI / 2) * (i / 8);
        pts.push([cx + r * Math.cos(a), cy + r * Math.sin(a)]);
      }
    };
    arc(x + w - r, y + r, -Math.PI / 2);
    arc(x + w - r, y + h - r, 0);
    arc(x + r, y + h - r, Math.PI / 2);
    arc(x + r, y + r, Math.PI);
    pts.push(pts[0]);
    const cum = [0];
    for (let i = 1; i < pts.length; i++) {
      cum.push(cum[i - 1] + Math.hypot(pts[i][0] - pts[i - 1][0], pts[i][1] - pts[i - 1][1]));
    }
    return { pts, cum, len: cum[cum.length - 1] };
  }
  function at(path, u) {
    const d = ((u % 1) + 1) % 1 * path.len;
    let i = 1;
    while (i < path.cum.length - 1 && path.cum[i] < d) i++;
    const f = (d - path.cum[i - 1]) / ((path.cum[i] - path.cum[i - 1]) || 1);
    return [path.pts[i - 1][0] + (path.pts[i][0] - path.pts[i - 1][0]) * f,
            path.pts[i - 1][1] + (path.pts[i][1] - path.pts[i - 1][1]) * f];
  }
  function trace(path) {
    ctx.beginPath();
    path.pts.forEach((p, i) => (i ? ctx.lineTo(p[0], p[1]) : ctx.moveTo(p[0], p[1])));
  }

  // ---- scene ----
  const outer = roundedRect(60, 40, 260, 180, 14);
  const win = roundedRect(130, 85, 120, 90, 6);
  const loops = [
    { path: roundedRect(81, 52, 218, 156, 30), n: 8, speed: 0.07, alpha: 0.45 },
    { path: roundedRect(95, 62, 190, 136, 24), n: 8, speed: 0.09, alpha: 0.9 },
    { path: roundedRect(109, 73, 162, 114, 18), n: 7, speed: 0.115, alpha: 0.55 },
  ];

  const layers = [3, 5, 5, 2];
  const lx = [660, 750, 840, 925];
  const nodes = layers.map((n, li) =>
    Array.from({ length: n }, (_, i) => ({ x: lx[li], y: 130 + (i - (n - 1) / 2) * 44, e: 0 })));
  const pulses = [];
  let spawnIn = 0;

  const samples = Array.from({ length: 12 }, (_, i) => ({ u: i / 12, dy: (Math.random() - 0.5) * 30, ph: Math.random() * 6 }));

  function firePulse(li) {
    const from = nodes[li][Math.floor(Math.random() * nodes[li].length)];
    const to = nodes[li + 1][Math.floor(Math.random() * nodes[li + 1].length)];
    pulses.push({ li, from, to, t: 0, dur: 0.55 + Math.random() * 0.3 });
  }

  // ---- drawing ----
  function drawStatic() {
    // core body
    ctx.beginPath();
    trace(outer);
    ctx.moveTo(win.pts[0][0], win.pts[0][1]);
    win.pts.forEach(p => ctx.lineTo(p[0], p[1]));
    ctx.fillStyle = 'rgba(107,107,102,0.10)';
    ctx.fill('evenodd');
    ctx.lineWidth = 1.4; ctx.strokeStyle = MUT;
    trace(outer); ctx.stroke();
    trace(win); ctx.stroke();

    // windings on the left limb
    ctx.strokeStyle = acc(0.75); ctx.lineWidth = 2;
    for (let y = 100; y <= 160; y += 12) {
      ctx.beginPath(); ctx.ellipse(95, y, 38, 6, 0, 0.15 * Math.PI, 0.85 * Math.PI); ctx.stroke();
    }

    // track from core to network
    ctx.setLineDash([2, 7]); ctx.strokeStyle = LINE; ctx.lineWidth = 1.4;
    ctx.beginPath(); ctx.moveTo(325, 130); ctx.lineTo(nodes[0][1].x - 12, 130); ctx.stroke();
    ctx.setLineDash([]);

    // network edges
    ctx.strokeStyle = LINE; ctx.lineWidth = 1;
    for (let li = 0; li < nodes.length - 1; li++) {
      for (const a of nodes[li]) for (const b of nodes[li + 1]) {
        ctx.beginPath(); ctx.moveTo(a.x, a.y); ctx.lineTo(b.x, b.y); ctx.stroke();
      }
    }
  }

  function drawFlux(time) {
    ctx.lineWidth = 1.2;
    for (const L of loops) {
      ctx.strokeStyle = acc(0.12); trace(L.path); ctx.stroke();
      for (let k = 0; k < L.n; k++) {
        const u = time * L.speed + k / L.n;
        for (let s = 0; s < 10; s++) {          // fading tail
          const p0 = at(L.path, u - s * 0.006), p1 = at(L.path, u - (s + 1) * 0.006);
          ctx.strokeStyle = acc(L.alpha * (1 - s / 10));
          ctx.lineWidth = 2.6 - s * 0.18;
          ctx.beginPath(); ctx.moveTo(p0[0], p0[1]); ctx.lineTo(p1[0], p1[1]); ctx.stroke();
        }
      }
    }
  }

  function drawSamples(time) {
    const x0 = 335, x1 = nodes[0][1].x - 16;
    for (const s of samples) {
      const u = (time * 0.16 + s.u) % 1;
      const x = x0 + (x1 - x0) * u;
      const y = 130 + Math.sin(u * 7 + s.ph) * 6 + s.dy * (1 - u) * 0.4;
      const a = Math.sin(Math.PI * u);
      ctx.fillStyle = acc(0.8 * a);
      ctx.beginPath(); ctx.arc(x, y, 2.4, 0, 6.283); ctx.fill();
    }
  }

  function drawNetwork(dt) {
    for (let i = pulses.length - 1; i >= 0; i--) {
      const p = pulses[i];
      p.t += dt / p.dur;
      const k = Math.min(p.t, 1), e = k * k * (3 - 2 * k);
      const x = p.from.x + (p.to.x - p.from.x) * e, y = p.from.y + (p.to.y - p.from.y) * e;
      const g = ctx.createRadialGradient(x, y, 0, x, y, 12);
      g.addColorStop(0, acc(0.9)); g.addColorStop(1, acc(0));
      ctx.fillStyle = g; ctx.beginPath(); ctx.arc(x, y, 12, 0, 6.283); ctx.fill();
      if (p.t >= 1) {
        p.to.e = 1;
        if (p.li + 1 < nodes.length - 1) { firePulse(p.li + 1); if (Math.random() < 0.5) firePulse(p.li + 1); }
        pulses.splice(i, 1);
      }
    }
    for (const layer of nodes) for (const n of layer) {
      n.e = Math.max(0, n.e - dt * 1.6);
      ctx.beginPath(); ctx.arc(n.x, n.y, 6 + n.e * 3, 0, 6.283);
      ctx.fillStyle = n.e > 0.02 ? acc(0.15 + 0.7 * n.e) : BG; ctx.fill();
      ctx.lineWidth = 1.5; ctx.strokeStyle = acc(0.55 + 0.45 * n.e); ctx.stroke();
    }
  }

  // ---- loop ----
  let scale = 1, last = 0, time = 0, running = false, raf = 0;

  function resize() {
    const w = cv.clientWidth || W, dpr = window.devicePixelRatio || 1;
    cv.width = Math.round(w * dpr); cv.height = Math.round(w * H / W * dpr);
    scale = cv.width / W;
    if (!running) frame(0);
  }

  function frame(dt) {
    time += dt;
    ctx.setTransform(1, 0, 0, 1, 0, 0);
    ctx.clearRect(0, 0, cv.width, cv.height);
    ctx.setTransform(scale, 0, 0, scale, 0, 0);
    drawStatic();
    drawFlux(time);
    drawSamples(time);
    if (!still) {
      spawnIn -= dt;
      if (spawnIn <= 0) { firePulse(0); spawnIn = 0.28 + Math.random() * 0.3; }
    }
    drawNetwork(dt);
  }

  function tick(now) {
    const dt = Math.min(0.05, (now - last) / 1000 || 0);
    last = now;
    frame(dt);
    raf = requestAnimationFrame(tick);
  }
  function start() { if (!running && !still) { running = true; last = performance.now(); raf = requestAnimationFrame(tick); } }
  function stop() { running = false; cancelAnimationFrame(raf); }

  window.addEventListener('resize', resize);
  resize();
  if (still) {
    nodes.flat().forEach((n, i) => { n.e = i % 3 === 0 ? 0.6 : 0; });
    frame(0);
  } else if ('IntersectionObserver' in window) {
    new IntersectionObserver(es => (es[0].isIntersecting ? start() : stop())).observe(cv);
  } else {
    start();
  }
})();
