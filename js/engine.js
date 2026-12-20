// Tekyon site drawing engine: every canvas on the site is drawn from here.
// Scenes: 0 home globe, 1 page backdrop (with the Moon, Mars, Jupiter or Voyager on the other pages), 2 transfer demo, 4 project demo, 6 crew orbit.
class Engine {
  constructor(props) {
    this.props = props || {};
    this.state = { sel: 0 };
  }

  setState(o) {
    Object.assign(this.state, o);
    this.renderVals();
    if (this.onState) this.onState(this.state);
    this.kick();
  }

  ensure() {
    if (this._ready) return;
    this._ready = true;
    this.mu = 398600.4418; this.RE = 6371; this.R1 = 6771; this.RGEO = 42164;
    this.tgt = { r: 42164, th: -2.25, active: false, sx: 0, sy: 0, mode: 'idle', onGlobe: false };
    this.view = { ex: 0, ey: 0 };
    this.g = { cx: 0, cy: 0, Rp: 1, pitch: 0.95, roll: 0, spin: 0 };
    this.missions = []; this.log = []; this.burnCount = 0;
    this.demo = { r2: 42164 };
    this.sc = [];
    for (let i = 0; i < 9; i++) this.sc.push({ i, cv: null, ctx: null, W: 0, H: 0, dpr: 1, vis: true, ptr: { x: 0, y: 0, active: false } });
    // index 1, 3, 5, 7 are section backgrounds: their pointer comes from the whole section
    this.sets = this.sc.map((s) => (el) => {
      if (el === s.cv) return;
      if (s.cv) { if (this.ro) this.ro.unobserve(s.cv); if (this.io) this.io.unobserve(s.cv); }
      s.cv = el; s.ctx = null;
      if (el && this.mounted) this.hook(s);
    });
    this.mvs = this.sc.map((s) => (e) => {
      if (!s.cv) return;
      const r = s.cv.getBoundingClientRect();
      const k = s.cv.clientWidth / (r.width || 1);
      s.ptr.x = (e.clientX - r.left) * k; s.ptr.y = (e.clientY - r.top) * k; s.ptr.active = true;
      if (s.i === 0) { this.heroMove(); s.cv.style.cursor = this.linkAt(s.ptr.x, s.ptr.y) ? 'pointer' : 'crosshair'; }
      if (this.rm) this.drawScene(s, performance.now());
    });
    this.lvs = this.sc.map((s) => (e) => {
      if (e.pointerType && e.pointerType !== 'mouse') return;
      s.ptr.active = false;
      if (s.i === 0) { this.tgt.active = false; this.tgt.onGlobe = false; }
      if (this.rm) this.drawScene(s, performance.now());
    });
    this.onDown = (e) => {
      this.mvs[0](e);
      const s0 = this.sc[0], link = this.linkAt(s0.ptr.x, s0.ptr.y);
      if (link) { e.preventDefault(); window.location.href = link.href; return; }
      if (!this.tgt.onGlobe) this.burn();
    };
    this.onKey = (e) => {
      const k = e.key, t = this.tgt;
      if (k === 'ArrowUp') t.r = Math.min(400000, t.r * 1.08);
      else if (k === 'ArrowDown') t.r = Math.max(6600, t.r / 1.08);
      else if (k === 'ArrowLeft') t.th -= 0.08;
      else if (k === 'ArrowRight') t.th += 0.08;
      else if (k === 'Enter' || k === ' ') { e.preventDefault(); t.active = true; t.mode = 'key'; t.onGlobe = false; this.burn(); return; }
      else return;
      e.preventDefault(); t.active = true; t.mode = 'key'; t.onGlobe = false;
      if (this.rm) this.drawScene(this.sc[0], performance.now());
    };
    this.picks = [0, 1, 2, 3, 4].map((i) => () => { if (this.state.sel !== i) { this.selT = performance.now(); this.setState({ sel: i }); } });
    this.tick = (now) => {
      this.raf = 0;
      if (!this.mounted || this.rm) return;
      let any = false;
      for (const s of this.sc) if (s.ctx && s.vis) { this.drawScene(s, now); any = true; }
      if (any) this.raf = requestAnimationFrame(this.tick);
    };
  }

  componentDidMount() {
    this.ensure();
    this.mounted = true;
    this.mq = window.matchMedia('(prefers-reduced-motion: reduce)');
    this.rm = this.mq.matches;
    this.onMq = () => { this.rm = this.mq.matches; this.kick(); };
    if (this.mq.addEventListener) this.mq.addEventListener('change', this.onMq); else this.mq.addListener(this.onMq);
    this.ro = new ResizeObserver((en) => { for (const e of en) { const s = this.sc.find((q) => q.cv === e.target); if (s) this.resize(s); } this.kick(); });
    if ('IntersectionObserver' in window) {
      this.io = new IntersectionObserver((en) => { for (const e of en) { const s = this.sc.find((q) => q.cv === e.target); if (s) s.vis = e.isIntersecting; } this.kick(); });
    }
    for (const s of this.sc) if (s.cv) this.hook(s);
    this.kick();
  }

  componentDidUpdate() { this.kick(); }

  componentWillUnmount() {
    this.mounted = false;
    if (this.raf) cancelAnimationFrame(this.raf);
    this.raf = 0;
    if (this.ro) this.ro.disconnect();
    if (this.io) this.io.disconnect();
    if (this.mq) { if (this.mq.removeEventListener) this.mq.removeEventListener('change', this.onMq); else this.mq.removeListener(this.onMq); }
  }

  hook(s) {
    s.ctx = s.cv.getContext('2d');
    s.vis = true;
    if (this.ro) this.ro.observe(s.cv);
    if (this.io) this.io.observe(s.cv);
    this.resize(s);
  }

  kick() {
    if (!this.mounted) return;
    if (this.rm) { const now = performance.now(); for (const s of this.sc) if (s.ctx) this.drawScene(s, now); return; }
    if (!this.raf) this.raf = requestAnimationFrame(this.tick);
  }

  resize(s) {
    const cv = s.cv; if (!cv) return;
    const w = cv.clientWidth, h = cv.clientHeight;
    if (!w || !h) return;
    const dpr = Math.min(window.devicePixelRatio || 1, 2);
    cv.width = Math.round(w * dpr); cv.height = Math.round(h * dpr);
    s.W = w; s.H = h; s.dpr = dpr;
    if (s.i === 0) {
      const wide = w >= 900;
      this.base = wide ? { cx: w * 0.73, cy: h * 0.53, Rp: Math.min(w * 0.33, h * 0.39) } : { cx: w * 0.5, cy: h * 0.7, Rp: Math.min(w * 0.46, h * 0.25) };
      this.makeSky(s);
      this.buildDots(this.base.Rp);
    }
    if (this.rm) this.drawScene(s, performance.now());
  }

  // how far a section has come into view: 0 when its top meets the bottom of the window, 1 after 60% of a window more
  reveal(s) {
    if (this.rm || !s.cv) return 1;
    const top = s.cv.getBoundingClientRect().top;
    const vh = window.innerHeight || 900;
    return Math.max(0, Math.min(1, (vh - top) / (vh * 0.6)));
  }

  // ---------- shared drawing helpers ----------
  hexRgb(hex) {
    const h = String(hex || '#888888').replace('#', '');
    const f = h.length === 3 ? h.split('').map((x) => x + x).join('') : h;
    return [parseInt(f.slice(0, 2), 16) || 0, parseInt(f.slice(2, 4), 16) || 0, parseInt(f.slice(4, 6), 16) || 0];
  }
  rgba(hex, a) { const c = this.hexRgb(hex); return 'rgba(' + c[0] + ',' + c[1] + ',' + c[2] + ',' + a + ')'; }
  mono(px) { return px + 'px "IBM Plex Mono", ui-monospace, monospace'; }

  text(c, s, x, y, color, align, font) {
    c.font = font || this.mono(11);
    c.textAlign = align || 'left';
    c.fillStyle = color; c.fillText(s, x, y);
    c.textAlign = 'left';
  }

  arrow(c, x1, y1, x2, y2, color) {
    const a = Math.atan2(y2 - y1, x2 - x1);
    c.strokeStyle = color; c.lineWidth = 1.3; c.beginPath();
    c.moveTo(x1, y1); c.lineTo(x2, y2);
    c.moveTo(x2, y2); c.lineTo(x2 - 8 * Math.cos(a - 0.4), y2 - 8 * Math.sin(a - 0.4));
    c.moveTo(x2, y2); c.lineTo(x2 - 8 * Math.cos(a + 0.4), y2 - 8 * Math.sin(a + 0.4));
    c.stroke();
  }

  dotGrid(s, sec) {
    const c = s.ctx, th = this.theme, step = 40;
    const p = s.ptr;
    c.fillStyle = this.rgba(th.ink, 0.07);
    c.beginPath();
    const oy = step / 2 - (((s.top || 0) % step) + step) % step;
    for (let x = step / 2; x < s.W; x += step) for (let y = oy; y < s.H; y += step) c.rect(x - 0.6, y - 0.6, 1.2, 1.2);
    c.fill();
    if (p.active) {
      const R = 150;
      for (let x = step / 2; x < s.W; x += step) for (let y = oy; y < s.H; y += step) {
        const d = Math.hypot(x - p.x, y - p.y);
        if (d > R) continue;
        const k = 1 - d / R;
        c.fillStyle = this.rgba(th.teal, 0.55 * k);
        const sz = 1.2 + 2.2 * k;
        c.fillRect(x - sz / 2, y - sz / 2, sz, sz);
      }
    }
  }

  // where this canvas sits on the page, and how far the page has scrolled
  place(s) {
    this.scroll = this.rm ? 0 : Math.max(0, window.scrollY || 0);
    // the fixed backdrop drifts at half the page speed, which reads as depth
    s.top = s.i === 1 ? this.scroll * 0.5 : 0;
  }

  // slow coloured haze laid out along the whole page, so every section sits in the same space
  nebula(s, sec) {
    const c = s.ctx, th = this.theme, W = s.W, H = s.H;
    if (!this.clouds) {
      const r = this.rnd(777);
      this.clouds = [];
      for (let k = 0; k < 14; k++) this.clouds.push({ fx: r(), y: 200 + k * 330 + r() * 160, r: 260 + r() * 300, col: k % 3 === 1 ? 'accent' : 'teal', a: 0.05 + r() * 0.05, ph: r() * 6.28 });
    }
    for (const cl of this.clouds) {
      const y = cl.y - s.top - this.scroll * 0.18 + Math.sin(sec * 0.04 + cl.ph) * 30;
      const R = cl.r * (1 + 0.08 * Math.sin(sec * 0.07 + cl.ph));
      if (y + R < 0 || y - R > H) continue;
      const x = cl.fx * W + Math.sin(sec * 0.03 + cl.ph * 2) * 60;
      const g = c.createRadialGradient(x, y, 0, x, y, R);
      g.addColorStop(0, this.rgba(th[cl.col], cl.a)); g.addColorStop(0.55, this.rgba(th[cl.col], cl.a * 0.35)); g.addColorStop(1, this.rgba(th[cl.col], 0));
      c.fillStyle = g; c.fillRect(x - R, y - R, R * 2, R * 2);
    }
    // light from the planet above spills into the first section
    if (this.g && this.base && s.top > 0 && s.top < 2000) {
      const gy = this.g.cy - s.top, R = this.g.Rp * 1.5;
      if (gy + R > 0) {
        const g = c.createRadialGradient(this.g.cx, gy, this.g.Rp * 0.6, this.g.cx, gy, R);
        g.addColorStop(0, this.rgba(th.teal, 0.1)); g.addColorStop(1, this.rgba(th.teal, 0));
        c.fillStyle = g; c.fillRect(0, 0, W, Math.min(H, gy + R));
      }
    }
  }

  // three layers of stars that slide at different speeds as the page scrolls
  starLayer(s, sec) {
    const c = s.ctx, th = this.theme, W = s.W, H = s.H;
    if (!s.stars || s.starW !== W || s.starH !== H) {
      const r = this.rnd(4000 + s.i * 97);
      s.stars = []; s.starW = W; s.starH = H;
      for (let k = 0; k < Math.round(W * H / 5200); k++) s.stars.push({ x: r() * W, y: r() * H, z: 0.2 + r() * 0.8, ph: r() * 6.28 });
    }
    const p = s.ptr;
    const px = p.active ? (p.x - W / 2) / W : 0;
    s.ex = (s.ex || 0) + (px - (s.ex || 0)) * (this.rm ? 1 : 0.05);
    for (const st of s.stars) {
      const tw = this.rm ? 0.6 : 0.45 + 0.4 * Math.sin(sec * 1.3 + st.ph);
      const y = (((st.y - this.scroll * st.z * 0.22) % H) + H) % H;
      const x = st.x - s.ex * 26 * st.z;
      c.fillStyle = this.rgba(th.ink, 0.2 + 0.5 * tw * st.z);
      const sz = st.z > 0.85 ? 1.8 : 1.1;
      c.fillRect(x, y, sz, sz);
    }
  }

