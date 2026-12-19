/* Saltys footer lake — loaded by site.js only once the footer is near the screen.
   A tiny ski boat chases the cursor (or a finger) with a lag, leaving a Kelvin wake; once it
   arrives it idles and turns very slowly. A few pixel glints twinkle on the navy like sun on a lake.
   Plain 2D canvas, no libraries. Pauses offscreen. (The older ripple shader is kept in ripple.js, unused.) */
(() => {
  const foot = document.querySelector('.site-footer');
  const cv = document.createElement('canvas');
  const ctx = cv.getContext('2d');
  if (!foot || !ctx) return;

  const TAU = Math.PI * 2, KELVIN = Math.tan(19.47 * Math.PI / 180);   // a boat's wake opens at ~19.5° each side
  const MAX = 230, ACC = 70, DEC = 110, SPIN = TAU / 4 / 60;          // px/s, px/s², px/s², rad/s (90° a minute)
  const L = 34, B = 12.5;                                             // boat length and beam, CSS px

  let W = 0, H = 0, dpr = 1, raf = 0, seen = false, prev = 0, lastDraw = 0;
  const boat = { x: 0, y: 0, a: -0.35, v: 0 };
  let target = null, placed = false;
  const arms = [[], [], [], []], wash = [];                           // wake lines (outer and inner crest each side), prop wash
  let glints = [];

  const glint = (t) => ({ x: Math.floor(Math.random() * W / 4) * 4, y: Math.floor(Math.random() * H / 4) * 4,
    t0: t + Math.random() * 4000, dur: 900 + Math.random() * 1600, s: Math.random() < 0.25 ? 3 : 2 });

  const size = () => {
    const r = foot.getBoundingClientRect();
    dpr = Math.min(devicePixelRatio || 1, 2);
    W = r.width; H = r.height;
    cv.width = Math.round(W * dpr); cv.height = Math.round(H * dpr);
    if (!placed) { boat.x = W * 0.3; boat.y = H * 0.72; placed = true; }
    boat.x = Math.min(boat.x, W - 30); boat.y = Math.min(boat.y, H - 30);
    const t = performance.now();
    glints = Array.from({ length: Math.round(W * H / 4000) }, () => glint(t));
  };

  const turn = (from, to) => { let d = (to - from) % TAU; if (d > Math.PI) d -= TAU; if (d < -Math.PI) d += TAU; return d; };

  const update = (dt, t) => {
    const b = boat;
    if (target) {
      const dx = target[0] - b.x, dy = target[1] - b.y, dist = Math.hypot(dx, dy);
      const off = turn(b.a, Math.atan2(dy, dx));
      // aim for the cursor, slower when it's close or behind us (a boat turns before it runs)
      let want = dist < 14 ? 0 : Math.min(MAX, dist / 1.6) * Math.max(0.15, Math.cos(off) * 0.5 + 0.5);
      if (dist < 14) target = null;                                   // arrived: idle from here
      b.v += Math.max(-DEC * dt, Math.min(ACC * dt, want - b.v));
      const rate = 2.2 * Math.min(1, 0.35 + b.v / 80);                // rad/s, tighter turns once moving
      b.a += Math.max(-rate * dt, Math.min(rate * dt, off));
    } else {
      b.v = Math.max(0, b.v - DEC * 0.6 * dt);                        // coast to a stop
      b.a += SPIN * dt;
    }
    b.x += Math.cos(b.a) * b.v * dt; b.y += Math.sin(b.a) * b.v * dt;
    b.x = Math.max(16, Math.min(W - 16, b.x)); b.y = Math.max(16, Math.min(H - 16, b.y));

    // wake: points dropped at the stern spread sideways at speed·tan(19.5°), so each arm holds the Kelvin angle
    const c = Math.cos(b.a), s = Math.sin(b.a), sx = b.x - c * L * 0.5, sy = b.y - s * L * 0.5;
    if (b.v > 6) {
      for (let k = 0; k < 4; k++) {                                   // a second, slower crest inside each arm feathers the V
        const side = k % 2 ? 1 : -1;
        const f = k < 2 ? 1 : 0.62;
        // line weight swells and thins along each crest, like a brush stroke (fixed per point, so it doesn't flicker)
        const w = 0.35 + 1.3 * (0.5 + 0.5 * Math.sin(t / 260 + k * 1.7)) * (0.6 + 0.4 * Math.sin(t / 113 + k));
        arms[k].push({ x: sx - s * side * B * 0.45, y: sy + c * side * B * 0.45, vx: -s * side * b.v * KELVIN * f, vy: c * side * b.v * KELVIN * f, t, v: b.v, w });
      }
      const j = (Math.random() - 0.5) * 0.5;                            // churned water wobbles a little
      wash.push({ x: sx - c * 3 - s * j, y: sy - s * 3 + c * j, vx: -s * j * 4, vy: c * j * 4, t, v: b.v });
    } else arms.forEach((a) => { if (a.length && a[a.length - 1]) a.push(null); });   // break the lines while stopped
    for (const a of arms) {
      for (const p of a) if (p) { p.x += p.vx * dt; p.y += p.vy * dt; p.vx *= 0.993; p.vy *= 0.993; }
      while (a.length && (!a[0] || t - a[0].t > 3800)) a.shift();
    }
    for (const p of wash) { p.x += p.vx * dt; p.y += p.vy * dt; }
    while (wash.length && t - wash[0].t > 1600) wash.shift();
  };

  const line = (pts, life, width, alpha) => {
    for (let i = 1; i < pts.length; i++) {
      const p = pts[i - 1], q = pts[i];
      if (!p || !q) continue;
      const age = (lastDraw - q.t) / life, sp = Math.min(1, q.v / 120);
      ctx.globalAlpha = alpha * sp * (1 - age) * (1 - age);
      ctx.lineWidth = width * (1 + age * 1.5) * (q.w || 1);
      ctx.beginPath(); ctx.moveTo(p.x, p.y); ctx.lineTo(q.x, q.y); ctx.stroke();
    }
  };

  const drawBoat = (b, t) => {
    ctx.save();
    ctx.translate(b.x, b.y + Math.sin(t / 900) * 0.4);
    ctx.rotate(b.a + Math.sin(t / 1300) * 0.015);
    const hull = () => {
      ctx.beginPath();
      ctx.moveTo(L / 2, 0);
      ctx.bezierCurveTo(L * 0.36, -B * 0.22, L * 0.18, -B / 2, -L * 0.12, -B / 2);
      ctx.lineTo(-L / 2, -B * 0.44); ctx.lineTo(-L / 2, B * 0.44); ctx.lineTo(-L * 0.12, B / 2);
      ctx.bezierCurveTo(L * 0.18, B / 2, L * 0.36, B * 0.22, L / 2, 0);
      ctx.closePath();
    };
    ctx.globalAlpha = 0.35; ctx.fillStyle = '#0d1a38';                 // shadow in the water
    ctx.save(); ctx.translate(1.5, 2); hull(); ctx.fill(); ctx.restore();
    ctx.globalAlpha = 1;
    hull(); ctx.fillStyle = '#FCFCFC'; ctx.fill();
    ctx.lineWidth = 0.8; ctx.strokeStyle = '#1a2a52'; ctx.stroke();
    ctx.fillStyle = '#E3E1DC';                                          // open cockpit
    ctx.beginPath(); ctx.roundRect(-L * 0.4, -B * 0.3, L * 0.5, B * 0.6, 2.5); ctx.fill();
    ctx.fillStyle = '#A9A6A0';                                          // seats
    ctx.beginPath(); ctx.roundRect(-L * 0.36, -B * 0.24, L * 0.13, B * 0.48, 1.5); ctx.fill();
    ctx.beginPath(); ctx.roundRect(-L * 0.12, -B * 0.24, L * 0.09, B * 0.2, 1.2); ctx.roundRect(-L * 0.12, B * 0.04, L * 0.09, B * 0.2, 1.2); ctx.fill();
    ctx.fillStyle = '#231F20';                                          // wheel
    ctx.beginPath(); ctx.arc(L * 0.02, -B * 0.12, 1.3, 0, TAU); ctx.fill();
    ctx.strokeStyle = 'rgba(150,190,230,.9)'; ctx.lineWidth = 1.6;       // windshield
    ctx.beginPath(); ctx.moveTo(L * 0.1, -B * 0.36); ctx.quadraticCurveTo(L * 0.22, 0, L * 0.1, B * 0.36); ctx.stroke();
    ctx.strokeStyle = '#C9C6C0'; ctx.lineWidth = 0.6;                    // foredeck seam
    ctx.beginPath(); ctx.moveTo(L * 0.44, 0); ctx.lineTo(L * 0.2, 0); ctx.stroke();
    ctx.restore();
  };

  const frame = (t) => {
    raf = 0;
    const dt = Math.min(0.05, (t - (prev || t)) / 1000); prev = t;
    update(dt, t);
    const moving = boat.v > 1 || arms[0].length || wash.length;
    if (moving || t - lastDraw > 33) {                                  // idle: ~30fps is plenty for glints and a slow spin
      lastDraw = t;
      ctx.setTransform(dpr, 0, 0, dpr, 0, 0);
      ctx.clearRect(0, 0, W, H);
      ctx.fillStyle = '#fff';
      for (const g of glints) {                                          // pixel glints, very faint
        const k = (t - g.t0) / g.dur;
        if (k > 1) { Object.assign(g, glint(t)); continue; }
        if (k < 0) continue;
        ctx.globalAlpha = 0.26 * Math.sin(k * Math.PI) ** 3;
        ctx.fillRect(g.x, g.y, g.s, g.s);
      }
      ctx.strokeStyle = '#fff'; ctx.lineCap = 'round';
      line(arms[0], 3800, 0.9, 0.34); line(arms[1], 3800, 0.9, 0.34); line(arms[2], 3000, 0.7, 0.2); line(arms[3], 3000, 0.7, 0.2);
      line(wash, 1600, 3, 0.28);
      ctx.globalAlpha = 1;
      drawBoat(boat, t);
    }
    if (seen) raf = requestAnimationFrame(frame);
  };

  const aim = (x, y) => {
    const r = foot.getBoundingClientRect();
    target = [Math.max(20, Math.min(W - 20, x - r.left)), Math.max(20, Math.min(H - 20, y - r.top))];
  };
  foot.addEventListener('pointermove', (ev) => { if (ev.pointerType !== 'touch') aim(ev.clientX, ev.clientY); }, { passive: true });
  foot.addEventListener('touchstart', (ev) => aim(ev.touches[0].clientX, ev.touches[0].clientY), { passive: true });
  foot.addEventListener('touchmove', (ev) => aim(ev.touches[0].clientX, ev.touches[0].clientY), { passive: true });

  cv.className = 'site-footer__water';
  cv.setAttribute('aria-hidden', 'true');
  foot.prepend(cv);
  size();
  new ResizeObserver(size).observe(foot);
  new IntersectionObserver(([en]) => {
    seen = en.isIntersecting;
    if (seen && !raf) { prev = 0; raf = requestAnimationFrame(frame); }
    if (!seen) { cancelAnimationFrame(raf); raf = 0; }
  }).observe(foot);
})();
