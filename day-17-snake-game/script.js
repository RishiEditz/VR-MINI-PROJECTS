(() => {
  'use strict';

  const SIZES = { small: 12, medium: 16, large: 22 };
  const SPEEDS = { chill: 150, normal: 110, fast: 75 };
  const DIRS = {
    up: { x: 0, y: -1 }, down: { x: 0, y: 1 }, left: { x: -1, y: 0 }, right: { x: 1, y: 0 },
  };
  const KEYS = {
    ArrowUp: 'up', ArrowDown: 'down', ArrowLeft: 'left', ArrowRight: 'right',
    w: 'up', s: 'down', a: 'left', d: 'right', W: 'up', S: 'down', A: 'left', D: 'right',
  };
  const BONUS_LIFE = 36; // ticks a gold fruit stays on the board
  const BONUS_EVERY = 5; // a gold fruit appears after this many normal fruits

  const $ = (id) => document.getElementById(id);
  const canvas = $('board');
  const ctx = canvas.getContext('2d');
  const stage = $('stage');
  const overlay = $('overlay');
  const toastEl = $('toast');
  const reduceMotion = window.matchMedia('(prefers-reduced-motion: reduce)').matches;

  // ---------- storage that never throws ----------
  const store = {
    get(k, d) { try { const v = localStorage.getItem(k); return v === null ? d : v; } catch { return d; } },
    set(k, v) { try { localStorage.setItem(k, v); } catch { /* storage blocked */ } },
  };

  const settings = {
    mode: store.get('snake.mode', 'walls'),
    speed: store.get('snake.speed', 'normal'),
    size: store.get('snake.size', 'medium'),
    sound: store.get('snake.sound', 'on') === 'on',
    theme: store.get('snake.theme', ''),
  };
  if (!['walls', 'wrap'].includes(settings.mode)) settings.mode = 'walls';
  if (!SPEEDS[settings.speed]) settings.speed = 'normal';
  if (!SIZES[settings.size]) settings.size = 'medium';

  // ---------- state ----------
  let N = SIZES[settings.size];
  let snake, dir, queue, food, bonus, score, eaten, state, tickMs, acc, last, particles, flash, rng;
  state = 'idle'; // idle | running | paused | over
  rng = Math.random;
  particles = [];
  flash = 0;

  const bestKey = () => `snake.best.${settings.mode}.${settings.speed}.${settings.size}`;
  const getBest = () => Number(store.get(bestKey(), '0')) || 0;

  function reset() {
    N = SIZES[settings.size];
    const mid = Math.floor(N / 2);
    snake = [{ x: mid, y: mid }, { x: mid - 1, y: mid }, { x: mid - 2, y: mid }];
    dir = 'right';
    queue = [];
    score = 0;
    eaten = 0;
    bonus = null;
    particles = [];
    tickMs = SPEEDS[settings.speed];
    acc = 0;
    food = null;
    food = freeCell();
    updateStats();
  }

  function freeCell() {
    const taken = new Set(snake.map((s) => s.x + ',' + s.y));
    if (food) taken.add(food.x + ',' + food.y);
    if (bonus) taken.add(bonus.x + ',' + bonus.y);
    const free = [];
    for (let y = 0; y < N; y++) for (let x = 0; x < N; x++) if (!taken.has(x + ',' + y)) free.push({ x, y });
    return free.length ? free[Math.floor(rng() * free.length)] : null;
  }

  const level = () => 1 + Math.floor(eaten / 4);
  function interval() {
    const base = SPEEDS[settings.speed];
    return Math.max(base * 0.55, base - (level() - 1) * 5);
  }

  // ---------- sound ----------
  let audio;
  function beep(freq, dur, type = 'square', vol = 0.05, slide = 0) {
    if (!settings.sound) return;
    try {
      audio = audio || new (window.AudioContext || window.webkitAudioContext)();
      if (audio.state === 'suspended') audio.resume();
      const o = audio.createOscillator();
      const g = audio.createGain();
      o.type = type;
      o.frequency.setValueAtTime(freq, audio.currentTime);
      if (slide) o.frequency.exponentialRampToValueAtTime(Math.max(40, freq + slide), audio.currentTime + dur);
      g.gain.setValueAtTime(vol, audio.currentTime);
      g.gain.exponentialRampToValueAtTime(0.0001, audio.currentTime + dur);
      o.connect(g).connect(audio.destination);
      o.start();
      o.stop(audio.currentTime + dur);
    } catch { /* audio unavailable */ }
  }

  // ---------- stats and messages ----------
  function bump(el) {
    const box = el.parentElement;
    box.classList.remove('pop');
    void box.offsetWidth;
    box.classList.add('pop');
  }

  function updateStats(popScore) {
    $('score').textContent = score;
    $('length').textContent = snake.length;
    $('level').textContent = level();
    $('best').textContent = Math.max(getBest(), score);
    if (popScore) bump($('score'));
  }

  let toastTimer;
  function toast(text) {
    toastEl.textContent = text;
    toastEl.classList.add('show');
    clearTimeout(toastTimer);
    toastTimer = setTimeout(() => toastEl.classList.remove('show'), 900);
  }

  function showOverlay(title, text, button) {
    $('ovTitle').textContent = title;
    $('ovText').textContent = text;
    $('play').textContent = button;
    overlay.classList.remove('is-hidden');
  }
  const hideOverlay = () => overlay.classList.add('is-hidden');

  // ---------- game flow ----------
  function start() {
    if (state === 'over' || state === 'idle') {
      if (state === 'over') reset();
    }
    state = 'running';
    last = performance.now();
    hideOverlay();
    $('pause').setAttribute('aria-label', 'Pause');
    say('Game started');
  }

  function pause() {
    if (state === 'running') {
      state = 'paused';
      showOverlay('Paused', 'Press space or tap resume to carry on.', 'Resume');
    } else if (state === 'paused') {
      start();
    }
  }

  function restart() {
    reset();
    state = 'idle';
    showOverlay('Ready?', 'Press an arrow key, swipe, or tap play.', 'Play');
  }

  function gameOver(won) {
    state = 'over';
    const best = getBest();
    const isNew = score > best;
    if (isNew) store.set(bestKey(), String(score));
    updateStats();
    if (!reduceMotion) { stage.classList.remove('shake'); void stage.offsetWidth; stage.classList.add('shake'); }
    flash = 1;
    beep(220, 0.45, 'sawtooth', 0.06, -150);
    const msg = won ? 'Board full! A perfect game.' : isNew && score > 0 ? `New best: ${score}!` : `Score ${score}. Best ${Math.max(best, score)}.`;
    setTimeout(() => showOverlay(won ? 'You win!' : 'Game over', msg, 'Play again'), reduceMotion ? 0 : 380);
    say(`${won ? 'You win' : 'Game over'}. ${msg}`);
  }

  function say(text) { $('live').textContent = text; }

  function setDir(name) {
    if (!DIRS[name]) return;
    const ref = queue.length ? queue[queue.length - 1] : dir;
    const a = DIRS[ref], b = DIRS[name];
    if (a.x + b.x === 0 && a.y + b.y === 0) return; // no reversing
    if (ref === name) return;
    if (queue.length < 2) queue.push(name);
  }

  function steer(name) {
    if (state === 'over') return;
    if (state === 'idle' || state === 'paused') {
      if (state === 'idle') {
        const a = DIRS[dir], b = DIRS[name];
        if (!(a.x + b.x === 0 && a.y + b.y === 0)) dir = name;
      }
      start();
      return;
    }
    setDir(name);
  }

  function step() {
    if (queue.length) dir = queue.shift();
    const d = DIRS[dir];
    const head = snake[0];
    let nx = head.x + d.x, ny = head.y + d.y;
    if (settings.mode === 'wrap') {
      nx = (nx + N) % N; ny = (ny + N) % N;
    } else if (nx < 0 || ny < 0 || nx >= N || ny >= N) {
      return gameOver(false);
    }
    const ate = food && nx === food.x && ny === food.y;
    const gotBonus = bonus && nx === bonus.x && ny === bonus.y;
    // the tail moves away this tick unless we grow, so it is safe to step on it
    const body = ate || gotBonus ? snake : snake.slice(0, -1);
    if (body.some((s) => s.x === nx && s.y === ny)) return gameOver(false);
    snake.unshift({ x: nx, y: ny });
    if (ate || gotBonus) {
      if (ate) {
        score += 1; eaten += 1; food = null;
        burst(nx, ny, '#ff6b3d');
        beep(660, 0.09, 'square', 0.05, 220);
        if (eaten % BONUS_EVERY === 0 && !bonus) bonus = { ...freeCell(), life: BONUS_LIFE };
        food = freeCell();
      } else {
        score += 5; bonus = null;
        burst(nx, ny, '#ffb02e', 18);
        beep(880, 0.2, 'triangle', 0.07, 440);
        toast('+5 gold fruit');
      }
      updateStats(true);
      if (!food) return gameOver(true);
    } else {
      snake.pop();
    }
    if (bonus) {
      bonus.life -= 1;
      if (bonus.life <= 0) bonus = null;
    }
  }

  function burst(cx, cy, color, n = 10) {
    if (reduceMotion) return;
    for (let i = 0; i < n; i++) {
      const a = Math.random() * Math.PI * 2;
      const sp = 0.04 + Math.random() * 0.12;
      particles.push({ x: cx + 0.5, y: cy + 0.5, vx: Math.cos(a) * sp, vy: Math.sin(a) * sp, life: 1, color });
    }
  }

  // ---------- drawing ----------
  let colors = {};
  function readColors() {
    const cs = getComputedStyle(document.documentElement);
    colors = {
      a: cs.getPropertyValue('--board-a').trim(), b: cs.getPropertyValue('--board-b').trim(),
      snake: cs.getPropertyValue('--snake').trim(), accent: cs.getPropertyValue('--accent').trim(),
      gold: cs.getPropertyValue('--accent-2').trim(), line: cs.getPropertyValue('--line').trim(),
    };
  }

  let cell = 20;
  function resize() {
    const r = stage.getBoundingClientRect();
    const dpr = Math.min(window.devicePixelRatio || 1, 3);
    const px = Math.max(1, Math.round(r.width * dpr));
    if (canvas.width !== px) { canvas.width = px; canvas.height = px; }
    cell = px / N;
  }

  function roundRect(x, y, w, h, r) {
    ctx.beginPath();
    ctx.moveTo(x + r, y);
    ctx.arcTo(x + w, y, x + w, y + h, r);
    ctx.arcTo(x + w, y + h, x, y + h, r);
    ctx.arcTo(x, y + h, x, y, r);
    ctx.arcTo(x, y, x + w, y, r);
    ctx.closePath();
  }

  function draw(now) {
    resize();
    const c = cell;
    ctx.clearRect(0, 0, canvas.width, canvas.height);
    for (let y = 0; y < N; y++) {
      for (let x = 0; x < N; x++) {
        ctx.fillStyle = (x + y) % 2 ? colors.b : colors.a;
        ctx.fillRect(x * c, y * c, c + 1, c + 1);
      }
    }
    if (settings.mode === 'walls') {
      ctx.strokeStyle = colors.accent;
      ctx.lineWidth = Math.max(2, c * 0.14);
      ctx.strokeRect(ctx.lineWidth / 2, ctx.lineWidth / 2, canvas.width - ctx.lineWidth, canvas.height - ctx.lineWidth);
    }
    // fruit
    if (food) drawFruit(food.x, food.y, colors.accent, now, false);
    if (bonus) {
      const blink = bonus.life < 10 && Math.floor(now / 140) % 2 === 0;
      if (!blink) drawFruit(bonus.x, bonus.y, colors.gold, now, true);
      // timer ring
      ctx.strokeStyle = colors.gold;
      ctx.lineWidth = Math.max(2, c * 0.1);
      ctx.beginPath();
      ctx.arc((bonus.x + 0.5) * c, (bonus.y + 0.5) * c, c * 0.62, -Math.PI / 2, -Math.PI / 2 + Math.PI * 2 * (bonus.life / BONUS_LIFE));
      ctx.stroke();
    }
    // snake, tail to head so the head sits on top
    const n = snake.length;
    for (let i = n - 1; i >= 0; i--) {
      const s = snake[i];
      const pad = c * (i === 0 ? 0.06 : 0.1);
      ctx.globalAlpha = 1;
      ctx.fillStyle = colors.snake;
      roundRect(s.x * c + pad, s.y * c + pad, c - pad * 2, c - pad * 2, c * 0.3);
      ctx.fill();
      // bridge the gap to the next segment so the body reads as one piece
      const nx = snake[i - 1];
      if (nx && Math.abs(nx.x - s.x) + Math.abs(nx.y - s.y) === 1) {
        const bx = Math.min(nx.x, s.x) * c + pad, by = Math.min(nx.y, s.y) * c + pad;
        const horiz = nx.y === s.y;
        ctx.fillRect(horiz ? bx + c * 0.5 : bx, horiz ? by : by + c * 0.5, horiz ? c : c - pad * 2, horiz ? c - pad * 2 : c);
      }
    }
    ctx.globalAlpha = 1;
    drawEyes();
    // particles
    for (const p of particles) {
      ctx.globalAlpha = Math.max(0, p.life);
      ctx.fillStyle = p.color;
      ctx.beginPath();
      ctx.arc(p.x * c, p.y * c, c * 0.12 * p.life + 1, 0, Math.PI * 2);
      ctx.fill();
    }
    ctx.globalAlpha = 1;
    if (flash > 0) {
      ctx.fillStyle = `rgba(255, 70, 40, ${flash * 0.35})`;
      ctx.fillRect(0, 0, canvas.width, canvas.height);
    }
  }

  function drawFruit(x, y, color, now, star) {
    const c = cell;
    const cx = (x + 0.5) * c, cy = (y + 0.5) * c;
    const pulse = reduceMotion ? 1 : 1 + 0.08 * Math.sin(now / 160);
    ctx.save();
    ctx.translate(cx, cy);
    ctx.scale(pulse, pulse);
    ctx.fillStyle = color;
    ctx.shadowColor = color;
    ctx.shadowBlur = c * 0.5;
    ctx.beginPath();
    if (star) {
      for (let i = 0; i < 10; i++) {
        const r = i % 2 ? c * 0.22 : c * 0.46;
        const a = -Math.PI / 2 + (i * Math.PI) / 5;
        ctx.lineTo(Math.cos(a) * r, Math.sin(a) * r);
      }
      ctx.closePath();
    } else {
      ctx.arc(0, c * 0.03, c * 0.36, 0, Math.PI * 2);
    }
    ctx.fill();
    ctx.shadowBlur = 0;
    if (!star) {
      ctx.fillStyle = colors.snake;
      ctx.beginPath();
      ctx.ellipse(c * 0.12, -c * 0.34, c * 0.16, c * 0.08, -0.6, 0, Math.PI * 2);
      ctx.fill();
      ctx.fillStyle = 'rgba(255,255,255,0.45)';
      ctx.beginPath();
      ctx.arc(-c * 0.12, -c * 0.08, c * 0.08, 0, Math.PI * 2);
      ctx.fill();
    }
    ctx.restore();
  }

  function drawEyes() {
    const c = cell, h = snake[0];
    const d = DIRS[queue.length ? dir : dir];
    const cx = (h.x + 0.5) * c, cy = (h.y + 0.5) * c;
    const px = -d.y, py = d.x; // perpendicular
    ctx.fillStyle = '#12060a';
    for (const side of [-1, 1]) {
      const ex = cx + d.x * c * 0.16 + px * side * c * 0.2;
      const ey = cy + d.y * c * 0.16 + py * side * c * 0.2;
      ctx.beginPath();
      ctx.arc(ex, ey, c * 0.12, 0, Math.PI * 2);
      ctx.fill();
      ctx.fillStyle = '#fff';
      ctx.beginPath();
      ctx.arc(ex + d.x * c * 0.03, ey + d.y * c * 0.03, c * 0.045, 0, Math.PI * 2);
      ctx.fill();
      ctx.fillStyle = '#12060a';
    }
  }

  // ---------- loop ----------
  let manual = false; // test hook: lets a script step the game by hand
  function frame(now) {
    const dt = Math.min(64, now - (frame.prev || now));
    frame.prev = now;
    if (state === 'running' && !manual) {
      acc += dt;
      const ms = interval();
      let guard = 0;
      while (acc >= ms && state === 'running' && guard++ < 4) { acc -= ms; step(); }
    }
    for (const p of particles) { p.x += p.vx * dt / 16; p.y += p.vy * dt / 16; p.life -= dt / 520; }
    particles = particles.filter((p) => p.life > 0);
    if (flash > 0) flash = Math.max(0, flash - dt / 500);
    draw(now);
    requestAnimationFrame(frame);
  }

  // ---------- input ----------
  document.addEventListener('keydown', (e) => {
    if (e.metaKey || e.ctrlKey || e.altKey) return;
    const dirName = KEYS[e.key];
    if (dirName) { e.preventDefault(); steer(dirName); return; }
    if (e.key === ' ' || e.key === 'p' || e.key === 'P') {
      if (e.target instanceof HTMLButtonElement && e.key === ' ') return; // let the button handle it
      e.preventDefault();
      if (state === 'idle' || state === 'over') start(); else pause();
    } else if (e.key === 'r' || e.key === 'R') {
      restart();
    }
  });

  let touch = null;
  stage.addEventListener('touchstart', (e) => {
    if (e.target.closest('button')) return;
    const t = e.changedTouches[0];
    touch = { x: t.clientX, y: t.clientY };
  }, { passive: true });
  stage.addEventListener('touchmove', (e) => {
    if (!touch) return;
    const t = e.changedTouches[0];
    const dx = t.clientX - touch.x, dy = t.clientY - touch.y;
    if (Math.max(Math.abs(dx), Math.abs(dy)) > 22) {
      steer(Math.abs(dx) > Math.abs(dy) ? (dx > 0 ? 'right' : 'left') : (dy > 0 ? 'down' : 'up'));
      touch = { x: t.clientX, y: t.clientY };
    }
  }, { passive: true });
  stage.addEventListener('touchend', () => { touch = null; }, { passive: true });

  document.querySelectorAll('.pad [data-dir]').forEach((b) => {
    b.addEventListener('pointerdown', (e) => { e.preventDefault(); steer(b.dataset.dir); });
  });
  $('pause').addEventListener('click', () => { if (state === 'idle' || state === 'over') start(); else pause(); });
  $('play').addEventListener('click', () => { if (state === 'paused') pause(); else start(); });
  document.addEventListener('visibilitychange', () => { if (document.hidden && state === 'running') pause(); });

  // ---------- options ----------
  function syncSegs() {
    document.querySelectorAll('#modeSeg button').forEach((b) => b.classList.toggle('is-on', b.dataset.mode === settings.mode));
    document.querySelectorAll('#speedSeg button').forEach((b) => b.classList.toggle('is-on', b.dataset.speed === settings.speed));
    document.querySelectorAll('#sizeSeg button').forEach((b) => b.classList.toggle('is-on', b.dataset.size === settings.size));
    document.querySelectorAll('.seg button').forEach((b) => b.setAttribute('aria-pressed', String(b.classList.contains('is-on'))));
  }
  function pick(key, value, storeKey) {
    if (settings[key] === value) return;
    settings[key] = value;
    store.set(storeKey, value);
    syncSegs();
    restart();
    blurSeg();
  }
  function blurSeg() { if (document.activeElement && document.activeElement.closest('.seg')) document.activeElement.blur(); }
  document.querySelectorAll('#modeSeg button').forEach((b) => b.addEventListener('click', () => pick('mode', b.dataset.mode, 'snake.mode')));
  document.querySelectorAll('#speedSeg button').forEach((b) => b.addEventListener('click', () => pick('speed', b.dataset.speed, 'snake.speed')));
  document.querySelectorAll('#sizeSeg button').forEach((b) => b.addEventListener('click', () => pick('size', b.dataset.size, 'snake.size')));

  function applySound() {
    const on = settings.sound;
    $('sound').setAttribute('aria-pressed', String(on));
    $('sound').setAttribute('aria-label', on ? 'Sound on' : 'Sound off');
  }
  $('sound').addEventListener('click', () => {
    settings.sound = !settings.sound;
    store.set('snake.sound', settings.sound ? 'on' : 'off');
    applySound();
    beep(520, 0.08);
  });

  function applyTheme() {
    const t = settings.theme || (window.matchMedia('(prefers-color-scheme: light)').matches ? 'light' : 'dark');
    document.documentElement.setAttribute('data-theme', t);
    const meta = document.querySelector('meta[name="theme-color"]');
    if (meta) meta.setAttribute('content', t === 'light' ? '#fff3e6' : '#1a0a0e');
    readColors();
  }
  $('theme').addEventListener('click', () => {
    const cur = document.documentElement.getAttribute('data-theme');
    settings.theme = cur === 'light' ? 'dark' : 'light';
    store.set('snake.theme', settings.theme);
    applyTheme();
  });

  // ---------- boot ----------
  applyTheme();
  applySound();
  syncSegs();
  reset();
  showOverlay('Ready?', 'Press an arrow key, swipe, or tap play.', 'Play');
  requestAnimationFrame(frame);

  // small hook for automated tests and screen recordings
  window.__snake = {
    get: () => ({ body: snake.map((p) => [p.x, p.y]), state, score, eaten, length: snake.length, dir, food, bonus, head: snake[0], N, mode: settings.mode, level: level() }),
    set(opts) {
      if (opts.snake) snake = opts.snake.map((s) => ({ x: s[0], y: s[1] }));
      if (opts.dir) { dir = opts.dir; queue = []; }
      if (opts.food) food = { x: opts.food[0], y: opts.food[1] };
      if ('bonus' in opts) bonus = opts.bonus ? { x: opts.bonus[0], y: opts.bonus[1], life: opts.life || BONUS_LIFE } : null;
      if ('score' in opts) score = opts.score;
      if ('eaten' in opts) eaten = opts.eaten;
      updateStats();
    },
    step, start, pause, restart,
    manual(v) { manual = !!v; },
    seed(n) { let s = n >>> 0; rng = () => { s = (s * 1664525 + 1013904223) >>> 0; return s / 4294967296; }; },
    store,
  };
})();