  lineX(W) { return W >= 900 ? W - 30 : W - 12; }

  // the one teal trajectory that runs down the whole page
  trajectory(s, pts, sec, label) {
    const c = s.ctx, th = this.theme;
    const poly = [];
    for (let k = 0; k < pts.length - 1; k++) {
      const [x0, y0] = pts[k], [x3, y3] = pts[k + 1];
      const dy = (y3 - y0) * 0.5;
      for (let j = 0; j <= 40; j++) {
        const t = j / 40, u = 1 - t;
        poly.push([u * u * u * x0 + 3 * u * u * t * x0 + 3 * u * t * t * x3 + t * t * t * x3, u * u * u * y0 + 3 * u * u * t * (y0 + dy) + 3 * u * t * t * (y3 - dy) + t * t * t * y3]);
      }
    }
    const len = [0];
    for (let k = 1; k < poly.length; k++) len.push(len[k - 1] + Math.hypot(poly[k][0] - poly[k - 1][0], poly[k][1] - poly[k - 1][1]));
    const L = len[len.length - 1] || 1;
    c.strokeStyle = this.rgba(th.teal, 0.42); c.lineWidth = 1.2; c.beginPath();
    poly.forEach((q, k) => (k ? c.lineTo(q[0], q[1]) : c.moveTo(q[0], q[1])));
    c.stroke();
    // ticks every 40 px along the line, like a ruler
    c.strokeStyle = this.rgba(th.teal, 0.3); c.beginPath();
    let next = 0;
    for (let k = 1; k < poly.length; k++) {
      while (len[k] >= next) {
        const f = (next - len[k - 1]) / ((len[k] - len[k - 1]) || 1);
        const x = poly[k - 1][0] + (poly[k][0] - poly[k - 1][0]) * f, y = poly[k - 1][1] + (poly[k][1] - poly[k - 1][1]) * f;
        c.moveTo(x - 4, y); c.lineTo(x + 4, y);
        next += 40;
      }
    }
    c.stroke();
    // pulses: each section runs the same clock, so a pulse leaving one section enters the next
    if (!this.rm) {
      for (let n = 0; n < 2; n++) {
        const u = ((sec * 0.16 + n / 2) % 1) * L;
        let k = 1; while (k < len.length - 1 && len[k] < u) k++;
        const f = (u - len[k - 1]) / ((len[k] - len[k - 1]) || 1);
        const x = poly[k - 1][0] + (poly[k][0] - poly[k - 1][0]) * f, y = poly[k - 1][1] + (poly[k][1] - poly[k - 1][1]) * f;
        const g = c.createRadialGradient(x, y, 0, x, y, 16);
        g.addColorStop(0, this.rgba(th.teal, 0.9)); g.addColorStop(1, this.rgba(th.teal, 0));
        c.fillStyle = g; c.fillRect(x - 16, y - 16, 32, 32);
        c.fillStyle = th.ink; c.fillRect(x - 1.5, y - 1.5, 3, 3);
      }
    }
    if (label && s.W >= 900) {
      c.save(); c.translate(pts[0][0] - 12, 96); c.rotate(-Math.PI / 2);
      this.text(c, label, 0, 0, th.dim, 'right', this.mono(10));
      c.restore();
    }
  }

  // ---------- hero globe ----------
  landAt(lat, lon) {
    if (!this.mask) {
      const hex = '0000000000000000000000000000000000000000000000000000000000000000000000000000000000000000000000000000000000000000000000000000000000000000000000000001f001fbc0000000000000000000000000000000000031dfbfffffe000000006a0004000000000000000000021ef0ffffff0000f00000000034000000000000000030003c3ffffff800020000000000700000000000000000b8afc007ffff00000000030003ffc001c80000000000ec8f7f001fffa0000000004007ffffce00000080180001fc37fe007ffa000002000c1defffffeffd80100fffbfe76ddaf00fff800001ff020ec7fffffffffffff07fffffffff83c1ff8000007ffebffdfffffffffffff31fffffffffd1f80f803e000f9ebfffffffffffffffff00fffffffff8034078000003e7fffffffffffffffffff01fd7fffffe01e003800000fe7ffffffffffffffff2f0007803ffffe01f4000000006e3ffffffffffffff80300001002fffff80fe000000182c7fffffffffffffe00e00000001ffffff9ff80000038247fffffffffffffe00e000000007fffffdffc000006c7ffffffffffffffff408000000003ffffffff8000000dfffffffffffffffff4000000000017ffffff460000007fffffffffffffffff000000000000fffffffc10000007ffffbfffffffffffe400000000000fffffffe00000007f7f97fffffffffffc000000000000ffffffe00000007f19f03fffffffffff8e00000000000ffffff800000003c26f7fffffffffffe0000000000000ffffff000000007c225fffffffffff8408000000000007fffff0000000018345fffffffffffe630000000000003fffff000000001fe022ffffffffffc4f0000000000001ffffc000000003ff000ffffffffffc180000000000000ffff8000000007ffef7ffffffffffe0000000000000003fc04000000007ffffdfdffffffffe0000000000000005f80400000001fffffefe7fffffffc0000000000000002f80000000001fffffe7f01ffffff80000000000000000780c00000003ffffff7ff0ffffff20000000000000000786100000003ffffffbfe07f8ff0000000000000000003cc030000003ffffff9fe01f07e8000000000000000000fc000000003ffffffdf801e05f02000000000000000000f000000007ffffffde001c01f020000000000000000003000000003ffffffe8001c01f830000000000000000001070000003fffffff3000c013008000000000000000000aff000001fffffffe00080120000000000000000000001ff800000fffffffe00020000080000000000000000001fff00000607ffffc000002c1800000000000000000001fff80000001ffff800000143800000000000000000003fff80000001ffff0000001cfa00000000000000000003fffe0000003fffe0000000c7818000000000000000003ffffc000001fffc00000006742b800000000000000007fffff000000fffc000000020001e00000000000000003fffff800000fffc00000001e001e08000000000000001fffff0000007ffc000000000880d02000000000000001ffffe0000007ffc000000000000000000000000000000ffffe000000fffc20000000001c400000000000000000ffffc000000fffc20000000007c6004000000000000003fffc000000fffce000000001ffe000000000000000001fffc000000fff0e000000001ffe000000000000000001fffc0000007ff0c00000000ffff808000000000000001fff00000007ff0c00000001ffff800000000000000001ffc00000007fe0c00000001ffffc00000000000000001ffc00000003fc0000000001ffffe00000000000000003ff800000003fc0000000001ffffe00000000000000003ff000000001f80000000000ffffe00000000000000003ff000000001f00000000000f07fc00000000000000003f8000000000000000000000803f800000000000000007fc000000000000000000000000f800400000000000007e00000000000000000000000000000600000000000007a00000000000000000000000003000c00000000000003c0000000000000000000000000100180000000000000780000000000000000000000000000300000000000000780000000000000000000000000000000000000000000700000000000000000800000000000000000000000000e000000000000000000000000000000000000000000007000000000000000000000000000000000000000000001000000000000000000000000000000000000000000000000000000000000000000000000000000000000000000000000000000000000000000000000000000000000000000000000000000000000000000000000000000000000000000000000000000000000000000000000000000000200000000000000000000000000000000000000000000c00000000000003c0007fff1dfc00000000000000000240000000000023fff87fffffffff00000000000000003e00000021ffffffffbfffffffffffc000000000038c28f000001ffffffffffffffffffffffe0000007ffc0ffffc000007fffffffffffffffffffffe0000017ffffffff000003fffffffffffffffffffffffe000087ffffffff8300707fffffffffffffffffffffffe000001fffffffffc0003ffffffffffffffffffffffffc00000fffffffffffe7fffffffffffffffffffffffffffc0ff01fffffffffffffffffffffffffffffffffffffffffffffffffffffffffffffffffffffffffffffffffffffffffffffffffffffffffffffffffffffffffffffffffff';
      const m = new Uint8Array(16200);
      for (let i = 0; i < hex.length; i++) { const v = parseInt(hex[i], 16); for (let b = 0; b < 4; b++) m[i * 4 + b] = (v >> (3 - b)) & 1; }
      this.mask = m;
    }
    const j = Math.min(89, Math.max(0, Math.floor((90 - lat) / 2)));
    const i = ((Math.floor((lon + 180) / 2) % 180) + 180) % 180;
    return this.mask[j * 180 + i] === 1;
  }

  buildDots(Rp) {
    const N = Math.round(Math.min(26000, Math.max(4000, Rp * Rp * 0.09)));
    if (this.dots && this.dots.n === N) return;
    const cl = new Float32Array(N), sl = new Float32Array(N), cp = new Float32Array(N), sp = new Float32Array(N), land = new Uint8Array(N);
    const ga = Math.PI * (3 - Math.sqrt(5));
    for (let i = 0; i < N; i++) {
      const z = 1 - (2 * i + 1) / N, lat = Math.asin(z);
      let lon = (i * ga) % (Math.PI * 2); if (lon > Math.PI) lon -= Math.PI * 2;
      cl[i] = Math.cos(lon); sl[i] = Math.sin(lon); cp[i] = Math.cos(lat); sp[i] = z;
      land[i] = this.landAt(lat * 180 / Math.PI, lon * 180 / Math.PI) ? 1 : 0;
    }
    this.dots = { n: N, cl, sl, cp, sp, land };
    this.bk = [0, 1, 2, 3, 4, 5].map(() => new Float32Array(N * 2));
  }

  px(rkm) { return this.g.Rp * Math.pow(rkm / this.RE, 0.34); }
  km(rpx) { return this.RE * Math.pow(Math.max(rpx, 0.001) / this.g.Rp, 1 / 0.34); }

  proj(x, y, z) {
    const g = this.g, p = g.pitch;
    const Y = y * Math.cos(p) - z * Math.sin(p);
    const D = y * Math.sin(p) + z * Math.cos(p);
    const cr = Math.cos(g.roll), sr = Math.sin(g.roll);
    const sx = g.cx + x * cr - Y * sr, sy = g.cy + x * sr + Y * cr;
    return [sx, sy, D, D < 0 && Math.hypot(sx - g.cx, sy - g.cy) < g.Rp];
  }

  heroMove() {
    const s = this.sc[0], t = this.tgt, g = this.g;
    t.sx = s.ptr.x; t.sy = s.ptr.y; t.active = true; t.mode = 'ptr';
    t.onGlobe = Math.hypot(t.sx - g.cx, t.sy - g.cy) < g.Rp;
    if (t.onGlobe) return;
    const dx = t.sx - g.cx, dy = t.sy - g.cy;
    const cr = Math.cos(g.roll), sr = Math.sin(g.roll);
    const x = dx * cr + dy * sr, y = (-dx * sr + dy * cr) / Math.cos(g.pitch);
    t.r = Math.min(400000, Math.max(6600, this.km(Math.hypot(x, y))));
    t.th = Math.atan2(y, x);
  }

  probe() {
    const t = this.tgt, g = this.g, R = g.Rp;
    const dx = t.sx - g.cx, dy = t.sy - g.cy;
    const cr = Math.cos(g.roll), sr = Math.sin(g.roll);
    const X = dx * cr + dy * sr, Y = -dx * sr + dy * cr;
    const D = Math.sqrt(Math.max(0, R * R - X * X - Y * Y));
    const y = Y * Math.cos(g.pitch) + D * Math.sin(g.pitch), z = -Y * Math.sin(g.pitch) + D * Math.cos(g.pitch);
    const lat = Math.asin(Math.max(-1, Math.min(1, z / R))) * 180 / Math.PI;
    let lon = (g.spin - Math.atan2(y, X)) * 180 / Math.PI;
    lon = ((lon + 540) % 360) - 180;
    return { lat, lon, land: this.landAt(lat, lon) };
  }

  hohmann(r1, r2) {
    const mu = this.mu, a = (r1 + r2) / 2;
    const dv1 = Math.sqrt(mu * (2 / r1 - 1 / a)) - Math.sqrt(mu / r1);
    const dv2 = Math.sqrt(mu / r2) - Math.sqrt(mu * (2 / r2 - 1 / a));
    return { a, dv1, dv2, tot: Math.abs(dv1) + Math.abs(dv2), T: Math.PI * Math.sqrt(a * a * a / mu) };
  }

