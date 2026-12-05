(() => {
  'use strict';

  const SAVE_KEY = 'echoPads.v1';
  const NOTES = [329.63, 392.0, 261.63, 440.0]; // E4, G4, C4, A4
  // time (ms) a pad stays lit, gap between steps, and the start delay, per speed
  const SPEEDS = {
    chill:  { on: 620, gap: 260 },
    normal: { on: 440, gap: 190 },
    turbo:  { on: 280, gap: 110 },
  };

  const $ = (id) => document.getElementById(id);
  const boardEl = $('board');
  const padEls = [...document.querySelectorAll('.padk')];
  const roundEl = $('round');
  const bestEl = $('best');
  const statusEl = $('status');
  const hub = $('hub');
  const hubBig = $('hub-big');
  const hubSmall = $('hub-small');
  const overlay = $('overlay');
  const ovTitle = $('ov-title');
  const ovText = $('ov-text');
  const ovMain = $('ov-main');
  const soundBtn = $('sound');
  const segBtns = [...document.querySelectorAll('.seg__btn')];

  const state = { phase: 'idle', seq: [], pos: 0, round: 0, best: {}, speed: 'normal', sound: true, token: 0, forced: null };

  // ---------- Saved settings ----------
  function load() {
    try {
      const d = JSON.parse(localStorage.getItem(SAVE_KEY) || '{}');
      if (d.best && typeof d.best === 'object') state.best = d.best;
      if (SPEEDS[d.speed]) state.speed = d.speed;
      if (typeof d.sound === 'boolean') state.sound = d.sound;
    } catch (e) { /* ignore a broken save */ }
  }
  function save() {
    try { localStorage.setItem(SAVE_KEY, JSON.stringify({ best: state.best, speed: state.speed, sound: state.sound })); } catch (e) { /* storage may be off */ }
  }

  // ---------- Sound ----------
  let ctx = null;
  function audio() {
    if (!state.sound) return null;
    if (!ctx) {
      const AC = window.AudioContext || window.webkitAudioContext;
      if (!AC) return null;
      ctx = new AC();
    }
    if (ctx.state === 'suspended') ctx.resume();
    return ctx;
  }
  function tone(freq, ms, type = 'sine', vol = 0.18) {
    const c = audio();
    if (!c) return;
    const t = c.currentTime;
    const o = c.createOscillator();
    const g = c.createGain();
    o.type = type;
    o.frequency.value = freq;
    g.gain.setValueAtTime(0.0001, t);
    g.gain.exponentialRampToValueAtTime(vol, t + 0.02);
    g.gain.exponentialRampToValueAtTime(0.0001, t + ms / 1000);
    o.connect(g).connect(c.destination);
    o.start(t);
    o.stop(t + ms / 1000 + 0.05);
  }
  const buzz = () => { tone(110, 520, 'sawtooth', 0.14); tone(82, 520, 'square', 0.08); };

  // ---------- View ----------
  const sleep = (ms) => new Promise((r) => setTimeout(r, ms));
  function setStatus(text, cls) {
    statusEl.textContent = text;
    statusEl.className = 'status' + (cls ? ' ' + cls : '');
  }
  function showScores() {
    roundEl.textContent = String(state.round);
    bestEl.textContent = String(state.best[state.speed] || 0);
  }
  function bump(el) {
    el.parentElement.classList.remove('bump');
    void el.parentElement.offsetWidth;
    el.parentElement.classList.add('bump');
  }
  function light(i, ms) {
    const el = padEls[i];
    el.classList.add('lit');
    tone(NOTES[i], ms + 60);
    setTimeout(() => el.classList.remove('lit'), ms);
  }
  function setHub(big, small, pulse) {
    hubBig.textContent = big;
    hubSmall.textContent = small;
    hub.classList.toggle('pulse', !!pulse);
    hub.setAttribute('aria-label', state.phase === 'idle' || state.phase === 'over' ? 'Start game' : 'Round ' + state.round);
  }
  function lock(on) { boardEl.classList.toggle('locked', on); }

  // ---------- Game ----------
  function nextPad() {
    if (state.forced && state.forced.length) return state.forced.shift();
    return Math.floor(Math.random() * 4);
  }

  function stepTimes() {
    const base = SPEEDS[state.speed];
    // the pattern speeds up a little every few rounds
    const k = Math.max(0.55, 1 - Math.floor((state.round - 1) / 4) * 0.08);
    return { on: Math.round(base.on * k), gap: Math.round(base.gap * k) };
  }

  async function playback(token) {
    state.phase = 'watch';
    lock(true);
    setStatus('Watch the pattern', 'is-watch');
    setHub(String(state.round), 'watch', false);
    await sleep(650);
    for (const i of state.seq) {
      if (token !== state.token) return;
      const t = stepTimes();
      light(i, t.on);
      await sleep(t.on + t.gap);
    }
    if (token !== state.token) return;
    state.phase = 'input';
    state.pos = 0;
    lock(false);
    setStatus('Your turn: repeat it', 'is-go');
    setHub(String(state.round), 'your turn', false);
  }

  function startRound() {
    state.round += 1;
    state.seq.push(nextPad());
    showScores();
    bump(roundEl);
    playback(state.token);
  }

  function newGame() {
    state.token += 1;
    state.seq = [];
    state.round = 0;
    state.pos = 0;
    overlay.hidden = true;
    audio();
    startRound();
  }

  function gameOver() {
    state.phase = 'over';
    lock(true);
    buzz();
    boardEl.classList.remove('shake');
    void boardEl.offsetWidth;
    boardEl.classList.add('shake');
    const reached = state.round - 1;
    const prev = state.best[state.speed] || 0;
    const isBest = reached > prev;
    if (isBest) { state.best[state.speed] = reached; save(); }
    showScores();
    if (isBest) bump(bestEl);
    setStatus('Wrong pad', 'is-over');
    setHub('Start', 'again', true);
    ovTitle.textContent = isBest && reached > 0 ? 'New best!' : 'Game over';
    ovText.textContent = reached > 0 ? 'You repeated ' + reached + (reached === 1 ? ' round.' : ' rounds.') : 'Try again, you will get it.';
    setTimeout(() => { if (state.phase === 'over') overlay.hidden = false; }, 700);
  }

  function press(i) {
    if (state.phase !== 'input') return false;
    const want = state.seq[state.pos];
    light(i, 200);
    if (i !== want) { gameOver(); return true; }
    state.pos += 1;
    if (state.pos === state.seq.length) {
      state.phase = 'between';
      lock(true);
      setStatus('Nice! Round ' + state.round + ' done', 'is-go');
      const token = state.token;
      setTimeout(() => {
        if (token !== state.token) return;
        if (state.round > (state.best[state.speed] || 0)) { state.best[state.speed] = state.round; save(); showScores(); bump(bestEl); }
        startRound();
      }, 750);
    }
    return true;
  }

  // ---------- Events ----------
  padEls.forEach((el) => {
    el.addEventListener('pointerdown', (e) => {
      e.preventDefault();
      press(Number(el.dataset.i));
    });
    el.addEventListener('keydown', (e) => {
      if (e.key === 'Enter' || e.key === ' ') { e.preventDefault(); press(Number(el.dataset.i)); }
    });
  });
  hub.addEventListener('click', () => { if (state.phase === 'idle' || state.phase === 'over') newGame(); });
  ovMain.addEventListener('click', newGame);

  const KEYS = { q: 0, w: 1, a: 2, s: 3, '1': 0, '2': 1, '3': 2, '4': 3 };
  document.addEventListener('keydown', (e) => {
    if (e.ctrlKey || e.metaKey || e.altKey) return;
    const k = e.key.toLowerCase();
    if (k in KEYS) {
      if (document.activeElement && document.activeElement.classList.contains('padk')) return;
      e.preventDefault();
      if (!press(KEYS[k]) && (state.phase === 'idle' || state.phase === 'over') && !e.repeat) { /* keys only play pads */ }
    } else if (k === 'enter' && (state.phase === 'idle' || state.phase === 'over') && document.activeElement === document.body) {
      newGame();
    }
  });

  segBtns.forEach((b) => b.addEventListener('click', () => {
    if (state.speed === b.dataset.speed) return;
    state.speed = b.dataset.speed;
    save();
    renderSeg();
    if (state.phase !== 'idle') { state.token += 1; state.phase = 'idle'; state.round = 0; state.seq = []; lock(false); overlay.hidden = true; setStatus('Speed changed. Press start.'); setHub('Start', 'tap to play', true); }
    showScores();
  }));
  function renderSeg() { segBtns.forEach((b) => b.setAttribute('aria-checked', String(b.dataset.speed === state.speed))); }

  soundBtn.addEventListener('click', () => {
    state.sound = !state.sound;
    save();
    renderSound();
    if (state.sound) tone(NOTES[0], 160);
  });
  function renderSound() {
    soundBtn.textContent = state.sound ? 'Sound on' : 'Sound off';
    soundBtn.setAttribute('aria-pressed', String(state.sound));
  }

  // ---------- Start ----------
  load();
  renderSeg();
  renderSound();
  showScores();
  setHub('Start', 'tap to play', true);

  // small hook so the game can be tested with a fixed pattern
  window.__game = {
    state,
    newGame,
    press,
    startWith(list) {
      state.token += 1;
      state.seq = list.slice();
      state.round = state.seq.length;
      state.pos = 0;
      overlay.hidden = true;
      showScores();
      playback(state.token);
    },
    force(list) { state.forced = list.slice(); },
    stepTimes,
  };
})();
