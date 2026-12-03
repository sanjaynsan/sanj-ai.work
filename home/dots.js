/* lab/dots.js — tiny dot engine for the motion experiments (plain canvas, no libraries).

   Every dot springs back to a "home" point. Near the cursor dots get pushed away and swell.
   Click effects (street flow, splines, network links) live in effects.js and are added with
   field.addEffect(fn) — fn(ctx, t) draws one frame and returns false when it's finished.
   The cursor feel is inspired by Carter Ogunsola's "Polka Dots" lab; the code is our own.

   const field = new DotField(canvas, { ...options });
   field.setPoints([{ x, y, color?, r?, a? }, ...], snap);   // new homes (dots travel there)
*/
(function (global) {
  'use strict';

  function DotField(canvas, options) {
    this.o = Object.assign({
      color: '#94a3b8',   // default dot colour
      radius: 1.4,        // resting radius (px)
      alpha: 0.35,        // resting opacity
      repelR: 110,        // cursor reach (px)
      push: 1.4,          // cursor strength (grows with cursor speed)
      bloom: 2.2,         // how much dots swell near the cursor
      spring: 0.055,      // pull back home
      friction: 0.82,     // speed kept each frame
      wave: 1.2           // idle drift (px) so the field never looks frozen
    }, options || {});
    this.canvas = canvas;
    this.ctx = canvas.getContext('2d');
    this.dots = [];
    this.effects = [];
    this.mouse = { x: -1e4, y: -1e4, speed: 0 };
    this.resize();

    var self = this;
    window.addEventListener('resize', function () {
      self.resize();
      if (self.onResize) self.onResize(self.w, self.h);
    });
    window.addEventListener('pointermove', function (e) {
      var r = canvas.getBoundingClientRect();
      var x = e.clientX - r.left, y = e.clientY - r.top;
      self.mouse.speed = Math.min(60, Math.hypot(x - self.mouse.x, y - self.mouse.y));
      self.mouse.x = x; self.mouse.y = y;
    });
    document.addEventListener('pointerleave', function () { self.mouse.x = self.mouse.y = -1e4; });
    requestAnimationFrame(function loop(t) { self.frame(t); requestAnimationFrame(loop); });
  }

  DotField.prototype.resize = function () {
    var dpr = Math.min(window.devicePixelRatio || 1, 2);
    var r = this.canvas.getBoundingClientRect();
    this.w = r.width; this.h = r.height;
    this.canvas.width = Math.round(r.width * dpr);
    this.canvas.height = Math.round(r.height * dpr);
    this.ctx.setTransform(dpr, 0, 0, dpr, 0, 0);
  };

  DotField.prototype.setPoints = function (pts, snap) {
    var dots = this.dots;
    while (dots.length < pts.length) dots.push({ x: 0, y: 0, vx: 0, vy: 0, flash: 0, fresh: true });
    dots.length = pts.length;
    for (var i = 0; i < pts.length; i++) {
      var d = dots[i], p = pts[i];
      d.hx = p.x; d.hy = p.y;
      d.color = p.color || this.o.color;
      d.r = p.r || this.o.radius;
      d.a = p.a != null ? p.a : this.o.alpha;
      d.data = p.data;
      if (snap || d.fresh) { d.x = p.x; d.y = p.y; d.vx = d.vy = 0; d.fresh = false; }
    }
  };

  DotField.prototype.addEffect = function (fn) { this.effects.push(fn); };

  DotField.prototype.frame = function (t) {
    var o = this.o, ctx = this.ctx, m = this.mouse, R = o.repelR, R2 = R * R;
    var still = this.still;   // field.still = true: dots rest at home (no cursor push, no idle drift), e.g. during the game
    m.speed *= 0.9;
    var push = o.push * (1 + m.speed * 0.1);
    ctx.clearRect(0, 0, this.w, this.h);
    if (this.beforeDraw) this.beforeDraw(ctx, t);

    // Move every dot. Quiet dots are drawn together in one batch per colour (fast);
    // only dots near the cursor or lit by an effect are drawn one by one.
    var batches = {}, lit = [];
    for (var i = 0; i < this.dots.length; i++) {
      var d = this.dots[i];
      var hx = still ? d.hx : d.hx + Math.sin(t * 0.0009 + d.hy * 0.03) * o.wave;
      var hy = still ? d.hy : d.hy + Math.cos(t * 0.0008 + d.hx * 0.03) * o.wave;
      var ax = (hx - d.x) * o.spring, ay = (hy - d.y) * o.spring;
      var dx = d.x - m.x, dy = d.y - m.y, d2 = dx * dx + dy * dy;
      d.near = 0;
      if (!still && d2 < R2) {
        var dist = Math.sqrt(d2) || 1;
        d.near = 1 - dist / R;
        ax += dx / dist * d.near * push;
        ay += dy / dist * d.near * push;
      }
      d.vx = (d.vx + ax) * o.friction;
      d.vy = (d.vy + ay) * o.friction;
      d.x += d.vx; d.y += d.vy;
      if (d.flash > 0.01) d.flash *= 0.93; else d.flash = 0;

      if (d.a <= 0) continue;   // switched off: never drawn, not even near the cursor
      if (d.near > 0.01 || d.flash) { lit.push(d); continue; }
      if (d.a < 0.06) continue;   // nearly invisible (e.g. the far side of the brain): move it, don't draw it
      // batches: colour → opacity in 1 % steps (no string building per dot, it adds up at 14 000 dots)
      var bc = batches[d.color] || (batches[d.color] = []), ai = Math.round(d.a * 100);
      (bc[ai] || (bc[ai] = [])).push(d);
    }
    for (var col in batches) {
      var byA = batches[col];
      ctx.fillStyle = col;
      for (var ak = 0; ak < byA.length; ak++) {
        var list = byA[ak];
        if (!list) continue;
        ctx.globalAlpha = Math.min(1, ak / 100);
        // tiny dots look the same as tiny squares, and squares are much cheaper to draw
        for (var j = 0; j < list.length; j++) {
          var q = list[j], s = q.r * 1.8;
          if (q.r <= 1.6) { ctx.fillRect(q.x - s / 2, q.y - s / 2, s, s); continue; }
          ctx.beginPath(); ctx.arc(q.x, q.y, q.r, 0, 6.2832); ctx.fill();
        }
      }
    }
    for (var n = 0; n < lit.length; n++) {
      var L = lit[n];
      ctx.globalAlpha = Math.min(1, L.a + L.near * (1 - L.a) + L.flash);
      ctx.fillStyle = L.flash > 0.05 && L.flashColor ? L.flashColor : L.color;
      ctx.beginPath();
      ctx.arc(L.x, L.y, L.r * (1 + L.near * o.bloom + L.flash * 1.2), 0, 6.2832);
      ctx.fill();
    }
    ctx.globalAlpha = 1;

    if (this.effects.length) {
      ctx.save();
      ctx.globalCompositeOperation = 'lighter';
      ctx.lineCap = 'round';
      ctx.lineJoin = 'round';
      this.effects = this.effects.filter(function (fx) { return fx(ctx, t); });
      ctx.restore();
    }
    if (this.afterDraw) this.afterDraw(ctx, t);
  };

  // ── HELPERS ───────────────────────────────────────────────────────────────
  DotField.grid = function (w, h, gap) {
    var pts = [], ox = (w % gap) / 2 + gap / 2, oy = (h % gap) / 2 + gap / 2;
    for (var y = oy; y < h; y += gap) for (var x = ox; x < w; x += gap) pts.push({ x: x, y: y });
    return pts;
  };

  function shuffle(a) {
    for (var i = a.length - 1; i > 0; i--) { var j = Math.floor(Math.random() * (i + 1)), t = a[i]; a[i] = a[j]; a[j] = t; }
    return a;
  }
  DotField.shuffle = shuffle;

  DotField.rgba = function (hex, a) {
    var n = parseInt(hex.slice(1), 16);
    return 'rgba(' + (n >> 16 & 255) + ',' + (n >> 8 & 255) + ',' + (n & 255) + ',' + a + ')';
  };

  global.DotField = DotField;
})(window);
