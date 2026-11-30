(() => {
  'use strict';

  const N = 1200;
  const C = N / 2;
  const KEY_ART = 'drawing-board.art.v1';
  const KEY_SET = 'drawing-board.settings.v1';
  const MAX_UNDO = 25;
  const COLORS = ['#ff5fa2', '#ff5f5f', '#ff9f3f', '#ffd23f', '#5fe88f', '#3fe0d0', '#3fb4ff', '#6f8bff', '#b05fff', '#ffffff', '#141a52'];
  const PAPERS = { night: '#0f1347', white: '#ffffff', cream: '#fff4dc' };
  const TOOLS = ['brush', 'rainbow', 'eraser'];
  const MIRRORS = ['off', 'mirror', 'four', 'eight'];

  const $ = (id) => document.getElementById(id);
  const canvas = $('board');
  const ctx = canvas.getContext('2d', { willReadFrequently: false });
  const paper = $('paper');
  const toastEl = $('toast');

  const state = { tool: 'brush', mirror: 'off', color: COLORS[0], size: 10, paper: 'night', theme: null };
  let undoStack = [];
  let redoStack = [];
  let hasInk = false;
  let drawing = null;
  let saveTimer = 0;
  let warned = false;

  // ---------- storage (never throws) ----------
  const store = {
    get(k) { try { return localStorage.getItem(k); } catch { return null; } },
    set(k, v) { try { localStorage.setItem(k, v); return true; } catch { return false; } },
    del(k) { try { localStorage.removeItem(k); } catch { /* ignore */ } },
  };

  function toast(msg) {
    toastEl.textContent = msg;
    toastEl.classList.add('show');
    clearTimeout(toast.t);
    toast.t = setTimeout(() => toastEl.classList.remove('show'), 1900);
  }

  // ---------- history ----------
  function snapshot() {
    const c = document.createElement('canvas');
    c.width = N; c.height = N;
    c.getContext('2d').drawImage(canvas, 0, 0);
    return { c, ink: hasInk };
  }
  function restore(s) {
    ctx.save();
    ctx.globalCompositeOperation = 'source-over';
    ctx.clearRect(0, 0, N, N);
    ctx.drawImage(s.c, 0, 0);
    ctx.restore();
    setInk(s.ink);
  }
  function setInk(v) {
    hasInk = v;
    paper.classList.toggle('has-ink', v);
  }
  function syncButtons() {
    $('undo').disabled = undoStack.length === 0;
    $('redo').disabled = redoStack.length === 0;
  }
  function pushUndo(s) {
    undoStack.push(s);
    if (undoStack.length > MAX_UNDO) undoStack.shift();
    redoStack = [];
    syncButtons();
  }
  function undo() {
    if (drawing || !undoStack.length) return;
    redoStack.push(snapshot());
    restore(undoStack.pop());
    syncButtons();
    scheduleSave();
  }
  function redo() {
    if (drawing || !redoStack.length) return;
    undoStack.push(snapshot());
    restore(redoStack.pop());
    syncButtons();
    scheduleSave();
  }

  // ---------- symmetry ----------
  function transforms() {
    const m = state.mirror;
    if (m === 'off') return [[0, false]];
    if (m === 'mirror') return [[0, false], [0, true]];
    if (m === 'four') return [0, 1, 2, 3].map((k) => [k, false]);
    return [0, 1, 2, 3].flatMap((k) => [[k, false], [k, true]]);
  }
  function tp(p, rot, flip) {
    let x = p.x - C;
    const y = p.y - C;
    if (flip) x = -x;
    let rx = x, ry = y;
    for (let i = 0; i < rot; i++) { const t = rx; rx = -ry; ry = t; }
    return { x: C + rx, y: C + ry };
  }

  // ---------- drawing ----------
  function lineWidth() { return state.size * 1.6; }
  function strokeStyle() {
    if (state.tool === 'eraser') return '#000';
    if (state.tool === 'rainbow') return `hsl(${Math.round(drawing ? drawing.hue : 0) % 360} 95% 60%)`;
    return state.color;
  }
  function prep() {
    ctx.lineCap = 'round';
    ctx.lineJoin = 'round';
    ctx.lineWidth = lineWidth();
    ctx.globalCompositeOperation = state.tool === 'eraser' ? 'destination-out' : 'source-over';
    ctx.strokeStyle = strokeStyle();
    ctx.fillStyle = ctx.strokeStyle;
  }
  function dot(p) {
    prep();
    for (const [rot, flip] of transforms()) {
      const q = tp(p, rot, flip);
      ctx.beginPath();
      ctx.arc(q.x, q.y, lineWidth() / 2, 0, Math.PI * 2);
      ctx.fill();
    }
  }
  function curve(a, c, b) {
    prep();
    for (const [rot, flip] of transforms()) {
      const qa = tp(a, rot, flip), qc = tp(c, rot, flip), qb = tp(b, rot, flip);
      ctx.beginPath();
      ctx.moveTo(qa.x, qa.y);
      ctx.quadraticCurveTo(qc.x, qc.y, qb.x, qb.y);
      ctx.stroke();
    }
  }
  const mid = (a, b) => ({ x: (a.x + b.x) / 2, y: (a.y + b.y) / 2 });

  function begin(p) {
    if (drawing) return;
    const before = snapshot();
    drawing = { before, last: p, mid: p, hue: (performance.now() / 12) % 360, moved: false };
    dot(p);
    if (!hasInk) setInk(true);
  }
  function move(p) {
    if (!drawing) return;
    const d = Math.hypot(p.x - drawing.last.x, p.y - drawing.last.y);
    if (d < 1.2) return;
    drawing.hue += d * 0.28;
    const m = mid(drawing.last, p);
    curve(drawing.mid, drawing.last, m);
    drawing.mid = m;
    drawing.last = p;
    drawing.moved = true;
  }
  function end() {
    if (!drawing) return;
    if (drawing.moved) curve(drawing.mid, drawing.last, drawing.last);
    pushUndo(drawing.before);
    drawing = null;
    scheduleSave();
  }

  function toPoint(e) {
    const r = canvas.getBoundingClientRect();
    return { x: (e.clientX - r.left) * (N / r.width), y: (e.clientY - r.top) * (N / r.height) };
  }
  canvas.addEventListener('pointerdown', (e) => {
    if (e.button !== undefined && e.button > 0) return;
    e.preventDefault();
    try { canvas.setPointerCapture(e.pointerId); } catch { /* ignore */ }
    begin(toPoint(e));
  });
  canvas.addEventListener('pointermove', (e) => {
    if (!drawing) return;
    e.preventDefault();
    const list = typeof e.getCoalescedEvents === 'function' ? e.getCoalescedEvents() : [];
    for (const ev of (list.length ? list : [e])) move(toPoint(ev));
  });
  for (const t of ['pointerup', 'pointercancel']) canvas.addEventListener(t, end);
  canvas.addEventListener('contextmenu', (e) => e.preventDefault());

  // ---------- persistence ----------
  function scheduleSave() {
    clearTimeout(saveTimer);
    saveTimer = setTimeout(saveArt, 350);
  }
  function saveArt() {
    if (!hasInk) { store.del(KEY_ART); return; }
    let ok = false;
    try { ok = store.set(KEY_ART, canvas.toDataURL('image/png')); } catch { ok = false; }
    if (!ok && !warned) { warned = true; toast('Could not keep this drawing in the browser. Use Save PNG.'); }
  }
  function saveSettings() {
    store.set(KEY_SET, JSON.stringify({ tool: state.tool, mirror: state.mirror, color: state.color, size: state.size, paper: state.paper, theme: state.theme }));
  }
  function loadSettings() {
    try {
      const s = JSON.parse(store.get(KEY_SET) || '{}');
      if (TOOLS.includes(s.tool)) state.tool = s.tool;
      if (MIRRORS.includes(s.mirror)) state.mirror = s.mirror;
      if (typeof s.color === 'string' && /^#[0-9a-f]{6}$/i.test(s.color)) state.color = s.color;
      if (Number.isFinite(s.size)) state.size = Math.max(2, Math.min(80, Math.round(s.size)));
      if (PAPERS[s.paper]) state.paper = s.paper;
      if (s.theme === 'light' || s.theme === 'dark') state.theme = s.theme;
    } catch { /* ignore */ }
  }
  function loadArt() {
    const url = store.get(KEY_ART);
    if (!url || !url.startsWith('data:image/png')) return;
    const img = new Image();
    img.onload = () => { ctx.drawImage(img, 0, 0, N, N); setInk(true); };
    img.src = url;
  }

  // ---------- UI ----------
  function press(group, attr, value) {
    for (const b of group.querySelectorAll('button')) b.setAttribute('aria-pressed', String(b.dataset[attr] === value));
  }
  function render() {
    press($('toolSeg'), 'tool', state.tool);
    press($('mirrorSeg'), 'mirror', state.mirror);
    press($('paperSeg'), 'paper', state.paper);
    paper.dataset.paper = state.paper;
    paper.dataset.mirror = state.mirror;
    $('size').value = state.size;
    $('sizeOut').textContent = state.size;
    const dot = $('dotPrev');
    const px = Math.max(3, Math.min(40, Math.round(state.size * 0.5)));
    dot.style.width = dot.style.height = px + 'px';
    dot.style.setProperty('--dot', state.tool === 'eraser' ? 'var(--muted)' : state.tool === 'rainbow' ? 'linear-gradient(135deg,#ff5f5f,#ffd23f,#5fe88f,#3fb4ff,#b05fff)' : state.color);
    dot.style.background = state.tool === 'eraser' ? 'var(--muted)' : state.tool === 'rainbow' ? 'conic-gradient(#ff5f5f,#ffd23f,#5fe88f,#3fb4ff,#b05fff,#ff5f5f)' : state.color;
    for (const b of $('swatches').querySelectorAll('.swatch[data-color]')) {
      b.setAttribute('aria-pressed', String(state.tool === 'brush' && b.dataset.color.toLowerCase() === state.color.toLowerCase()));
    }
    canvas.style.cursor = state.tool === 'eraser' ? 'cell' : 'crosshair';
  }
  function setTool(t) { state.tool = t; render(); saveSettings(); }
  function setMirror(m) { state.mirror = m; render(); saveSettings(); }
  function setSize(v) { state.size = Math.max(2, Math.min(80, Math.round(v))); render(); saveSettings(); }
  function setColor(c) { state.color = c; if (state.tool !== 'brush') state.tool = 'brush'; render(); saveSettings(); }

  function buildSwatches() {
    const wrap = $('swatches');
    for (const c of COLORS) {
      const b = document.createElement('button');
      b.type = 'button';
      b.className = 'swatch';
      b.dataset.color = c;
      b.style.setProperty('--c', c);
      b.setAttribute('aria-label', 'Color ' + c);
      b.setAttribute('aria-pressed', 'false');
      b.addEventListener('click', () => setColor(c));
      wrap.appendChild(b);
    }
    const custom = document.createElement('label');
    custom.className = 'swatch swatch--custom';
    custom.setAttribute('aria-label', 'Pick any color');
    custom.title = 'Pick any color';
    const input = document.createElement('input');
    input.type = 'color';
    input.value = state.color;
    input.addEventListener('input', () => setColor(input.value));
    custom.appendChild(input);
    wrap.appendChild(custom);
  }

  function applyTheme() {
    const t = state.theme || (matchMedia('(prefers-color-scheme: light)').matches ? 'light' : 'dark');
    document.documentElement.dataset.theme = t;
    const m = document.querySelector('meta[name="theme-color"]');
    if (m) m.content = t === 'light' ? '#eef2ff' : '#0c1033';
  }

  function savePng() {
    const out = document.createElement('canvas');
    out.width = N; out.height = N;
    const o = out.getContext('2d');
    o.fillStyle = PAPERS[state.paper];
    o.fillRect(0, 0, N, N);
    o.drawImage(canvas, 0, 0);
    const d = new Date();
    const p = (n) => String(n).padStart(2, '0');
    const name = `drawing-${d.getFullYear()}${p(d.getMonth() + 1)}${p(d.getDate())}-${p(d.getHours())}${p(d.getMinutes())}.png`;
    out.toBlob((blob) => {
      if (!blob) { toast('Could not save the picture'); return; }
      const url = URL.createObjectURL(blob);
      const a = document.createElement('a');
      a.href = url; a.download = name;
      document.body.appendChild(a); a.click(); a.remove();
      setTimeout(() => URL.revokeObjectURL(url), 4000);
      toast('Saved ' + name);
    }, 'image/png');
  }

  function clearAll() {
    if (!hasInk) { toast('Nothing to clear'); return; }
    pushUndo(snapshot());
    ctx.save();
    ctx.globalCompositeOperation = 'source-over';
    ctx.clearRect(0, 0, N, N);
    ctx.restore();
    setInk(false);
    scheduleSave();
    toast('Cleared. Undo brings it back.');
  }

  // ---------- wiring ----------
  $('toolSeg').addEventListener('click', (e) => { const b = e.target.closest('button'); if (b) setTool(b.dataset.tool); });
  $('mirrorSeg').addEventListener('click', (e) => { const b = e.target.closest('button'); if (b) setMirror(b.dataset.mirror); });
  $('paperSeg').addEventListener('click', (e) => { const b = e.target.closest('button'); if (b) { state.paper = b.dataset.paper; render(); saveSettings(); } });
  $('size').addEventListener('input', (e) => setSize(Number(e.target.value)));
  $('undo').addEventListener('click', undo);
  $('redo').addEventListener('click', redo);
  $('clear').addEventListener('click', clearAll);
  $('save').addEventListener('click', savePng);
  $('theme').addEventListener('click', () => {
    state.theme = document.documentElement.dataset.theme === 'light' ? 'dark' : 'light';
    applyTheme(); saveSettings();
  });

  document.addEventListener('keydown', (e) => {
    const tag = (e.target && e.target.tagName) || '';
    if (tag === 'TEXTAREA' || (tag === 'INPUT' && e.target.type !== 'range')) return;
    const k = e.key.toLowerCase();
    if ((e.ctrlKey || e.metaKey) && k === 'z') { e.preventDefault(); e.shiftKey ? redo() : undo(); return; }
    if ((e.ctrlKey || e.metaKey) && k === 'y') { e.preventDefault(); redo(); return; }
    if (e.ctrlKey || e.metaKey || e.altKey) return;
    if (k === 'b') setTool('brush');
    else if (k === 'r') setTool('rainbow');
    else if (k === 'e') setTool('eraser');
    else if (k === 'm') setMirror(MIRRORS[(MIRRORS.indexOf(state.mirror) + 1) % MIRRORS.length]);
    else if (e.key === '[') setSize(state.size - 4);
    else if (e.key === ']') setSize(state.size + 4);
  });

  loadSettings();
  buildSwatches();
  applyTheme();
  render();
  syncButtons();
  loadArt();

  // small hook used for automated checks
  window.__board = {
    N,
    get: () => ({ ...state, hasInk, undo: undoStack.length, redo: redoStack.length }),
    begin, move, end, undo, redo, clear: clearAll,
    pixel: (x, y) => Array.from(ctx.getImageData(x, y, 1, 1).data),
    inkCount: () => { const d = ctx.getImageData(0, 0, N, N).data; let n = 0; for (let i = 3; i < d.length; i += 4) if (d[i] > 16) n++; return n; },
    flush: () => { clearTimeout(saveTimer); saveArt(); },
  };
})();
