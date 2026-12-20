// Connects the drawing engine to the canvases on this page, and adds the small page behaviours:
// the project picker, the fade-in as you scroll, the live satellites on the home page,
// and the home page's Moon and rocks that link to the projects.
(function () {
  'use strict';
  var root = document.documentElement;
  root.classList.add('js');

  var engine = new Engine({ studioName: 'Tekyon', palette: 'Orange / Teal', fleet: 'On' });
  var v = engine.renderVals();
  engine.backdrop = true;
  engine.pageLabel = document.body.getAttribute('data-label') || '';
  // the other pages show their own body (moon, mars, jupiter or voyager) in the backdrop instead of Earth
  engine.bodyKind = document.body.getAttribute('data-body') || null;

  document.querySelectorAll('canvas[data-scene]').forEach(function (cv) {
    var i = +cv.getAttribute('data-scene');
    v['set' + i](cv);
    if (i === 1) {
      // the backdrop sits behind everything, so it follows the pointer over the whole window
      window.addEventListener('pointermove', v.mv1, { passive: true });
      document.addEventListener('pointerleave', v.lv1);
      window.addEventListener('blur', function () { v.lv1({}); });
      return;
    }
    cv.addEventListener('pointermove', v['mv' + i], { passive: true });
    cv.addEventListener('pointerleave', v['lv' + i]);
    if (i === 0) {
      cv.addEventListener('pointerdown', v.dn0);
      cv.addEventListener('keydown', v.key0);
    }
  });

  // projects page: one list, one demo, one code block that follow the picked project
  var picks = document.querySelectorAll('[data-pick]');
  if (picks.length) {
    var files = ['pseudocode', 'pseudocode', 'pseudocode', 'pseudocode', 'pseudocode'];
    var demo = document.querySelector('canvas[data-scene="4"]');
    var codeEl = document.getElementById('code');
    var fileEl = document.getElementById('code-file');
    var descEl = document.getElementById('project-desc');
    var show = function (state) {
      var sel = state.sel;
      var vals = engine.renderVals();
      picks.forEach(function (b) {
        var on = +b.getAttribute('data-pick') === sel;
        b.classList.toggle('on', on);
        b.setAttribute('aria-pressed', on ? 'true' : 'false');
      });
      if (demo) demo.setAttribute('aria-label', vals.vizLabel);
      if (codeEl) codeEl.textContent = vals.code;
      if (fileEl) fileEl.textContent = files[sel];
      var src = picks[sel] && picks[sel].getAttribute('data-desc');
      if (descEl && src) descEl.textContent = src;
    };
    engine.onState = show;
    // the project cards' "see the sketch" links pick that project here
    window.tekyonPick = function (i) { var f = v['pick' + i]; if (f) f(); };
    picks.forEach(function (b) {
      var i = +b.getAttribute('data-pick');
      var pick = v['pick' + i];
      b.addEventListener('mouseenter', pick);
      b.addEventListener('focus', pick);
      b.addEventListener('click', pick);
    });
    show(engine.state);
  }

  engine.componentDidMount();
  window.addEventListener('scroll', function () { engine.kick(); }, { passive: true });

  // live satellites, only where the globe is
  if (document.querySelector('canvas[data-scene="0"]') && window.startLiveSatellites) window.startLiveSatellites(engine);

  // home page: each floating rock opens one project, the Moon opens the projects page
  if (document.querySelector('canvas[data-scene="0"]') && window.fetch) {
    fetch('projects.json', { cache: 'no-cache' })
      .then(function (r) { return r.ok ? r.json() : null; })
      .then(function (d) {
        var list = d && Array.isArray(d.projects) ? d.projects : [];
        engine.hubLinks = list.filter(function (p) {
          return p && typeof p.id === 'string' && /^[a-z0-9-]+$/.test(p.id) && typeof p.title === 'string' && Array.isArray(p.sources) && p.sources.length;
        }).map(function (p) { return { id: p.id, title: p.title }; });
      })
      .catch(function () {});
  }

  // sections fade up as they come into view
  var items = document.querySelectorAll('.rv');
  var still = window.matchMedia && window.matchMedia('(prefers-reduced-motion: reduce)').matches;
  if (!('IntersectionObserver' in window) || still) {
    items.forEach(function (el) { el.classList.add('in'); });
  } else {
    var io = new IntersectionObserver(function (entries) {
      entries.forEach(function (e) { if (e.isIntersecting) { e.target.classList.add('in'); io.unobserve(e.target); } });
    }, { rootMargin: '0px 0px -8% 0px' });
    items.forEach(function (el) { io.observe(el); });
  }

  var year = document.getElementById('year');
  if (year) year.textContent = String(new Date().getFullYear());
})();
