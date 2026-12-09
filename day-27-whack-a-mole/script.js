(function () {
  var STORE = 'whack-a-mole.v1';
  var ROUND = 30; // seconds
  var LEVELS = {
    easy:   { label: 'Easy',   up: [1100, 1500], gap: [450, 800], max: 1 },
    normal: { label: 'Normal', up: [750, 1100],  gap: [250, 550], max: 2 },
    hard:   { label: 'Hard',   up: [480, 760],   gap: [120, 380], max: 3 }
  };

  var el = {
    field: document.getElementById('field'),
    score: document.getElementById('score'),
    time: document.getElementById('time'),
    status: document.getElementById('status'),
    best: document.getElementById('best'),
    meter: document.getElementById('meter'),
    start: document.getElementById('start'),
    overlay: document.getElementById('overlay'),
    ovTitle: document.getElementById('ov-title'),
    ovText: document.getElementById('ov-text'),
    ovMain: document.getElementById('ov-main'),
    levels: document.querySelectorAll('[data-level]')
  };

  var saved = load();
  var level = LEVELS[saved.level] ? saved.level : 'normal';
  var holes = [];
  var run = null; // { score, left, combo, bestCombo, hits, misses, ends, timers }
  var tick = null;

  function load() {
    try { return JSON.parse(localStorage.getItem(STORE)) || {}; } catch (e) { return {}; }
  }
  function save() {
    try {
      localStorage.setItem(STORE, JSON.stringify({ level: level, best: saved.best || {} }));
    } catch (e) {}
  }

  function rnd(a, b) { return a + Math.random() * (b - a); }

  function buildField() {
    for (var i = 0; i < 9; i++) {
      var h = document.createElement('button');
      h.type = 'button';
      h.className = 'hole';
      h.setAttribute('data-i', i);
      h.setAttribute('aria-label', 'Hole ' + (i + 1));
      h.innerHTML = '<span class="wrap"><span class="mole"><i class="eye eye--l"></i><i class="eye eye--r"></i><i class="nose"></i></span></span><span class="pop" aria-hidden="true"></span>';
      h.addEventListener('pointerdown', onHole);
      h.addEventListener('keydown', function (e) {
        if (e.key === 'Enter' || e.key === ' ') { e.preventDefault(); hit(+this.getAttribute('data-i')); }
      });
      el.field.appendChild(h);
      holes.push({ node: h, up: false, gold: false, timer: 0 });
    }
  }

  function onHole(e) {
    e.preventDefault();
    hit(+this.getAttribute('data-i'));
  }

  function setStatus(msg) { el.status.textContent = msg; }

  function showBest() {
    var b = (saved.best || {})[level];
    el.best.textContent = b ? 'Best on ' + LEVELS[level].label + ': ' + b : 'Best: none yet';
  }

  function refresh() {
    el.score.textContent = run ? run.score : 0;
    el.time.textContent = run ? Math.max(0, Math.ceil(run.left)) : ROUND;
    el.meter.style.transform = 'scaleX(' + (run ? Math.max(0, run.left / ROUND) : 1) + ')';
    showBest();
    for (var k = 0; k < el.levels.length; k++) {
      el.levels[k].setAttribute('aria-checked', String(el.levels[k].getAttribute('data-level') === level));
    }
  }

  function downAll() {
    holes.forEach(function (h) {
      clearTimeout(h.timer);
      h.up = false; h.gold = false;
      h.node.classList.remove('up', 'gold', 'hit');
    });
  }

  function start() {
    stop();
    downAll();
    el.overlay.hidden = true;
    run = { score: 0, left: ROUND, combo: 0, bestCombo: 0, hits: 0, misses: 0, last: performance.now(), spawn: 0, level: level };
    el.start.textContent = 'Restart';
    el.field.classList.add('live');
    setStatus('Go go go! Whack them!');
    refresh();
    tick = setInterval(step, 100);
    nextSpawn(300);
  }

  function stop() {
    if (tick) { clearInterval(tick); tick = null; }
    if (run) clearTimeout(run.spawn);
  }

  function step() {
    if (!run) return;
    var now = performance.now();
    run.left -= (now - run.last) / 1000;
    run.last = now;
    if (run.left <= 0) { run.left = 0; finish(); return; }
    refresh();
  }

  function nextSpawn(delay) {
    clearTimeout(run.spawn);
    var cfg = LEVELS[run.level];
    // pace picks up in the last third of the round
    var rush = run.left < ROUND / 3 ? 0.75 : 1;
    run.spawn = setTimeout(function () {
      if (!run) return;
      var upNow = holes.filter(function (h) { return h.up; }).length;
      if (upNow < cfg.max) popUp(cfg, rush);
      nextSpawn(rnd(cfg.gap[0], cfg.gap[1]) * rush);
    }, delay);
  }

  function popUp(cfg, rush) {
    var free = [];
    holes.forEach(function (h, i) { if (!h.up) free.push(i); });
    if (!free.length) return;
    var i = free[Math.floor(Math.random() * free.length)];
    var h = holes[i];
    h.up = true;
    h.gold = Math.random() < 0.12;
    h.node.classList.remove('hit');
    h.node.classList.toggle('gold', h.gold);
    h.node.classList.add('up');
    var life = rnd(cfg.up[0], cfg.up[1]) * rush * (h.gold ? 0.8 : 1);
    h.timer = setTimeout(function () { hide(i, true); }, life);
  }

  function hide(i, missed) {
    var h = holes[i];
    if (!h.up) return;
    h.up = false;
    h.node.classList.remove('up');
    if (missed && run) run.combo = 0;
  }

  function hit(i) {
    if (!run) return;
    var h = holes[i];
    if (!h.up) {
      run.misses++;
      run.combo = 0;
      h.node.classList.remove('whiff'); void h.node.offsetWidth; h.node.classList.add('whiff');
      return;
    }
    clearTimeout(h.timer);
    var pts = h.gold ? 3 : 1;
    run.combo++;
    run.hits++;
    if (run.combo > run.bestCombo) run.bestCombo = run.combo;
    var bonus = run.combo >= 5 ? 1 : 0;
    pts += bonus;
    run.score += pts;
    h.up = false;
    h.node.classList.remove('up');
    h.node.classList.remove('hit'); void h.node.offsetWidth; h.node.classList.add('hit');
    var pop = h.node.querySelector('.pop');
    pop.textContent = '+' + pts;
    pop.classList.remove('go'); void pop.offsetWidth; pop.classList.add('go');
    setStatus(run.combo >= 5 ? 'Combo x' + run.combo + '! Bonus point on every hit.' : (h.gold ? 'Golden mole! +3' : 'Whack!'));
    refresh();
  }

  function finish() {
    var r = run;
    stop();
    downAll();
    el.field.classList.remove('live');
    el.start.textContent = 'Start';
    refresh();
    var best = (saved.best || {})[r.level] || 0;
    var fresh = r.score > best;
    if (fresh) {
      saved.best = saved.best || {};
      saved.best[r.level] = r.score;
      save();
    }
    run = null;
    showBest();
    el.time.textContent = 0;
    el.meter.style.transform = 'scaleX(0)';
    el.ovTitle.textContent = fresh ? 'New best: ' + r.score + '!' : 'Time! Score ' + r.score;
    el.ovText.textContent = r.hits + ' whacked, ' + r.misses + ' missed, best combo ' + r.bestCombo + '.';
    setStatus(fresh ? 'New best score!' : 'Round over. Go again?');
    el.overlay.hidden = false;
    el.ovMain.focus();
  }

  function setLevel(l) {
    if (!LEVELS[l] || l === level) return;
    level = l;
    save();
    if (run) start(); else refresh();
  }

  buildField();
  Array.prototype.forEach.call(el.levels, function (b) {
    b.addEventListener('click', function () { setLevel(b.getAttribute('data-level')); });
  });
  el.start.addEventListener('click', start);
  el.ovMain.addEventListener('click', start);
  document.addEventListener('keydown', function (e) {
    if (e.ctrlKey || e.metaKey || e.altKey) return;
    if (/^[1-9]$/.test(e.key)) hit(+e.key - 1);
  });
  document.addEventListener('visibilitychange', function () { if (run) run.last = performance.now(); });

  refresh();
})();
