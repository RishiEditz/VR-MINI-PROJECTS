(() => {
  'use strict';

  const KEY = 'vr-markdown-previewer-v1';
  const THEME_KEY = 'vr-markdown-previewer-theme';
  const SAMPLE = [
    '# Hello, Markdown!',
    '',
    'Write on the **left** and watch the page build itself on the *right*.',
    '',
    '## Try these',
    '',
    '- Headings with `#`',
    '- **Bold**, *italic* and ~~strikethrough~~',
    '- [Links](https://example.com)',
    '',
    '> A good note is a short note.',
    '',
    '```',
    'const hi = "markdown";',
    '```'
  ].join('\n');

  const $ = (id) => document.getElementById(id);
  const src = $('src');
  const out = $('out');

  // ---------- the converter ----------
  const esc = (s) => s.replace(/&/g, '&amp;').replace(/</g, '&lt;').replace(/>/g, '&gt;').replace(/"/g, '&quot;');
  const safeUrl = (u) => /^(https?:\/\/|mailto:|#|\/)/i.test(u);

  function inline(text) {
    const stash = [];
    const hold = (html) => '\u0000' + (stash.push(html) - 1) + '\u0000';
    let s = text.replace(/`([^`]+)`/g, (_, c) => hold('<code>' + esc(c) + '</code>'));
    s = s.replace(/\[([^\]]+)\]\(([^)\s]+)\)/g, (m, label, url) => {
      const u = url.replace(/&amp;/g, '&');
      if (!safeUrl(u)) return m;
      return hold('<a href="' + esc(u) + '" target="_blank" rel="noopener noreferrer">' + inline(label) + '</a>');
    });
    s = esc(s);
    s = s.replace(/\*\*(.+?)\*\*/g, '<strong>$1</strong>')
         .replace(/__(.+?)__/g, '<strong>$1</strong>')
         .replace(/~~(.+?)~~/g, '<del>$1</del>')
         .replace(/\*(?!\s)(.+?)(?<!\s)\*/g, '<em>$1</em>')
         .replace(/(^|[^\w])_(?!\s)(.+?)(?<!\s)_(?![\w])/g, '$1<em>$2</em>');
    return s.replace(/\u0000(\d+)\u0000/g, (_, i) => stash[+i]);
  }

  const LIST = /^(\s*)([-*+]|\d+[.)])\s+(.*)$/;

  function buildList(items) {
    let html = '';
    const stack = [];
    const body = (t) => {
      const m = /^\[( |x|X)\]\s+(.*)$/.exec(t);
      if (m) return '<input type="checkbox" disabled' + (m[1] === ' ' ? '' : ' checked') + '> ' + inline(m[2]);
      return inline(t);
    };
    const liOpen = (t) => (/^\[( |x|X)\]\s/.test(t) ? '<li class="task">' : '<li>');
    for (const it of items) {
      while (stack.length && it.indent < stack[stack.length - 1].indent) html += '</li></' + stack.pop().tag + '>';
      const top = stack[stack.length - 1];
      if (!top || it.indent > top.indent) {
        const tag = it.ordered ? 'ol' : 'ul';
        html += '<' + tag + '>' + liOpen(it.text) + body(it.text);
        stack.push({ tag, indent: it.indent });
      } else {
        html += '</li>' + liOpen(it.text) + body(it.text);
      }
    }
    while (stack.length) html += '</li></' + stack.pop().tag + '>';
    return html;
  }

  function blocks(md) {
    const lines = md.replace(/\r\n?/g, '\n').split('\n');
    let html = '';
    let para = [];
    const flush = () => {
      if (para.length) {
        html += '<p>' + para.map((l, i) => inline(l.replace(/\s{2,}$/, '')) + (/\s{2,}$/.test(l) && i < para.length - 1 ? '<br>' : '')).join(' ').replace(/<br> /g, '<br>') + '</p>';
        para = [];
      }
    };
    for (let i = 0; i < lines.length; i++) {
      const line = lines[i];
      const fence = /^\s*(```|~~~)\s*([\w+-]*)\s*$/.exec(line);
      if (fence) {
        flush();
        const code = [];
        i++;
        while (i < lines.length && !/^\s*(```|~~~)\s*$/.test(lines[i])) code.push(lines[i++]);
        html += '<pre><code>' + esc(code.join('\n')) + '</code></pre>';
        continue;
      }
      if (/^\s*$/.test(line)) { flush(); continue; }
      const h = /^(#{1,6})\s+(.*?)\s*#*\s*$/.exec(line);
      if (h) { flush(); html += '<h' + h[1].length + '>' + inline(h[2]) + '</h' + h[1].length + '>'; continue; }
      if (/^\s*([-*_])(\s*\1){2,}\s*$/.test(line)) { flush(); html += '<hr>'; continue; }
      if (/^\s*>/.test(line)) {
        flush();
        const q = [];
        while (i < lines.length && /^\s*>/.test(lines[i])) q.push(lines[i++].replace(/^\s*>\s?/, ''));
        i--;
        html += '<blockquote>' + blocks(q.join('\n')) + '</blockquote>';
        continue;
      }
      if (LIST.test(line)) {
        flush();
        const items = [];
        while (i < lines.length && LIST.test(lines[i])) {
          const m = LIST.exec(lines[i]);
          items.push({ indent: m[1].replace(/\t/g, '  ').length, ordered: /\d/.test(m[2]), text: m[3] });
          i++;
        }
        i--;
        html += buildList(items);
        continue;
      }
      para.push(line);
    }
    flush();
    return html;
  }

  const toHtml = (md) => blocks(md);

  // ---------- storage ----------
  const load = (k) => { try { return localStorage.getItem(k); } catch { return null; } };
  const save = (k, v) => { try { localStorage.setItem(k, v); return true; } catch { return false; } };

  // ---------- render and stats ----------
  const words = $('words'), chars = $('chars'), read = $('read'), saved = $('saved');
  let saveTimer = 0;

  function render() {
    const text = src.value;
    out.innerHTML = text.trim() ? toHtml(text) : '<p class="empty">Nothing to preview yet. Start typing on the left.</p>';
    const w = text.trim() ? text.trim().split(/\s+/).length : 0;
    words.textContent = w;
    chars.textContent = text.length;
    read.textContent = w ? Math.max(1, Math.ceil(w / 200)) : 0;
  }

  function markSaving() {
    saved.textContent = 'Saving...';
    saved.classList.add('is-saving');
    clearTimeout(saveTimer);
    saveTimer = setTimeout(() => {
      const ok = save(KEY, src.value);
      saved.textContent = ok ? 'Saved' : 'Not saved';
      saved.classList.remove('is-saving');
    }, 350);
  }

  src.addEventListener('input', () => { render(); markSaving(); });

  // ---------- toolbar ----------
  function replace(start, end, text, selStart, selEnd) {
    src.focus();
    src.setSelectionRange(start, end);
    let done = false;
    try { done = document.execCommand('insertText', false, text); } catch { done = false; }
    if (!done) {
      src.setRangeText(text, start, end, 'end');
      src.dispatchEvent(new Event('input', { bubbles: true }));
    }
    src.setSelectionRange(selStart, selEnd);
  }

  function wrapSel(before, after, ph) {
    const a = src.selectionStart, b = src.selectionEnd;
    const sel = src.value.slice(a, b);
    const mid = sel || ph;
    replace(a, b, before + mid + after, a + before.length, a + before.length + mid.length);
  }

  function prefixLines(prefix, ph, numbered) {
    const v = src.value;
    let a = src.selectionStart, b = src.selectionEnd;
    const ls = v.lastIndexOf('\n', a - 1) + 1;
    let le = v.indexOf('\n', b);
    if (le < 0) le = v.length;
    const empty = v.slice(ls, le) === '';
    const chunk = empty ? ph : v.slice(ls, le);
    const lines = chunk.split('\n');
    const allOn = !empty && lines.every((l) => l.startsWith(prefix));
    const next = lines.map((l) => (allOn ? l.slice(prefix.length) : prefix + l)).join('\n');
    if (empty) replace(ls, le, next, ls + prefix.length, ls + next.length);
    else replace(ls, le, next, ls, ls + next.length);
  }

  function headingCycle() {
    const v = src.value;
    const a = src.selectionStart;
    const ls = v.lastIndexOf('\n', a - 1) + 1;
    let le = v.indexOf('\n', a);
    if (le < 0) le = v.length;
    const line = v.slice(ls, le);
    const m = /^(#{1,3})\s+/.exec(line);
    const level = m ? (m[1].length % 3) + 1 : 1;
    const body = line.replace(/^#{1,6}\s+/, '') || 'Heading';
    const next = '#'.repeat(level) + ' ' + body;
    replace(ls, le, next, ls + level + 1, ls + next.length);
  }

  const ACTIONS = {
    h: headingCycle,
    bold: () => wrapSel('**', '**', 'bold text'),
    italic: () => wrapSel('*', '*', 'italic text'),
    strike: () => wrapSel('~~', '~~', 'crossed out'),
    code: () => wrapSel('`', '`', 'code'),
    link: () => {
      const a = src.selectionStart, b = src.selectionEnd;
      const label = src.value.slice(a, b) || 'link text';
      const url = 'https://';
      const text = '[' + label + '](' + url + ')';
      const s = a + label.length + 3;
      replace(a, b, text, s, s + url.length);
    },
    ul: () => prefixLines('- ', 'List item'),
    task: () => prefixLines('- [ ] ', 'To do'),
    quote: () => prefixLines('> ', 'Quote')
  };

  document.querySelector('.toolbar').addEventListener('click', (e) => {
    const btn = e.target.closest('[data-act]');
    if (!btn) return;
    ACTIONS[btn.dataset.act]();
  });

  src.addEventListener('keydown', (e) => {
    if ((e.ctrlKey || e.metaKey) && !e.shiftKey && !e.altKey) {
      if (e.key === 'b' || e.key === 'B') { e.preventDefault(); ACTIONS.bold(); }
      if (e.key === 'i' || e.key === 'I') { e.preventDefault(); ACTIONS.italic(); }
    }
  });

  // ---------- actions ----------
  const toast = $('toast');
  let toastTimer = 0;
  function say(msg) {
    toast.textContent = msg;
    toast.hidden = false;
    toast.classList.add('show');
    clearTimeout(toastTimer);
    toastTimer = setTimeout(() => { toast.classList.remove('show'); toast.hidden = true; }, 1800);
  }

  async function copyText(text) {
    try { await navigator.clipboard.writeText(text); return true; } catch { /* fall through */ }
    const ta = document.createElement('textarea');
    ta.value = text;
    ta.style.position = 'fixed';
    ta.style.opacity = '0';
    document.body.appendChild(ta);
    ta.select();
    let ok = false;
    try { ok = document.execCommand('copy'); } catch { ok = false; }
    ta.remove();
    return ok;
  }

  $('copy').addEventListener('click', async () => {
    if (!src.value.trim()) { say('Nothing to copy yet'); return; }
    say((await copyText(toHtml(src.value))) ? 'HTML copied' : 'Could not copy');
  });

  $('dl').addEventListener('click', () => {
    const blob = new Blob([src.value], { type: 'text/markdown' });
    const url = URL.createObjectURL(blob);
    const a = document.createElement('a');
    a.href = url;
    a.download = 'notes.md';
    document.body.appendChild(a);
    a.click();
    a.remove();
    setTimeout(() => URL.revokeObjectURL(url), 1000);
    say('Saved as notes.md');
  });

  $('reset').addEventListener('click', () => {
    src.value = SAMPLE;
    render();
    markSaving();
    say('Back to the sample');
  });

  // ---------- theme ----------
  function setTheme(t) {
    document.documentElement.dataset.theme = t;
    save(THEME_KEY, t);
  }
  const stored = load(THEME_KEY);
  setTheme(stored || (window.matchMedia && matchMedia('(prefers-color-scheme: light)').matches ? 'light' : 'dark'));
  $('theme').addEventListener('click', () => setTheme(document.documentElement.dataset.theme === 'light' ? 'dark' : 'light'));

  // ---------- start ----------
  const prev = load(KEY);
  src.value = prev === null ? SAMPLE : prev;
  render();

  window.__md = { toHtml, set(v) { src.value = v; render(); markSaving(); }, flush() { clearTimeout(saveTimer); save(KEY, src.value); saved.textContent = 'Saved'; saved.classList.remove('is-saving'); } };
})();
