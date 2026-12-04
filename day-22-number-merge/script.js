(() => {
  'use strict';

  const SIZE = 4;
  const SAVE_KEY = 'numberMerge.state.v1';
  const BEST_KEY = 'numberMerge.best.v1';

  const $ = (id) => document.getElementById(id);
  const boardEl = $('board');
  const cellsEl = $('cells');
  const tilesEl = $('tiles');
  const scoreEl = $('score');
  const bestEl = $('best');
  const undoBtn = $('undo');
  const overlay = $('overlay');
  const ovTitle = $('ov-title');
  const ovText = $('ov-text');
  const ovMain = $('ov-main');
  const ovKeep = $('ov-keep');

  // ---------- Pure game logic ----------
  // A board is an array of 16 numbers (0 = empty), row by row.

  const emptyBoard = () => new Array(SIZE * SIZE).fill(0);

  // Slide and merge one line toward index 0. Returns the new line, points and
  // where each source tile ended up so the view can animate it.
  function slideLine(line) {
    const items = [];
    line.forEach((v, i) => { if (v) items.push({ v, from: i }); });
    const out = [];
    const moves = [];
    let points = 0;
    for (let i = 0; i < items.length; i++) {
      const cur = items[i];
      const next = items[i + 1];
      if (next && next.v === cur.v) {
        const v = cur.v * 2;
        points += v;
        moves.push({ from: cur.from, to: out.length, merged: true });
        moves.push({ from: next.from, to: out.length, merged: true });
        out.push(v);
        i++;
      } else {
        moves.push({ from: cur.from, to: out.length, merged: false });
        out.push(cur.v);
      }
    }
    while (out.length < SIZE) out.push(0);
    return { line: out, points, moves };
  }

  // Index of the cell at position k along line n for a direction.
  function lineIndex(dir, n, k) {
    switch (dir) {
      case 'left':  return n * SIZE + k;
      case 'right': return n * SIZE + (SIZE - 1 - k);
      case 'up':    return k * SIZE + n;
      default:      return (SIZE - 1 - k) * SIZE + n;
    }
  }

  function slide(board, dir) {
    const next = emptyBoard();
    let points = 0;
    let moved = false;
    const moves = [];
    for (let n = 0; n < SIZE; n++) {
      const line = [];
      for (let k = 0; k < SIZE; k++) line.push(board[lineIndex(dir, n, k)]);
      const res = slideLine(line);
      points += res.points;
      for (let k = 0; k < SIZE; k++) next[lineIndex(dir, n, k)] = res.line[k];
      res.moves.forEach((m) => {
        const from = lineIndex(dir, n, m.from);
        const to = lineIndex(dir, n, m.to);
        if (from !== to) moved = true;
        moves.push({ from, to, merged: m.merged, value: board[from] });
      });
    }
    if (!moved) moved = next.some((v, i) => v !== board[i]);
    return { board: next, points, moved, moves };
  }

  function canMove(board) {
    if (board.includes(0)) return true;
    for (let r = 0; r < SIZE; r++) {
      for (let c = 0; c < SIZE; c++) {
        const v = board[r * SIZE + c];
        if (c + 1 < SIZE && board[r * SIZE + c + 1] === v) return true;
        if (r + 1 < SIZE && board[(r + 1) * SIZE + c] === v) return true;
      }
    }
    return false;
  }

  function addRandom(board, rng = Math.random) {
    const free = [];
    board.forEach((v, i) => { if (!v) free.push(i); });
    if (!free.length) return -1;
    const at = free[Math.floor(rng() * free.length)];
    board[at] = rng() < 0.9 ? 2 : 4;
    return at;
  }

  // ---------- State ----------
  let state = { board: emptyBoard(), score: 0, won: false, keepGoing: false, over: false };
  let history = [];
  let best = 0;
  let tiles = new Map(); // id -> { el, idx, value }
  let nextId = 1;
  let cellTiles = new Array(SIZE * SIZE).fill(null); // id per cell
  let busy = false;

  const clone = (s) => ({ board: s.board.slice(), score: s.score, won: s.won, keepGoing: s.keepGoing, over: s.over });

  function load(key, fallback) {
    try {
      const raw = localStorage.getItem(key);
      return raw ? JSON.parse(raw) : fallback;
    } catch (e) { return fallback; }
  }
  function save(key, value) {
    try { localStorage.setItem(key, JSON.stringify(value)); } catch (e) { /* storage unavailable */ }
  }

  function validState(s) {
    return s && Array.isArray(s.board) && s.board.length === 16 &&
      s.board.every((v) => Number.isInteger(v) && v >= 0 && (v === 0 || (v & (v - 1)) === 0)) &&
      Number.isFinite(s.score);
  }

  // ---------- View ----------
  function buildCells() {
    for (let i = 0; i < SIZE * SIZE; i++) cellsEl.appendChild(document.createElement('i'));
  }

  function tileClass(v) {
    const digits = String(v).length;
    const tier = v <= 2048 ? 'v' + v : 'vbig';
    return 'tile ' + tier + (digits >= 5 ? ' d5' : digits === 4 ? ' d4' : digits === 3 ? ' d3' : '');
  }

  function place(el, idx) {
    el.style.setProperty('--r', Math.floor(idx / SIZE));
    el.style.setProperty('--c', idx % SIZE);
  }

  function makeTile(value, idx, cls) {
    const el = document.createElement('div');
    el.className = tileClass(value) + (cls ? ' ' + cls : '');
    el.innerHTML = '<div class="tile__in"></div>';
    el.firstChild.textContent = value;
    place(el, idx);
    tilesEl.appendChild(el);
    const id = nextId++;
    tiles.set(id, { el, idx, value });
    return id;
  }

  function setTileValue(id, value, cls) {
    const t = tiles.get(id);
    t.value = value;
    t.el.className = tileClass(value) + (cls ? ' ' + cls : '');
    t.el.firstChild.textContent = value;
  }

  function removeTile(id) {
    const t = tiles.get(id);
    if (t) { t.el.remove(); tiles.delete(id); }
  }

  // Rebuild every tile from the state (used for load, new game and undo).
  function renderAll() {
    tilesEl.textContent = '';
    tiles = new Map();
    cellTiles = new Array(SIZE * SIZE).fill(null);
    state.board.forEach((v, i) => { if (v) cellTiles[i] = makeTile(v, i); });
    updateHud();
  }

  function updateHud(bump) {
    scoreEl.textContent = state.score;
    bestEl.textContent = best;
    undoBtn.disabled = history.length === 0;
    if (bump) {
      const box = scoreEl.parentElement;
      box.classList.remove('bump');
      void box.offsetWidth;
      box.classList.add('bump');
    }
  }

  function showOverlay(kind) {
    if (kind === 'win') {
      ovTitle.textContent = 'You made 2048!';
      ovText.textContent = 'Keep going to chase a bigger tile.';
      ovMain.textContent = 'New game';
      ovKeep.hidden = false;
    } else {
      ovTitle.textContent = 'Game over';
      ovText.textContent = 'No moves left. Final score ' + state.score + '.';
      ovMain.textContent = 'Try again';
      ovKeep.hidden = true;
    }
    overlay.hidden = false;
  }
  const hideOverlay = () => { overlay.hidden = true; };

  // ---------- Actions ----------
  function persist() {
    save(SAVE_KEY, { board: state.board, score: state.score, won: state.won, keepGoing: state.keepGoing, over: state.over });
    save(BEST_KEY, best);
  }

  function newGame() {
    state = { board: emptyBoard(), score: 0, won: false, keepGoing: false, over: false };
    history = [];
    addRandom(state.board);
    addRandom(state.board);
    hideOverlay();
    renderAll();
    persist();
  }

  function move(dir) {
    if (busy || state.over || !overlay.hidden) return false;
    const res = slide(state.board, dir);
    if (!res.moved) return false;

    history.push(clone(state));
    if (history.length > 50) history.shift();

    // Animate: move every tile to its target cell, merge pairs.
    const newCellTiles = new Array(SIZE * SIZE).fill(null);
    const mergedAt = new Set();
    const removals = [];
    res.moves.forEach((m) => {
      const id = cellTiles[m.from];
      const t = tiles.get(id);
      if (!t) return;
      t.idx = m.to;
      place(t.el, m.to);
      if (m.merged) {
        if (newCellTiles[m.to] === null) {
          newCellTiles[m.to] = id;
          mergedAt.add(m.to);
        } else {
          removals.push(id);
        }
      } else {
        newCellTiles[m.to] = id;
      }
    });

    state.board = res.board;
    state.score += res.points;
    if (state.score > best) best = state.score;
    cellTiles = newCellTiles;

    busy = true;
    window.setTimeout(() => {
      removals.forEach(removeTile);
      mergedAt.forEach((idx) => setTileValue(cellTiles[idx], state.board[idx], 'is-merged'));
      const at = addRandom(state.board);
      if (at >= 0) cellTiles[at] = makeTile(state.board[at], at, 'is-new');

      if (!state.won && state.board.some((v) => v >= 2048)) {
        state.won = true;
        if (!state.keepGoing) showOverlay('win');
      }
      if (!canMove(state.board)) {
        state.over = true;
        showOverlay('over');
      }
      busy = false;
      updateHud(res.points > 0);
      persist();
    }, 130);
    updateHud(false);
    return true;
  }

  function undo() {
    if (busy || !history.length) return;
    state = history.pop();
    hideOverlay();
    renderAll();
    persist();
  }

  // ---------- Input ----------
  const KEYS = {
    ArrowLeft: 'left', ArrowRight: 'right', ArrowUp: 'up', ArrowDown: 'down',
    a: 'left', d: 'right', w: 'up', s: 'down', A: 'left', D: 'right', W: 'up', S: 'down',
  };

  document.addEventListener('keydown', (e) => {
    if (e.ctrlKey || e.metaKey || e.altKey) return;
    if ((e.key === 'z' || e.key === 'Z')) { undo(); return; }
    const dir = KEYS[e.key];
    if (!dir) return;
    e.preventDefault();
    move(dir);
  });

  let touch = null;
  boardEl.addEventListener('pointerdown', (e) => {
    touch = { x: e.clientX, y: e.clientY };
  });
  boardEl.addEventListener('pointerup', (e) => {
    if (!touch) return;
    const dx = e.clientX - touch.x;
    const dy = e.clientY - touch.y;
    touch = null;
    if (Math.max(Math.abs(dx), Math.abs(dy)) < 24) return;
    if (Math.abs(dx) > Math.abs(dy)) move(dx > 0 ? 'right' : 'left');
    else move(dy > 0 ? 'down' : 'up');
  });
  boardEl.addEventListener('pointercancel', () => { touch = null; });

  document.querySelectorAll('[data-dir]').forEach((b) => {
    b.addEventListener('click', () => move(b.dataset.dir));
  });
  $('new').addEventListener('click', newGame);
  undoBtn.addEventListener('click', undo);
  ovMain.addEventListener('click', newGame);
  ovKeep.addEventListener('click', () => { state.keepGoing = true; hideOverlay(); persist(); });

  // ---------- Start ----------
  buildCells();
  best = Number(load(BEST_KEY, 0)) || 0;
  const saved = load(SAVE_KEY, null);
  if (validState(saved) && canMove(saved.board)) {
    state = { board: saved.board, score: saved.score, won: !!saved.won, keepGoing: !!saved.keepGoing, over: false };
    renderAll();
  } else {
    newGame();
  }

  // Small hook so the game logic can be tested from the console.
  window.__game = {
    slide, slideLine, canMove,
    get state() { return state; },
    set(board, score) { state = { board: board.slice(), score: score || 0, won: false, keepGoing: false, over: false }; history = []; hideOverlay(); renderAll(); },
    move,
  };
})();
