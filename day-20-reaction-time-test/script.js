(() => {
  'use strict';

  const ROUNDS = 5;
  const KEY = 'rt-test-v1';
  const THEME_KEY = 'rt-theme';

  const $ = (id) => document.getElementById(id);
  const stage = $('stage'), big = $('big'), small = $('small'), icon = $('icon');
  const roundsEl = $('rounds'), live = $('live');

  // state: idle | wait | go | early | result
  let state = 'idle';
  let timer = null;
  let goAt = 0;
  let times = [];
  let misses = [];

  // ---------- storage ----------
  function load() {
    try {
      const d = JSON.parse(localStorage.getItem(KEY));
      if (d && Array.isArray(d.runs)) return { runs: d.runs.filter((r) => r && Number.isFinite(r.avg)).slice(-20) };
    } catch (e) { /* blocked or corrupt */ }
    return { runs: [] };
  }
  let data = load();
  function save() {
    try { localStorage.setItem(KEY, JSON.stringify(data)); } catch (e) { /* ignore */ }
  }

  // ---------- helpers ----------
  const announce = (t) => { live.textContent = t; };
  const mean = (a) => Math.round(a.reduce((s, x) => s + x, 0) / a.length);

  function gradeFor(ms) {
    if (ms < 190) return ['Lightning', 'Faster than most people ever get. Are you a gamer?'];
    if (ms < 230) return ['Quick', 'Sharp reflexes, well above the usual range.'];
    if (ms < 280) return ['Average', 'A typical human reaction. Try again to beat it.'];
    if (ms < 350) return ['Relaxed', 'A little slow today. Take a breath and go again.'];
    return ['Sleepy', 'Wake up and try again, you can do better.'];
  }

  function setStage(cls, ic, b, s) {
    stage.className = 'stage ' + cls;
    icon.textContent = ic;
    big.textContent = b;
    small.textContent = s;
  }

  function drawRounds() {
    roundsEl.textContent = '';
    for (let i = 0; i < ROUNDS; i++) {
      const d = document.createElement('span');
      d.className = 'dot';
      if (i < times.length) {
        const miss = misses[i];
        d.classList.add(miss ? 'is-miss' : 'is-done');
        d.textContent = miss ? '!' : String(times[i]);
        d.style.fontSize = miss ? '' : '0.66rem';
      } else if (i === times.length && state !== 'idle' && state !== 'result') {
        d.classList.add('is-now');
        d.textContent = String(i + 1);
      } else {
        d.textContent = String(i + 1);
      }
      roundsEl.appendChild(d);
    }
  }

  // ---------- game flow ----------
  function startRound() {
    clearTimeout(timer);
    state = 'wait';
    drawRounds();
    setStage('is-wait', '⏳', 'Wait for green...', 'Round ' + (times.length + 1) + ' of ' + ROUNDS + '. Do not tap yet.');
    announce('Wait for green');
    const delay = 1200 + Math.random() * 2800;
    timer = setTimeout(() => {
      state = 'go';
      goAt = performance.now();
      setStage('is-go', '⚡', 'TAP NOW!', '');
      announce('Tap now');
    }, delay);
  }

  function finishRound(ms) {
    times.push(ms);
    misses.push(false);
    if (times.length >= ROUNDS) return finishRun();
    state = 'result';
    drawRounds();
    setStage('is-result', '✔', ms + ' ms', 'Tap to continue. Round ' + (times.length + 1) + ' is next.');
    announce(ms + ' milliseconds');
  }

  function tooSoon() {
    clearTimeout(timer);
    state = 'early';
    setStage('is-early', '⚠', 'Too soon!', 'You tapped before green. Tap to retry this round.');
    announce('Too soon');
    const dots = roundsEl.querySelector('.is-now');
    if (dots) dots.classList.add('is-miss');
  }

  function finishRun() {
    state = 'result';
    const avg = mean(times);
    const bestRound = Math.min(...times);
    const prevBest = bestEver();
    const record = prevBest === null || avg < prevBest;
    data.runs.push({ avg, best: bestRound, at: Date.now() });
    data.runs = data.runs.slice(-20);
    save();
    drawRounds();
    setStage('is-result', record ? '🏆' : '✔', avg + ' ms', (record ? 'New personal best! ' : '') + 'Average of 5. Tap to play again.');
    const [g, txt] = gradeFor(avg);
    $('grade').textContent = g + ' · ' + avg + ' ms';
    $('gradeText').textContent = txt;
    $('verdict').hidden = false;
    $('verdict').classList.toggle('is-record', record);
    announce('Run finished. Average ' + avg + ' milliseconds');
    times = []; misses = [];
    renderStats();
  }

  function press() {
    if (state === 'idle' || state === 'result' || state === 'early') {
      if (times.length === 0) $('verdict').hidden = true;
      return startRound();
    }
    if (state === 'wait') return tooSoon();
    if (state === 'go') {
      finishRound(Math.max(1, Math.round(performance.now() - goAt)));
    }
  }

  // ---------- stats and history ----------
  function bestEver() {
    return data.runs.length ? Math.min(...data.runs.map((r) => r.best)) : null;
  }

  function renderStats() {
    const runs = data.runs;
    $('runs').textContent = String(runs.length);
    $('avg').textContent = runs.length ? mean(runs.map((r) => r.avg)) + ' ms' : '--';
    const b = bestEver();
    $('best').textContent = b === null ? '--' : b + ' ms';
    $('logEmpty').hidden = runs.length > 0;
    const log = $('log');
    log.textContent = '';
    runs.slice().reverse().forEach((r) => {
      const li = document.createElement('li');
      const a = document.createElement('span');
      a.textContent = r.avg + ' ms average';
      const c = document.createElement('span');
      c.textContent = 'best ' + r.best;
      li.append(a, c);
      log.appendChild(li);
    });
    drawSpark();
  }

  function drawSpark() {
    const svg = $('spark');
    svg.textContent = '';
    const runs = data.runs;
    if (runs.length < 2) return;
    const NS = 'http://www.w3.org/2000/svg';
    const vals = runs.map((r) => r.avg);
    const lo = Math.min(...vals), hi = Math.max(...vals);
    const span = Math.max(1, hi - lo);
    const pts = vals.map((v, i) => {
      const x = 8 + (i / (vals.length - 1)) * 284;
      const y = 8 + ((v - lo) / span) * 62; // lower time = higher on screen
      return [x, y];
    });
    const line = document.createElementNS(NS, 'polyline');
    line.setAttribute('points', pts.map((p) => p.join(',')).join(' '));
    svg.appendChild(line);
    const last = pts[pts.length - 1];
    const dot = document.createElementNS(NS, 'circle');
    dot.setAttribute('cx', last[0]); dot.setAttribute('cy', last[1]); dot.setAttribute('r', 4.5);
    svg.appendChild(dot);
  }

  // ---------- input ----------
  stage.addEventListener('pointerdown', (e) => { e.preventDefault(); press(); });
  stage.addEventListener('keydown', (e) => {
    if (e.key === ' ' || e.key === 'Enter') { e.preventDefault(); if (!e.repeat) press(); }
  });
  stage.addEventListener('click', (e) => { if (e.detail === 0) press(); });

  $('clear').addEventListener('click', () => {
    data = { runs: [] };
    save();
    $('verdict').hidden = true;
    renderStats();
  });

  // ---------- theme ----------
  function applyTheme(t) { document.documentElement.dataset.theme = t; }
  let theme = null;
  try { theme = localStorage.getItem(THEME_KEY); } catch (e) { /* ignore */ }
  if (!theme) theme = window.matchMedia && matchMedia('(prefers-color-scheme: light)').matches ? 'light' : 'dark';
  applyTheme(theme);
  $('theme').addEventListener('click', () => {
    theme = document.documentElement.dataset.theme === 'light' ? 'dark' : 'light';
    applyTheme(theme);
    try { localStorage.setItem(THEME_KEY, theme); } catch (e) { /* ignore */ }
  });

  // test hook for the demo recording (no effect for visitors)
  window.__rt = {
    seed(runs) { data = { runs }; save(); renderStats(); },
    force(ms) { goAt = performance.now() - ms; },
    get state() { return state; },
  };

  renderStats();
  drawRounds();
})();