  arc(r1, r2, thDep, upTo) {
    const a = (r1 + r2) / 2, e = (r2 - r1) / (r2 + r1), pts = [];
    for (let i = 0; i <= 120; i++) {
      const nu = Math.PI * (i / 120) * upTo;
      const r = a * (1 - e * e) / (1 + e * Math.cos(nu));
      const R = this.px(r), th = thDep + nu;
      pts.push([R * Math.cos(th), R * Math.sin(th), 0]);
    }
    return pts;
  }

  ring(rkm, inc, node) {
    const R = this.px(rkm), pts = [], ci = Math.cos(inc || 0), si = Math.sin(inc || 0), cn = Math.cos(node || 0), sn = Math.sin(node || 0);
    for (let i = 0; i <= 240; i++) {
      const u = (i / 240) * Math.PI * 2;
      const x = R * Math.cos(u), y = R * Math.sin(u) * ci, z = R * Math.sin(u) * si;
      pts.push([x * cn - y * sn, x * sn + y * cn, z]);
    }
    return pts;
  }

  line3(c, pts, color, width, dash) {
    c.strokeStyle = color; c.lineWidth = width; c.setLineDash(dash || []);
    c.beginPath();
    let prev = null, on = false;
    for (const q of pts) {
      const P = this.proj(q[0], q[1], q[2]);
      if (prev && !(prev[3] && P[3])) { if (!on) { c.moveTo(prev[0], prev[1]); on = true; } c.lineTo(P[0], P[1]); }
      else on = false;
      prev = P;
    }
    c.stroke(); c.setLineDash([]);
  }

  burn() {
    const t = this.tgt, h = this.hohmann(this.R1, t.r);
    this.burnCount += 1;
    this.missions.push({ r2: t.r, thDep: t.th + Math.PI, t0: performance.now(), dur: 3000 });
    if (this.missions.length > 4) this.missions.shift();
    this.log.unshift('burn_' + String(this.burnCount).padStart(2, '0') + '  alt ' + Math.round(t.r - this.RE).toLocaleString('en-US') + ' km  Σdv ' + h.tot.toFixed(2));
    this.log = this.log.slice(0, 3);
    this.kick();
  }

  globe(c, s, fx, fy, lens) {
    const th = this.theme, g = this.g, R = g.Rp, d = this.dots;
    if (!d) return;
    c.fillStyle = th.bg; c.beginPath(); c.arc(g.cx, g.cy, R, 0, Math.PI * 2); c.fill();
    // a thin teal rim light so the globe edge reads against black
    const rim = c.createRadialGradient(g.cx, g.cy, R * 0.92, g.cx, g.cy, R * 1.12);
    rim.addColorStop(0, this.rgba(th.teal, 0)); rim.addColorStop(0.45, this.rgba(th.teal, 0.12)); rim.addColorStop(1, this.rgba(th.teal, 0));
    c.fillStyle = rim; c.beginPath(); c.arc(g.cx, g.cy, R * 1.12, 0, Math.PI * 2); c.fill();
    const cs = Math.cos(g.spin), ss = Math.sin(g.spin);
    const cpi = Math.cos(g.pitch), spi = Math.sin(g.pitch);
    const cr = Math.cos(g.roll), sr = Math.sin(g.roll);
    const cnt = [0, 0, 0, 0, 0, 0], bk = this.bk, L2 = 120 * 120;
    for (let i = 0; i < d.n; i++) {
      const x = d.cp[i] * (cs * d.cl[i] + ss * d.sl[i]);
      const y = d.cp[i] * (ss * d.cl[i] - cs * d.sl[i]);
      const z = d.sp[i];
      const D = y * spi + z * cpi;
      if (D < 0) continue;
      const Y = (y * cpi - z * spi) * R, X = x * R;
      const sx = g.cx + X * cr - Y * sr, sy = g.cy + X * sr + Y * cr;
      if (sx < -4 || sy < -4 || sx > s.W + 4 || sy > s.H + 4) continue;
      let b = -1;
      if (lens && d.land[i]) { const dx = sx - fx, dy = sy - fy; if (dx * dx + dy * dy < L2) b = 5; }
      if (b < 0) b = d.land[i] ? Math.min(3, Math.floor(D * 4)) : 4;
      const k = cnt[b] * 2; bk[b][k] = sx; bk[b][k + 1] = sy; cnt[b]++;
    }
    const style = [0.3, 0.48, 0.7, 0.94];
    for (let b = 0; b < 6; b++) {
      const arr = bk[b], n = cnt[b];
      if (!n) continue;
      const sz = b === 5 ? 2.6 : b === 4 ? 1 : 1.9, hf = sz / 2;
      c.fillStyle = b === 5 ? th.teal : b === 4 ? this.rgba(th.teal, 0.16) : this.rgba(th.ink, style[b]);
      c.beginPath();
      for (let k = 0; k < n; k++) c.rect(arr[k * 2] - hf, arr[k * 2 + 1] - hf, sz, sz);
      c.fill();
    }
  }

  leader(c, s, pts, label, dir) {
    const th = this.theme;
    for (let i = 0; i < pts.length; i += 6) {
      const A = this.proj(pts[i][0], pts[i][1], pts[i][2]);
      if (A[3] || A[0] < s.W * 0.48 || A[0] > s.W - 230 || A[1] < 110 || A[1] > s.H - 60) continue;
      if (Math.hypot(A[0] - this.g.cx, A[1] - this.g.cy) < this.g.Rp + 20) continue;
      const B = [A[0] + 30 * dir, A[1] - 30];
      c.strokeStyle = this.rgba(th.ink, 0.45); c.lineWidth = 1; c.beginPath();
      c.moveTo(A[0], A[1]); c.lineTo(B[0], B[1]); c.lineTo(B[0] + 22 * dir, B[1]); c.stroke();
      c.fillStyle = th.teal; c.beginPath(); c.arc(A[0], A[1], 2, 0, Math.PI * 2); c.fill();
      this.text(c, label, B[0] + 26 * dir, B[1] + 3, th.dim, dir > 0 ? 'left' : 'right', this.mono(10));
      return;
    }
  }

  drawHero(s, now) {
    const c = s.ctx, th = this.theme, W = s.W, H = s.H, t = this.tgt, g = this.g;
    const sec = this.rm ? 0 : now / 1000;
    const scrolled = this.rm ? 0 : Math.max(0, -s.cv.getBoundingClientRect().top);
    const ptr = t.active && t.mode === 'ptr';
    const nx = ptr ? (t.sx - W / 2) / W : 0, ny = ptr ? (t.sy - H / 2) / H : 0;
    const v = this.view, k = this.rm ? 1 : 0.05;
    v.ex += (nx - v.ex) * k; v.ey += (ny - v.ey) * k;
    const b = this.base || { cx: W * 0.7, cy: H, Rp: 400 };
    // scrolling down lifts the globe a little slower than the page and turns it
    g.cx = b.cx; g.cy = b.cy + scrolled * 0.35; g.Rp = b.Rp;
    g.pitch = 0.95 + v.ey * 0.12 + scrolled * 0.0004; g.roll = -v.ex * 0.05;
    // 125 deg turns Türkiye toward the viewer
    g.spin = 125 * Math.PI / 180 - sec * 0.02 + v.ex * 0.9 - scrolled * 0.0012;

    c.setTransform(s.dpr, 0, 0, s.dpr, 0, 0);
    c.clearRect(0, 0, W, H);
    this.drawMoon(s, sec);

    const onGlobe = ptr && t.onGlobe;
    const P = this.proj(this.px(t.r) * Math.cos(t.th), this.px(t.r) * Math.sin(t.th), 0);
    const fx = ptr ? t.sx : P[0], fy = ptr ? t.sy : P[1];

    // spokes out from the globe in the orbit plane
    c.strokeStyle = this.rgba(th.ink, 0.06); c.lineWidth = 1; c.beginPath();
    for (let i = 0; i < 24; i++) {
      const a = (i / 24) * Math.PI * 2;
      const A = this.proj(g.Rp * 1.08 * Math.cos(a), g.Rp * 1.08 * Math.sin(a), 0), B = this.proj(g.Rp * 3.2 * Math.cos(a), g.Rp * 3.2 * Math.sin(a), 0);
      if (A[3]) continue;
      c.moveTo(A[0], A[1]); c.lineTo(B[0], B[1]);
    }
    c.stroke();

    this.globe(c, s, fx, fy, onGlobe);

    const geo = this.ring(this.RGEO), gps = this.ring(26560, 55 * Math.PI / 180, 0.6), iss = this.ring(6791, 51.6 * Math.PI / 180, -0.4), sso = this.ring(7071, 98 * Math.PI / 180, 1.9);
    this.line3(c, geo, this.rgba(th.teal, 0.55), 1, [2, 6]);
    this.line3(c, gps, this.rgba(th.teal, 0.35), 1);
    this.line3(c, iss, this.rgba(th.teal, 0.6), 1);
    this.line3(c, sso, this.rgba(th.teal, 0.4), 1, [1, 4]);
    this.line3(c, this.ring(this.R1), this.rgba(th.ink, 0.7), 1.2);

    const h = this.hohmann(this.R1, t.r);
    for (const m of this.missions) {
      const pr = this.rm ? 1 : Math.min(1, (now - m.t0) / m.dur);
      this.line3(c, this.ring(m.r2), this.rgba(th.ink, 0.2), 1);
      this.line3(c, this.arc(this.R1, m.r2, m.thDep, pr), this.rgba(th.accent, 0.5), 1.2);
    }
    if (!onGlobe) {
      this.line3(c, this.ring(t.r), this.rgba(th.accent, 0.75), 1, [5, 5]);
      this.line3(c, this.arc(this.R1, t.r, t.th + Math.PI, 1), th.accent, 1.8);
    }
    this.drawFleet(c, s, sec, v.ex * 0.9 - scrolled * 0.0012);
    this.drawSat(c, sec);
    this.drawRocks(s, sec);
    this.leader(c, s, geo, 'GEO · 35,786 km', 1);
    this.leader(c, s, gps, 'GPS · 20,200 km · i 55°', 1);

    // the planet dissolves into the next section instead of stopping at a hard edge
    const fh = Math.min(300, H * 0.3);
    c.save();
    c.globalCompositeOperation = 'destination-out';
    const fg = c.createLinearGradient(0, H - fh, 0, H);
    fg.addColorStop(0, 'rgba(0,0,0,0)'); fg.addColorStop(0.6, 'rgba(0,0,0,0.55)'); fg.addColorStop(1, 'rgba(0,0,0,1)');
    c.fillStyle = fg; c.fillRect(0, H - fh, W, fh);
    // space goes in behind everything drawn so far
    c.globalCompositeOperation = 'destination-over';
    this.drawSky(s, sec);
    if (!this.backdrop) { this.dotGrid(s, sec); this.nebula(s, sec); }
    c.restore();
    // constellation legend sits over the faded edge so it stays readable
    if (W >= 900 && (this.props.fleet ?? 'On') !== 'Off') {
      const lx2 = this.lineX(W) - 30, ly = H - 120;
      const L = this.live && this.live.pos && this.live.pos.length ? this.live : null;
      this.text(c, L ? L.summary : 'GPS 24 · GALILEO 24 · LEO SHELL 192 · GEO 18', lx2, ly, th.dim, 'right', this.mono(10));
      this.text(c, L ? 'live positions · CelesTrak orbital elements · updated ' + L.stamp : 'layouts modeled on real constellations · positions simulated · 274× speed', lx2, ly + 16, L ? th.teal : th.dim, 'right', this.mono(10));
    }

    // the page-long trajectory starts at the far right of the GEO ring
    const lx = this.lineX(W);
    let best = null;
    for (const q of geo) { const A = this.proj(q[0], q[1], q[2]); if (!A[3] && A[1] > 70 && A[1] < H - 220 && A[0] < W && (!best || Math.abs(A[0] - lx) < Math.abs(best[0] - lx))) best = A; }
    if (best) {
      c.fillStyle = th.teal; c.beginPath(); c.arc(best[0], best[1], 3, 0, Math.PI * 2); c.fill();
      this.trajectory(s, [[best[0], best[1]], [lx, H]], sec, null);
    } else this.trajectory(s, [[lx, H * 0.4], [lx, H]], sec, null);

    // spacecraft in LEO and flown missions
    const sa = sec * (Math.PI * 2 / 16);
    const S = this.proj(this.px(this.R1) * Math.cos(sa), this.px(this.R1) * Math.sin(sa), 0);
    if (!S[3]) { c.fillStyle = th.ink; c.fillRect(S[0] - 2.5, S[1] - 2.5, 5, 5); }
    for (const m of this.missions) {
      const pr = this.rm ? 1 : Math.min(1, (now - m.t0) / m.dur);
      let x, y;
      if (pr < 1) { const pts = this.arc(this.R1, m.r2, m.thDep, pr); [x, y] = pts[pts.length - 1]; }
      else {
        const extra = this.rm ? 0 : ((now - m.t0 - m.dur) / 1000) * (Math.PI * 2 / (16 * Math.pow(m.r2 / this.R1, 1.5)));
        const a = m.thDep + Math.PI + extra, R = this.px(m.r2); x = R * Math.cos(a); y = R * Math.sin(a);
      }
      const Q = this.proj(x, y, 0);
      if (!Q[3]) { c.strokeStyle = th.accent; c.lineWidth = 1.4; c.strokeRect(Q[0] - 4, Q[1] - 4, 8, 8); }
    }

    if (!onGlobe) {
      c.fillStyle = th.accent;
      if (!P[3]) { c.beginPath(); c.arc(P[0], P[1], 3.5, 0, Math.PI * 2); c.fill(); }
      const D1 = this.proj(this.px(this.R1) * Math.cos(t.th + Math.PI), this.px(this.R1) * Math.sin(t.th + Math.PI), 0);
      if (!D1[3] && D1[1] < H - 10) { c.beginPath(); c.arc(D1[0], D1[1], 3.5, 0, Math.PI * 2); c.fill(); this.text(c, 'Δv₁', D1[0] + 8, D1[1] - 8, th.accent); }
    }

    if (t.active) {
      c.strokeStyle = th.accent; c.lineWidth = 1.2; c.beginPath(); c.arc(fx, fy, 11, 0, Math.PI * 2); c.stroke();
      c.beginPath(); c.moveTo(fx - 20, fy); c.lineTo(fx - 14, fy); c.moveTo(fx + 14, fy); c.lineTo(fx + 20, fy);
      c.moveTo(fx, fy - 20); c.lineTo(fx, fy - 14); c.moveTo(fx, fy + 14); c.lineTo(fx, fy + 20); c.stroke();
    }

    // live code readout next to the cursor
    let lines;
    if (onGlobe) {
      const pr = this.probe();
      lines = [
        [['probe', th.teal], ['(cursor)', th.ink]],
        [['  lat  ', th.dim], [Math.abs(pr.lat).toFixed(1) + '° ' + (pr.lat >= 0 ? 'N' : 'S'), th.ink]],
        [['  lon  ', th.dim], [Math.abs(pr.lon).toFixed(1) + '° ' + (pr.lon >= 0 ? 'E' : 'W'), th.ink]],
        [['  ', th.dim], [pr.land ? 'land' : 'water', th.ink]],
        [['// move off the globe to plan', th.dim]]
      ];
    } else {
      const sg = (x) => (x >= 0 ? '+' : '−') + Math.abs(x).toFixed(2);
      const hrs = Math.floor(h.T / 3600), mins = Math.round((h.T % 3600) / 60);
      lines = [
        [['hohmann', th.teal], ['(6771, ' + Math.round(t.r).toLocaleString('en-US').replace(/,/g, '_') + ')', th.ink]],
        [['  dv1   ', th.dim], [sg(h.dv1) + ' km/s', th.ink]],
        [['  dv2   ', th.dim], [sg(h.dv2) + ' km/s', th.ink]],
        [['  total ', th.dim], [h.tot.toFixed(2) + ' km/s', th.accent]],
        [['  coast ', th.dim], [hrs + ' h ' + String(mins).padStart(2, '0') + ' m', th.ink]],
        [['// click to burn', th.dim]]
      ];
    }
    c.font = this.mono(12);
    const bw = 236, bh = 16 + lines.length * 18;
    let bx = fx + 26, by = fy + 22;
    if (bx + bw > W - 50) bx = fx - 26 - bw;
    if (by + bh > H - 12) by = fy - 22 - bh;
    bx = Math.max(12, bx); by = Math.max(70, by);
    c.fillStyle = onGlobe ? th.teal : th.accent; c.fillRect(bx, by, 2, bh);
    c.strokeStyle = this.rgba(th.ink, 0.35); c.lineWidth = 1; c.beginPath();
    c.moveTo(bx + bw - 10, by + 0.5); c.lineTo(bx + bw - 0.5, by + 0.5); c.lineTo(bx + bw - 0.5, by + 10);
    c.moveTo(bx + bw - 10, by + bh - 0.5); c.lineTo(bx + bw - 0.5, by + bh - 0.5); c.lineTo(bx + bw - 0.5, by + bh - 10); c.stroke();
    lines.forEach((ln, i) => {
      let x = bx + 14;
      for (const [str, col] of ln) { c.fillStyle = col; c.fillText(str, x, by + 22 + i * 18); x += c.measureText(str).width; }
    });

    // flight log under the nav, right side
    const logs = this.log.length ? this.log : ['// no burns yet'];
    logs.forEach((str, i) => this.text(c, str, W - 52, 96 + i * 16, i === 0 && this.log.length ? th.accent : th.dim, 'right'));
  }

