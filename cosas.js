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
  function rabbit() {      // de perfil, corre hacia la derecha; pies en (0,0)
    return '<image href="img/conejo.webp" x="-29" y="-75" width="58.5" height="75" transform="scale(-1,1)"/>';
  }

  function monkey() {      // sentado; pies en (0,0)
    return '<image href="img/mono.webp" x="-23.6" y="-55" width="47.3" height="55"/>';
  }

  function caterpillar() { // con su narguile; apoyada en (0,0)
    return '<image href="img/oruga.webp" x="-40" y="-60" width="75.5" height="60"/>';
  }

  function reindeer() {    // reno en vuelo, mirando a la derecha (img/reno.webp)
    return '<image href="img/reno.webp" x="-42" y="-48" width="84" height="80.6"/>';
  }
  function bike() {        // la bicicleta de Hofmann (img/bici.webp)
    return '<image href="img/bici.webp" x="-34" y="-60" width="67.2" height="72"/>';
  }
  function elf(deg) {      // «elfo máquina» (img/elfo.webp); cada uno con otro tono
    return '<image href="img/elfo.webp" x="-22" y="-20" width="44" height="39.7"' + (deg ? ' style="filter:hue-rotate(' + deg + 'deg)"' : '') + '/>';
  }
  function moonFace(r) {   // luna con cara, centrada en (0,0)
    return '<image href="img/luna.webp" x="' + (-r * 1.03) + '" y="' + (-r * 1.04) + '" width="' + (r * 2.06) + '" height="' + (r * 2.08) + '"/>';
  }

  function grin(w) {       // sonrisa con humo morado (img/sonrisa.webp), w = ancho de la boca
    var W = w * 1.3, H = W * 245 / 300;
    return '<image href="img/sonrisa.webp" x="' + f1(-W / 2) + '" y="' + f1(w * 0.12 - H / 2) + '" width="' + f1(W) + '" height="' + f1(H) + '"/>';
  }
  function stoneShroom(sz) { // piedra-hongo maya (img/piedra-seta.webp), apoyada en (0,0)
    var h = sz * 1.05, w = h * 0.94;
    return '<image href="img/piedra-seta.webp" x="' + f1(-w / 2) + '" y="' + f1(-h) + '" width="' + f1(w) + '" height="' + f1(h) + '"/>';
  }
  function tassili(h) {    // «hombre-seta» de Tassili n'Ajjer (img/tassili.webp), apoyado en (0,0)
    var w = h * 250 / 300;
    return '<image href="img/tassili.webp" x="' + f1(-w / 2) + '" y="' + f1(-h) + '" width="' + f1(w) + '" height="' + f1(h) + '"/>';
  }
  function softWatch(w) {  // reloj blando, guiño a Dalí (img/reloj.webp)
    return '<image href="img/reloj.webp" x="' + f1(-w * .38) + '" y="' + f1(-w * .4) + '" width="' + f1(w * .76) + '" height="' + f1(w * 1.1) + '"/>';
  }
  function tiny(deg) {      // seta pequeña que baila (img/seta-baila.webp), apoyada en (0,0)
    return '<image href="img/seta-baila.webp" x="-14.3" y="-30" width="28.6" height="30"' + (deg ? ' style="filter:hue-rotate(' + deg + 'deg)"' : '') + '/>';
  }
  function floater(deg, r) { // seta que flota hacia arriba (img/seta-flota.webp)
    var w = r * 2.2, h = w * 300 / 288;
    return '<image href="img/seta-flota.webp" x="' + f1(-w / 2) + '" y="' + f1(-r * 1.05) + '" width="' + f1(w) + '" height="' + f1(h) + '"' + (deg ? ' style="filter:hue-rotate(' + deg + 'deg)"' : '') + '/>';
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
    ['La Luna tiene cara', 'Homenaje a la Luna con cara de «Viaje a la Luna» (Georges Méliès, 1902).', 'cielo', function (e) {
      var r = Math.min(58, e.W * 0.13);
      return '<g transform="translate(' + f1(e.W - r * 0.7) + ',' + f1(r * 1.3) + ')"><g class="cs-sway" opacity=".9">' + moonFace(r) + '</g></g>';
    }],
    ['Llegan más gnomos', 'Los duendes del bosque son un clásico de las visiones y del folclore de las setas.', 'suelo', function (e) {
      var s = '', H = [['#ee4433', '#3c6e47'], ['#b58cff', '#b5483f'], ['#9ff0c8', '#2f6fb5']];
      for (var i = 0; i < 3; i++) s += '<g class="walk" style="--to:' + f1(e.W + 60) + 'px;animation-duration:' + (24 + i * 9) + 's;animation-delay:' + (-i * 11) + 's"><g transform="translate(0,' + f1(e.ground + 10) + ') scale(.45)"><g style="--d:' + i + '">' + (window.GNOMO_ANDA || gnome()) + '</g></g></g>';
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
      return '<g class="cs-fly" style="--to:' + f1(e.W + 160) + 'px"><g transform="translate(0,' + f1(e.H * 0.46) + ')"><g class="cs-bob">' + reindeer() + '<g transform="translate(-80,10) scale(.8)">' + reindeer() + '</g></g></g></g>';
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
      var s = '', C = [0, 70, 150, 210, 290];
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
      return '<image href="img/luna-rosa.webp" x="' + f1(e.W * 0.16 - 23) + '" y="' + f1(e.H * 0.13 - 23) + '" width="46" height="46.3" opacity=".9"/>';
    }],
    ['Un reloj se derrite', 'Guiño a los relojes blandos de Dalí: el tiempo se estira y se encoge en los relatos.', 'suelo', function (e) {
      var c = e.caps[2] || e.caps[0];
      return '<g transform="translate(' + f1(c.x + c.w * 0.15) + ',' + f1(c.top + (c.cy - c.top) * 0.35) + ')">' + softWatch(Math.max(26, c.w * 0.4)) + '</g>';
    }],
    ['Un ojo enorme en el cielo', 'El ojo que todo lo ve aparece una y otra vez en los carteles psicodélicos.', 'cielo', function (e) {
      var w = Math.min(e.W * 0.8, 640), h = w * 247 / 300;
      return '<image href="img/ojo.webp" x="' + f1(e.W / 2 - w / 2) + '" y="' + f1(e.H * 0.3 - h / 2) + '" width="' + f1(w) + '" height="' + f1(h) + '" opacity=".32"/>';
    }],
    ['Las setas crecen', '«Un lado te hará crecer y el otro menguar», dice la oruga (Carroll, 1865).', 'clase', null],
    ['Las setas bailan', 'Las setas que bailan son un motivo recurrente de la animación de los años 40 en adelante.', 'suelo', function (e, r) {
      var s = '', C = [0, 40, 270, 200, 20, 140];
      for (var i = 0; i < 6; i++) s += '<g transform="translate(' + f1(e.W * (0.08 + i * 0.165) + 10 * r()) + ',' + f1(e.ground + 9) + ')"><g class="cs-dance" style="animation-delay:' + (-i * 0.35) + 's">' + tiny(C[i]) + '</g></g>';
      return s;
    }],
    ['El hombre-seta de Tassili', 'Pintura rupestre del Sáhara (Argelia) de miles de años; que represente setas es una interpretación discutida.', 'cielo', function (e) {
      return '<g transform="translate(' + f1(e.W * 0.12) + ',' + f1(e.H * 0.6) + ')" opacity=".5">' + tassili(Math.min(140, e.H * 0.2)) + '</g>';
    }],
    ['Una puerta diminuta', 'Alicia encuentra una puerta demasiado pequeña para pasar (Carroll, 1865).', 'suelo', function (e) {
      var c = e.caps[e.caps.length - 1], h = Math.max(20, c.sw * 2.2), w = h * 1.3, hh = h * 0.98;
      return '<image href="img/puerta.webp" x="' + f1(c.x - w * 0.42) + '" y="' + f1(c.y + 2 - hh) + '" width="' + f1(w) + '" height="' + f1(hh) + '"/>';
    }],
    ['Una constelación con forma de seta', 'Ver figuras en todas partes (pareidolia) se intensifica, según muchos relatos.', 'cielo', function (e) {
      var cx = e.W * 0.74, cy = e.H * 0.47, k = Math.min(1.2, e.W / 500), P = [[-40, 0], [-34, -22], [-18, -36], [0, -40], [18, -36], [34, -22], [40, 0], [8, 0], [8, 34], [-8, 34], [-8, 0]];
      var pts = P.map(function (p) { return f1(cx + p[0] * k) + ',' + f1(cy + p[1] * k); });
      return '<polyline points="' + pts.join(' ') + ' ' + pts[0] + '" fill="none" stroke="#e7d9f5" stroke-width="1" opacity=".45"/>' +
        pts.map(function (p, i) { var q = p.split(','); return '<circle class="cs-twinkle" style="animation-delay:' + (-i * 0.7) + 's" cx="' + q[0] + '" cy="' + q[1] + '" r="2.4" fill="#fff4df"/>'; }).join('');
    }],
    ['La gravedad se rinde', 'Para la hora, el bosque ya no se reconoce: las setas se van flotando.', 'cielo', function (e, r) {
      var s = '', C = [0, 90, 180, 270, 45, 135];
      for (var i = 0; i < 12; i++) s += '<g transform="translate(' + f1(e.W * (0.04 + 0.92 * r())) + ',0)"><g class="cs-rise" style="--h:' + f1(e.H + 120) + 'px;animation-duration:' + f1(28 + 30 * r()) + 's;animation-delay:' + f1(-60 * r()) + 's"><g class="cs-spin2">' + floater(C[i % 6], 8 + 16 * r()) + '</g></g></g>';
      return s;
    }]
  ];

  function gnome() { return '<image href="img/gnomo-pie.webp" x="-24" y="-100" width="47.8" height="100"/>'; }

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
