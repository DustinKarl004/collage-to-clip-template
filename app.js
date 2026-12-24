(function () {
  const { W, H, TEMPLATES } = window.Collage;
  const $ = (s) => document.querySelector(s);

  const state = {
    photos: [], // {id, name, url, img, w, h}
    crops: {}, // crops[templateId][photoId] = {x, y, z}
    active: TEMPLATES[0].id,
    res: 'original',
    fmt: 'png',
  };
  let uid = 0;

  // ---------- scene ----------
  function scene(t, k) {
    const used = state.photos.slice(0, 6);
    return {
      k,
      photo: (i) => used[i] || null,
      crop: (i) => (used[i] && cropFor(t.id, used[i].id)) || { x: 0.5, y: 0.5, z: 1 },
    };
  }
  function cropFor(tid, pid) {
    const c = (state.crops[tid] = state.crops[tid] || {});
    return (c[pid] = c[pid] || { x: 0.5, y: 0.5, z: 1 });
  }

  function draw(canvas, t, sx, sy) {
    const ctx = canvas.getContext('2d');
    ctx.setTransform(1, 0, 0, 1, 0, 0);
    ctx.clearRect(0, 0, canvas.width, canvas.height);
    ctx.setTransform(sx, 0, 0, sy, 0, 0);
    ctx.imageSmoothingEnabled = true;
    ctx.imageSmoothingQuality = 'high';
    ctx.textBaseline = 'alphabetic';
    t.draw(ctx, scene(t, sx));
  }

  // ---------- native resolution ----------
  // Scale so that every photo is drawn at >= 1 output pixel per source pixel (no downscaling).
  function nativeK(t) {
    const slots = t.slots();
    let k = 0;
    state.photos.slice(0, 6).forEach((p, i) => {
      const s = slots[i];
      const z = cropFor(t.id, p.id).z;
      const scale = Math.max(s.w / p.w, s.h / p.h) * z;
      k = Math.max(k, 1 / scale);
    });
    if (!k) k = 2;
    return Math.min(4, Math.max(1, k));
  }
  function exportSize(t) {
    if (state.res === 'story') return { w: 1080, h: 1920 };
    const k = nativeK(t);
    const w = Math.ceil((W * k) / 36) * 36; // keeps an exact 9:16 integer size
    return { w, h: (w / 9) * 16 };
  }

  // ---------- main canvas ----------
  const main = $('#main');
  const wrap = $('#wrap');
  function sizeMain() {
    const dpr = window.devicePixelRatio || 1;
    const aw = wrap.clientWidth, ah = wrap.clientHeight;
    let h = Math.max(300, ah), w = (h * 9) / 16;
    if (w > aw) { w = aw; h = (w * 16) / 9; }
    main.style.width = w + 'px';
    main.style.height = h + 'px';
    main.width = Math.round(w * dpr);
    main.height = Math.round(h * dpr);
    requestRender(true);
  }
  new ResizeObserver(sizeMain).observe(wrap);

  // ---------- picker ----------
  const thumbs = {};
  function buildPicker() {
    const el = $('#picker');
    el.innerHTML = '';
    TEMPLATES.forEach((t, i) => {
      const b = document.createElement('button');
      b.className = 'card';
      b.innerHTML = `<canvas></canvas><b>${i + 1}. ${t.name}</b><small>${t.tag}</small>`;
      b.onclick = () => { state.active = t.id; syncActive(); requestRender(true); };
      el.appendChild(b);
      const c = b.querySelector('canvas');
      const dpr = window.devicePixelRatio || 1;
      c.width = Math.round(160 * dpr);
      c.height = Math.round((160 * dpr * 16) / 9);
      thumbs[t.id] = { canvas: c, card: b };
    });
  }
  function syncActive() {
    const t = active();
    $('#tName').textContent = t.name;
    $('#tTag').textContent = t.tag;
    Object.entries(thumbs).forEach(([id, o]) => o.card.classList.toggle('on', id === t.id));
  }
  const active = () => TEMPLATES.find((t) => t.id === state.active);

  // ---------- render loop ----------
  let pending = false, allThumbs = false;
  function requestRender(all) {
    allThumbs = allThumbs || !!all;
    if (pending) return;
    pending = true;
    requestAnimationFrame(() => {
      pending = false;
      const t = active();
      draw(main, t, main.width / W, main.height / H);
      const list = allThumbs ? TEMPLATES : [t];
      list.forEach((tt) => {
        const c = thumbs[tt.id].canvas;
        draw(c, tt, c.width / W, c.height / H);
      });
      allThumbs = false;
      updateInfo();
    });
  }

  function updateInfo() {
    const t = active();
    const { w, h } = exportSize(t);
    const n = state.photos.slice(0, 6).length;
    let src = '';
    if (n) {
      const p = state.photos[0];
      const same = state.photos.slice(0, 6).every((q) => q.w === p.w && q.h === p.h);
      src = same ? `${p.w}×${p.h}` : 'mixed sizes';
    }
    $('#info').innerHTML = state.res === 'original'
      ? `Output: <b>${w} × ${h}px</b><br>Photos (${src || '—'}) are drawn at <b>100% of their original pixels</b>, so walang quality loss.`
      : `Output: <b>1080 × 1920px</b><br>Standard Story size (smaller file, photos downscaled).`;
  }

  // ---------- photos ----------
  async function addFiles(files) {
    const list = [...files].filter((f) => f.type.startsWith('image/') || /\.(heic|webp|avif)$/i.test(f.name));
    for (const f of list) await addPhoto(URL.createObjectURL(f), f.name);
    renderTray();
    requestRender(true);
    if (list.length) toast(`${list.length} photo${list.length > 1 ? 's' : ''} added`);
  }
  async function addPhoto(url, name) {
    const img = new Image();
    img.src = url;
    try { await img.decode(); } catch (e) { toast(`Hindi ma-open: ${name}`); return; }
    state.photos.push({ id: ++uid, name, url, img, w: img.naturalWidth, h: img.naturalHeight });
  }
  async function autoload() {
    try {
      const res = await fetch('api/photos');
      if (!res.ok) throw 0;
      const files = await res.json();
      for (const f of files) {
        const blob = await (await fetch(f)).blob();
        await addPhoto(URL.createObjectURL(blob), decodeURIComponent(f.split('/').pop()));
      }
    } catch (e) { /* opened as a file — use "Add photos" */ }
    renderTray();
    requestRender(true);
  }

  let dragFrom = null;
  function renderTray() {
    const tray = $('#tray');
    tray.innerHTML = '';
    const total = Math.max(6, state.photos.length);
    for (let i = 0; i < total; i++) {
      const p = state.photos[i];
      const d = document.createElement('div');
      if (!p) {
        d.className = 'thumb empty';
        d.textContent = `+ photo ${i + 1}`;
        d.onclick = () => $('#file').click();
        tray.appendChild(d);
        continue;
      }
      d.className = 'thumb' + (i >= 6 ? ' extra' : '');
      d.draggable = true;
      d.innerHTML = `<img src="${p.url}" alt=""><span class="n">${i < 6 ? i + 1 : '—'}</span><button class="x" title="Remove">✕</button>`;
      d.querySelector('.x').onclick = (e) => {
        e.stopPropagation();
        state.photos.splice(i, 1);
        renderTray();
        requestRender(true);
      };
      d.addEventListener('dragstart', (e) => { dragFrom = i; e.dataTransfer.effectAllowed = 'move'; e.dataTransfer.setData('text/plain', String(i)); });
      d.addEventListener('dragend', () => { dragFrom = null; });
      d.addEventListener('dragover', (e) => { if (dragFrom !== null) { e.preventDefault(); d.classList.add('over'); } });
      d.addEventListener('dragleave', () => d.classList.remove('over'));
      d.addEventListener('drop', (e) => {
        if (dragFrom === null) return;
        e.preventDefault();
        e.stopPropagation();
        const [m] = state.photos.splice(dragFrom, 1);
        state.photos.splice(i, 0, m);
        dragFrom = null;
        renderTray();
        requestRender(true);
      });
      tray.appendChild(d);
    }
  }

  // window file drop
  let dragDepth = 0;
  const hasFiles = (e) => [...(e.dataTransfer?.types || [])].includes('Files');
  window.addEventListener('dragenter', (e) => { if (hasFiles(e)) { dragDepth++; document.body.classList.add('dragging'); } });
  window.addEventListener('dragleave', (e) => { if (hasFiles(e) && --dragDepth <= 0) { dragDepth = 0; document.body.classList.remove('dragging'); } });
  window.addEventListener('dragover', (e) => { if (hasFiles(e)) e.preventDefault(); });
  window.addEventListener('drop', (e) => {
    if (!hasFiles(e)) return;
    e.preventDefault();
    dragDepth = 0;
    document.body.classList.remove('dragging');
    addFiles(e.dataTransfer.files);
  });
  $('#addBtn').onclick = () => $('#file').click();
  $('#file').onchange = (e) => { addFiles(e.target.files); e.target.value = ''; };

  // ---------- pan / zoom on main canvas ----------
  function toLogical(e) {
    const r = main.getBoundingClientRect();
    return { x: ((e.clientX - r.left) / r.width) * W, y: ((e.clientY - r.top) / r.height) * H };
  }
  function toLocal(s, pt) {
    const a = (-(s.rot || 0) * Math.PI) / 180;
    const dx = pt.x - (s.x + s.w / 2), dy = pt.y - (s.y + s.h / 2);
    return { x: dx * Math.cos(a) - dy * Math.sin(a), y: dx * Math.sin(a) + dy * Math.cos(a) };
  }
  function hit(pt) {
    const t = active();
    const slots = t.slots();
    const n = Math.min(6, state.photos.length);
    for (let i = n - 1; i >= 0; i--) {
      const l = toLocal(slots[i], pt);
      if (Math.abs(l.x) <= slots[i].w / 2 && Math.abs(l.y) <= slots[i].h / 2) return { i, s: slots[i], p: state.photos[i] };
    }
    return null;
  }
  let drag = null;
  main.addEventListener('pointerdown', (e) => {
    const h = hit(toLogical(e));
    if (!h) return;
    main.setPointerCapture(e.pointerId);
    drag = { ...h, last: toLogical(e) };
    main.className = 'grabbing';
  });
  main.addEventListener('pointermove', (e) => {
    const pt = toLogical(e);
    if (!drag) { main.className = hit(pt) ? 'grab' : ''; return; }
    const { s, p } = drag;
    const a = (-(s.rot || 0) * Math.PI) / 180;
    const dx = pt.x - drag.last.x, dy = pt.y - drag.last.y;
    const lx = dx * Math.cos(a) - dy * Math.sin(a), ly = dx * Math.sin(a) + dy * Math.cos(a);
    drag.last = pt;
    const c = cropFor(state.active, p.id);
    const sc = Math.max(s.w / p.w, s.h / p.h) * c.z;
    const ox = s.w - p.w * sc, oy = s.h - p.h * sc; // negative overflow
    if (ox < -0.5) c.x = clamp(c.x + lx / ox, 0, 1);
    if (oy < -0.5) c.y = clamp(c.y + ly / oy, 0, 1);
    requestRender();
  });
  const endDrag = () => { drag = null; main.className = ''; };
  main.addEventListener('pointerup', endDrag);
  main.addEventListener('pointercancel', endDrag);
  main.addEventListener('wheel', (e) => {
    const h = hit(toLogical(e));
    if (!h) return;
    e.preventDefault();
    const c = cropFor(state.active, h.p.id);
    c.z = clamp(c.z * Math.exp(-e.deltaY * 0.0015), 1, 4);
    requestRender();
  }, { passive: false });
  main.addEventListener('dblclick', (e) => {
    const h = hit(toLogical(e));
    if (!h) return;
    Object.assign(cropFor(state.active, h.p.id), { x: 0.5, y: 0.5, z: 1 });
    requestRender();
  });
  const clamp = (v, a, b) => Math.max(a, Math.min(b, v));

  // ---------- export options ----------
  function seg(id, key) {
    $(id).querySelectorAll('button').forEach((b) => {
      b.onclick = () => {
        state[key] = b.dataset.v;
        $(id).querySelectorAll('button').forEach((x) => x.classList.toggle('on', x === b));
        updateInfo();
      };
    });
  }
  seg('#res', 'res');
  seg('#fmt', 'fmt');

  // ---------- export ----------
  async function renderBlob(t) {
    let { w, h } = exportSize(t);
    const mime = state.fmt === 'png' ? 'image/png' : 'image/jpeg';
    for (let tries = 0; tries < 4; tries++) {
      const c = document.createElement('canvas');
      c.width = w;
      c.height = h;
      draw(c, t, w / W, h / H);
      const blob = await new Promise((r) => c.toBlob(r, mime, 0.95));
      c.width = c.height = 0;
      if (blob) return { blob, w, h };
      w = Math.round(w * 0.8 / 9) * 9; h = (w / 9) * 16; // browser canvas limit — step down
    }
    throw new Error('Export failed');
  }
  function save(blob, name) {
    const a = document.createElement('a');
    a.href = URL.createObjectURL(blob);
    a.download = name;
    document.body.appendChild(a);
    a.click();
    a.remove();
    setTimeout(() => URL.revokeObjectURL(a.href), 4000);
  }
  const fname = (t) => `collage-${TEMPLATES.indexOf(t) + 1}-${t.id}.${state.fmt === 'png' ? 'png' : 'jpg'}`;

  async function busy(btn, fn) {
    const label = btn.textContent;
    btn.disabled = true;
    btn.textContent = 'Rendering…';
    try { await fn(); } catch (e) { console.error(e); toast('Export failed: ' + e.message); }
    btn.disabled = false;
    btn.textContent = label;
  }
  $('#dl').onclick = (e) => busy(e.currentTarget, async () => {
    const t = active();
    const r = await renderBlob(t);
    save(r.blob, fname(t));
    toast(`Saved ${fname(t)} · ${r.w}×${r.h}`);
  });
  $('#dlAll').onclick = (e) => busy(e.currentTarget, async () => {
    for (const t of TEMPLATES) {
      const r = await renderBlob(t);
      save(r.blob, fname(t));
      await new Promise((res) => setTimeout(res, 350));
    }
    toast('All collages saved');
  });

  let tt;
  function toast(msg) {
    const el = $('#toast');
    el.textContent = msg;
    el.classList.add('show');
    clearTimeout(tt);
    tt = setTimeout(() => el.classList.remove('show'), 2600);
  }

  // ---------- boot ----------
  buildPicker();
  syncActive();
  renderTray();
  const fonts = ['600 40px Inter', '700 40px "Space Mono"'];
  Promise.all(fonts.map((f) => document.fonts.load(f).catch(() => {})))
    .then(() => document.fonts.ready)
    .then(() => { requestRender(true); return autoload(); });
})();