  // ---------- links to the projects page: the moon opens the page, each rock opens one project ----------
  rockLink(k) {
    const list = this.hubLinks || [];
    if (!list.length) return { href: 'projects.html#projects', label: 'THE PROJECTS' };
    const p = list[k % list.length];
    return { href: 'projects.html#p=' + encodeURIComponent(p.id), label: p.title };
  }

  linkAt(x, y) {
    const m = this.moonAt;
    if (m && Math.hypot(x - m.x, y - m.y) < m.R + 16) return { href: 'projects.html#projects', label: 'THE PROJECTS' };
    if (this.rocks) for (let k = 0; k < this.rocks.length; k++) {
      const rk = this.rocks[k];
      if (rk.sx != null && Math.hypot(x - rk.sx, y - rk.sy) < rk.size * 1.6 + 10) return this.rockLink(k);
    }
    return null;
  }

  // ---------- sky: stars, asteroids, moon, satellite, comet ----------
  rnd(seed) { let x = seed; return () => ((x = (x * 16807) % 2147483647) / 2147483647); }

  rock(seed) {
    // an icosahedron with each corner pushed in or out, so every rock is a different shape
    const f = (1 + Math.sqrt(5)) / 2, r = this.rnd(seed);
    const v = [[-1, f, 0], [1, f, 0], [-1, -f, 0], [1, -f, 0], [0, -1, f], [0, 1, f], [0, -1, -f], [0, 1, -f], [f, 0, -1], [f, 0, 1], [-f, 0, -1], [-f, 0, 1]];
    const edges = [];
    for (let i = 0; i < 12; i++) for (let j = i + 1; j < 12; j++) {
      const d = Math.hypot(v[i][0] - v[j][0], v[i][1] - v[j][1], v[i][2] - v[j][2]);
      if (Math.abs(d - 2) < 0.01) edges.push([i, j]);
    }
    const n = Math.hypot(1, f);
    const pts = v.map((q) => { const k = (0.62 + r() * 0.55) / n; return [q[0] * k, q[1] * k * (0.7 + r() * 0.3), q[2] * k]; });
    return { pts, edges, ax: r() * 2 - 1, ay: r() * 2 - 1, sp: 0.15 + r() * 0.35 };
  }

  makeSky(s) {
    const W = s.W, H = s.H, r = this.rnd(4242);
    this.stars = [];
    for (let k = 0; k < Math.round(W * H / 4200); k++) this.stars.push({ x: r() * W, y: r() * H, z: 0.2 + r() * 0.8, ph: r() * 6.28 });
    const wide = W >= 900;
    // asteroids sit in the open space around the text and the globe
    const spots = wide
      ? [[0.08, 0.9, 26], [0.3, 0.82, 16], [0.46, 0.12, 20], [0.95, 0.94, 30], [0.52, 0.95, 12], [0.06, 0.08, 14], [0.93, 0.08, 18], [0.42, 0.62, 10]]
      : [[0.85, 0.42, 18], [0.12, 0.5, 14], [0.9, 0.95, 20], [0.2, 0.96, 12]];
    this.rocks = spots.map((q, k) => Object.assign(this.rock(101 + k * 37), { bx: q[0] * W, by: q[1] * H, size: q[2], z: 0.4 + (k % 3) * 0.3, drift: (k % 2 ? 1 : -1) * (4 + k) }));
  }

  drawRock(c, rk, x, y, size, t, color, width) {
    const a = t * rk.sp, ca = Math.cos(a), sa = Math.sin(a), cb = Math.cos(a * 0.7 + rk.ax), sb = Math.sin(a * 0.7 + rk.ax);
    const P = rk.pts.map((q) => {
      let X = q[0] * ca - q[2] * sa, Z = q[0] * sa + q[2] * ca, Y = q[1];
      const Y2 = Y * cb - Z * sb;
      return [x + X * size, y + Y2 * size];
    });
    c.strokeStyle = color; c.lineWidth = width; c.beginPath();
    for (const [i, j] of rk.edges) { c.moveTo(P[i][0], P[i][1]); c.lineTo(P[j][0], P[j][1]); }
    c.stroke();
  }

  drawSky(s, sec) {
    const c = s.ctx, th = this.theme, W = s.W, H = s.H, v = this.view;
    if (!this.stars) return;
    // stars, shifted a little with the pointer for depth
    for (const st of (this.backdrop ? [] : this.stars)) {
      const tw = this.rm ? 0.6 : 0.45 + 0.4 * Math.sin(sec * 1.3 + st.ph);
      const x = st.x - v.ex * 30 * st.z, y = st.y - v.ey * 20 * st.z;
      c.fillStyle = this.rgba(th.ink, 0.25 + 0.5 * tw * st.z);
      const sz = st.z > 0.85 ? 1.8 : 1.1;
      c.fillRect(x, y, sz, sz);
    }
    // a comet that crosses the top now and then
    if (!this.rm) {
      const per = 16, u = (sec % per) / 2.2;
      if (u < 1) {
        const x0 = W * 0.15, y0 = 40, x1 = W * 0.62, y1 = H * 0.22;
        const x = x0 + (x1 - x0) * u, y = y0 + (y1 - y0) * u;
        const gr = c.createLinearGradient(x, y, x - 140, y - 46);
        gr.addColorStop(0, this.rgba(th.ink, 0.9 * (1 - u))); gr.addColorStop(1, this.rgba(th.ink, 0));
        c.strokeStyle = gr; c.lineWidth = 1.4; c.beginPath(); c.moveTo(x, y); c.lineTo(x - 140, y - 46); c.stroke();
      }
    }
  }

  drawRocks(s, sec) {
    const c = s.ctx, th = this.theme, v = this.view, p = s.ptr;
    if (!this.rocks) return;
    let hit = null;
    this.rocks.forEach((rk, k) => {
      const x = rk.bx + Math.sin(sec * 0.05 + k) * rk.drift * 2 - v.ex * 60 * rk.z;
      const y = rk.by + Math.cos(sec * 0.04 + k) * rk.drift - v.ey * 40 * rk.z;
      rk.sx = x; rk.sy = y;
      const near = p.active && Math.hypot(p.x - x, p.y - y) < rk.size * 1.6 + 10;
      this.drawRock(c, rk, x, y, rk.size * (near ? 1.25 : 1), sec, near ? th.teal : this.rgba(th.ink, 0.55), near ? 1.4 : 1);
      if (near) hit = [x, y, rk, k];
    });
    if (hit) {
      const [x, y, rk, k] = hit;
      const lab = this.rockLink(k).label.toUpperCase() + ' ↗';
      c.font = this.mono(10);
      const left = x + rk.size + 14 + c.measureText(lab).width > s.W - 40;
      this.text(c, 'OPEN · ' + lab, left ? x - rk.size - 14 : x + rk.size + 14, y + 4, th.teal, left ? 'right' : 'left', this.mono(10));
    }
  }

