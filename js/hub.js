// The project hub on projects.html: loads projects.json and lets people search, filter by tag
// and status, and sort. Everything from projects.json is put on the page as plain text, never as HTML.
(function () {
  'use strict';
  var grid = document.getElementById('hub-grid');
  if (!grid) return;

  var els = {
    search: document.getElementById('hub-search'),
    tags: document.getElementById('hub-tags'),
    status: document.querySelectorAll('[data-status]'),
    founder: document.getElementById('hub-founder'),
    sort: document.getElementById('hub-sort'),
    count: document.getElementById('hub-count'),
    clear: document.getElementById('hub-clear'),
    empty: document.getElementById('hub-empty')
  };
  var STATUS = { 'idea': 'IDEA', 'in-progress': 'IN PROGRESS', 'live': 'LIVE' };
  var state = { q: '', tag: '', status: '', founderOnly: false, sort: 'new' };
  var all = [], founder = 'gyropalah';

  function https(u) {
    try { var x = new URL(u); return x.protocol === 'https:' ? x.href : null; } catch (e) { return null; }
  }
  function el(tag, cls, text) {
    var e = document.createElement(tag);
    if (cls) e.className = cls;
    if (text != null) e.textContent = text;
    return e;
  }
  function clean(p) {
    if (!p || typeof p.title !== 'string' || typeof p.id !== 'string' || typeof p.summary !== 'string') return null;
    if (!Array.isArray(p.sources) || !p.sources.length) return null; // no sources, no listing
    return {
      id: p.id, title: p.title, summary: p.summary,
      author: /^[A-Za-z0-9-]{1,39}$/.test(p.author || '') ? p.author : 'unknown',
      status: STATUS[p.status] ? p.status : 'idea',
      tags: Array.isArray(p.tags) ? p.tags.filter(function (t) { return typeof t === 'string'; }).slice(0, 6) : [],
      url: p.url ? https(p.url) : null,
      repo: p.repo ? https(p.repo) : null,
      sources: p.sources.filter(function (s) { return s && typeof s.title === 'string'; }),
      added: typeof p.added === 'string' ? p.added : '',
      sketch: Number.isInteger(p.sketch) ? p.sketch : null
    };
  }

  function matches(p) {
    if (state.tag && p.tags.indexOf(state.tag) < 0) return false;
    if (state.status && p.status !== state.status) return false;
    if (state.founderOnly && p.author !== founder) return false;
    if (state.q) {
      var hay = (p.title + ' ' + p.summary + ' ' + p.author + ' ' + p.tags.join(' ')).toLowerCase();
      var words = state.q.toLowerCase().split(/\s+/).filter(Boolean);
      for (var i = 0; i < words.length; i++) if (hay.indexOf(words[i]) < 0) return false;
    }
    return true;
  }

  function card(p, n) {
    var a = el('article', 'card' + (p.author === founder ? ' is-founder' : ''));
    a.id = 'p-' + p.id;
    var top = el('div', 'card-top');
    top.appendChild(el('span', 'num', String(n).padStart(2, '0')));
    var badges = el('span', 'badges');
    badges.appendChild(el('span', 'badge st-' + p.status, STATUS[p.status]));
    if (p.author === founder) badges.appendChild(el('span', 'badge fd', 'FOUNDER'));
    top.appendChild(badges);
    a.appendChild(top);
    a.appendChild(el('h3', null, p.title));
    var by = el('div', 'by', 'by ');
    var who = el('a', null, '@' + p.author);
    who.href = 'https://github.com/' + p.author; who.target = '_blank'; who.rel = 'noopener noreferrer';
    by.appendChild(who);
    a.appendChild(by);
    a.appendChild(el('p', 'sum', p.summary));
    if (p.tags.length) {
      var chips = el('div', 'chips');
      p.tags.forEach(function (t) {
        var b = el('button', 'chip' + (state.tag === t ? ' on' : ''), '#' + t);
        b.type = 'button';
        b.addEventListener('click', function () { setTag(state.tag === t ? '' : t); });
        chips.appendChild(b);
      });
      a.appendChild(chips);
    }
    var src = el('details', 'srcs');
    src.appendChild(el('summary', null, 'SOURCES · ' + p.sources.length));
    var ol = el('ol');
    p.sources.forEach(function (s) {
      var li = el('li'), u = s.url ? https(s.url) : null;
      if (u) { var l = el('a', null, s.title + ' ↗'); l.href = u; l.target = '_blank'; l.rel = 'noopener noreferrer'; li.appendChild(l); }
      else li.textContent = s.title;
      ol.appendChild(li);
    });
    src.appendChild(ol);
    a.appendChild(src);
    var foot = el('div', 'card-foot');
    if (p.url) { var o = el('a', 'go', 'OPEN PROJECT ↗'); o.href = p.url; o.target = '_blank'; o.rel = 'noopener noreferrer'; foot.appendChild(o); }
    if (p.repo) { var r = el('a', null, 'CODE ↗'); r.href = p.repo; r.target = '_blank'; r.rel = 'noopener noreferrer'; foot.appendChild(r); }
    if (p.sketch != null) {
      var k = el('a', null, 'SEE THE SKETCH ↓'); k.href = '#founder';
      k.addEventListener('click', function () { if (window.tekyonPick) window.tekyonPick(p.sketch); });
      foot.appendChild(k);
    }
    if (!p.url && p.status === 'idea') foot.appendChild(el('span', 'note', 'NOT BUILT YET'));
    a.appendChild(foot);
    return a;
  }

  function addCard() {
    var a = el('a', 'card add');
    a.href = 'submit.html';
    a.appendChild(el('span', 'plus', '+'));
    a.appendChild(el('h3', null, 'Add yours'));
    a.appendChild(el('p', 'sum', 'Built something about orbits or spaceflight? List it here, with your sources.'));
    a.appendChild(el('span', 'go', 'HOW TO SUBMIT →'));
    return a;
  }

  function tagButtons() {
    var counts = {};
    all.forEach(function (p) { p.tags.forEach(function (t) { counts[t] = (counts[t] || 0) + 1; }); });
    var names = Object.keys(counts).sort(function (x, y) { return counts[y] - counts[x] || x.localeCompare(y); });
    els.tags.textContent = '';
    var mk = function (t, label) {
      var b = el('button', 'chip' + (state.tag === t ? ' on' : ''), label);
      b.type = 'button';
      b.setAttribute('aria-pressed', state.tag === t ? 'true' : 'false');
      b.addEventListener('click', function () { setTag(t); });
      els.tags.appendChild(b);
    };
    mk('', 'ALL TAGS');
    names.forEach(function (t) { mk(t, '#' + t + ' ' + counts[t]); });
  }

  function render() {
    var list = all.filter(matches);
    list.sort(state.sort === 'az'
      ? function (x, y) { return x.title.localeCompare(y.title); }
      : function (x, y) { return y.added.localeCompare(x.added) || all.indexOf(x) - all.indexOf(y); });
    grid.textContent = '';
    list.forEach(function (p) { grid.appendChild(card(p, all.indexOf(p) + 1)); });
    grid.appendChild(addCard());
    var filtered = state.q || state.tag || state.status || state.founderOnly;
    els.count.textContent = list.length + (list.length === 1 ? ' PROJECT' : ' PROJECTS') + (filtered ? ' MATCH' : '');
    els.clear.hidden = !filtered;
    els.empty.hidden = list.length > 0;
    els.status.forEach(function (b) {
      var on = b.getAttribute('data-status') === state.status;
      b.classList.toggle('on', on); b.setAttribute('aria-pressed', on ? 'true' : 'false');
    });
    els.founder.classList.toggle('on', state.founderOnly);
    els.founder.setAttribute('aria-pressed', state.founderOnly ? 'true' : 'false');
    tagButtons();
  }

  function setTag(t) { state.tag = t; render(); }
  function reset() { state.q = ''; state.tag = ''; state.status = ''; state.founderOnly = false; els.search.value = ''; }

  els.search.addEventListener('input', function () { state.q = els.search.value.trim(); render(); });
  els.status.forEach(function (b) { b.addEventListener('click', function () { state.status = b.getAttribute('data-status'); render(); }); });
  els.founder.addEventListener('click', function () { state.founderOnly = !state.founderOnly; render(); });
  els.sort.addEventListener('change', function () { state.sort = els.sort.value; render(); });
  els.clear.addEventListener('click', function () { reset(); render(); els.search.focus(); });
  document.getElementById('hub-empty-clear').addEventListener('click', function () { reset(); render(); });

  // projects.html#p=some-id opens with that project highlighted (the rocks on the home page link here)
  function focusFromHash() {
    var m = /^#p=([a-z0-9-]+)$/.exec(window.location.hash);
    if (!m) return;
    reset(); render();
    var c = document.getElementById('p-' + m[1]);
    if (!c) return;
    c.scrollIntoView({ block: 'center', behavior: window.matchMedia('(prefers-reduced-motion: reduce)').matches ? 'auto' : 'smooth' });
    c.classList.remove('hit'); void c.offsetWidth; c.classList.add('hit');
  }
  window.addEventListener('hashchange', focusFromHash);

  fetch('projects.json', { cache: 'no-cache' })
    .then(function (r) { if (!r.ok) throw new Error(r.status); return r.json(); })
    .then(function (d) {
      if (d && typeof d.founder === 'string') founder = d.founder;
      all = (d && Array.isArray(d.projects) ? d.projects : []).map(clean).filter(Boolean);
      render();
      focusFromHash();
    })
    .catch(function () {
      els.count.textContent = 'COULD NOT LOAD THE PROJECT LIST';
      grid.textContent = '';
      grid.appendChild(addCard());
    });
})();
