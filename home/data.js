/* lab/data.js — shared data + shape makers for the lab experiments. */
(function (global) {
  'use strict';
  var Lab = global.Lab = {};

  // The three home-page categories and their card colours
  Lab.GROUPS = {
    urban:        { label: 'Urban & Planetary Computation', color: '#7ecec1', cats: ['Urban Computation', 'Planetary Computation'] },
    architecture: { label: 'Architecture & Parametrism', color: '#f2a7a7', cats: ['Architecture', 'Fabrication'] },
    computation:  { label: 'Computation & AI',           color: '#c4b5fd', cats: ['AEC AI', 'AEC Automation'] }
  };
  Lab.groupOf = function (category) {
    for (var k in Lab.GROUPS) if (Lab.GROUPS[k].cats.indexOf(category) !== -1) return k;
    return null;
  };

  // Where each project was done (same table as map-test/)
  Lab.PLACES = [
    ['urban_00_onthology',        'Sydney, Australia',        -33.8688,  151.2093],
    ['aecautomation_02_manai',   'Chennai, India',            13.0827,   80.2707],
    ['aecautomation_01_guided',  'Australia',                -25.2744,  133.7751],
    ['aecai_02_text',            'Dubai, UAE',                25.2048,   55.2708],
    ['arch_01_cheers',           'Delhi, India',              28.6139,   77.2090],
    ['arch_02_refound',          'Kerala, India',             10.1632,   76.6413],
    ['arch_03_hiatus',           'Chennai, India',            13.0827,   80.2707],
    ['arch_05_the_cuming',       'China',                     35.8617,  104.1954],
    ['fabrication_01_more',      'Santa Coloma, Barcelona',   41.4515,    2.2081],
    ['fabrication_02_mass',      'Germany',                   51.1657,   10.4515],
    ['pi_01_heat',               'Rome, Italy',               41.9028,   12.4964],
    ['pi_02_firelines',          'Los Angeles, USA',          34.0522, -118.2437],
    ['urban_01_generative',      'Al Quoz, Dubai',            25.1376,   55.2300],
    ['urban_02_sounds',          'Gràcia, Barcelona',         41.4036,    2.1566],
    ['urban_03_safety',          'Jakarta, Indonesia',        -6.2088,  106.8456],
    ['urban_04_micromobility',   'Riyadh, Saudi Arabia',      24.7136,   46.6753],
    ['urban_05_15',              'Bengaluru, India',          12.9716,   77.5946],
    ['urban_06_data',            'Barcelona, Spain',          41.3874,    2.1686],
    ['urban_07_land',            'Barcelona, Spain',          41.3851,    2.1734]
  ];

  // ── WORLD MAP ─────────────────────────────────────────────────────────────
  // Loads map-test/world.svg (Equal Earth, made from Natural Earth) as one Path2D.
  Lab.loadWorld = function (url) {
    return fetch(url).then(function (r) { return r.text(); }).then(function (txt) {
      var svg = new DOMParser().parseFromString(txt, 'image/svg+xml').documentElement;
      var vb = svg.getAttribute('viewBox').split(/\s+/).map(Number);
      var path = new Path2D();
      svg.querySelectorAll('path').forEach(function (p) { path.addPath(new Path2D(p.getAttribute('d'))); });
      return {
        w: vb[2], h: vb[3], path: path,
        scale: +svg.getAttribute('data-scale'), x0: +svg.getAttribute('data-x0'), y0: +svg.getAttribute('data-y0')
      };
    });
  };

  // Where the map sits on screen: fit inside (W x H) with padding
  Lab.fitWorld = function (world, W, H, pad) {
    var k = Math.min((W - 2 * pad) / world.w, (H - 2 * pad) / world.h);
    return { k: k, ox: (W - world.w * k) / 2, oy: (H - world.h * k) / 2 };
  };

  // Dots on land only, on a screen grid of `gap` px
  Lab.landPoints = function (world, fit, gap) {
    var ctx = document.createElement('canvas').getContext('2d'), pts = [];
    for (var y = fit.oy + gap / 2; y < fit.oy + world.h * fit.k; y += gap) {
      for (var x = fit.ox + gap / 2; x < fit.ox + world.w * fit.k; x += gap) {
        if (ctx.isPointInPath(world.path, (x - fit.ox) / fit.k, (y - fit.oy) / fit.k)) pts.push({ x: x, y: y });
      }
    }
    return pts;
  };

  // Latitude/longitude → screen, with the same Equal Earth formula as world.svg
  Lab.placeToScreen = function (world, fit, lat, lon) {
    var A1 = 1.340264, A2 = -0.081106, A3 = 0.000893, A4 = 0.003796, M = Math.sqrt(3) / 2;
    var lam = lon * Math.PI / 180, phi = lat * Math.PI / 180;
    var t = Math.asin(M * Math.sin(phi)), t2 = t * t, t6 = t2 * t2 * t2;
    var x = lam * Math.cos(t) / (M * (A1 + 3 * A2 * t2 + t6 * (7 * A3 + 9 * A4 * t2)));
    var y = t * (A1 + A2 * t2 + t6 * (A3 + A4 * t2));
    var sx = x * world.scale - world.x0, sy = -y * world.scale - world.y0;
    return { x: fit.ox + sx * fit.k, y: fit.oy + sy * fit.k };
  };

  // Projects that have a place, with their screen position and group
  Lab.pins = function (projects, world, fit) {
    var out = [];
    projects.forEach(function (p) {
      var place = Lab.PLACES.filter(function (pl) { return p.id.indexOf(pl[0]) === 0; })[0];
      var g = Lab.groupOf(p.category);
      if (!place || !g) return;
      var xy = Lab.placeToScreen(world, fit, place[2], place[3]);
      out.push({ project: p, place: place[1], group: g, color: Lab.GROUPS[g].color, x: xy.x, y: xy.y });
    });
    return out;
  };

  // ── STAND-IN CITY (Eixample-style grid: square blocks with cut corners) ────
  // Buildings = dots around each block's edge; streets = lines. Placeholder until
  // real OpenStreetMap data for Sanjay's chosen city.
  Lab.city = function (W, H, opts) {
    opts = opts || {};
    var pitch = opts.pitch || 74, street = opts.street || 16, cut = opts.cut || 13;
    var rot = opts.rotate != null ? opts.rotate : -0.33, gap = opts.gap || 6.5;
    var cx = W / 2, cy = H / 2, cos = Math.cos(rot), sin = Math.sin(rot);
    var span = Math.hypot(W, H) / 2 + pitch;
    var pts = [], streets = [];
    function place(x, y) { return { x: cx + x * cos - y * sin, y: cy + x * sin + y * cos }; }
    function onScreen(p) { return p.x > -10 && p.x < W + 10 && p.y > -10 && p.y < H + 10; }
    // a diagonal avenue cuts through the grid
    function inAvenue(x, y) { return Math.abs(y - x * 0.42 - pitch * 0.3) < street * 1.4; }

    var n = Math.ceil(span / pitch);
    for (var i = -n; i <= n; i++) {
      for (var j = -n; j <= n; j++) {
        var bx = i * pitch, by = j * pitch, b = pitch - street, c = cut;
        // block outline (octagon), walked at `gap` spacing, inset a little
        var corners = [[bx + c, by], [bx + b - c, by], [bx + b, by + c], [bx + b, by + b - c],
                       [bx + b - c, by + b], [bx + c, by + b], [bx, by + b - c], [bx, by + c]];
        for (var e = 0; e < 8; e++) {
          var a = corners[e], z = corners[(e + 1) % 8], len = Math.hypot(z[0] - a[0], z[1] - a[1]);
          for (var s = 0; s < len; s += gap) {
            var x = a[0] + (z[0] - a[0]) * s / len, y = a[1] + (z[1] - a[1]) * s / len;
            if (inAvenue(x, y)) continue;
            var p = place(x, y);
            if (onScreen(p)) pts.push(p);
          }
        }
      }
      // streets: lines through the middle of each street, both directions
      var m = i * pitch - street / 2;
      streets.push([place(m, -span), place(m, span)]);
      streets.push([place(-span, m), place(span, m)]);
    }
    streets.push([place(-span, -span * 0.42 + pitch * 0.3), place(span, span * 0.42 + pitch * 0.3)]);

    // street network: intersections (nodes) and the road pieces between them
    var nodes = [], adj = [], index = {};
    for (var a = -n; a <= n; a++) {
      for (var c2 = -n; c2 <= n; c2++) {
        var q = place(a * pitch - street / 2, c2 * pitch - street / 2);
        if (q.x < -pitch || q.x > W + pitch || q.y < -pitch || q.y > H + pitch) continue;
        index[a + ',' + c2] = nodes.length;
        nodes.push(q); adj.push([]);
      }
    }
    Object.keys(index).forEach(function (key) {
      var ij = key.split(',').map(Number), me = index[key];
      [[1, 0], [-1, 0], [0, 1], [0, -1]].forEach(function (s) {
        var other = index[(ij[0] + s[0]) + ',' + (ij[1] + s[1])];
        if (other != null) adj[me].push(other);
      });
    });
    return { points: pts, streets: streets, graph: { nodes: nodes, adj: adj } };
  };

  // ── THREE CARDS (outline + sparse fill), coloured by category ─────────────
  Lab.cards = function (W, H, gap) {
    gap = gap || 7;
    var keys = Object.keys(Lab.GROUPS), cw = Math.min(280, (W - 120) / 3), ch = cw * 1.05, between = cw * 0.09;
    var total = cw * 3 + between * 2, x0 = (W - total) / 2, y0 = (H - ch) / 2, pts = [], boxes = [];
    keys.forEach(function (k, idx) {
      var bx = x0 + idx * (cw + between), color = Lab.GROUPS[k].color;
      boxes.push({ x: bx, y: y0, w: cw, h: ch, group: k });
      for (var s = 0; s < cw; s += gap) { pts.push({ x: bx + s, y: y0, color: color }); pts.push({ x: bx + s, y: y0 + ch, color: color }); }
      for (var t = 0; t < ch; t += gap) { pts.push({ x: bx, y: y0 + t, color: color }); pts.push({ x: bx + cw, y: y0 + t, color: color }); }
      for (var y = y0 + gap * 3; y < y0 + ch - gap * 2; y += gap * 2.6)
        for (var x = bx + gap * 2.5; x < bx + cw - gap * 2; x += gap * 2.6) pts.push({ x: x, y: y, color: color, a: 0.18 });
    });
    return { points: pts, boxes: boxes };
  };

  // ── BRAIN (3D): a brain-shaped shell of points ────────────────────────────
  // Built from simple shapes blended together: two hemispheres with a groove between them,
  // frontal / occipital / temporal lobes, the cerebellum and the brain stem. Points are
  // scattered on the surface; folds (gyri) are brighter, the grooves between them dimmer.
  // Units: x right, y up, z front; about -1..1. Each point: { x, y, z, a (0..1 brightness), region 0/1/2 }.
  // `folds` (optional, from Lab.loadFolds) is a maze texture that gives real-looking wrinkles.
  // opts.stem = brain stem length (1 = as before) · opts.async = true → returns a Promise and does the
  // work in small slices, so the page stays smooth (e.g. the hero typewriter keeps typing) while it grows ·
  // opts.slice = ms per slice (default 8; bigger = done sooner, e.g. behind a loading screen).
  Lab.brain3d = function (count, folds, opts) {
    count = count || 9000; opts = opts || {};
    var STEM = opts.stem || 1, stemY = -0.4 - 0.46 * STEM, stemZ = -0.22 - 0.1 * STEM, yMin = Math.min(-1.02, stemY - 0.12);
    var seed = 7;
    function rnd() { seed = (seed * 16807) % 2147483647; return seed / 2147483647; }
    function hash(i, j, k) {
      var n = (Math.imul(i, 374761393) + Math.imul(j, 668265263) + Math.imul(k, 1440662683)) | 0;
      n = Math.imul(n ^ (n >>> 13), 1274126177);
      return ((n ^ (n >>> 16)) >>> 0) / 4294967295;
    }
    function noise(x, y, z) {   // smooth 3D value noise
      var i = Math.floor(x), j = Math.floor(y), k = Math.floor(z), fx = x - i, fy = y - j, fz = z - k;
      fx = fx * fx * (3 - 2 * fx); fy = fy * fy * (3 - 2 * fy); fz = fz * fz * (3 - 2 * fz);
      function L(a, b, t) { return a + (b - a) * t; }
      return L(L(L(hash(i, j, k), hash(i + 1, j, k), fx), L(hash(i, j + 1, k), hash(i + 1, j + 1, k), fx), fy),
               L(L(hash(i, j, k + 1), hash(i + 1, j, k + 1), fx), L(hash(i, j + 1, k + 1), hash(i + 1, j + 1, k + 1), fx), fy), fz);
    }
    function ell(x, y, z, cx, cy, cz, rx, ry, rz) {   // ellipsoid distance (approximate)
      var a = (x - cx) / rx, b = (y - cy) / ry, c = (z - cz) / rz;
      var k0 = Math.sqrt(a * a + b * b + c * c), k1 = Math.sqrt(a * a / (rx * rx) + b * b / (ry * ry) + c * c / (rz * rz));
      return k1 === 0 ? -Math.min(rx, ry, rz) : k0 * (k0 - 1) / k1;
    }
    function smin(a, b, k) { var h = Math.max(k - Math.abs(a - b), 0) / k; return Math.min(a, b) - h * h * k * 0.25; }
    function capsule(x, y, z, ax, ay, az, bx, by, bz, r) {
      var px = x - ax, py = y - ay, pz = z - az, dx = bx - ax, dy = by - ay, dz = bz - az;
      var h = Math.max(0, Math.min(1, (px * dx + py * dy + pz * dz) / (dx * dx + dy * dy + dz * dz)));
      return Math.hypot(px - dx * h, py - dy * h, pz - dz * h) - r;
    }
    // Real proportions: length (front–back) 2.0, width ~1.68, cerebrum height ~1.1.
    // Each hemisphere is wide and blunt and is cut FLAT where it meets the other one, so the two
    // halves press together with only a thin groove (not two separate eggs).
    function hemisphere(x, y, z, s) {
      var d = ell(x, y, z, s * 0.08, 0.04, 0.0, 0.74, 0.55, 0.98);              // main body
      d = smin(d, ell(x, y, z, s * 0.12, -0.02, 0.45, 0.62, 0.47, 0.55), 0.18); // frontal (a bit lower, narrower)
      d = smin(d, ell(x, y, z, s * 0.12, 0.13, -0.15, 0.64, 0.5, 0.62), 0.18);  // parietal (highest point, towards the back)
      d = smin(d, ell(x, y, z, s * 0.1, 0.0, -0.5, 0.62, 0.48, 0.5), 0.18);     // occipital (blunt back)
      d = smin(d, ell(x, y, z, s * 0.56, -0.3, 0.12, 0.27, 0.27, 0.56), 0.16);  // temporal (bulges low at the sides)
      d = Math.max(d, -(y + 0.52));                                             // flatter underside
      return Math.max(d, -(s * x - 0.015));                                     // flat inner face at the middle (thin groove)
    }
    function cerebrum(x, y, z) { return Math.min(hemisphere(x, y, z, -1), hemisphere(x, y, z, 1)); }
    function brain(x, y, z) {
      var d = cerebrum(x, y, z);
      var cb = smin(ell(x, y, z, -0.22, -0.47, -0.6, 0.3, 0.19, 0.3), ell(x, y, z, 0.22, -0.47, -0.6, 0.3, 0.19, 0.3), 0.08);
      d = smin(d, cb, 0.05);                                                         // cerebellum, tucked under the back
      d = smin(d, capsule(x, y, z, 0, -0.4, -0.22, 0, stemY, stemZ, 0.09), 0.05);    // brain stem
      return d;
    }
    var pts = [], tries = 0, EPS = 0.012;
    function grow(until) {   // until = time limit (ms) for one slice, 0 = no limit; returns true when done
    while (pts.length < count && tries < count * 200) {
      if (until && (tries & 511) === 0 && performance.now() > until) return false;
      tries++;
      var x = rnd() * 1.84 - 0.92, y = rnd() * (0.73 - yMin) + yMin, z = rnd() * 2.2 - 1.1;
      if (Math.abs(brain(x, y, z)) > EPS) continue;
      var onCerebrum = cerebrum(x, y, z) < EPS * 1.5;
      var a, g = 0.01;
      var gx = brain(x + g, y, z) - brain(x - g, y, z), gy = brain(x, y + g, z) - brain(x, y - g, z), gz = brain(x, y, z + g) - brain(x, y, z - g);
      var gl = Math.hypot(gx, gy, gz) || 1; gx /= gl; gy /= gl; gz /= gl;
      if (onCerebrum && Math.abs(x) < 0.03 && Math.abs(gx) > 0.8) continue;   // skip the flat inner walls (they'd show as a bright seam)
      if (!onCerebrum && gy > 0.1) continue;   // cerebellum/stem tops are covered by the cerebrum in a real brain
      var mid = onCerebrum && Math.abs(x) < 0.05;   // rims along the groove: kept but dimmer, so a soft dark seam shows
      var bnx = gx, bny = gy, bnz = gz, disp = 0;
      if (onCerebrum && folds) {   // wrinkles from the maze texture, projected from the side the surface faces
        var ax = Math.abs(gx), ay = Math.abs(gy), az = Math.abs(gz), e = 0.01, U, V, axis;
        if (ax >= ay && ax >= az) { axis = 0; U = z; V = y; } else if (ay >= az) { axis = 1; U = x + (x < 0 ? 3.7 : 0); V = z; } else { axis = 2; U = x; V = y + 1.3; }
        a = folds(U, V);
        if (rnd() > (a > 0.5 ? 0.95 : 0.16)) continue;   // mostly ridges; some groove points so the surface feels continuous
        // BUMPS: ridges push out, grooves sink in (real 3D shape), and the normal tilts with the slope (light falls across each bump)
        var du = (folds(U + e, V) - a) / e, dv = (folds(U, V + e) - a) / e, B = 0.028;
        if (axis === 0) { bnz -= B * du; bny -= B * dv; } else if (axis === 1) { bnx -= B * du; bnz -= B * dv; } else { bnx -= B * du; bny -= B * dv; }
        var bl = Math.hypot(bnx, bny, bnz) || 1; bnx /= bl; bny /= bl; bnz /= bl;
        disp = (a - 0.5) * 0.11;
      } else if (onCerebrum) {   // gyri: ridges of a noise field; crests bright, grooves dim
        var n = noise(x * 5.5 + 10, y * 5.5 + 10, z * 5.5 + 10) * 0.7 + noise(x * 11, y * 11, z * 11) * 0.3;
        a = 1 - Math.min(1, Math.abs(Math.sin(n * 14)) * 1.15);
        if (rnd() > 0.12 + 0.88 * a) continue;   // fewer points in the grooves, so the folds show as density
        disp = (a - 0.5) * 0.06;
      } else {            // cerebellum: fine horizontal stripes
        a = 0.5 + 0.5 * Math.sin(y * 70);
        disp = (a - 0.5) * 0.02;
      }
      if (onCerebrum) disp += (noise(x * 2.3 + 20, y * 2.3 + 20, z * 2.3 + 20) - 0.5) * 0.13;   // big soft lumps: organic, not a model
      if (mid) a *= 0.3 + 6 * Math.max(0, Math.abs(x) - 0.015);
      var band = z + (noise(x * 3 + 5, y * 3 + 5, z * 3 + 5) - 0.5) * 0.35;
      pts.push({ x: x + gx * disp, y: y + gy * disp, z: z + gz * disp, nx: bnx, ny: bny, nz: bnz, a: a, ph: rnd() * 6.2832, under: !onCerebrum,
                 band: band,   // front (high) → back (low): pages can re-split the colours with it
                 region: !onCerebrum || band < -0.3 ? 2 : band < 0.25 ? 1 : 0 });
    }
    return true;
    }
    if (!opts.async) { grow(0); return pts; }
    return new Promise(function (resolve) {
      var ms = opts.slice || 8;
      (function slice() { if (grow(performance.now() + ms)) resolve(pts); else setTimeout(slice, 0); })();
    });
  };


  // Loads the fold maze (home/folds.png, grown with reaction-diffusion) → sampler(u, v) in brain units.
  Lab.loadFolds = function (url, pixelsPerUnit) {
    var S = pixelsPerUnit || 170;
    return new Promise(function (resolve) {
      var img = new Image();
      img.onload = function () {
        var c = document.createElement('canvas'); c.width = img.width; c.height = img.height;
        var g = c.getContext('2d'); g.drawImage(img, 0, 0);
        var d = g.getImageData(0, 0, img.width, img.height).data, Wt = img.width, Ht = img.height;
        resolve(function (u, v) {
          var x = u * S, y = v * S, xi = Math.floor(x), yi = Math.floor(y), fx = x - xi, fy = y - yi;
          function at(i, j) { return d[((((j % Ht) + Ht) % Ht) * Wt + (((i % Wt) + Wt) % Wt)) * 4] / 255; }
          var top = at(xi, yi) + (at(xi + 1, yi) - at(xi, yi)) * fx, bot = at(xi, yi + 1) + (at(xi + 1, yi + 1) - at(xi, yi + 1)) * fx;
          return top + (bot - top) * fy;
        });
      };
      img.onerror = function () { resolve(null); };
      img.src = url;
    });
  };

  // Is this point (cerebellum / stem, under the cerebrum) hidden behind the cerebrum from the camera?
  // (vx, vy, vz) = direction towards the camera. The cerebrum is taken as one ellipsoid.
  Lab.brainHidden = function (p, vx, vy, vz) {
    var ox = p.x / 0.8, oy = (p.y - 0.06) / 0.5, oz = p.z / 0.95, ux = vx / 0.8, uy = vy / 0.5, uz = vz / 0.95;
    var c = ox * ox + oy * oy + oz * oz - 1;
    if (c < 0) return true;                                  // inside the cerebrum
    var a = ux * ux + uy * uy + uz * uz, b = ox * ux + oy * uy + oz * uz;
    return b < 0 && b * b - a * c > 0;                       // the line of sight runs into the cerebrum
  };

  // Exactly N points (repeat or drop), ordered left→right so dots travel in a sweep
  Lab.resample = function (pts, N) {
    var out = [], src = DotField.shuffle(pts.slice());
    for (var i = 0; i < N; i++) out.push(src[i % src.length]);
    return out.sort(function (a, b) { return a.x - b.x; });
  };

  Lab.loadProjects = function () {
    return fetch('projects.json').then(function (r) { return r.json(); });
  };
})(window);