  drawMoon(s, sec) {
    const c = s.ctx, th = this.theme, W = s.W, H = s.H, v = this.view;
    const wide = W >= 900;
    const mx = (wide ? W * 0.93 : W * 0.86) - v.ex * 14, my = (wide ? H * 0.2 : H * 0.36) - v.ey * 10, R = wide ? 30 : 20;
    if (!this.moonDots) {
      const N = 520, ga = Math.PI * (3 - Math.sqrt(5)); this.moonDots = [];
      for (let i = 0; i < N; i++) { const z = 1 - (2 * i + 1) / N; this.moonDots.push([Math.sqrt(1 - z * z) * Math.cos(i * ga), z, Math.sqrt(1 - z * z) * Math.sin(i * ga)]); }
    }
    this.moonAt = { x: mx, y: my, R };
    const p = s.ptr, near = p.active && Math.hypot(p.x - mx, p.y - my) < R + 16;
    const a = sec * 0.05, ca = Math.cos(a), sa = Math.sin(a);
    for (const q of this.moonDots) {
      const x = q[0] * ca - q[2] * sa, z = q[0] * sa + q[2] * ca;
      if (z < 0) continue;
      const lit = Math.max(0, x * 0.8 + z * 0.6); // sunlight from the right
      c.fillStyle = near ? this.rgba(th.teal, 0.25 + 0.75 * lit) : this.rgba(th.ink, 0.12 + 0.75 * lit);
      c.fillRect(mx + x * R - 0.7, my + q[1] * R - 0.7, 1.4, 1.4);
    }
    if (near) {
      c.strokeStyle = this.rgba(th.teal, 0.8); c.lineWidth = 1; c.setLineDash([2, 4]);
      c.beginPath(); c.arc(mx, my, R + 9, 0, Math.PI * 2); c.stroke(); c.setLineDash([]);
      this.text(c, 'OPEN · THE PROJECTS ↗', mx - R - 16, my + 4, th.teal, 'right', this.mono(10));
    } else if (W >= 900) this.text(c, 'MOON · 384,400 km · not to scale', mx - R - 10, my + R + 16, th.dim, 'right', this.mono(10));
  }

  drawSat(c, sec) {
    // a small wireframe satellite riding the ISS-like orbit
    const th = this.theme, inc = 51.6 * Math.PI / 180, node = -0.4;
    const u = this.rm ? 2.2 : sec * (Math.PI * 2 / 22);
    const R = this.px(6791);
    const x0 = R * Math.cos(u), y0 = R * Math.sin(u) * Math.cos(inc), z0 = R * Math.sin(u) * Math.sin(inc);
    const P = this.proj(x0 * Math.cos(node) - y0 * Math.sin(node), x0 * Math.sin(node) + y0 * Math.cos(node), z0);
    if (P[3]) return;
    c.strokeStyle = th.ink; c.lineWidth = 1.1;
    c.strokeRect(P[0] - 3, P[1] - 3, 6, 6);
    c.strokeStyle = th.teal;
    c.strokeRect(P[0] - 17, P[1] - 2.5, 11, 5); c.strokeRect(P[0] + 6, P[1] - 2.5, 11, 5);
    c.beginPath(); c.moveTo(P[0] - 11.5, P[1] - 2.5); c.lineTo(P[0] - 11.5, P[1] + 2.5); c.moveTo(P[0] + 11.5, P[1] - 2.5); c.lineTo(P[0] + 11.5, P[1] + 2.5); c.stroke();
  }

  // ---------- constellations: layouts modeled on real systems, positions simulated ----------
  makeFleet() {
    const d2r = Math.PI / 180, f = [];
    // GPS: 6 planes 60 deg apart, 55 deg tilt, 20,200 km up
    for (let p = 0; p < 6; p++) for (let k = 0; k < 4; k++) f.push({ kind: 0, r: 26560, inc: 55 * d2r, node: p * 60 * d2r, u0: (k * 90 + p * 15) * d2r, tag: 'GPS · PLANE ' + 'ABCDEF'[p] + ' · 20,200 km' });
    // Galileo: 3 planes 120 deg apart, 56 deg tilt, 23,222 km up
    for (let p = 0; p < 3; p++) for (let k = 0; k < 8; k++) f.push({ kind: 1, r: 29600, inc: 56 * d2r, node: (p * 120 + 20) * d2r, u0: (k * 45 + p * 15) * d2r, tag: 'GALILEO · PLANE ' + (p + 1) + ' · 23,222 km' });
    // a Starlink-style shell: 24 planes at 53 deg, 550 km up
    for (let p = 0; p < 24; p++) for (let k = 0; k < 8; k++) f.push({ kind: 2, r: 6921, inc: 53 * d2r, node: p * 15 * d2r, u0: (k * 45 + p * 1.875) * d2r, tag: 'LEO SHELL · 53° · 550 km' });
    // geostationary slots, fixed over a longitude
    for (let k = 0; k < 18; k++) { const lon = -170 + k * 20; f.push({ kind: 3, r: 42164, lon: lon * d2r, tag: 'GEO SLOT · ' + Math.abs(lon) + '°' + (lon < 0 ? 'W' : 'E') }); }
    for (const q of f) q.n = Math.sqrt(this.mu / (q.r * q.r * q.r));
    this.fleet = f;
  }

  drawFleet(c, s, sec, yaw) {
    if (!this.props) return;
    if ((this.props.fleet ?? 'On') === 'Off') return;
    if (this.live && this.live.pos && this.live.pos.length) return this.drawLive(c, s);
    if (!this.fleet) this.makeFleet();
    const th = this.theme, g = this.g, p = s.ptr;
    // 274x real time makes the globe turn at the same speed it already spins
    const warp = 274, tSim = sec * warp;
    let best = null, bd = 12;
    const cols = [th.teal, th.teal, th.ink, th.accent];
    for (const q of this.fleet) {
      let x, y, z;
      if (q.kind === 3) {
        const a = g.spin - q.lon, R = this.px(q.r);
        x = R * Math.cos(a); y = R * Math.sin(a); z = 0;
      } else {
        const u = q.u0 - q.n * tSim, R = this.px(q.r);
        const ox = R * Math.cos(u), oy = R * Math.sin(u) * Math.cos(q.inc), oz = R * Math.sin(u) * Math.sin(q.inc);
        const nd = q.node + yaw, cn = Math.cos(nd), sn = Math.sin(nd);
        x = ox * cn - oy * sn; y = ox * sn + oy * cn; z = oz;
      }
      const P = this.proj(x, y, z);
      if (P[3] || P[0] < -10 || P[1] < -10 || P[0] > s.W + 10 || P[1] > s.H + 10) continue;
      const back = P[2] < 0;
      c.fillStyle = this.rgba(cols[q.kind], q.kind === 2 ? (back ? 0.25 : 0.55) : back ? 0.45 : 0.95);
      if (q.kind === 2) c.fillRect(P[0] - 0.8, P[1] - 0.8, 1.6, 1.6);
      else if (q.kind === 3) c.fillRect(P[0] - 2, P[1] - 2, 4, 4);
      else { c.beginPath(); c.arc(P[0], P[1], 2.2, 0, Math.PI * 2); c.fill(); }
      if (p.active) { const d = Math.hypot(P[0] - p.x, P[1] - p.y); if (d < bd) { bd = d; best = [P, q]; } }
    }
    if (best) {
      const [P, q] = best;
      c.strokeStyle = th.teal; c.lineWidth = 1.2; c.beginPath(); c.arc(P[0], P[1], 7, 0, Math.PI * 2); c.stroke();
      this.text(c, q.tag, P[0] + 12, P[1] - 8, th.teal, 'left', this.mono(10));
    }

  }

  // real satellites from CelesTrak, placed by latitude, longitude and height
  drawLive(c, s) {
    const th = this.theme, g = this.g, p = s.ptr;
    const cols = [th.teal, th.teal, th.ink, th.accent, th.accent];
    let best = null, bd = 12;
    for (const q of this.live.pos) {
      const R = this.px(this.RE + q.h), cp = Math.cos(q.lat), a = g.spin - q.lon;
      const P = this.proj(R * cp * Math.cos(a), R * cp * Math.sin(a), R * Math.sin(q.lat));
      if (P[3] || P[0] < -10 || P[1] < -10 || P[0] > s.W + 10 || P[1] > s.H + 10) continue;
      const back = P[2] < 0;
      c.fillStyle = this.rgba(cols[q.kind], q.kind === 2 ? (back ? 0.25 : 0.55) : back ? 0.45 : 0.95);
      if (q.kind === 2) c.fillRect(P[0] - 0.8, P[1] - 0.8, 1.6, 1.6);
      else if (q.kind === 3) c.fillRect(P[0] - 2, P[1] - 2, 4, 4);
      else if (q.kind === 4) { c.beginPath(); c.arc(P[0], P[1], 3.2, 0, Math.PI * 2); c.fill(); }
      else { c.beginPath(); c.arc(P[0], P[1], 2.2, 0, Math.PI * 2); c.fill(); }
      if (p.active) { const d = Math.hypot(P[0] - p.x, P[1] - p.y); if (d < bd) { bd = d; best = [P, q]; } }
    }
    if (best) {
      const [P, q] = best;
      c.strokeStyle = th.teal; c.lineWidth = 1.2; c.beginPath(); c.arc(P[0], P[1], 7, 0, Math.PI * 2); c.stroke();
      this.text(c, q.name + ' · ' + Math.round(q.h).toLocaleString('en-US') + ' km', P[0] + 12, P[1] - 8, th.teal, 'left', this.mono(10));
    }
  }


  // ---------- sub-page backdrop body: a dotted Moon, Mars or Jupiter, or the Voyager probe, in the lower right ----------
  // each feature is [lat, lon, radius in degrees, shade]; shade > 0 darkens (maria, plains), < 0 brightens (craters, caps)
  bodyInfo(kind) {
    if (kind === 'jupiter') return {
      label: 'JUPITER · 69,911 km radius · not to scale', tint: 'ink', alt: 'accent', rim: 'accent', spin: 3, pitch: 0.1, flat: 0.935, face: 40,
      // cloud belts by latitude: [from, to] in degrees, drawn in the accent colour
      belts: [[7, 18], [-20, -8], [26, 33], [-34, -27], [40, 46], [-48, -42]],
      // the Great Red Spot, a pale oval and some small storms
      feats: [[-22, 40, 9, -0.2, 1], [-41, 100, 4, -0.5, 0], [-38, 140, 3, -0.5, 0], [12, -60, 3, -0.4, 0]],
      caps: 0
    };
    if (kind === 'mars') return {
      label: 'MARS · 3,390 km radius · not to scale', tint: 'accent', rim: 'accent', face: 60,
      feats: [[8, 70, 11, 0.7], [46, -22, 15, 0.55], [-25, -40, 15, 0.6], [-2, 0, 8, 0.6], [-20, 145, 16, 0.55], [-25, 100, 12, 0.45],
        [20, 110, 10, 0.3], [-42, 70, 12, -0.5], [18, -134, 6, -0.6], [-5, -75, 10, 0.4], [55, 60, 10, 0.35]],
      caps: 76
    };
    return {
      label: 'MOON · 1,737 km radius · not to scale', tint: 'ink', rim: 'teal', face: 0, spin: 0.5,
      feats: [[33, -16, 11, 0.75], [28, 17, 8, 0.75], [8, 31, 9, 0.75], [17, 59, 5, 0.8], [-8, 51, 7, 0.7], [-21, -17, 7, 0.65],
        [18, -57, 17, 0.6], [-2, -40, 12, 0.5], [56, -10, 5, 0.6], [56, 15, 5, 0.6], [-24, -39, 4, 0.7], [-15, 35, 4, 0.7],
        [-43, -11, 3, -0.9], [10, -20, 3, -0.7], [8, -38, 2, -0.6], [-9, -1, 2.5, -0.5]],
      caps: 0
    };
  }

  buildBody(kind, R) {
    const N = Math.round(Math.min(9000, Math.max(2200, R * R * 0.07)));
    if (this.body && this.body.n === N && this.body.kind === kind) return this.body;
    const info = this.bodyInfo(kind), ga = Math.PI * (3 - Math.sqrt(5)), D = Math.PI / 180;
    const cp = new Float32Array(N), sp = new Float32Array(N), cl = new Float32Array(N), sl = new Float32Array(N), shade = new Float32Array(N), cap = new Uint8Array(N), alt = new Uint8Array(N);
    const fv = info.feats.map((f) => [Math.cos(f[0] * D) * Math.cos(f[1] * D), Math.sin(f[0] * D), Math.cos(f[0] * D) * Math.sin(f[1] * D), Math.cos(f[2] * D), f[3], f[2] * D, f[4] || 0]);
    const r = this.rnd(9001);
    for (let i = 0; i < N; i++) {
      const z = 1 - (2 * i + 1) / N, lat = Math.asin(z), lon = (i * ga) % (Math.PI * 2);
      cp[i] = Math.cos(lat); sp[i] = z; cl[i] = Math.cos(lon); sl[i] = Math.sin(lon);
      const x = cp[i] * cl[i], y = z, w = cp[i] * sl[i];
      let sh = (r() - 0.5) * 0.18;
      const latd = lat / D;
      if (info.belts) for (const bl of info.belts) {
        const lo = Math.min(bl[0], bl[1]), hi = Math.max(bl[0], bl[1]);
        // wavy edges, so the belts look like moving cloud
        const wv = Math.sin(lon * 7 + lo) * 1.2 + Math.sin(lon * 17) * 0.6;
        if (latd > lo + wv && latd < hi + wv) { alt[i] = 1; sh += 0.25; }
      }
      for (const f of fv) {
        const cosd = x * f[0] + y * f[1] + w * f[2];
        if (cosd < f[3]) continue;
        const d = Math.acos(Math.min(1, cosd)) / f[5];
        sh += f[4] * (1 - d * d);
        if (f[6]) alt[i] = 1;
      }
      shade[i] = Math.max(-1, Math.min(1, sh));
      cap[i] = info.caps && Math.abs(lat / D) > info.caps + r() * 4 ? 1 : 0;
    }
    this.body = { kind, n: N, cp, sp, cl, sl, shade, cap, alt, info, bk: Array.from({ length: 13 }, () => new Float32Array(N * 2)) };
    return this.body;
  }

