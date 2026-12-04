/* Novedades: cada ~5 horas aparece algo nuevo en la escena (24 hasta la fecha), sacado de la
   cultura de las setas y de relatos de quien las ha tomado. Para la hora, el bosque es irreconocible.
   Cosas.paso(L, inicio, fin) recibe el avance (0-1) y devuelve true si hay que redibujar el bosque.
   Cosas.suelo(e) devuelve el SVG de lo que va en el bosque; lo del cielo se pinta en #cielo. */
(function () {
  'use strict';
  var N = 24, n = 0, fixed = null, ini = 0, fin = 1;
  var CALM = window.matchMedia && window.matchMedia('(prefers-reduced-motion: reduce)').matches;
  function rng(s) { return function () { s = s * 16807 % 2147483647; return (s - 1) / 2147483646; }; }
  var f1 = function (v) { return Math.round(v * 10) / 10; };

  /* ---------- piezas ---------- */
  function rabbit() {      // de perfil, mirando a la derecha; pies en (0,0)
    return '<ellipse cx="-14" cy="-14" rx="7" ry="5" fill="#fff4df"/>' +
      '<ellipse cx="0" cy="-22" rx="15" ry="16" fill="#fff4df"/>' +
      '<path d="M-2,-36Q12,-34 14,-20Q12,-8 2,-8Q6,-22 -2,-36Z" fill="#c8281c"/>' +
      '<ellipse cx="7" cy="-61" rx="3.5" ry="13" fill="#fff4df" transform="rotate(-12 7 -61)"/>' +
      '<ellipse cx="14" cy="-59" rx="3.5" ry="12" fill="#fff4df" transform="rotate(10 14 -59)"/>' +
      '<ellipse cx="14" cy="-58" rx="1.6" ry="8" fill="#f3b5b5" transform="rotate(10 14 -58)"/>' +
      '<circle cx="11" cy="-44" r="10" fill="#fff4df"/><circle cx="15" cy="-46" r="1.8" fill="#2a1a16"/><circle cx="21" cy="-42" r="1.6" fill="#e08f70"/>' +
      '<ellipse cx="-6" cy="-3" rx="9" ry="3.5" fill="#fff4df"/><ellipse cx="10" cy="-3" rx="8" ry="3.5" fill="#fff4df"/>' +
      '<path d="M18,-27L23,-31" stroke="#f2b632" stroke-width="1.5"/><circle cx="25" cy="-33" r="5.5" fill="#f2b632"/><circle cx="25" cy="-33" r="4" fill="#fff4df"/>' +
      '<path d="M25,-33V-36M25,-33H27.5" stroke="#2a1a16" stroke-width="1"/>';
  }
  function monkey() {      // sentado, pies en (0,0), con una seta en la mano
    return '<path d="M12,-6Q30,-6 26,-26Q24,-36 32,-38" fill="none" stroke="#6b4226" stroke-width="4" stroke-linecap="round"/>' +
      '<ellipse cx="0" cy="-16" rx="14" ry="16" fill="#7a4a2a"/><ellipse cx="0" cy="-12" rx="8" ry="10" fill="#d9a877"/>' +
      '<circle cx="-12" cy="-44" r="6" fill="#7a4a2a"/><circle cx="12" cy="-44" r="6" fill="#7a4a2a"/><circle cx="-12" cy="-44" r="3" fill="#d9a877"/><circle cx="12" cy="-44" r="3" fill="#d9a877"/>' +
      '<circle cx="0" cy="-42" r="13" fill="#7a4a2a"/><ellipse cx="0" cy="-38" rx="9" ry="8" fill="#d9a877"/>' +
      '<circle cx="-4" cy="-42" r="2.6" fill="#fff"/><circle cx="4" cy="-42" r="2.6" fill="#fff"/><circle cx="-4" cy="-42" r="1.3" fill="#2a1a16"/><circle cx="4" cy="-42" r="1.3" fill="#2a1a16"/>' +
      '<path d="M-4,-34Q0,-31 4,-34" fill="none" stroke="#5a3825" stroke-width="1.3"/>' +
      '<path d="M-10,-20Q-22,-24 -20,-34" fill="none" stroke="#7a4a2a" stroke-width="5" stroke-linecap="round"/>' +
      '<path d="M-22,-34L-21,-40L-18,-40L-18,-34Z" fill="#fff4df"/><path d="M-27,-39Q-20,-50 -12,-39Z" fill="#ee4433"/><circle cx="-20" cy="-43" r="1.3" fill="#fff4df"/>';
  }
  function caterpillar() { // sobre el sombrero, con narguile; pies en (0,0)
    var s = '<path d="M30,0L36,0L38,-12Q33,-22 28,-12Z" fill="#4aa3d8" opacity=".85"/><path d="M33,-20V-30" stroke="#b58cff" stroke-width="2"/><circle cx="33" cy="-31" r="2.5" fill="#f08a5d"/>' +
      '<path d="M33,-8Q22,-4 16,-30" fill="none" stroke="#2c7a6b" stroke-width="1.6"/>';
    [[-26, -4, 6], [-18, -6, 7], [-9, -8, 8], [0, -12, 8.5], [6, -21, 8.5]].forEach(function (b) { s += '<circle cx="' + b[0] + '" cy="' + b[1] + '" r="' + b[2] + '" fill="#3f8fc9"/><circle cx="' + (b[0] - 2) + '" cy="' + (b[1] - 2) + '" r="' + (b[2] * 0.35) + '" fill="#8fd0f5"/>'; });
    s += '<circle cx="10" cy="-34" r="9" fill="#3f8fc9"/><circle cx="13" cy="-36" r="1.6" fill="#2a1a16"/><circle cx="7" cy="-36" r="1.6" fill="#2a1a16"/><path d="M9,-30Q12,-28 15,-31" stroke="#2a1a16" stroke-width="1.2" fill="none"/>' +
      '<path d="M6,-42Q2,-50 -2,-49M13,-42Q16,-50 20,-49" stroke="#3f8fc9" stroke-width="1.6" fill="none"/>';
    for (var i = 0; i < 3; i++) s += '<circle class="cs-smoke" style="animation-delay:' + (-i * 2) + 's" cx="18" cy="-46" r="4" fill="none" stroke="#e7d9f5" stroke-width="1.6"/>';
    return s;
  }
  function reindeer() {    // silueta en vuelo, mirando a la derecha
    return '<path d="M-30,0Q-20,-12 0,-10L22,-12Q28,-24 34,-22L36,-16Q30,-10 24,-4L22,4L14,2L10,-2L-8,0L-16,8L-22,6L-20,0Q-28,6 -34,12L-38,8Q-34,2 -30,0Z" fill="#4a2c1a"/>' +
      '<path d="M30,-22Q28,-34 22,-38M28,-30L34,-36M30,-22Q36,-32 42,-34M36,-28L40,-24" stroke="#4a2c1a" stroke-width="2" fill="none" stroke-linecap="round"/>' +
      '<circle cx="37" cy="-16" r="2.2" fill="#ee4433"/>';
  }
  function bike() {        // la bicicleta de Hofmann
    return '<circle cx="-18" cy="0" r="11" fill="none" stroke="#fff4df" stroke-width="2"/><circle cx="18" cy="0" r="11" fill="none" stroke="#fff4df" stroke-width="2"/>' +
      '<path d="M-18,0L-4,0L8,-14L-10,-14Z M-4,0L-12,-20M8,-14L18,0M8,-14L6,-20L12,-21" stroke="#9ff0c8" stroke-width="2" fill="none" stroke-linejoin="round"/>' +
      '<path d="M-12,-21L-6,-42L4,-36L8,-20" stroke="#2f6fb5" stroke-width="5" fill="none" stroke-linecap="round"/><circle cx="-4" cy="-48" r="6" fill="#f3c9a0"/>' +
      '<path d="M-10,-52Q-4,-58 2,-52" stroke="#3a2a20" stroke-width="3" fill="none"/><path d="M-6,-38L10,-24" stroke="#2f6fb5" stroke-width="3"/>';
  }
  function elf(c) {        // «elfo máquina»: joya geométrica con ojos
    return '<path d="M0,-16L14,-8L14,8L0,16L-14,8L-14,-8Z" fill="' + c + '" opacity=".85"/><path d="M0,-16L0,16M-14,-8L14,8M14,-8L-14,8" stroke="#fff4df" stroke-width="1" opacity=".6"/>' +
      '<circle cx="-4" cy="-2" r="2.4" fill="#fff"/><circle cx="4" cy="-2" r="2.4" fill="#fff"/><circle cx="-4" cy="-2" r="1.1" fill="#2a1a16"/><circle cx="4" cy="-2" r="1.1" fill="#2a1a16"/>';
  }
  function moonFace(r) {   // al estilo de «Viaje a la Luna» (Méliès, 1902)
    return '<circle r="' + r + '" fill="#f3ecd2"/><circle cx="' + (-r * .45) + '" cy="' + (r * .4) + '" r="' + (r * .12) + '" fill="#ddd3b4"/><circle cx="' + (r * .5) + '" cy="' + (-r * .55) + '" r="' + (r * .09) + '" fill="#ddd3b4"/>' +
      '<path d="M' + (-r * .5) + ',' + (-r * .15) + 'q' + (r * .18) + ',' + (-r * .14) + ' ' + (r * .36) + ',0" stroke="#5a4a3a" stroke-width="' + (r * .05) + '" fill="none"/>' +
      '<circle cx="' + (r * .3) + '" cy="' + (-r * .15) + '" r="' + (r * .1) + '" fill="#5a4a3a"/>' +
      '<path d="M' + (r * .26) + ',' + (-r * .2) + 'l' + (r * .55) + ',' + (-r * .38) + 'l' + (r * .1) + ',' + (r * .16) + 'Z" fill="#b9c2c9"/>' +
      '<path d="M' + (-r * .35) + ',' + (r * .35) + 'Q0,' + (r * .2) + ' ' + (r * .35) + ',' + (r * .38) + '" stroke="#5a4a3a" stroke-width="' + (r * .06) + '" fill="none" stroke-linecap="round"/>' +
      '<circle cx="' + (-r * .05) + '" cy="' + (r * .1) + '" r="' + (r * .07) + '" fill="#e2c9a0"/>';
  }
  function grin(w) {
    var s = '<path d="M' + (-w / 2) + ',0Q0,' + (w * .45) + ' ' + (w / 2) + ',0Q0,' + (w * .22) + ' ' + (-w / 2) + ',0Z" fill="#fff4df"/>';
    for (var i = 1; i < 8; i++) { var x = -w / 2 + w * i / 8; s += '<path d="M' + x + ',' + (w * .05 * Math.sin(i / 8 * Math.PI) + w * .02) + 'V' + (w * .16 * Math.sin(i / 8 * Math.PI) + w * .05) + '" stroke="#b58cff" stroke-width="1.4"/>'; }
    return s + '<path d="M' + (-w / 2) + ',0Q0,' + (w * .45) + ' ' + (w / 2) + ',0" fill="none" stroke="#b58cff" stroke-width="2.5"/>';
  }
  function stoneShroom(sz) { // piedra-hongo maya
    var k = sz / 50;
    return '<g transform="scale(' + f1(k) + ')"><path d="M-9,0L-8,-30L8,-30L9,0Z" fill="#8c8f86"/><path d="M-24,-28Q-24,-50 0,-52Q24,-50 24,-28Q0,-34 -24,-28Z" fill="#a3a69a"/>' +
      '<path d="M-4,-22h3M3,-22h3M-3,-12Q0,-9 4,-12" stroke="#5c5f57" stroke-width="2" fill="none"/><path d="M-9,-4H9" stroke="#6f7268" stroke-width="2"/></g>';
  }
  function tassili(h) {    // «hombre-seta» de Tassili n'Ajjer, en ocre de pintura rupestre
    var k = h / 120;
    return '<g transform="scale(' + f1(k) + ')" fill="#c8743a"><ellipse cx="0" cy="-104" rx="14" ry="11"/><path d="M-11,-110L-20,-122M11,-110L20,-122" stroke="#c8743a" stroke-width="3"/>' +
      '<path d="M-8,-94Q-14,-60 -8,-40L-18,0H-10L0,-34L10,0H18L8,-40Q14,-60 8,-94Z"/><path d="M-8,-86L-40,-70M8,-86L40,-70" stroke="#c8743a" stroke-width="5" stroke-linecap="round"/>' +
      [[-36, -72], [-28, -66], [-44, -76], [36, -72], [28, -66], [44, -76], [-12, -60], [12, -60]].map(function (p) { return '<path d="M' + (p[0] - 5) + ',' + p[1] + 'q5,-9 10,0z"/>'; }).join('') + '</g>';
  }
  function softWatch(w) {  // reloj blando (guiño a Dalí)
    return '<path d="M' + (-w * .5) + ',0Q' + (-w * .45) + ',' + (-w * .3) + ' 0,' + (-w * .32) + 'Q' + (w * .45) + ',' + (-w * .3) + ' ' + (w * .5) + ',0Q' + (w * .55) + ',' + (w * .45) + ' ' + (w * .35) + ',' + (w * .7) + 'Q' + (w * .25) + ',' + (w * .3) + ' 0,' + (w * .12) + 'Q' + (-w * .35) + ',' + (w * .05) + ' ' + (-w * .5) + ',0Z" fill="#f2b632"/>' +
      '<path d="M' + (-w * .42) + ',0Q' + (-w * .38) + ',' + (-w * .24) + ' 0,' + (-w * .25) + 'Q' + (w * .38) + ',' + (-w * .24) + ' ' + (w * .42) + ',0Q' + (w * .45) + ',' + (w * .35) + ' ' + (w * .33) + ',' + (w * .55) + 'Q' + (w * .22) + ',' + (w * .22) + ' 0,' + (w * .06) + 'Q' + (-w * .3) + ',0 ' + (-w * .42) + ',0Z" fill="#fff4df"/>' +
      '<path d="M0,' + (-w * .1) + 'L' + (w * .08) + ',' + (-w * .2) + 'M0,' + (-w * .1) + 'L' + (w * .2) + ',' + (w * .05) + '" stroke="#2a1a16" stroke-width="1.6" stroke-linecap="round"/>';
  }
  function tiny(c) {        // seta pequeña con brazos que baila
    return '<path d="M-3,0L-3,-12L3,-12L3,0Z" fill="#fff4df"/><path d="M-3,-8L-9,-13M3,-8L9,-13" stroke="#fff4df" stroke-width="2" stroke-linecap="round"/>' +
      '<path d="M-11,-12Q-11,-24 0,-25Q11,-24 11,-12Z" fill="' + c + '"/><circle cx="-4" cy="-18" r="1.8" fill="#fff4df"/><circle cx="4" cy="-20" r="1.5" fill="#fff4df"/>' +
      '<circle cx="-1.5" cy="-7" r=".9" fill="#2a1a16"/><circle cx="1.5" cy="-7" r=".9" fill="#2a1a16"/>';
  }
  function floater(c, r) { // seta que flota hacia arriba
    return '<path d="M' + (-r * .2) + ',' + (r * .1) + 'L' + (-r * .25) + ',' + (r * 1.1) + 'L' + (r * .25) + ',' + (r * 1.1) + 'L' + (r * .2) + ',' + (r * .1) + 'Z" fill="#fff4df"/>' +
      '<path d="M' + (-r) + ',' + (r * .15) + 'Q' + (-r) + ',' + (-r * .9) + ' 0,' + (-r) + 'Q' + r + ',' + (-r * .9) + ' ' + r + ',' + (r * .15) + 'Z" fill="' + c + '"/>' +
      '<circle cx="' + (-r * .4) + '" cy="' + (-r * .35) + '" r="' + (r * .15) + '" fill="#fff4df"/><circle cx="' + (r * .35) + '" cy="' + (-r * .5) + '" r="' + (r * .12) + '" fill="#fff4df"/>';
  }

  /* ---------- las 24 novedades: [título, de dónde sale, capa, dibujo] ---------- */
  var COSAS = [
    ['El bosque te mira', 'Sentirse observado por lo que te rodea es de lo más repetido en los relatos.', 'suelo', function (e, r) {
      var s = '';
      for (var i = 0; i < 7; i++) {
        var x = e.W * (0.05 + 0.9 * r()), y = e.ground - 30 - 120 * r();
        s += '<g class="cs-blink" style="animation-delay:' + f1(-9 * r()) + 's"><ellipse cx="' + f1(x - 5) + '" cy="' + f1(y) + '" rx="3" ry="2.2" fill="#f2f0a0"/><ellipse cx="' + f1(x + 5) + '" cy="' + f1(y) + '" rx="3" ry="2.2" fill="#f2f0a0"/></g>';
      }
      return s;
    }],
    ['El conejo blanco llega tarde', '«¡Ay, ay, que llego tarde!», en «Alicia en el país de las maravillas» (Lewis Carroll, 1865).', 'suelo', function (e) {
      return '<g class="cs-run" style="--to:' + f1(e.W + 80) + 'px"><g transform="translate(0,' + f1(e.ground + 8) + ')"><g class="bob">' + rabbit() + '</g></g></g>';
    }],
    ['La Luna tiene cara', 'Homenaje a «Viaje a la Luna» (Georges Méliès, 1902), con su cohete en el ojo.', 'cielo', function (e) {
      var r = Math.min(58, e.W * 0.13);
      return '<g transform="translate(' + f1(e.W - r * 0.7) + ',' + f1(r * 1.3) + ')"><g class="cs-sway" opacity=".9">' + moonFace(r) + '</g></g>';
    }],
    ['Llegan más gnomos', 'Los duendes del bosque son un clásico de las visiones y del folclore de las setas.', 'suelo', function (e) {
      var s = '', H = [['#ee4433', '#3c6e47'], ['#b58cff', '#b5483f'], ['#9ff0c8', '#2f6fb5']];
      for (var i = 0; i < 3; i++) s += '<g class="walk" style="--to:' + f1(e.W + 60) + 'px;animation-duration:' + (24 + i * 9) + 's;animation-delay:' + (-i * 11) + 's"><g transform="translate(0,' + f1(e.ground + 10) + ') scale(.45)"><g class="bob" style="animation-delay:-' + i * .2 + 's">' + gnome(H[i]) + '</g></g></g>';
      return s;
    }],
    ['Las setas abren los ojos', 'Que los objetos «cobren vida» o tengan cara es otro clásico de los relatos.', 'suelo', function (e) {
      return e.caps.map(function (c, i) {
        var y = c.y - (c.y - c.cy) * 0.45, d = c.sw * 0.5;
        return '<g class="cs-blink" style="animation-delay:' + (-i * 1.7) + 's"><ellipse cx="' + f1(c.x - d) + '" cy="' + f1(y) + '" rx="' + f1(c.sw * .22) + '" ry="' + f1(c.sw * .28) + '" fill="#2a1a16"/><ellipse cx="' + f1(c.x + d) + '" cy="' + f1(y) + '" rx="' + f1(c.sw * .22) + '" ry="' + f1(c.sw * .28) + '" fill="#2a1a16"/></g>' +
          '<path d="M' + f1(c.x - d * 0.7) + ',' + f1(y + c.sw * .7) + 'q' + f1(d * 0.7) + ',' + f1(c.sw * .4) + ' ' + f1(d * 1.4) + ',0" stroke="#2a1a16" stroke-width="1.5" fill="none"/>';
      }).join('');
    }],
    ['El mono drogado', 'Terence McKenna (1992) especuló con que las setas avivaron la mente de nuestros ancestros. No hay pruebas.', 'suelo', function (e) {
      var c = e.caps[3] || e.caps[e.caps.length - 1];   // la 1 y la 2 quedan bajo la cabaña
      return '<g transform="translate(' + f1(c.x) + ',' + f1(c.top + 6) + ') scale(.8)"><g class="cs-sway2">' + monkey() + '</g></g>';
    }],
    ['La oruga del narguile', 'Fuma sobre una seta y pregunta «¿Quién eres tú?» en «Alicia» (Carroll, 1865).', 'suelo', function (e) {
      var c = e.caps[e.caps.length - 1];
      return '<g transform="translate(' + f1(c.x - 4) + ',' + f1(c.top + 4) + ') scale(.9)">' + caterpillar() + '</g>';
    }],
    ['Renos voladores', 'Una teoría popular, sin pruebas sólidas, une la amanita, los chamanes siberianos y los renos que vuelan.', 'cielo', function (e) {
      return '<g class="cs-fly" style="--to:' + f1(e.W + 160) + 'px"><g transform="translate(0,' + f1(e.H * 0.46) + ')"><g class="cs-bob">' + reindeer() + '<g transform="translate(-58,8) scale(.8)">' + reindeer() + '</g></g></g></g>';
    }],
    ['El bosque cambia de color', 'Los colores que «no existen» o que cambian sin parar se repiten en muchos relatos.', 'clase', null],
    ['El suelo se vuelve un tablero', '«A través del espejo» (Carroll, 1871) transcurre en una partida de ajedrez.', 'suelo', function (e) {
      return '<defs><pattern id="cs-chk" width="28" height="28" patternUnits="userSpaceOnUse"><rect width="28" height="28" fill="#1c1236"/><rect width="14" height="14" fill="#e7d9f5"/><rect x="14" y="14" width="14" height="14" fill="#e7d9f5"/></pattern></defs>' +
        '<rect x="0" y="' + f1(e.ground + 12) + '" width="' + f1(e.W) + '" height="' + f1(e.H - e.ground) + '" fill="url(#cs-chk)" opacity=".32"/>';
    }],
    ['Pasa una bicicleta por el cielo', 'Albert Hofmann volvió a casa en bici en pleno viaje (1943); en 1958 aisló la psilocibina.', 'cielo', function (e) {
      return '<g class="cs-fly" style="--to:' + f1(e.W + 120) + 'px;animation-duration:52s;animation-delay:-20s"><g transform="translate(0,' + f1(e.H * 0.33) + ')"><g class="cs-bob">' + bike() + '</g></g></g>';
    }],
    ['Aparecen los elfos máquina', 'McKenna describía «elfos mecánicos que se transforman», como joyas vivas.', 'cielo', function (e, r) {
      var s = '', C = ['#b58cff', '#4aa3d8', '#f2b632', '#9ff0c8', '#f08a5d'];
      for (var i = 0; i < 5; i++) s += '<g transform="translate(' + f1(e.W * (0.08 + 0.84 * r())) + ',' + f1(e.H * (0.12 + 0.4 * r())) + ')"><g class="cs-spin" style="animation-delay:' + f1(-8 * r()) + 's">' + elf(C[i]) + '</g></g>';
      return s;
    }],
    ['Una sonrisa sin gato', '«He visto muchas veces un gato sin sonrisa, pero nunca una sonrisa sin gato» (Carroll, 1865).', 'cielo', function (e) {
      return '<g transform="translate(' + f1(e.W * 0.24) + ',' + f1(e.H * 0.5) + ')"><g class="cs-fade">' + grin(Math.min(110, e.W * 0.26)) + '</g></g>';
    }],
    ['Piedras-hongo mayas', 'En las tierras altas mayas se tallaron setas de piedra hace más de 2.000 años.', 'suelo', function (e) {
      var s = '';
      [[0, 1], [2, 3]].forEach(function (p) { var a = e.caps[p[0]], b = e.caps[p[1]]; if (a && b) s += '<g transform="translate(' + f1((a.x + b.x) / 2) + ',' + f1(e.ground + 10) + ')">' + stoneShroom(40) + '</g>'; });
      return s;
    }],
    ['Un arcoíris que gotea', 'Los colores que «se derriten» y gotean son una imagen típica del arte psicodélico.', 'cielo', function (e) {
      var cx = e.W / 2, cy = e.H * 0.72, R = Math.min(e.W * 0.46, 420), C = ['#ee4433', '#f08a5d', '#f2b632', '#9ff0c8', '#4aa3d8', '#b58cff'], s = '<g opacity=".45" fill="none" stroke-width="10">';
      C.forEach(function (c, i) { var r = R - i * 10; s += '<path d="M' + f1(cx - r) + ',' + f1(cy) + 'A' + f1(r) + ',' + f1(r) + ' 0 0 1 ' + f1(cx + r) + ',' + f1(cy) + '" stroke="' + c + '"/>'; });
      s += '</g>';
      for (var i = 0; i < 6; i++) { var a = Math.PI * (0.18 + i * 0.13), r2 = R - i * 10; s += '<path class="cs-drip" style="animation-delay:' + (-i * 1.3) + 's" d="M' + f1(cx - r2 * Math.cos(a)) + ',' + f1(cy - r2 * Math.sin(a)) + 'v18" stroke="' + C[i] + '" stroke-width="5" stroke-linecap="round" opacity=".55"/>'; }
      return s;
    }],
    ['Sale una segunda luna', 'Ver el cielo «duplicado» es un efecto que cuentan algunas personas.', 'cielo', function (e) {
      return '<circle cx="' + f1(e.W * 0.16) + '" cy="' + f1(e.H * 0.13) + '" r="22" fill="#f3b5d5" opacity=".8"/><circle cx="' + f1(e.W * 0.16 + 6) + '" cy="' + f1(e.H * 0.13 - 4) + '" r="4" fill="#e59cc0" opacity=".8"/>';
    }],
    ['Un reloj se derrite', 'Guiño a los relojes blandos de Dalí: el tiempo se estira y se encoge en los relatos.', 'suelo', function (e) {
      var c = e.caps[2] || e.caps[0];
      return '<g transform="translate(' + f1(c.x + c.w * 0.15) + ',' + f1(c.top + (c.cy - c.top) * 0.35) + ')">' + softWatch(Math.max(26, c.w * 0.4)) + '</g>';
    }],
    ['Un ojo enorme en el cielo', 'El ojo que todo lo ve aparece una y otra vez en los carteles psicodélicos.', 'cielo', function (e) {
      var cx = e.W / 2, cy = e.H * 0.3, rx = Math.min(e.W * 0.4, 320), ry = rx * 0.42;
      return '<g opacity=".28"><path d="M' + f1(cx - rx) + ',' + f1(cy) + 'Q' + f1(cx) + ',' + f1(cy - ry * 2) + ' ' + f1(cx + rx) + ',' + f1(cy) + 'Q' + f1(cx) + ',' + f1(cy + ry * 2) + ' ' + f1(cx - rx) + ',' + f1(cy) + 'Z" fill="#fff4df"/>' +
        '<g transform="translate(' + f1(cx) + ',' + f1(cy) + ')"><g class="cs-iris"><circle r="' + f1(ry * 0.95) + '" fill="#4aa3d8"/><path d="M0,' + f1(-ry * .9) + 'V' + f1(ry * .9) + 'M' + f1(-ry * .9) + ',0H' + f1(ry * .9) + '" stroke="#b58cff" stroke-width="3"/></g><circle r="' + f1(ry * 0.4) + '" fill="#0b0920"/></g></g>';
    }],
    ['Las setas crecen', '«Un lado te hará crecer y el otro menguar», dice la oruga (Carroll, 1865).', 'clase', null],
    ['Las setas bailan', 'Las setas que bailan son un motivo recurrente de la animación de los años 40 en adelante.', 'suelo', function (e, r) {
      var s = '', C = ['#ee4433', '#f2b632', '#b58cff', '#4aa3d8', '#f08a5d', '#9ff0c8'];
      for (var i = 0; i < 6; i++) s += '<g transform="translate(' + f1(e.W * (0.08 + i * 0.165) + 10 * r()) + ',' + f1(e.ground + 9) + ')"><g class="cs-dance" style="animation-delay:' + (-i * 0.35) + 's">' + tiny(C[i]) + '</g></g>';
      return s;
    }],
    ['El hombre-seta de Tassili', 'Pintura rupestre del Sáhara (Argelia) de miles de años; que represente setas es una interpretación discutida.', 'cielo', function (e) {
      return '<g transform="translate(' + f1(e.W * 0.12) + ',' + f1(e.H * 0.6) + ')" opacity=".5">' + tassili(Math.min(140, e.H * 0.2)) + '</g>';
    }],
    ['Una puerta diminuta', 'Alicia encuentra una puerta demasiado pequeña para pasar (Carroll, 1865).', 'suelo', function (e) {
      var c = e.caps[e.caps.length - 1], h = Math.max(20, c.sw * 2.2);
      return '<path d="M' + f1(c.x - h * .32) + ',' + f1(c.y + 2) + 'V' + f1(c.y - h * .7) + 'Q' + f1(c.x) + ',' + f1(c.y - h * 1.05) + ' ' + f1(c.x + h * .32) + ',' + f1(c.y - h * .7) + 'V' + f1(c.y + 2) + 'Z" fill="#7a4a2a" stroke="#3a2a20" stroke-width="1.5"/><circle cx="' + f1(c.x + h * .18) + '" cy="' + f1(c.y - h * .35) + '" r="1.8" fill="#f2b632"/>';
    }],
    ['Una constelación con forma de seta', 'Ver figuras en todas partes (pareidolia) se intensifica, según muchos relatos.', 'cielo', function (e) {
      var cx = e.W * 0.74, cy = e.H * 0.47, k = Math.min(1.2, e.W / 500), P = [[-40, 0], [-34, -22], [-18, -36], [0, -40], [18, -36], [34, -22], [40, 0], [8, 0], [8, 34], [-8, 34], [-8, 0]];
      var pts = P.map(function (p) { return f1(cx + p[0] * k) + ',' + f1(cy + p[1] * k); });
      return '<polyline points="' + pts.join(' ') + ' ' + pts[0] + '" fill="none" stroke="#e7d9f5" stroke-width="1" opacity=".45"/>' +
        pts.map(function (p, i) { var q = p.split(','); return '<circle class="cs-twinkle" style="animation-delay:' + (-i * 0.7) + 's" cx="' + q[0] + '" cy="' + q[1] + '" r="2.4" fill="#fff4df"/>'; }).join('');
    }],
    ['La gravedad se rinde', 'Para la hora, el bosque ya no se reconoce: las setas se van flotando.', 'cielo', function (e, r) {
      var s = '', C = ['#ee4433', '#b58cff', '#f2b632', '#4aa3d8', '#f08a5d', '#9ff0c8'];
      for (var i = 0; i < 12; i++) s += '<g transform="translate(' + f1(e.W * (0.04 + 0.92 * r())) + ',0)"><g class="cs-rise" style="--h:' + f1(e.H + 120) + 'px;animation-duration:' + f1(28 + 30 * r()) + 's;animation-delay:' + f1(-60 * r()) + 's"><g class="cs-spin2">' + floater(C[i % 6], 8 + 16 * r()) + '</g></g></g>';
      return s;
    }]
  ];

  function gnome(c) { return window.GNOME ? window.GNOME(c[0], c[1]).map(function (q) { return '<path d="' + q[0] + '" fill="' + q[1] + '"/>'; }).join('') : ''; }

  /* ---------- estilos de las animaciones (todas lentas y sin destellos) ---------- */
  var css = document.createElement('style');
  css.textContent =
    '[class^=cs-]{transform-box:fill-box}' +
    '.cs-blink{animation:cs-blink 7s infinite;transform-origin:center}@keyframes cs-blink{0%,92%,100%{transform:scaleY(1)}95%{transform:scaleY(.1)}}' +
    '.cs-run{animation:cs-run 16s linear infinite}@keyframes cs-run{0%{transform:translateX(-80px)}55%,100%{transform:translateX(var(--to))}}' +
    '.cs-fly{animation:cs-fly 44s linear infinite}@keyframes cs-fly{from{transform:translateX(-120px)}to{transform:translateX(var(--to))}}' +
    '.cs-bob{animation:bob 1.6s ease-in-out infinite alternate}' +
    '.cs-sway{animation:cs-sway 9s ease-in-out infinite alternate;transform-origin:center}@keyframes cs-sway{from{transform:rotate(-6deg)}to{transform:rotate(6deg)}}' +
    '.cs-sway2{animation:cs-sway 4s ease-in-out infinite alternate;transform-origin:50% 100%}' +
    '.cs-smoke{animation:cs-smoke 6s linear infinite;transform-origin:center}@keyframes cs-smoke{from{transform:translate(0,0) scale(.6);opacity:.9}to{transform:translate(14px,-60px) scale(2.2);opacity:0}}' +
    '.cs-spin{animation:cs-spin 9s ease-in-out infinite alternate;transform-origin:center}@keyframes cs-spin{from{transform:translateY(-8px) rotate(-30deg)}to{transform:translateY(8px) rotate(30deg)}}' +
    '.cs-spin2{animation:cs-spin 7s ease-in-out infinite alternate;transform-origin:center}' +
    '.cs-fade{animation:cs-fade 12s ease-in-out infinite;transform-origin:center}@keyframes cs-fade{0%,100%{opacity:0}40%,60%{opacity:.95}}' +
    '.cs-drip{animation:cs-drip 5s ease-in infinite}@keyframes cs-drip{from{transform:translateY(0);opacity:.6}to{transform:translateY(40px);opacity:0}}' +
    '.cs-iris{animation:cs-iris 40s linear infinite;transform-origin:center}@keyframes cs-iris{to{transform:rotate(360deg)}}' +
    '.cs-dance{animation:cs-dance 2.4s ease-in-out infinite alternate;transform-origin:50% 100%}@keyframes cs-dance{from{transform:rotate(-12deg) translateY(0)}to{transform:rotate(12deg) translateY(-5px)}}' +
    '.cs-twinkle{animation:cs-twinkle 6s ease-in-out infinite}@keyframes cs-twinkle{50%{opacity:.35}}' +
    '.cs-rise{animation:cs-rise 40s linear infinite}@keyframes cs-rise{from{transform:translateY(var(--h))}to{transform:translateY(-80px)}}' +
    'body.cx-9 .fig{--far:#4b2a7a;--near:#6a2a6e}' +
    'body.cx-19 #scene .m{transform:scale(1.18)}' +
    '@media(prefers-reduced-motion:reduce){[class^=cs-],[class*=" cs-"]{animation:none!important}.cs-run,.cs-fly{transform:translateX(40%)}.cs-rise{transform:translateY(40vh)}}';
  document.head.appendChild(css);

  /* ---------- calendario ---------- */
  function readHash() { var m = /nivel=([\d.]+)/.exec(location.hash); fixed = m ? Math.max(0, Math.min(1, parseFloat(m[1]))) : null; }
  readHash();
  addEventListener('hashchange', readHash);
  var fmt = function (t, o) { return new Intl.DateTimeFormat('es-ES', Object.assign({ timeZone: 'Europe/Madrid' }, o)).format(t); };
  function when(t) {
    var day = function (x) { return fmt(x, { year: 'numeric', month: '2-digit', day: '2-digit' }); }, now = Date.now(), hh = fmt(t, { hour: '2-digit', minute: '2-digit', hourCycle: 'h23' });
    if (day(t) === day(now)) return 'hoy a las ' + hh;
    if (day(t) === day(now + 864e5)) return 'mañana a las ' + hh;
    return 'el ' + fmt(t, { weekday: 'long' }) + ' a las ' + hh;
  }
  function caption() {
    var el = document.getElementById('fase');
    if (!el) return;
    var c = COSAS[n - 1], next = n < N && fixed === null ? ini + n / N * (fin - ini) : 0;
    el.textContent = 'Novedad ' + n + ' de ' + N + ': ' + c[0].toLowerCase() + (next ? ' · la próxima, ' + when(next) : '');
    el.title = c[1];
  }
  function sky() {
    var el = document.getElementById('cielo');
    if (!el) return;
    var e = { W: innerWidth, H: innerHeight }, s = '';
    el.setAttribute('viewBox', '0 0 ' + e.W + ' ' + e.H);
    for (var i = 0; i < n; i++) if (COSAS[i][2] === 'cielo') s += COSAS[i][3](e, rng(101 + i * 7));
    el.innerHTML = s;
  }

  window.Cosas = {
    paso: function (L, a, b) {
      ini = a; fin = b;
      var v = fixed !== null ? fixed : L, m = Math.max(1, Math.min(N, Math.floor(v * N) + 1));
      var same = m === n;
      if (!same) {
        n = m;
        for (var i = 0; i < N; i++) if (COSAS[i][2] === 'clase') document.body.classList.toggle('cx-' + (i + 1), i < n);
        sky();
      }
      if (!same || Date.now() - (this._c || 0) > 6e4) { this._c = Date.now(); caption(); }
      return !same;
    },
    suelo: function (e) {
      var s = '';
      for (var i = 0; i < n; i++) if (COSAS[i][2] === 'suelo') s += COSAS[i][3](e, rng(11 + i * 13));
      return s;
    },
    lista: COSAS
  };
  addEventListener('resize', sky);
})();
