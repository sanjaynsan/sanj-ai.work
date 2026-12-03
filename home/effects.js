/* lab/effects.js — light click effects (no blur filters: a wide faint stroke + a thin bright one fake the glow).

   Lab.fx.streetFlow(field, graph, x, y, color)  signal spreads along the streets, branching like a tree
   Lab.fx.splines(field, graph, x, y, color)     smooth curves run along the roads to a few places
   Lab.fx.network(field, x, y, color)            nearest dots join into a small network (minimum spanning tree)

   `graph` = { nodes: [{x, y}], adj: [[neighbour indexes]] } — street intersections (see Lab.city).
*/
(function () {
  'use strict';
  var FX = Lab.fx = {};

  function glowStroke(ctx, color, alpha, width) {
    ctx.strokeStyle = color;
    ctx.globalAlpha = alpha * 0.16; ctx.lineWidth = width * 4; ctx.stroke();
    ctx.globalAlpha = alpha;        ctx.lineWidth = width;     ctx.stroke();
  }
  function head(ctx, x, y, alpha) {
    ctx.globalAlpha = alpha; ctx.fillStyle = '#ffffff';
    ctx.beginPath(); ctx.arc(x, y, 1.8, 0, 6.2832); ctx.fill();
  }
  function nearestNode(graph, x, y) {
    var best = 0, bd = Infinity;
    for (var i = 0; i < graph.nodes.length; i++) {
      var n = graph.nodes[i], d = (n.x - x) * (n.x - x) + (n.y - y) * (n.y - y);
      if (d < bd) { bd = d; best = i; }
    }
    return best;
  }
  function lightDotsNear(field, x, y, r, color) {
    var r2 = r * r;
    for (var i = 0; i < field.dots.length; i++) {
      var d = field.dots[i], dx = d.x - x, dy = d.y - y;
      if (dx * dx + dy * dy < r2) { d.flash = 1; d.flashColor = color; }
    }
  }

  // ── A) STREET FLOW ────────────────────────────────────────────────────────
  FX.streetFlow = function (field, graph, x, y, color) {
    var STEP = 130, FADE = 1300, MAX_EDGES = 70, MAX_DEPTH = 9;
    var start = nearestNode(graph, x, y), now = performance.now();
    var depth = {}, queue = [start], edges = [];
    depth[start] = 0;
    while (queue.length && edges.length < MAX_EDGES) {
      var a = queue.shift();
      if (depth[a] >= MAX_DEPTH) continue;
      DotField.shuffle(graph.adj[a].slice()).forEach(function (b) {
        if (depth[b] != null || edges.length >= MAX_EDGES) return;
        if (depth[a] > 0 && Math.random() < 0.38) return; // skip some roads so it branches like a tree
        depth[b] = depth[a] + 1;
        edges.push({ a: graph.nodes[a], b: graph.nodes[b], start: now + depth[a] * STEP + Math.random() * 40, lit: false });
        queue.push(b);
      });
    }
    field.addEffect(function (ctx, t) {
      var alive = false;
      for (var i = 0; i < edges.length; i++) {
        var e = edges[i], age = t - e.start;
        if (age < 0) { alive = true; continue; }
        var p = Math.min(1, age / STEP), fade = age > STEP ? 1 - (age - STEP) / FADE : 1;
        if (fade <= 0) continue;
        alive = true;
        if (p >= 1 && !e.lit) { e.lit = true; lightDotsNear(field, e.b.x, e.b.y, 14, color); }
        var hx = e.a.x + (e.b.x - e.a.x) * p, hy = e.a.y + (e.b.y - e.a.y) * p;
        ctx.beginPath(); ctx.moveTo(e.a.x, e.a.y); ctx.lineTo(hx, hy);
        glowStroke(ctx, color, 0.9 * fade, 1.3);
        if (p < 1) head(ctx, hx, hy, 1);
      }
      return alive;
    });
  };

  // ── B) SPLINES ALONG THE ROADS ────────────────────────────────────────────
  FX.splines = function (field, graph, x, y, color) {
    var ROUTES = 6, DRAW = 1100, FADE = 1000, now = performance.now();
    var start = nearestNode(graph, x, y), routes = [];
    for (var r = 0; r < ROUTES; r++) {
      // a walk along the streets that prefers going straight, never turning back
      var path = [start], prev = -1, cur = start, steps = 5 + Math.floor(Math.random() * 6), dir = null;
      for (var s = 0; s < steps; s++) {
        var opts = graph.adj[cur].filter(function (n) { return n !== prev && path.indexOf(n) === -1; });
        if (!opts.length) break;
        var next = opts[Math.floor(Math.random() * opts.length)];
        if (dir && Math.random() < 0.55) {
          var straight = opts.filter(function (n) {
            var A = graph.nodes[cur], B = graph.nodes[n];
            return Math.abs((B.x - A.x) * dir.y - (B.y - A.y) * dir.x) < 1;
          })[0];
          if (straight != null) next = straight;
        }
        var A = graph.nodes[cur], B = graph.nodes[next], len = Math.hypot(B.x - A.x, B.y - A.y) || 1;
        dir = { x: (B.x - A.x) / len, y: (B.y - A.y) / len };
        prev = cur; cur = next; path.push(next);
      }
      if (path.length < 3) continue;
      var pts = smooth(path.map(function (i) { return graph.nodes[i]; }), 10);
      var total = 0, cum = [0];
      for (var k = 1; k < pts.length; k++) { total += Math.hypot(pts[k].x - pts[k - 1].x, pts[k].y - pts[k - 1].y); cum.push(total); }
      routes.push({ pts: pts, cum: cum, total: total, start: now + r * 90, end: graph.nodes[cur], lit: false });
    }
    field.addEffect(function (ctx, t) {
      var alive = false;
      routes.forEach(function (rt) {
        var age = t - rt.start;
        if (age < 0) { alive = true; return; }
        var p = Math.min(1, age / DRAW), fade = age > DRAW ? 1 - (age - DRAW) / FADE : 1;
        if (fade <= 0) return;
        alive = true;
        var e = 1 - Math.pow(1 - p, 3), L = rt.total * e, hx = rt.pts[0].x, hy = rt.pts[0].y;
        ctx.beginPath(); ctx.moveTo(hx, hy);
        for (var k = 1; k < rt.pts.length; k++) {
          if (rt.cum[k] <= L) { hx = rt.pts[k].x; hy = rt.pts[k].y; ctx.lineTo(hx, hy); continue; }
          var seg = (L - rt.cum[k - 1]) / (rt.cum[k] - rt.cum[k - 1] || 1);
          hx = rt.pts[k - 1].x + (rt.pts[k].x - rt.pts[k - 1].x) * seg;
          hy = rt.pts[k - 1].y + (rt.pts[k].y - rt.pts[k - 1].y) * seg;
          ctx.lineTo(hx, hy);
          break;
        }
        glowStroke(ctx, color, 0.95 * fade, 1.5);
        if (p < 1) head(ctx, hx, hy, 1);
        else {
          if (!rt.lit) { rt.lit = true; lightDotsNear(field, rt.end.x, rt.end.y, 16, color); }
          ctx.globalAlpha = 0.8 * fade; ctx.lineWidth = 1; ctx.strokeStyle = color;
          ctx.beginPath(); ctx.arc(rt.end.x, rt.end.y, 5 + (1 - fade) * 10, 0, 6.2832); ctx.stroke();
        }
      });
      return alive;
    });
  };

  // Catmull-Rom: a smooth curve through the points, `n` samples per segment
  function smooth(P, n) {
    var out = [P[0]];
    for (var i = 0; i < P.length - 1; i++) {
      var p0 = P[i - 1] || P[i], p1 = P[i], p2 = P[i + 1], p3 = P[i + 2] || P[i + 1];
      for (var k = 1; k <= n; k++) {
        var t = k / n, t2 = t * t, t3 = t2 * t;
        out.push({
          x: 0.5 * (2 * p1.x + (-p0.x + p2.x) * t + (2 * p0.x - 5 * p1.x + 4 * p2.x - p3.x) * t2 + (-p0.x + 3 * p1.x - 3 * p2.x + p3.x) * t3),
          y: 0.5 * (2 * p1.y + (-p0.y + p2.y) * t + (2 * p0.y - 5 * p1.y + 4 * p2.y - p3.y) * t2 + (-p0.y + 3 * p1.y - 3 * p2.y + p3.y) * t3)
        });
      }
    }
    return out;
  }

  // ── C) NETWORK LINKS (minimum spanning tree over the nearest dots) ─────────
  FX.network = function (field, x, y, color, opts) {
    opts = opts || {};
    var REACH = opts.reach || 220, COUNT = opts.count || 30, STEP = 110, GROW = 160, FADE = 1300;
    var R2 = REACH * REACH, near = [];
    for (var i = 0; i < field.dots.length; i++) {
      var d = field.dots[i], dx = d.x - x, dy = d.y - y;
      if (dx * dx + dy * dy < R2) near.push(d);
    }
    // random dots spread over the whole reach (not just the nearest), so the network spreads out
    var nodes = [{ x: x, y: y }].concat(DotField.shuffle(near).slice(0, COUNT));
    // Prim's algorithm from the click point
    var n = nodes.length, inTree = [true], best = [], parent = [], level = [0], links = [], now = performance.now();
    for (var a = 1; a < n; a++) { best[a] = dist(nodes[0], nodes[a]); parent[a] = 0; }
    for (var step = 1; step < n; step++) {
      var j = -1;
      for (var c = 1; c < n; c++) if (!inTree[c] && (j < 0 || best[c] < best[j])) j = c;
      inTree[j] = true;
      level[j] = level[parent[j]] + 1;
      links.push({ a: nodes[parent[j]], b: nodes[j], start: now + (level[j] - 1) * STEP, lit: false });
      for (var u = 1; u < n; u++) if (!inTree[u]) { var dd = dist(nodes[j], nodes[u]); if (dd < best[u]) { best[u] = dd; parent[u] = j; } }
    }
    field.addEffect(function (ctx, t) {
      var alive = false;
      links.forEach(function (l) {
        var age = t - l.start;
        if (age < 0) { alive = true; return; }
        var p = Math.min(1, age / GROW), fade = age > GROW ? 1 - (age - GROW) / FADE : 1;
        if (fade <= 0) return;
        alive = true;
        if (p >= 1 && !l.lit) { l.lit = true; l.b.flash = 1; l.b.flashColor = color; }
        var ax = l.a.x, ay = l.a.y, bx = ax + (l.b.x - ax) * p, by = ay + (l.b.y - ay) * p;
        ctx.beginPath(); ctx.moveTo(ax, ay); ctx.lineTo(bx, by);
        glowStroke(ctx, color, 0.85 * fade, 1);
        ctx.globalAlpha = 0.9 * fade; ctx.fillStyle = color;
        ctx.beginPath(); ctx.arc(bx, by, 1.8, 0, 6.2832); ctx.fill();
      });
      return alive;
    });
  };
  function dist(a, b) { return Math.hypot(a.x - b.x, a.y - b.y); }
})();
