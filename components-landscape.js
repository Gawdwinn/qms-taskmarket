/**
 * Decorative hero: solvers doing noisy gradient descent down a randomly
 * generated cost landscape (contour lines). Local minima trap some of them;
 * the ring marks the deepest well. Purely visual — carries no data.
 * Honors prefers-reduced-motion (one still frame) and pauses off-screen.
 */
const N = 56;            // contour grid resolution
const LEVELS = 10;
const SOLVERS = 14;
const TRAIL = 36;
const LIFE = 420;        // frames before a solver respawns

const mix = (a, b, t) => a + (b - a) * t;
const colorAt = (t, alpha) => `rgba(${mix(164, 224, t) | 0},${mix(119, 76, t) | 0},${mix(255, 181, t) | 0},${alpha})`;

function makeWells() {
  const wells = [];
  for (let i = 0; i < 5; i++) {
    wells.push({
      x: Math.random() * 1.6 - 0.8, y: Math.random() * 1.6 - 0.8,
      d: 0.55 + Math.random() * 0.45, s: 0.18 + Math.random() * 0.16,
      fx: 0.1 + Math.random() * 0.2, fy: 0.1 + Math.random() * 0.2, ph: Math.random() * 6.28,
    });
  }
  wells.sort((a, b) => b.d - a.d);
  wells[0].d = 1.15; // clear global minimum
  return wells;
}

