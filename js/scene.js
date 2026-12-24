/* Shared figure loop: starts by itself for every visitor, pauses off screen, one visible Pause button.
   With "reduce motion" on, the loop still runs, at a slower pace (slow < 1). */
window.Scene = function (host, draw, fps, calm) { // fps: optional frame rate limit; calm: optional pace under "reduce motion"
  const slow = matchMedia('(prefers-reduced-motion: reduce)').matches ? calm || .45 : 1;
  const btn = host.querySelector('.pause'); let on = true, vis = true, raf = 0, last = 0, t = 0; host.classList.add('live');
  const tick = now => { raf = 0; if (fps && now - last < 1000 / fps - 4) return go(); const dt = Math.min((now - last) / 1000, .1); last = now; t += dt * slow; draw(t, dt * slow); go(); };
  const go = () => { if (on && vis && !document.hidden && !raf) { if (!last || performance.now() - last > 200) last = performance.now(); raf = requestAnimationFrame(tick); } };
  const set = v => { on = v; host.classList.toggle('paused', !on); if (btn) { btn.textContent = on ? 'Pause' : 'Play'; btn.setAttribute('aria-label', on ? 'Pause animation' : 'Play animation'); } go(); };
  if (btn) { btn.hidden = false; btn.addEventListener('click', () => set(!on)); }
  new IntersectionObserver(e => { vis = e[0].isIntersecting; go(); }).observe(host);
  document.addEventListener('visibilitychange', go);
  draw(0, 0); set(true); return { redraw: () => { if (!raf) draw(t, 0); }, slow };
};
window.GLX = {
  prog(gl, vs, fs) { const p = gl.createProgram();
    for (const [t, s] of [[gl.VERTEX_SHADER, vs], [gl.FRAGMENT_SHADER, fs]]) { const o = gl.createShader(t); gl.shaderSource(o, '#version 300 es\nprecision highp float;\n' + s); gl.compileShader(o); if (!gl.getShaderParameter(o, gl.COMPILE_STATUS)) throw new Error(gl.getShaderInfoLog(o)); gl.attachShader(p, o); }
    gl.linkProgram(p); if (!gl.getProgramParameter(p, gl.LINK_STATUS)) throw new Error(gl.getProgramInfoLog(p)); const u = {}; return { p, u: n => u[n] || (u[n] = gl.getUniformLocation(p, n)) }; },
  attr(gl, p, name, data, size, type, norm, dyn) { const b = gl.createBuffer(), l = gl.getAttribLocation(p.p, name); gl.bindBuffer(gl.ARRAY_BUFFER, b); gl.bufferData(gl.ARRAY_BUFFER, data, dyn ? gl.DYNAMIC_DRAW : gl.STATIC_DRAW); gl.enableVertexAttribArray(l); gl.vertexAttribPointer(l, size, type || gl.FLOAT, !!norm, 0, 0); return b; },
  fit(c) { const d = Math.min(devicePixelRatio || 1, 2), w = Math.round(c.clientWidth * d), h = Math.round(c.clientHeight * d); if (c.width !== w || c.height !== h) { c.width = w; c.height = h; } return d; },
};
