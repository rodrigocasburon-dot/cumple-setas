/* Minijuego: un enanito salta de seta en seta. Un toque salta; en el aire queda un segundo impulso.
   Algunas setas lo transforman durante un tramo: en polilla (vuela, cada toque aletea) o en
   escarabajo (corre por el suelo y el techo, cada toque cambia de lado) o en gnomo del bejín (flota y,
   con cada toque, se teletransporta a la altura del cursor que sube y baja delante de él).
   Cada transformación tiene su especie de seta, sin iconos: hay que aprendérselas.
   Bonificadores en sitios arriesgados: caracol (todo va más lento) y trébol de oro (sprint invencible);
   se guardan en la bolsa para usarlos cuando quieras, en esta partida o en otra. */
(function () {
  'use strict';
  var G = 1650, JUMP = 590, FLAP = 400, FOOT = 5;
  // Alcance de los pies al aterrizar, ajustado al dibujo: al caer, los pies van unos 11 px por delante del punto
  // del gnomo y tienen anchura, así que por delante alcanzan más que por detrás. RIM: si entra de lado algo por
  // debajo del borde del sombrero (que se dibuja más bajo que la superficie lógica), se sube encima.
  var REACH_F = 16, REACH_B = 7, RIM = 14;
  var TOP = 470, GF = 1250, FLY = 430, GG = 2600, BODY = 34;   // techo y física de los tramos
  var TP = 1.6, TLO = 24, THI = TOP - 60;                       // teletransporte: periodo y recorrido del cursor
  var SPRINT = 3.5, LENTO = 5;                                  // duración de los bonificadores (s)

  // Perfil del sombrero: la misma curva sirve para pisarlo y para dibujarlo.
  function capHeight(w) { return Math.min(0.44 * w, 58); }
  function drop(w, u) { return capHeight(w) * (1 - Math.pow(1 - Math.pow(Math.min(1, Math.abs(u)), 3), 1 / 3)); }

  /* ---------- lógica pura (x en el mundo, y = altura sobre el suelo) ---------- */
  function Logic(rng) {
    this.rng = rng;
    this.px = 0; this.y = 200; this.vy = 0;
    this.score = 0; this.flaps = 1; this.air = 0; this.buf = 0; this.dead = false;
    this.made = 0; this.t = 0;
    this.lastFlip = 2; this.fv = 0; this.fh = 0;   // setas giratorias: fv = del revés, fh = espejo
    this.mode = 'salto'; this.lastSeg = 0; this.segEnd = 0; this.gdir = -1; this.grip = false;
    this.obs = []; this.segs = []; this.extra = 0;   // extra: puntos de obstáculos ya generados (aceleran el juego)
    this.tt = 0; this.tAt = -9;                        // reloj del cursor del teletransporte y último salto
    this.items = []; this.lastItem = 0; this.sprintT = 0; this.destino = null; this.dx0 = 0; this.dy0 = 0; this.grace = 0; this.salida = false; this.causa = null;
    this.caps = [{ x: 60, w: 260, y: 200, y0: 200, amp: 0, w0: 0, ph: 0, hit: true, sq: 0, id: 0, flip: 0 }];
    this.on = this.caps[0];
    this.y = this.surf(this.on, this.px);
    this.events = [];
    this.gen();
  }
  Logic.TOP = TOP;
  Logic.prototype.speed = function (n) { return 185 + Math.min(150, n * 3.4); };
  Logic.prototype.surf = function (c, x) { return c.y - drop(c.w, Math.min(0.96, Math.abs(x - c.x) / (c.w / 2))); };
  Logic.prototype.gen = function () {
    var r = this.rng, last = this.caps[this.caps.length - 1];
    while (last.x < this.px + 1300) {
      var n = ++this.made;
      // Desde la décima, cada 11 setas o más, un tramo transformado
      if (n >= 10 && n - this.lastSeg >= 11 && r() < 0.5) { var q = r(); last = this.segment(last, n, q < 0.34 ? 'vuelo' : q < 0.67 ? 'grav' : 'tele'); continue; }
      var top = Math.max(105, Math.min(310, last.y0 - 95 + 165 * r()));
      // Desde la octava, de vez en cuando una seta giratoria, sin aviso: cada efecto tiene su especie.
      // Boleto: del revés (1); punta: espejo (2); morada: uno de los dos al azar (3). Nunca dos a menos de 6 setas.
      var fq = r(), flip = n >= 8 && n - this.lastFlip >= 6 && r() < 0.35 ? (fq < 0.36 ? 1 : fq < 0.72 ? 2 : 3) : 0;
      if (flip) this.lastFlip = n;
      // A partir de la sexta, cada vez más setas suben y bajan
      var moves = !flip && n > 5 && r() < Math.min(0.6, 0.2 + n * 0.015), amp = moves ? 14 + 16 * r() : 0;
      var dh = Math.min(88, top - last.y0 + amp * 0.6 + last.amp * 0.6), t = (JUMP + Math.sqrt(JUMP * JUMP - 2 * G * dh)) / G;
      var w = 66 + 34 * r() - Math.min(24, n * 0.8) , gap = this.speed(n - 1 + this.extra) * t * (0.5 + 0.3 * r() + Math.min(0.08, n * 0.003));
      var prev = last;
      last = { x: last.x + last.w / 2 + gap + w / 2, w: w, y: top, y0: top, amp: amp, w0: 1.6 + 1.2 * r(), ph: 6.28 * r(), hit: false, sq: 0, id: n, flip: flip };
      this.caps.push(last);
      // Bonificador sobre el hueco, más alto de lo que llega un salto: hay que gastar el impulso para cogerlo
      if (n >= 6 && n - this.lastItem >= 12 && !flip && top <= prev.y0 + 30 && r() < 0.45) {
        this.lastItem = n;
        this.items.push({ x: (prev.x + prev.w / 2 + last.x - last.w / 2) / 2, y: prev.y0 + prev.amp + 135 + 20 * r(), type: r() < 0.5 ? 'caracol' : 'trebol', got: false });
      }
    }
    while (this.caps[0].x + 400 < this.px) this.caps.shift();
    while (this.obs.length && this.obs[0].x + 400 < this.px) this.obs.shift();
    while (this.segs.length && this.segs[0].x1 + 400 < this.px) this.segs.shift();
    while (this.items.length && this.items[0].x + 400 < this.px) this.items.shift();
  };
  // Seta que transforma + obstáculos del tramo + seta ancha y baja para aterrizar al salir.
  Logic.prototype.segment = function (last, n, type) {
    var r = this.rng, top = Math.max(120, Math.min(240, last.y0 - 40 + 80 * r()));
    var dh = Math.min(88, top - last.y0 + last.amp * 0.6), t = (JUMP + Math.sqrt(JUMP * JUMP - 2 * G * dh)) / G;
    var c = { x: last.x + last.w / 2 + this.speed(n - 1 + this.extra) * t * (0.5 + 0.2 * r()) + 60, w: 120, y: top, y0: top, amp: 0, w0: 0, ph: 0, hit: false, sq: 0, id: n, flip: 0, seg: type };
    this.caps.push(c);
    var x = c.x + c.w / 2, prev = 0, mid = top + 40, i, k = type === 'grav' ? 10 : 6, sp = this.speed(n + 4 + this.extra);
    if (type === 'tele') {
      // Setas tumbadas a distintas alturas, como barreras: dos seguidas nunca a la misma altura y como mucho
      // dos a la vez en pantalla, así que siempre queda una franja libre; tocar mientras el cursor cruza una, mata.
      x += 280;
      var ys = [], ends = [];
      for (i = 0; i < 8; i++) {
        var len = 170 + 140 * r(), cw = 62 + 18 * r(), amp = i >= 3 && r() < 0.4 ? 22 : 0, y0 = 0;
        for (var tries = 0; tries < 12; tries++) {
          y0 = TLO + 30 + (THI - TLO - 30) * r();
          if (!i || Math.abs(y0 - ys[i - 1]) >= 135 + amp * 2) break;
        }
        // Que empiece antes de que acabe la anterior a veces (solapadas a distinta altura) y nunca encima de la de dos atrás
        var x0 = i ? Math.max(ends[i - 1] - 90 + 220 * r(), i > 1 ? ends[i - 2] + sp * 0.9 : 0) : x;
        var dir = r() < 0.5 ? 1 : -1;
        this.obs.push({ kind: 'h', x: x0 + len / 2, w: len, y: y0, y0: y0, cw: cw, dir: dir, amp: amp, ph: 6.28 * r(), passed: false });
        ys.push(y0); ends.push(x0 + len);
      }
      k = 8;
      // Bonificador junto a una seta, en una franja libre que obliga a desviarse
      var bars = this.obs.slice(-8);
      if (n - this.lastItem >= 8 && r() < 0.5) {
        var bi = 2 + Math.floor(r() * 4), bb = bars[bi], iy = bb.y0 > (TLO + THI) / 2 ? bb.y0 - 95 : bb.y0 + 95;
        var libre = bars.every(function (o) { return Math.abs(o.x - bb.x) > (o.w + 60) / 2 || Math.abs(o.y0 - iy) > o.cw / 2 + o.amp + 45; });
        if (libre) { this.lastItem = n; this.items.push({ x: bb.x, y: iy, type: r() < 0.5 ? 'caracol' : 'trebol', got: false }); }
      }
      x = Math.max(ends[6], ends[7]);
    } else if (type === 'vuelo') {
      x += 250;
      for (i = 0; i < k; i++) {
        var gh = 170 - Math.min(30, n * 0.6);
        mid = Math.max(70 + gh / 2, Math.min(TOP - 60 - gh / 2, mid + (i ? (r() - 0.5) * 260 : 0)));
        this.obs.push({ x: x, w: 62, kind: 'v', gy: mid - gh / 2, gh: gh, passed: false });
        if (i === 2 && n - this.lastItem >= 8 && r() < 0.5) {
          this.lastItem = n;
          this.items.push({ x: x + 165, y: mid > TOP / 2 ? 34 : TOP - 70, type: r() < 0.5 ? 'caracol' : 'trebol', got: false });
        }
        x += 300 + 50 * r();
      }
    } else {
      x += 330;
      for (i = 0; i < k; i++) {
        // Más setas, más altas y más juntas: cambios de lado seguidos con el tiempo justo para cruzar
        var side = i === 0 ? 0 : (r() < 0.8 ? 1 - prev : prev);
        if (i) x += side !== prev ? sp * 0.62 + 75 + 55 * r() : 150 + 60 * r();
        this.obs.push({ x: x, w: 48, kind: 'g', side: side, h: 76 + 40 * r(), passed: false });
        prev = side;
      }
    }
    this.extra += k;
    var x1 = x + 150;
    c.segEnd = x1;
    this.segs.push({ x0: c.x + c.w / 2, x1: x1, type: type });
    var land = { x: x1 + 150, w: 220, y: 85, y0: 85, amp: 0, w0: 0, ph: 0, hit: false, sq: 0, id: ++this.made, flip: 0 };
    this.caps.push(land);
    this.lastSeg = this.made;
    return land;
  };
  Logic.prototype.tap = function () {
    if (this.dead) return;
    if (this.sprintT > 0) return;
    if (this.mode === 'vuelo' && !this.on) { this.vy = FLY; this.events.push('flap'); return; }
    if (this.mode === 'tele' && !this.on) { this.ty0 = this.y; this.y = this.cursor(); this.vy = 0; this.tAt = this.t; this.events.push('tele'); return; }
    if (this.mode === 'grav') {
      if (this.on) { this.on = null; this.gdir = 1; this.vy = 0; this.grip = false; this.events.push('gflip'); }
      else if (this.grip) { this.gdir = -this.gdir; this.grip = false; this.events.push('gflip'); }
      else this.buf = 0.12;
      return;
    }
    if (this.on || this.air < 0.09 && this.vy <= 0) { this.on = null; this.vy = JUMP; this.air = 1; this.events.push('jump'); }
    else if (this.flaps > 0) { this.flaps--; this.vy = FLAP; this.events.push('flap'); }
    else this.buf = 0.12;
  };
  Logic.prototype.cursor = function () { return TLO + (THI - TLO) * (0.5 - 0.5 * Math.cos(2 * Math.PI * this.tt / TP)); };
  // Bonificadores: el trébol da un sprint (vuela recto, más deprisa y sin poder morir); el caracol lo gestiona la pantalla
  Logic.prototype.use = function (type) {
    if (this.dead) return false;
    if (type === 'trebol') { this.sprintT = SPRINT; this.on = null; this.events.push('sprint'); }
    return true;
  };
  // Rescate con el trébol: deshace la muerte y arranca el sprint desde donde estaba
  Logic.prototype.revive = function () {
    if (!this.dead) return false;
    this.dead = false; this.causa = null; this.on = null; this.vy = 0; this.buf = 0;
    this.y = Math.max(this.y, this.mode === 'grav' ? BODY : 0);
    return true;
  };
  Logic.prototype.inSeg = function () {
    for (var i = 0; i < this.segs.length; i++) if (this.px > this.segs[i].x0 - 40 && this.px < this.segs[i].x1 + 60) return true;
    return false;
  };
  Logic.prototype.exitSeg = function () {
    this.salida = true;   // hasta pisar la siguiente seta, una caída cuenta como «al salir del tramo»
    var land = null;
    for (var i = 0; i < this.caps.length; i++) if (this.caps[i].x > this.px) { land = this.caps[i]; break; }
    this.mode = 'salto'; this.gdir = -1; this.grip = false; this.on = null; this.flaps = 1; this.air = 1;
    if (land && this.y < land.y + 25) this.vy = JUMP;            // desde abajo, un salto automático para llegar
    else this.vy = Math.min(this.vy, 0);
    this.events.push('unseg');
  };
  Logic.prototype.hit = function () {
    var px = this.px, lo, hi;
    if (this.grace > 0) return false;
    if (this.mode === 'grav') { lo = this.gdir < 0 ? this.y : this.y - BODY; hi = lo + BODY; }
    else { lo = this.y + 6; hi = this.y + 30; }
    for (var i = 0; i < this.obs.length; i++) {
      var o = this.obs[i];
      if (Math.abs(px - o.x) > o.w / 2 + 9) continue;
      if (o.kind === 'h') {
        // El sombrero ocupa el extremo; el resto es el pie, más fino
        var capL = capHeight(o.cw) * 1.12, capX = o.dir > 0 ? o.x + o.w / 2 - capL : o.x - o.w / 2, enCap = px + 9 > capX && px - 9 < capX + capL;
        var half = enCap ? o.cw / 2 : Math.max(16, o.cw * 0.3) / 2 + 2;
        if (hi > o.y - half && lo < o.y + half) return true;
        continue;
      }
      if (o.kind === 'v' ? lo < o.gy || hi > o.gy + o.gh : (o.side === 0 ? lo < o.h : hi > TOP - o.h)) return true;
    }
    return false;
  };
  Logic.prototype.step = function (dt) {
    if (this.dead) return;
    var px0 = this.px;
    this.px += this.speed(this.score) * dt;
    this.buf -= dt;
    this.t += dt;
    for (var j = 0; j < this.caps.length; j++) { var m = this.caps[j]; if (m.amp) m.y = m.y0 + m.amp * Math.sin(this.t * m.w0 + m.ph); }
    for (j = 0; j < this.obs.length; j++) { var h = this.obs[j]; if (h.amp) h.y = h.y0 + h.amp * Math.sin(this.t * 1.7 + h.ph); }
    if (this.mode !== 'salto' && !this.on && this.px > this.segEnd) this.exitSeg();
    if (this.mode === 'tele') this.tt += dt;
    this.grace -= dt;
    this.pick();
    if (this.sprintT > 0) { this.sprint(dt); this.gen(); return; }
    if (this.on) {
      if (this.px > this.on.x + this.on.w / 2 + FOOT) { this.on = null; this.vy = 0; this.air = 0; }
      else this.y = this.surf(this.on, this.px);
    } else if (this.mode === 'grav') {
      this.vy += this.gdir * GG * dt;
      this.y += this.vy * dt;
      if (this.y <= 0 || this.y >= TOP) {
        this.y = this.y <= 0 ? 0 : TOP; this.vy = 0;
        if (!this.grip) { this.grip = true; this.events.push('grip'); if (this.buf > 0) { this.buf = 0; this.tap(); } }
      }
    } else if (this.mode === 'tele') {
      // Flota: si entró saltando, el impulso se apaga enseguida
      this.vy *= Math.exp(-8 * dt);
      this.y = Math.max(0, Math.min(TOP - 34, this.y + this.vy * dt));
    } else if (this.mode === 'vuelo') {
      this.vy -= GF * dt;
      this.y += this.vy * dt;
      if (this.y + 30 > TOP) { this.y = TOP - 30; this.vy = Math.min(0, this.vy); }
      if (this.y < 0) { this.dead = true; this.causa = 'caida'; this.y = 0; this.events.push('dead'); }
    } else {
      var prev = this.y;
      this.air += dt;
      this.vy -= G * dt;
      this.y += this.vy * dt;
      if (this.vy <= 0) for (var i = 0; i < this.caps.length; i++) {
        var c = this.caps[i], dx = this.px - c.x;
        if (dx < -(c.w / 2 + REACH_F) || dx > c.w / 2 + REACH_B) continue;
        var s = this.surf(c, this.px), dentro = px0 - c.x >= -(c.w / 2 + REACH_F);
        if (this.y <= s && (prev >= s - 6 || !dentro && this.y >= s - RIM)) {
          this.on = c; this.y = s; this.vy = 0; this.flaps = 1; c.sq = 1; this.salida = false;
          if (!c.hit) {
            c.hit = true; this.score++; this.events.push('land');
            var efecto = c.flip === 3 ? (this.rng() < 0.5 ? 1 : 2) : c.flip;
            if (efecto === 1) { this.fv ^= 1; this.events.push('flipv'); }
            if (efecto === 2) { this.fh ^= 1; this.events.push('fliph'); }
            if (c.seg) { this.mode = c.seg; this.segEnd = c.segEnd; this.gdir = -1; this.grip = false; this.buf = 0; this.tt = 0; this.events.push('seg'); }
          }
          if (this.buf > 0) { this.buf = 0; this.tap(); }
          break;
        }
      }
      if (this.y < 0) { this.dead = true; this.causa = this.salida ? 'salida_tramo' : 'caida'; this.y = 0; this.events.push('dead'); }
    }
    if (!this.dead && this.mode !== 'salto' && this.hit()) { this.dead = true; this.causa = 'choque'; this.events.push('dead'); }
    this.pass();
    this.gen();
  };
  Logic.prototype.pass = function () {
    for (var q = 0; q < this.obs.length; q++) {
      var o = this.obs[q];
      if (!o.passed && this.px > o.x + o.w / 2 && !this.dead) { o.passed = true; this.score++; this.events.push('land'); }
    }
  };
  Logic.prototype.pick = function () {
    var by = this.mode === 'grav' ? this.y + (this.gdir > 0 ? -BODY / 2 : BODY / 2) : this.y + 18;
    for (var i = 0; i < this.items.length; i++) {
      var it = this.items[i];
      if (!it.got && Math.abs(this.px - it.x) < 26 && Math.abs(by - it.y) < 32) { it.got = true; this.events.push('item:' + it.type); }
    }
  };
  // Sprint: avanza casi al doble, a una altura segura, y cuenta las setas que deja atrás.
  // Si cruza la seta de un tramo, transforma igual que al pisarla. Al acabar sin transformar, planea hasta
  // la siguiente seta y lo posa encima (nunca en el vacío); después, un respiro.
  Logic.prototype.sprint = function (dt) {
    this.sprintT -= dt;
    this.px += this.speed(this.score) * 0.9 * dt;
    this.vy = 0;
    this.y += ((this.mode === 'grav' ? TOP / 2 : 230) - this.y) * Math.min(1, dt * 5);
    for (var i = 0; i < this.caps.length; i++) {
      var c = this.caps[i];
      if (!c.hit && c.x < this.px) {
        c.hit = true; this.score++; this.events.push('land');
        if (c.seg && this.mode === 'salto') { this.mode = c.seg; this.segEnd = c.segEnd; this.gdir = -1; this.grip = false; this.buf = 0; this.tt = 0; this.events.push('seg'); }
      }
    }
    this.pass();
    if (this.sprintT <= 0) {
      if (this.mode === 'salto' && this.inSeg()) { this.sprintT = 0.02; return; }
      if (this.mode === 'salto') {
        var d = this.destino;
        if (!d || d.hit) {
          d = null;
          for (i = 0; i < this.caps.length && !d; i++) { c = this.caps[i]; if (!c.hit && c.x - c.w / 4 - this.px >= 160) d = c; }
          this.destino = d; this.dx0 = this.px; this.dy0 = this.y;
        }
        if (d) {
          var ax = d.x - d.w / 4, ty = this.surf(d, ax) + 2, u = Math.min(1, (this.px - this.dx0) / Math.max(1, ax - this.dx0));
          this.y = this.dy0 + (ty - this.dy0) * u * u * (3 - 2 * u);
          if (this.px < ax) { this.sprintT = 0.02; return; }
        }
        this.destino = null;
      }
      this.sprintT = 0; this.grace = 0.9; this.air = 1; this.flaps = 1; this.vy = this.mode === 'salto' ? -120 : this.mode === 'vuelo' ? FLY * 0.6 : 0;
      this.events.push('unsprint');
    }
  };

  if (typeof module !== 'undefined') { module.exports = { Logic: Logic }; return; }

  /* ---------- juego en pantalla ---------- */
  var $ = function (id) { return document.getElementById(id); };
  var VERSION = ((document.currentScript && /[?&]v=([^&]+)/.exec(document.currentScript.src)) || [])[1] || 'local';
  var MODOS = { salto: 'salto', vuelo: 'polilla', grav: 'escarabajo', tele: 'teletransporte' }, playAt = 0, usadoTipo = null;
  var KEY = 'setas.record.v4', memRecord = 0;
  var CALM = !!(window.matchMedia && window.matchMedia('(prefers-reduced-motion: reduce)').matches);
  // Récords a cero cada vez que se endurece el juego: se borran los de versiones anteriores.
  try { localStorage.removeItem('setas.record.v1'); localStorage.removeItem('setas.record.v2'); localStorage.removeItem('setas.record.v3'); } catch (e) { /* sin almacenamiento */ }
  function record(v) {
    try {
      if (v != null) localStorage.setItem(KEY, String(v));
      var r = parseInt(localStorage.getItem(KEY) || '0', 10);
      if (isFinite(r)) memRecord = Math.max(memRecord, r);
    } catch (e) { /* sin almacenamiento: solo dura esta visita */ }
    if (v != null) memRecord = Math.max(memRecord, v);
    return memRecord;
  }

  // Bolsa de bonificadores: se acumulan en el navegador sin límite, pero solo se puede usar uno por partida
  // (con sus botones o con Z y X)
  var BOLSA = 'setas.bolsa', bolsa = { caracol: 0, trebol: 0 }, lentoT = 0, usado = false, rescT = 0, RESCATE = 2;
  try { var b0 = JSON.parse(localStorage.getItem(BOLSA) || '{}'); ['caracol', 'trebol'].forEach(function (k) { bolsa[k] = Math.max(0, b0[k] | 0); }); } catch (e) { /* sin almacenamiento */ }
  function bolsaTorneo() {
    var T = window.TORNEO;
    if (!T || Date.now() < T.ini) return;
    try {
      if (localStorage.getItem('setas.bolsa.torneo')) return;
      localStorage.setItem('setas.bolsa.torneo', '1');
    } catch (e) { return; }
    bolsa.caracol = bolsa.trebol = 0; guardaBolsa();
  }
  function guardaBolsa() { try { localStorage.setItem(BOLSA, JSON.stringify(bolsa)); } catch (e) { /* solo esta visita */ } }
  function bagUI() {
    ['caracol', 'trebol'].forEach(function (k) {
      var b = $('g-b-' + k);
      var rescate = state === 'rescate' && k === 'trebol';
      b.hidden = !(bolsa[k] > 0) || !(state === 'ready' || state === 'play' || rescate) || (L && L.dead && !rescate);
      b.querySelector('span').textContent = '×' + bolsa[k];
      b.disabled = usado;
      b.classList.toggle('salva', rescate);
    });
    pickUI();
  }
  function usar(k) {
    if (state === 'rescate' && k === 'trebol' && bolsa.trebol > 0 && !usado) {
      // Salvado: vuelve a la partida con el sprint
      L.revive(); state = 'play'; rescT = 0; warn(null); puff(24, '#f2b632');
    }
    if (!(bolsa[k] > 0) || !(state === 'ready' || state === 'play') || L.dead) return;
    if (usado) return;
    if (state === 'ready') { state = 'play'; playAt = performance.now(); $('g-hint').hidden = true; }
    bolsa[k]--; usado = true; usadoTipo = k; guardaBolsa();
    if (k === 'caracol') { lentoT = LENTO; toast('Todo va más despacio'); } else L.use('trebol');
    bagUI();
    canvas.focus({ preventScroll: true });
  }
  var ov = 0, oh = 0, slow = 0, warnFor = -1, toastT = 0, toastTxt = '';   // orientación animada (0 → 1) y cámara lenta tras girar
  var open = false, raf = 0, L, state, ctx, canvas, W, H, K, VW, VH, GX, last, acc, parts, deadAt, stars, pal, spin, opener, T = 0, bitten = 0, puffed = false;

  /* ---------- visuales de Deriva como fondo: crecen con cada seta pisada ---------- */
  // Los visuales son fijos e iguales para todos (no se pueden apagar: harían el juego más fácil). Solo se
  // quitan con «reducir movimiento» del sistema o si el aparato no llega a 24 fps.
  var fx = null, trip = 0, kick = 0, trail = [], syms = [], fxOn = true;
  function fxInit() {
    var PV = window.PV;
    if (fx !== null || CALM || !fxOn) return;
    fx = false;
    if (!PV || !PV.Renderer || !PV.Director || !PV.AudioEngine) return;
    try {
      var rng = PV.rng(PV.randSeed()), cv = $('g-fx');
      var R = new PV.Renderer(cv, true), D = new PV.Director(rng);   // versión ligera: el juego va por delante
      D.setFamilies([true, true, true, false], true);
      D.palHold = 1e9;                  // el color lo manda la puntuación, no el reloj de Deriva
      D._palTo(D.presets[D.palIdx = Math.floor(rng() * VIVID)].fit, 0.001); D.update(1);
      fx = { R: R, D: D, A: new PV.AudioEngine(), cv: cv, t: 50 + rng() * 150, real: 0, q: 0.6, n: 0, sum: 0, skip: false, pulse: 0, off: false, owed: 0, last: 0, fixed: false };
      cv.addEventListener('webglcontextlost', function (e) { e.preventDefault(); R.lost = true; fx.off = true; });
    } catch (e) { console.warn('Visuales del juego no disponibles:', e); }
  }
  var VIVID = 3;   // solo Neón, Orgánico y Atardecer; Océano y Sobrio quedan demasiado apagados
  function fxColor() { fx.D._palTo(fx.D.presets[fx.D.palIdx = (fx.D.palIdx + 1) % VIVID].fit, 9, true); }
  // Símbolos de Deriva: se trazan una vez en un lienzo aparte y después solo se giran.
  function symAdd() {
    var lib = window.PV && window.PV.SymbolLib, rng = Math.random, sym = null, cat, i;
    if (!lib || !fxLive()) return;
    for (i = 0; i < 12 && !sym; i++) {
      cat = lib[Math.floor(rng() * lib.length)];
      if (cat.on === false) continue;
      try { sym = cat.items[Math.floor(rng() * cat.items.length)].g(rng); } catch (e) { sym = null; }
      if (sym && (!sym.path || sym.draw)) sym = null;
    }
    if (!sym) return;
    var cv = document.createElement('canvas'), c = cv.getContext('2d'), N = 420;
    cv.width = cv.height = N;
    c.setTransform(N / 2.15, 0, 0, N / 2.15, N / 2, N / 2);
    c.lineCap = c.lineJoin = 'round';
    var tone = function (h) {
      var k = fx.D.palColor(h, [0, 0, 0]).map(function (v) { return Math.round(255 * Math.min(1, 0.3 + 0.75 * Math.max(0, v))); });
      return 'rgb(' + k.join(',') + ')';
    };
    var h = rng();
    [[10, 0.22], [3, 1]].forEach(function (p) {          // halo y trazo
      c.lineWidth = p[0] / (N / 2.15); c.globalAlpha = p[1];
      c.strokeStyle = tone(h); c.stroke(sym.path);
      if (sym.path2) { c.strokeStyle = tone(h + 0.35); c.stroke(sym.path2); }
    });
    syms.slice(0, -1).forEach(function (o) { o.die = true; });      // dos a la vez como mucho
    syms.push({ cv: cv, x: 0.15 + 0.7 * rng(), y: 0.2 + 0.45 * rng(), r: 110 + 90 * rng(), a: rng() * 6.28, s: (rng() < 0.5 ? -1 : 1) * (0.12 + 0.2 * rng()), f: 0, p: rng() * 6.28, die: false });
  }
  function symStep(dt) {
    syms = syms.filter(function (o) {
      o.a += o.s * dt; o.p += dt * 0.7;
      o.f = o.die ? o.f - dt / 1.6 : Math.min(1, o.f + dt / 1.6);
      return o.f > 0;
    });
  }
  function symDraw() {
    ctx.save();
    ctx.globalCompositeOperation = 'lighter';
    syms.forEach(function (o) {
      var R = o.r * (1 + 0.08 * Math.sin(o.p) + 0.1 * (fx ? fx.pulse : 0)) * (0.7 + 0.3 * o.f);
      ctx.save();
      ctx.globalAlpha = 0.7 * o.f * o.f * trip;
      ctx.translate(o.x * VW, o.y * VH); ctx.rotate(o.a);
      ctx.drawImage(o.cv, -R, -R, 2 * R, 2 * R);
      ctx.restore();
    });
    ctx.restore();
  }
  function fxLive() { return !!(fx && !fx.off && fxOn); }
  function fxSize() {
    if (!fx) return;
    var m = Math.min(fx.q, Math.sqrt(300000 / Math.max(1, W * H))), w = Math.max(2, Math.round(W * m)), h = Math.max(2, Math.round(H * m));
    if (fx.cv.width !== w || fx.cv.height !== h) { fx.cv.width = w; fx.cv.height = h; }
  }
  function fxTarget() {
    if (!fxLive()) return 0;
    if (state === 'intro') return T < 2.9 ? 0 : T < 4.4 ? 0.95 : 0.3;
    return state === 'ready' ? 0.3 : Math.min(1, 0.3 + L.score * 0.05);
  }
  // Por debajo de 40 fps baja la resolución del fondo. Si eso no mejora nada, el límite es ajeno
  // (p. ej. ahorro de batería a 30 fps): se restaura y se deja en paz. Solo se apaga por debajo de 24 fps.
  function fxPerf(raw) {
    if (!fxLive() || raw > 0.15 || document.hidden) return;
    fx.sum += raw;
    if (++fx.n < 60) return;
    var avg = fx.sum / fx.n;
    fx.n = fx.sum = 0;
    if (avg < 1 / 40) return;
    if (avg < 1 / 24) {
      if (fx.fixed) return;
      if (fx.last && avg > fx.last * 0.88) { fx.q = Math.min(0.6, fx.q / 0.65); fx.fixed = true; fxSize(); return; }
    }
    fx.last = avg;
    if (fx.q > 0.22) { fx.q *= 0.65; fxSize(); } else if (avg >= 1 / 24) fx.off = true;
  }
  function fxDraw(dt) {
    trip = window.PV ? window.PV.damp(trip, fxTarget(), state === 'intro' ? 0.35 : 0.8, dt) : 0;
    if (trip < 0.005 || !fxLive()) { if (!fxLive()) trip = 0; return; }
    symStep(dt);
    fx.owed += dt;
    fx.skip = TOUCH && !fx.skip;          // en táctiles, un fotograma de cada dos
    if (fx.skip) return;
    var PV = window.PV, d = fx.owed, D = fx.D, A;
    fx.owed = 0;
    fx.real += d;
    fx.t += d * (0.35 + 0.9 * trip);
    fx.A.update(d, fx.real, 50);
    A = fx.A.out;
    D.update(d * 4, d * (1 + 2 * trip), d * 3);
    kick = Math.max(0, kick - d * 1.6);
    fx.pulse = PV.damp(fx.pulse, kick, 0.2, d);   // respiración suave al aterrizar, nunca un destello
    fx.R.draw({ time: fx.t, cur: D.cur, next: D.next, prog: PV.smoothstep(D.prog), vars: D.vars, center: [0, 0.1], pal: D.pal,
      audio: [A.bass, A.mid, A.treble, 0.35 * A.pulse + 0.9 * fx.pulse], sat: 1.25 + 0.75 * trip, bright: 0.95, warp: 1 + 0.6 * trip, colorT: D.colorT,
      contrast: 1 + 0.2 * trip, flow: 0.8 + 0.7 * trip, refuge: 0, fade: 1 });
  }
  var TOUCH = !!(window.matchMedia && window.matchMedia('(pointer: coarse)').matches);

  function size() {
    var d = Math.min(2, window.devicePixelRatio || 1);
    W = canvas.clientWidth; H = canvas.clientHeight;
    canvas.width = Math.max(2, Math.round(W * d)); canvas.height = Math.max(2, Math.round(H * d));
    K = Math.min(H / 600, W / 380); VW = W / K; VH = H / K;
    GX = Math.min(240, VW * 0.28);
    ctx.setTransform(d * K, 0, 0, d * K, 0, 0);
    fxSize();
  }
  // Bajo el marcador: tu récord y el récord a batir (el primero del ranking del periodo). Se tachan al superarlos.
  function meta() {
    var el = $('g-meta'), o = window.Ranking && window.Ranking.objetivos ? window.Ranking.objetivos() : null;
    el.textContent = '';
    if (state === 'intro') return;
    var tuyo = o && o.yo != null ? o.yo : record(), s = L ? L.score : 0;
    function pieza(txt, hecho) { var sp = document.createElement('span'); sp.textContent = txt; if (hecho) sp.className = 'hecho'; el.appendChild(sp); }
    pieza('Tu récord: ' + tuyo, tuyo > 0 && s > tuyo);
    if (o && o.lider && o.lider.puntos > 0) pieza('A batir: ' + o.lider.puntos + ' · ' + (o.lider.tu ? 'tú' : o.lider.nombre), s > o.lider.puntos);
  }
  window.metaJuego = function () { if (open) meta(); };
  function css(v) { return getComputedStyle(document.documentElement).getPropertyValue(v).trim(); }

  function reset() {
    L = new Logic(Math.random);
    ov = oh = slow = lentoT = 0; prevS = null; usado = false; usadoTipo = null; bolsaTorneo(); warn(null);
    state = 'ready'; parts = []; trail = []; syms = []; kick = 0; spin = 0; acc = 0; last = performance.now();
    $('g-score').textContent = '0';
    $('g-hint').hidden = false;
    $('g-over').hidden = true;
    $('g-skip').hidden = true;
    bagUI(); meta();
  }
  /* Animación de entrada: alguien se come una seta y se transforma en el enanito. Un toque la omite. */
  var INTRO = 5.4;
  function startIntro() {
    if (CALM) return;
    state = 'intro'; T = 0; bitten = 0; puffed = false;
    $('g-hint').hidden = true; $('g-skip').hidden = false; $('g-score').textContent = '';
    bagUI(); meta();
  }
  function endIntro() {
    state = 'ready'; parts = [];
    $('g-skip').hidden = true; $('g-hint').hidden = false; $('g-score').textContent = '0';
    bagUI(); meta();
  }
  function tap() {
    if (state === 'intro') { endIntro(); return; }
    if (state === 'ready') { state = 'play'; playAt = performance.now(); $('g-hint').hidden = true; L.tap(); bagUI(); return; }
    if (state === 'play') { L.tap(); return; }
    // Durante el rescate, tocar en cualquier sitio usa el trébol (salvo los toques que ya venían de antes)
    if (state === 'rescate') { if (RESCATE - rescT > 0.35) usar('trebol'); return; }
    if (state === 'over' && performance.now() - deadAt > 700) reset();
  }
  function puff(n, color) {
    for (var i = 0; i < n; i++) parts.push({ r: 3, x: L.px, y: L.y, vx: (Math.random() - 0.5) * 160, vy: 40 + Math.random() * 130, t: 0.7, c: color });
  }
  function finish() {
    state = 'over'; deadAt = performance.now(); lentoT = 0; bagUI();
    var best = record(), isNew = L.score > best;
    if (isNew) best = record(L.score);
    $('g-title').textContent = L.score === 1 ? '1 seta' : L.score + ' setas';
    $('g-best').textContent = isNew && L.score ? '¡Nuevo récord!' : 'Tu récord: ' + best;
    $('g-copy').textContent = 'Copiar resultado';
    $('g-over').hidden = false;
    if (window.Ranking) window.Ranking.fin(L.score, { duracion: playAt ? (performance.now() - playAt) / 1000 : 0, modo: MODOS[L.mode] || 'salto',
      causa: L.causa || 'choque', bonificador: usadoTipo, version: VERSION });
  }

  // Setas con sprites: sombrero estirado a la anchura de la seta y pie en tres trozos
  // (remate, tramo central estirable y base) para que no se deforme al alargarse.
  var SETA = {};
  // Cada tramo tiene su especie: apagasol → polilla, embudo → escarabajo, bejín → teletransporte
  var ESPECIE = { vuelo: 'seta-apagasol', grav: 'seta-embudo', tele: 'seta-bejin' };
  // Setas giratorias: boleto → del revés, punta → espejo, morada → cualquiera de los dos
  var GIRO = ['', 'seta-boleto', 'seta-punta', 'seta-morada'];
  ['seta-roja', 'seta-gris', 'seta-pie', 'seta-apagasol', 'seta-embudo', 'seta-bejin', 'seta-boleto', 'seta-punta', 'seta-morada'].forEach(function (n) { var im = new Image(); im.decoding = 'async'; im.src = 'img/' + n + '.webp'; SETA[n] = im; });
  function listo(im) { return im.complete && im.naturalWidth > 0; }
  function mushroomSprite(x, base, c, lit) {
    var cap = SETA[c.seg ? ESPECIE[c.seg] : c.flip ? GIRO[c.flip] : lit ? 'seta-roja' : 'seta-gris'], st = SETA['seta-pie'];
    if (!listo(cap) || !listo(st)) return false;
    var w = c.w, top = base - c.y, capH = capHeight(w), sq = c.sq > 0 ? Math.sin(c.sq * Math.PI) * 5 : 0;
    var sw = Math.max(16, w * 0.3), f = sw / st.naturalWidth, y0 = top + capH * 0.8, y1 = base + 8, hT = 55 * f, hB = 63 * f;
    ctx.save();
    ctx.translate(x, sq);
    if (!lit) ctx.globalAlpha = 0.92;
    if (y1 - y0 > hT + hB) {
      ctx.drawImage(st, 0, 0, 125, 55, -sw / 2, y0, sw, hT);
      ctx.drawImage(st, 0, 55, 125, 130, -sw / 2, y0 + hT - 0.5, sw, y1 - y0 - hT - hB + 1);
      ctx.drawImage(st, 0, 185, 125, 63, -sw / 2, y1 - hB, sw, hB);
    } else ctx.drawImage(st, -sw / 2, y0, sw, Math.max(4, y1 - y0));
    ctx.globalAlpha = 1;
    if (c.seg === 'tele') {   // el bejín es una bola: conserva su forma; la nube de esporas sobresale por encima
      var bw = w * 0.9, bh = bw * cap.naturalHeight / cap.naturalWidth;
      ctx.drawImage(cap, -bw / 2, top - bh * 0.36, bw, bh);
    } else if (c.flip === 2) {   // la de punta sobresale un poco por encima para que se reconozca la forma
      ctx.drawImage(cap, -w / 2 - 2, top - capH * 0.34, w + 4, capH * 1.46);
    } else ctx.drawImage(cap, -w / 2 - 2, top, w + 4, capH * 1.12);
    ctx.restore();
    return true;
  }
  function mushroom(x, base, c, lit) {
    if (mushroomSprite(x, base, c, lit)) return;
    var w = c.w, top = base - c.y, capH = capHeight(w), cy = top + capH, sw = w * 0.12;
    var sq = c.sq > 0 ? Math.sin(c.sq * Math.PI) * 5 : 0;
    ctx.save();
    ctx.translate(x, sq);
    if (trip > 0.05) {
      // Contorno oscuro para que la seta se distinga sobre cualquier color
      ctx.strokeStyle = 'rgba(4,20,24,' + Math.min(0.9, trip * 1.4).toFixed(2) + ')'; ctx.lineWidth = 7; ctx.lineJoin = 'round';
      ctx.beginPath(); ctx.moveTo(-sw, cy - 6); ctx.quadraticCurveTo(-sw * 0.8, base - 30, -sw * 1.6, base + 8); ctx.moveTo(sw * 1.6, base + 8); ctx.quadraticCurveTo(sw * 0.8, base - 30, sw, cy - 6); ctx.stroke();
      ctx.beginPath(); ctx.moveTo(-w / 2, cy);
      for (var o = -20; o <= 20; o++) { var v = Math.sin(o / 20 * Math.PI / 2); ctx.lineTo(v * w / 2, top + drop(w, v)); }
      ctx.quadraticCurveTo(0, cy + capH * 0.3, -w / 2, cy); ctx.closePath(); ctx.stroke();
    }
    ctx.fillStyle = lit ? '#ffe9c9' : '#8d9389';
    ctx.beginPath(); ctx.moveTo(-sw, cy - 6); ctx.quadraticCurveTo(-sw * 0.8, base - 30, -sw * 1.6, base + 8);
    ctx.lineTo(sw * 1.6, base + 8); ctx.quadraticCurveTo(sw * 0.8, base - 30, sw, cy - 6); ctx.fill();
    ctx.fillStyle = lit ? '#d9b893' : '#6c776f';
    ctx.beginPath(); ctx.moveTo(sw * 0.2, cy - 6); ctx.quadraticCurveTo(sw * 0.2, base - 30, sw * 0.5, base + 8);
    ctx.lineTo(sw * 1.6, base + 8); ctx.quadraticCurveTo(sw * 0.8, base - 30, sw, cy - 6); ctx.fill();
    ctx.beginPath(); ctx.moveTo(-w / 2, cy);
    for (var k = -20; k <= 20; k++) { var u = Math.sin(k / 20 * Math.PI / 2); ctx.lineTo(u * w / 2, top + drop(w, u)); }
    ctx.quadraticCurveTo(0, cy + capH * 0.3, -w / 2, cy);
    ctx.fillStyle = lit ? '#b92a2a' : '#472d33'; ctx.fill();
    if (trip > 0.05) { ctx.strokeStyle = 'rgba(255,244,223,' + (0.75 * trip).toFixed(2) + ')'; ctx.lineWidth = 2.5; ctx.stroke(); }
    ctx.clip();
    ctx.fillStyle = lit ? '#ee4433' : '#5b3a3d';
    ctx.beginPath(); ctx.ellipse(-w * 0.1, top + capH * 0.6, w * 0.5, capH * 0.64, 0, 0, 7); ctx.fill();
    ctx.fillStyle = lit ? '#fff4df' : '#9d948a';
    [[-0.3, 0.66, 0.07], [-0.1, 0.28, 0.08], [0.16, 0.55, 0.065], [0.32, 0.84, 0.055], [-0.05, 0.82, 0.05]].forEach(function (p) {
      ctx.beginPath(); ctx.ellipse(p[0] * w, top + p[1] * capH, p[2] * w, Math.min(p[2] * w * 0.85, capH * 0.17), 0, 0, 7); ctx.fill();
    });
    ctx.restore();
  }

  var shapes = null;
  /* Sprites dibujados a mano (img/). Todos exportados a la misma escala: 0.28 deja al gnomo de pie
     en unos 70 px. Ancla: [x, y] del punto que se coloca en la posición del gnomo, en píxeles del sprite. */
  var SPR = {}, SK = 0.28;
  [['pie', 'gnomo-pie', 0.5, 1], ['salto', 'gnomo-salto', 0.5, 1], ['cae', 'gnomo-cae', 0.5, 0.62], ['mareado', 'gnomo-mareado', 0.5, 0.97],
   ['alas', 'polilla-alas', 0.55, 0.62], ['plegada', 'polilla-plegada', 0.55, 0.55],
   ['esc1', 'escarabajo-1', 0.5, 0.97, 0.5], ['esc2', 'escarabajo-2', 0.5, 0.97, 0.5],
   ['and1', 'gnomo-anda-1', 0.535, 1], ['and2', 'gnomo-anda-2', 0.476, 1], ['and3', 'gnomo-anda-3', 0.496, 1], ['and4', 'gnomo-anda-4', 0.464, 1],
   ['jets', 'gnomo-jet-sube', 0.56, 0.5, 0.23], ['jetc', 'gnomo-jet-cae', 0.5, 0.5, 0.23],
   ['caracol', 'caracol', 0.5, 0.5, 0.1], ['trebol', 'trebol', 0.5, 0.5, 0.1],
   ['per1', 'persona-1', 0.375, 1, 0.62], ['per2', 'persona-2', 0.43, 1, 0.62], ['per3', 'persona-3', 0.35, 1, 0.62]].forEach(function (d) {
    var im = new Image(); im.decoding = 'async'; im.src = 'img/' + d[1] + '.webp';
    SPR[d[0]] = { im: im, ax: d[2], ay: d[3], k: d[4] || SK };
  });
  // Gnomos con cara: mismas poses que el original, a la misma escala (img/gnomo-<id>-<pose>.webp).
  // Se elige antes de jugar y se recuerda en el navegador. Solo cambia el dibujo, no el tamaño de choque.
  var SKINS = ['a', 'b', 'c', 'd'], POSES = { pie: 'pie', salto: 'salto', cae: 'cae', mareado: 'mareado', and1: 'anda-1', and2: 'anda-2', and3: 'anda-1', and4: 'anda-2', jets: 'jet-sube', jetc: 'jet-cae' };
  var skin = '';
  try { skin = localStorage.getItem('setas.gnomo') || ''; } catch (e) { /* opcional */ }
  if (SKINS.indexOf(skin) < 0) skin = '';
  // Polilla y escarabajo propios: solo los gnomos que ya los tienen dibujados; el resto usa los clásicos
  var BICHOS = { alas: 'polilla-alas', plegada: 'polilla-plegada', esc1: 'escarabajo-1', esc2: 'escarabajo-2' }, CON_BICHOS = SKINS;
  SKINS.forEach(function (id) {
    var P = {}, k;
    for (k in POSES) P[k] = POSES[k];
    if (CON_BICHOS.indexOf(id) >= 0) for (k in BICHOS) P[k] = BICHOS[k];
    Object.keys(P).forEach(function (k) {
      var POSES = P;
      var o = SPR[k], im = new Image(); im.decoding = 'async'; im.src = 'img/gnomo-' + id + '-' + POSES[k] + '.webp';
      SPR[id + ':' + k] = { im: im, ax: o.ax, ay: o.ay, k: o.k };
    });
  });
  function pickUI() {
    var box = $('g-pick');
    box.hidden = !(state === 'ready' || state === 'over');
    if (box.childNodes.length) { [].forEach.call(box.childNodes, function (b) { b.setAttribute('aria-pressed', b.dataset.id === skin ? 'true' : 'false'); }); return; }
    [''].concat(SKINS).forEach(function (id, i) {
      var b = document.createElement('button'), im = document.createElement('img');
      b.type = 'button'; b.className = 'alt'; b.dataset.id = id;
      b.setAttribute('aria-label', i ? 'Gnomo ' + i : 'Gnomo clásico');
      im.src = 'img/gnomo-' + (id ? id + '-' : '') + 'pie.webp'; im.alt = '';
      b.appendChild(im);
      b.addEventListener('click', function () {
        skin = id;
        try { localStorage.setItem('setas.gnomo', id); } catch (e) { /* opcional */ }
        pickUI(); canvas.focus({ preventScroll: true });
      });
      box.appendChild(b);
    });
    pickUI();
  }
  // Pinta un sprite con su ancla en (x, y); si aún no ha cargado, devuelve false
  function sprite(name, x, y, rot, sx, sy) {
    var s = (skin && SPR[skin + ':' + name]) || SPR[name], im = s && s.im;
    if (skin && s !== SPR[name] && (!im.complete || !im.naturalWidth)) { s = SPR[name]; im = s && s.im; }
    if (!im || !im.complete || !im.naturalWidth) return false;
    var w = im.naturalWidth * s.k, h = im.naturalHeight * s.k;
    ctx.save();
    ctx.translate(x, y); ctx.rotate(rot || 0); ctx.scale(sx || 1, sy || 1);
    if (trip > 0.05) { ctx.shadowColor = 'rgba(4,20,24,' + Math.min(0.9, trip * 1.4).toFixed(2) + ')'; ctx.shadowBlur = 6; }
    ctx.drawImage(im, -w * s.ax, -h * s.ay, w, h);
    ctx.restore();
    return true;
  }
  function gnome(x, y, rot, sx, sy, pose) {
    if (sprite(pose || 'pie', x, y, rot, sx, sy)) return;
    if (!shapes) shapes = window.GNOME('#f2b632', '#2f6fb5').map(function (p) { return [new Path2D(p[0]), p[1]]; });
    ctx.save();
    ctx.translate(x, y); ctx.rotate(rot); ctx.scale(0.58 * sx, 0.58 * sy);
    if (trip > 0.05) {
      ctx.strokeStyle = 'rgba(4,20,24,' + Math.min(0.95, trip * 1.5).toFixed(2) + ')'; ctx.lineWidth = 9; ctx.lineJoin = 'round';
      shapes.forEach(function (p) { ctx.stroke(p[0]); });
    }
    shapes.forEach(function (p) { ctx.fillStyle = p[1]; ctx.fill(p[0]); });
    ctx.restore();
  }

  // Fondo dibujado a mano, como en la portada: dos franjas de bosque y el césped, que se repiten a lo ancho.
  // Se preparan al abrir el juego, oscurecidas según la hora (--luz) y moradas si el bosque ya cambió de color.
  var FONDO = {}, BAKED = {};
  ['bosque-lejos', 'bosque-cerca', 'cesped'].forEach(function (n) { var im = new Image(); im.decoding = 'async'; im.src = 'img/' + n + '.webp'; FONDO[n] = im; });
  function bake() {
    var luz = parseFloat(css('--luz')) || 1, morado = document.body.classList.contains('cx-9');
    BAKED = {};
    Object.keys(FONDO).forEach(function (n) {
      var im = FONDO[n];
      if (!im.complete || !im.naturalWidth) return;
      var c = document.createElement('canvas'), x = c.getContext('2d');
      c.width = im.naturalWidth; c.height = im.naturalHeight;
      x.drawImage(im, 0, 0);
      if (morado) {
        x.globalCompositeOperation = 'hue'; x.fillStyle = '#8a3a9a'; x.fillRect(0, 0, c.width, c.height);
        x.globalCompositeOperation = 'destination-in'; x.drawImage(im, 0, 0);
      }
      if (luz < 0.99) { x.globalCompositeOperation = 'source-atop'; x.fillStyle = 'rgba(4,20,24,' + (1 - luz).toFixed(2) + ')'; x.fillRect(0, 0, c.width, c.height); }
      BAKED[n] = c;
    });
  }
  function strip(n, off, hh, bottom) {
    var c = BAKED[n];
    if (!c) { if (!FONDO[n].complete || !FONDO[n].naturalWidth) return; bake(); c = BAKED[n]; }
    var w = hh * c.width / c.height, x = -(((off % w) + w) % w);
    for (; x < VW + 200; x += w) ctx.drawImage(c, x - 100, bottom - hh, w + 0.5, hh);
  }

  // El giro se ve como una carta que da la vuelta sobre el centro de la pantalla.
  function render() {
    var sx = Math.cos(Math.PI * oh), sy = Math.cos(Math.PI * ov);
    ctx.save();
    ctx.clearRect(0, 0, VW, VH);
    if (sx !== 1 || sy !== 1) {
      ctx.translate(VW / 2, VH / 2);
      ctx.scale(Math.abs(sx) < 0.02 ? 0.02 : sx, Math.abs(sy) < 0.02 ? 0.02 : sy);
      ctx.translate(-VW / 2, -VH / 2);
    }
    scene();
    ctx.restore();
  }
  function warn(c) {
    var id = c ? c.id : -1;
    if (id === warnFor) return;
    warnFor = id;
    var w = $('g-warn');
    w.hidden = !c;
    w.classList.toggle('low', !!(c && L.fv));   // del revés, el aviso va abajo para no tapar las setas
    if (c) w.textContent = c.text;
  }
  function toast(t) { toastT = 2.6; toastTxt = t; warnFor = -1; }
  // Seta colgada del techo, boca abajo (para los tramos de polilla y escarabajo)
  function hang(x, base, w, depth, lit) {
    ctx.save();
    ctx.translate(0, base - TOP); ctx.scale(1, -1);
    mushroom(x, 0, { w: w, y: depth, sq: 0 }, lit);
    ctx.restore();
  }
  function segWorld(base, cam) {
    ctx.fillStyle = '#05191a';
    L.segs.forEach(function (sg) {
      var a = sg.x0 - cam - 60, b = sg.x1 - cam + 60, y = base - TOP;
      if (b < -60 || a > VW + 60) return;
      ctx.fillRect(a, y - 600, b - a, 600);
      for (var x = Math.max(a, -20); x < Math.min(b, VW + 20); x += 11) {
        var q = Math.abs(Math.sin((x + cam) * 0.37) * 43758.5453) % 1, t = 7 + q * 14;
        ctx.beginPath(); ctx.moveTo(x, y - 2); ctx.quadraticCurveTo(x + 2, y + t * 0.4, x + 5 * (q - 0.3), y + t); ctx.quadraticCurveTo(x + 6, y + t * 0.3, x + 6, y - 2); ctx.fill();
      }
    });
    L.obs.forEach(function (o) {
      var x = o.x - cam;
      if (x < -o.w / 2 - 100 || x > VW + o.w / 2 + 100) return;
      if (o.kind === 'h') {   // seta tumbada: el pie hacia un lado y el sombrero hacia el otro
        ctx.save();
        ctx.translate(o.dir > 0 ? x - o.w / 2 : x + o.w / 2, base - o.y);
        ctx.rotate(o.dir * Math.PI / 2);
        mushroom(0, 0, { w: o.cw, y: o.w, sq: 0 }, true);
        ctx.restore();
      } else if (o.kind === 'v') { mushroom(x, base, { w: o.w, y: o.gy, sq: 0 }, o.passed); hang(x, base, o.w, TOP - o.gy - o.gh, o.passed); }
      else if (o.side === 0) mushroom(x, base, { w: o.w, y: o.h, sq: 0 }, o.passed);
      else hang(x, base, o.w, o.h, o.passed);
    });
  }
  // Escarabajo con gorro de gnomo; pies en (x, y); boca abajo cuando va por el techo
  function beetle(x, y, flip) {
    var k = L.on || L.grip ? Math.sin(L.px * 0.25) : 0;
    ctx.save();
    ctx.translate(x, y); if (flip) ctx.scale(1, -1);
    if (trip > 0.05) { ctx.strokeStyle = 'rgba(4,20,24,' + Math.min(0.95, trip * 1.5).toFixed(2) + ')'; ctx.lineWidth = 6; ctx.beginPath(); ctx.ellipse(0, -14, 21, 14, 0, 0, 7); ctx.stroke(); }
    ctx.strokeStyle = '#1d3a2c'; ctx.lineWidth = 2.5; ctx.lineCap = 'round';
    [-11, 0, 11].forEach(function (lx, i) { var s = (i % 2 ? k : -k) * 4; ctx.beginPath(); ctx.moveTo(lx, -6); ctx.lineTo(lx - 4 + s, 0); ctx.stroke(); });
    ctx.fillStyle = '#2e7d5b'; ctx.beginPath(); ctx.ellipse(0, -14, 20, 13, 0, 0, 7); ctx.fill();
    ctx.strokeStyle = '#174a35'; ctx.lineWidth = 1.6; ctx.beginPath(); ctx.moveTo(-20, -14); ctx.lineTo(14, -14); ctx.stroke();
    ctx.fillStyle = 'rgba(160,240,200,.55)'; ctx.beginPath(); ctx.ellipse(-6, -20, 8, 3.5, -0.2, 0, 7); ctx.fill();
    ctx.fillStyle = '#1d4a37'; ctx.beginPath(); ctx.arc(19, -12, 7, 0, 7); ctx.fill();
    ctx.fillStyle = '#fff'; ctx.beginPath(); ctx.arc(22, -14, 2.2, 0, 7); ctx.fill();
    ctx.fillStyle = '#2a1a16'; ctx.beginPath(); ctx.arc(22.6, -14, 1.1, 0, 7); ctx.fill();
    ctx.fillStyle = '#f2b632'; ctx.beginPath(); ctx.moveTo(13, -17); ctx.lineTo(24, -18); ctx.lineTo(21, -32); ctx.closePath(); ctx.fill();
    ctx.restore();
  }
  // Alas de polilla detrás del gnomo; aletean con cada toque
  function wings(x, y) {
    var a = 0.35 + 0.45 * Math.abs(Math.sin(L.t * 9 + (L.vy > 0 ? 1 : 0)));
    ctx.save();
    ctx.translate(x - 4, y - 32);
    [-1, 1].forEach(function (d) {
      ctx.save(); ctx.rotate(d * a - 0.2);
      ctx.fillStyle = 'rgba(231,217,245,.88)'; ctx.beginPath(); ctx.ellipse(-14, -10 * d, 18, 9, d * 0.4, 0, 7); ctx.fill();
      ctx.fillStyle = '#b58cff'; ctx.beginPath(); ctx.arc(-16, -11 * d, 4, 0, 7); ctx.fill();
      ctx.restore();
    });
    ctx.restore();
  }
  function scene() {
    var base = VH - 54, cam = L.px - GX;
    var g = ctx.createLinearGradient(0, 0, 0, VH);
    g.addColorStop(0, pal.sky); g.addColorStop(0.4, pal.sky); g.addColorStop(1, pal.low);
    ctx.globalAlpha = 1 - 0.92 * trip;
    ctx.fillStyle = g; ctx.fillRect(0, 0, VW, VH);
    ctx.globalAlpha = 1;
    if (trip > 0.01) { ctx.fillStyle = 'rgba(4,20,24,' + (0.14 * trip).toFixed(3) + ')'; ctx.fillRect(0, 0, VW, VH); }
    if (trip > 0.02 && syms.length) symDraw();
    ctx.save();
    if (state === 'intro') {
      var zm = 1 - ease((T - 4.5) / 0.8), py = base - L.y - 72;
      ctx.translate(GX + (VW / 2 - GX) * zm, py + (VH * 0.5 - py) * zm);
      ctx.scale(1 + 0.6 * zm, 1 + 0.6 * zm);
      ctx.translate(-GX, -py);
    }
    ctx.globalAlpha = 1 - 0.75 * trip;
    strip('bosque-lejos', cam * 0.15, 270, base + 2);
    ctx.globalAlpha = 1 - 0.5 * trip;
    strip('bosque-cerca', cam * 0.35, 180, base + 12);
    ctx.globalAlpha = 1;
    ctx.fillStyle = '#05191a'; ctx.fillRect(-200, base, VW + 400, VH - base + 200);
    L.caps.forEach(function (c) { var x = c.x - cam; if (x > -200 && x < VW + 200) { mushroom(x, base, c, c.hit); } });
    if (L.segs.length || L.obs.length) segWorld(base, cam);
    strip('cesped', cam, 28, base + 8);
    if (state !== 'intro') items(base, cam);
    parts.forEach(function (p) {
      ctx.globalAlpha = Math.max(0, Math.min(1, p.t / 0.7)); ctx.fillStyle = p.c;
      ctx.beginPath(); ctx.arc(p.x - cam, base - p.y, p.r, 0, 7); ctx.fill();
    });
    ctx.globalAlpha = 1;
    if (state === 'intro') { intro(GX, base - L.y); ctx.restore(); return; }
    ctx.restore();
    var walk = L.on && state === 'play' ? Math.abs(Math.sin(L.px * 0.12)) * 4 : 0;
    if (trip > 0.1 && state === 'play') {
      trail.forEach(function (q, i) {
        var f = i / trail.length;
        ctx.globalAlpha = 0.55 * f * trip;
        ball(q[0] - cam, base - q[1] - 26, 4 + 13 * f, 'hsl(' + Math.round(q[0] * 0.5 % 360) + ' 85% 65%)');
      });
      ctx.globalAlpha = 1;
    }
    if (lentoT > 0) { ctx.fillStyle = 'rgba(150,190,255,' + (0.1 * Math.min(1, lentoT)).toFixed(3) + ')'; ctx.fillRect(0, 0, VW, VH); }
    if (L.sprintT > 0 && !L.dead) {
      var gr = ctx.createRadialGradient(GX, base - L.y - 20, 4, GX, base - L.y - 20, 60);
      gr.addColorStop(0, 'rgba(255,215,90,.75)'); gr.addColorStop(1, 'rgba(255,215,90,0)');
      ctx.fillStyle = gr; ctx.fillRect(GX - 70, base - L.y - 90, 140, 140);
    }
    if (L.mode === 'tele' && !L.dead) { teleport(base); return; }
    var st = L.on || L.dead ? 1 : 1 + Math.min(0.14, Math.abs(L.vy) / 4000);
    var sq = L.on && L.on.sq > 0 ? 1 - 0.18 * Math.sin(L.on.sq * Math.PI) : 1;
    if (L.mode === 'grav') {
      // Dos fotogramas que se alternan al andar; en el techo, boca abajo
      var up = L.gdir > 0 && !L.on, fr = (L.on || L.grip) && Math.floor(L.px / 22) % 2 ? 'esc2' : 'esc1';
      if (sprite(fr, GX, base - L.y + 2, 0, 1, up ? -1 : 1)) return;
      beetle(GX, base - L.y + 2, up); return;
    }
    if (L.dead && sprite('mareado', GX, base - L.y + 4, 0, 1, 1)) return;
    if (L.mode === 'vuelo' && !L.on) {
      var tilt = Math.max(-0.45, Math.min(0.5, -L.vy / 1400));
      if (sprite(L.vy > -120 ? 'alas' : 'plegada', GX, base - L.y - 28, tilt, 0.85, 0.85)) return;
      wings(GX, base - L.y); gnome(GX, base - L.y + 2, tilt, 1, 1); return;
    }
    if (!L.on && !L.dead) {
      if (L.vy < -380) { gnome(GX, base - L.y - 30, spin * 0.6 + 0.15, 0.9, 0.9, 'cae'); return; }
      gnome(GX, base - L.y + 2, spin * 0.6, 1, 1, 'salto'); return;
    }
    // Sobre una seta, en partida: ciclo de cuatro pasos según lo recorrido
    var paso = L.on && state === 'play' && !L.dead ? 'and' + (1 + Math.floor(L.px / 16) % 4) : null;
    gnome(GX, base - L.y - (paso ? walk * 0.3 : walk) + (L.dead ? 26 : 2), L.dead ? 1.2 : spin, 1 / st / sq, st * sq, paso);
  }

  // Bonificadores: flotan y brillan; se cogen pasando por encima
  function items(base, cam) {
    L.items.forEach(function (it, i) {
      if (it.got) return;
      var x = it.x - cam, y = base - it.y + Math.sin(L.t * 3 + i) * 4;
      if (x < -60 || x > VW + 60) return;
      var g = ctx.createRadialGradient(x, y, 2, x, y, 30);
      g.addColorStop(0, it.type === 'trebol' ? 'rgba(255,220,110,.7)' : 'rgba(170,220,255,.65)'); g.addColorStop(1, 'rgba(255,255,255,0)');
      ctx.fillStyle = g; ctx.beginPath(); ctx.arc(x, y, 30, 0, 7); ctx.fill();
      if (!sprite(it.type, x, y, Math.sin(L.t * 2 + i) * 0.12, 1, 1)) ball(x, y, 10, it.type === 'trebol' ? '#f2b632' : '#c98a4a');
    });
  }
  // Gnomo del bejín: flota; delante, el cursor sube y baja por su riel y marca dónde aparecerá con el toque
  function teleport(base) {
    var hover = L.on ? 0 : Math.sin(L.t * 4) * 3, recien = L.t - L.tAt < 0.25;
    if (!L.on) {
      var cx = GX + 62, cy = base - L.cursor() - 18;
      ctx.strokeStyle = 'rgba(159,240,200,.25)'; ctx.lineWidth = 2; ctx.setLineDash([4, 7]);
      ctx.beginPath(); ctx.moveTo(cx, base - THI - 18); ctx.lineTo(cx, base - TLO - 18); ctx.stroke(); ctx.setLineDash([]);
      ctx.globalAlpha = 0.35; sprite('jets', cx, cy, 0, 0.8, 0.8); ctx.globalAlpha = 1;
      ctx.strokeStyle = '#9ff0c8'; ctx.lineWidth = 3; ctx.beginPath(); ctx.arc(cx, cy, 20 + Math.sin(L.t * 8) * 2, 0, 7); ctx.stroke();
    }
    if (L.on) { var paso = state === 'play' ? 'and' + (1 + Math.floor(L.px / 16) % 4) : null; gnome(GX, base - L.y + 2, 0, 1, 1, paso); return; }
    if (!sprite(recien ? 'jetc' : 'jets', GX, base - L.y - 18 + hover, 0, 1, 1)) gnome(GX, base - L.y + 2, 0, 1, 1, 'salto');
  }

  /* ---------- animación de entrada ---------- */
  function ease(u) { u = Math.max(0, Math.min(1, u)); return u * u * (3 - 2 * u); }
  function crumbs() {
    for (var i = 0; i < 9; i++) parts.push({ r: 2, x: L.px + 20, y: L.y + 108, vx: 20 + Math.random() * 90, vy: Math.random() * 110, t: 0.8, c: i % 3 ? '#ee4433' : '#fff4df' });
  }
  function cloud() {
    for (var i = 0; i < 34; i++) {
      var a = Math.random() * 6.28, v = 30 + Math.random() * 90;
      parts.push({ r: 5 + Math.random() * 9, x: L.px + Math.cos(a) * 14, y: L.y + 55 + Math.sin(a) * 40, vx: Math.cos(a) * v, vy: Math.sin(a) * v + 150, t: 0.6 + Math.random() * 0.6, c: i % 4 ? '#fff4df' : '#9ff0c8' });
    }
  }
  function ball(x, y, q, c) { ctx.fillStyle = c; ctx.beginPath(); ctx.arc(x, y, q, 0, 7); ctx.fill(); }
  function limb(x0, y0, x1, y1, x2, y2, w, c) {
    ctx.strokeStyle = c; ctx.lineWidth = w; ctx.lineCap = 'round';
    ctx.beginPath(); ctx.moveTo(x0, y0); ctx.quadraticCurveTo(x1, y1, x2, y2); ctx.stroke();
  }
  function shape(d, c) { ctx.fillStyle = c; ctx.fill(new Path2D(d)); }

  // Seta que se sostiene en la mano; cada mordisco le quita un trozo por el lado de la boca.
  function snack(x, y, n) {
    if (n >= 3) return;
    ctx.save();
    ctx.translate(x, y);
    [[-21, -20, 12], [-10, -33, 13]].slice(0, n).forEach(function (c) {
      ctx.beginPath(); ctx.rect(-60, -80, 120, 120); ctx.arc(c[0], c[1], c[2], 0, Math.PI * 2);
      ctx.clip('evenodd');
    });
    shape('M-5,4L-4,-16L4,-16L5,4Z', '#ffe9c9');
    shape('M-19,-13C-19,-28 -11,-34 0,-34C11,-34 19,-28 19,-13Q0,-8 -19,-13Z', '#ee4433');
    ball(-8, -22, 3.4, '#fff4df'); ball(5, -27, 3.2, '#fff4df'); ball(11, -18, 2.8, '#fff4df'); ball(0, -16, 2.2, '#fff4df');
    ctx.restore();
  }

  function person(lift, n, chew, high) {
    shape('M-21,0Q-22,-10 -11,-10L-3,-10L-3,0Z M22,0Q23,-10 13,-10L4,-10L4,0Z', '#fff4df');
    shape('M-18,-8L-17,-62L0,-62L-3,-8Z M18,-8L17,-62L0,-62L4,-8Z', '#3b4a63');
    limb(-17, -98, -32, -82, -25, -60, 11, '#255a91');
    ball(-25, -57, 6, '#f3c9a0');
    shape('M-22,-56Q-27,-106 0,-108Q27,-106 22,-56Z', '#2f6fb5');
    shape('M-13,-60L13,-60L9,-76L-9,-76Z', '#255a91');
    shape('M-6,-112L6,-112L7,-102L-7,-102Z', '#dcae84');
    ball(-1, -124, 20, '#5a3825');
    ball(2, -122, 18, '#f3c9a0');
    shape('M-20,-128Q-19,-152 1,-153Q21,-152 21,-128Q1,-136 -20,-128Z', '#f2b632');
    shape('M-20,-128Q1,-136 21,-128L21,-134Q1,-143 -20,-134Z', '#ffffff66');
    ball(1, -155, 5, '#fff4df');
    ball(10, -118, 3.4, '#e08f70');
    if (high > 0) {
      var q = 2.2 + 4.4 * high;
      [[2, -122], [15, -122]].forEach(function (e, i) {
        ball(e[0], e[1], q, '#fff');
        ctx.strokeStyle = '#2a1a16'; ctx.lineWidth = 1.2; ctx.beginPath();
        for (var k = 0; k <= 24; k++) {
          var a = k * 0.5 + T * 4 * (i ? -1 : 1), d = q * 0.85 * k / 24;
          ctx.lineTo(e[0] + Math.cos(a) * d, e[1] + Math.sin(a) * d);
        }
        ctx.stroke();
      });
    } else { ball(3, -122, 2.2, '#2a1a16'); ball(14, -122, 2.2, '#2a1a16'); }
    ctx.fillStyle = '#7a2f2a';
    ctx.beginPath();
    ctx.ellipse(11, -110.5, high > 0 ? 4 + high : 4.5, high > 0 ? 1.5 + 2.5 * high : 0.9 + 3.4 * chew, 0, 0, 7);
    ctx.fill();
    var hx = 40 + (30 - 40) * lift, hy = -66 + (-97 + 66) * lift;
    if (n < 3) snack(hx, hy - 4, n);
    limb(17, -98, 30, -78, hx, hy, 11, '#3a7cc6');
    ball(hx, hy, 6.2, '#f3c9a0');
  }

  function intro(x, y) {
    var high = ease((T - 2.9) / 0.6), turn = ease((T - 3.4) / 0.8);
    // Anillos de color lentos detrás de la figura
    if (high > 0 && T < 4.9) {
      var fade = high * (1 - ease((T - 4.2) / 0.7)), cols = ['#9ff0c8', '#f2b632', '#ee4433', '#4aa3d8'];
      ctx.lineWidth = 13;
      for (var i = 0; i < 6; i++) {
        var q = ((i + T * 0.9) % 6) * 32;
        ctx.globalAlpha = 0.5 * fade * (1 - q / 200) * Math.min(1, q / 30);
        ctx.strokeStyle = cols[(i % 4)];
        ctx.beginPath();
        for (var k = 0; k <= 60; k++) {
          var a = k / 60 * Math.PI * 2, w = 1 + 0.07 * Math.sin(a * 6 + T * 2 + i);
          ctx.lineTo(x + Math.cos(a) * q * w, y - 75 + Math.sin(a) * q * w);
        }
        ctx.stroke();
      }
      ctx.globalAlpha = 1;
    }
    if (T < 3.95) {
      var bite = T > 1.4 && T < 2.95 ? Math.pow(Math.sin((T - 1.4) * Math.PI / 0.5), 2) : 0;
      var lift = ease((T - 0.7) / 0.6) * (1 - ease((T - 2.7) / 0.4));
      var size = 1 - 0.5 * ease((T - 3.5) / 0.45);
      ctx.save();
      ctx.translate(x, y + 2);
      ctx.rotate(Math.sin(T * 5) * 0.07 * high);
      ctx.scale(size * Math.cos(turn * Math.PI * 5), size * (1 + 0.012 * Math.sin(T * 4)));
      // Mira la seta, la muerde (mientras mastica) y, al final, se marea
      if (!sprite(T > 2.95 ? 'per3' : bite > 0.3 ? 'per2' : 'per1', 0, 0, 0, 1, 1)) person(lift, bitten, bite, high);
      ctx.restore();
    } else {
      var u = (T - 3.95) / 0.75, pop = u >= 1 ? 1 : 1 + Math.sin(u * Math.PI * 2.5) * 0.3 * (1 - u);
      var hop = u > 0.55 ? Math.abs(Math.sin((T - 4.36) * 5.2)) * 16 * Math.max(0, 1 - (T - 4.36) / 1) : 0;
      gnome(x, y + 2 - hop, 0, 1 / pop, pop);
    }
    parts.forEach(function (p) {
      if (p.r < 4) return;
      ctx.globalAlpha = Math.max(0, Math.min(0.95, p.t / 0.5)); ball(p.x - (L.px - GX), VH - 54 - p.y, p.r, p.c);
    });
    ctx.globalAlpha = 1;
  }

  function frame(now) {
    raf = requestAnimationFrame(frame);
    var raw = (now - last) / 1000, dt = Math.min(0.05, Math.max(0, raw));
    last = now;
    fxPerf(raw);
    advance(dt);
  }
  function advance(dt) {
    fxDraw(dt);
    if (state === 'play' && !L.dead) { trail.push([L.px, L.y]); if (trail.length > 16) trail.shift(); }
    if (state === 'intro') {
      T += dt;
      var b = T < 1.5 ? 0 : Math.min(3, 1 + Math.floor((T - 1.5) / 0.5));
      if (b > bitten) { bitten = b; crumbs(); }
      if (T > 3.75 && !puffed) { puffed = true; cloud(); }
      if (T >= INTRO) endIntro();
    }
    var turnK = CALM ? 1 : dt / 0.45;
    ov = ov < L.fv ? Math.min(L.fv, ov + turnK) : Math.max(L.fv, ov - turnK);
    oh = oh < L.fh ? Math.min(L.fh, oh + turnK) : Math.max(L.fh, oh - turnK);
    if (state === 'play') {
      // Tras el giro, medio segundo a cámara lenta para reorientarse
      if (slow > 0) { slow -= dt; dt *= 0.45; }
      if (lentoT > 0) { lentoT -= dt; dt *= 0.5; }
      acc += dt;
      while (acc >= 1 / 120) { prevS = { px: L.px, y: L.y, t: L.t }; L.step(1 / 120); acc -= 1 / 120; }
    }
    L.events.splice(0).forEach(function (e) {
      if (e === 'land') {
        kick = 1;
        if (fxLive()) { if (L.score % 4 === 0) fx.D.skip(); if (L.score % 6 === 0) fxColor(); if (L.score >= 4 && L.score % 2 === 0) symAdd(); }
        if (trip > 0.35) ['#f2b632', '#4aa3d8', '#f08a5d'].forEach(function (c) { puff(3, c); });
        puff(8, '#9ff0c8'); $('g-score').textContent = L.score; meta(); }
      if (e === 'flipv' || e === 'fliph') { slow = 0.55; warn(null); }
      if (e === 'flap') { spin = -0.35; puff(5, '#fff4df'); }
      if (e === 'seg') {
        cloud();
        toast(L.mode === 'vuelo' ? '¡Eres una polilla! Toca para aletear y pasa entre las setas'
          : L.mode === 'grav' ? '¡Eres un escarabajo! Toca para pasar del suelo al techo'
          : '¡Bejín! Toca y apareces donde está el círculo');
      }
      if (e === 'unseg') { puff(14, '#9ff0c8'); toast('¡Otra vez gnomo!'); }
      if (e === 'gflip') puff(4, '#9ff0c8');
      if (e === 'tele') {
        for (var i = 0; i < 12; i++) parts.push({ r: 3 + Math.random() * 3, x: L.px, y: L.ty0 + 18, vx: (Math.random() - 0.5) * 140, vy: (Math.random() - 0.3) * 140, t: 0.6, c: i % 2 ? '#b5c94a' : '#9ff0c8' });
        puff(8, '#b5c94a');
      }
      if (e.indexOf('item:') === 0) {
        var tipo = e.slice(5);
        bolsa[tipo] = (bolsa[tipo] || 0) + 1; guardaBolsa(); bagUI();
        puff(16, tipo === 'trebol' ? '#f2b632' : '#a8d8ff');
        toast((tipo === 'trebol' ? '¡Trébol de oro!' : '¡Caracol!') + (usado ? ' A la bolsa, para otra partida' : ' A la bolsa: úsalo ahora o en otra partida (uno por partida)'));
      }
      if (e === 'sprint') { puff(20, '#f2b632'); toast('¡Sprint invencible!'); }
      if (e === 'unsprint') puff(12, '#f2b632');
      if (e === 'dead') {
        puff(14, '#fff4df');
        // Si queda un trébol y aún no se ha usado ninguno, la partida se congela un momento para poder salvarse
        if (bolsa.trebol > 0 && !usado) { state = 'rescate'; rescT = RESCATE; warn({ id: -3, text: '¡Toca para usar el trébol y salvarte!' }); bagUI(); }
        else finish();
      }
    });
    if (state === 'rescate') { rescT -= dt; if (rescT <= 0) { warn(null); finish(); } }
    spin += (0 - spin) * Math.min(1, dt * 8);
    L.caps.forEach(function (c) { if (c.sq > 0) c.sq = Math.max(0, c.sq - dt * 4); });
    parts = parts.filter(function (p) { p.t -= dt; p.vy -= 320 * dt; p.x += p.vx * dt; p.y += p.vy * dt; return p.t > 0; });
    if (toastT > 0 && state === 'play' && !L.dead) { toastT -= dt; warn({ id: -2, text: toastTxt }); }
    else if (warnFor !== -1 && state !== 'rescate') warn(null);
    var undo = interp();
    drawnPx = L.px;
    render();
    if (undo) undo();
  }
  // La física va en pasos fijos de 1/120 s (igual en todos los aparatos). Para que no dé tirones cuando un
  // fotograma no cae justo en un paso (cámara lenta, caracol, pantallas de 90/120 Hz), se dibuja la posición
  // intermedia entre los dos últimos pasos. Solo afecta al dibujo: la partida es idéntica.
  var prevS = null, drawnPx = 0;
  function capsAt(t) {
    for (var j = 0; j < L.caps.length; j++) { var m = L.caps[j]; if (m.amp) m.y = m.y0 + m.amp * Math.sin(t * m.w0 + m.ph); }
    for (j = 0; j < L.obs.length; j++) { var h = L.obs[j]; if (h.amp) h.y = h.y0 + h.amp * Math.sin(t * 1.7 + h.ph); }
  }
  function interp() {
    if (state !== 'play' || !prevS || L.dead) return null;
    var a = acc * 120;
    if (!(a > 0 && a < 1)) return null;
    var px = L.px, y = L.y, t = L.t;
    L.px = prevS.px + (px - prevS.px) * a;
    if (Math.abs(y - prevS.y) < 40) L.y = prevS.y + (y - prevS.y) * a;   // un salto de teletransporte no se interpola
    L.t = prevS.t + (t - prevS.t) * a;
    capsAt(L.t);
    return function () { L.px = px; L.y = y; L.t = t; capsAt(t); };
  }

  function key(e) {
    if (e.key === 'Escape') { window.closeGame(); return; }
    if (e.target.tagName === 'INPUT' || e.target.tagName === 'TEXTAREA') return;
    if (e.target.tagName === 'BUTTON' && (e.key === ' ' || e.key === 'Enter')) return;
    if (e.key === ' ' || e.key === 'ArrowUp' || e.key === 'Enter') { e.preventDefault(); if (!e.repeat) tap(); }
    if (!e.repeat && (e.key === 'z' || e.key === 'Z')) usar('caracol');
    if (!e.repeat && (e.key === 'x' || e.key === 'X')) usar('trebol');
  }
  function pause() { if (document.hidden && state === 'play') { L.buf = 0; } last = performance.now(); }

  window.openGame = function () {
    if (open) return;
    open = true;
    opener = document.activeElement;
    canvas = $('g-canvas');
    ctx = canvas.getContext('2d');
    $('game').hidden = false;
    document.querySelector('main').inert = true;
    document.body.classList.add('jugando');
    document.querySelector('main').style.visibility = 'hidden';
    pal = { sky: css('--sky'), low: css('--low'), far: css('--far'), near: css('--near') };
    bake();
    fxInit();
    trip = 0;
    size();
    reset();
    startIntro();
    if (window.Ranking && window.Ranking.precargar) window.Ranking.precargar(window.metaJuego);
    addEventListener('resize', size);
    addEventListener('keydown', key);
    document.addEventListener('visibilitychange', pause);
    canvas.focus({ preventScroll: true });
    raf = requestAnimationFrame(frame);
  };
  window.closeGame = function () {
    if (!open) return;
    open = false;
    cancelAnimationFrame(raf);
    removeEventListener('resize', size);
    removeEventListener('keydown', key);
    document.removeEventListener('visibilitychange', pause);
    $('game').hidden = true;
    document.querySelector('main').inert = false;
    document.body.classList.remove('jugando');
    document.querySelector('main').style.visibility = '';
    if (opener && opener.focus) opener.focus({ preventScroll: true });
  };
  $('g-canvas').addEventListener('pointerdown', function (e) { e.preventDefault(); tap(); });
  $('g-hint').addEventListener('pointerdown', function (e) { e.preventDefault(); tap(); });
  $('g-again').addEventListener('click', function () { reset(); canvas.focus({ preventScroll: true }); });
  $('g-exit').addEventListener('click', function () { window.closeGame(); });
  $('g-close').addEventListener('click', function () { window.closeGame(); });
  $('g-b-caracol').addEventListener('click', function () { usar('caracol'); });
  $('g-b-trebol').addEventListener('click', function () { usar('trebol'); });
  $('g-copy').addEventListener('click', function () {
    var b = this, n = L.score, txt = 'He saltado ' + (n === 1 ? '1 seta' : n + ' setas') + '. ¿Me superas? https://rodrigocasburon-dot.github.io/cumple-setas/';
    var fail = function () { b.textContent = 'No se pudo copiar'; };
    try { navigator.clipboard.writeText(txt).then(function () { b.textContent = 'Copiado'; }, fail); } catch (e) { fail(); }
  });
  $('play').addEventListener('click', function () { window.openGame(); });
  $('play').disabled = false;
  window.__juego = { state: function () { return { open: open, state: state, L: L, fx: fx, trip: trip, ov: ov, oh: oh, slow: slow, drawnPx: drawnPx }; },
    settle: function (s) { for (var i = 0; i < s * 60; i++) fxDraw(1 / 60); render(); }, tap: tap,
    at: function (t) { if (state === 'intro') { while (T < t && state === 'intro') { T += 0.02; var b = T < 1.5 ? 0 : Math.min(3, 1 + Math.floor((T - 1.5) / 0.5)); if (b > bitten) bitten = b; } render(); } return T; },
    bolsa: function (c, t) { bolsa.caracol = c; bolsa.trebol = t; bagUI(); }, usar: usar,
    frames: function (n, dt) { for (var i = 0; i < n; i++) advance(dt || 1 / 60); },
    run: function (s) { for (var i = 0; i < s * 120 && state === 'play'; i++) { L.step(1 / 120); if (L.dead) break; } } };
})();
