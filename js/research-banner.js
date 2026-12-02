/**
 * research-banner.js  (needs assets/vendor/three.min.js, three.js r149, MIT)
 * Decorative 3D scene for the Research page:
 *  - a dual-active-bridge (DAB) converter: two full bridges, series inductor, EE-core transformer
 *  - winding current drives flux that circulates in the core; conducting parts glow with their current
 *  - a small neural network above the core whose neurons twinkle and whose layer widths drift slowly
 * Honors prefers-reduced-motion (one still frame, Play button), pauses when off screen.
 */
(function () {
  'use strict';
  const host = document.getElementById('banner3d');
  if (!host) return;
  if (typeof THREE === 'undefined') { host.classList.add('no-gl'); return; }
  const canvas = host.querySelector('canvas');
  const btn = host.querySelector('.b-toggle');
  const labels = Array.from(host.querySelectorAll('.b-label'));

  let renderer;
  try {
    renderer = new THREE.WebGLRenderer({ canvas, antialias: true, powerPreference: 'low-power' });
  } catch (e) { host.classList.add('no-gl'); return; }
  renderer.setPixelRatio(Math.min(window.devicePixelRatio || 1, 1.75));
  const BG = 0x0b130f;
  renderer.setClearColor(BG, 1);

  const scene = new THREE.Scene();
  scene.fog = new THREE.Fog(BG, 30, 70);
  const FOV = 30;
  const camera = new THREE.PerspectiveCamera(FOV, 2, 0.1, 200);

  const ACC = new THREE.Color(0x35d68f);   // primary side / neurons
  const MINT = new THREE.Color(0xbff5dc);  // secondary side
  const V = (x, y, z) => new THREE.Vector3(x, y, z);

  // ---------- shared helpers ----------
  const TEX = (() => {
    const c = document.createElement('canvas'); c.width = c.height = 64;
    const g = c.getContext('2d'), gr = g.createRadialGradient(32, 32, 0, 32, 32, 32);
    gr.addColorStop(0, 'rgba(255,255,255,1)'); gr.addColorStop(0.28, 'rgba(255,255,255,.5)'); gr.addColorStop(1, 'rgba(255,255,255,0)');
    g.fillStyle = gr; g.fillRect(0, 0, 64, 64);
    return new THREE.CanvasTexture(c);
  })();

  function sprite(color, size) {
    const s = new THREE.Sprite(new THREE.SpriteMaterial({
      map: TEX, color, transparent: true, blending: THREE.AdditiveBlending, depthWrite: false, opacity: 0 }));
    s.scale.set(size, size, 1);
    scene.add(s);
    return s;
  }

  class Path {
    constructor(pts) {
      this.pts = pts; this.cum = [0];
      for (let i = 1; i < pts.length; i++) this.cum.push(this.cum[i - 1] + pts[i].distanceTo(pts[i - 1]));
      this.len = this.cum[this.cum.length - 1];
    }
    at(u, out) {
      u = ((u % 1) + 1) % 1;
      const d = u * this.len; let i = 1;
      while (i < this.cum.length - 1 && this.cum[i] < d) i++;
      const f = (d - this.cum[i - 1]) / ((this.cum[i] - this.cum[i - 1]) || 1);
      return out.lerpVectors(this.pts[i - 1], this.pts[i], f);
    }
  }

  const tmp = new THREE.Vector3();
  class Flow {  // particles moving along a Path
    constructor(path, n, color, size) {
      this.path = path; this.n = n;
      this.u = Array.from({ length: n }, (_, i) => i / n);
      this.pos = new Float32Array(n * 3);
      const geo = new THREE.BufferGeometry();
      geo.setAttribute('position', new THREE.BufferAttribute(this.pos, 3));
      this.mat = new THREE.PointsMaterial({
        map: TEX, size, color, transparent: true, blending: THREE.AdditiveBlending, depthWrite: false, opacity: 0 });
      this.obj = new THREE.Points(geo, this.mat);
      this.obj.frustumCulled = false;
      scene.add(this.obj);
    }
    update(dt, speed, vis) {  // speed in world units per second (signed)
      this.mat.opacity = vis; this.obj.visible = vis > 0.02;
      if (!this.obj.visible) return;
      const du = speed * dt / this.path.len;
      for (let i = 0; i < this.n; i++) {
        this.u[i] = ((this.u[i] + du) % 1 + 1) % 1;
        this.path.at(this.u[i], tmp);
        this.pos[i * 3] = tmp.x; this.pos[i * 3 + 1] = tmp.y; this.pos[i * 3 + 2] = tmp.z;
      }
      this.obj.geometry.attributes.position.needsUpdate = true;
    }
  }

  function wire(pts, color, opacity) {
    const l = new THREE.Line(new THREE.BufferGeometry().setFromPoints(pts),
      new THREE.LineBasicMaterial({ color, transparent: true, opacity }));
    scene.add(l);
    return l;
  }

  // ---------- lights ----------
  scene.add(new THREE.AmbientLight(0x9ab8aa, 0.6));
  const sun = new THREE.DirectionalLight(0xffffff, 0.85); sun.position.set(6, 12, 10); scene.add(sun);
  const coreLight = new THREE.PointLight(ACC, 1, 16); coreLight.position.set(0, 0.2, 3); scene.add(coreLight);

  // ---------- board ----------
  const YB = -1.8;
  const board = new THREE.Mesh(new THREE.BoxGeometry(25, 0.18, 9.6),
    new THREE.MeshStandardMaterial({ color: 0x0f1c16, roughness: 0.9, metalness: 0.1 }));
  board.position.y = -1.95; scene.add(board);
  const bEdge = new THREE.LineSegments(new THREE.EdgesGeometry(board.geometry),
    new THREE.LineBasicMaterial({ color: 0x2a4a3a, transparent: true, opacity: 0.8 }));
  bEdge.position.copy(board.position); scene.add(bEdge);

  // ---------- EE core ----------
  const coreMat = new THREE.MeshStandardMaterial({ color: 0x3b4b44, metalness: 0.25, roughness: 0.6, emissive: ACC.clone().multiplyScalar(0.05),
    transparent: true, opacity: 0.4, depthWrite: false });
  const gapMat = new THREE.MeshStandardMaterial({ color: 0x0a0e0c, roughness: 1 });
  const edgeMat = new THREE.LineBasicMaterial({ color: 0x6f8f80, transparent: true, opacity: 0.45 });
  function cbox(w, h, d, x, y, z, mat) {
    const m = new THREE.Mesh(new THREE.BoxGeometry(w, h, d), mat || coreMat);
    m.position.set(x, y, z); scene.add(m);
    if (!mat) { const e = new THREE.LineSegments(new THREE.EdgesGeometry(m.geometry), edgeMat); e.position.copy(m.position); scene.add(e); }
  }
  for (const s of [-1, 1]) {  // bottom (s=-1) and top (s=+1) E halves
    cbox(7.0, 0.9, 2.4, 0, s * 1.35, 0);
    cbox(1.2, 0.9, 2.4, -2.9, s * 0.45, 0);
    cbox(1.2, 0.9, 2.4, 2.9, s * 0.45, 0);
    cbox(1.6, 0.86, 2.4, 0, s * 0.47, 0);
  }
  cbox(1.6, 0.08, 2.4, 0, 0, 0, gapMat);

  // ---------- windings ----------
  function helix(y0, y1, turns, rx, rz, a0) {
    const pts = [], n = turns * 36;
    for (let i = 0; i <= n; i++) {
      const t = i / n, a = a0 + t * turns * Math.PI * 2;
      pts.push(V(rx * Math.cos(a), y0 + (y1 - y0) * t, rz * Math.sin(a)));
    }
    return pts;
  }
  function coil(pts, base) {
    const mat = new THREE.MeshStandardMaterial({ color: base, metalness: 0.5, roughness: 0.4, emissive: 0x000000 });
    const m = new THREE.Mesh(new THREE.TubeGeometry(new THREE.CatmullRomCurve3(pts), pts.length * 2, 0.06, 6, false), mat);
    scene.add(m);
    return mat;
  }
  const RX = 1.25, RZ = 1.8;
  const priY = [-0.8, -0.08], secY = [0.08, 0.8];
  const priHelix = helix(priY[0], priY[1], 7, RX, RZ, Math.PI);
  const secHelix = helix(secY[0], secY[1], 7, RX, RZ, 0);
  const priCoilMat = coil(priHelix, 0xa8683a);
  const secCoilMat = coil(secHelix, 0xb98d5e);

  // ---------- flux loops ----------
  function fluxLoop(cx, ox, z) {
    const mx = (cx + ox) / 2;
    const p = [V(cx, -1.2, z), V(cx, 0, z), V(cx, 1.2, z), V(mx, 1.35, z), V(ox, 1.2, z), V(ox, 0, z), V(ox, -1.2, z), V(mx, -1.35, z)];
    const c = new THREE.CatmullRomCurve3(p, true, 'centripetal');
    return new Path(c.getPoints(160).map(q => q.clone()));
  }
  const fluxFlows = [];
  for (const [cx, ox] of [[-0.35, -2.9], [0.35, 2.9]]) {
    for (const z of [-0.7, 0, 0.7]) {
      const path = fluxLoop(cx, ox, z);
      wire(path.pts, ACC, 0.16);
      fluxFlows.push(new Flow(path, 30, ACC, 0.34));
    }
  }

  // ---------- converter sides ----------
  const sides = [];
  const switchObjs = [];
  const capObjs = [];
  const lrObjs = [];

  function buildSide(sd, col, coilA0, y0, y1, helixPts) {
    const s = sd;                 // -1 = primary (left), +1 = secondary (right)
    const X = x => s * x;
    const legX = [X(9.0), X(6.4)];  // leg A, leg B
    const capX = X(10.6);
    const wireCol = 0x3f6b57;

    // rails and capacitor wiring
    wire([V(capX, YB, -3), V(legX[0], YB, -3), V(legX[1], YB, -3)], wireCol, 0.9);
    wire([V(capX, YB, 3), V(legX[0], YB, 3), V(legX[1], YB, 3)], wireCol, 0.9);
    wire([V(capX, YB, -3), V(capX, YB, -0.5)], wireCol, 0.9);
    wire([V(capX, YB, 0.5), V(capX, YB, 3)], wireCol, 0.9);

    // DC capacitor
    const cap = new THREE.Mesh(new THREE.CylinderGeometry(0.5, 0.5, 1.2, 20),
      new THREE.MeshStandardMaterial({ color: 0x26343a, roughness: 0.5, metalness: 0.4, emissive: 0x000000 }));
    cap.position.set(capX, YB + 0.6, 0); scene.add(cap);
    const capGlow = sprite(col, 2.6); capGlow.position.set(capX, YB + 0.7, 0);
    capObjs.push({ mat: cap.material, glow: capGlow, col });

    // legs: switches
    const legs = [];
    for (let li = 0; li < 2; li++) {
      const lx = legX[li];
      wire([V(lx, YB, -3), V(lx, YB, 3)], wireCol, 0.9);
      const halves = [];
      for (const [h, zs] of [['high', -1], ['low', 1]]) {
        const sw = new THREE.Mesh(new THREE.BoxGeometry(0.85, 0.34, 1.1),
          new THREE.MeshStandardMaterial({ color: 0x1b2420, roughness: 0.6, metalness: 0.3, emissive: 0x000000 }));
        sw.position.set(lx, YB + 0.2, zs * 1.6); scene.add(sw);
        const sg = sprite(col, 2.4); sg.position.set(lx, YB + 0.45, zs * 1.6);
        const o = { mat: sw.material, glow: sg, col, v: 0 };
        switchObjs.push(o);
        // conduction path, oriented rail -> mid node
        const flow = new Flow(new Path([V(lx, YB + 0.05, zs * 3), V(lx, YB + 0.05, 0)]), 6, col, 0.3);
        halves.push({ o, flow, h });
      }
      legs.push(halves);
    }

    // series inductor on the lead from leg B
    const lrPts = helix(0, 1.4, 5, 0.32, 0.32, 0).map(p => V(X(5.8) - s * p.y, YB + 0.38 + p.x, p.z));
    const lr = coil(lrPts, 0xb98d5e);
    const lrGlow = sprite(col, 2.2); lrGlow.position.set(X(5.1), YB + 0.5, 0);
    lrObjs.push({ mat: lr, glow: lrGlow, col });

    // power path: leg B mid -> Lr -> coil -> jumper -> leg A mid
    const jy = YB + 1.1;
    const lead1 = [V(legX[1], YB, 0), V(X(5.8), YB, 0), V(X(4.4), YB, 0), V(X(4.4), YB, 2.3),
      V(X(4.4), y0, 2.3), V(X(RX), y0, 2.3), V(X(RX), y0, 0)];
    const lead2 = [V(X(RX), y1, 0), V(X(RX), y1, -2.3), V(X(5.4), y1, -2.3), V(X(5.4), jy, -2.3),
      V(legX[0], jy, -2.3), V(X(9.4), jy, -2.3), V(X(9.4), jy, 0), V(X(9.4), YB, 0), V(legX[0], YB, 0)];
    const full = lead1.concat(helixPts.slice(1, -1), lead2);
    wire(lead1, wireCol, 0.9); wire(lead2, wireCol, 0.9);
    const pathFlow = new Flow(new Path(full), 90, col, 0.34);

    sides.push({ s, col, legs, pathFlow });
  }
  buildSide(-1, ACC, 0, priY[0], priY[1], priHelix);
  buildSide(1, MINT, 0, secY[0], secY[1], secHelix);

  // ---------- neural network ----------
  const NN_Y = 5.6, NN_X = [-6, -2, 2, 6], POOL = [4, 6, 6, 3];
  const NMIN = [2, 3, 3, 1], NMAX = POOL.slice();
  const counts = [3, 5, 4, 2];
  const nodes = POOL.map((n, li) => Array.from({ length: n }, (_, i) => ({
    li, i, x: NN_X[li], y: NN_Y, act: i < counts[li] ? 1 : 0, e: 0, ph: Math.random() * 6.28, sp: 1.2 + Math.random() * 1.6,
    halo: sprite(ACC, 1.2), dot: sprite(0xe9fff4, 0.34) })));
  const edgePairs = [];
  for (let li = 0; li < nodes.length - 1; li++) for (const a of nodes[li]) for (const b of nodes[li + 1]) edgePairs.push([a, b]);
  const eGeo = new THREE.BufferGeometry();
  const ePos = new Float32Array(edgePairs.length * 6), eCol = new Float32Array(edgePairs.length * 6);
  eGeo.setAttribute('position', new THREE.BufferAttribute(ePos, 3));
  eGeo.setAttribute('color', new THREE.BufferAttribute(eCol, 3));
  const edges = new THREE.LineSegments(eGeo, new THREE.LineBasicMaterial({
    vertexColors: true, transparent: true, blending: THREE.AdditiveBlending, depthWrite: false }));
  edges.frustumCulled = false; scene.add(edges);

  const PN = 28, pPos = new Float32Array(PN * 3);
  const pGeo = new THREE.BufferGeometry(); pGeo.setAttribute('position', new THREE.BufferAttribute(pPos, 3));
  const pPts = new THREE.Points(pGeo, new THREE.PointsMaterial({
    map: TEX, size: 0.5, color: 0xffffff, transparent: true, blending: THREE.AdditiveBlending, depthWrite: false }));
  pPts.frustumCulled = false; scene.add(pPts);
  const pulses = [];
  let spawnIn = 0, morphIn = 4;

  const pickNode = li => {
    const act = nodes[li].filter(n => n.act > 0.5);
    return act[Math.floor(Math.random() * act.length)];
  };
  function fire(li, from) {
    const to = pickNode(li + 1);
    if (from && to && pulses.length < PN) pulses.push({ from, to, t: 0, dur: 0.6 + Math.random() * 0.35 });
  }

  // data beams: core -> network input, network output -> inductor of the secondary side
  const beamIn = new Flow(new Path([V(0, 2.1, 0), V(-3, 3.6, 0), V(-6, 4.6, 0)]), 10, 0xe9fff4, 0.3);
  const beamOut = new Flow(new Path([V(6, 4.4, 0), V(5.6, 1.5, 0), V(5.1, YB + 0.7, 0)]), 10, MINT, 0.3);

  function layoutNN(dt) {
    for (let li = 0; li < nodes.length; li++) {
      const act = nodes[li].filter(n => n.i < counts[li]).length;
      nodes[li].forEach(n => {
        const on = n.i < counts[li];
        n.act += ((on ? 1 : 0) - n.act) * Math.min(1, dt * 1.6);
        const ty = NN_Y + (n.i - (act - 1) / 2) * 0.82;
        n.y += (ty - n.y) * Math.min(1, dt * 2.2);
      });
    }
  }
  function morph() {
    const li = Math.floor(Math.random() * counts.length);
    const dir = Math.random() < 0.5 ? -1 : 1;
    counts[li] = Math.max(NMIN[li], Math.min(NMAX[li], counts[li] + dir));
  }

  // ---------- state, loop ----------
  const clock = { t: 0 };
  const W = 2 * Math.PI / 5;  // one electrical cycle every 5 s
  const sw = (on, o, dt) => { o.v += ((on ? 1 : 0) - o.v) * Math.min(1, dt * 16); };
  const setEmit = (o, k) => { o.mat.emissive.copy(o.col).multiplyScalar(0.9 * k); o.glow.material.opacity = 0.75 * k; };
  const sgn = x => (x >= 0 ? 1 : -1);

  function step(dt) {
    clock.t += dt;
    const th = W * clock.t;
    const ip = Math.sin(th - 0.5), is = -Math.sin(th - 0.35);
    const sq = [Math.sin(th) >= 0, Math.sin(th - 0.75) >= 0];

    // flux circulation and core excitation
    const aip = Math.abs(ip);
    for (const f of fluxFlows) f.update(dt, 3.2 * ip * (f.path.pts[0].x < 0 ? 1 : -1) * 1.0, 0.25 + 0.75 * aip);
    coreMat.emissive.copy(ACC).multiplyScalar(0.04 + 0.2 * aip);
    coreLight.intensity = 0.3 + 1.8 * aip;
    priCoilMat.emissive.copy(ACC).multiplyScalar(0.15 + 0.85 * aip);
    secCoilMat.emissive.copy(MINT).multiplyScalar(0.15 + 0.7 * Math.abs(is));

    // converter
    sides.forEach((sd, k) => {
      const cur = k === 0 ? ip : is, onFirst = sq[k];
      sd.legs.forEach((halves, li) => {
        // leg A (0): high on in first half; leg B (1): low on in first half
        const iX = (li === 0 ? 1 : -1) * cur;
        halves.forEach(h => {
          const on = h.h === 'high' ? (li === 0 ? onFirst : !onFirst) : (li === 0 ? !onFirst : onFirst);
          sw(on, h.o, dt);
          setEmit(h.o, h.o.v * (0.35 + 0.65 * Math.abs(iX)));
          h.flow.update(dt, 4.2 * sgn(iX), h.o.v * (0.3 + 0.7 * Math.abs(iX)));
        });
      });
      sd.pathFlow.update(dt, -5 * cur * (k === 0 ? 1 : -1), 0.25 + 0.75 * Math.abs(cur));
    });
    capObjs.forEach((c, k) => setEmit(c, 0.25 + 0.35 * Math.abs(k === 0 ? ip : is)));
    lrObjs.forEach((c, k) => setEmit(c, 0.2 + 0.8 * Math.abs(k === 0 ? ip : is)));

    // neural network
    spawnIn -= dt; morphIn -= dt;
    if (spawnIn <= 0) { const f = pickNode(0); if (f) fire(0, f); spawnIn = 0.22 + Math.random() * 0.3; }
    if (morphIn <= 0) { morph(); morphIn = 3.5 + Math.random() * 3; }
    layoutNN(dt);
    for (let i = pulses.length - 1; i >= 0; i--) {
      const p = pulses[i]; p.t += dt / p.dur;
      if (p.t >= 1) {
        p.to.e = 1;
        if (p.to.li < nodes.length - 1) { fire(p.to.li, p.to); if (Math.random() < 0.55) fire(p.to.li, p.to); }
        pulses.splice(i, 1);
      }
    }
    for (let i = 0; i < PN; i++) {
      const p = pulses[i];
      if (p) {
        const e = Math.min(p.t, 1), q = e * e * (3 - 2 * e);
        pPos[i * 3] = p.from.x + (p.to.x - p.from.x) * q; pPos[i * 3 + 1] = p.from.y + (p.to.y - p.from.y) * q; pPos[i * 3 + 2] = 0;
      } else { pPos[i * 3] = 0; pPos[i * 3 + 1] = -50; pPos[i * 3 + 2] = 0; }
    }
    pGeo.attributes.position.needsUpdate = true;
    for (const layer of nodes) for (const n of layer) {
      n.e = Math.max(0, n.e - dt * 1.4);
      const tw = 0.5 + 0.5 * Math.sin(clock.t * n.sp + n.ph);
      const b = n.act * (0.3 + 0.35 * tw + 0.9 * n.e);
      n.halo.position.set(n.x, n.y, 0); n.halo.material.opacity = Math.min(1, b);
      n.halo.scale.setScalar(0.9 + 0.9 * n.e + 0.3 * tw);
      n.dot.position.set(n.x, n.y, 0); n.dot.material.opacity = Math.min(1, n.act * (0.55 + 0.45 * tw));
    }
    let q = 0;
    for (const [a, b] of edgePairs) {
      const k = Math.min(a.act, b.act) * (0.1 + 0.12 * (a.e + b.e));
      ePos.set([a.x, a.y, 0, b.x, b.y, 0], q * 6);
      eCol.set([ACC.r * k, ACC.g * k, ACC.b * k, ACC.r * k, ACC.g * k, ACC.b * k], q * 6);
      q++;
    }
    eGeo.attributes.position.needsUpdate = true; eGeo.attributes.color.needsUpdate = true;
    beamIn.update(dt, 3.0, 0.55); beamOut.update(dt, 3.0, 0.55);
  }

  // ---------- camera, resize, labels ----------
  const LABEL_AT = [V(-8, -1.4, 3.6), V(0, -2.4, 3.0), V(0, 8.7, 0)];
  const look = V(0, 2.9, 0);
  let aspect = 2, tanV = Math.tan(FOV * Math.PI / 360);

  function resize() {
    const w = host.clientWidth || 1000, h = host.clientHeight || 400;
    renderer.setSize(w, h, false);
    aspect = w / h; camera.aspect = aspect; camera.updateProjectionMatrix();
  }
  function placeCamera(t) {
    const dV = 6.2 / tanV, dH = 11.2 / (tanV * aspect);
    const d = Math.max(dV, dH) * 1.04;
    const az = 0.3 * Math.sin(t * 0.14), el = 0.4;
    camera.position.set(look.x + d * Math.sin(az) * Math.cos(el), look.y + d * Math.sin(el), look.z + d * Math.cos(az) * Math.cos(el));
    camera.lookAt(look);
  }
  function placeLabels() {
    const w = host.clientWidth, h = host.clientHeight;
    labels.forEach((el, i) => {
      const p = LABEL_AT[i].clone().project(camera);
      el.style.transform = `translate(${((p.x + 1) / 2 * w).toFixed(0)}px, ${((1 - p.y) / 2 * h).toFixed(0)}px) translate(-50%, -50%)`;
    });
  }
  function draw() { placeCamera(clock.t); renderer.render(scene, camera); placeLabels(); }

  // ---------- run control ----------
  const reduce = window.matchMedia('(prefers-reduced-motion: reduce)').matches && !/[?&]motion=1/.test(location.search);
  let playing = !reduce, visible = true, raf = 0, last = 0;

  function setPlaying(v) {
    playing = v;
    if (btn) { btn.textContent = v ? 'Pause' : 'Play animation'; btn.setAttribute('aria-pressed', String(!v)); }
    schedule();
  }
  function tick(now) {
    raf = 0;
    const dt = Math.max(0, Math.min(0.05, (now - last) / 1000 || 0)); last = now;
    step(dt); draw();
    schedule();
  }
  function schedule() {
    if (playing && visible && !document.hidden && !raf) { last = performance.now(); raf = requestAnimationFrame(tick); }
  }

  resize();
  for (let i = 0; i < 40; i++) step(0.05);  // warm-up so the first frame is already populated
  clock.t = 1.2; step(0.0001); draw();
  if (btn) { btn.addEventListener('click', () => setPlaying(!playing)); btn.textContent = playing ? 'Pause' : 'Play animation'; }
  if (typeof ResizeObserver !== 'undefined') new ResizeObserver(() => { resize(); draw(); }).observe(host);
  else window.addEventListener('resize', () => { resize(); draw(); });
  if ('IntersectionObserver' in window) {
    new IntersectionObserver(es => { visible = es[0].isIntersecting; if (visible) schedule(); else if (raf) { cancelAnimationFrame(raf); raf = 0; } }).observe(host);
  }
  document.addEventListener('visibilitychange', () => { if (!document.hidden) schedule(); });
  schedule();
})();