export function startLandscape(canvas) {
  if (!canvas) return () => {};
  const ctx = canvas.getContext("2d");
  const reduce = matchMedia("(prefers-reduced-motion: reduce)").matches;
  const wells = makeWells();
  let W = 0, H = 0, dpr = 1, t = 0, raf = 0, visible = true, last = 0;
  let solvers = [];

  const pos = (w, time) => [w.x + Math.sin(time * w.fx + w.ph) * 0.12, w.y + Math.cos(time * w.fy + w.ph) * 0.12];
  const cost = (x, y, time) => {
    let e = 0.15 * Math.sin(5 * x + time * 0.3) * Math.sin(5 * y - time * 0.2);
    for (const w of wells) {
      const [wx, wy] = pos(w, time);
      const dx = x - wx, dy = y - wy;
      e -= w.d * Math.exp(-(dx * dx + dy * dy) / (2 * w.s * w.s));
    }
    return e;
  };
  const grad = (x, y, time) => {
    const h = 0.01;
    return [(cost(x + h, y, time) - cost(x - h, y, time)) / (2 * h), (cost(x, y + h, time) - cost(x, y - h, time)) / (2 * h)];
  };

  const spawn = () => ({ x: Math.random() * 1.8 - 0.9, y: Math.random() * 1.8 - 0.9, age: Math.random() * LIFE * 0.5, trail: [], hue: Math.random() });
  solvers = Array.from({ length: SOLVERS }, spawn);

  function resize() {
    const r = canvas.getBoundingClientRect();
    dpr = Math.min(2, window.devicePixelRatio || 1);
    W = Math.max(1, r.width); H = Math.max(1, r.height);
    canvas.width = W * dpr; canvas.height = H * dpr;
    ctx.setTransform(dpr, 0, 0, dpr, 0, 0);
  }
  const sx = (x) => ((x + 1) / 2) * W;
  const sy = (y) => ((y + 1) / 2) * H;

  function contours(time) {
    const vals = new Float32Array((N + 1) * (N + 1));
    let lo = Infinity, hi = -Infinity;
    for (let j = 0; j <= N; j++) for (let i = 0; i <= N; i++) {
      const v = cost((i / N) * 2 - 1, (j / N) * 2 - 1, time);
      vals[j * (N + 1) + i] = v; if (v < lo) lo = v; if (v > hi) hi = v;
    }
    for (let k = 1; k <= LEVELS; k++) {
      const lv = mix(lo, hi, k / (LEVELS + 1));
      ctx.strokeStyle = colorAt(k / LEVELS, 0.28 + 0.3 * (1 - k / LEVELS));
      ctx.lineWidth = 1;
      ctx.beginPath();
      for (let j = 0; j < N; j++) for (let i = 0; i < N; i++) {
        const a = vals[j * (N + 1) + i], b = vals[j * (N + 1) + i + 1];
        const c = vals[(j + 1) * (N + 1) + i + 1], d = vals[(j + 1) * (N + 1) + i];
        const idx = (a > lv ? 8 : 0) | (b > lv ? 4 : 0) | (c > lv ? 2 : 0) | (d > lv ? 1 : 0);
        if (idx === 0 || idx === 15) continue;
        const X = (f) => i + f, Y = (f) => j + f;
        const top = [X((lv - a) / (b - a)), Y(0)], right = [X(1), Y((lv - b) / (c - b))];
        const bot = [X((lv - d) / (c - d)), Y(1)], left = [X(0), Y((lv - a) / (d - a))];
        const seg = (p, q) => { ctx.moveTo(sx((p[0] / N) * 2 - 1), sy((p[1] / N) * 2 - 1)); ctx.lineTo(sx((q[0] / N) * 2 - 1), sy((q[1] / N) * 2 - 1)); };
        switch (idx) {
          case 1: case 14: seg(left, bot); break;
          case 2: case 13: seg(bot, right); break;
          case 3: case 12: seg(left, right); break;
          case 4: case 11: seg(top, right); break;
          case 5: seg(top, left); seg(bot, right); break;
          case 6: case 9: seg(top, bot); break;
          case 7: case 8: seg(top, left); break;
          case 10: seg(top, right); seg(left, bot); break;
        }
      }
      ctx.stroke();
    }
  }

  function step(dt) {
    t += dt * 0.016;
    for (let n = 0; n < solvers.length; n++) {
      const s = solvers[n];
      const [gx, gy] = grad(s.x, s.y, t);
      const lr = 0.012 * dt;
      s.x = Math.max(-1, Math.min(1, s.x - gx * lr + (Math.random() - 0.5) * 0.006 * dt));
      s.y = Math.max(-1, Math.min(1, s.y - gy * lr + (Math.random() - 0.5) * 0.006 * dt));
      s.trail.push([s.x, s.y]); if (s.trail.length > TRAIL) s.trail.shift();
      s.age += dt;
      if (s.age > LIFE) solvers[n] = spawn();
    }
  }

  function draw() {
    ctx.clearRect(0, 0, W, H);
    contours(t);
    const g = wells[0], [gx, gy] = pos(g, t);
    const pulse = 0.5 + 0.5 * Math.sin(t * 3);
    ctx.strokeStyle = `rgba(232,107,196,${0.35 + 0.4 * pulse})`; ctx.lineWidth = 1.5;
    ctx.beginPath(); ctx.arc(sx(gx), sy(gy), 10 + pulse * 6, 0, 6.283); ctx.stroke();
    let best = Infinity;
    for (const s of solvers) {
      const e = cost(s.x, s.y, t); if (e < best) best = e;
      for (let i = 1; i < s.trail.length; i++) {
        const a = s.trail[i - 1], b = s.trail[i], f = i / s.trail.length;
        ctx.strokeStyle = colorAt(s.hue, f * 0.7); ctx.lineWidth = 1 + f * 1.4;
        ctx.beginPath(); ctx.moveTo(sx(a[0]), sy(a[1])); ctx.lineTo(sx(b[0]), sy(b[1])); ctx.stroke();
      }
      ctx.fillStyle = "#fff"; ctx.shadowColor = colorAt(s.hue, 1); ctx.shadowBlur = 8;
      ctx.beginPath(); ctx.arc(sx(s.x), sy(s.y), 2.4, 0, 6.283); ctx.fill(); ctx.shadowBlur = 0;
    }
    ctx.fillStyle = "rgba(200,190,225,0.75)"; ctx.font = "11px 'JetBrains Mono', monospace";
    ctx.fillText(`best E = ${best.toFixed(3)}`, 14, H - 14);
  }

  function frame(now) {
    raf = requestAnimationFrame(frame);
    if (!visible) { last = now; return; }
    const dt = Math.min(3, (now - (last || now)) / 16.67); last = now;
    step(dt); draw();
  }

  resize();
  const ro = new ResizeObserver(() => { resize(); if (reduce) draw(); });
  ro.observe(canvas);
  const io = new IntersectionObserver(([e]) => { visible = e.isIntersecting; });
  io.observe(canvas);

  if (reduce) { for (let i = 0; i < 240; i++) step(1); draw(); }
  else raf = requestAnimationFrame(frame);

  return () => { cancelAnimationFrame(raf); ro.disconnect(); io.disconnect(); };
}
