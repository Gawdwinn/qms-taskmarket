/**
 * Decorative hero: a rotating wireframe geodesic sphere with a glowing core and
 * orbiting nodes, drawn on a single <canvas>. Purely visual — carries no data.
 * Honors prefers-reduced-motion (renders one still frame) and pauses off-screen.
 */
function icosphere(subdiv = 1) {
  const t = (1 + Math.sqrt(5)) / 2;
  let v = [[-1, t, 0], [1, t, 0], [-1, -t, 0], [1, -t, 0], [0, -1, t], [0, 1, t], [0, -1, -t], [0, 1, -t], [t, 0, -1], [t, 0, 1], [-t, 0, -1], [-t, 0, 1]]
    .map(([x, y, z]) => { const l = Math.hypot(x, y, z); return [x / l, y / l, z / l]; });
  let f = [[0, 11, 5], [0, 5, 1], [0, 1, 7], [0, 7, 10], [0, 10, 11], [1, 5, 9], [5, 11, 4], [11, 10, 2], [10, 7, 6], [7, 1, 8], [3, 9, 4], [3, 4, 2], [3, 2, 6], [3, 6, 8], [3, 8, 9], [4, 9, 5], [2, 4, 11], [6, 2, 10], [8, 6, 7], [9, 8, 1]];
  for (let s = 0; s < subdiv; s++) {
    const cache = new Map();
    const mid = (a, b) => {
      const k = a < b ? `${a}_${b}` : `${b}_${a}`;
      if (cache.has(k)) return cache.get(k);
      const m = v[a].map((c, i) => (c + v[b][i]) / 2);
      const l = Math.hypot(...m);
      v.push(m.map((c) => c / l));
      cache.set(k, v.length - 1);
      return v.length - 1;
    };
    const nf = [];
    for (const [a, b, c] of f) {
      const ab = mid(a, b), bc = mid(b, c), ca = mid(c, a);
      nf.push([a, ab, ca], [b, bc, ab], [c, ca, bc], [ab, bc, ca]);
    }
    f = nf;
  }
  const edges = new Set();
  for (const [a, b, c] of f) for (const [p, q] of [[a, b], [b, c], [c, a]]) edges.add(p < q ? `${p}_${q}` : `${q}_${p}`);
  return { v, e: [...edges].map((k) => k.split("_").map(Number)) };
}

