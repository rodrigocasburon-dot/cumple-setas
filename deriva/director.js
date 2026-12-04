/* Director de escena: decide qué familia de patrón domina, hace crossfades
   lentos (40-70 s) y encadena presets de color con fundidos de 30-60 s. */
(function () {
  'use strict';
  var PV = window.PV;

  var FAMILIES = ['Túnel y espirales', 'Retícula hexagonal', 'Fractal con deformación', 'Reacción-difusión'];

  /* Presets de color. Cada uno son 4 tonos clave (base análoga + acento complementario)
     colocados en t = 0, ¼, ½, ¾. De ellos se obtiene una paleta coseno por canal,
     a + b·cos(2π(c·t + d)) con c = 1: la curva cíclica más suave que pasa cerca de los
     4 tonos, así que nunca hay más de 3-4 tonos dominantes. Internamente se guarda como
     a + p·cos(2πt) + q·sin(2πt), que se interpola sin saltos de fase. */
  var PRESETS = [
    { name: 'Neón', keys: [[0.10, 0.88, 1.00], [0.58, 0.30, 1.00], [1.00, 0.22, 0.85], [1.00, 0.80, 0.28]] },
    { name: 'Orgánico', keys: [[0.30, 0.75, 0.35], [1.00, 0.70, 0.22], [1.00, 0.52, 0.45], [0.20, 0.80, 0.75]] },
    { name: 'Atardecer', keys: [[1.00, 0.56, 0.22], [1.00, 0.46, 0.66], [0.56, 0.27, 0.76], [0.26, 0.42, 0.86]] },
    { name: 'Océano', keys: [[0.10, 0.32, 0.76], [0.20, 0.84, 0.84], [0.86, 0.90, 0.95], [0.30, 0.60, 1.00]] },
    { name: 'Sobrio', keys: [[0.22, 0.36, 0.76], [0.46, 0.37, 0.80], [0.78, 0.80, 0.87], [0.36, 0.50, 0.82]] }
  ];
  // Apta para daltonismo: eje azul–naranja/amarillo (Okabe-Ito), sin contrastes rojo-verde.
  var COLORBLIND = { name: 'Daltonismo', keys: [[0.00, 0.45, 0.70], [0.34, 0.71, 0.91], [0.94, 0.89, 0.26], [0.90, 0.62, 0.00]] };

  function fit(preset) {
    var k = preset.keys, f = { a: [], p: [], q: [] };
    for (var c = 0; c < 3; c++) {
      f.a[c] = (k[0][c] + k[1][c] + k[2][c] + k[3][c]) / 4;
      f.p[c] = (k[0][c] - k[2][c]) / 2;
      f.q[c] = (k[1][c] - k[3][c]) / 2;
    }
    return f;
  }
  PRESETS.forEach(function (p) { p.fit = fit(p); });
  COLORBLIND.fit = fit(COLORBLIND);

  var HUE_TURN = 240;   // una vuelta completa de tono cada 4 minutos (con velocidad de color ×1)

  function Director(rng) {
    this.rng = rng;
    this.names = FAMILIES;
    this.famOn = [true, true, true, true];
    this.cur = Math.floor(rng() * 4);
    this.next = -1;
    this.prog = 0;
    this.dur = 30;
    this.holdT = 0;
    this.hold = PV.range(rng, 45, 75);
    this.w = [0, 0, 0, 0];
    this.w[this.cur] = 1;
    this.vars = [5, 6, 0, 0];
    for (var i = 0; i < 4; i++) this._randomize(i);
    this.onFamilyStart = null;

    this.presets = PRESETS;
    this.palIdx = Math.floor(rng() * PRESETS.length);
    this.colorblind = false;
    this.palFrom = copyFit(PRESETS[this.palIdx].fit);
    this.palTo = PRESETS[this.palIdx].fit;
    this.palMix = 1;
    this.palT = 0;
    this.palHold = PV.range(rng, 90, 150);
    this.palDur = 45;
    this.hue = rng();
    this.hueShift = 0;    // desplazamiento extra (agudos), lo pone main.js ya suavizado
    this.colorT = rng() * 100;
    this.cur3 = { a: [0, 0, 0], p: [0, 0, 0], q: [0, 0, 0] };
    this.pal = { a: [0, 0, 0], b: [0, 0, 0], c: [1, 1, 1], d: [0, 0, 0] };
    this.update(0);
  }

  function copyFit(f) { return { a: f.a.slice(), p: f.p.slice(), q: f.q.slice() }; }

  // Inicia un fundido de paleta desde el color actual (aunque haya otro fundido a medias).
  Director.prototype._palTo = function (fitTo, dur, manual) {
    this.palManual = !!manual;
    this.palFrom = copyFit(this.cur3);
    this.palTo = fitTo;
    this.palMix = 0;
    this.palDur = dur;
    this.palT = 0;
  };

  // Tecla P: siguiente preset de la cadena.
  Director.prototype.nextPreset = function () {
    if (this.colorblind) this.colorblind = false;
    this.palIdx = (this.palIdx + 1) % PRESETS.length;
    this._palTo(PRESETS[this.palIdx].fit, 12, true);
    return PRESETS[this.palIdx].name;
  };

  // Tecla D: paleta apta para daltonismo (fija mientras esté activa).
  Director.prototype.setColorblind = function (on, instant) {
    this.colorblind = !!on;
    var target = on ? COLORBLIND.fit : PRESETS[this.palIdx].fit;
    this._palTo(target, instant ? 0.001 : 10, true);
    if (instant) { this.palMix = 1; this.palFrom = copyFit(target); }
  };

  // Gira la fase de una paleta h vueltas: incorpora el desplazamiento de tono a los coeficientes.
  function bake(f, h) {
    var o = copyFit(f), c = Math.cos(PV.TAU * h), s = Math.sin(PV.TAU * h);
    for (var k = 0; k < 3; k++) {
      var x = f.p[k], y = -f.q[k];
      o.p[k] = x * c - y * s;
      o.q[k] = -(x * s + y * c);
    }
    return o;
  }

  // Favoritas (G / L): una instantánea de la paleta exacta (con su tono) y del patrón.
  Director.prototype.snapshot = function () {
    return { pal: bake(this.cur3, this.hue), palIdx: this.palIdx, cb: this.colorblind,
      fam: this.next >= 0 ? this.next : this.cur, vars: this.vars.slice() };
  };
  Director.prototype.applySnapshot = function (f) {
    // El tono actual se incorpora a la paleta en curso (sin cambio visible) y luego se funde.
    this.cur3 = bake(this.cur3, this.hue);
    this.hue = 0;
    this.colorblind = !!f.cb;
    if (typeof f.palIdx === 'number') this.palIdx = f.palIdx % PRESETS.length;
    this._palTo(f.pal, 12, true);
    var n = f.fam;
    if (n !== this.cur && n !== this.next && this.famOn[n] && this.next < 0) {
      this.vars[n] = f.vars[n];
      this._start(n, 15, true);
    }
  };

  Director.prototype.paletteName = function () {
    return this.colorblind ? COLORBLIND.name : PRESETS[this.palIdx].name;
  };

  // Solo se llama cuando la familia tiene peso 0, así nunca hay saltos visibles.
  Director.prototype._randomize = function (i) {
    var r = this.rng;
    if (i === 0) this.vars[0] = PV.pick(r, [3, 4, 5, 6, 7, 8]);
    if (i === 1) this.vars[1] = PV.pick(r, [6, 8, 12]);
    if (i === 2) this.vars[2] = r() * PV.TAU;
    if (i === 3) this.vars[3] = r() < 0.5 ? 1 : 0;
  };

  // Siguiente familia entre las activadas (-1 si no hay otra).
  Director.prototype._pickOther = function () {
    var opts = [];
    for (var i = 0; i < 4; i++) if (this.famOn[i] && i !== this.cur) opts.push(i);
    return opts.length ? PV.pick(this.rng, opts) : -1;
  };

  // Activa o desactiva familias. Si la actual queda desactivada, se funde a otra
  // (nunca un corte); si estaba entrando una desactivada, se acaba rápido y se sigue.
  Director.prototype.setFamilies = function (on, atStart) {
    this.famOn = on.slice();
    if (atStart && !this.famOn[this.cur]) {   // al arrancar no hay nada que fundir
      for (var i = 0; i < 4; i++) if (this.famOn[i]) { this.cur = i; break; }
      for (var j = 0; j < 4; j++) this.w[j] = j === this.cur ? 1 : 0;
    }
    if (this.next >= 0 && !this.famOn[this.next]) this.dur = Math.min(this.dur, 8);
  };

  Director.prototype._start = function (n, dur, keepVars) {
    this.next = n;
    this.prog = 0;
    this.dur = dur;
    if (!keepVars) this._randomize(n);
    if (this.onFamilyStart) this.onFamilyStart(n);
  };

  // Cambio manual: acelera el crossfade en curso o inicia uno (siempre fundido lento, nunca corte).
  Director.prototype.skip = function () {
    if (this.next >= 0) this.dur = Math.min(this.dur, 15);
    else {
      var n = this._pickOther();
      if (n < 0) return -1;
      this._start(n, 18);
    }
    return this.next;
  };

  Director.prototype.label = function () {
    if (this.next < 0) return FAMILIES[this.cur];
    return FAMILIES[this.cur] + ' → ' + FAMILIES[this.next];
  };

  // dt: tiempo de los patrones y sus transiciones; colorDt: tiempo de las paletas.
  Director.prototype.update = function (dt, colorDt, realDt) {
    if (colorDt == null) colorDt = dt;
    this.colorT += colorDt;
    if (this.next < 0) {
      this.holdT += dt;
      var leave = !this.famOn[this.cur];   // la actual se desactivó: salir ya, con fundido
      if (leave || this.holdT >= this.hold) {
        var n = this._pickOther();
        if (n >= 0) this._start(n, leave ? 14 : PV.range(this.rng, 40, 70));
        else this.holdT = 0;
      }
    } else {
      this.prog += dt / this.dur;
      if (this.prog >= 1) {
        this.cur = this.next;
        this.next = -1;
        this.prog = 0;
        this.holdT = 0;
        this.hold = PV.range(this.rng, 50, 100);
      }
    }
    var s = PV.smoothstep(this.prog);
    for (var i = 0; i < 4; i++) this.w[i] = 0;
    if (this.next < 0) this.w[this.cur] = 1;
    else { this.w[this.cur] = 1 - s; this.w[this.next] = s; }

    // Paleta: los presets se encadenan solos con fundidos de 30-60 s (salvo en modo daltonismo).
    this.palT += colorDt;
    if (this.palMix >= 1) {
      if (!this.colorblind && this.palT > this.palHold) {
        this.palIdx = (this.palIdx + 1) % PRESETS.length;
        this._palTo(PRESETS[this.palIdx].fit, PV.range(this.rng, 30, 60));
      }
    } else {
      // Los cambios pedidos a mano (P, D) avanzan en tiempo real aunque el color esté parado.
      var pdt = this.palManual ? Math.max(colorDt, realDt || 0) : colorDt;
      this.palMix = Math.min(1, this.palMix + pdt / this.palDur);
      if (this.palMix >= 1) { this.palT = 0; this.palHold = PV.range(this.rng, 90, 150); }
    }
    var m = PV.smoothstep(this.palMix), A = this.palFrom, B = this.palTo, C = this.cur3;
    this.hue = (this.hue + colorDt / HUE_TURN) % 1;
    for (var k = 0; k < 3; k++) {
      C.a[k] = PV.lerp(A.a[k], B.a[k], m);
      C.p[k] = PV.lerp(A.p[k], B.p[k], m);
      C.q[k] = PV.lerp(A.q[k], B.q[k], m);
      // a + p·cos(2πt) + q·sin(2πt) = a + b·cos(2π(t + d)), con b = |(p,q)| y d = atan2(-q, p)/2π
      this.pal.a[k] = C.a[k];
      this.pal.b[k] = Math.sqrt(C.p[k] * C.p[k] + C.q[k] * C.q[k]);
      this.pal.d[k] = Math.atan2(-C.q[k], C.p[k]) / PV.TAU + this.hue + this.hueShift;
    }
  };

  // Misma fórmula que pal() del shader (incluido el filtro de rojos): los símbolos heredan la paleta.
  Director.prototype.palColor = function (t, out) {
    var p = this.pal;
    for (var k = 0; k < 3; k++) out[k] = p.a[k] + p.b[k] * Math.cos(PV.TAU * (p.c[k] * t + p.d[k]));
    var red = PV.smoothstep((out[0] - Math.max(out[1], out[2]) - 0.25) / 0.35);
    out[2] += red * 0.45 * out[0];
    out[1] += red * 0.08 * out[0];
    return out;
  };

  PV.Director = Director;
})();
