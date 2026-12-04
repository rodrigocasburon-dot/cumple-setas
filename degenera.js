/* El fondo degenera poco a poco hasta la fecha: cinco fases sacadas de relatos frecuentes de
   quien ha tomado setas y de la cultura psicodélica. Todo es lento: ningún destello ni parpadeo.
   Degenera.nivel(x) recibe el avance de 0 (primer día) a 1 (la hora). Con #nivel=0.7 en el enlace
   se fija un nivel para verlo sin esperar. */
(function () {
  'use strict';
  var FASES = [
    ['Los colores suben de volumen', 'Es lo primero que cuenta mucha gente: todo parece más saturado y brillante.'],
    ['El bosque respira', 'Las «paredes que respiran» son uno de los efectos más descritos: lo quieto parece latir.'],
    ['Todo fluye como una lámpara de lava', 'Manchas de color que se funden y se separan, como la lámpara que se volvió icono de los años 60.'],
    ['Panales, telarañas, túneles y espirales', 'Las «constantes de forma» que Heinrich Klüver anotó en 1926 al estudiar las visiones con mescalina.'],
    ['Letras que se derriten', 'Como en los carteles de los conciertos de San Francisco de 1966-67: tipografía líquida y colores que vibran.']
  ];
  var CALM = window.matchMedia && window.matchMedia('(prefers-reduced-motion: reduce)').matches;
  var root = document.documentElement, cv, c, W = 0, H = 0, S = 1, L = 0, fixed = null, t = Math.random() * 500, last = 0, raf = 0, shown = -1, sky = '', low = '', lastHue = -1;
  var clamp = function (x) { return Math.max(0, Math.min(1, x)); };
  var p = function (k) { return clamp((L - k * 0.2) / 0.2); };   // intensidad de la fase k (0-4)
  // Colores de cartel psicodélico: naranja, magenta, violeta, turquesa y amarillo
  var PAL = [[255, 120, 40], [235, 50, 150], [130, 70, 230], [30, 200, 190], [250, 210, 60]];

  function readHash() {
    var m = /nivel=([\d.]+)/.exec(location.hash);
    fixed = m ? clamp(parseFloat(m[1])) : null;
  }
  function size() {
    S = Math.min(1, window.devicePixelRatio || 1) * 0.6;            // fondo difuso: no hace falta más resolución
    W = Math.max(2, Math.round(innerWidth * S)); H = Math.max(2, Math.round(innerHeight * S));
    cv.width = W; cv.height = H;
  }
  function rgba(k, a) { var q = PAL[k % PAL.length]; return 'rgba(' + q[0] + ',' + q[1] + ',' + q[2] + ',' + a.toFixed(3) + ')'; }

  // Fase 3: manchas de lava que flotan en el cielo
  function lava(a) {
    c.globalCompositeOperation = 'lighter';
    var m = Math.min(W, H);
    for (var i = 0; i < 5; i++) {
      var x = W * (0.5 + 0.42 * Math.sin(t * (0.031 + i * 0.007) + i * 2.1)), y = H * (0.36 + 0.3 * Math.sin(t * (0.023 + i * 0.005) + i * 1.3));
      var r = m * (0.28 + 0.1 * Math.sin(t * 0.05 + i)), g = c.createRadialGradient(x, y, 0, x, y, r);
      g.addColorStop(0, rgba(i, 0.42 * a)); g.addColorStop(0.55, rgba(i, 0.2 * a)); g.addColorStop(1, rgba(i, 0));
      c.fillStyle = g; c.fillRect(x - r, y - r, 2 * r, 2 * r);
    }
    c.globalCompositeOperation = 'source-over';
  }
  // Fase 4: las cuatro constantes de forma de Klüver, que se suceden con fundidos lentos
  function kluver(a) {
    var cx = W / 2, cy = H * 0.32, R = Math.hypot(W, H) * 0.6, k = t / 24, n = Math.floor(k) % 4, f = k % 1;
    var mix = f > 0.8 ? (f - 0.8) / 0.2 : 0;
    form(n, a * (1 - mix), cx, cy, R);
    if (mix > 0) form((n + 1) % 4, a * mix, cx, cy, R);
  }
  function form(n, a, cx, cy, R) {
    if (a < 0.01) return;
    c.save();
    c.translate(cx, cy); c.rotate(t * 0.02 * (n % 2 ? -1 : 1));
    c.lineWidth = 1.6 * S / 0.6; c.strokeStyle = rgba(n + Math.floor(t / 20), 0.3 * a);
    c.beginPath();
    var i, j, s;
    if (n === 0) {                     // panal
      s = 34 * S / 0.6;
      for (j = -Math.ceil(R / s); j <= R / s; j++) for (i = -Math.ceil(R / s); i <= R / s; i++) {
        var hx = (i + (j & 1) / 2) * s * 1.732, hy = j * s * 1.5;
        if (hx * hx + hy * hy > R * R) continue;
        for (var v = 0; v <= 6; v++) { var an = Math.PI / 3 * v + Math.PI / 6, px = hx + s * Math.cos(an), py = hy + s * Math.sin(an); if (v) c.lineTo(px, py); else c.moveTo(px, py); }
      }
    } else if (n === 1) {              // telaraña
      for (i = 0; i < 16; i++) { var b = i / 16 * Math.PI * 2; c.moveTo(0, 0); c.lineTo(R * Math.cos(b), R * Math.sin(b)); }
      for (j = 1; j < 14; j++) {
        s = Math.pow(j / 14, 1.5) * R;
        for (i = 0; i <= 16; i++) { var e = i / 16 * Math.PI * 2, rr = s * (1 - 0.06 * Math.cos(i * Math.PI)); if (i) c.lineTo(rr * Math.cos(e), rr * Math.sin(e)); else c.moveTo(rr, 0); }
      }
    } else if (n === 2) {              // túnel: anillos que se acercan muy despacio
      for (j = 0; j < 12; j++) { s = Math.pow(((j + t * 0.05) % 12) / 12, 2.2) * R; c.moveTo(s, 0); c.arc(0, 0, s, 0, Math.PI * 2); }
    } else {                           // espiral de seis brazos
      for (j = 0; j < 6; j++) for (i = 0; i <= 120; i++) {
        var q = i / 120, ang = j / 6 * Math.PI * 2 + q * 7, d = q * q * R;
        if (i) c.lineTo(d * Math.cos(ang), d * Math.sin(ang)); else c.moveTo(0, 0);
      }
    }
    c.stroke();
    c.restore();
  }
  // Fase 5: bandas concéntricas de cartel op-art detrás de todo
  function poster(a) {
    var cx = W / 2, cy = H * 0.32, R = Math.hypot(W, H) * 0.7, w = 26 * S / 0.6;
    for (var r = R; r > 0; r -= w) {
      var k = Math.floor((r + t * 3) / w);
      c.fillStyle = rgba(k, 0.16 * a);
      c.beginPath(); c.arc(cx, cy, r, 0, Math.PI * 2); c.fill();
    }
  }

  function draw() {
    if (!sky || !low) return;                  // aún no ha llegado el primer nivel
    var g = c.createLinearGradient(0, 0, 0, H);
    g.addColorStop(0, sky); g.addColorStop(0.42, sky); g.addColorStop(1, low);
    c.globalAlpha = 1; c.fillStyle = g; c.fillRect(0, 0, W, H);
    if (p(4) > 0) poster(p(4));
    if (p(2) > 0) lava(p(2));
    if (p(3) > 0) kluver(p(3));
    // Fase 1: más saturación y un vaivén de tono que se vuelve rueda completa al final
    var p0 = p(0), hue = 30 * p0 * Math.sin(t / 37) + 360 * ((t / 90) % 1) * p(4);
    cv.style.filter = p0 > 0 ? 'saturate(' + (1 + 1.3 * p0).toFixed(2) + ') hue-rotate(' + hue.toFixed(1) + 'deg)' : '';
    // El SVG del bosque se refiltra solo 4 veces por segundo: es lo caro en móvil
    if (Math.abs(hue - lastHue) > 1.5 || (hue === 0) !== (lastHue === 0)) { lastHue = hue; root.style.setProperty('--hue', hue.toFixed(1) + 'deg'); }
  }
  function busy() {
    var gm = document.getElementById('game'), st = document.getElementById('stage');
    return document.hidden || (gm && !gm.hidden) || (st && !st.hidden);
  }
  function loop(now) {
    raf = requestAnimationFrame(loop);
    if (now - last < 1000 / 30 || busy()) return;             // 30 fps bastan para algo tan lento
    t += Math.min(0.1, (now - last) / 1000) * (0.6 + 0.8 * L);
    last = now;
    draw();
  }
  function apply() {
    var b = document.body;
    root.style.setProperty('--br', p(1).toFixed(3));
    root.style.setProperty('--flow', p(2).toFixed(3));
    root.style.setProperty('--melt', p(4).toFixed(3));
    b.classList.toggle('dg', L > 0.3);
    b.classList.toggle('dg-br', p(1) > 0 && !CALM);
    b.classList.toggle('dg-melt', p(4) > 0 && !CALM);
    // El texto bajo la fecha lo escribe cosas.js (novedades); estas fases son el fondo.
  }

  window.Degenera = {
    nivel: function (x) {
      var v = fixed !== null ? fixed : clamp(x);
      var cs = getComputedStyle(root), s1 = cs.getPropertyValue('--sky').trim(), s2 = cs.getPropertyValue('--low').trim();
      if (Math.abs(v - L) < 1e-4 && s1 === sky && s2 === low) return;
      L = v; sky = s1; low = s2;
      apply();
      if (CALM || !raf) draw();
    },
    fases: FASES
  };

  cv = document.getElementById('bg');
  if (!cv || !cv.getContext) return;
  c = cv.getContext('2d');
  readHash();
  size();
  addEventListener('resize', function () { size(); draw(); });
  addEventListener('hashchange', readHash);
  if (!CALM) raf = requestAnimationFrame(loop);
})();
