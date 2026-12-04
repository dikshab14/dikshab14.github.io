/* Hero figure: an ensemble of particles moving from a wide prior to a
   posterior centred on an observation.

   The update is an affine-invariant ensemble Langevin step,
     dx = -C S^-1 (x - y) dt + (D+1)/M (x - m) dt + sqrt(2) C^(1/2) dW,
   where C is the ensemble covariance, m its mean, y the observation and
   S the target covariance. No gradients of a model are needed, only the
   ensemble's own statistics. Moving the pointer moves the observation. */
(function () {
  'use strict';

  var canvas = document.querySelector('[data-ensemble]');
  if (!canvas || !canvas.getContext) return;
  var ctx = canvas.getContext('2d');
  var reduce = window.matchMedia('(prefers-reduced-motion: reduce)');

  var M = 150;            // ensemble size
  var DT = 0.035;         // step size
  var ANNEAL = 3.4;       // seconds from prior to posterior
  var PRIOR = { sx: 0.5, sy: 0.44 };
  var POST = { a: 0.25, b: 0.09 };

  var W = 0, H = 0, dpr = 1, scale = 1;
  var particles = [];
  var obs = { x: 0.2, y: -0.05 };
  var pointer = { x: 0, y: 0, active: false, mix: 0 };
  var trail = [];
  var t = 0, anneal = 0, running = false, visible = true, raf = 0, last = 0;
  var colors = {};
  var spare = null;

  function gauss() {
    if (spare !== null) { var s = spare; spare = null; return s; }
    var u, v, r;
    do { u = Math.random() * 2 - 1; v = Math.random() * 2 - 1; r = u * u + v * v; } while (r >= 1 || r === 0);
    var f = Math.sqrt(-2 * Math.log(r) / r);
    spare = v * f;
    return u * f;
  }

  function hexToRgb(value) {
    var h = value.trim().replace('#', '');
    if (h.length === 3) h = h[0] + h[0] + h[1] + h[1] + h[2] + h[2];
    var n = parseInt(h, 16);
    return [(n >> 16) & 255, (n >> 8) & 255, n & 255];
  }

  function readColors() {
    var cs = getComputedStyle(document.documentElement);
    colors.prior = hexToRgb(cs.getPropertyValue('--prior'));
    colors.post = hexToRgb(cs.getPropertyValue('--accent'));
    colors.ink = hexToRgb(cs.getPropertyValue('--ink'));
    colors.mute = hexToRgb(cs.getPropertyValue('--ink-3'));
    colors.line = hexToRgb(cs.getPropertyValue('--line-2'));
  }

  function rgba(c, a) { return 'rgba(' + c[0] + ',' + c[1] + ',' + c[2] + ',' + a + ')'; }

  function resize() {
    var rect = canvas.getBoundingClientRect();
    dpr = Math.min(window.devicePixelRatio || 1, 2);
    W = Math.max(1, Math.round(rect.width * dpr));
    H = Math.max(1, Math.round(rect.height * dpr));
    canvas.width = W;
    canvas.height = H;
    scale = Math.min(W, H) * 0.5 * 0.9;
    if (!running) draw();
  }

  function init() {
    particles = [];
    for (var i = 0; i < M; i++) {
      particles.push({ x: gauss() * PRIOR.sx, y: gauss() * PRIOR.sy });
    }
    trail = [];
    anneal = 0;
  }

  // Target covariance: prior blended into a rotated, anisotropic posterior.
  function targetCov() {
    var e = anneal * anneal * (3 - 2 * anneal);
    var phi = 0.65 + 0.55 * Math.sin(t * 0.17);
    var c = Math.cos(phi), s = Math.sin(phi);
    var a2 = POST.a * POST.a, b2 = POST.b * POST.b;
    var pxx = c * c * a2 + s * s * b2;
    var pxy = c * s * (a2 - b2);
    var pyy = s * s * a2 + c * c * b2;
    return {
      e: e,
      xx: (1 - e) * PRIOR.sx * PRIOR.sx + e * pxx,
      xy: e * pxy,
      yy: (1 - e) * PRIOR.sy * PRIOR.sy + e * pyy
    };
  }

  function stats() {
    var mx = 0, my = 0, i, p;
    for (i = 0; i < M; i++) { mx += particles[i].x; my += particles[i].y; }
    mx /= M; my /= M;
    var cxx = 0, cxy = 0, cyy = 0, dx, dy;
    for (i = 0; i < M; i++) {
      p = particles[i]; dx = p.x - mx; dy = p.y - my;
      cxx += dx * dx; cxy += dx * dy; cyy += dy * dy;
    }
    var n = M - 1;
    return { mx: mx, my: my, xx: cxx / n, xy: cxy / n, yy: cyy / n };
  }

  function step(dt) {
    t += dt;
    anneal = Math.min(1, anneal + dt / (ANNEAL * 60 * DT));

    // Observation: a slow orbit, or the pointer when it is over the figure.
    var ix = 0.34 * Math.cos(t * 0.21) + 0.06 * Math.cos(t * 0.53);
    var iy = 0.28 * Math.sin(t * 0.27 + 1.1);
    pointer.mix += ((pointer.active ? 1 : 0) - pointer.mix) * 0.08;
    var S = targetCov();
    var tx = (ix + (pointer.x - ix) * pointer.mix) * S.e;
    var ty = (iy + (pointer.y - iy) * pointer.mix) * S.e;
    obs.x += (tx - obs.x) * 0.2;
    obs.y += (ty - obs.y) * 0.2;

    var st = stats();
    var l11 = Math.sqrt(st.xx + 1e-9);
    var l21 = st.xy / l11;
    var l22 = Math.sqrt(Math.max(st.yy - l21 * l21, 1e-9));
    var det = S.xx * S.yy - S.xy * S.xy;
    var ixx = S.yy / det, ixy = -S.xy / det, iyy = S.xx / det;
    var a11 = st.xx * ixx + st.xy * ixy, a12 = st.xx * ixy + st.xy * iyy;
    var a21 = st.xy * ixx + st.yy * ixy, a22 = st.xy * ixy + st.yy * iyy;
    var h = Math.min(dt, 0.45 / Math.max(a11, a22, 1));
    var corr = 3 / M, sq = Math.sqrt(2 * h);

    for (var i = 0; i < M; i++) {
      var p = particles[i];
      var dx = p.x - obs.x, dy = p.y - obs.y;
      var z1 = gauss(), z2 = gauss();
      p.x += (-(a11 * dx + a12 * dy) + corr * (p.x - st.mx)) * h + sq * l11 * z1;
      p.y += (-(a21 * dx + a22 * dy) + corr * (p.y - st.my)) * h + sq * (l21 * z1 + l22 * z2);
    }

    trail.push(st.mx, st.my);
    if (trail.length > 180) trail.splice(0, 2);
  }

  function X(x) { return W / 2 + x * scale; }
  function Y(y) { return H / 2 - y * scale; }

  function ellipse(st, k, alpha) {
    // Eigen-decomposition of the 2x2 covariance.
    var tr = st.xx + st.yy, d = st.xx * st.yy - st.xy * st.xy;
    var disc = Math.sqrt(Math.max(tr * tr / 4 - d, 0));
    var l1 = tr / 2 + disc, l2 = Math.max(tr / 2 - disc, 1e-9);
    var ang = Math.abs(st.xy) < 1e-12 && st.xx >= st.yy ? 0 : Math.atan2(l1 - st.xx, st.xy);
    ctx.beginPath();
    ctx.ellipse(X(st.mx), Y(st.my), k * Math.sqrt(l1) * scale, k * Math.sqrt(l2) * scale, -ang, 0, Math.PI * 2);
    ctx.strokeStyle = rgba(colors.ink, alpha);
    ctx.lineWidth = 1 * dpr;
    ctx.stroke();
  }

  function draw() {
    if (!colors.ink) readColors();
    ctx.clearRect(0, 0, W, H);
    var st = stats();
    var S = targetCov();
    var i, p;

    // Axes, drawn like a plot in a paper.
    var pad = 14 * dpr, tick = 5 * dpr;
    ctx.strokeStyle = rgba(colors.line, 0.9);
    ctx.lineWidth = 1 * dpr;
    ctx.beginPath();
    ctx.moveTo(pad, pad); ctx.lineTo(pad, H - pad); ctx.lineTo(W - pad, H - pad);
    for (i = 1; i < 6; i++) {
      var gx = pad + (W - 2 * pad) * i / 6, gy = pad + (H - 2 * pad) * i / 6;
      ctx.moveTo(gx, H - pad); ctx.lineTo(gx, H - pad - tick);
      ctx.moveTo(pad, gy); ctx.lineTo(pad + tick, gy);
    }
    ctx.stroke();
    ctx.fillStyle = rgba(colors.mute, 1);
    ctx.font = (11 * dpr) + 'px "JetBrains Mono", ui-monospace, monospace';
    ctx.textBaseline = 'alphabetic';
    ctx.textAlign = 'right';
    ctx.fillText('θ₁', W - pad, H - pad - 10 * dpr);
    ctx.textAlign = 'left';
    ctx.fillText('θ₂', pad + 10 * dpr, pad + 10 * dpr);

    // Path of the ensemble mean.
    if (trail.length > 4) {
      ctx.beginPath();
      ctx.moveTo(X(trail[0]), Y(trail[1]));
      for (i = 2; i < trail.length; i += 2) ctx.lineTo(X(trail[i]), Y(trail[i + 1]));
      ctx.strokeStyle = rgba(colors.post, 0.28);
      ctx.lineWidth = 1.25 * dpr;
      ctx.stroke();
    }

    // One- and two-sigma contours of the ensemble.
    ellipse(st, 1, 0.34);
    ellipse(st, 2, 0.16);

    // Particles, coloured by how far they still are from the posterior.
    var det = S.xx * S.yy - S.xy * S.xy;
    var r = 2.7 * dpr;
    for (i = 0; i < M; i++) {
      p = particles[i];
      var dx = p.x - obs.x, dy = p.y - obs.y;
      var maha = Math.sqrt((S.yy * dx * dx - 2 * S.xy * dx * dy + S.xx * dy * dy) / det);
      var far = Math.min(1, Math.max(0, (maha - 1.6) / 1.8));
      var w = Math.max(1 - S.e, far * 0.9);
      var c = [
        Math.round(colors.post[0] + (colors.prior[0] - colors.post[0]) * w),
        Math.round(colors.post[1] + (colors.prior[1] - colors.post[1]) * w),
        Math.round(colors.post[2] + (colors.prior[2] - colors.post[2]) * w)
      ];
      ctx.beginPath();
      ctx.arc(X(p.x), Y(p.y), r, 0, Math.PI * 2);
      ctx.fillStyle = rgba(c, 0.86);
      ctx.fill();
    }

    // Observation marker.
    var ox = X(obs.x), oy = Y(obs.y), arm = 7 * dpr;
    ctx.strokeStyle = rgba(colors.ink, 0.9 * S.e);
    ctx.lineWidth = 1.5 * dpr;
    ctx.beginPath();
    ctx.moveTo(ox - arm, oy); ctx.lineTo(ox + arm, oy);
    ctx.moveTo(ox, oy - arm); ctx.lineTo(ox, oy + arm);
    ctx.stroke();
    ctx.fillStyle = rgba(colors.ink, 0.9 * S.e);
    ctx.textAlign = 'left';
    ctx.fillText('y', ox + arm + 4 * dpr, oy - arm + 2 * dpr);
  }

  function frame(now) {
    raf = 0;
    if (!running) return;
    var elapsed = last ? Math.min((now - last) / 16.7, 3) : 1;
    last = now;
    step(DT * elapsed);
    draw();
    raf = requestAnimationFrame(frame);
  }

  function start() {
    if (running || reduce.matches || !visible || document.hidden) return;
    running = true; last = 0;
    raf = requestAnimationFrame(frame);
  }
  function stop() {
    running = false;
    if (raf) cancelAnimationFrame(raf);
    raf = 0;
  }

  function settle() {
    // Reduced motion: show the converged ensemble as a still figure.
    anneal = 1;
    for (var i = 0; i < 400; i++) step(DT);
    draw();
  }

  function onPointer(e) {
    if (e.pointerType === 'touch') return;
    var rect = canvas.getBoundingClientRect();
    var px = (e.clientX - rect.left) * dpr, py = (e.clientY - rect.top) * dpr;
    pointer.x = Math.max(-0.85, Math.min(0.85, (px - W / 2) / scale));
    pointer.y = Math.max(-0.85, Math.min(0.85, (H / 2 - py) / scale));
    pointer.active = true;
  }

  readColors();
  init();
  resize();

  canvas.addEventListener('pointermove', onPointer);
  canvas.addEventListener('pointerleave', function () { pointer.active = false; });
  // Click or tap: start again from the prior.
  canvas.addEventListener('click', function () { if (reduce.matches) return; init(); start(); });
  window.addEventListener('resize', resize);
  document.addEventListener('visibilitychange', function () { if (document.hidden) stop(); else start(); });
  new MutationObserver(function () { readColors(); if (!running) draw(); })
    .observe(document.documentElement, { attributes: true, attributeFilter: ['data-theme'] });
  if ('IntersectionObserver' in window) {
    new IntersectionObserver(function (entries) {
      visible = entries[0].isIntersecting;
      if (visible) start(); else stop();
    }).observe(canvas);
  }
  reduce.addEventListener('change', function () { if (reduce.matches) { stop(); settle(); } else start(); });
  if (document.fonts && document.fonts.ready) document.fonts.ready.then(function () { if (!running) draw(); });

  if (reduce.matches) settle(); else start();
})();
