/* Year-end clip: intro → 12 month pages → "thank you" grid → New Year message → greeting.
   frame(ctx, W, H, t, opts) is a pure function of time; it drives both the preview and the MP4 export.
   Audio (Auld Lang Syne — public domain — plus synced fireworks) is synthesised with Web Audio. */
(function () {
  const MONTHS = ['January', 'February', 'March', 'April', 'May', 'June', 'July', 'August', 'September', 'October', 'November', 'December'];
  const clamp = (v, a, b) => Math.max(a, Math.min(b, v));
  const ease = (x) => { x = clamp(x, 0, 1); return 1 - Math.pow(1 - x, 3); };
  const easeIO = (x) => { x = clamp(x, 0, 1); return x < 0.5 ? 4 * x * x * x : 1 - Math.pow(-2 * x + 2, 3) / 2; };
  const fadeIn = (t, a, d) => ease((t - a) / d);
  const fadeOut = (t, a, d) => 1 - ease((t - a) / d);
  function rng(seed) {
    return function () {
      seed |= 0; seed = (seed + 0x6d2b79f5) | 0;
      let t = Math.imul(seed ^ (seed >>> 15), 1 | seed);
      t = (t + Math.imul(t ^ (t >>> 7), 61 | t)) ^ t;
      return ((t ^ (t >>> 14)) >>> 0) / 4294967296;
    };
  }
  const unit = (W, H) => Math.min(W / 1080, H / 1500);

  // ---------- drawing helpers ----------
  function goldGrad(ctx, y0, y1) {
    const g = ctx.createLinearGradient(0, y0, 0, y1);
    g.addColorStop(0, '#FFF1C1'); g.addColorStop(0.45, '#E9C46A'); g.addColorStop(1, '#B8862B');
    return g;
  }
  function track(ctx, str, x, y, sp, align) {
    const chars = [...str];
    const ws = chars.map((c) => ctx.measureText(c).width);
    const total = ws.reduce((a, b) => a + b, 0) + sp * (chars.length - 1);
    let cx = align === 'left' ? x : align === 'right' ? x - total : x - total / 2;
    const al = ctx.textAlign;
    ctx.textAlign = 'left';
    chars.forEach((c, i) => { ctx.fillText(c, cx, y); cx += ws[i] + sp; });
    ctx.textAlign = al;
  }
  function fit(ctx, text, font, maxW, size, min) {
    while (size > (min || 10)) { ctx.font = font(size); if (ctx.measureText(text).width <= maxW) break; size -= 1; }
    ctx.font = font(size);
    return size;
  }
  function wrap(ctx, text, maxW) {
    const out = [];
    String(text || '').split(/\n/).forEach((para) => {
      const words = para.trim().split(/\s+/).filter(Boolean);
      if (!words.length) { if (out.length) out.push(''); return; }
      let line = '';
      words.forEach((w) => {
        const test = line ? line + ' ' + w : w;
        if (ctx.measureText(test).width > maxW && line) { out.push(line); line = w; } else line = test;
      });
      out.push(line);
    });
    while (out.length && out[out.length - 1] === '') out.pop();
    return out;
  }
  function rr(ctx, x, y, w, h, r) {
    ctx.beginPath();
    ctx.moveTo(x + r, y); ctx.arcTo(x + w, y, x + w, y + h, r); ctx.arcTo(x + w, y + h, x, y + h, r);
    ctx.arcTo(x, y + h, x, y, r); ctx.arcTo(x, y, x + w, y, r); ctx.closePath();
  }
  function cover(ctx, img, x, y, w, h, zoom, px, py) {
    const iw = img.naturalWidth || img.width, ih = img.naturalHeight || img.height;
    const s = Math.max(w / iw, h / ih) * (zoom || 1);
    const dw = iw * s, dh = ih * s;
    ctx.drawImage(img, x + (w - dw) / 2 + (px || 0), y + (h - dh) / 2 + (py || 0), dw, dh);
  }
  const blurCache = new WeakMap();
  function blurred(img) {
    if (blurCache.has(img)) return blurCache.get(img);
    const c = document.createElement('canvas');
    c.width = 36; c.height = 48;
    cover(c.getContext('2d'), img, 0, 0, 36, 48);
    blurCache.set(img, c);
    return c;
  }
  function sparkle(ctx, x, y, r, color) {
    ctx.fillStyle = color;
    ctx.beginPath();
    ctx.moveTo(x, y - r); ctx.quadraticCurveTo(x, y, x + r, y); ctx.quadraticCurveTo(x, y, x, y + r);
    ctx.quadraticCurveTo(x, y, x - r, y); ctx.quadraticCurveTo(x, y, x, y - r);
    ctx.fill();
  }
  function frameLines(ctx, W, H, u, color, alpha) {
    const m = 40 * u;
    ctx.save();
    ctx.globalAlpha *= alpha;
    ctx.strokeStyle = color;
    ctx.lineWidth = 1.6 * u;
    ctx.strokeRect(m, m, W - m * 2, H - m * 2);
    ctx.globalAlpha *= 0.45;
    ctx.lineWidth = 1 * u;
    ctx.strokeRect(m + 9 * u, m + 9 * u, W - (m + 9 * u) * 2, H - (m + 9 * u) * 2);
    ctx.restore();
    ctx.save();
    ctx.globalAlpha *= alpha;
    [[m, m], [W - m, m], [m, H - m], [W - m, H - m]].forEach(([x, y]) => {
      ctx.fillStyle = color;
      ctx.beginPath();
      ctx.moveTo(x, y - 7 * u); ctx.lineTo(x + 7 * u, y); ctx.lineTo(x, y + 7 * u); ctx.lineTo(x - 7 * u, y); ctx.closePath();
      ctx.fill();
    });
    ctx.restore();
  }
  function ornamentLine(ctx, cx, y, w, u, alpha) {
    ctx.save();
    ctx.globalAlpha *= alpha;
    ctx.fillStyle = '#E9C46A';
    ctx.fillRect(cx - w / 2, y - 0.75 * u, w / 2 - 14 * u, 1.5 * u);
    ctx.fillRect(cx + 14 * u, y - 0.75 * u, w / 2 - 14 * u, 1.5 * u);
    sparkle(ctx, cx, y, 9 * u, '#E9C46A');
    ctx.restore();
  }
  // offscreen layer for clean cross-fades between whole scenes
  let layerCanvas = null;
  function layer(ctx, alpha, fn) {
    if (alpha >= 0.999) { fn(ctx); return; }
    if (alpha <= 0.001) return;
    const c = ctx.canvas;
    if (!layerCanvas) layerCanvas = document.createElement('canvas');
    if (layerCanvas.width !== c.width || layerCanvas.height !== c.height) { layerCanvas.width = c.width; layerCanvas.height = c.height; }
    const l = layerCanvas.getContext('2d');
    l.setTransform(1, 0, 0, 1, 0, 0);
    l.clearRect(0, 0, c.width, c.height);
    l.setTransform(ctx.getTransform());
    l.globalAlpha = 1;
    l.imageSmoothingQuality = 'high';
    fn(l);
    ctx.save();
    ctx.setTransform(1, 0, 0, 1, 0, 0);
    ctx.globalAlpha = alpha;
    ctx.drawImage(layerCanvas, 0, 0);
    ctx.restore();
  }

  // ---------- night sky ----------
  function nightBg(ctx, W, H, t, u) {
    const bg = ctx.createLinearGradient(0, 0, 0, H);
    bg.addColorStop(0, '#060A1C'); bg.addColorStop(0.6, '#131236'); bg.addColorStop(1, '#2A1745');
    ctx.fillStyle = bg;
    ctx.fillRect(0, 0, W, H);
    const glow = ctx.createRadialGradient(W / 2, H * 0.5, 0, W / 2, H * 0.5, H * 0.6);
    glow.addColorStop(0, 'rgba(233,196,106,.12)'); glow.addColorStop(1, 'rgba(233,196,106,0)');
    ctx.fillStyle = glow;
    ctx.fillRect(0, 0, W, H);
    const r = rng(9);
    ctx.save();
    for (let i = 0; i < 170; i++) {
      const x = r() * W, y = r() * H * 0.9, s = (0.6 + r() * 1.6) * u, f = 0.8 + r() * 2.2, p = r() * 6.28;
      ctx.globalAlpha = 0.2 + 0.8 * Math.abs(Math.sin(t * f + p)) * (0.4 + r() * 0.6);
      ctx.fillStyle = '#FFF8E7';
      ctx.beginPath(); ctx.arc(x, y, s, 0, Math.PI * 2); ctx.fill();
    }
    ctx.restore();
  }
  function goldDust(ctx, W, H, t, u, alpha) {
    const r = rng(31);
    ctx.save();
    ctx.globalCompositeOperation = 'lighter';
    for (let i = 0; i < 60; i++) {
      const x0 = r() * W, y0 = r() * H, sp = (18 + r() * 40) * u, s = (1 + r() * 2.4) * u, sw = (10 + r() * 30) * u, f = 0.4 + r();
      const y = ((y0 - t * sp) % (H + 40) + H + 40) % (H + 40) - 20;
      const x = x0 + Math.sin(t * f + i) * sw;
      ctx.globalAlpha = alpha * (0.25 + 0.5 * Math.abs(Math.sin(t * 1.7 + i)));
      ctx.fillStyle = '#F4D58D';
      ctx.beginPath(); ctx.arc(x, y, s, 0, Math.PI * 2); ctx.fill();
    }
    ctx.restore();
  }
  const FW_COLS = ['255,205,110', '255,240,215', '255,120,150', '120,210,255', '255,170,70', '190,150,255', '140,255,170'];
  const RISE = 0.9;
  const FW_LIFE = { peony: 2.0, chrys: 2.4, willow: 3.6, ring: 1.9, crackle: 2.6 };
  const hash = (a, b) => { const x = Math.sin(a * 127.1 + b * 311.7) * 43758.5453; return x - Math.floor(x); };
  function firework(ctx, W, H, t, b, u) {
    const dt = t - b.t, kind = b.kind || 'peony', life = FW_LIFE[kind];
    if (dt < -RISE || dt > life + 1.2) return;
    const bx = b.fx * W, by = b.fy * H, s = b.s, A = b.a || 1;
    const c = kind === 'willow' ? '255,196,110' : FW_COLS[b.ci % FW_COLS.length];
    const r = rng(b.seed);
    ctx.save();
    // ---- smoke haze (drifts after the break) ----
    if (dt > 0) {
      const sa = 0.07 * A * Math.min(1, dt / 0.3) * clamp(1 - dt / (life + 1.2), 0, 1);
      const sr = (90 + dt * 70) * u * s;
      const sm = ctx.createRadialGradient(bx + dt * 12 * u, by + dt * 18 * u, 0, bx + dt * 12 * u, by + dt * 18 * u, sr);
      sm.addColorStop(0, `rgba(170,160,190,${sa})`); sm.addColorStop(1, 'rgba(170,160,190,0)');
      ctx.fillStyle = sm; ctx.beginPath(); ctx.arc(bx + dt * 12 * u, by + dt * 18 * u, sr, 0, Math.PI * 2); ctx.fill();
    }
    ctx.globalCompositeOperation = 'lighter';
    ctx.lineCap = 'round';
    // ---- rocket climbing with spark trail ----
    if (dt < 0) {
      const p = 1 + dt / RISE;
      const sx = bx + (hash(b.seed, 1) - 0.5) * 60 * u;
      const rocket = (q) => [sx + (bx - sx) * q + Math.sin(q * 9 + b.seed) * 3 * u * (1 - q), H + 30 - (H + 30 - by) * (1 - Math.pow(1 - q, 2.2))];
      const [hx, hy] = rocket(p);
      for (let i = 0; i < 22; i++) {
        const q = p - i * 0.012;
        if (q < 0) break;
        const [x, y] = rocket(q);
        const jx = (hash(b.seed + i, Math.floor(t * 30)) - 0.5) * 6 * u * i * 0.3;
        ctx.fillStyle = `rgba(255,${200 - i * 4},${120 - i * 4},${0.8 * (1 - i / 22) * A})`;
        ctx.beginPath(); ctx.arc(x + jx, y + i * 1.5 * u, (2.4 - i * 0.08) * u, 0, Math.PI * 2); ctx.fill();
      }
      const hg = ctx.createRadialGradient(hx, hy, 0, hx, hy, 14 * u);
      hg.addColorStop(0, `rgba(255,250,230,${0.95 * A})`); hg.addColorStop(1, 'rgba(255,200,120,0)');
      ctx.fillStyle = hg; ctx.beginPath(); ctx.arc(hx, hy, 14 * u, 0, Math.PI * 2); ctx.fill();
      ctx.restore();
      return;
    }
    // ---- break: sky glow + white-hot flash ----
    if (dt < 0.5) {
      ctx.fillStyle = `rgba(${c},${0.07 * A * s * (1 - dt / 0.5)})`;
      ctx.fillRect(0, 0, W, H);
    }
    if (dt < 0.22) {
      const k = 1 - dt / 0.22, R = 170 * u * s;
      const fl = ctx.createRadialGradient(bx, by, 0, bx, by, R);
      fl.addColorStop(0, `rgba(255,255,245,${0.9 * k * A})`);
      fl.addColorStop(0.25, `rgba(${c},${0.5 * k * A})`);
      fl.addColorStop(1, `rgba(${c},0)`);
      ctx.fillStyle = fl; ctx.beginPath(); ctx.arc(bx, by, R, 0, Math.PI * 2); ctx.fill();
    }
    // ---- stars ----
    const cfg = {
      peony: { N: 110, v: 410, k: 2.2, g: 120, tr: 0.1, w: 2.4 },
      chrys: { N: 130, v: 450, k: 1.8, g: 110, tr: 0.34, w: 1.8 },
      willow: { N: 90, v: 360, k: 2.6, g: 170, tr: 0.9, w: 1.6 },
      ring: { N: 72, v: 410, k: 2.2, g: 110, tr: 0.12, w: 2.6 },
      crackle: { N: 80, v: 400, k: 2.2, g: 120, tr: 0.14, w: 2.2 },
    }[kind];
    const g = cfg.g * u, tilt = (hash(b.seed, 3) - 0.5) * 1.2;
    const pos = (vx, vy, d) => {
      const m = (1 - Math.exp(-cfg.k * d)) / cfg.k;
      return [bx + vx * m, by + vy * m + (g / cfg.k) * (d - m) * 1.2];
    };
    const fade = Math.pow(clamp(1 - dt / life, 0, 1), kind === 'willow' ? 0.8 : 1.3) * A;
    const hot = clamp(1 - dt / 0.16, 0, 1);
    const col = (al) => hot > 0 ? `rgba(${255},${255 - hot * 20},${245},${al})` : `rgba(${c},${al})`;
    const layers = kind === 'peony' ? 2 : 1;
    for (let L = 0; L < layers; L++) {
      for (let i = 0; i < cfg.N; i++) {
        const ang = (i / cfg.N) * Math.PI * 2 + r() * 0.2;
        const sp = (cfg.v * (L ? 0.55 : 1) * (0.78 + r() * 0.3)) * u * s;
        let vx = Math.cos(ang) * sp, vy = Math.sin(ang) * sp;
        if (kind === 'ring') { const rx = vx, ry = vy * 0.42; vx = rx * Math.cos(tilt) - ry * Math.sin(tilt); vy = rx * Math.sin(tilt) + ry * Math.cos(tilt); }
        else { const z = 0.35 + 0.65 * Math.abs(Math.cos(r() * Math.PI)); vx *= z; vy *= z; }
        const ph = r() * 10;
        const starLife = life * (0.75 + r() * 0.25);
        if (dt > starLife) continue;
        let al = fade * clamp(1 - (dt - starLife * 0.8) / (starLife * 0.2), 0, 1);
        if (dt > life * 0.55) al *= hash(i + ph, Math.floor(dt * 18)) > 0.35 ? 1 : 0.15; // late twinkle
        if (al <= 0.01) continue;
        const lc = L ? '255,245,225' : null;
        // trail: tapered segments
        const segs = kind === 'willow' ? 8 : kind === 'chrys' ? 6 : 3;
        let [px, py] = pos(vx, vy, dt);
        for (let j = 1; j <= segs; j++) {
          const d2 = Math.max(0, dt - (cfg.tr * j) / segs);
          const [qx, qy] = pos(vx, vy, d2);
          const f = 1 - (j - 1) / segs;
          ctx.strokeStyle = lc ? `rgba(${lc},${al * f * 0.9})` : (kind === 'chrys' || kind === 'willow') && j > 1 ? `rgba(255,${180 - j * 6},90,${al * f * 0.7})` : col(al * f);
          ctx.lineWidth = cfg.w * u * s * (0.4 + 0.6 * f);
          ctx.beginPath(); ctx.moveTo(px, py); ctx.lineTo(qx, qy); ctx.stroke();
          px = qx; py = qy;
          if (d2 === 0) break;
        }
        const [hx, hy] = pos(vx, vy, dt);
        ctx.fillStyle = lc ? `rgba(${lc},${al})` : col(al);
        ctx.beginPath(); ctx.arc(hx, hy, cfg.w * 0.75 * u * s, 0, Math.PI * 2); ctx.fill();
        // crackle: stars burst into glittering pops
        if (kind === 'crackle' && dt > 0.9) {
          for (let q = 0; q < 4; q++) {
            const on = hash(i * 7 + q, Math.floor(dt * 24)) > 0.55;
            if (!on) continue;
            const ox = (hash(i, q) - 0.5) * 30 * u * s, oy = (hash(q, i) - 0.5) * 30 * u * s;
            ctx.fillStyle = `rgba(255,250,235,${0.9 * A * clamp(1 - (dt - 0.9) / 1.5, 0, 1)})`;
            ctx.beginPath(); ctx.arc(hx + ox, hy + oy, 1.8 * u * s, 0, Math.PI * 2); ctx.fill();
          }
        }
      }
    }
    ctx.restore();
  }
  function confetti(ctx, W, H, t, t0, u) {
    if (t < t0) return;
    const r = rng(404);
    const cols = ['#F4D58D', '#E9C46A', '#FFFFFF', '#F2A65A', '#CDB4DB'];
    for (let i = 0; i < 140; i++) {
      const x0 = r() * W, sp = (140 + r() * 180) * u, sw = (20 + r() * 40) * u, f = 1 + r() * 2, rot = r() * 6, rs = (r() - 0.5) * 8;
      const d = t - t0 - r() * 1.2;
      if (d < 0) continue;
      const y = -30 * u + d * sp;
      if (y > H + 40) continue;
      ctx.save();
      ctx.translate(x0 + Math.sin(d * f + i) * sw, y);
      ctx.rotate(rot + d * rs);
      ctx.scale(1, Math.abs(Math.cos(d * f * 2 + i)) * 0.8 + 0.2);
      ctx.fillStyle = cols[i % cols.length];
      ctx.globalAlpha = 0.9;
      ctx.fillRect(-7 * u, -4 * u, 14 * u, 8 * u);
      ctx.restore();
    }
  }

  // =====================================================================
  // NEW YEAR PART (local time)
  // =====================================================================
  const newYear = {
    // part 'message' = night sky + message card; part 'finale' = goodbye/hello year roll + greeting
    timing(o, part) {
      if (part === 'message') {
        const words = String(o.message || '').trim().split(/\s+/).filter(Boolean).length;
        const msg = words ? clamp(3 + words * 0.33, 5, 18) : 0;
        return { tB: 0.5, msg, tC: 0.5 + msg, total: msg ? 0.5 + msg + 0.9 : 0 };
      }
      return { tB: 3.6, msg: 0, tC: 3.6, total: 3.6 + 7.6 };
    },
    bursts(o, part) {
      const { tB, msg, tC } = this.timing(o, part);
      const soft = ['peony', 'willow', 'ring', 'chrys'];
      const list = part === 'message'
        ? Array.from({ length: Math.floor(msg / 2.4) }, (_, i) => [tB + 1.4 + i * 2.4, i % 2 ? 0.84 : 0.16, 0.09 + (i % 3) * 0.02, 0.5, i + 2, 0.4, soft[i % soft.length]])
        : [
          // goodbye / hello roll
          [0.5, 0.24, 0.2, 0.8, 0, 1, 'peony'], [1.0, 0.8, 0.15, 0.7, 5, 0.9, 'ring'], [1.6, 0.76, 0.16, 0.75, 3, 1, 'chrys'],
          [2.0, 0.2, 0.12, 0.7, 6, 0.9, 'crackle'], [2.5, 0.5, 0.12, 0.9, 1, 1, 'ring'], [3.0, 0.85, 0.22, 0.7, 2, 0.9, 'peony'],
          // greeting: big opening volley
          [tC - 0.1, 0.5, 0.2, 1.3, 0, 1, 'willow'], [tC + 0.2, 0.15, 0.24, 0.9, 3, 1, 'peony'], [tC + 0.35, 0.85, 0.24, 0.9, 2, 1, 'peony'],
          [tC + 0.7, 0.32, 0.12, 1, 4, 1, 'chrys'], [tC + 0.9, 0.68, 0.13, 1, 6, 1, 'chrys'],
          [tC + 1.3, 0.35, 0.14, 0.9, 6, 1, 'crackle'], [tC + 1.6, 0.66, 0.12, 0.9, 5, 1, 'ring'], [tC + 2.0, 0.12, 0.18, 0.8, 1, 1, 'peony'],
          [tC + 2.3, 0.5, 0.16, 1.1, 4, 1, 'chrys'], [tC + 2.6, 0.88, 0.18, 0.8, 3, 1, 'crackle'],
          [tC + 2.9, 0.22, 0.2, 0.85, 1, 1, 'crackle'], [tC + 3.2, 0.78, 0.17, 0.85, 2, 1, 'willow'], [tC + 3.5, 0.5, 0.1, 0.9, 0, 1, 'peony'],
          [tC + 3.9, 0.3, 0.22, 0.8, 5, 1, 'ring'], [tC + 4.2, 0.7, 0.2, 0.9, 6, 1, 'peony'],
          // grand finale
          [tC + 4.6, 0.18, 0.15, 1, 0, 1, 'willow'], [tC + 4.75, 0.82, 0.15, 1, 0, 1, 'willow'], [tC + 4.9, 0.5, 0.12, 1.2, 4, 1, 'chrys'],
          [tC + 5.1, 0.34, 0.24, 0.9, 2, 1, 'crackle'], [tC + 5.25, 0.66, 0.24, 0.9, 3, 1, 'crackle'], [tC + 5.5, 0.5, 0.2, 1.3, 1, 1, 'willow'],
          [tC + 5.9, 0.25, 0.13, 0.8, 6, 0.8, 'peony'], [tC + 6.1, 0.75, 0.13, 0.8, 5, 0.8, 'peony'],
        ];
      return list.map(([t, fx, fy, s, ci, a, kind], i) => ({ t, fx, fy, s, ci, a: a || 1, kind, seed: (part === 'message' ? 300 : 77) + i * 13 }));
    },
    frame(ctx, W, H, t, o, part) {
      const u = unit(W, H);
      const { tB, msg, tC } = this.timing(o, part);
      const fin = part !== 'message';
      nightBg(ctx, W, H, t, u);
      this.bursts(o, part).forEach((b) => firework(ctx, W, H, t, b, u));
      goldDust(ctx, W, H, t, u, 0.8);
      frameLines(ctx, W, H, u, '#E9C46A', 0.55);
      ctx.textAlign = 'center';
      ctx.textBaseline = 'alphabetic';

      // ---- A: year roll ----
      if (fin && t < tB + 0.4) {
        const out = fadeOut(t, 3.0, 0.6);
        const aIn = fadeIn(t, 0.2, 0.8);
        ctx.save();
        ctx.globalAlpha = aIn * out;
        ctx.translate(0, ease((t - 3.0) / 0.6) * -60 * u);
        const from = String(o.fromYear), to = String(o.toYear);
        let k = 0;
        while (k < from.length && from[k] === to[k]) k++;
        const prefix = from.slice(0, k), sufA = from.slice(k), sufB = to.slice(k);
        const size = Math.min(300 * u, W * 0.26);
        ctx.font = `900 ${size}px "Playfair Display", serif`;
        const wP = ctx.measureText(prefix).width, wS = Math.max(ctx.measureText(sufA).width, ctx.measureText(sufB).width);
        const x0 = W / 2 - (wP + wS) / 2, y = H * 0.54;
        ctx.shadowColor = 'rgba(233,196,106,.45)';
        ctx.shadowBlur = 40 * u;
        ctx.fillStyle = goldGrad(ctx, y - size * 0.75, y);
        ctx.textAlign = 'left';
        ctx.fillText(prefix, x0, y);
        const p = easeIO((t - 1.6) / 0.8);
        ctx.save();
        ctx.beginPath(); ctx.rect(x0 + wP - 10 * u, y - size * 0.85, wS + 40 * u, size * 1.0); ctx.clip();
        ctx.globalAlpha = aIn * out * (1 - p);
        ctx.fillText(sufA, x0 + wP, y - p * size * 0.8);
        ctx.globalAlpha = aIn * out * p;
        ctx.fillText(sufB, x0 + wP, y + (1 - p) * size * 0.8);
        ctx.restore();
        ctx.shadowBlur = 0;
        ctx.textAlign = 'center';
        // twinkles around the year
        const tw = rng(5);
        for (let i = 0; i < 7; i++) {
          const sx = W / 2 + (tw() - 0.5) * (wP + wS) * 1.3, sy = y - size * 0.4 + (tw() - 0.5) * size * 1.2;
          const ph = Math.max(0, Math.sin(t * 2.2 + i * 1.7));
          ctx.save();
          ctx.globalAlpha = aIn * out * ph;
          sparkle(ctx, sx, sy, (8 + tw() * 10) * u * ph, '#FFF1C1');
          ctx.restore();
        }
        ctx.font = `600 ${30 * u}px Inter, sans-serif`;
        const sw = fadeIn(t, 1.8, 0.6);
        ctx.fillStyle = '#F6EBD2';
        ctx.globalAlpha = aIn * out * (1 - sw);
        track(ctx, 'GOODBYE', W / 2, y - size * 0.95, 14 * u);
        ctx.globalAlpha = aIn * out * sw;
        track(ctx, 'HELLO', W / 2, y - size * 0.95, 14 * u);
        ctx.globalAlpha = aIn * out;
        ornamentLine(ctx, W / 2, y + 70 * u, 360 * u, u, 1);
        ctx.restore();
      }

      // ---- B: message card ----
      if (!fin && msg) {
        const cardW = W * 0.84, maxW = cardW - 90 * u;
        let size = 54 * u, lines;
        for (;;) {
          ctx.font = `400 ${size}px "Playfair Display", serif`;
          lines = wrap(ctx, o.message, maxW);
          if (lines.length * size * 1.5 <= H * 0.6 || size < 22 * u) break;
          size -= 1 * u;
        }
        const lh = size * 1.5, blockH = lines.length * lh;
        const cardH = blockH + 140 * u, cx = (W - cardW) / 2, cy = H / 2 - cardH / 2;
        const ca = fadeIn(t, tB, 0.7);
        ctx.save();
        ctx.globalAlpha = ca;
        ctx.translate(0, (1 - fadeIn(t, tB, 0.7)) * 30 * u);
        rr(ctx, cx, cy, cardW, cardH, 30 * u);
        ctx.fillStyle = 'rgba(255,255,255,.055)';
        ctx.fill();
        ctx.strokeStyle = 'rgba(233,196,106,.55)';
        ctx.lineWidth = 1.6 * u;
        ctx.stroke();
        ctx.fillStyle = '#1A1838';
        ctx.beginPath(); ctx.arc(W / 2, cy, 22 * u, 0, Math.PI * 2); ctx.fill();
        sparkle(ctx, W / 2, cy, 13 * u, '#E9C46A');
        const top = cy + 70 * u + size * 0.8;
        lines.forEach((ln, i) => {
          const a = fadeIn(t, tB + 0.3 + i * 0.25, 0.7);
          ctx.save();
          ctx.globalAlpha = ca * a;
          ctx.fillStyle = '#F8F1E3';
          ctx.font = `400 ${size}px "Playfair Display", serif`;
          ctx.fillText(ln, W / 2, top + i * lh + (1 - a) * 20 * u);
          ctx.restore();
        });
        ctx.restore();
      }

      // ---- C: greeting ----
      if (fin && t > tC - 0.2) {
        confetti(ctx, W, H, t, tC + 0.2, u);
        const a = fadeIn(t, tC, 0.9);
        const sc = 0.9 + 0.1 * ease((t - tC) / 1.1);
        const gy = H * 0.45;
        ctx.save();
        ctx.globalAlpha = a;
        ctx.translate(W / 2, gy);
        ctx.scale(sc, sc);
        const title = o.title || 'Happy New Year';
        const ts = fit(ctx, title, (s) => `400 ${s}px "Great Vibes", cursive`, W * 0.84, 200 * u);
        ctx.shadowColor = 'rgba(233,196,106,.5)';
        ctx.shadowBlur = 34 * u;
        ctx.fillStyle = goldGrad(ctx, -ts * 0.8, ts * 0.2);
        ctx.fillText(title, 0, 0);
        ctx.restore();
        ctx.save();
        ctx.globalAlpha = fadeIn(t, tC + 0.5, 0.8);
        ctx.fillStyle = '#F6EBD2';
        ctx.font = `700 ${96 * u}px "Playfair Display", serif`;
        track(ctx, String(o.toYear), W / 2, gy + 150 * u, 22 * u);
        ornamentLine(ctx, W / 2, gy + 205 * u, 260 * u, u, 1);
        ctx.restore();
        if (o.signature) {
          ctx.save();
          ctx.globalAlpha = fadeIn(t, tC + 1.1, 0.8);
          ctx.fillStyle = '#E9C46A';
          fit(ctx, o.signature, (s) => `italic 400 ${s}px "Playfair Display", serif`, W * 0.78, 46 * u);
          ctx.fillText(o.signature, W / 2, gy + 295 * u);
          ctx.restore();
        }
      }
    },
  };

  // =====================================================================
  // YEAR PART
  // =====================================================================
  function backdrop(ctx, W, H, img) {
    ctx.fillStyle = '#0D0C0F';
    ctx.fillRect(0, 0, W, H);
    if (img) cover(ctx, blurred(img), 0, 0, W, H, 1.15);
    ctx.fillStyle = 'rgba(10,8,14,.62)';
    ctx.fillRect(0, 0, W, H);
    const v = ctx.createRadialGradient(W / 2, H / 2, H * 0.2, W / 2, H / 2, H * 0.75);
    v.addColorStop(0, 'rgba(0,0,0,0)'); v.addColorStop(1, 'rgba(0,0,0,.45)');
    ctx.fillStyle = v;
    ctx.fillRect(0, 0, W, H);
  }
  function drawIntro(ctx, W, H, t, o, img) {
    const u = unit(W, H);
    backdrop(ctx, W, H, img);
    goldDust(ctx, W, H, t, u, 0.6);
    frameLines(ctx, W, H, u, '#E9C46A', 0.55 * fadeIn(t, 0.1, 0.8));
    ctx.textAlign = 'center';
    ctx.save();
    ctx.globalAlpha = fadeIn(t, 0.3, 0.9);
    ctx.fillStyle = '#E9C46A';
    ctx.font = `600 ${26 * u}px Inter, sans-serif`;
    track(ctx, String(o.subtitle || '').toUpperCase(), W / 2, H * 0.43, 12 * u);
    const a2 = fadeIn(t, 0.6, 1);
    ctx.globalAlpha = a2;
    ctx.fillStyle = '#FFFFFF';
    fit(ctx, o.introTitle, (s) => `italic 700 ${s}px "Playfair Display", serif`, W * 0.8, 150 * u);
    ctx.fillText(o.introTitle, W / 2, H * 0.43 + 150 * u + (1 - a2) * 30 * u);
    ornamentLine(ctx, W / 2, H * 0.43 + 215 * u, 280 * u, u, fadeIn(t, 1.1, 0.8));
    ctx.restore();
  }
  function drawPage(ctx, W, H, t, o, pg, k, n) {
    const u = unit(W, H);
    const p = t / PAGE;
    ctx.fillStyle = '#000';
    ctx.fillRect(0, 0, W, H);
    ctx.imageSmoothingQuality = 'high';
    cover(ctx, pg.img, 0, 0, W, H, 1.02 + 0.07 * p, (k % 2 ? 1 : -1) * W * 0.025 * (p - 0.5), 0);
    // soft vignette + bottom shade + top shade
    const v = ctx.createRadialGradient(W / 2, H * 0.45, H * 0.3, W / 2, H * 0.5, H * 0.8);
    v.addColorStop(0, 'rgba(0,0,0,0)'); v.addColorStop(1, 'rgba(0,0,0,.35)');
    ctx.fillStyle = v; ctx.fillRect(0, 0, W, H);
    const g = ctx.createLinearGradient(0, H * 0.52, 0, H);
    g.addColorStop(0, 'rgba(0,0,0,0)'); g.addColorStop(1, 'rgba(0,0,0,.75)');
    ctx.fillStyle = g; ctx.fillRect(0, 0, W, H);
    const g2 = ctx.createLinearGradient(0, 0, 0, H * 0.16);
    g2.addColorStop(0, 'rgba(0,0,0,.4)'); g2.addColorStop(1, 'rgba(0,0,0,0)');
    ctx.fillStyle = g2; ctx.fillRect(0, 0, W, H);
    // light leak on entry
    if (t < 1) {
      ctx.save();
      ctx.globalCompositeOperation = 'screen';
      const lx = W * (0.95 - t * 0.7), ly = H * 0.22;
      const lg = ctx.createRadialGradient(lx, ly, 0, lx, ly, W * 0.75);
      lg.addColorStop(0, `rgba(255,190,120,${0.4 * (1 - t)})`); lg.addColorStop(1, 'rgba(255,120,60,0)');
      ctx.fillStyle = lg; ctx.fillRect(0, 0, W, H);
      ctx.restore();
    }
    frameLines(ctx, W, H, u, '#FFFFFF', 0.55);
    const m = 76 * u;
    const ta = fadeIn(t, 0.25, 0.6), dy = (1 - ta) * 30 * u;
    ctx.save();
    ctx.globalAlpha = ta;
    ctx.fillStyle = 'rgba(255,255,255,.9)';
    ctx.font = `600 ${22 * u}px Inter, sans-serif`;
    track(ctx, String(o.year), m, m + 34 * u, 6 * u, 'left');
    track(ctx, `${String(pg.m + 1).padStart(2, '0')} / 12`, W - m, m + 34 * u, 6 * u, 'right');
    ctx.textAlign = 'left';
    ctx.fillStyle = '#FFFFFF';
    fit(ctx, MONTHS[pg.m], (z) => `italic 700 ${z}px "Playfair Display", serif`, W - m * 2, 140 * u);
    ctx.shadowColor = 'rgba(0,0,0,.35)';
    ctx.shadowBlur = 20 * u;
    ctx.fillText(MONTHS[pg.m], m, H - m - 70 * u + dy);
    ctx.shadowBlur = 0;
    // 12 progress ticks
    const tw = 30 * u, gap = 8 * u;
    for (let i = 0; i < 12; i++) {
      ctx.fillStyle = i === pg.m ? '#E9C46A' : i < pg.m ? 'rgba(255,255,255,.75)' : 'rgba(255,255,255,.28)';
      ctx.fillRect(m + i * (tw + gap), H - m - 30 * u + dy, tw, (i === pg.m ? 5 : 3) * u);
    }
    ctx.restore();
  }
  function drawGrid(ctx, W, H, t, o) {
    const u = unit(W, H);
    const last = o.months.filter(Boolean).pop();
    backdrop(ctx, W, H, last);
    goldDust(ctx, W, H, t, u, 0.6);
    frameLines(ctx, W, H, u, '#E9C46A', 0.55);
    const cols = 4, gw = W * 0.72, gap = 10 * u, cell = (gw - gap * (cols - 1)) / cols;
    const gx = (W - gw) / 2, gy = H * 0.14;
    for (let m = 0; m < 12; m++) {
      const x = gx + (m % cols) * (cell + gap), y = gy + Math.floor(m / cols) * (cell + gap);
      const ca = fadeIn(t, 0.15 + m * 0.07, 0.4);
      ctx.save();
      ctx.globalAlpha = ca;
      ctx.translate(0, (1 - ca) * 14 * u);
      rr(ctx, x, y, cell, cell, 10 * u);
      ctx.save();
      ctx.clip();
      if (o.months[m]) cover(ctx, o.months[m], x, y, cell, cell);
      else { ctx.fillStyle = 'rgba(255,255,255,.08)'; ctx.fillRect(x, y, cell, cell); }
      ctx.restore();
      ctx.strokeStyle = 'rgba(255,255,255,.25)';
      ctx.lineWidth = 1 * u;
      ctx.stroke();
      ctx.fillStyle = 'rgba(255,255,255,.92)';
      ctx.font = `700 ${15 * u}px Inter, sans-serif`;
      ctx.textAlign = 'left';
      ctx.shadowColor = 'rgba(0,0,0,.7)'; ctx.shadowBlur = 6 * u;
      ctx.fillText(MONTHS[m].slice(0, 3).toUpperCase(), x + 8 * u, y + cell - 8 * u);
      ctx.restore();
    }
    const ty = gy + 3 * (cell + gap) + 140 * u;
    ctx.textAlign = 'center';
    ctx.save();
    ctx.globalAlpha = fadeIn(t, 1.0, 0.8);
    ctx.fillStyle = '#FFFFFF';
    fit(ctx, o.thanks, (s) => `italic 700 ${s}px "Playfair Display", serif`, W * 0.8, 86 * u);
    ctx.fillText(o.thanks, W / 2, ty);
    ornamentLine(ctx, W / 2, ty + 50 * u, 240 * u, u, fadeIn(t, 1.4, 0.8));
    ctx.restore();
  }

  // =====================================================================
  // FULL CLIP
  // =====================================================================
  const INTRO = 3.2, PAGE = 2.6, X = 0.55, GRID = 3.8, NYX = 0.8;
  const clip = {
    timing(o) {
      const M = newYear.timing(o, 'message'), F = newYear.timing(o, 'finale');
      if (o.only === 'message') return { M, pages: [], starts: [], introStart: -1, gridStart: -1, finStart: -1, total: M.total || 1 };
      if (o.only === 'finale') return { M: { total: 0 }, pages: [], starts: [], introStart: -1, gridStart: -1, finStart: 0, total: F.total };
      const pages = o.months.map((img, m) => ({ img, m })).filter((p) => p.img);
      const msgEnd = M.total;
      if (!pages.length) {
        const finStart = msgEnd ? msgEnd - NYX : 0;
        return { M, pages, starts: [], introStart: -1, gridStart: -1, finStart, total: finStart + F.total };
      }
      const introStart = msgEnd ? msgEnd - NYX : 0;
      const starts = pages.map((_, k) => introStart + INTRO - X + k * (PAGE - X));
      const gridStart = starts[starts.length - 1] + PAGE - X;
      const finStart = gridStart + GRID - NYX;
      return { M, pages, starts, introStart, gridStart, finStart, total: finStart + F.total };
    },
    duration(o) { return this.timing(o).total; },
    frame(ctx, W, H, t, o) {
      const T = this.timing(o);
      const segs = [];
      if (T.M.total) segs.push({ a0: 0, a1: T.M.total + 0.01, alpha: 1, draw: (c) => newYear.frame(c, W, H, t, o, 'message') });
      if (T.pages.length) {
        const is = T.introStart;
        segs.push({ a0: is, a1: is + INTRO + 0.01, alpha: is > 0 ? fadeIn(t, is, NYX) : 1, draw: (c) => drawIntro(c, W, H, t - is, o, T.pages[0].img) });
        T.pages.forEach((pg, k) => {
          const s = T.starts[k], end = k === T.pages.length - 1 ? T.gridStart + X : s + PAGE;
          segs.push({ a0: s, a1: end, alpha: fadeIn(t, s, X), draw: (c) => drawPage(c, W, H, t - s, o, pg, k, T.pages.length) });
        });
        segs.push({ a0: T.gridStart, a1: T.gridStart + GRID, alpha: fadeIn(t, T.gridStart, X), draw: (c) => drawGrid(c, W, H, t - T.gridStart, o) });
      }
      if (T.finStart >= 0) segs.push({ a0: T.finStart, a1: T.total + 1, alpha: T.finStart > 0 ? fadeIn(t, T.finStart, NYX) : 1, draw: (c) => newYear.frame(c, W, H, t - T.finStart, o, 'finale') });
      const active = segs.filter((s) => t >= s.a0 && t < s.a1);
      let from = 0;
      active.forEach((s, i) => { if (s.alpha >= 0.999) from = i; });
      ctx.fillStyle = '#000';
      ctx.fillRect(0, 0, W, H);
      active.slice(from).forEach((s, i) => layer(ctx, i === 0 ? 1 : s.alpha, (c) => { c.save(); s.draw(c); c.restore(); }));
      const edge = Math.min(fadeIn(t, 0, 0.5), fadeOut(t, T.total - 0.7, 0.7));
      if (edge < 1) { ctx.save(); ctx.globalAlpha = 1; ctx.fillStyle = `rgba(0,0,0,${1 - edge})`; ctx.fillRect(0, 0, W, H); ctx.restore(); }
    },
  };

  // =====================================================================
  // AUDIO
  // =====================================================================
  const RATE = 48000;
  const mtof = (n) => 440 * Math.pow(2, (n - 69) / 12);
  // Auld Lang Syne (traditional, public domain) in F — one 32-beat verse, last beat is the next pickup
  const MELODY = [
    [65, 1.5], [65, 0.5], [65, 1], [69, 1], [67, 1.5], [65, 0.5], [67, 1], [69, 1],
    [65, 1.5], [65, 0.5], [69, 1], [72, 1], [74, 3], [74, 1],
    [72, 1.5], [69, 0.5], [69, 1], [65, 1], [67, 1.5], [65, 0.5], [67, 1], [69, 1],
    [65, 1.5], [62, 0.5], [62, 1], [60, 1], [65, 3], [60, 1],
  ];
  const CHORDS = { F: [53, 57, 60], C: [48, 52, 55, 58], Bb: [46, 50, 53], Dm: [50, 53, 57] };
  const BARS = ['F', 'C', 'F', 'Bb', 'F', 'C', 'Bb', 'F'];

  function noiseBuffer(ac) {
    const b = ac.createBuffer(1, RATE * 5, RATE);
    const d = b.getChannelData(0);
    const r = rng(3);
    for (let i = 0; i < d.length; i++) d[i] = r() * 2 - 1;
    return b;
  }
  function reverbBuffer(ac, secs) {
    const len = Math.floor(RATE * secs), b = ac.createBuffer(2, len, RATE), r = rng(8);
    for (let c = 0; c < 2; c++) {
      const d = b.getChannelData(c);
      for (let i = 0; i < len; i++) d[i] = (r() * 2 - 1) * Math.pow(1 - i / len, 3);
    }
    return b;
  }
  function bell(ac, out, t, f, vel) {
    const g = ac.createGain();
    g.gain.setValueAtTime(0, t);
    g.gain.linearRampToValueAtTime(vel, t + 0.006);
    g.gain.exponentialRampToValueAtTime(0.0006, t + 2.4);
    g.connect(out);
    [[1, 1], [2, 0.32], [3.01, 0.1], [4.17, 0.04]].forEach(([m, a]) => {
      const o = ac.createOscillator(), og = ac.createGain();
      o.type = 'sine'; o.frequency.value = f * m; og.gain.value = a;
      o.connect(og); og.connect(g);
      o.start(t); o.stop(t + 2.5);
    });
  }
  function pad(ac, out, t, dur, notes, lvl) {
    const lp = ac.createBiquadFilter();
    lp.type = 'lowpass'; lp.frequency.value = 1100;
    const g = ac.createGain();
    g.gain.setValueAtTime(0, t);
    g.gain.linearRampToValueAtTime(lvl, t + 0.6);
    g.gain.setValueAtTime(lvl, t + dur - 0.3);
    g.gain.linearRampToValueAtTime(0, t + dur + 0.6);
    lp.connect(g); g.connect(out);
    notes.forEach((n) => [-6, 6].forEach((det) => {
      const o = ac.createOscillator();
      o.type = 'triangle'; o.frequency.value = mtof(n); o.detune.value = det;
      o.connect(lp); o.start(t); o.stop(t + dur + 0.7);
    }));
  }
  function bass(ac, out, t, dur, n, lvl) {
    const o = ac.createOscillator(), g = ac.createGain();
    o.type = 'sine'; o.frequency.value = mtof(n - 12);
    g.gain.setValueAtTime(0, t); g.gain.linearRampToValueAtTime(lvl, t + 0.04);
    g.gain.exponentialRampToValueAtTime(0.001, t + dur);
    o.connect(g); g.connect(out); o.start(t); o.stop(t + dur + 0.1);
  }
  function music(ac, out, start, end, bpm) {
    const beat = 60 / bpm;
    let t = start, loop = 0;
    // pickup note
    bell(ac, out, t, mtof(60), 0.16);
    t += beat;
    while (t < end - 1) {
      let bt = t;
      MELODY.forEach(([n, d]) => { if (bt < end - 0.8) bell(ac, out, bt, mtof(n + (loop % 2 ? 12 : 0)), loop % 2 ? 0.12 : 0.17); bt += d * beat; });
      BARS.forEach((ch, i) => {
        const bs = t + i * 4 * beat;
        if (bs > end - 1) return;
        pad(ac, out, bs, Math.min(4 * beat, end - bs), CHORDS[ch], 0.03);
        if (loop > 0 || i >= 4) { bass(ac, out, bs, 2 * beat, CHORDS[ch][0], 0.1); bass(ac, out, bs + 2 * beat, 2 * beat, CHORDS[ch][0], 0.07); }
      });
      t += 32 * beat;
      loop++;
    }
  }
  function brownBuffer(ac) {
    const b = ac.createBuffer(1, RATE * 5, RATE), d = b.getChannelData(0), r = rng(11);
    let last = 0;
    for (let i = 0; i < d.length; i++) { last = (last + 0.02 * (r() * 2 - 1)) / 1.02; d[i] = last * 3.5; }
    return b;
  }
  function nz(ac, buf, dest, t, dur, off, filters) {
    const n = ac.createBufferSource(); n.buffer = buf;
    let node = n;
    filters.forEach((f) => { node.connect(f); node = f; });
    node.connect(dest);
    n.start(t, Math.max(0, off % Math.max(0.01, buf.duration - dur - 0.1))); n.stop(t + dur);
  }
  function filt(ac, type, f, q) { const x = ac.createBiquadFilter(); x.type = type; x.frequency.value = f; if (q) x.Q.value = q; return x; }
  function env(ac, dest, t, peak, atk, dec, hold) {
    const g = ac.createGain();
    g.gain.setValueAtTime(0, t); g.gain.linearRampToValueAtTime(peak, t + atk);
    if (hold) g.gain.setValueAtTime(peak, t + atk + hold);
    g.gain.exponentialRampToValueAtTime(0.0001, t + atk + (hold || 0) + dec);
    g.connect(dest); return g;
  }
  function boom(ac, out, fx, t, b, pan, vol) {
    const { noise, brown } = fx, s = b.s, kind = b.kind || 'peony';
    const r = rng(b.seed * 31 + 7);
    const p = ac.createStereoPanner(); p.pan.value = pan; p.connect(out);
    // outdoor slap-back echo off buildings
    const echo = ac.createDelay(1); echo.delayTime.value = 0.32 + r() * 0.12;
    const eg = ac.createGain(); eg.gain.value = 0.28;
    const elp = filt(ac, 'lowpass', 900);
    const ep = ac.createStereoPanner(); ep.pan.value = -pan * 0.7;
    echo.connect(elp); elp.connect(eg); eg.connect(ep); ep.connect(out);
    const fb = ac.createGain(); fb.gain.value = 0.3; eg.connect(fb); fb.connect(echo);
    // 1. mortar launch thump + rocket hiss
    const tl = t - RISE;
    if (tl > 0.05) {
      const lp = ac.createStereoPanner(); lp.pan.value = pan * 0.8; lp.connect(out);
      const th = ac.createOscillator(); th.frequency.setValueAtTime(140, tl); th.frequency.exponentialRampToValueAtTime(45, tl + 0.12);
      th.connect(env(ac, lp, tl, 0.35 * vol, 0.003, 0.16)); th.start(tl); th.stop(tl + 0.2);
      nz(ac, noise, env(ac, lp, tl, 0.3 * vol, 0.002, 0.09), tl, 0.12, r() * 1.5, [filt(ac, 'lowpass', 700)]);
      const bp = filt(ac, 'bandpass', 1600, 1.2);
      bp.frequency.setValueAtTime(1600, tl + 0.05); bp.frequency.exponentialRampToValueAtTime(4200, t - 0.05);
      const hg = ac.createGain();
      hg.gain.setValueAtTime(0, tl + 0.05); hg.gain.linearRampToValueAtTime(0.06 * vol, tl + 0.25);
      hg.gain.linearRampToValueAtTime(0.025 * vol, t - 0.08); hg.gain.linearRampToValueAtTime(0, t - 0.02);
      hg.connect(lp);
      nz(ac, noise, hg, tl + 0.05, RISE, r() * 1.5, [bp]);
      if (kind === 'chrys') { // whistling rocket
        const w = ac.createOscillator(); w.type = 'triangle';
        w.frequency.setValueAtTime(1100, tl + 0.1); w.frequency.exponentialRampToValueAtTime(2600, t - 0.05);
        const vib = ac.createOscillator(), vg = ac.createGain(); vib.frequency.value = 14; vg.gain.value = 40;
        vib.connect(vg); vg.connect(w.frequency);
        const wg = ac.createGain(); wg.gain.setValueAtTime(0, tl + 0.1); wg.gain.linearRampToValueAtTime(0.03 * vol, tl + 0.4); wg.gain.linearRampToValueAtTime(0, t - 0.02);
        w.connect(wg); wg.connect(lp); w.start(tl + 0.1); w.stop(t); vib.start(tl + 0.1); vib.stop(t);
      }
    }
    // 2. the break: sharp crack + body + sub thump
    const tb = t + 0.03, V = vol * Math.min(1.25, 0.55 + s * 0.5);
    nz(ac, noise, env(ac, p, tb, 0.9 * V, 0.001, 0.06), tb, 0.1, r() * 1.5, [filt(ac, 'highpass', 600)]);
    const body = filt(ac, 'lowpass', 3000);
    body.frequency.setValueAtTime(3000, tb); body.frequency.exponentialRampToValueAtTime(120, tb + 0.9);
    const bg = env(ac, p, tb, 0.95 * V, 0.004, 1.9);
    bg.connect(echo);
    nz(ac, noise, bg, tb, 2.0, r() * 1.5, [body]);
    const sub = ac.createOscillator(); sub.frequency.setValueAtTime(75, tb); sub.frequency.exponentialRampToValueAtTime(30, tb + 0.5);
    sub.connect(env(ac, p, tb, 0.7 * V, 0.004, 0.7)); sub.start(tb); sub.stop(tb + 0.8);
    // 3. long rolling rumble
    const rg = env(ac, p, tb + 0.05, 0.55 * V, 0.08, 3.2);
    rg.connect(echo);
    nz(ac, brown, rg, tb + 0.05, 3.4, r() * 3, [filt(ac, 'lowpass', 260)]);
    // 4. tails per kind
    const pop = (ct, lvl, f) => {
      const cp = ac.createStereoPanner(); cp.pan.value = clamp(pan + (r() - 0.5) * 0.8, -1, 1); cp.connect(out);
      nz(ac, noise, env(ac, cp, ct, lvl, 0.0008, 0.012 + r() * 0.02), ct, 0.05, r() * 1.8, [filt(ac, 'bandpass', f, 1.4)]);
    };
    if (kind === 'crackle') {
      for (let i = 0; i < 90; i++) {
        const ct = tb + 0.9 + Math.pow(r(), 1.6) * 1.4;
        pop(ct, (0.08 + r() * 0.22) * vol, 2000 + r() * 4500);
      }
    } else if (kind === 'willow') {
      const sz = filt(ac, 'highpass', 5500);
      const g = ac.createGain(); g.connect(p);
      g.gain.setValueAtTime(0, tb + 0.3);
      for (let x = tb + 0.3; x < tb + 3.2; x += 0.025) g.gain.setValueAtTime((0.015 + r() * 0.05) * vol * (1 - (x - tb) / 3.4), x);
      g.gain.linearRampToValueAtTime(0, tb + 3.3);
      nz(ac, noise, g, tb + 0.3, 3.0, r(), [sz]);
      for (let i = 0; i < 18; i++) pop(tb + 0.6 + r() * 2.4, (0.03 + r() * 0.06) * vol, 4000 + r() * 3000);
    } else {
      for (let i = 0; i < 16; i++) pop(tb + 0.25 + r() * 1.4, (0.03 + r() * 0.08) * vol, 2500 + r() * 4000);
    }
  }
  async function renderAudio(o, mode, custom) {
    const T = clip.timing(o);
    const dur = T.total;
    const ac = new OfflineAudioContext(2, Math.ceil(RATE * dur), RATE);
    const master = ac.createGain();
    master.gain.setValueAtTime(0, 0);
    master.gain.linearRampToValueAtTime(0.8, 0.4);
    master.gain.setValueAtTime(0.8, Math.max(0.5, dur - 2.2));
    master.gain.linearRampToValueAtTime(0, dur);
    const comp = ac.createDynamicsCompressor();
    comp.threshold.value = -10; comp.ratio.value = 6; comp.attack.value = 0.002; comp.release.value = 0.2;
    master.connect(comp); comp.connect(ac.destination);
    if (mode === 'custom' && custom) {
      const src = ac.createBufferSource();
      src.buffer = custom;
      src.connect(master);
      src.start(0);
    } else if (mode === 'music' || mode === 'fx') {
      const rev = ac.createConvolver();
      rev.buffer = reverbBuffer(ac, 2.8);
      const wet = ac.createGain(); wet.gain.value = 0.32;
      rev.connect(wet); wet.connect(master);
      const bus = ac.createGain(); bus.gain.value = 0.9;
      bus.connect(master); bus.connect(rev);
      if (mode === 'music') music(ac, bus, 0.3, dur, 76);
      const fx = { noise: noiseBuffer(ac), brown: brownBuffer(ac) };
      [T.M.total ? ['message', 0] : null, T.finStart >= 0 ? ['finale', T.finStart] : null].filter(Boolean).flatMap(([part, off]) => newYear.bursts(o, part).map((b) => ({ ...b, t: b.t + off }))).forEach((b) => {
        const t = b.t;
        if (t > 0.7 && t < dur - 0.3) boom(ac, bus, fx, t, b, (b.fx - 0.5) * 1.4, (mode === 'fx' ? 1 : 0.8) * b.a);
      });
    }
    return ac.startRendering();
  }
  function toWav(buf) {
    const ch = buf.numberOfChannels, len = buf.length, out = new DataView(new ArrayBuffer(44 + len * ch * 2));
    const ws = (o, s) => [...s].forEach((c, i) => out.setUint8(o + i, c.charCodeAt(0)));
    ws(0, 'RIFF'); out.setUint32(4, 36 + len * ch * 2, true); ws(8, 'WAVE'); ws(12, 'fmt ');
    out.setUint32(16, 16, true); out.setUint16(20, 1, true); out.setUint16(22, ch, true);
    out.setUint32(24, buf.sampleRate, true); out.setUint32(28, buf.sampleRate * ch * 2, true);
    out.setUint16(32, ch * 2, true); out.setUint16(34, 16, true); ws(36, 'data'); out.setUint32(40, len * ch * 2, true);
    const data = [...Array(ch)].map((_, c) => buf.getChannelData(c));
    let o = 44;
    for (let i = 0; i < len; i++) for (let c = 0; c < ch; c++) { out.setInt16(o, clamp(data[c][i], -1, 1) * 32767, true); o += 2; }
    return new Blob([out], { type: 'audio/wav' });
  }

  window.Clips = { MONTHS, clip, renderAudio, toWav };
})();
