(function () {
  var STORE = 'sliding-puzzle.v1';
  var SIZES = [3, 4, 5];

  var el = {
    board: document.getElementById('board'),
    moves: document.getElementById('moves'),
    time: document.getElementById('time'),
    status: document.getElementById('status'),
    best: document.getElementById('best'),
    overlay: document.getElementById('overlay'),
    ovTitle: document.getElementById('ov-title'),
    ovText: document.getElementById('ov-text'),
    ovMain: document.getElementById('ov-main'),
    sizes: document.querySelectorAll('[data-size]'),
    shuffle: document.getElementById('shuffle')
  };

  var saved = load();
  var size = SIZES.indexOf(saved.size) >= 0 ? saved.size : 4;
  var g = null;      // { n, grid: [tile numbers, 0 = gap], moves, secs, started, done }
  var tiles = {};    // tile number -> button
  var timerId = null;

  function load() {
    try { return JSON.parse(localStorage.getItem(STORE)) || {}; } catch (e) { return {}; }
  }
  function save() {
    try {
      localStorage.setItem(STORE, JSON.stringify({ size: size, best: saved.best || {}, wins: saved.wins || 0 }));
    } catch (e) {}
  }

  function fmt(s) {
    var m = Math.floor(s / 60), r = s % 60;
    return m ? m + ':' + (r < 10 ? '0' : '') + r : String(r);
  }

  function solvedGrid(n) {
    var a = [];
    for (var i = 1; i < n * n; i++) a.push(i);
    a.push(0);
    return a;
  }

  function isSolved() {
    var n = g.n;
    for (var i = 0; i < n * n - 1; i++) if (g.grid[i] !== i + 1) return false;
    return true;
  }

  // Shuffle by playing random legal moves backwards from the solved board,
  // so every puzzle can always be solved.
  function scramble(n) {
    var grid = solvedGrid(n), gap = n * n - 1, last = -1;
    var steps = n * n * 24;
    for (var s = 0; s < steps || isSolvedGrid(grid, n); s++) {
      var c = gap % n, r = Math.floor(gap / n), opts = [];
      if (c > 0) opts.push(gap - 1);
      if (c < n - 1) opts.push(gap + 1);
      if (r > 0) opts.push(gap - n);
      if (r < n - 1) opts.push(gap + n);
      opts = opts.filter(function (o) { return o !== last; });
      var pick = opts[Math.floor(Math.random() * opts.length)];
      grid[gap] = grid[pick];
      grid[pick] = 0;
      last = gap;
      gap = pick;
    }
    return grid;
  }
  function isSolvedGrid(grid, n) {
    for (var i = 0; i < n * n - 1; i++) if (grid[i] !== i + 1) return false;
    return true;
  }

  function newGame() {
    stopTimer();
    el.overlay.hidden = true;
    g = { n: size, grid: scramble(size), moves: 0, secs: 0, started: false, done: false };
    build();
    update();
    setStatus('Slide the tiles into order, 1 to ' + (size * size - 1) + '.');
  }

  function build() {
    var n = g.n;
    el.board.innerHTML = '';
    el.board.style.setProperty('--n', n);
    tiles = {};
    for (var v = 1; v < n * n; v++) {
      var b = document.createElement('button');
      b.type = 'button';
      b.className = 'tile';
      b.textContent = v;
      b.setAttribute('data-v', v);
      b.setAttribute('aria-label', 'Tile ' + v);
      b.addEventListener('click', onTile);
      el.board.appendChild(b);
      tiles[v] = b;
    }
  }

  function update() {
    var n = g.n;
    for (var i = 0; i < n * n; i++) {
      var v = g.grid[i];
      if (!v) continue;
      var t = tiles[v];
      t.style.setProperty('--x', i % n);
      t.style.setProperty('--y', Math.floor(i / n));
      t.classList.toggle('home', v === i + 1);
    }
    el.moves.textContent = g.moves;
    el.time.textContent = fmt(g.secs);
    showBest();
    for (var k = 0; k < el.sizes.length; k++) {
      el.sizes[k].setAttribute('aria-checked', String(+el.sizes[k].getAttribute('data-size') === size));
    }
  }

  function showBest() {
    var b = (saved.best || {})[size];
    el.best.textContent = b ? 'Best on ' + size + ' × ' + size + ': ' + b.moves + ' moves, ' + fmt(b.secs) : 'Best: none yet';
  }

  function setStatus(msg) { el.status.textContent = msg; }

  function startTimer() {
    if (g.started) return;
    g.started = true;
    timerId = setInterval(function () {
      g.secs++;
      el.time.textContent = fmt(g.secs);
    }, 1000);
  }
  function stopTimer() { if (timerId) { clearInterval(timerId); timerId = null; } }

  // Slide every tile between the pressed index and the gap, one step towards the gap.
  function slideFrom(idx) {
    if (!g || g.done) return false;
    var n = g.n, gap = g.grid.indexOf(0);
    var gc = gap % n, gr = Math.floor(gap / n), c = idx % n, r = Math.floor(idx / n);
    if (idx === gap || (c !== gc && r !== gr)) return false;
    var step = c === gc ? (r < gr ? n : -n) : (c < gc ? 1 : -1);
    var pos = gap;
    while (pos !== idx) {
      g.grid[pos] = g.grid[pos - step];
      pos -= step;
    }
    g.grid[idx] = 0;
    g.moves++;
    startTimer();
    update();
    if (isSolved()) win();
    return true;
  }

  function onTile(e) {
    var v = +e.currentTarget.getAttribute('data-v');
    slideFrom(g.grid.indexOf(v));
  }

  function win() {
    g.done = true;
    stopTimer();
    saved.wins = (saved.wins || 0) + 1;
    saved.best = saved.best || {};
    var b = saved.best[size];
    var record = !b || g.moves < b.moves || (g.moves === b.moves && g.secs < b.secs);
    if (record) saved.best[size] = { moves: g.moves, secs: g.secs };
    save();
    showBest();
    setStatus('Solved in ' + g.moves + ' moves.');
    el.ovTitle.textContent = record ? 'New best!' : 'Solved!';
    el.ovText.textContent = g.moves + ' moves in ' + fmt(g.secs) + (record ? '. Saved as your best.' : '.');
    setTimeout(function () { if (g && g.done) { el.overlay.hidden = false; el.ovMain.focus(); } }, 450);
  }

  function onKey(e) {
    if (!g || g.done || e.metaKey || e.ctrlKey || e.altKey) return;
    var n = g.n, gap = g.grid.indexOf(0), c = gap % n, r = Math.floor(gap / n), from = -1;
    // The arrow is the direction the tile travels into the gap.
    if (e.key === 'ArrowLeft' && c < n - 1) from = gap + 1;
    else if (e.key === 'ArrowRight' && c > 0) from = gap - 1;
    else if (e.key === 'ArrowUp' && r < n - 1) from = gap + n;
    else if (e.key === 'ArrowDown' && r > 0) from = gap - n;
    else return;
    e.preventDefault();
    slideFrom(from);
  }

  for (var i = 0; i < el.sizes.length; i++) {
    el.sizes[i].addEventListener('click', function (e) {
      size = +e.currentTarget.getAttribute('data-size');
      save();
      newGame();
    });
  }
  el.shuffle.addEventListener('click', newGame);
  el.ovMain.addEventListener('click', newGame);
  document.addEventListener('keydown', onKey);

  newGame();
})();
