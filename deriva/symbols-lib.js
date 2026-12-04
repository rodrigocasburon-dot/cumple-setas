/* Biblioteca de símbolos como arte lineal vectorial.
   Cada generador recibe un RNG y devuelve { path, path2?, draw?, heavy? } con
   geometría en coordenadas unitarias (cabe en un círculo de radio 1).
   - path / path2: Path2D (trazados tipo SVG), path2 se pinta con el color de acento.
   - draw(ctx, t): para símbolos animados (sólidos 3D) o tipográficos.
   - heavy: demasiados segmentos para teselarlo o repetirlo. */
(function () {
  'use strict';
  var PV = window.PV, TAU = Math.PI * 2, PHI = (1 + Math.sqrt(5)) / 2;
  var pick = PV.pick, range = PV.range;

  function pol(r, a) { return [r * Math.cos(a), r * Math.sin(a)]; }
  function gcd(a, b) { while (b) { var t = b; b = a % b; a = t; } return a; }

  /* Pen: Path2D con una transformación (traslación + rotación + escala uniforme). */
  function Pen() { this.P = new Path2D(); this.set(0, 0, 0, 1); }
  Pen.prototype.set = function (x, y, rot, k) {
    this.x = x; this.y = y; this.r = rot || 0; this.k = k == null ? 1 : k;
    this.c = Math.cos(this.r) * this.k; this.s = Math.sin(this.r) * this.k;
    return this;
  };
  Pen.prototype.reset = function () { return this.set(0, 0, 0, 1); };
  Pen.prototype.tx = function (px, py) { return [this.x + px * this.c - py * this.s, this.y + px * this.s + py * this.c]; };
  Pen.prototype.M = function (x, y) { var p = this.tx(x, y); this.P.moveTo(p[0], p[1]); return this; };
  Pen.prototype.L = function (x, y) { var p = this.tx(x, y); this.P.lineTo(p[0], p[1]); return this; };
  Pen.prototype.Q = function (cx, cy, x, y) {
    var c = this.tx(cx, cy), p = this.tx(x, y); this.P.quadraticCurveTo(c[0], c[1], p[0], p[1]); return this;
  };
  Pen.prototype.C = function (ax, ay, bx, by, x, y) {
    var a = this.tx(ax, ay), b = this.tx(bx, by), p = this.tx(x, y);
    this.P.bezierCurveTo(a[0], a[1], b[0], b[1], p[0], p[1]); return this;
  };
  Pen.prototype.A = function (cx, cy, r, a0, a1, ccw) {
    var p = this.tx(cx, cy); this.P.arc(p[0], p[1], r * this.k, a0 + this.r, a1 + this.r, !!ccw); return this;
  };
  Pen.prototype.Z = function () { this.P.closePath(); return this; };
  Pen.prototype.circle = function (x, y, r) { this.M(x + r, y); return this.A(x, y, r, 0, TAU); };
  Pen.prototype.line = function (a, b) { this.M(a[0], a[1]); return this.L(b[0], b[1]); };
  Pen.prototype.poly = function (pts, close) {
    this.M(pts[0][0], pts[0][1]);
    for (var i = 1; i < pts.length; i++) this.L(pts[i][0], pts[i][1]);
    if (close) this.Z();
    return this;
  };
  Pen.prototype.ngon = function (n, r, a0) {
    var pts = [];
    for (var i = 0; i < n; i++) pts.push(pol(r, a0 + i * TAU / n));
    return this.poly(pts, true);
  };
  Pen.prototype.star = function (n, k, r, a0) {
    var g = gcd(n, k);
    for (var s = 0; s < g; s++) {
      var pts = [];
      for (var j = 0; j < n / g; j++) pts.push(pol(r, a0 + ((s + j * k) % n) * TAU / n));
      this.poly(pts, true);
    }
    return this;
  };
  Pen.prototype.petal = function (r0, r1, a, ha, bulge) {
    var b1 = pol(r0, a - ha), b2 = pol(r0, a + ha), tip = pol(r1, a);
    var rm = r0 + (r1 - r0) * (bulge == null ? 0.5 : bulge);
    var c1 = pol(rm, a - ha * 1.3), c2 = pol(rm, a + ha * 1.3);
    this.M(b1[0], b1[1]); this.Q(c1[0], c1[1], tip[0], tip[1]); this.Q(c2[0], c2[1], b2[0], b2[1]);
    return this;
  };
  // Curva cerrada suave que pasa por los puntos medios (cuadráticas).
  Pen.prototype.smoothClosed = function (pts) {
    var n = pts.length;
    var mid = function (a, b) { return [(a[0] + b[0]) / 2, (a[1] + b[1]) / 2]; };
    var s = mid(pts[n - 1], pts[0]);
    this.M(s[0], s[1]);
    for (var i = 0; i < n; i++) {
      var e = mid(pts[i], pts[(i + 1) % n]);
      this.Q(pts[i][0], pts[i][1], e[0], e[1]);
    }
    return this.Z();
  };
  Pen.prototype.smoothOpen = function (pts) {
    this.M(pts[0][0], pts[0][1]);
    for (var i = 1; i < pts.length - 1; i++) {
      var e = [(pts[i][0] + pts[i + 1][0]) / 2, (pts[i][1] + pts[i + 1][1]) / 2];
      this.Q(pts[i][0], pts[i][1], e[0], e[1]);
    }
    var l = pts[pts.length - 1];
    return this.L(l[0], l[1]);
  };
  // Media luna: círculo R en el origen menos círculo r desplazado d (gruesa a la izquierda).
  Pen.prototype.crescent = function (R, d, r) {
    var x = (d * d + R * R - r * r) / (2 * d), y = Math.sqrt(Math.max(0, R * R - x * x));
    var al = Math.atan2(y, x), be = Math.atan2(y, x - d);
    this.M(x, y); this.A(0, 0, R, al, TAU - al, false); this.A(d, 0, r, -be, be, true);
    return this.Z();
  };

  function out(p, q, extra) {
    var o = { path: p ? p.P : null, path2: q ? q.P : null };
    if (extra) for (var k in extra) o[k] = extra[k];
    return o;
  }

  /* ================= GEOMETRÍA SAGRADA ================= */

  function seedOfLife() {
    var p = new Pen(), q = new Pen(), r = 0.5;
    p.circle(0, 0, r);
    for (var k = 0; k < 6; k++) { var c = pol(r, k * TAU / 6 + TAU / 4); p.circle(c[0], c[1], r); }
    q.circle(0, 0, 1);
    return out(p, q);
  }

  function flowerOfLife() {
    var p = new Pen(), q = new Pen(), r = 1 / 3;
    p.circle(0, 0, r);
    for (var k = 0; k < 6; k++) {
      var a = k * TAU / 6 + TAU / 4;
      var c1 = pol(r, a), c2 = pol(2 * r, a), c3 = pol(r * Math.sqrt(3), a + TAU / 12);
      p.circle(c1[0], c1[1], r); p.circle(c2[0], c2[1], r); p.circle(c3[0], c3[1], r);
    }
    q.circle(0, 0, 1);
    return out(p, q);
  }

  function fruitCenters() {
    var c = [[0, 0]];
    for (var k = 0; k < 6; k++) { var a = k * TAU / 6 + TAU / 4; c.push(pol(0.4, a)); c.push(pol(0.8, a)); }
    return c;
  }
  function fruitOfLife() {
    var p = new Pen(), q = new Pen();
    fruitCenters().forEach(function (c, i) { (i === 0 ? q : p).circle(c[0], c[1], 0.2); });
    return out(p, q);
  }
  function metatron() {
    var p = new Pen(), q = new Pen(), cs = fruitCenters();
    cs.forEach(function (c) { p.circle(c[0], c[1], 0.2); });
    for (var i = 0; i < cs.length; i++) for (var j = i + 1; j < cs.length; j++) q.line(cs[i], cs[j]);
    return out(p, q);
  }

  function vesica() {
    var p = new Pen(), q = new Pen(), R = 0.62, c = 0.31, ys = Math.sqrt(R * R - c * c);
    p.circle(-c, 0, R); p.circle(c, 0, R);
    q.line([0, -ys], [0, ys]); q.line([-c, 0], [c, 0]);
    q.poly([[-c, 0], [0, -ys], [c, 0], [0, ys]], true);
    q.poly([[-c, 0], [c, 0], [0, -ys]], true);
    q.poly([[-c, 0], [c, 0], [0, ys]], true);
    return out(p, q);
  }

  // Sólidos en 3D girando: aristas = pares de vértices a distancia mínima.
  function edgesByMin(v) {
    var min = Infinity, e = [], i, j, d;
    for (i = 0; i < v.length; i++) for (j = i + 1; j < v.length; j++) {
      d = Math.hypot(v[i][0] - v[j][0], v[i][1] - v[j][1], v[i][2] - v[j][2]);
      if (d < min) min = d;
    }
    for (i = 0; i < v.length; i++) for (j = i + 1; j < v.length; j++) {
      d = Math.hypot(v[i][0] - v[j][0], v[i][1] - v[j][1], v[i][2] - v[j][2]);
      if (d < min * 1.01) e.push([i, j]);
    }
    return e;
  }
  function signs(base) {
    var outv = [];
    var nz = base.map(function (x) { return x !== 0; });
    for (var m = 0; m < 8; m++) {
      var ok = true, v = [];
      for (var k = 0; k < 3; k++) {
        var bit = (m >> k) & 1;
        if (!nz[k] && bit) { ok = false; break; }
        v.push(bit ? -base[k] : base[k]);
      }
      if (ok) outv.push(v);
    }
    return outv;
  }
  function cyc(base) { // permutaciones cíclicas con signos
    var a = base, r = [];
    [[a[0], a[1], a[2]], [a[2], a[0], a[1]], [a[1], a[2], a[0]]].forEach(function (b) { r = r.concat(signs(b)); });
    return r;
  }
  function make3D(verts, edges, rng, ring) {
    var m = 0;
    verts.forEach(function (v) { m = Math.max(m, Math.hypot(v[0], v[1], v[2])); });
    verts = verts.map(function (v) { return [v[0] / m, v[1] / m, v[2] / m]; });
    var sx = range(rng, 0.08, 0.22) * PV.sign(rng), sy = range(rng, 0.1, 0.25) * PV.sign(rng), tilt = rng() * TAU;
    var q = null;
    if (ring) { q = new Pen(); q.circle(0, 0, 1); }
    var pr = verts.map(function () { return [0, 0]; });
    return out(null, q, {
      draw: function (ctx, t) {
        var ax = tilt + t * sx, ay = t * sy;
        var cxr = Math.cos(ax), sxr = Math.sin(ax), cyr = Math.cos(ay), syr = Math.sin(ay);
        for (var i = 0; i < verts.length; i++) {
          var v = verts[i];
          var x1 = v[0] * cyr + v[2] * syr, z1 = -v[0] * syr + v[2] * cyr;
          var y2 = v[1] * cxr - z1 * sxr, z2 = v[1] * sxr + z1 * cxr;
          var f = 0.86 * 3 / (3 + z2);
          pr[i][0] = x1 * f; pr[i][1] = y2 * f;
        }
        var P = new Path2D();
        for (var e = 0; e < edges.length; e++) {
          var a = pr[edges[e][0]], b = pr[edges[e][1]];
          P.moveTo(a[0], a[1]); P.lineTo(b[0], b[1]);
        }
        ctx.stroke(P);
      }
    });
  }
  function platonic(rng) {
    var k = Math.floor(rng() * 5), v;
    if (k === 0) v = [[1, 1, 1], [1, -1, -1], [-1, 1, -1], [-1, -1, 1]];
    else if (k === 1) v = signs([1, 1, 1]);
    else if (k === 2) v = [[1, 0, 0], [-1, 0, 0], [0, 1, 0], [0, -1, 0], [0, 0, 1], [0, 0, -1]];
    else if (k === 3) v = cyc([0, 1, PHI]);
    else v = signs([1, 1, 1]).concat(cyc([0, 1 / PHI, PHI]));
    return make3D(v, edgesByMin(v), rng, rng() < 0.5);
  }
  function merkaba(rng) {
    var a = [[1, 1, 1], [1, -1, -1], [-1, 1, -1], [-1, -1, 1]];
    var b = a.map(function (v) { return [-v[0], -v[1], -v[2]]; });
    var v = a.concat(b), e = [];
    for (var i = 0; i < 4; i++) for (var j = i + 1; j < 4; j++) { e.push([i, j]); e.push([i + 4, j + 4]); }
    return make3D(v, e, rng, true);
  }

  function sriYantra() {
    var p = new Pen(), q = new Pen(), R = 0.44;
    var down = [[-0.62, 1.0], [-0.75, 0.32], [-0.4, 0.68], [-0.5, 0.1], [-0.18, 0.45]];
    var up = [[0.62, -1.0], [0.35, -0.62], [0.75, -0.36], [0.12, -0.42]];
    var tri = function (d) {
      var yb = d[0], ya = d[1];
      var w = Math.min(Math.sqrt(Math.max(0, 1 - yb * yb)), Math.abs(ya - yb) * 0.8);
      p.poly([[-w * R, yb * R], [w * R, yb * R], [0, ya * R]], true);
    };
    down.forEach(tri); up.forEach(tri);
    q.circle(0, 0, 0.02); q.circle(0, 0, R + 0.01);
    var i;
    for (i = 0; i < 8; i++) q.petal(R + 0.01, 0.58, i * TAU / 8 - Math.PI / 2, Math.PI / 8 * 0.95, 0.5);
    for (i = 0; i < 16; i++) p.petal(0.6, 0.72, i * TAU / 16 - Math.PI / 2, Math.PI / 16 * 0.95, 0.5);
    p.circle(0, 0, 0.6); p.circle(0, 0, 0.74); p.circle(0, 0, 0.77);
    [[0.84, 0.1], [0.8, 0.1]].forEach(function (sd) {
      var s = sd[0], g = 0.13, d = sd[1];
      for (var k = 0; k < 4; k++) {
        q.set(0, 0, k * TAU / 4, 1);
        q.poly([[-s, -s], [-g, -s], [-g, -s - d], [g, -s - d], [g, -s], [s, -s]], false);
      }
    });
    q.reset();
    return out(p, q);
  }

  function goldenSpiral(rng) {
    var fib = [1, 1, 2, 3, 5, 8, 13, 21], n = rng() < 0.5 ? 7 : 8;
    var order = ['b', 'r', 't', 'l'];
    var sq = [[0, 0, 1, 1, 'b']], bb = [0, 0, 1, 1];
    for (var i = 1; i < n; i++) {
      var s = fib[i], ty = order[i % 4], r;
      if (ty === 'r') r = [bb[2], bb[1], bb[2] + s, bb[1] + s];
      else if (ty === 't') r = [bb[0], bb[3], bb[0] + s, bb[3] + s];
      else if (ty === 'l') r = [bb[0] - s, bb[1], bb[0], bb[1] + s];
      else r = [bb[0], bb[1] - s, bb[0] + s, bb[1]];
      r.push(ty); sq.push(r);
      bb = [Math.min(bb[0], r[0]), Math.min(bb[1], r[1]), Math.max(bb[2], r[2]), Math.max(bb[3], r[3])];
    }
    var cx = (bb[0] + bb[2]) / 2, cy = (bb[1] + bb[3]) / 2;
    var k = 1.9 / Math.max(bb[2] - bb[0], bb[3] - bb[1]);
    var p = new Pen().set(-cx * k, -cy * k, 0, k), q = new Pen().set(-cx * k, -cy * k, 0, k);
    var first = true;
    sq.forEach(function (r) {
      q.poly([[r[0], r[1]], [r[2], r[1]], [r[2], r[3]], [r[0], r[3]]], true);
      var s = r[2] - r[0], c, a0;
      if (r[4] === 'b') { c = [r[2], r[3]]; a0 = Math.PI; }
      else if (r[4] === 'r') { c = [r[0], r[3]]; a0 = -Math.PI / 2; }
      else if (r[4] === 't') { c = [r[0], r[1]]; a0 = 0; }
      else { c = [r[2], r[1]]; a0 = Math.PI / 2; }
      if (first) { p.M(c[0] + s * Math.cos(a0), c[1] + s * Math.sin(a0)); first = false; }
      p.A(c[0], c[1], s, a0, a0 + Math.PI / 2);
    });
    return out(p, q);
  }

  function penrose(rng) {
    var tris = [], i;
    for (i = 0; i < 10; i++) {
      var B = pol(1, (2 * i - 1) * Math.PI / 10), C = pol(1, (2 * i + 1) * Math.PI / 10);
      if (i % 2 === 0) { var tmp = B; B = C; C = tmp; }
      tris.push([0, [0, 0], B, C]);
    }
    var iters = rng() < 0.5 ? 4 : 5;
    var lerp2 = function (a, b, t) { return [a[0] + (b[0] - a[0]) * t, a[1] + (b[1] - a[1]) * t]; };
    for (var it = 0; it < iters; it++) {
      var res = [];
      tris.forEach(function (T) {
        var c = T[0], A = T[1], Bv = T[2], Cv = T[3];
        if (c === 0) {
          var P = lerp2(A, Bv, 1 / PHI);
          res.push([0, Cv, P, Bv], [1, P, Cv, A]);
        } else {
          var Q = lerp2(Bv, A, 1 / PHI), R = lerp2(Bv, Cv, 1 / PHI);
          res.push([1, R, Cv, A], [1, Q, R, Bv], [0, R, Q, A]);
        }
      });
      tris = res;
    }
    var p = new Pen(), q = new Pen();
    tris.forEach(function (T) { var pen = T[0] ? q : p; pen.M(T[3][0], T[3][1]); pen.L(T[1][0], T[1][1]); pen.L(T[2][0], T[2][1]); });
    return out(p, q, { heavy: true });
  }

  /* ================= MANDALAS ================= */

  function mandala(rng) {
    var p = new Pen(), q = new Pen();
    var n = pick(rng, [6, 8, 12, 16]), off = rng() < 0.5 ? 0 : Math.PI / n;
    var r = range(rng, 0.06, 0.12), layer = 0, i;
    p.circle(0, 0, r);
    if (rng() < 0.6) q.star(n, Math.max(2, Math.floor(n / 2) - 1), r * 0.9, off);
    var types = ['petals', 'ring', 'dots', 'scallop', 'zigzag', 'rays', 'double', 'petals', 'double'];
    while (r < 0.9) {
      var dr = range(rng, 0.07, 0.16), r1 = Math.min(0.97, r + dr), ty = pick(rng, types);
      var k = n * (rng() < 0.5 ? 1 : 2), a0 = off + (layer % 2) * Math.PI / k, a;
      if (ty === 'petals') {
        var hw = Math.PI / k * range(rng, 0.6, 1.0);
        for (i = 0; i < k; i++) p.petal(r, r1, a0 + i * TAU / k, hw, 0.5);
      } else if (ty === 'double') {
        for (i = 0; i < k; i++) {
          a = a0 + i * TAU / k;
          p.petal(r, r1, a, Math.PI / k * 0.95, 0.5);
          q.petal(r, r + (r1 - r) * 0.65, a, Math.PI / k * 0.45, 0.5);
        }
      } else if (ty === 'ring') {
        p.circle(0, 0, r1);
        if (rng() < 0.5) q.circle(0, 0, r1 - 0.018);
      } else if (ty === 'dots') {
        var rm = (r + r1) / 2, rad = Math.min(dr * 0.3, Math.PI * rm / k * 0.6);
        for (i = 0; i < k; i++) { var c = pol(rm, a0 + i * TAU / k); q.circle(c[0], c[1], rad); }
        p.circle(0, 0, r1);
      } else if (ty === 'scallop') {
        var s0 = pol(r, a0), rc = 2 * r1 - r;
        p.M(s0[0], s0[1]);
        for (i = 0; i < k; i++) {
          a = a0 + i * TAU / k;
          var cc = pol(rc, a + Math.PI / k), e = pol(r, a + TAU / k);
          p.Q(cc[0], cc[1], e[0], e[1]);
        }
      } else if (ty === 'zigzag') {
        var pts = [];
        for (i = 0; i < k * 2; i++) pts.push(pol(i % 2 ? r1 : r, a0 + i * Math.PI / k));
        p.poly(pts, true);
      } else {
        for (i = 0; i < k; i++) { a = a0 + i * TAU / k; q.line(pol(r, a), pol(r1, a)); }
        p.circle(0, 0, r1);
      }
      r = r1; layer++;
    }
    return out(p, q);
  }

  function lotus(rng) {
    var p = new Pen(), q = new Pen(), n = pick(rng, [8, 10, 12]), i, a;
    q.circle(0, 0, 0.12); q.circle(0, 0, 0.06);
    for (i = 0; i < n; i++) {
      a = i * TAU / n;
      p.petal(0.14, 0.55, a, Math.PI / n, 0.45);
      q.line(pol(0.17, a), pol(0.44, a));
    }
    for (i = 0; i < n; i++) p.petal(0.2, 0.78, (i + 0.5) * TAU / n, Math.PI / n, 0.45);
    for (i = 0; i < 2 * n; i++) q.petal(0.55, 0.97, (i + 0.25) * TAU / (2 * n), Math.PI / (2 * n) * 0.95, 0.4);
    return out(p, q);
  }

  function rosette(rng) {
    var p = new Pen(), q = new Pen(), k = pick(rng, [8, 10, 12, 16]), R = range(rng, 0.5, 0.62);
    var rc = R * Math.sin(Math.PI / k) * 1.02, i, a, c;
    for (i = 0; i < k; i++) {
      a = i * TAU / k; c = pol(R, a);
      p.circle(c[0], c[1], rc); q.circle(c[0], c[1], rc * 0.5);
      q.line(pol(0.08, a), pol(R - rc, a));
    }
    p.circle(0, 0, R - rc); p.circle(0, 0, R + rc); p.circle(0, 0, 0.97); p.circle(0, 0, 0.08);
    q.star(k, Math.max(2, Math.floor(k / 2) - 1), R - rc, 0);
    var rr = Math.min(Math.PI * (R + rc + 0.97) / 2 / k, (0.97 - R - rc) / 2) * 0.85;
    for (i = 0; i < k; i++) { c = pol((R + rc + 0.97) / 2, (i + 0.5) * TAU / k); p.circle(c[0], c[1], rr); }
    return out(p, q);
  }

  /* ================= SÍMBOLOS UNIVERSALES ================= */

  function spiral(rng) {
    var p = new Pen(), q = new Pen(), turns = range(rng, 3, 5.5), arms = pick(rng, [1, 1, 2, 3]), N = 360;
    for (var a = 0; a < arms; a++) {
      var pts = [];
      for (var i = 0; i <= N; i++) { var u = i / N; pts.push(pol(0.03 + 0.94 * u, u * turns * TAU + a * TAU / arms)); }
      (a % 2 ? q : p).poly(pts, false);
    }
    return out(p, q);
  }

  function triskel(rng) {
    var p = new Pen(), q = new Pen(), Th = range(rng, 1.6, 2.4) * TAU, rr = 0.36, dc = 0.44;
    for (var k = 0; k < 3; k++) {
      var ca = k * TAU / 3 - Math.PI / 2, c = pol(dc, ca), phi0 = ca + Math.PI - Th, pts = [];
      for (var i = 0; i <= 160; i++) {
        var u = i / 160, r = rr * u, th = u * Th + phi0;
        pts.push([c[0] + r * Math.cos(th), c[1] + r * Math.sin(th)]);
      }
      pts.push([0, 0]);
      p.poly(pts, false);
    }
    q.circle(0, 0, 0.95);
    return out(p, q);
  }

  function ouroboros() {
    var p = new Pen(), q = new Pen(), R0 = 0.66, R1 = 0.84, Rm = 0.75, top = -Math.PI / 2, gap = 0.42, a;
    var s = pol(R1, top + gap);
    p.M(s[0], s[1]); p.A(0, 0, R1, top + gap, top + TAU - 0.05);
    var c1 = pol(R1 - 0.04, top + TAU + 0.06), t1 = pol(Rm, top + TAU + 0.14), c2 = pol(R0 + 0.04, top + TAU + 0.06), e2 = pol(R0, top + TAU - 0.05);
    p.Q(c1[0], c1[1], t1[0], t1[1]); p.Q(c2[0], c2[1], e2[0], e2[1]);
    p.A(0, 0, R0, top + TAU - 0.05, top + gap, true);
    p.smoothOpen([pol(R0, top + gap), pol(R0 - 0.05, top + gap * 0.6), pol(Rm - 0.05, top + 0.03),
      pol(Rm, top + 0.1), pol(Rm + 0.03, top + 0.02), pol(R1 + 0.06, top + gap * 0.6), pol(R1, top + gap)]);
    for (a = top + gap + 0.15; a < top + TAU - 0.25; a += 0.16) {
      q.poly([pol(R1 - 0.03, a - 0.05), pol(Rm, a + 0.03), pol(R0 + 0.03, a - 0.05)], false);
    }
    q.circle(0, 0, 0.5);
    return out(p, q);
  }

  function yinYang() {
    var p = new Pen(), q = new Pen();
    p.circle(0, 0, 1);
    p.M(0, -1); p.A(0, -0.5, 0.5, -Math.PI / 2, Math.PI / 2, false); p.A(0, 0.5, 0.5, -Math.PI / 2, Math.PI / 2, true);
    q.circle(0, -0.5, 0.12); q.circle(0, 0.5, 0.12);
    return out(p, q);
  }

  function sefirot() {
    var n = [[0, 0], [1, 0.6], [-1, 0.6], [1, 2], [-1, 2], [0, 2.6], [1, 3.4], [-1, 3.4], [0, 4.2], [0, 5.4]];
    var paths = [[0, 1], [0, 2], [0, 5], [1, 2], [1, 5], [1, 3], [2, 5], [2, 4], [3, 4], [3, 5], [3, 6],
      [4, 5], [4, 7], [5, 6], [5, 7], [5, 8], [6, 7], [6, 8], [7, 8], [8, 9], [6, 9], [7, 9]];
    var k = 2 / 6.0 * 0.95, p = new Pen().set(0, -2.7 * k, 0, k), q = new Pen().set(0, -2.7 * k, 0, k);
    paths.forEach(function (e) { p.line(n[e[0]], n[e[1]]); });
    n.forEach(function (c) { q.circle(c[0], c[1], 0.3); });
    return out(p, q);
  }
  function lifeTree(rng) {
    var p = new Pen(), q = new Pen();
    q.circle(0, 0, 1);
    p.line([0, 0.25], [0, -0.08]);
    function branch(x, y, ang, len, d, ratio, spread) {
      var ex = x + Math.cos(ang) * len, ey = y + Math.sin(ang) * len;
      if (Math.hypot(ex, ey) > 0.95) return;
      p.line([x, y], [ex, ey]);
      if (d <= 0) { q.circle(ex, ey, 0.012); return; }
      var sp = spread * range(rng, 0.8, 1.2);
      branch(ex, ey, ang - sp, len * ratio, d - 1, ratio, spread);
      branch(ex, ey, ang + sp, len * ratio, d - 1, ratio, spread);
    }
    branch(0, -0.08, -Math.PI / 2, 0.25, 6, 0.72, range(rng, 0.35, 0.55));
    branch(0, 0.25, Math.PI / 2, 0.17, 5, 0.7, range(rng, 0.5, 0.7));
    return out(p, q);
  }
  function treeOfLife(rng) { return rng() < 0.5 ? sefirot() : lifeTree(rng); }

  function sunMoon(rng) {
    var p = new Pen(), q = new Pen(), k = pick(rng, [12, 16, 20]);
    p.circle(0, 0, 0.42);
    for (var i = 0; i < k; i++) {
      var a = i * TAU / k;
      if (i % 2) { p.line(pol(0.5, a), pol(0.92, a)); continue; }
      var pts = [];
      for (var j = 0; j <= 20; j++) {
        var r = 0.5 + 0.32 * j / 20, off = 0.04 * Math.sin(j / 20 * TAU * 1.5), b = pol(r, a);
        pts.push([b[0] - Math.sin(a) * off, b[1] + Math.cos(a) * off]);
      }
      p.poly(pts, false);
    }
    q.set(-0.02, 0, rng() * TAU, 1).crescent(0.3, 0.14, 0.27);
    return out(p, q);
  }

  function stars(rng) {
    var p = new Pen(), q = new Pen(), n = pick(rng, [5, 6, 7, 8, 9, 10, 12]), ks = [];
    for (var k = 2; k < n / 2; k++) ks.push(k);
    var kk = pick(rng, ks);
    p.star(n, kk, 0.95, -Math.PI / 2);
    q.star(n, kk, 0.5, -Math.PI / 2 + Math.PI / n);
    q.ngon(n, 0.22, -Math.PI / 2);
    if (rng() < 0.5) p.circle(0, 0, 0.97);
    return out(p, q);
  }

  function waves(rng) {
    var p = new Pen(), q = new Pen(), cnt = Math.floor(range(rng, 6, 10)), k = pick(rng, [0, 3, 5, 6, 8]);
    for (var i = 0; i < cnt; i++) {
      var r = 0.1 + 0.85 * (i + 1) / cnt, pen = i % 2 ? q : p;
      var amp = k ? 0.03 * (i / cnt) * range(rng, 0.5, 1.2) : 0, ph = rng() * TAU;
      if (!amp) { pen.circle(0, 0, r); continue; }
      var pts = [];
      for (var j = 0; j < 240; j++) { var a = j / 240 * TAU; pts.push(pol(r + amp * Math.sin(k * a + ph), a)); }
      pen.poly(pts, true);
    }
    return out(p, q);
  }

  function maze(rng) {
    var p = new Pen(), q = new Pen(), rings = Math.floor(range(rng, 5, 8)), r0 = 0.12, r1 = 0.95, dr = (r1 - r0) / rings;
    for (var i = 0; i <= rings; i++) {
      var r = r0 + i * dr, gaps = (i === 0 || i === rings) ? 1 : 1 + Math.floor(rng() * 2);
      var gw = Math.min(0.6, dr * 0.9 / r), gs = [];
      for (var g = 0; g < gaps; g++) gs.push(rng() * TAU);
      gs.sort(function (a, b) { return a - b; });
      for (g = 0; g < gaps; g++) {
        var a0 = gs[g] + gw / 2, a1 = (g + 1 < gaps ? gs[g + 1] : gs[0] + TAU) - gw / 2;
        if (a1 > a0) { var s = pol(r, a0); p.M(s[0], s[1]); p.A(0, 0, r, a0, a1); }
      }
      if (i < rings) {
        var walls = 1 + Math.floor(rng() * (2 + i));
        for (var w = 0; w < walls; w++) { var a = rng() * TAU; p.line(pol(r, a), pol(r + dr, a)); }
      }
    }
    q.circle(0, 0, 0.04);
    return out(p, q);
  }
  function meander(rng) {
    var p = new Pen(), q = new Pen(), N = pick(rng, [16, 20, 24]), r0 = 0.68, r1 = 0.92;
    var cell = [[0, 0], [0, 0.85], [0.7, 0.85], [0.7, 0.3], [0.35, 0.3], [0.35, 0.55]];
    var map = function (u, v) { return pol(r0 + (r1 - r0) * v, u / N * TAU); };
    for (var i = 0; i < N; i++) {
      var pts = [];
      for (var s = 0; s < cell.length - 1; s++) {
        var a = cell[s], b = cell[s + 1];
        for (var j = 0; j < 4; j++) { var t = j / 4; pts.push(map(i + a[0] + (b[0] - a[0]) * t, a[1] + (b[1] - a[1]) * t)); }
      }
      pts.push(map(i + 0.35, 0.55));
      p.poly(pts, false);
    }
    p.circle(0, 0, r0);
    q.circle(0, 0, r1 + 0.04);
    q.star(8, 3, 0.55, 0);
    q.circle(0, 0, 0.12);
    return out(p, q);
  }
  function labyrinth(rng) { return rng() < 0.5 ? maze(rng) : meander(rng); }

  function knot(rng) {
    var pq = pick(rng, [[2, 3], [2, 5], [3, 4], [3, 5], [2, 7], [3, 7], [4, 5]]);
    var P = pq[0], Qn = pq[1], R = 0.6, r = range(rng, 0.25, 0.32), w = 0.035, N = 720;
    var f = function (t) { var rr = R + r * Math.cos(Qn * t); return [rr * Math.cos(P * t), rr * Math.sin(P * t)]; };
    var A = [], B = [];
    for (var i = 0; i < N; i++) {
      var t = i / N * TAU, a = f(t), b = f(t + 1e-3);
      var dx = b[0] - a[0], dy = b[1] - a[1], l = Math.hypot(dx, dy) || 1, nx = -dy / l, ny = dx / l;
      A.push([a[0] + nx * w, a[1] + ny * w]); B.push([a[0] - nx * w, a[1] - ny * w]);
    }
    var p = new Pen(), q = new Pen();
    p.poly(A, true); q.poly(B, true);
    return out(p, q, { heavy: true });
  }

  /* ================= TRADICIONES ================= */

  function om(rng) {
    var q = new Pen(), n = pick(rng, [12, 16]);
    q.circle(0, 0, 0.8);
    for (var i = 0; i < n; i++) q.petal(0.8, 0.97, i * TAU / n, Math.PI / n * 0.9, 0.5);
    return out(null, q, {
      draw: function (ctx) {
        ctx.save();
        ctx.scale(0.01, 0.01);
        ctx.lineWidth *= 100;
        ctx.font = '105px "Nirmala UI", "Mangal", "Noto Sans Devanagari", "Kohinoor Devanagari", serif';
        ctx.textAlign = 'center';
        ctx.textBaseline = 'middle';
        ctx.strokeText('ॐ', 0, 6);
        ctx.restore();
      }
    });
  }

  function hamsa() {
    var p = new Pen(), q = new Pen();
    var right = [[0, -0.98], [0.12, -0.92], [0.13, -0.42], [0.16, -0.4], [0.18, -0.82], [0.3, -0.9], [0.41, -0.8],
      [0.42, -0.25], [0.52, -0.12], [0.7, -0.28], [0.82, -0.22], [0.78, -0.02], [0.62, 0.25], [0.5, 0.58], [0.32, 0.82], [0, 0.92]];
    var pts = right.slice();
    for (var i = right.length - 2; i >= 1; i--) pts.push([-right[i][0], right[i][1]]);
    p.smoothClosed(pts);
    q.set(0, 0.3, 0, 0.2);
    q.circle(0, 0, 1);
    for (var k = 0; k < 6; k++) q.petal(0.25, 0.95, k * TAU / 6 - Math.PI / 2, 0.35, 0.5);
    q.reset();
    q.M(-0.3, -0.12); q.Q(0, -0.22, 0.3, -0.12);
    return out(p, q);
  }

  function ankh() {
    var p = new Pen(), q = new Pen();
    p.M(0, -0.2); p.C(-0.38, -0.45, -0.3, -0.95, 0, -0.95); p.C(0.3, -0.95, 0.38, -0.45, 0, -0.2);
    q.M(0, -0.32); q.C(-0.22, -0.5, -0.18, -0.82, 0, -0.82); q.C(0.18, -0.82, 0.22, -0.5, 0, -0.32);
    p.poly([[-0.55, -0.2], [0.55, -0.2], [0.55, -0.06], [-0.55, -0.06]], true);
    p.poly([[-0.07, -0.06], [-0.13, 0.95], [0.13, 0.95], [0.07, -0.06]], false);
    return out(p, q);
  }

  var RUNES = [
    [[0, 0, 0, 1], [0, 0.35, 0.5, 0.05], [0, 0.6, 0.5, 0.3]],
    [[0, 1, 0, 0], [0, 0, 0.5, 0.3], [0.5, 0.3, 0.5, 1]],
    [[0, 0, 0, 1], [0, 0.25, 0.4, 0.5], [0.4, 0.5, 0, 0.75]],
    [[0, 0, 0, 1], [0, 0, 0.5, 0.25], [0, 0.3, 0.5, 0.55]],
    [[0, 0, 0, 1], [0, 0, 0.45, 0.22], [0.45, 0.22, 0, 0.5], [0, 0.5, 0.45, 1]],
    [[0.45, 0, 0, 0.5], [0, 0.5, 0.45, 1]],
    [[0, 0, 0.6, 1], [0.6, 0, 0, 1]],
    [[0, 0, 0, 1], [0, 0, 0.4, 0.2], [0.4, 0.2, 0, 0.45]],
    [[0, 0, 0, 1], [0.5, 0, 0.5, 1], [0, 0.35, 0.5, 0.6]],
    [[0.3, 0, 0.3, 1], [0, 0.35, 0.6, 0.6]],
    [[0.3, 0, 0.3, 1]],
    [[0.25, 0.1, 0, 0.35], [0, 0.35, 0.25, 0.6], [0.35, 0.4, 0.6, 0.65], [0.6, 0.65, 0.35, 0.9]],
    [[0.3, 0, 0.3, 1], [0.3, 0, 0.55, 0.2], [0.3, 1, 0.05, 0.8]],
    [[0.3, 0, 0.3, 1], [0.3, 0.4, 0, 0], [0.3, 0.4, 0.6, 0]],
    [[0.5, 0, 0.1, 0.4], [0.1, 0.4, 0.5, 0.6], [0.5, 0.6, 0.1, 1]],
    [[0.3, 0, 0.3, 1], [0.3, 0, 0, 0.3], [0.3, 0, 0.6, 0.3]],
    [[0, 0, 0, 1], [0, 0, 0.45, 0.25], [0.45, 0.25, 0, 0.5], [0, 0.5, 0.45, 0.75], [0.45, 0.75, 0, 1]],
    [[0, 0, 0, 1], [0.6, 0, 0.6, 1], [0, 0, 0.6, 0.4], [0.6, 0, 0, 0.4]],
    [[0, 0, 0, 1], [0, 0, 0.45, 0.3]],
    [[0.3, 0, 0, 0.3], [0, 0.3, 0.3, 0.6], [0.3, 0.6, 0.6, 0.3], [0.6, 0.3, 0.3, 0], [0.3, 0.6, 0, 1], [0.3, 0.6, 0.6, 1]],
    [[0, 0, 0, 1], [0.6, 0, 0.6, 1], [0, 0, 0.6, 1], [0.6, 0, 0, 1]],
    [[0.3, 0, 0.6, 0.5], [0.6, 0.5, 0.3, 1], [0.3, 1, 0, 0.5], [0, 0.5, 0.3, 0]]
  ];
  function drawRune(pen, rune) {
    rune.forEach(function (s) { pen.line([s[0] - 0.3, s[1] - 0.5], [s[2] - 0.3, s[3] - 0.5]); });
  }
  function runes(rng) {
    var p = new Pen(), q = new Pen(), n = pick(rng, [8, 12, 16, 22]);
    q.circle(0, 0, 0.97); q.circle(0, 0, 0.56);
    var start = Math.floor(rng() * RUNES.length);
    for (var i = 0; i < n; i++) {
      var a = i / n * TAU, c = pol(0.765, a);
      p.set(c[0], c[1], a + Math.PI / 2, 0.22);
      drawRune(p, RUNES[(start + i) % RUNES.length]);
    }
    p.set(0, 0, 0, 0.7);
    drawRune(p, pick(rng, RUNES));
    return out(p, q);
  }

  function dharmaWheel() {
    var p = new Pen(), q = new Pen();
    p.circle(0, 0, 0.8); p.circle(0, 0, 0.7); p.circle(0, 0, 0.18); q.circle(0, 0, 0.08);
    for (var i = 0; i < 8; i++) {
      var a = i * TAU / 8, k = pol(0.88, a);
      p.line(pol(0.18, a), pol(0.7, a));
      q.petal(0.2, 0.68, a, 0.06, 0.5);
      q.circle(k[0], k[1], 0.07);
    }
    return out(p, q);
  }

  function tripleMoon() {
    var p = new Pen(), q = new Pen();
    p.circle(0, 0, 0.34);
    q.set(-0.62, 0, 0, 1).crescent(0.33, 0.16, 0.3);
    q.set(0.62, 0, Math.PI, 1).crescent(0.33, 0.16, 0.3);
    q.reset();
    p.circle(0, 0, 0.26);
    return out(p, q);
  }

  /* ================= NATURALEZA ================= */

  function mushroomOne(p, q, cx, cy, tilt, s, rng) {
    p.set(cx, cy, tilt, s); q.set(cx, cy, tilt, s);
    var conical = rng() < 0.4;
    var w = conical ? range(rng, 0.32, 0.45) : range(rng, 0.5, 0.68);
    var rim = conical ? range(rng, -0.25, -0.15) : range(rng, -0.4, -0.3);
    var sw = conical ? range(rng, 0.06, 0.09) : range(rng, 0.1, 0.15);
    if (conical) { p.M(-w, rim); p.C(-w * 0.6, -1.1, w * 0.6, -1.1, w, rim); }
    else { p.M(-w, rim); p.C(-w, -1.0, w, -1.0, w, rim); }
    p.Q(0, rim + 0.18, -w, rim);
    for (var j = 1; j < 8; j++) {
      var x = -w + 2 * w * j / 8, u = x / w;
      q.line([x * 0.92, rim + 0.09 * (1 - u * u)], [x * 0.35, rim + 0.12]);
    }
    var bend = conical ? range(rng, -0.25, 0.25) : 0;
    p.M(-sw, rim + 0.13); p.Q(-sw * 1.4 + bend, 0.4, -sw * 1.2, 0.9); p.L(sw * 1.2, 0.9); p.Q(sw * 1.4 + bend, 0.4, sw, rim + 0.13);
    if (!conical) {
      var spots = 3 + Math.floor(rng() * 4);
      for (var k = 0; k < spots; k++) {
        var sx = range(rng, -0.6, 0.6) * w, top = rim + (-0.85 - rim) * (1 - (sx / w) * (sx / w));
        q.circle(sx, range(rng, top + 0.08, rim - 0.06), range(rng, 0.03, 0.06));
      }
    }
    p.reset(); q.reset();
  }
  function mushrooms(rng) {
    var p = new Pen(), q = new Pen(), n = pick(rng, [1, 2, 3]);
    if (n === 1) mushroomOne(p, q, 0, 0, 0, 1, rng);
    else {
      mushroomOne(p, q, -0.15, 0.05, -0.05, 0.75, rng);
      mushroomOne(p, q, 0.48, 0.42, 0.2, 0.42, rng);
      if (n === 3) mushroomOne(p, q, -0.62, 0.5, -0.25, 0.36, rng);
    }
    q.M(-0.9, 0.92); q.Q(0, 0.84, 0.9, 0.92);
    return out(p, q);
  }

  function leaf(rng) {
    var p = new Pen(), q = new Pen(), wd = range(rng, 0.35, 0.55), tip = -0.95, base = 0.72;
    p.M(0, base); p.C(wd * 1.25, base - 0.25, wd, tip + 0.35, 0, tip);
    p.C(-wd, tip + 0.35, -wd * 1.25, base - 0.25, 0, base); p.Z();
    p.line([0, base], [0.04, 0.97]);
    q.line([0, base], [0, tip + 0.05]);
    var n = Math.floor(range(rng, 5, 8));
    for (var i = 0; i < n; i++) {
      var y = base - 0.12 - (base - tip - 0.4) * i / (n - 1);
      var hw = wd * 0.95 * Math.sin(Math.PI * (base - y) / (base - tip));
      [-1, 1].forEach(function (s) { q.M(0, y); q.Q(s * hw * 0.5, y - 0.04, s * hw * 0.85, y - 0.14); });
    }
    return out(p, q);
  }

  function honeycomb(rng) {
    var p = new Pen(), q = new Pen(), h = 0.2;
    for (var qq = -2; qq <= 2; qq++) for (var r = -2; r <= 2; r++) {
      if (Math.abs(qq + r) > 2) continue;
      var x = h * Math.sqrt(3) * (qq + r / 2), y = h * 1.5 * r;
      p.set(x, y, 0, 1).ngon(6, h * 0.96, Math.PI / 6);
      if (rng() < 0.4) q.set(x, y, 0, 1).ngon(6, h * 0.55, Math.PI / 6);
    }
    p.reset(); q.reset();
    return out(p, q);
  }

  function shell(rng) {
    var p = new Pen(), q = new Pen(), b = 0.18, R = 0.95, th0 = -5 * Math.PI, pts = [];
    var rAt = function (th) { return R * Math.exp(b * th); };
    for (var th = th0; th <= 0.0001; th += 0.05) pts.push(pol(rAt(th), th));
    p.poly(pts, false);
    var step = range(rng, 0.3, 0.42);
    for (var t = -4 * Math.PI + 0.2; t < -0.3; t += step) {
      var a = pol(rAt(t), t), c = pol(rAt(t - TAU), t - TAU), m = pol((rAt(t) + rAt(t - TAU)) / 2, t - 0.3);
      q.M(a[0], a[1]); q.Q(m[0], m[1], c[0], c[1]);
    }
    return out(p, q);
  }

  function fern(rng) {
    var p = new Pen(), curl = range(rng, 0.012, 0.03) * PV.sign(rng);
    function frond(x, y, ang, len, depth, cf) {
      var N = depth === 2 ? 13 : (depth === 1 ? 7 : 4), seg = len / N, pts = [[x, y]], a = ang, cx = x, cy = y;
      for (var i = 0; i < N; i++) {
        cx += Math.cos(a) * seg; cy += Math.sin(a) * seg; a += cf;
        pts.push([cx, cy]);
        if (depth > 0 && i > 0 && i < N - 1) {
          var L = len * (depth === 2 ? 0.34 : 0.32) * (1 - i / N) * 1.2;
          frond(cx, cy, a - 1.0, L, depth - 1, cf * 1.3);
          frond(cx, cy, a + 1.0, L, depth - 1, -cf * 1.3);
        }
      }
      p.poly(pts, false);
    }
    frond(0, 0.95, -Math.PI / 2, 1.75, 2, curl);
    return out(p, null, { heavy: true });
  }

  function snowflake(rng) {
    var p = new Pen(), q = new Pen(), br = [], nb = Math.floor(range(rng, 2, 5));
    for (var i = 0; i < nb; i++) br.push({ t: range(rng, 0.2, 0.8), l: range(rng, 0.12, 0.32), a: range(rng, 0.7, 1.15), sub: rng() < 0.4 });
    for (var k = 0; k < 6; k++) {
      p.set(0, 0, k * TAU / 6, 1); q.set(0, 0, k * TAU / 6, 1);
      p.line([0.12, 0], [0.95, 0]);
      br.forEach(function (b) {
        var bx = b.t * 0.95, L = b.l * (1 - b.t * 0.5);
        [-1, 1].forEach(function (s) {
          var e = [bx + Math.cos(b.a) * L, s * Math.sin(b.a) * L];
          p.line([bx, 0], e);
          if (b.sub) { var m = [(bx + e[0]) / 2, e[1] / 2]; q.line(m, [m[0] + L * 0.35, m[1]]); }
        });
      });
      q.poly([[0.86, 0], [0.92, -0.04], [0.98, 0], [0.92, 0.04]], true);
    }
    p.reset(); q.reset();
    q.ngon(6, 0.14, 0); p.ngon(6, 0.22, Math.PI / 6);
    return out(p, q);
  }

  /* ================= OJO (desactivado por defecto) ================= */

  function eyeShape(p, q) {
    p.M(-0.95, 0); p.Q(0, -0.85, 0.95, 0); p.Q(0, 0.85, -0.95, 0); p.Z();
    p.circle(0, 0, 0.36); q.circle(0, 0, 0.15);
    for (var i = 0; i < 24; i++) { var a = i * TAU / 24; q.line(pol(0.18, a), pol(0.34, a)); }
  }
  function eye() { var p = new Pen(), q = new Pen(); eyeShape(p, q); return out(p, q); }
  function providence() {
    var p = new Pen(), q = new Pen();
    p.poly([[0, -0.72], [0.62, 0.36], [-0.62, 0.36]], true);
    for (var i = 0; i < 24; i++) { var a = i * TAU / 24; q.line(pol(0.8, a), pol(0.97, a)); }
    p.set(0, 0.04, 0, 0.3); q.set(0, 0.04, 0, 0.3);
    eyeShape(p, q);
    p.reset(); q.reset();
    return out(p, q);
  }

  /* ================= CATÁLOGO ================= */

  PV.SymbolLib = [
    { name: 'Geometría sagrada', on: true, items: [
      { n: 'Flor de la vida', d: 1, g: flowerOfLife }, { n: 'Semilla de la vida', g: seedOfLife },
      { n: 'Fruto de la vida', d: 1, g: fruitOfLife }, { n: 'Cubo de Metatrón', d: 1, g: metatron },
      { n: 'Vesica piscis', g: vesica }, { n: 'Merkaba', g: merkaba }, { n: 'Sólido platónico', g: platonic },
      { n: 'Sri Yantra', d: 1, g: sriYantra }, { n: 'Espiral áurea', g: goldenSpiral }, { n: 'Teselado de Penrose', g: penrose }
    ] },
    { name: 'Mandalas', on: true, items: [
      { n: 'Mandala', d: 1, g: mandala }, { n: 'Mandala ', d: 1, g: mandala }, { n: 'Mandala  ', d: 1, g: mandala },
      { n: 'Loto', d: 1, g: lotus }, { n: 'Rosetón', d: 1, g: rosette }
    ] },
    { name: 'Símbolos universales', on: true, items: [
      { n: 'Espiral', g: spiral }, { n: 'Triskel', g: triskel }, { n: 'Ouroboros', g: ouroboros },
      { n: 'Yin-yang', g: yinYang }, { n: 'Árbol de la vida', g: treeOfLife }, { n: 'Sol y luna', g: sunMoon },
      { n: 'Estrella', g: stars }, { n: 'Ondas concéntricas', d: 1, g: waves }, { n: 'Laberinto / meandro', d: 1, g: labyrinth },
      { n: 'Nudo celta', g: knot }
    ] },
    { name: 'Tradiciones', on: true, items: [
      { n: 'Om', g: om }, { n: 'Hamsa', g: hamsa }, { n: 'Ankh', g: ankh }, { n: 'Runas', d: 1, g: runes },
      { n: 'Rueda del dharma', g: dharmaWheel }, { n: 'Triple luna', g: tripleMoon }
    ] },
    { name: 'Naturaleza', on: true, items: [
      { n: 'Setas', g: mushrooms }, { n: 'Hoja', g: leaf }, { n: 'Panal', d: 1, g: honeycomb },
      { n: 'Concha', g: shell }, { n: 'Helecho', g: fern }, { n: 'Copo de nieve', g: snowflake }
    ] },
    { name: 'Ojo', on: false, items: [{ n: 'Ojo', g: eye }, { n: 'Ojo en triángulo', g: providence }] }
  ];
})();