  bodySize(W, H) { return W >= 900 ? Math.min(W * 0.24, H * 0.4) : Math.min(W * 0.46, H * 0.3); }

  drawBody(s, sec) {
    if (this.bodyKind === 'voyager') return this.drawProbe(s, sec);
    const c = s.ctx, th = this.theme, W = s.W, H = s.H, wide = W >= 900;
    const R = this.bodySize(W, H);
    const b = this.buildBody(this.bodyKind, R), info = b.info;
    const lift = Math.min(this.scroll * 0.08, H * 0.2);
    const cx = wide ? W * 0.83 - (s.ex || 0) * 18 : W * 0.86, cy = (wide ? H * 0.9 : H * 0.97) - lift;
    if (cy - R > H || cx - R > W) return;
    const fade = wide ? 1 : 0.6;
    // soft glow behind the limb so it reads against the black
    const rim = c.createRadialGradient(cx, cy, R * 0.9, cx, cy, R * 1.25);
    rim.addColorStop(0, this.rgba(th[info.rim], 0)); rim.addColorStop(0.4, this.rgba(th[info.rim], 0.07 * fade)); rim.addColorStop(1, this.rgba(th[info.rim], 0));
    c.fillStyle = rim; c.beginPath(); c.arc(cx, cy, R * 1.25, 0, Math.PI * 2); c.fill();
    c.fillStyle = th.bg; c.beginPath(); c.ellipse(cx, cy, R, R * (info.flat || 1), 0, 0, Math.PI * 2); c.fill();
    const spin = (90 - (info.face || 0)) * Math.PI / 180 - sec * 0.012 * (info.spin || 1) + (s.ex || 0) * 0.5 + this.scroll * 0.0006;
    const flat = info.flat || 1;
    const pitch = info.pitch != null ? info.pitch : 0.32, cs = Math.cos(spin), ss = Math.sin(spin), cpi = Math.cos(pitch), spi = Math.sin(pitch);
    const Lx = -0.55, Ly = 0.42, Lz = 0.72; // sunlight from the upper left
    const cnt = new Array(13).fill(0), bk = b.bk;
    for (let i = 0; i < b.n; i++) {
      const x = b.cp[i] * (b.cl[i] * cs - b.sl[i] * ss);
      const z0 = b.cp[i] * (b.cl[i] * ss + b.sl[i] * cs);
      const y = b.sp[i] * cpi - z0 * spi, z = b.sp[i] * spi + z0 * cpi;
      if (z < 0) continue;
      const sx = cx + x * R, sy = cy - y * R * flat;
      if (sx < -2 || sy < -2 || sx > W + 2 || sy > H + 2) continue;
      let bucket;
      if (b.cap[i]) bucket = 6;
      else {
        const lit = Math.max(0, x * Lx + y * Ly + z * Lz);
        const v = (0.12 + 0.88 * lit) * (1 - 0.85 * Math.max(0, b.shade[i])) * (1 + 0.6 * Math.max(0, -b.shade[i]));
        bucket = Math.max(0, Math.min(5, Math.floor(v * 6))) + (b.alt[i] ? 7 : 0);
      }
      const k = cnt[bucket] * 2; bk[bucket][k] = sx; bk[bucket][k + 1] = sy; cnt[bucket]++;
    }
    for (let q = 0; q < 13; q++) {
      const n = cnt[q];
      if (!n) continue;
      const a = q === 6 ? 0.55 : 0.04 + (q % 7) * 0.11;
      c.fillStyle = q === 6 ? this.rgba(th.ink, a * fade) : this.rgba(th[q > 6 ? info.alt : info.tint], a * fade);
      const sz = 1.6, hf = sz / 2, arr = bk[q];
      c.beginPath();
      for (let k = 0; k < n; k++) c.rect(arr[k * 2] - hf, arr[k * 2 + 1] - hf, sz, sz);
      c.fill();
    }
    if (wide && cy - R - 18 < H - 10) this.text(c, info.label, cx - R * 0.7, cy - R - 18, th.dim, 'right', this.mono(10));
  }

  // the Voyager probe as a turning wireframe, as wide as the planets on the other pages
  buildProbe() {
    if (this.probeSegs) return this.probeSegs;
    const S = [], add = (a, b, k) => S.push([a, b, k || 'ink']);
    const ring = (r, z, n, k, ox, oy) => {
      const pts = [];
      for (let i = 0; i < n; i++) { const a = (i / n) * Math.PI * 2; pts.push([(ox || 0) + r * Math.cos(a), (oy || 0) + r * Math.sin(a), z]); }
      for (let i = 0; i < n; i++) add(pts[i], pts[(i + 1) % n], k);
      return pts;
    };
    // high-gain dish facing +z: rim, inner ring, ribs, and the feed on three struts
    const A = 0.42, rim = ring(A, 0.09, 36, 'teal'), inner = ring(A * 0.5, 0.025, 24, 'teal');
    for (let i = 0; i < 12; i++) { add([0, 0, 0], inner[i * 2], 'teal'); add(inner[i * 2], rim[i * 3], 'teal'); }
    const F = [0, 0, 0.3];
    for (const i of [9, 21, 33]) add(rim[i], F, 'teal');
    ring(0.05, 0.3, 10, 'teal');
    // ten-sided bus behind the dish, with the golden record on one face
    const top = ring(0.2, -0.05, 10), bot = ring(0.2, -0.17, 10);
    for (let i = 0; i < 10; i++) add(top[i], bot[i]);
    ring(0.045, -0.11, 14, 'accent', 0.21 * Math.cos(0.3), 0.21 * Math.sin(0.3));
    // magnetometer boom: a long thin lattice off to one side
    const m0 = [0.2, 0.06, -0.11], m1 = [1.18, 0.32, -0.11];
    for (let k = 0; k <= 12; k++) {
      const t = k / 12, p = [m0[0] + (m1[0] - m0[0]) * t, m0[1] + (m1[1] - m0[1]) * t, m0[2]];
      if (k) { add([p[0], p[1], p[2] + 0.018], [p[0] - 0.08, p[1] - 0.02, p[2] - 0.018]); }
    }
    add(m0, m1); add([m0[0], m0[1], m0[2] + 0.018], [m1[0], m1[1], m1[2] + 0.018]);
    ring(0.025, -0.11, 8, 'ink', m1[0], m1[1]);
    // science boom with the scan platform and its cameras
    const s1 = [-0.66, -0.2, -0.11];
    add([-0.19, -0.06, -0.11], s1);
    const box = (cx, cy, cz, h) => {
      const v = [];
      for (const dx of [-h, h]) for (const dy of [-h, h]) for (const dz of [-h, h]) v.push([cx + dx, cy + dy, cz + dz]);
      for (const [i, j] of [[0, 1], [2, 3], [4, 5], [6, 7], [0, 2], [1, 3], [4, 6], [5, 7], [0, 4], [1, 5], [2, 6], [3, 7]]) add(v[i], v[j]);
    };
    box(s1[0], s1[1], s1[2], 0.055);
    add([s1[0] - 0.03, s1[1] - 0.05, s1[2] + 0.05], [s1[0] - 0.03, s1[1] - 0.05, s1[2] + 0.17]);
    add([s1[0] + 0.03, s1[1] - 0.05, s1[2] + 0.05], [s1[0] + 0.03, s1[1] - 0.05, s1[2] + 0.12]);
    // power boom with three nuclear power units (RTGs), each with fins
    const r0 = [0.06, -0.2, -0.13], r1 = [0.3, -0.72, -0.13];
    add(r0, r1);
    for (let k = 0; k < 3; k++) {
      const t = 0.42 + k * 0.2, c0 = [r0[0] + (r1[0] - r0[0]) * t, r0[1] + (r1[1] - r0[1]) * t, r0[2]];
      const ax = [(r1[0] - r0[0]) * 0.07, (r1[1] - r0[1]) * 0.07];
      for (let f = 0; f < 6; f++) {
        const a = (f / 6) * Math.PI * 2, nx = Math.cos(a) * 0.045, nz = Math.sin(a) * 0.045;
        const px = -ax[1] / Math.hypot(ax[0], ax[1]), py = ax[0] / Math.hypot(ax[0], ax[1]);
        add([c0[0] + px * nx - ax[0], c0[1] + py * nx - ax[1], c0[2] + nz], [c0[0] + px * nx + ax[0], c0[1] + py * nx + ax[1], c0[2] + nz]);
      }
    }
    // the two long plasma-wave antennas, swept back
    add([-0.05, -0.15, -0.17], [-0.42, -0.62, -0.5]);
    add([0.05, -0.15, -0.17], [0.52, -0.5, -0.5]);
    this.probeSegs = S;
    return S;
  }

  drawProbe(s, sec) {
    const c = s.ctx, th = this.theme, W = s.W, H = s.H, wide = W >= 900;
    // K makes the whole probe about as wide as a planet's disc
    const R = this.bodySize(W, H), K = R * 1.45;
    const lift = Math.min(this.scroll * 0.08, H * 0.2);
    const cx = wide ? W * 0.8 - (s.ex || 0) * 18 : W * 0.7, cy = (wide ? H * 0.62 : H * 0.8) - lift;
    const fade = wide ? 1 : 0.6;
    // it sways in a three-quarter view instead of spinning, so the dish never turns edge-on
    const yaw = -2.2 + 0.3 * Math.sin(sec * 0.06) + (s.ex || 0) * 0.5 + this.scroll * 0.0004, tilt = 0.45, roll = 0.15;
    const cyw = Math.cos(yaw), syw = Math.sin(yaw), ct = Math.cos(tilt), st = Math.sin(tilt), cr = Math.cos(roll), sr = Math.sin(roll);
    const P = (q) => {
      let x = q[0] * cyw + q[2] * syw, z = -q[0] * syw + q[2] * cyw, y = q[1];
      const y2 = y * ct - z * st, z2 = y * st + z * ct;
      const x3 = x * cr - y2 * sr, y3 = x * sr + y2 * cr;
      return [cx + x3 * K, cy - y3 * K, z2];
    };
    // faint glow so it reads against the black
    const g = c.createRadialGradient(cx, cy, 0, cx, cy, R * 0.9);
    g.addColorStop(0, this.rgba(th.teal, 0.06 * fade)); g.addColorStop(1, this.rgba(th.teal, 0));
    c.fillStyle = g; c.fillRect(cx - R, cy - R, R * 2, R * 2);
    c.lineWidth = 1;
    for (const [a, b, k] of this.buildProbe()) {
      const A = P(a), B = P(b), d = (A[2] + B[2]) / 2;
      const al = (0.28 + 0.4 * Math.max(0, Math.min(1, d + 0.6))) * fade;
      c.strokeStyle = this.rgba(th[k], k === 'accent' ? Math.min(1, al + 0.3) : al);
      c.beginPath(); c.moveTo(A[0], A[1]); c.lineTo(B[0], B[1]); c.stroke();
    }
    if (wide) this.text(c, 'VOYAGER 1 · in interstellar space since 2012 · not to scale', cx - R * 0.6, cy - R * 0.95, th.dim, 'right', this.mono(10));
  }

