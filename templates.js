/* Holiday collage templates (no text, photos first) — every template draws on a 1080×1920 logical canvas (9:16 story).
   The app scales the context, so the same code renders the preview and the full-res export. */
(function () {
  const W = 1080, H = 1920;

  // ---------- helpers ----------
  function rng(seed) {
    return function () {
      seed |= 0; seed = (seed + 0x6d2b79f5) | 0;
      let t = Math.imul(seed ^ (seed >>> 15), 1 | seed);
      t = (t + Math.imul(t ^ (t >>> 7), 61 | t)) ^ t;
      return ((t ^ (t >>> 14)) >>> 0) / 4294967296;
    };
  }

  let noiseCanvas = null;
  function noise() {
    if (noiseCanvas) return noiseCanvas;
    const c = document.createElement('canvas');
    c.width = c.height = 256;
    const x = c.getContext('2d');
    const d = x.createImageData(256, 256);
    const r = rng(7);
    for (let i = 0; i < d.data.length; i += 4) {
      const v = (r() * 255) | 0;
      d.data[i] = d.data[i + 1] = d.data[i + 2] = v;
      d.data[i + 3] = 255;
    }
    x.putImageData(d, 0, 0);
    return (noiseCanvas = c);
  }

  function grain(ctx, alpha, mode) {
    const p = ctx.createPattern(noise(), 'repeat');
    p.setTransform(new DOMMatrix().scale(0.6));
    ctx.save();
    ctx.globalAlpha = alpha;
    ctx.globalCompositeOperation = mode || 'overlay';
    ctx.fillStyle = p;
    ctx.fillRect(0, 0, W, H);
    ctx.restore();
  }

  function rrPath(ctx, x, y, w, h, r) {
    r = Math.min(r, w / 2, h / 2);
    ctx.moveTo(x + r, y);
    ctx.arcTo(x + w, y, x + w, y + h, r);
    ctx.arcTo(x + w, y + h, x, y + h, r);
    ctx.arcTo(x, y + h, x, y, r);
    ctx.arcTo(x, y, x + w, y, r);
    ctx.closePath();
  }

  function slotPath(ctx, s, inset) {
    const g = inset || 0;
    const w = s.w + g * 2, h = s.h + g * 2, x = -w / 2, y = -h / 2;
    ctx.beginPath();
    if (s.shape === 'circle') {
      ctx.arc(0, 0, w / 2, 0, Math.PI * 2);
    } else if (s.shape === 'arch') {
      const r = w / 2;
      ctx.moveTo(x, y + h);
      ctx.lineTo(x, y + r);
      ctx.arc(0, y + r, r, Math.PI, 0);
      ctx.lineTo(x + w, y + h);
      ctx.closePath();
    } else {
      rrPath(ctx, x, y, w, h, (s.r || 0) + (s.r ? g : 0));
    }
  }

  function inSlot(ctx, s, fn) {
    ctx.save();
    ctx.translate(s.x + s.w / 2, s.y + s.h / 2);
    if (s.rot) ctx.rotate((s.rot * Math.PI) / 180);
    fn();
    ctx.restore();
  }

  function drawPhoto(ctx, S, s, i) {
    const p = S.photo(i);
    const crop = S.crop(i);
    inSlot(ctx, s, () => {
      slotPath(ctx, s);
      ctx.save();
      ctx.clip();
      if (s.clip) { s.clip(ctx); ctx.clip(); }
      if (p) {
        const z = crop.z || 1;
        const sc = Math.max(s.w / p.w, s.h / p.h) * z;
        const dw = p.w * sc, dh = p.h * sc;
        ctx.drawImage(p.img, -s.w / 2 + (s.w - dw) * crop.x, -s.h / 2 + (s.h - dh) * crop.y, dw, dh);
      } else {
        ctx.fillStyle = S.phBg || 'rgba(127,127,127,.22)';
        ctx.fillRect(-s.w / 2, -s.h / 2, s.w, s.h);
        ctx.strokeStyle = S.phInk || 'rgba(127,127,127,.7)';
        ctx.lineWidth = 3;
        ctx.beginPath();
        ctx.moveTo(-22, -10); ctx.lineTo(22, -10);
        ctx.moveTo(0, -32); ctx.lineTo(0, 12);
        ctx.stroke();
        ctx.fillStyle = S.phInk || 'rgba(127,127,127,.7)';
        ctx.font = '600 24px Inter, sans-serif';
        ctx.textAlign = 'center';
        ctx.fillText('photo ' + (i + 1), 0, 52);
      }
      ctx.restore();
    });
  }

  function sparkle(ctx, x, y, r, color) {
    ctx.save();
    ctx.fillStyle = color;
    ctx.beginPath();
    ctx.moveTo(x, y - r);
    ctx.quadraticCurveTo(x, y, x + r, y);
    ctx.quadraticCurveTo(x, y, x, y + r);
    ctx.quadraticCurveTo(x, y, x - r, y);
    ctx.quadraticCurveTo(x, y, x, y - r);
    ctx.fill();
    ctx.restore();
  }

  function shadow(ctx, S, color, blur, oy) {
    ctx.shadowColor = color;
    ctx.shadowBlur = blur * S.k;
    ctx.shadowOffsetX = 0;
    ctx.shadowOffsetY = oy * S.k;
  }
  function noShadow(ctx) {
    ctx.shadowColor = 'transparent';
    ctx.shadowBlur = 0;
    ctx.shadowOffsetY = 0;
  }


  // ---------------------------------------------------------------------
  // 1. CHRISTMAS LIGHTS — photos hang on light-string wires between big bulbs
  // ---------------------------------------------------------------------
  const BULB_COLS = ['#E63946', '#2A9D5C', '#F4B942', '#3A86FF', '#FF8C42'];
  function bulb(ctx, S, x, y, col, ang) {
    ctx.save();
    ctx.translate(x, y);
    ctx.rotate(ang);
    ctx.save();
    ctx.globalCompositeOperation = 'screen';
    const g = ctx.createRadialGradient(0, 34, 0, 0, 34, 95);
    g.addColorStop(0, col + 'CC'); g.addColorStop(0.35, col + '55'); g.addColorStop(1, col + '00');
    ctx.fillStyle = g;
    ctx.beginPath(); ctx.arc(0, 34, 95, 0, Math.PI * 2); ctx.fill();
    ctx.restore();
    // socket
    const sg = ctx.createLinearGradient(-9, 0, 9, 0);
    sg.addColorStop(0, '#0F3320'); sg.addColorStop(0.5, '#2F6B45'); sg.addColorStop(1, '#0F3320');
    ctx.fillStyle = sg;
    ctx.beginPath(); rrPath(ctx, -9, 0, 18, 20, 3); ctx.fill();
    // glass (C9 teardrop)
    const bg = ctx.createRadialGradient(-5, 32, 2, 0, 38, 24);
    bg.addColorStop(0, '#FFFFFF'); bg.addColorStop(0.25, col); bg.addColorStop(1, col);
    ctx.fillStyle = bg;
    ctx.beginPath();
    ctx.moveTo(-8, 19);
    ctx.bezierCurveTo(-22, 30, -18, 58, 0, 66);
    ctx.bezierCurveTo(18, 58, 22, 30, 8, 19);
    ctx.closePath(); ctx.fill();
    ctx.fillStyle = 'rgba(255,255,255,.55)';
    ctx.beginPath(); ctx.ellipse(-7, 36, 3, 9, 0.2, 0, Math.PI * 2); ctx.fill();
    ctx.restore();
  }
  const LW = [96, 698, 1300];
  const LP = { w: 404, h: 452, b: 16 };
  const wireY = (ly, x) => ly + 70 * (1 - ((x - 540) / 600) ** 2);
  const lights = {
    id: 'lights',
    name: 'Christmas Lights',
    tag: 'photos on a light string',
    slots() {
      const out = [];
      LW.forEach((ly, li) => {
        [[290, -2.5], [790, 2.5]].forEach(([cx, rot]) => {
          const r = li % 2 ? -rot : rot;
          const top = wireY(ly, cx) + 34;
          const cy = top + LP.b + LP.h / 2;
          out.push({ x: cx - LP.w / 2, y: cy - LP.h / 2, w: LP.w, h: LP.h, rot: r });
        });
      });
      return out;
    },
    draw(ctx, S) {
      const bgG = ctx.createLinearGradient(0, 0, 0, H);
      bgG.addColorStop(0, '#0C1424'); bgG.addColorStop(1, '#17233B');
      ctx.fillStyle = bgG;
      ctx.fillRect(0, 0, W, H);
      grain(ctx, 0.12, 'overlay');

      const slots = this.slots();
      // photos first (wire & bulbs sit on top)
      slots.forEach((s, i) => {
        inSlot(ctx, s, () => {
          shadow(ctx, S, 'rgba(0,0,0,.55)', 30, 14);
          ctx.fillStyle = '#F7F3EA';
          ctx.fillRect(-s.w / 2 - LP.b, -s.h / 2 - LP.b, s.w + LP.b * 2, s.h + LP.b * 2);
          noShadow(ctx);
        });
        drawPhoto(ctx, S, s, i);
      });
      LW.forEach((ly, li) => {
        ctx.strokeStyle = '#0E2A1A';
        ctx.lineWidth = 4;
        ctx.beginPath();
        for (let x = -20; x <= 1100; x += 10) x === -20 ? ctx.moveTo(x, wireY(ly, x)) : ctx.lineTo(x, wireY(ly, x));
        ctx.stroke();
        // clips holding each photo
        [290, 790].forEach((cx) => {
          ctx.fillStyle = '#2F6B45';
          ctx.beginPath(); rrPath(ctx, cx - 10, wireY(ly, cx) - 8, 20, 50, 4); ctx.fill();
        });
        // bulbs along the wire (skip where photos hang)
        let n = 0;
        for (let x = 20 + (li % 2) * 40; x < 1080; x += 82) {
          if (Math.abs(x - 290) < 46 || Math.abs(x - 790) < 46) continue;
          const slope = (wireY(ly, x + 1) - wireY(ly, x - 1)) / 2;
          bulb(ctx, S, x, wireY(ly, x), BULB_COLS[(n + li * 2) % BULB_COLS.length], Math.atan(slope) * 0.6 + (n % 2 ? 0.18 : -0.18));
          n++;
        }
      });
    },
  };

  // ---------------------------------------------------------------------
  // 2. CANDY CANE — candy-stripe frames on every photo and the canvas edge
  // ---------------------------------------------------------------------
  function candyStripe(ctx, x, y, w, h, r, band) {
    ctx.save();
    ctx.beginPath(); rrPath(ctx, x, y, w, h, r); ctx.clip();
    ctx.fillStyle = '#FFFFFF';
    ctx.fillRect(x, y, w, h);
    ctx.fillStyle = '#D1182F';
    const step = band * 2;
    for (let k = -h; k < w + h; k += step) {
      ctx.beginPath();
      ctx.moveTo(x + k, y); ctx.lineTo(x + k + band, y);
      ctx.lineTo(x + k + band - h, y + h); ctx.lineTo(x + k - h, y + h);
      ctx.closePath(); ctx.fill();
    }
    ctx.fillStyle = 'rgba(255,255,255,.18)';
    ctx.fillRect(x, y, w, h * 0.5);
    ctx.restore();
  }
  const candy = {
    id: 'candy',
    name: 'Candy Cane',
    tag: 'candy-stripe frames',
    slots() {
      const m = 86, g = 50, top = 96, w = (W - m * 2 - g) / 2, h = (H - top * 2 - g * 2) / 3;
      const out = [];
      for (let r = 0; r < 3; r++) for (let c = 0; c < 2; c++) out.push({ x: m + c * (w + g), y: top + r * (h + g), w, h, r: 18 });
      return out;
    },
    draw(ctx, S) {
      // striped edge of the whole story
      candyStripe(ctx, 0, 0, W, H, 0, 22);
      ctx.fillStyle = '#FFFBF5';
      ctx.beginPath(); rrPath(ctx, 34, 34, W - 68, H - 68, 26); ctx.fill();
      ctx.save();
      ctx.beginPath(); rrPath(ctx, 34, 34, W - 68, H - 68, 26); ctx.clip();
      grain(ctx, 0.06, 'multiply');
      ctx.restore();
      const slots = this.slots();
      slots.forEach((s, i) => {
        const b = 16;
        ctx.save();
        shadow(ctx, S, 'rgba(120,20,30,.2)', 20, 8);
        ctx.fillStyle = '#fff';
        ctx.beginPath(); rrPath(ctx, s.x - b, s.y - b, s.w + b * 2, s.h + b * 2, s.r + b); ctx.fill();
        ctx.restore();
        candyStripe(ctx, s.x - b, s.y - b, s.w + b * 2, s.h + b * 2, s.r + b, 14);
        drawPhoto(ctx, S, s, i);
      });
    },
  };

  window.Collage = { W, H, TEMPLATES: [lights, candy] };
})();