export function startOrb(canvas) {
  const ctx = canvas.getContext("2d");
  if (!ctx) return () => {};
  const { v, e } = icosphere(1);
  const reduce = window.matchMedia?.("(prefers-reduced-motion: reduce)").matches;
  let w = 0, h = 0, raf = 0, visible = true, t0 = performance.now();

  const resize = () => {
    const r = canvas.getBoundingClientRect();
    const dpr = Math.min(window.devicePixelRatio || 1, 2);
    w = r.width; h = r.height;
    canvas.width = Math.round(w * dpr); canvas.height = Math.round(h * dpr);
    ctx.setTransform(dpr, 0, 0, dpr, 0, 0);
  };

  const rings = [
    { rx: 0.43, ry: 0.43, tilt: 0.0, speed: 0.00022, nodes: 1, color: "224,76,181" },
    { rx: 0.5, ry: 0.19, tilt: -0.55, speed: -0.0003, nodes: 2, color: "185,140,255", dash: true },
    { rx: 0.2, ry: 0.5, tilt: 0.8, speed: 0.00026, nodes: 1, color: "185,140,255" },
  ];

  function frame(now) {
    const time = now - t0;
    ctx.clearRect(0, 0, w, h);
    const cx = w / 2, cy = h / 2, R = Math.min(w, h) * 0.26;

    // glow + core
    const g = ctx.createRadialGradient(cx, cy, 0, cx, cy, R * 2.3);
    g.addColorStop(0, "rgba(224,76,181,0.28)"); g.addColorStop(1, "rgba(224,76,181,0)");
    ctx.fillStyle = g; ctx.fillRect(0, 0, w, h);
    const core = ctx.createRadialGradient(cx - R * 0.12, cy - R * 0.14, 0, cx, cy, R * 0.52);
    core.addColorStop(0, "#ff8bd9"); core.addColorStop(0.55, "#e0238f"); core.addColorStop(1, "#8a1470");
    ctx.beginPath(); ctx.arc(cx, cy, R * 0.5, 0, Math.PI * 2); ctx.fillStyle = core;
    ctx.shadowColor = "rgba(224,76,181,0.8)"; ctx.shadowBlur = 36; ctx.fill(); ctx.shadowBlur = 0;

    // wireframe
    const ay = time * 0.00022, ax = 0.4;
    const cyA = Math.cos(ay), syA = Math.sin(ay), cxA = Math.cos(ax), sxA = Math.sin(ax);
    const P = v.map(([x, y, z]) => {
      const x1 = x * cyA + z * syA, z1 = -x * syA + z * cyA;
      const y2 = y * cxA - z1 * sxA, z2 = y * sxA + z1 * cxA;
      const s = 1 / (1 - z2 * 0.22);
      return [cx + x1 * R * s, cy + y2 * R * s, z2];
    });
    ctx.lineWidth = 1;
    for (const [a, b] of e) {
      const depth = (P[a][2] + P[b][2]) / 2;
      ctx.strokeStyle = `rgba(190,150,255,${0.12 + (depth + 1) * 0.28})`;
      ctx.beginPath(); ctx.moveTo(P[a][0], P[a][1]); ctx.lineTo(P[b][0], P[b][1]); ctx.stroke();
    }
    for (const p of P) {
      ctx.fillStyle = `rgba(230,200,255,${0.25 + (p[2] + 1) * 0.35})`;
      ctx.beginPath(); ctx.arc(p[0], p[1], 1.4 + (p[2] + 1) * 0.5, 0, Math.PI * 2); ctx.fill();
    }

    // rings + orbiting nodes
    const S = Math.min(w, h);
    rings.forEach((r, i) => {
      ctx.save(); ctx.translate(cx, cy); ctx.rotate(r.tilt);
      ctx.strokeStyle = `rgba(${r.color},0.4)`; ctx.lineWidth = 1; ctx.setLineDash(r.dash ? [5, 7] : []);
      ctx.beginPath(); ctx.ellipse(0, 0, r.rx * S, r.ry * S, 0, 0, Math.PI * 2); ctx.stroke(); ctx.setLineDash([]);
      for (let n = 0; n < r.nodes; n++) {
        const a = time * r.speed * 6 + (n * Math.PI * 2) / r.nodes + i;
        const x = Math.cos(a) * r.rx * S, y = Math.sin(a) * r.ry * S;
        ctx.shadowColor = `rgba(${r.color},0.9)`; ctx.shadowBlur = 14; ctx.fillStyle = `rgb(${r.color})`;
        if (i === 1) { ctx.save(); ctx.translate(x, y); ctx.rotate(Math.PI / 4); ctx.strokeStyle = "#d9c0ff"; ctx.lineWidth = 1.5; ctx.strokeRect(-5, -5, 10, 10); ctx.restore(); }
        else { ctx.beginPath(); ctx.arc(x, y, i === 0 ? 5 : 3.5, 0, Math.PI * 2); ctx.fill(); }
        ctx.shadowBlur = 0;
      }
      ctx.restore();
    });
  }

  const loop = (now) => { if (visible) frame(now); raf = requestAnimationFrame(loop); };
  const ro = new ResizeObserver(() => { resize(); if (reduce) frame(t0 + 4000); });
  ro.observe(canvas);
  const io = new IntersectionObserver(([en]) => (visible = en.isIntersecting));
  io.observe(canvas);
  resize();
  if (reduce) frame(t0 + 4000); else raf = requestAnimationFrame(loop);
  return () => { cancelAnimationFrame(raf); ro.disconnect(); io.disconnect(); };
}
