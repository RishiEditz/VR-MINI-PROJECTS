(function () {
  var WORDS = {
    animals: ['TIGER', 'PENGUIN', 'DOLPHIN', 'GIRAFFE', 'KANGAROO', 'OCTOPUS', 'RABBIT', 'ELEPHANT', 'FALCON', 'TURTLE'],
    code: ['VARIABLE', 'FUNCTION', 'BROWSER', 'CONSOLE', 'STRING', 'BOOLEAN', 'ARRAY', 'LOOP', 'DEBUG', 'OBJECT'],
    space: ['PLANET', 'COMET', 'GALAXY', 'ROCKET', 'ORBIT', 'NEBULA', 'METEOR', 'SATURN', 'ASTRONAUT', 'MOON']
  };
  var HINTS = { animals: 'animal', code: 'coding word', space: 'space word' };
  var MAX_WRONG = 6;
  var KEYS = 'ABCDEFGHIJKLMNOPQRSTUVWXYZ';
  var STORE = 'hangman.v1';

  var el = {
    word: document.getElementById('word'),
    hint: document.getElementById('hint'),
    lives: document.getElementById('lives'),
    status: document.getElementById('status'),
    won: document.getElementById('won'),
    streak: document.getElementById('streak'),
    keys: document.getElementById('keys'),
    overlay: document.getElementById('overlay'),
    ovTitle: document.getElementById('ov-title'),
    ovText: document.getElementById('ov-text'),
    ovMain: document.getElementById('ov-main'),
    parts: document.querySelectorAll('.g-part'),
    cats: document.querySelectorAll('.seg__btn'),
    newBtn: document.getElementById('new'),
    resetBtn: document.getElementById('reset')
  };

  var saved = load();
  var state = { cat: saved.cat || 'animals', word: '', guessed: {}, guessedWrong: {}, wrong: 0, done: false };
  var keyBtns = {};

  function load() {
    try { return JSON.parse(localStorage.getItem(STORE)) || {}; } catch (e) { return {}; }
  }
  function save() {
    try { localStorage.setItem(STORE, JSON.stringify({ won: saved.won || 0, streak: saved.streak || 0, best: saved.best || 0, cat: state.cat })); } catch (e) {}
  }

  function pick(cat) {
    var pool = WORDS[cat].filter(function (w) { return w !== state.word; });
    return pool[Math.floor(Math.random() * pool.length)];
  }

  function newGame() {
    state.word = pick(state.cat);
    state.guessed = {};
    state.guessedWrong = {};
    state.wrong = 0;
    state.done = false;
    el.overlay.hidden = true;
    el.hint.textContent = 'Hint: ' + HINTS[state.cat];
    el.status.textContent = 'Pick a letter.';
    el.parts.forEach(function (p) { p.classList.remove('on'); });
    buildKeys();
    render();
  }

  function buildKeys() {
    el.keys.innerHTML = '';
    keyBtns = {};
    KEYS.split('').forEach(function (ch) {
      var b = document.createElement('button');
      b.type = 'button';
      b.className = 'key';
      b.textContent = ch;
      b.setAttribute('data-k', ch);
      b.setAttribute('aria-label', 'Letter ' + ch);
      b.addEventListener('click', function () { guess(ch); });
      el.keys.appendChild(b);
      keyBtns[ch] = b;
    });
  }

  function render() {
    var out = state.word.split('').map(function (ch) {
      var got = !!state.guessed[ch];
      var cls = got ? 'slot' : (state.done ? 'slot miss' : 'slot hidden');
      return '<span class="' + cls + '">' + (got || state.done ? ch : '_') + '</span>';
    }).join('');
    el.word.innerHTML = out;
    el.lives.textContent = String(MAX_WRONG - state.wrong);
    el.won.textContent = String(saved.won || 0);
    el.streak.textContent = String(saved.streak || 0);
    el.streak.parentNode.classList.remove('bump');
    void el.streak.parentNode.offsetWidth;
    el.streak.parentNode.classList.add('bump');
    Object.keys(keyBtns).forEach(function (ch) {
      var b = keyBtns[ch];
      b.disabled = state.done || !!state.guessed[ch] || !!state.guessedWrong[ch];
      b.classList.toggle('good', !!state.guessed[ch] && state.word.indexOf(ch) >= 0);
      b.classList.toggle('bad', !!state.guessedWrong[ch]);
    });
    el.parts.forEach(function (p, i) { p.classList.toggle('on', i < state.wrong); });
  }

  function guess(ch) {
    if (state.done || state.guessed[ch] || state.guessedWrong[ch]) return;
    if (state.word.indexOf(ch) >= 0) {
      state.guessed[ch] = true;
      el.status.textContent = 'Yes, ' + ch + ' is in the word.';
    } else {
      state.guessedWrong[ch] = true;
      state.wrong += 1;
      el.status.textContent = 'No ' + ch + '. ' + (MAX_WRONG - state.wrong) + ' wrong guesses left.';
    }
    var complete = state.word.split('').every(function (c) { return state.guessed[c]; });
    if (complete) return finish(true);
    if (state.wrong >= MAX_WRONG) return finish(false);
    render();
  }

  function finish(win) {
    state.done = true;
    if (win) {
      saved.won = (saved.won || 0) + 1;
      saved.streak = (saved.streak || 0) + 1;
      saved.best = Math.max(saved.best || 0, saved.streak);
      el.ovTitle.textContent = 'You got it';
      el.ovText.textContent = 'The word was ' + state.word + '. Streak: ' + saved.streak + '.';
    } else {
      saved.streak = 0;
      el.ovTitle.textContent = 'Out of guesses';
      el.ovText.textContent = 'The word was ' + state.word + '. Try another one.';
    }
    save();
    render();
    setTimeout(function () { el.overlay.hidden = false; el.ovMain.focus(); }, 500);
  }

  el.cats.forEach(function (b) {
    b.addEventListener('click', function () {
      state.cat = b.getAttribute('data-cat');
      el.cats.forEach(function (x) { x.setAttribute('aria-checked', x === b ? 'true' : 'false'); });
      save();
      newGame();
    });
  });
  el.cats.forEach(function (b) {
    b.setAttribute('aria-checked', b.getAttribute('data-cat') === state.cat ? 'true' : 'false');
  });

  el.newBtn.addEventListener('click', newGame);
  el.ovMain.addEventListener('click', newGame);
  el.resetBtn.addEventListener('click', function () {
    saved.won = 0; saved.streak = 0; saved.best = 0; save(); render();
    el.status.textContent = 'Score reset.';
  });

  document.addEventListener('keydown', function (e) {
    if (e.ctrlKey || e.metaKey || e.altKey) return;
    var k = (e.key || '').toUpperCase();
    if (k.length === 1 && k >= 'A' && k <= 'Z') guess(k);
    if (e.key === 'Enter' && state.done) newGame();
  });

  newGame();
  el.won.textContent = String(saved.won || 0);
  el.streak.textContent = String(saved.streak || 0);
})();
