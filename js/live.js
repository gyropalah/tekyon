// Live satellites for the home globe.
// Downloads orbital elements (TLEs) from CelesTrak, works out where each satellite is
// right now with satellite.js, and hands the positions to the engine once a second.
// If anything fails (offline, blocked, CelesTrak down) the globe keeps its simulated layout.
(function () {
  'use strict';

  // kind: 0 GPS, 1 Galileo, 2 Starlink, 3 geostationary, 4 crewed stations
  var GROUPS = [
    { group: 'gps-ops', kind: 0, max: 40, label: 'GPS' },
    { group: 'galileo', kind: 1, max: 40, label: 'GALILEO' },
    { group: 'starlink', kind: 2, max: 360, label: 'STARLINK' },
    { group: 'geo', kind: 3, max: 120, label: 'GEO' },
    { group: 'stations', kind: 4, max: 12, label: 'STATIONS' }
  ];
  var CACHE_KEY = 'tekyon-tle-v1';
  var CACHE_HOURS = 6; // CelesTrak updates a few times a day, so there is no point asking more often

  function url(group) {
    return 'https://celestrak.org/NORAD/elements/gp.php?GROUP=' + group + '&FORMAT=tle';
  }

  function parseTle(text, kind, max) {
    var lines = text.split(/\r?\n/).map(function (l) { return l.trim(); }).filter(Boolean);
    var out = [];
    for (var i = 0; i + 2 < lines.length + 1 && out.length < max; i += 3) {
      var name = lines[i], l1 = lines[i + 1], l2 = lines[i + 2];
      if (!l1 || !l2 || l1[0] !== '1' || l2[0] !== '2') continue;
      out.push({ name: name, l1: l1, l2: l2, kind: kind });
    }
    return out;
  }

  function loadCache() {
    try {
      var c = JSON.parse(localStorage.getItem(CACHE_KEY) || 'null');
      if (c && Date.now() - c.t < CACHE_HOURS * 3600e3 && c.sats && c.sats.length) return c;
    } catch (e) { /* storage blocked: just download */ }
    return null;
  }

  function saveCache(c) {
    try { localStorage.setItem(CACHE_KEY, JSON.stringify(c)); } catch (e) { /* full or blocked */ }
  }

  function download() {
    return Promise.all(GROUPS.map(function (g) {
      return fetch(url(g.group))
        .then(function (r) { if (!r.ok) throw new Error(r.status); return r.text(); })
        .then(function (t) { return parseTle(t, g.kind, g.max); })
        .catch(function () { return []; });
    })).then(function (lists) {
      var sats = [].concat.apply([], lists);
      if (!sats.length) throw new Error('no data');
      var c = { t: Date.now(), sats: sats };
      saveCache(c);
      return c;
    });
  }

  window.startLiveSatellites = function (engine) {
    if (!window.satellite || !window.fetch) return;
    var sat = window.satellite;
    var cached = loadCache();
    (cached ? Promise.resolve(cached) : download()).then(function (c) {
      var recs = [];
      c.sats.forEach(function (q) {
        try { recs.push({ name: q.name, kind: q.kind, rec: sat.twoline2satrec(q.l1, q.l2) }); } catch (e) { /* bad line */ }
      });
      if (!recs.length) return;
      var counts = [0, 0, 0, 0, 0];
      recs.forEach(function (r) { counts[r.kind]++; });
      var summary = GROUPS.filter(function (g) { return counts[g.kind]; })
        .map(function (g) { return g.label + ' ' + counts[g.kind]; }).join(' · ');
      var d = new Date(c.t);
      var stamp = String(d.getUTCHours()).padStart(2, '0') + ':' + String(d.getUTCMinutes()).padStart(2, '0') + ' UTC';

      function update() {
        var now = new Date(), gmst = sat.gstime(now), pos = [];
        for (var i = 0; i < recs.length; i++) {
          var pv = sat.propagate(recs[i].rec, now);
          if (!pv || !pv.position) continue;
          var geo = sat.eciToGeodetic(pv.position, gmst);
          if (!isFinite(geo.height) || geo.height < 100) continue;
          pos.push({ name: recs[i].name, kind: recs[i].kind, lat: geo.latitude, lon: geo.longitude, h: geo.height });
        }
        engine.live = { pos: pos, summary: summary, stamp: stamp };
        engine.kick();
      }
      update();
      // satellites move slowly at this scale, so once a second is plenty and keeps the page light
      setInterval(update, 1000);
    }).catch(function () { /* stay on the simulated layout */ });
  };
})();
