(function () {
  var LEVELS = {
    easy: { cols: 8, rows: 8, mines: 8 },
    medium: { cols: 9, rows: 12, mines: 16 },
    hard: { cols: 10, rows: 14, mines: 28 }
  };
  var STORE = 'minesweeper.v1';
  var LONG_PRESS = 450;

  var el = {
    board: document.getElementById('board'),
    mines: document.getElementById('mines'),
    time: document.getElementById('time'),
    status: document.getElementById('status'),
    best: document.getElementById('best'),
    overlay: document.getElementById('overlay'),
    ovTitle: document.getElementById('ov-title'),
    ovText: document.getElementById('ov-text'),
    ovMain: document.getElementById('ov-main'),
    diffs: document.querySelectorAll('[data-diff]'),
    modes: document.querySelectorAll('[data-mode]'),
    newBtn: document.getElementById('new')
  };

  var saved = load();
  var level = LEVELS[saved.diff] ? saved.diff : 'easy';
  var mode = 'dig';
  var g = null;
  var cells = [];
  var timerId = null;
  var pressTimer = null;
  var pressed = false;

  function load() {
    try { return JSON.parse(localStorage.getItem(STORE)) || {}; } catch (e) { return {}; }
  }
  function save() {
    try {
      localStorage.setItem(STORE, JSON.stringify({ diff: level, best: saved.best || {}, wins: saved.wins || 0 }));
    } catch (e) {}
  }

  function neighbors(i) {
    var c = i % g.cols, r = Math.floor(i / g.cols), out = [];
    for (var dr = -1; dr <= 1; dr++) {
      for (var dc = -1; dc <= 1; dc++) {
        if (!dr && !dc) continue;
        var nr = r + dr, nc = c + dc;
        if (nr >= 0 && nr < g.rows && nc >= 0 && nc < g.cols) out.push(nr * g.cols + nc);
      }
    }
    return out;
  }

  function newGame() {
    var L = LEVELS[level];
    stopTimer();
    g = { cols: L.cols, rows: L.rows, total: L.mines, mine: [], count: [], open: [], flag: [], placed: false, over: false, openCount: 0, flags: 0, secs: 0 };
    for (var i = 0; i < g.cols * g.rows; i++) { g.mine.push(false); g.count.push(0); g.open.push(false); g.flag.push(false); }
    el.overlay.hidden = true;
    el.status.textContent = 'Tap any square to start.';
    el.time.textContent = '0';
    build();
    renderAll();
    renderBest();
  }

  function build() {
    el.board.innerHTML = '';
    el.board.style.setProperty('--cols', g.cols);
    cells = [];
    for (var i = 0; i < g.cols * g.rows; i++) {
      var b = document.createElement('button');
      b.type = 'button';
      b.className = 'cell';
      b.setAttribute('role', 'gridcell');
      b.dataset.i = i;
      el.board.appendChild(b);
      cells.push(b);
    }
  }

  function place(first) {
    var safe = {};
    safe[first] = true;
    neighbors(first).forEach(function (n) { safe[n] = true; });
    var pool = [];
    for (var i = 0; i < g.mine.length; i++) if (!safe[i]) pool.push(i);
    for (var k = pool.length - 1; k > 0; k--) {
      var j = Math.floor(Math.random() * (k + 1));
      var t = pool[k]; pool[k] = pool[j]; pool[j] = t;
    }
    for (var m = 0; m < g.total; m++) g.mine[pool[m]] = true;
    for (var x = 0; x < g.mine.length; x++) {
      var n = 0;
      neighbors(x).forEach(function (q) { if (g.mine[q]) n++; });
      g.count[x] = n;
    }
    g.placed = true;
    el.status.textContent = 'Clear every safe square.';
    startTimer();
  }

  function startTimer() {
    stopTimer();
    var t0 = Date.now();
    timerId = setInterval(function () {
      g.secs = Math.floor((Date.now() - t0) / 1000);
      el.time.textContent = g.secs;
    }, 250);
  }
  function stopTimer() { if (timerId) { clearInterval(timerId); timerId = null; } }

  function dig(i) {
    if (g.over || g.flag[i] || g.open[i]) return;
    if (!g.placed) place(i);
    if (g.mine[i]) { lose(i); return; }
    flood(i);
    renderAll();
    check();
  }

  function flood(start) {
    var stack = [start];
    while (stack.length) {
      var i = stack.pop();
      if (g.open[i] || g.flag[i]) continue;
      g.open[i] = true;
      g.openCount++;
      if (g.count[i] === 0) neighbors(i).forEach(function (n) { if (!g.open[n]) stack.push(n); });
    }
  }

  function toggleFlag(i) {
    if (g.over || g.open[i]) return;
    g.flag[i] = !g.flag[i];
    g.flags += g.flag[i] ? 1 : -1;
    renderAll();
  }

  function chord(i) {
    if (!g.open[i] || g.count[i] === 0) return;
    var around = neighbors(i);
    var f = around.filter(function (n) { return g.flag[n]; }).length;
    if (f !== g.count[i]) return;
    var hit = -1;
    around.forEach(function (n) {
      if (g.flag[n] || g.open[n]) return;
      if (g.mine[n]) hit = n; else flood(n);
    });
    if (hit >= 0) { lose(hit); return; }
    renderAll();
    check();
  }

  function check() {
    if (g.over) return;
    if (g.openCount === g.cols * g.rows - g.total) win();
  }

  function win() {
    g.over = true;
    stopTimer();
    for (var i = 0; i < g.mine.length; i++) if (g.mine[i]) g.flag[i] = true;
    g.flags = g.total;
    saved.best = saved.best || {};
    var prev = saved.best[level];
    var record = !prev || g.secs < prev;
    if (record) saved.best[level] = g.secs;
    saved.wins = (saved.wins || 0) + 1;
    save();
    renderAll();
    renderBest();
    el.status.textContent = 'Cleared in ' + secs(g.secs) + '.';
    showOverlay('Board cleared', record ? 'New best time: ' + secs(g.secs) + '.' : 'You took ' + secs(g.secs) + '.', 'Play again');
  }

  function lose(hit) {
    g.over = true;
    stopTimer();
    g.hit = hit;
    renderAll();
    el.status.textContent = 'Boom. You hit a mine.';
    showOverlay('Boom', 'You stepped on a mine. Ready for another go?', 'Try again');
  }

  function showOverlay(title, text, btn) {
    el.ovTitle.textContent = title;
    el.ovText.textContent = text;
    el.ovMain.textContent = btn;
    setTimeout(function () { el.overlay.hidden = false; }, 650);
  }

  function renderAll() {
    for (var i = 0; i < cells.length; i++) {
      var b = cells[i], c = 'cell';
      var txt = '';
      if (g.open[i]) {
        c += ' open';
        if (g.count[i]) { c += ' n' + g.count[i]; txt = g.count[i]; }
      } else if (g.over && g.mine[i] && !g.flag[i]) {
        c += ' mine' + (i === g.hit ? ' hit' : '');
        txt = '✳';
      } else if (g.over && g.flag[i] && !g.mine[i]) {
        c += ' wrong';
        txt = '⚑';
      } else if (g.flag[i]) {
        c += ' flag';
        txt = '⚑';
      }
      if (b.className !== c) b.className = c;
      if (b.textContent !== String(txt)) b.textContent = txt;
    }
    el.mines.textContent = g.total - g.flags;
  }

  function secs(n) { return n + (n === 1 ? ' second' : ' seconds'); }

  function renderBest() {
    var b = saved.best && saved.best[level];
    el.best.textContent = b ? 'Best time (' + level + '): ' + secs(b) : 'Best time (' + level + '): none yet';
    el.diffs.forEach(function (d) { d.setAttribute('aria-checked', d.dataset.diff === level ? 'true' : 'false'); });
    el.modes.forEach(function (d) { d.setAttribute('aria-checked', d.dataset.mode === mode ? 'true' : 'false'); });
  }

  function act(i, alt) {
    if (g.over) return;
    if (g.open[i]) { chord(i); return; }
    if (alt) toggleFlag(i); else dig(i);
  }

  el.board.addEventListener('click', function (e) {
    if (pressed) { pressed = false; return; }
    var b = e.target.closest('.cell');
    if (!b) return;
    act(+b.dataset.i, mode === 'flag');
  });
  el.board.addEventListener('contextmenu', function (e) {
    e.preventDefault();
    var b = e.target.closest('.cell');
    if (b && !pressed) act(+b.dataset.i, true);
  });
  el.board.addEventListener('pointerdown', function (e) {
    var b = e.target.closest('.cell');
    if (!b || e.pointerType === 'mouse') return;
    pressed = false;
    clearTimeout(pressTimer);
    pressTimer = setTimeout(function () {
      pressed = true;
      if (navigator.vibrate) navigator.vibrate(20);
      act(+b.dataset.i, true);
    }, LONG_PRESS);
  });
  ['pointerup', 'pointerleave', 'pointercancel'].forEach(function (t) {
    el.board.addEventListener(t, function () { clearTimeout(pressTimer); });
  });

  el.diffs.forEach(function (b) {
    b.addEventListener('click', function () { level = b.dataset.diff; save(); newGame(); });
  });
  el.modes.forEach(function (b) {
    b.addEventListener('click', function () { mode = b.dataset.mode; renderBest(); });
  });
  el.newBtn.addEventListener('click', newGame);
  el.ovMain.addEventListener('click', newGame);
  document.addEventListener('keydown', function (e) {
    if (e.key === 'n' || e.key === 'N') newGame();
    if (e.key === 'f' || e.key === 'F') { mode = mode === 'dig' ? 'flag' : 'dig'; renderBest(); }
  });

  newGame();
})();
