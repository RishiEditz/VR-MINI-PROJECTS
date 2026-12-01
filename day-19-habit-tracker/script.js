(() => {
  'use strict';

  const KEY = 'habit-tracker-v1';
  const THEME_KEY = 'habit-tracker-theme';
  const EMOJIS = ['💧', '📚', '🏃', '🧘', '🥗', '😴', '✍️', '🎸'];
  const STARTERS = [
    { name: 'Drink water', emoji: '💧' },
    { name: 'Read 10 pages', emoji: '📚' },
    { name: 'Go for a walk', emoji: '🏃' },
    { name: 'Meditate', emoji: '🧘' }
  ];
  const DAY = 86400000;
  const DOW = ['Sun', 'Mon', 'Tue', 'Wed', 'Thu', 'Fri', 'Sat'];
  const MON = ['Jan', 'Feb', 'Mar', 'Apr', 'May', 'Jun', 'Jul', 'Aug', 'Sep', 'Oct', 'Nov', 'Dec'];

  const $ = (id) => document.getElementById(id);
  const els = {
    habits: $('habits'), empty: $('empty'), starters: $('starters'), form: $('addForm'),
    name: $('name'), emojis: $('emojis'), hint: $('hint'), ring: $('ring'), ringBar: $('ringBar'),
    pct: $('pct'), tick: $('tickCount'), range: $('rangeLabel'), prev: $('prev'), next: $('next'),
    today: $('today'), theme: $('theme'), live: $('live')
  };

  const CHECK = '<svg viewBox="0 0 24 24" aria-hidden="true"><path d="M5 12.5l4.5 4.5L19 7.5"/></svg>';
  const FLAME = '<svg viewBox="0 0 24 24" aria-hidden="true"><path d="M13 2c.5 4 5 6 5 11a6 6 0 0 1-12 0c0-3 2-5 3-7 .4 2 1 3 2.2 3.4C11 6.5 11.5 4.3 13 2z"/></svg>';

  let state = load();
  let offset = 0;           // weeks window shifted back, in 7-day steps
  let chosen = EMOJIS[0];
  let armed = null;         // id of the habit waiting for delete confirmation
  let armTimer = 0;

  function dayNum(d) { return Math.floor(Date.UTC(d.getFullYear(), d.getMonth(), d.getDate()) / DAY); }
  function today() { return dayNum(new Date()); }
  function fromNum(n) { const d = new Date(n * DAY); return { dow: d.getUTCDay(), date: d.getUTCDate(), mon: d.getUTCMonth() }; }

  function load() {
    try {
      const raw = JSON.parse(localStorage.getItem(KEY));
      if (raw && Array.isArray(raw.habits)) {
        return {
          habits: raw.habits
            .filter((h) => h && typeof h.name === 'string' && Array.isArray(h.done))
            .map((h) => ({ id: String(h.id), name: h.name.slice(0, 30), emoji: h.emoji || '⭐', done: h.done.filter(Number.isFinite) }))
        };
      }
    } catch (e) { /* ignore corrupt data */ }
    return { habits: [] };
  }

  function save() {
    try { localStorage.setItem(KEY, JSON.stringify(state)); } catch (e) { /* storage may be blocked */ }
  }

  function uid() { return Date.now().toString(36) + Math.random().toString(36).slice(2, 6); }

  function streakOf(h) {
    const set = new Set(h.done);
    let d = today();
    if (!set.has(d)) d -= 1;      // today not ticked yet keeps yesterday's streak alive
    let n = 0;
    while (set.has(d)) { n++; d--; }
    return n;
  }

  function bestOf(h) {
    const list = [...new Set(h.done)].sort((a, b) => a - b);
    let best = 0, run = 0, prev = null;
    for (const d of list) { run = prev !== null && d === prev + 1 ? run + 1 : 1; best = Math.max(best, run); prev = d; }
    return best;
  }

  function windowDays() {
    const end = today() - offset * 7;
    return Array.from({ length: 7 }, (_, i) => end - 6 + i);
  }

  function fmt(n) { const o = fromNum(n); return o.date + ' ' + MON[o.mon]; }

  function say(msg) { els.live.textContent = ''; setTimeout(() => { els.live.textContent = msg; }, 20); }

  function buildEmojis() {
    els.emojis.insertAdjacentHTML('beforeend', EMOJIS.map((e, i) =>
      '<label class="emo"><input type="radio" name="emoji" value="' + e + '"' + (i === 0 ? ' checked' : '') + ' aria-label="Emoji ' + (i + 1) + '"><span>' + e + '</span></label>').join(''));
    els.emojis.addEventListener('change', (ev) => { if (ev.target.name === 'emoji') chosen = ev.target.value; });
  }

  function buildStarters() {
    els.starters.innerHTML = '';
    STARTERS.forEach((s) => {
      const b = document.createElement('button');
      b.type = 'button';
      b.textContent = s.emoji + ' ' + s.name;
      b.addEventListener('click', () => addHabit(s.name, s.emoji));
      els.starters.appendChild(b);
    });
  }

  function addHabit(name, emoji) {
    name = name.trim().replace(/\s+/g, ' ');
    if (!name) { els.hint.textContent = 'Give your habit a name first.'; return false; }
    if (state.habits.some((h) => h.name.toLowerCase() === name.toLowerCase())) { els.hint.textContent = 'You already track that one.'; return false; }
    if (state.habits.length >= 12) { els.hint.textContent = 'That is plenty. Remove one to add another.'; return false; }
    state.habits.push({ id: uid(), name, emoji, done: [] });
    els.hint.textContent = '';
    save(); render(); say(name + ' added');
    return true;
  }

  function toggle(id, day) {
    const h = state.habits.find((x) => x.id === id);
    if (!h || day > today()) return;
    const i = h.done.indexOf(day);
    if (i >= 0) h.done.splice(i, 1); else h.done.push(day);
    save(); render(id + ':' + day);
    say(h.name + (i >= 0 ? ' unticked ' : ' done ') + fmt(day));
  }

  function remove(id) {
    if (armed !== id) {
      armed = id; clearTimeout(armTimer);
      armTimer = setTimeout(() => { armed = null; render(); }, 3000);
      render(); return;
    }
    clearTimeout(armTimer); armed = null;
    state.habits = state.habits.filter((h) => h.id !== id);
    save(); render(); say('Habit removed');
  }

  function render(justKey) {
    const days = windowDays();
    const t = today();
    els.habits.innerHTML = '';
    els.empty.hidden = state.habits.length > 0;

    let ticks = 0;
    state.habits.forEach((h) => {
      const set = new Set(h.done);
      days.forEach((d) => { if (set.has(d)) ticks++; });
      const streak = streakOf(h);
      const li = document.createElement('li');
      li.className = 'habit card';
      li.dataset.id = h.id;
      const cells = days.map((d) => {
        const o = fromNum(d);
        const on = set.has(d);
        const future = d > t;
        return '<button type="button" class="day' + (d === t ? ' is-today' : '') + (justKey === h.id + ':' + d ? ' just' : '') + '" data-day="' + d + '" aria-pressed="' + on + '"' + (future ? ' disabled' : '') +
          ' aria-label="' + h.name + ', ' + DOW[o.dow] + ' ' + fmt(d) + '"><small>' + DOW[o.dow].slice(0, 3) + '</small><b>' + o.date + '</b><i>' + CHECK + '</i></button>';
      }).join('');
      li.innerHTML =
        '<div class="habit__top"><div class="habit__emoji" aria-hidden="true"></div><div class="habit__info"><p class="habit__name"></p>' +
        '<p class="habit__meta"><span class="streak' + (streak ? '' : ' cold') + '">' + FLAME + '<span>' + streak + ' day' + (streak === 1 ? '' : 's') + '</span></span>' +
        '<span>Best ' + bestOf(h) + '</span><span>' + h.done.length + ' total</span></p></div>' +
        '<button type="button" class="del' + (armed === h.id ? ' sure' : '') + '" data-del="1" aria-label="Remove ' + '">' + (armed === h.id ? 'Sure?' : 'Remove') + '</button></div>' +
        '<div class="days">' + cells + '</div>';
      li.querySelector('.habit__emoji').textContent = h.emoji;
      li.querySelector('.habit__name').textContent = h.name;
      li.querySelector('.del').setAttribute('aria-label', 'Remove ' + h.name);
      els.habits.appendChild(li);
    });

    const possible = state.habits.length * days.filter((d) => d <= t).length;
    const pct = possible ? Math.round((ticks / possible) * 100) : 0;
    els.pct.textContent = pct + '%';
    els.ringBar.style.strokeDashoffset = String(100 - pct);
    els.ring.classList.toggle('full', pct === 100 && possible > 0);
    els.tick.textContent = ticks + ' of ' + possible + ' ticks';
    els.range.textContent = offset === 0 ? 'Last 7 days' : fmt(days[0]) + ' to ' + fmt(days[6]);
    els.next.disabled = offset === 0;
    els.today.disabled = offset === 0;
  }

  els.habits.addEventListener('click', (ev) => {
    const li = ev.target.closest('.habit');
    if (!li) return;
    const del = ev.target.closest('[data-del]');
    if (del) { remove(li.dataset.id); return; }
    const day = ev.target.closest('.day');
    if (day && !day.disabled) toggle(li.dataset.id, Number(day.dataset.day));
  });

  els.form.addEventListener('submit', (ev) => {
    ev.preventDefault();
    if (addHabit(els.name.value, chosen)) { els.name.value = ''; els.name.focus(); }
  });

  els.prev.addEventListener('click', () => { offset = Math.min(offset + 1, 52); render(); });
  els.next.addEventListener('click', () => { offset = Math.max(offset - 1, 0); render(); });
  els.today.addEventListener('click', () => { offset = 0; render(); });

  function setTheme(t) {
    document.documentElement.setAttribute('data-theme', t);
    const m = document.querySelector('meta[name="theme-color"]');
    if (m) m.content = t === 'light' ? '#fff4ea' : '#1c0a22';
    try { localStorage.setItem(THEME_KEY, t); } catch (e) { /* ignore */ }
  }
  els.theme.addEventListener('click', () => {
    setTheme(document.documentElement.getAttribute('data-theme') === 'light' ? 'dark' : 'light');
  });

  let savedTheme = null;
  try { savedTheme = localStorage.getItem(THEME_KEY); } catch (e) { /* ignore */ }
  setTheme(savedTheme || (window.matchMedia && matchMedia('(prefers-color-scheme: light)').matches ? 'light' : 'dark'));

  buildEmojis();
  buildStarters();
  render();

  // small hook so the app can be driven in automated checks
  window.__habits = {
    state: () => JSON.parse(JSON.stringify(state)),
    today,
    seed(list) {
      const t = today();
      state = { habits: list.map((h, i) => ({ id: 's' + i, name: h.name, emoji: h.emoji, done: h.back.map((b) => t - b) })) };
      save(); offset = 0; render();
    },
    reset() { state = { habits: [] }; offset = 0; save(); render(); }
  };
})();