  // ---------- page backdrop ----------
  drawBg(s, now) {
    const c = s.ctx, th = this.theme, W = s.W, H = s.H;
    const sec = this.rm ? 0 : now / 1000;
    c.setTransform(s.dpr, 0, 0, s.dpr, 0, 0);
    c.clearRect(0, 0, W, H);
    this.nebula(s, sec);
    this.starLayer(s, sec);
    if (this.bodyKind) this.drawBody(s, sec);
    this.dotGrid(s, sec);
    if (W >= 900) {
      if (!this.bgRocks) this.bgRocks = [this.rock(953)];
      const rk = this.bgRocks[0];
      const x = W - 92 + Math.sin(sec * 0.07 + s.i) * 10, y = H * 0.2 + ((sec * 6 + s.i * 90) % (H * 0.6));
      this.drawRock(c, rk, x, y, 14, sec, this.rgba(th.ink, 0.3), 1);
    }
    const lx = this.lineX(W);
    const hero = this.sc[0].cv;
    const y0 = hero ? Math.max(0, hero.getBoundingClientRect().bottom) : 0;
    if (y0 < H) {
      const wob = W >= 900 && H - y0 > 300 ? 10 : 0;
      this.trajectory(s, [[lx, y0], [lx - wob, (y0 + H) / 2], [lx, H]], sec, y0 > H * 0.5 ? null : this.pageLabel || null);
      // where you are on the page
      const doc = document.documentElement, max = Math.max(1, doc.scrollHeight - window.innerHeight);
      const k = Math.min(1, Math.max(0, (window.scrollY || 0) / max));
      const my = Math.max(y0 + 8, Math.min(H - 8, 8 + k * (H - 16)));
      c.fillStyle = th.accent; c.fillRect(lx - 4, my - 4, 8, 8);
      c.strokeStyle = this.rgba(th.accent, 0.5); c.lineWidth = 1; c.strokeRect(lx - 8.5, my - 8.5, 17, 17);
      if (W >= 900) this.text(c, Math.round(k * 100) + '%', lx - 16, my + 4, th.dim, 'right', this.mono(10));
    }
  }

  // ---------- mission: a Hohmann transfer you can stretch ----------
  drawMission(s, now) {
    const c = s.ctx, th = this.theme, W = s.W, H = s.H;
    const sec = this.rm ? 0 : now / 1000;
    c.setTransform(s.dpr, 0, 0, s.dpr, 0, 0);
    c.clearRect(0, 0, W, H);
    const rv = this.reveal(s);
    const want = s.ptr.active ? 12000 + (42164 - 12000) * Math.max(0, Math.min(1, s.ptr.x / W)) : 42164;
    this.demo.r2 += (want - this.demo.r2) * (this.rm ? 1 : 0.08);
    const r1 = this.R1, r2 = this.demo.r2, h = this.hohmann(r1, r2);
    const cx = W * 0.5, cy = H * 0.5, sq = 0.62;
    const maxR = Math.min(W * 0.46, (H * 0.42) / sq);
    const P = (r) => maxR * Math.pow(r / 42164, 0.6);
    const pt = (r, a) => [cx + P(r) * Math.cos(a), cy + P(r) * Math.sin(a) * sq];
    // planet
    const Rp = P(this.RE);
    c.strokeStyle = this.rgba(th.ink, 0.55); c.lineWidth = 1;
    c.beginPath(); c.arc(cx, cy, Rp, 0, Math.PI * 2); c.stroke();
    c.strokeStyle = this.rgba(th.ink, 0.22);
    for (let k = 1; k < 4; k++) { c.beginPath(); c.ellipse(cx, cy, Rp, Rp * (k / 4), 0, 0, Math.PI * 2); c.stroke(); }
    for (let k = 1; k < 4; k++) { c.beginPath(); c.ellipse(cx, cy, Rp * (k / 4), Rp, 0, 0, Math.PI * 2); c.stroke(); }
    // orbits
    const circ = (r, col, dash) => { c.strokeStyle = col; c.setLineDash(dash || []); c.beginPath(); c.ellipse(cx, cy, P(r), P(r) * sq, 0, 0, Math.PI * 2); c.stroke(); c.setLineDash([]); };
    c.lineWidth = 1.2;
    circ(r1, this.rgba(th.teal, 0.9));
    circ(r2, this.rgba(th.teal, 0.6), [4, 5]);
    // transfer ellipse, drawn in as the section scrolls into view; periapsis on the left
    const a = (r1 + r2) / 2, e = (r2 - r1) / (r2 + r1);
    c.strokeStyle = th.accent; c.lineWidth = 2; c.beginPath();
    const steps = 140, upTo = Math.max(0.001, rv);
    for (let i = 0; i <= steps; i++) {
      const nu = Math.PI * (i / steps) * upTo;
      const r = a * (1 - e * e) / (1 + e * Math.cos(nu));
      const q = pt(r, Math.PI - nu);
      i ? c.lineTo(q[0], q[1]) : c.moveTo(q[0], q[1]);
    }
    c.stroke();
    // craft riding the transfer
    if (rv >= 1) {
      const nu = this.rm ? Math.PI * 0.6 : (sec * 0.35) % Math.PI;
      const r = a * (1 - e * e) / (1 + e * Math.cos(nu)), q = pt(r, Math.PI - nu);
      c.fillStyle = th.ink; c.fillRect(q[0] - 3, q[1] - 3, 6, 6);
    }
    // burn points and labels
    const peri = pt(r1, Math.PI), apo = pt(r2, 0);
    c.fillStyle = th.accent;
    c.beginPath(); c.arc(peri[0], peri[1], 4, 0, Math.PI * 2); c.fill();
    this.arrow(c, peri[0], peri[1], peri[0], peri[1] + 44, th.accent);
    this.text(c, 'Δv₁ +' + h.dv1.toFixed(2) + ' km/s', peri[0] + 10, peri[1] + 40, th.ink);
    if (rv >= 1) {
      c.fillStyle = th.accent; c.beginPath(); c.arc(apo[0], apo[1], 4, 0, Math.PI * 2); c.fill();
      this.arrow(c, apo[0], apo[1], apo[0], apo[1] - 44, th.accent);
      this.text(c, 'Δv₂ +' + h.dv2.toFixed(2) + ' km/s', apo[0] - 10, apo[1] - 50, th.ink, 'right');
    }
    // semi-major axis dimension line
    const y0 = cy + P(r2) * sq + 34;
    c.strokeStyle = this.rgba(th.ink, 0.45); c.lineWidth = 1; c.beginPath();
    c.moveTo(peri[0], y0 - 5); c.lineTo(peri[0], y0 + 5); c.moveTo(apo[0], y0 - 5); c.lineTo(apo[0], y0 + 5);
    c.moveTo(peri[0], y0); c.lineTo(apo[0], y0); c.stroke();
    this.text(c, '2a = ' + Math.round(2 * a).toLocaleString('en-US') + ' km', (peri[0] + apo[0]) / 2, y0 - 8, th.dim, 'center', this.mono(10));
    this.text(c, 'r₂ ' + Math.round(r2 - this.RE).toLocaleString('en-US') + ' km alt · move across to change', cx, H - 10, th.dim, 'center', this.mono(10));
  }

  // ---------- projects: one live drawing per tool ----------
  drawProject(s, now) {
    const c = s.ctx, th = this.theme, W = s.W, H = s.H;
    const sec = this.rm ? 0 : now / 1000;
    c.setTransform(s.dpr, 0, 0, s.dpr, 0, 0);
    c.clearRect(0, 0, W, H);
    // frame corners
    c.strokeStyle = this.rgba(th.ink, 0.35); c.lineWidth = 1; c.beginPath();
    for (const [x, y, dx, dy] of [[0.5, 0.5, 1, 1], [W - 0.5, 0.5, -1, 1], [0.5, H - 0.5, 1, -1], [W - 0.5, H - 0.5, -1, -1]]) {
      c.moveTo(x, y + 16 * dy); c.lineTo(x, y); c.lineTo(x + 16 * dx, y);
    }
    c.stroke();
    const sel = this.state.sel ?? 0;
    const fade = this.rm ? 1 : Math.min(1, (now - (this.selT || 0)) / 400);
    c.globalAlpha = fade;
    const mx = s.ptr.active ? (s.ptr.x / W - 0.5) : 0, my = s.ptr.active ? (s.ptr.y / H - 0.5) : 0;
    const cx = W / 2, cy = H / 2, R = Math.min(W, H) * 0.36;
    if (sel === 0) {
      const sq = 0.5 + my * 0.3, rot = mx * 0.6;
      c.save(); c.translate(cx, cy); c.rotate(rot);
      c.strokeStyle = this.rgba(th.ink, 0.6); c.beginPath(); c.arc(0, 0, R * 0.16, 0, Math.PI * 2); c.stroke();
      c.strokeStyle = this.rgba(th.teal, 0.85); c.beginPath(); c.ellipse(0, 0, R * 0.35, R * 0.35 * sq, 0, 0, Math.PI * 2); c.stroke();
      c.setLineDash([4, 5]); c.beginPath(); c.ellipse(0, 0, R, R * sq, 0, 0, Math.PI * 2); c.stroke(); c.setLineDash([]);
      const a = (R * 0.35 + R) / 2, cxo = (R - R * 0.35) / 2;
      c.strokeStyle = th.accent; c.lineWidth = 1.8; c.beginPath(); c.ellipse(cxo, 0, a, a * sq * 0.92, 0, Math.PI, Math.PI * 2); c.stroke();
      const u = this.rm ? 0.6 : (sec * 0.3) % 1, ang = Math.PI + u * Math.PI;
      c.fillStyle = th.ink; c.fillRect(cxo + a * Math.cos(ang) - 3, a * sq * 0.92 * Math.sin(ang) - 3, 6, 6);
      c.restore();
      this.text(c, 'leo → geo · Σdv 3.86 km/s', 16, H - 16, th.dim);
    } else if (sel === 1) {
      const sx = cx + R * 0.55;
      c.strokeStyle = this.rgba(th.ink, 0.75); c.lineWidth = 1.2;
      c.strokeRect(sx - 14, cy - 10, 28, 20);
      for (const d of [-1, 1]) { c.strokeRect(sx - 8, cy + d * 14 - (d < 0 ? 30 : 0), 16, 30); c.beginPath(); c.moveTo(sx, cy + d * 10); c.lineTo(sx, cy + d * 14); c.stroke(); }
      c.strokeStyle = this.rgba(th.teal, 0.6); c.setLineDash([3, 5]); c.beginPath();
      c.moveTo(sx - 16, cy); c.lineTo(cx - R * 1.1, cy - R * 0.5); c.moveTo(sx - 16, cy); c.lineTo(cx - R * 1.1, cy + R * 0.5); c.stroke(); c.setLineDash([]);
      c.strokeStyle = this.rgba(th.ink, 0.25); c.beginPath(); c.moveTo(16, cy); c.lineTo(W - 16, cy); c.stroke();
      const u = this.rm ? 0.6 : (sec * 0.12) % 1;
      const ex = cx - R * 1.05 + (R * 1.6 - 18) * u, ey = cy + Math.sin(u * Math.PI * 3) * 22 * (1 - u) + my * 40 * (1 - u);
      c.strokeStyle = th.accent; c.lineWidth = 1.4; c.strokeRect(ex - 7, ey - 5, 14, 10);
      this.arrow(c, ex + 9, ey, ex + 30, ey, th.accent);
      this.text(c, 'range ' + Math.round((1 - u) * 180) + ' m · v-bar approach', 16, H - 16, th.dim);
    } else if (sel === 2) {
      const n = 10, cell = R * 0.2, ox = cx - cell * n * 0.5, oy = cy - cell * n * 0.5;
      const lx = Math.max(0, Math.min(1, 0.5 + mx)), ly = Math.max(0, Math.min(1, 0.5 + my));
      for (let i = 0; i < n; i++) for (let j = 0; j < n; j++) {
        if (i >= 3 && j < 7) continue; // an L-shaped bracket
        const d = Math.hypot(i / n - lx, j / n - ly);
        const k = Math.max(0, 1 - d * 1.6);
        c.fillStyle = k > 0.55 ? this.rgba(th.accent, 0.25 + 0.6 * (k - 0.55) / 0.45) : this.rgba(th.teal, 0.08 + 0.4 * k);
        c.fillRect(ox + i * cell + 1, oy + j * cell + 1, cell - 2, cell - 2);
        c.strokeStyle = this.rgba(th.ink, 0.35); c.strokeRect(ox + i * cell + 0.5, oy + j * cell + 0.5, cell - 1, cell - 1);
      }
      this.text(c, 'predicted stress · pointer moves the load', 16, H - 16, th.dim);
    } else if (sel === 3) {
      const target = mx * 1.6;
      this.att = this.att || { a: 0, w: 0 };
      if (!this.rm) { const e = target - this.att.a; this.att.w += (e * 0.02 - this.att.w * 0.12); this.att.a += this.att.w; } else this.att.a = target;
      const sq = 0.42;
      c.strokeStyle = this.rgba(th.ink, 0.7); c.lineWidth = 1.2;
      c.beginPath(); c.ellipse(cx, cy, R, R * sq, 0, 0, Math.PI * 2); c.stroke();
      c.beginPath(); c.ellipse(cx, cy + 14, R, R * sq, 0, 0, Math.PI); c.stroke();
      for (let k = 0; k < 8; k++) {
        const a = this.att.a + (k / 8) * Math.PI * 2;
        c.strokeStyle = this.rgba(th.ink, 0.25); c.beginPath(); c.moveTo(cx, cy); c.lineTo(cx + R * Math.cos(a), cy + R * sq * Math.sin(a)); c.stroke();
      }
      const ha = this.att.a;
      this.arrow(c, cx, cy, cx + R * 1.12 * Math.cos(ha), cy + R * sq * 1.12 * Math.sin(ha), th.accent);
      c.strokeStyle = this.rgba(th.teal, 0.8); c.setLineDash([3, 4]); c.beginPath();
      c.moveTo(cx, cy); c.lineTo(cx + R * 1.2 * Math.cos(target), cy + R * sq * 1.2 * Math.sin(target)); c.stroke(); c.setLineDash([]);
      const wr = 0.2 * R;
      c.strokeStyle = th.teal; c.beginPath(); c.ellipse(cx, cy - R * 0.1, wr, wr * sq, 0, 0, Math.PI * 2); c.stroke();
      this.text(c, 'heading ' + (ha * 180 / Math.PI).toFixed(1) + '° · target ' + (target * 180 / Math.PI).toFixed(1) + '°', 16, H - 16, th.dim);
    } else {
      const er = R * 0.3;
      c.strokeStyle = this.rgba(th.ink, 0.6); c.beginPath(); c.arc(cx, cy, er, 0, Math.PI * 2); c.stroke();
      if (!this.deb) { this.deb = []; let seed = 7; const rnd = () => ((seed = (seed * 16807) % 2147483647) / 2147483647); for (let k = 0; k < 140; k++) this.deb.push({ r: er * (1.25 + rnd() * 1.9), a: rnd() * Math.PI * 2, w: 0.08 + rnd() * 0.25, t: rnd() * 0.5 - 0.25 }); }
      const pts = this.deb.map((d) => { const a = d.a + sec * d.w / (d.r / er); const sq = 0.55 + d.t; return [cx + d.r * Math.cos(a + mx), cy + d.r * Math.sin(a + mx) * sq]; });
      c.fillStyle = this.rgba(th.teal, 0.8);
      for (const p of pts) c.fillRect(p[0] - 1.2, p[1] - 1.2, 2.4, 2.4);
      let bi = 0, bj = 1, bd = 1e9;
      for (let i = 0; i < pts.length; i++) for (let j = i + 1; j < pts.length; j++) { const d = Math.hypot(pts[i][0] - pts[j][0], pts[i][1] - pts[j][1]); if (d < bd && Math.hypot(pts[i][0] - cx, pts[i][1] - cy) > er * 1.3) { bd = d; bi = i; bj = j; } }
      c.strokeStyle = th.accent; c.lineWidth = 1.4;
      for (const k of [bi, bj]) { c.beginPath(); c.arc(pts[k][0], pts[k][1], 7, 0, Math.PI * 2); c.stroke(); }
      c.beginPath(); c.moveTo(pts[bi][0], pts[bi][1]); c.lineTo(pts[bj][0], pts[bj][1]); c.stroke();
      this.text(c, 'closest pair · ' + (bd * 0.9).toFixed(1) + ' km (illustrative)', 16, H - 16, th.dim);
    }
    c.globalAlpha = 1;
  }

