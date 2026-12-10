(() => {
  'use strict';

  const KEY = 'lights-out.v1';
  const $ = (id) => document.getElementById(id);
  const boardEl = $('board');
  const movesEl = $('moves');
  const litEl = $('lit');
  const statusEl = $('status');
  const bestEl = $('best');
  const overlay = $('overlay');
  const undoBtn = $('undo');
  const hintBtn = $('hint');
  const segBtns = Array.from(document.querySelectorAll('.seg__btn'));

  let n = 5;
  let cells = [];          // button elements
  let lights = [];         // 0 or 1 per cell
  let history = [];        // indexes pressed
  let hinted = -1;
  let par = 0;
  let solved = false;
  let focusIdx = 0;
  let best = {};

  try {
    const saved = JSON.parse(localStorage.getItem(KEY) || '{}');
    if (saved && typeof saved === 'object') {
      best = saved.best || {};
      if ([3, 4, 5].includes(saved.size)) n = saved.size;
    }
  } catch (e) { best = {}; }

  function save() {
    try { localStorage.setItem(KEY, JSON.stringify({ best, size: n })); } catch (e) { /* ignore */ }
  }

  function neighbours(i) {
    const r = Math.floor(i / n), c = i % n;
    const out = [i];
    if (r > 0) out.push(i - n);
    if (r < n - 1) out.push(i + n);
    if (c > 0) out.push(i - 1);
    if (c < n - 1) out.push(i + 1);
    return out;
  }

  function press(i) {
    for (const j of neighbours(i)) lights[j] ^= 1;
  }

  // Solve A x = lights over GF(2). Returns the lightest list of presses.
  function solveBest(state) {
    const N = n * n;
    const rows = [];
    for (let r = 0; r < N; r++) {
      const row = new Array(N + 1).fill(0);
      for (const j of neighbours(r)) row[j] = 1;
      row[N] = state[r];
      rows.push(row);
    }
    const pivotOf = new Array(N).fill(-1);
    let rank = 0;
    for (let col = 0; col < N && rank < N; col++) {
      let p = -1;
      for (let r = rank; r < N; r++) if (rows[r][col]) { p = r; break; }
      if (p < 0) continue;
      [rows[rank], rows[p]] = [rows[p], rows[rank]];
      for (let r = 0; r < N; r++) {
        if (r !== rank && rows[r][col]) for (let k = col; k <= N; k++) rows[r][k] ^= rows[rank][k];
      }
      pivotOf[col] = rank;
      rank++;
    }
    for (let r = rank; r < N; r++) if (rows[r][N]) return null;
    const free = [];
    for (let c = 0; c < N; c++) if (pivotOf[c] < 0) free.push(c);
    let bestSol = null;
    for (let mask = 0; mask < (1 << free.length); mask++) {
      const x = new Array(N).fill(0);
      free.forEach((c, k) => { x[c] = (mask >> k) & 1; });
      for (let c = 0; c < N; c++) {
        if (pivotOf[c] < 0) continue;
        const row = rows[pivotOf[c]];
        let v = row[N];
        for (const f of free) v ^= row[f] & x[f];
        x[c] = v;
      }
      const w = x.reduce((a, b) => a + b, 0);
      if (!bestSol || w < bestSol.w) bestSol = { x, w };
    }
    return bestSol;
  }

  function buildBoard() {
    boardEl.style.setProperty('--n', n);
    boardEl.innerHTML = '';
    cells = [];
    for (let i = 0; i < n * n; i++) {
      const b = document.createElement('button');
      b.type = 'button';
      b.className = 'cell';
      b.setAttribute('role', 'gridcell');
      b.dataset.i = i;
      b.tabIndex = i === 0 ? 0 : -1;
      boardEl.appendChild(b);
      cells.push(b);
    }
  }

  function render() {
    let lit = 0;
    cells.forEach((b, i) => {
      const on = lights[i] === 1;
      if (on) lit++;
      b.classList.toggle('on', on);
      b.classList.toggle('hint', i === hinted);
      b.setAttribute('aria-label', `Row ${Math.floor(i / n) + 1}, column ${(i % n) + 1}, ${on ? 'on' : 'off'}`);
      b.tabIndex = i === focusIdx ? 0 : -1;
    });
    movesEl.textContent = history.length;
    litEl.textContent = lit;
    undoBtn.disabled = history.length === 0 || solved;
    hintBtn.disabled = solved;
    const b = best[n];
    bestEl.textContent = b ? `Best on ${n} × ${n}: ${b} moves` : `Best on ${n} × ${n}: none yet`;
    segBtns.forEach((s) => s.setAttribute('aria-checked', String(Number(s.dataset.size) === n)));
  }

  function newPuzzle() {
    do {
      lights = new Array(n * n).fill(0);
      const count = n * n + Math.floor(Math.random() * n * 2);
      for (let k = 0; k < count; k++) press(Math.floor(Math.random() * n * n));
    } while (lights.reduce((a, b) => a + b, 0) < 4);
    history = [];
    hinted = -1;
    solved = false;
    overlay.hidden = true;
    par = solveBest(lights).w;
    statusEl.textContent = `Turn every light off. Par is ${par} moves.`;
    render();
  }

  function tap(i) {
    if (solved) return;
    focusIdx = i;
    press(i);
    history.push(i);
    hinted = -1;
    if (lights.every((v) => v === 0)) return win();
    statusEl.textContent = 'Keep going.';
    render();
  }

  function win() {
    solved = true;
    const moves = history.length;
    const prev = best[n];
    const record = !prev || moves < prev;
    if (record) { best[n] = moves; save(); }
    render();
    const parNote = moves <= par ? 'That is par or better.' : `Par was ${par}.`;
    statusEl.textContent = `Lights out in ${moves} moves.`;
    $('ov-title').textContent = record ? 'New best!' : 'Lights out!';
    $('ov-text').textContent = `${moves} moves. ${parNote}`;
    overlay.hidden = false;
    $('ov-main').focus();
  }

  function undo() {
    if (!history.length || solved) return;
    press(history.pop());
    hinted = -1;
    statusEl.textContent = 'Undone.';
    render();
  }

  function hint() {
    if (solved) return;
    const sol = solveBest(lights);
    const i = sol.x.indexOf(1);
    if (i < 0) return;
    hinted = i;
    focusIdx = i;
    statusEl.textContent = `Try row ${Math.floor(i / n) + 1}, column ${(i % n) + 1}. ${sol.w} moves left at best.`;
    render();
  }

  function setSize(s) {
    if (s === n) return;
    n = s;
    focusIdx = 0;
    buildBoard();
    save();
    newPuzzle();
  }

  boardEl.addEventListener('click', (e) => {
    const b = e.target.closest('.cell');
    if (b) tap(Number(b.dataset.i));
  });

  boardEl.addEventListener('keydown', (e) => {
    const b = e.target.closest('.cell');
    if (!b) return;
    const i = Number(b.dataset.i);
    const r = Math.floor(i / n), c = i % n;
    let j = -1;
    if (e.key === 'ArrowLeft' && c > 0) j = i - 1;
    else if (e.key === 'ArrowRight' && c < n - 1) j = i + 1;
    else if (e.key === 'ArrowUp' && r > 0) j = i - n;
    else if (e.key === 'ArrowDown' && r < n - 1) j = i + n;
    else if (!e.key.startsWith('Arrow')) return;
    e.preventDefault();
    if (j >= 0) { focusIdx = j; render(); cells[j].focus(); }
  });

  segBtns.forEach((s) => s.addEventListener('click', () => setSize(Number(s.dataset.size))));
  undoBtn.addEventListener('click', undo);
  hintBtn.addEventListener('click', hint);
  $('new').addEventListener('click', newPuzzle);
  $('ov-main').addEventListener('click', newPuzzle);

  buildBoard();
  newPuzzle();
})();
