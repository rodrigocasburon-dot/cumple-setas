/* Capa de símbolos: instancias que aparecen/desaparecen con fundidos lentos,
   rotan, pulsan y orbitan. Disposiciones: suelta, anillo radial o teselado hexagonal.
   El brillo (glow) se obtiene copiando el lienzo a otro más pequeño con blur por CSS. */
(function () {
  'use strict';
  var PV = window.PV, TAU = Math.PI * 2;

  function SymbolLayer(canvas, glow, lite, rng) {
    this.canvas = canvas;
    this.ctx = canvas.getContext('2d');
    this.glow = glow;
    this.gctx = glow ? glow.getContext('2d') : null;
    if (!glow) document.getElementById('symglow').style.display = 'none';
    this.lite = lite;
    this.rng = rng;
    this.enabled = false;
    this.minDensity = 3;
    this.maxDensity = lite ? 4 : 12;
    this.density = lite ? 3 : 6;
    this.cats = PV.SymbolLib.map(function (c) { return c.on !== false; });
    this.instances = [];
    this.spawnCD = 0;
    this.burst = 0;
    this.theme = -1;
    this.t = 0;
    this.mx = 0;
    this.my = 0;
    this.audio = { bass: 0, mid: 0, treble: 0, pulse: 0, energy: 0 };
    this.intensity = 1;
    this.sat = 1;
    this.pal = null;
    this._c = [0, 0, 0];
    this._glowDirty = false;
    this.resize();
  }

  SymbolLayer.prototype.resize = function () {
    var pxr = Math.min(window.devicePixelRatio || 1, this.lite ? 1 : 1.5);
    // Tope de ~1440p para el lienzo 2D: en 4K las líneas siguen nítidas sin saturar la GPU.
    pxr = Math.min(pxr, Math.sqrt(2560 * 1440 / Math.max(1, window.innerWidth * window.innerHeight)));
    this.pxr = pxr;
    this.W = this.canvas.width = Math.max(2, Math.round(window.innerWidth * pxr));
    this.H = this.canvas.height = Math.max(2, Math.round(window.innerHeight * pxr));
    if (this.glow) {
      if (!this.chain) {
        // 1/2 → 1/4: el glow final a 1/4 se reescala sin que se noten bloques.
        this.chain = [document.createElement('canvas'), this.glow].map(function (c) {
          return { canvas: c, ctx: c.getContext('2d') };
        });
      }
      for (var i = 0; i < this.chain.length; i++) {
        var f = Math.pow(2, i + 1);
        this.chain[i].canvas.width = Math.max(2, Math.round(this.W / f));
        this.chain[i].canvas.height = Math.max(2, Math.round(this.H / f));
      }
    }
  };

  SymbolLayer.prototype._kill = function (it, fo) {
    if (it.dying) return;
    it.dying = true;
    it.dieT = 0;
    if (fo) it.fadeOut = fo;
  };

  SymbolLayer.prototype.setEnabled = function (on) {
    var self = this;
    this.enabled = on;
    if (on) { this.spawnCD = 0.2; this.burst = Math.min(this.density, 3); this.theme = -1; }
    else this.instances.forEach(function (it) { self._kill(it, PV.range(self.rng, 3, 4)); });
  };

  SymbolLayer.prototype.newComposition = function () {
    var self = this, cats = this._enabledCats();
    this.instances.forEach(function (it) { self._kill(it, PV.range(self.rng, 3, 4.5)); });
    this.theme = cats.length ? PV.pick(this.rng, cats) : -1;
    this.burst = this.density;
    this.spawnCD = 1.2;
    return this.theme;
  };

  SymbolLayer.prototype.changeDensity = function (d) {
    this.density = PV.clamp(this.density + d, this.minDensity, this.maxDensity);
    return this.density;
  };

  SymbolLayer.prototype.toggleCat = function (i) {
    var self = this;
    if (i < 0 || i >= this.cats.length) return null;
    this.cats[i] = !this.cats[i];
    if (!this.cats[i]) this.instances.forEach(function (it) { if (it.cat === i) self._kill(it, 3); });
    return this.cats[i];
  };

  SymbolLayer.prototype._enabledCats = function () {
    var r = [];
    this.cats.forEach(function (on, i) { if (on) r.push(i); });
    return r;
  };

  SymbolLayer.prototype._spawn = function () {
    var rng = this.rng, cats = this._enabledCats();
    if (!cats.length) return null;
    var cat = (this.theme >= 0 && this.cats[this.theme] && rng() < 0.55) ? this.theme : PV.pick(rng, cats);
    var items = PV.SymbolLib[cat].items, item, self = this;
    for (var tries = 0; tries < 4; tries++) {
      item = PV.pick(rng, items);
      if (!this.instances.some(function (i) { return i.item === item && !i.dying; })) break;
    }
    var sym;
    try { sym = item.g(rng); } catch (e) { console.warn('Símbolo', item.n, e); return null; }

    var z = rng(), r = rng(), arr = 'single';
    // Los símbolos densos (d) en tamaño pequeño se empastan: solo se repiten los sencillos.
    if (!sym.heavy && !item.d && !this.lite) arr = r < 0.55 ? 'single' : (r < 0.82 ? 'radial' : 'tile');
    var it = {
      item: item, cat: cat, sym: sym, arr: arr, z: z, age: 0,
      life: PV.range(rng, 30, 60), fadeIn: PV.range(rng, 5, 9), fadeOut: PV.range(rng, 5, 9),
      dying: false, dieT: 0, rot: rng() * TAU, rotS: PV.sign(rng) * PV.range(rng, 0.02, 0.1),
      hue: rng(), breathS: PV.range(rng, 0.2, 0.5), breathP: rng() * TAU,
      orbA: rng() * TAU, orbS: PV.sign(rng) * PV.range(rng, 0.01, 0.035)
    };
    var m = Math.min(this.W, this.H), ax = this.W / m, ay = this.H / m;
    if (arr === 'single') {
      it.size = PV.range(rng, 0.1, 0.34) * (1.25 - 0.5 * z);
      if (rng() < 0.45) { it.ox = 0; it.oy = 0; it.orbR = PV.range(rng, 0.12, 0.38); }
      else { it.ox = PV.range(rng, -0.42, 0.42) * ax; it.oy = PV.range(rng, -0.3, 0.3) * ay; it.orbR = PV.range(rng, 0, 0.06); }
    } else if (arr === 'radial') {
      it.ox = PV.range(rng, -0.08, 0.08) * ax; it.oy = PV.range(rng, -0.05, 0.05); it.orbR = PV.range(rng, 0, 0.04);
      it.k = PV.pick(rng, [5, 6, 8, 10, 12]);
      it.ringR = PV.range(rng, 0.18, 0.4);
      it.size = Math.min(PV.range(rng, 0.04, 0.075), it.ringR * Math.sin(Math.PI / it.k) * 1.1);
      it.outward = rng() < 0.6;
      it.rotS *= 0.6;
    } else {
      it.ox = PV.range(rng, -0.2, 0.2) * ax; it.oy = PV.range(rng, -0.1, 0.1); it.orbR = 0.02;
      it.size = PV.range(rng, 0.03, 0.05);
      var sp = it.size * PV.range(rng, 2.3, 3.0);
      it.region = PV.range(rng, 0.3, 0.5);
      var pts = [], n = Math.ceil(it.region / sp) + 1;
      for (var rr = -n; rr <= n; rr++) for (var qq = -n; qq <= n; qq++) {
        var x = sp * (qq + rr / 2), y = sp * rr * 0.866, d = Math.hypot(x, y);
        if (d < it.region) pts.push([x, y, d]);
      }
      pts.sort(function (a, b) { return a[2] - b[2]; });
      it.pts = pts.slice(0, 70);
      it.region = Math.min(it.region, it.pts[it.pts.length - 1][2] + sp * 0.5);
      it.rotS *= 0.4;
      it.selfS = PV.sign(rng) * PV.range(rng, 0.1, 0.3);
    }
    // Inserción ordenada por profundidad (atrás primero).
    var idx = 0;
    while (idx < self.instances.length && self.instances[idx].z < z) idx++;
    self.instances.splice(idx, 0, it);
    return it;
  };

  SymbolLayer.prototype.update = function (dt, motion, audio, pal, sat, intensity) {
    this.t += dt * motion;
    this.audio = audio; this.pal = pal; this.sat = sat; this.intensity = intensity;
    var list = this.instances, i, it;
    if (this.enabled) {
      var alive = 0, oldest = null;
      for (i = 0; i < list.length; i++) if (!list[i].dying) { alive++; if (!oldest || list[i].age > oldest.age) oldest = list[i]; }
      if (alive > this.density && oldest) this._kill(oldest);
      this.spawnCD -= dt;
      if (alive < this.density && this.spawnCD <= 0) {
        this._spawn();
        if (this.burst > 0) { this.burst--; this.spawnCD = PV.range(this.rng, 1.2, 2.2); }
        else this.spawnCD = PV.range(this.rng, 3, 6);
      }
    }
    var spin = dt * motion * (1 + 0.7 * audio.mid * intensity);
    for (i = list.length - 1; i >= 0; i--) {
      it = list[i];
      it.age += dt;
      if (!it.dying && it.age > it.life) this._kill(it);
      if (it.dying) {
        it.dieT += dt;
        if (it.dieT >= it.fadeOut) { list.splice(i, 1); continue; }
      }
      it.rot += it.rotS * spin;
      it.orbA += it.orbS * dt * motion;
    }
  };

  SymbolLayer.prototype._color = function (h) {
    // Desfase de medio ciclo respecto al fondo: los símbolos toman los tonos opuestos del preset.
    var c = this.pal.palColor(h * 0.3 + 0.5 + this.pal.colorT * 0.01, this._c);
    var r = c[0] * 0.85 + 0.15, g = c[1] * 0.85 + 0.15, b = c[2] * 0.85 + 0.15;
    var l = 0.299 * r + 0.587 * g + 0.114 * b, s = this.sat;
    r = PV.clamp(l + (r - l) * s, 0, 1); g = PV.clamp(l + (g - l) * s, 0, 1); b = PV.clamp(l + (b - l) * s, 0, 1);
    return 'rgb(' + Math.round(r * 255) + ',' + Math.round(g * 255) + ',' + Math.round(b * 255) + ')';
  };

  SymbolLayer.prototype._sym = function (it, x, y, rot, size, alpha, col, col2, lw) {
    var ctx = this.ctx, c = Math.cos(rot) * size, s = Math.sin(rot) * size, sym = it.sym;
    ctx.setTransform(c, s, -s, c, x, y);
    ctx.lineWidth = lw / size;
    ctx.globalAlpha = Math.min(1, alpha);
    if (sym.path) { ctx.strokeStyle = col; ctx.stroke(sym.path); }
    if (sym.path2) { ctx.strokeStyle = col2; ctx.stroke(sym.path2); }
    if (sym.draw) { ctx.strokeStyle = col; sym.draw(ctx, this.t); }
  };

  // Las copias repetidas (anillos y teselados) se dibujan desde un sprite pre-renderizado:
  // un drawImage por copia es mucho más barato que volver a trazar el símbolo entero.
  SymbolLayer.prototype._sprite = function (it, basePx, col, col2, lw) {
    var key = col + col2 + Math.round(basePx);
    var spr = it.spr;
    if (spr && spr.key === key && !it.sym.draw) return spr;
    if (spr && it.sym.draw && spr.key === key && spr.frame === this._frame) return spr;
    var dim = Math.ceil(basePx * 2.1 + lw * 2 + 2);
    if (!spr) { spr = it.spr = { canvas: document.createElement('canvas') }; spr.ctx = spr.canvas.getContext('2d'); }
    if (spr.canvas.width !== dim) { spr.canvas.width = dim; spr.canvas.height = dim; }
    var c = spr.ctx, h = dim / 2, sym = it.sym;
    c.setTransform(1, 0, 0, 1, 0, 0);
    c.clearRect(0, 0, dim, dim);
    c.setTransform(basePx, 0, 0, basePx, h, h);
    c.lineWidth = lw / basePx;
    c.lineCap = 'round';
    c.lineJoin = 'round';
    if (sym.path) { c.strokeStyle = col; c.stroke(sym.path); }
    if (sym.path2) { c.strokeStyle = col2; c.stroke(sym.path2); }
    if (sym.draw) { c.strokeStyle = col; sym.draw(c, this.t); }
    spr.key = key;
    spr.frame = this._frame;
    spr.half = h;
    spr.base = basePx;
    return spr;
  };

  SymbolLayer.prototype._blit = function (spr, x, y, rot, sizePx, alpha) {
    var k = sizePx / spr.base, c = Math.cos(rot) * k, s = Math.sin(rot) * k;
    this.ctx.setTransform(c, s, -s, c, x, y);
    this.ctx.globalAlpha = Math.min(1, alpha);
    this.ctx.drawImage(spr.canvas, -spr.half, -spr.half);
  };

  SymbolLayer.prototype.draw = function () {
    this._frame = (this._frame || 0) + 1;
    var ctx = this.ctx, W = this.W, H = this.H;
    ctx.setTransform(1, 0, 0, 1, 0, 0);
    ctx.globalAlpha = 1;
    ctx.globalCompositeOperation = 'source-over';
    ctx.clearRect(0, 0, W, H);
    if (!this.instances.length || !this.pal) {
      if (this.gctx && this._glowDirty) { this.gctx.clearRect(0, 0, this.glow.width, this.glow.height); this._glowDirty = false; }
      return;
    }
    ctx.globalCompositeOperation = 'lighter';
    ctx.lineCap = 'round';
    ctx.lineJoin = 'round';
    var m = Math.min(W, H), cx = W / 2, cy = H / 2, A = this.audio, I = this.intensity;
    var aScale = 1 + 0.07 * A.pulse * I + 0.03 * A.bass * I;
    var aAlpha = 0.85 + 0.3 * A.energy * I;
    var lw = 2.4 * this.pxr;
    for (var n = 0; n < this.instances.length; n++) {
      var it = this.instances[n];
      var a = PV.smoothstep(it.age / it.fadeIn);
      if (it.dying) a *= 1 - PV.smoothstep(it.dieT / it.fadeOut);
      a *= (0.7 + 0.3 * it.z) * aAlpha * (this.globalA == null ? 1 : this.globalA);
      if (a < 0.004) continue;
      var col = this._color(it.hue), col2 = this._color(it.hue + 0.8);
      var sc = (1 + 0.05 * Math.sin(this.t * it.breathS + it.breathP)) * aScale;
      var par = 0.02 + 0.04 * it.z;
      var px = cx + (it.ox + it.orbR * Math.cos(it.orbA) + this.mx * par) * m;
      var py = cy + (it.oy + it.orbR * Math.sin(it.orbA) + this.my * par) * m;
      var j;
      if (it.arr === 'single') {
        this._sym(it, px, py, it.rot, it.size * m * sc, a, col, col2, lw);
      } else if (it.arr === 'radial') {
        var sr = this._sprite(it, it.size * m, col, col2, lw * 0.9);
        for (j = 0; j < it.k; j++) {
          var ang = it.rot + j * TAU / it.k;
          this._blit(sr, px + Math.cos(ang) * it.ringR * m * sc, py + Math.sin(ang) * it.ringR * m * sc,
            it.outward ? ang + Math.PI / 2 : -it.rot * 1.5, it.size * m * sc, a * 0.8);
        }
      } else {
        var st = this._sprite(it, it.size * m, col, col2, lw * 0.8);
        var c = Math.cos(it.rot), s = Math.sin(it.rot);
        for (j = 0; j < it.pts.length; j++) {
          var p = it.pts[j];
          var fall = 1 - PV.smoothstep((p[2] / it.region - 0.55) / 0.45);
          if (fall < 0.02) continue;
          this._blit(st, px + (p[0] * c - p[1] * s) * m * sc, py + (p[0] * s + p[1] * c) * m * sc,
            this.t * it.selfS + j, it.size * m * sc, a * fall * 0.6);
        }
      }
    }
    ctx.setTransform(1, 0, 0, 1, 0, 0);
    ctx.globalAlpha = 1;
    ctx.globalCompositeOperation = 'source-over';
    if (this.gctx) {
      // Glow barato sin filtros: reducciones sucesivas 2x (1/2 → 1/4) que promedian
      // como un mipmap; el navegador reescala el resultado con suavizado a pantalla completa.
      var src = this.canvas;
      for (var s = 0; s < this.chain.length; s++) {
        var dst = this.chain[s].canvas, dc = this.chain[s].ctx;
        dc.globalCompositeOperation = 'copy';
        dc.drawImage(src, 0, 0, dst.width, dst.height);
        if (s === this.chain.length - 1) {
          // Ganancia: el promedio atenúa las líneas finas, se suman copias para recuperar brillo.
          dc.globalCompositeOperation = 'lighter';
          dc.drawImage(src, 0, 0, dst.width, dst.height);
        }
        src = dst;
      }
      this._glowDirty = true;
    }
  };

  PV.SymbolLayer = SymbolLayer;
})();