  // ---------- crew: five seats on one orbit ----------
  drawCrew(s, now) {
    const c = s.ctx, th = this.theme, W = s.W, H = s.H;
    const sec = this.rm ? 0 : now / 1000;
    c.setTransform(s.dpr, 0, 0, s.dpr, 0, 0);
    c.clearRect(0, 0, W, H);
    const cx = W / 2, cy = H / 2, R = Math.min(W * 0.42, H * 0.7), sq = 0.5;
    c.strokeStyle = this.rgba(th.teal, 0.5); c.lineWidth = 1;
    c.beginPath(); c.ellipse(cx, cy, R, R * sq, -0.15, 0, Math.PI * 2); c.stroke();
    c.fillStyle = th.ink; c.beginPath(); c.arc(cx, cy, 5, 0, Math.PI * 2); c.fill();
    const rv = this.reveal(s);
    const names = ['FOUNDER', 'OPEN SEAT', 'OPEN SEAT', 'OPEN SEAT', 'OPEN SEAT'];
    const pos = [];
    for (let k = 0; k < 5; k++) {
      const a = sec * 0.08 + (k / 5) * Math.PI * 2 * rv;
      const x = R * Math.cos(a), y = R * sq * Math.sin(a), ca = Math.cos(-0.15), sa = Math.sin(-0.15);
      pos.push([cx + x * ca - y * sa, cy + x * sa + y * ca]);
    }
    c.strokeStyle = this.rgba(th.teal, 0.25); c.beginPath();
    pos.forEach((p, k) => (k ? c.lineTo(p[0], p[1]) : c.moveTo(p[0], p[1]))); c.closePath(); c.stroke();
    pos.forEach((p, k) => {
      const near = s.ptr.active && Math.hypot(p[0] - s.ptr.x, p[1] - s.ptr.y) < 60;
      const r = near ? 11 : 7;
      if (k === 0) { c.fillStyle = th.accent; c.beginPath(); c.arc(p[0], p[1], r, 0, Math.PI * 2); c.fill(); }
      else { c.strokeStyle = th.teal; c.lineWidth = 1.4; c.beginPath(); c.arc(p[0], p[1], r, 0, Math.PI * 2); c.stroke(); }
      if (near || k === 0) this.text(c, names[k], p[0] + r + 8, p[1] + 4, k === 0 ? th.ink : th.teal, 'left', this.mono(11));
    });
    this.text(c, 'seats taken 1 / 5', 0, H - 8, th.dim, 'left', this.mono(10));
  }

  // ---------- uplink: a ground station that turns to the pointer ----------
  drawUplink(s, now) {
    const c = s.ctx, th = this.theme, W = s.W, H = s.H;
    const sec = this.rm ? 0 : now / 1000;
    c.setTransform(s.dpr, 0, 0, s.dpr, 0, 0);
    c.clearRect(0, 0, W, H);
    const bx = W * 0.32, by = H * 0.8;
    const sat = [W * 0.78, H * 0.18];
    const aimP = s.ptr.active ? [s.ptr.x, s.ptr.y] : sat;
    let want = Math.atan2(aimP[1] - (by - 50), aimP[0] - bx);
    want = Math.max(-Math.PI + 0.25, Math.min(-0.25, want));
    this.aim = this.aim === undefined ? want : this.aim + (want - this.aim) * (this.rm ? 1 : 0.1);
    c.strokeStyle = this.rgba(th.ink, 0.7); c.lineWidth = 1.2; c.beginPath();
    c.moveTo(bx - 40, by); c.lineTo(bx + 40, by);
    c.moveTo(bx - 22, by); c.lineTo(bx, by - 50); c.lineTo(bx + 22, by);
    c.stroke();
    c.save(); c.translate(bx, by - 50); c.rotate(this.aim + Math.PI / 2);
    c.beginPath();
    for (let i = -10; i <= 10; i++) { const x = i * 6; const y = (x * x) / 160; i === -10 ? c.moveTo(x, y) : c.lineTo(x, y); }
    c.stroke();
    c.strokeStyle = this.rgba(th.ink, 0.3); c.beginPath();
    for (let i = -10; i <= 10; i += 4) { const x = i * 6; c.moveTo(x, (x * x) / 160); c.lineTo(0, -34); }
    c.stroke();
    c.restore();
    // signal rings travel along the dish's aim
    const ax = Math.cos(this.aim), ay = Math.sin(this.aim);
    for (let k = 0; k < 4; k++) {
      const u = this.rm ? k / 4 : ((sec * 0.5 + k / 4) % 1);
      const d = 40 + u * Math.min(W, H) * 0.8;
      c.strokeStyle = this.rgba(th.teal, 0.8 * (1 - u)); c.lineWidth = 1.4;
      c.beginPath(); c.arc(bx + ax * (d - 34), by - 50 + ay * (d - 34), 10 + u * 18, this.aim - 0.5, this.aim + 0.5); c.stroke();
    }
    const locked = Math.abs(Math.atan2(sat[1] - (by - 50), sat[0] - bx) - this.aim) < 0.08;
    c.strokeStyle = locked ? th.accent : this.rgba(th.ink, 0.7); c.lineWidth = 1.3;
    c.strokeRect(sat[0] - 7, sat[1] - 7, 14, 14);
    c.beginPath(); c.moveTo(sat[0] - 26, sat[1]); c.lineTo(sat[0] - 7, sat[1]); c.moveTo(sat[0] + 7, sat[1]); c.lineTo(sat[0] + 26, sat[1]); c.stroke();
    this.text(c, locked ? 'LINK LOCKED' : 'SEARCHING…', sat[0], sat[1] + 30, locked ? th.accent : th.dim, 'center', this.mono(10));
  }

  drawScene(s, now) {
    if (!s.ctx || !s.W || !this.theme) return;
    this.place(s);
    if (s.i === 0) this.drawHero(s, now);
    else if (s.i === 2) this.drawMission(s, now);
    else if (s.i === 4) this.drawProject(s, now);
    else if (s.i === 6) this.drawCrew(s, now);
    else if (s.i === 8) this.drawUplink(s, now);
    else this.drawBg(s, now);
  }

  renderVals() {
    this.ensure();
    const pal = {
      'Orange / Teal': ['#FF5A1F', '#1FD1C1'],
      'Red / Cyan': ['#FF4433', '#3ADBF0'],
      'Amber / Blue': ['#FFB020', '#5B9BFF']
    }[this.props.palette ?? 'Orange / Teal'] || ['#FF5A1F', '#1FD1C1'];
    const base = { bg: '#05070A', ink: '#EDEFF2', dim: '#8E97A5', line: 'rgba(237,239,242,0.16)', panel: '#0C1117' };
    this.theme = Object.assign({}, base, { accent: pal[0], teal: pal[1] });
    const sel = this.state.sel ?? 0;
    const name = this.props.studioName ?? 'Tekyon';
    const files = ['planner/hohmann.py', 'docking/cw.py', 'surrogate/model.py', 'attitude/control.py', 'debris/screen.py'];
    const labels = [
      'A small Hohmann transfer between two orbits, with a craft moving along it.',
      'A chaser craft approaching a station along a guided corridor.',
      'An L-shaped bracket split into mesh cells, colored by predicted stress around the pointer.',
      'A rotating platform turning toward a target heading set by the pointer.',
      'Debris dots orbiting a small planet, with the closest pair circled.'
    ];
    const codes = [
      'def hohmann(r1, r2, mu=398600.4418):\n    a = (r1 + r2) / 2\n    dv1 = sqrt(mu * (2/r1 - 1/a)) - sqrt(mu / r1)\n    dv2 = sqrt(mu / r2) - sqrt(mu * (2/r2 - 1/a))\n    return dv1, dv2',
      '# Clohessy–Wiltshire: motion seen from the target\nddx = 3 * n**2 * x + 2 * n * dy\nddy = -2 * n * dx\nddz = -n**2 * z',
      'model = fit(fea_runs)          # inputs  -> stress\nguess = model.inverse(target)  # stress  -> inputs\nverify(run_fea(guess))         # check with one real run',
      'err = target - heading\ntorque = kp * err - kd * rate\nwheel.apply(-torque)   # the wheel spins one way,\n                       # the platform turns the other',
      'for a, b in pairs(catalog):\n    t, d = closest_approach(a, b)\n    if d < 1.0:          # km\n        flag(a, b, t, d)'
    ];
    const out = Object.assign({}, base, {
      accent: pal[0], teal: pal[1],
      studioName: name, studioNameUpper: String(name).toUpperCase(),
      dn0: this.onDown, key0: this.onKey,
      selFile: files[sel], code: codes[sel], vizLabel: labels[sel]
    });
    for (let i = 0; i < 9; i++) { out['set' + i] = this.sets[i]; out['mv' + i] = this.mvs[i]; out['lv' + i] = this.lvs[i]; }
    for (let i = 0; i < 5; i++) {
      out['pick' + i] = this.picks[i];
      out['c' + i] = i === sel ? base.ink : base.dim;
      out['n' + i] = i === sel ? pal[0] : base.dim;
      out['pad' + i] = i === sel ? '18px' : '0px';
    }
    return out;
  }
}
