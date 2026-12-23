/* Home banner: blades spin in CSS; this adds sun glints on the water. */
(function () {
  const host = document.querySelector('.scene.dawn'), c = host.querySelector('canvas'), x = c.getContext('2d'); let s = 7; const r = () => (s = s * 16807 % 2147483647) / 2147483647;
  // positions in picture coordinates (0..1): denser near the horizon and under the sun
  const g = Array.from({ length: 260 }, () => { const d = Math.pow(r(), 1.8); return { x: .567 + (r() + r() + r() - 1.5) * (.035 + d * .17), y: .728 + d * .262, w: .0015 + d * .0085 * (.5 + r()), p: r() * 6.28, v: .7 + r() * 1.5 }; });
  const S = Scene(host, t => { GLX.fit(c); const w = c.width, h = c.height; x.clearRect(0, 0, w, h); for (const q of g) { const a = Math.pow(Math.max(0, Math.sin(t * q.v + q.p)), 6); if (a < .03) continue; x.fillStyle = `rgba(255,236,196,${a * .8})`; x.beginPath(); x.ellipse((q.x + .002 * Math.sin(t * .5 + q.p)) * w, q.y * h, q.w * w, Math.max(.7, q.w * w * .11), 0, 0, 7); x.fill(); } });
  addEventListener('resize', () => S.redraw());
})();
