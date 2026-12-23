/* Magnetic field focusing with a 6 x 6 loop-coil array (generic geometry, lengths in metres).
   Basis fields: closed-form Biot-Savart for straight segments. Currents: ridge least squares for a focused Bz. */
(function (g) {
  const N = 6, NC = N * N, PITCH = .072, SIDE = .066, Z = .085, HALF = .30, LAMBDA = .1;
  const coils = [];
  for (let j = 0; j < N; j++) for (let i = 0; i < N; i++) coils.push([(i - (N - 1) / 2) * PITCH, (j - (N - 1) / 2) * PITCH]);
  // Bz (uT per ampere) of one unit square loop at (x, y, Z)
  function bz(cx, cy, x, y) {
    const h = SIDE / 2, P = [[-h, -h], [h, -h], [h, h], [-h, h]]; let s = 0;
    for (let k = 0; k < 4; k++) {
      const a = P[k], b = P[(k + 1) % 4], ax = cx + a[0], ay = cy + a[1], ux = (b[0] - a[0]) / SIDE, uy = (b[1] - a[1]) / SIDE;
      const rx = x - ax, ry = y - ay, t = rx * ux + ry * uy, px = rx - t * ux, py = ry - t * uy, d2 = px * px + py * py + Z * Z;
      const c = (t / Math.sqrt(d2 + t * t) + (SIDE - t) / Math.sqrt(d2 + (SIDE - t) * (SIDE - t))) / d2;
      s += (ux * py - uy * px) * c;            // z component of u x r_perp
    }
    return .1 * s;                              // mu0 / 4 pi = 0.1 uT m / A
  }
  function basis(n) {
    const G = coils.map(() => new Float32Array(n * n));
    for (let j = 0; j < n; j++) for (let i = 0; i < n; i++) {
      const x = -HALF + 2 * HALF * i / (n - 1), y = -HALF + 2 * HALF * j / (n - 1);
      for (let k = 0; k < NC; k++) G[k][j * n + i] = bz(coils[k][0], coils[k][1], x, y);
    }
    return G;
  }
  function invert(M) {
    const n = M.length, A = M.map((r, i) => [...r, ...r.map((_, j) => +(i === j))]);
    for (let c = 0; c < n; c++) {
      let p = c; for (let r = c + 1; r < n; r++) if (Math.abs(A[r][c]) > Math.abs(A[p][c])) p = r;
      [A[c], A[p]] = [A[p], A[c]]; const d = A[c][c]; for (let j = 0; j < 2 * n; j++) A[c][j] /= d;
      for (let r = 0; r < n; r++) if (r !== c) { const f = A[r][c]; if (f) for (let j = 0; j < 2 * n; j++) A[r][j] -= f * A[c][j]; }
    }
    return A.map(r => r.slice(n));
  }
  function solver() {
    const n = 41, G = basis(n), M = coils.map((_, a) => coils.map((_, b) => { let s = 0; for (let q = 0; q < n * n; q++) s += G[a][q] * G[b][q]; return s / (n * n); }));
    const tr = M.reduce((s, r, i) => s + r[i], 0) / NC; M.forEach((r, i) => r[i] += LAMBDA * tr);
    const W = invert(M);
    return (x, y, out) => {                     // least field energy for a given Bz at (x, y); largest current 1 A
      const t = coils.map(c => bz(c[0], c[1], x, y)); let m = 0;
      for (let i = 0; i < NC; i++) { let s = 0; for (let j = 0; j < NC; j++) s += W[i][j] * t[j]; out[i] = s; m = Math.max(m, Math.abs(s)); }
      for (let i = 0; i < NC; i++) out[i] /= m; return out;
    };
  }
  g.MFC = { coils, basis, solver, bz, HALF, SIDE, Z, PITCH };
})(typeof window === 'undefined' ? globalThis : window);
