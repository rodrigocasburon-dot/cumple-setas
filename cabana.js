/* La cabaña amarilla donde será el cumpleaños: puerta cerrada, dos ventanas y macetas colgando.
   Tocar una ventana abre la vista de dentro: las trufas preparadas en cuatro dosis.
   Cabana.scene(e) devuelve el SVG (colina + cabaña) y Cabana.botones() coloca las ventanas tocables. */
(function () {
  'use strict';
  var $ = function (id) { return document.getElementById(id); };
  var wins = [], house = '', opener = null, cuando = '';
  var f1 = function (v) { return Math.round(v * 10) / 10; };

  // Cabaña en unidades propias: base en (0,0), 100 de ancho y unos 100 de alto
  function cabin() {
    var s = '<rect x="18" y="-96" width="11" height="22" fill="#7a3a33"/>';
    for (var i = 0; i < 3; i++) s += '<circle class="cs-smoke" style="animation-delay:' + (-i * 2) + 's" cx="23" cy="-100" r="4" fill="#e7e2d6" opacity=".7"/>';
    s += '<rect x="-44" y="-54" width="88" height="54" fill="#f2c230"/>';
    for (var y = -46; y < 0; y += 8) s += '<path d="M-44,' + y + 'H44" stroke="#d9a520" stroke-width="1.2"/>';
    s += '<path d="M-56,-50L0,-94L56,-50Z" fill="#b5483f"/><path d="M-56,-50L0,-94L56,-50L50,-50L0,-88L-50,-50Z" fill="#8c3530"/>' +
      // puerta cerrada con su pomo y un candado de broma
      '<rect x="-9" y="-36" width="18" height="36" rx="2" fill="#7a4a2a" stroke="#4a2c1a" stroke-width="1.5"/><path d="M-9,-24H9M-9,-12H9" stroke="#5f3a22" stroke-width="1"/>' +
      '<circle cx="5" cy="-17" r="1.6" fill="#f2b632"/><rect x="-3" y="-22" width="6" height="5" rx="1" fill="#c9c2b0"/><path d="M-2,-22v-2a2,2 0 0 1 4,0v2" stroke="#c9c2b0" stroke-width="1.2" fill="none"/>';
    [-27, 27].forEach(function (x) {
      s += '<rect x="' + (x - 10) + '" y="-42" width="20" height="18" fill="#fff4df"/><rect x="' + (x - 8) + '" y="-40" width="16" height="14" fill="#ffd97a"/>' +
        '<path d="M' + x + ',-40V-26M' + (x - 8) + ',-33H' + (x + 8) + '" stroke="#fff4df" stroke-width="1.6"/>' +
        '<path d="M' + (x - 8) + ',-40Q' + (x - 4) + ',-33 ' + (x - 8) + ',-26Z M' + (x + 8) + ',-40Q' + (x + 4) + ',-33 ' + (x + 8) + ',-26Z" fill="#ee4433" opacity=".8"/>' +
        '<rect x="' + (x - 11) + '" y="-25" width="22" height="3" fill="#fff4df"/>';
    });
    // macetas colgando del alero
    [-50, 50].forEach(function (x, i) {
      s += '<g class="cb-pot" style="animation-delay:' + (-i * 1.6) + 's"><path d="M' + (x - 3) + ',-48L' + x + ',-36L' + (x + 3) + ',-48" stroke="#4a2c1a" stroke-width=".9" fill="none"/>' +
        '<path d="M' + (x - 6) + ',-37H' + (x + 6) + 'L' + (x + 4) + ',-29H' + (x - 4) + 'Z" fill="#c8743a"/>' +
        '<path d="M' + (x - 5) + ',-37Q' + (x - 9) + ',-30 ' + (x - 8) + ',-24M' + (x + 5) + ',-37Q' + (x + 9) + ',-31 ' + (x + 7) + ',-26" stroke="#3c6e47" stroke-width="1.6" fill="none"/>' +
        '<circle cx="' + (x - 3) + '" cy="-40" r="2.6" fill="#ee4433"/><circle cx="' + (x + 2) + '" cy="-41" r="2.6" fill="#f08a5d"/><circle cx="' + (x + 5) + '" cy="-38.5" r="2.2" fill="#b58cff"/></g>';
    });
    return s;
  }

  // Trufa: grumo irregular color avellana
  function truffle(x, y, r, rnd) {
    var n = 8, d = '', pts = [];
    for (var i = 0; i < n; i++) { var a = i / n * Math.PI * 2, q = r * (0.75 + 0.4 * rnd()); pts.push([x + Math.cos(a) * q, y + Math.sin(a) * q * 0.78]); }
    pts.forEach(function (p, i) { var nx = pts[(i + 1) % n], m = [(p[0] + nx[0]) / 2, (p[1] + nx[1]) / 2]; d += (i ? 'Q' : 'M' + f1((pts[n - 1][0] + p[0]) / 2) + ',' + f1((pts[n - 1][1] + p[1]) / 2) + 'Q') + f1(p[0]) + ',' + f1(p[1]) + ' ' + f1(m[0]) + ',' + f1(m[1]); });
    var c = ['#c9a26b', '#b48c58', '#a07a48', '#d4b27f'][Math.floor(rnd() * 4)];
    return '<path d="' + d + 'Z" fill="' + c + '" stroke="#6b4f2c" stroke-width="1"/><circle cx="' + f1(x - r * .3) + '" cy="' + f1(y - r * .25) + '" r="' + f1(r * .18) + '" fill="#e8cfa0" opacity=".7"/>';
  }
  function interior() {
    var seed = 7, rnd = function () { seed = seed * 16807 % 2147483647; return seed / 2147483647; };
    var s = '<defs><clipPath id="vw"><rect x="30" y="30" width="300" height="220" rx="4"/></clipPath><radialGradient id="lamp" cx="50%" cy="20%" r="70%"><stop offset="0" stop-color="#ffe9b0"/><stop offset="1" stop-color="#d9a35a"/></radialGradient></defs>' +
      '<rect width="360" height="280" rx="14" fill="#7a4a2a"/><g clip-path="url(#vw)"><rect x="30" y="30" width="300" height="220" fill="url(#lamp)"/>' +
      '<path d="M30,120H330" stroke="#c48a4a" stroke-width="2"/>' +
      '<path d="M180,30V52" stroke="#4a2c1a" stroke-width="2"/><path d="M164,62Q180,44 196,62Z" fill="#ee4433"/><circle cx="180" cy="66" r="5" fill="#fff4df" opacity=".9"/>' +
      '<rect x="244" y="74" width="54" height="40" rx="3" fill="#4aa3d8" opacity=".55" stroke="#7a4a2a" stroke-width="3"/><path d="M252,104q10,-16 20,-4q8,-10 18,6" stroke="#3c6e47" stroke-width="3" fill="none"/>' +
      '<path d="M44,170H316L300,190H60Z" fill="#9a6b3f"/><rect x="58" y="190" width="244" height="64" fill="#8a5d34"/><path d="M58,190H302" stroke="#6b4626" stroke-width="3"/>';
    [80, 140, 200, 260].forEach(function (x, k) {
      s += '<ellipse cx="' + x + '" cy="182" rx="29" ry="10" fill="#fff4df" stroke="#d9c8a8" stroke-width="1.5"/>';
      [[-13, 180], [0, 182], [13, 180], [-7, 170], [7, 170], [0, 160]].forEach(function (p) { s += truffle(x + p[0] + (rnd() - .5) * 3, p[1] + (rnd() - .5) * 2, 8 + rnd() * 2, rnd); });
      s += '<rect x="' + (x - 7) + '" y="194" width="14" height="13" rx="2" fill="#fff4df"/><text x="' + x + '" y="204.5" text-anchor="middle" font-size="11" font-weight="600" fill="#7a4a2a" font-family="Figtree,system-ui,sans-serif">' + (k + 1) + '</text>';
    });
    s += '</g><path d="M180,30V250M30,128H330" stroke="#7a4a2a" stroke-width="8"/>' +
      '<path d="M30,30Q78,90 52,250H30Z" fill="#ee4433" opacity=".88"/><path d="M330,30Q282,90 308,250H330Z" fill="#ee4433" opacity=".88"/>' +
      '<path d="M60,40L120,40L70,120Z" fill="#fff" opacity=".12"/><rect x="18" y="248" width="324" height="14" rx="4" fill="#fff4df"/>';
    return s;
  }

  function open() {
    var v = $('ventana');
    opener = document.activeElement;
    v.hidden = false;
    $('v-close').focus();
  }
  function close() {
    var v = $('ventana');
    if (v.hidden) return;
    v.hidden = true;
    if (opener && opener.focus) opener.focus({ preventScroll: true });
  }

  window.Cabana = {
    // e = { W, H, ground, caps: [{ x, w, top }] }: busca sitio sobre las setas bajas de la izquierda
    scene: function (e) {
      var k = Math.max(0.75, Math.min(1.35, e.W / 420)), half = 58 * k;
      var x = e.caps.length > 2 ? (e.caps[0].x + e.caps[1].x) / 2 + 8 : e.W * 0.3;
      x = Math.max(half + 6, Math.min(e.W - half - 6, x));
      var base = e.ground - 40;
      e.caps.forEach(function (c) { if (Math.abs(c.x - x) < half + c.w / 2) base = Math.min(base, c.top - 6); });
      if (base - 100 * k < 6) { k = Math.max(0.5, (base - 6) / 100); half = 58 * k; }
      wins = [-27, 27].map(function (wx) { return { x: x + (wx - 13) * k, y: base + (-45) * k, w: 26 * k, h: 24 * k }; });
      var R = half * 1.9;
      return '<path d="M' + f1(x - R * 1.6) + ',' + f1(e.ground + 8) + 'C' + f1(x - R) + ',' + f1(base + 4) + ' ' + f1(x - half) + ',' + f1(base) + ' ' + f1(x) + ',' + f1(base) +
        'C' + f1(x + half) + ',' + f1(base) + ' ' + f1(x + R) + ',' + f1(base + 4) + ' ' + f1(x + R * 1.6) + ',' + f1(e.ground + 8) + 'Z" fill="var(--near)"/>' +
        '<ellipse cx="' + f1(x) + '" cy="' + f1(base - 40 * k) + '" rx="' + f1(80 * k) + '" ry="' + f1(60 * k) + '" fill="#ffd97a" opacity=".12"/>' +
        (house = '<g transform="translate(' + f1(x) + ',' + f1(base) + ') scale(' + f1(k * 100) / 100 + ')">' + cabin() + '</g>', '');
    },
    botones: function () {
      var box = $('cabana');
      if (!box) return;
      // La cabaña va en su propio SVG, fuera de los filtros de color del bosque: siempre amarilla.
      box.innerHTML = '<svg aria-hidden="true" width="100%" height="100%">' + house + '</svg>';
      wins.forEach(function (r, i) {
        var b = document.createElement('button'), pad = Math.max(0, (44 - r.w) / 2), padY = Math.max(0, (44 - r.h) / 2);
        b.type = 'button';
        b.setAttribute('aria-label', 'Asomarse a la ventana ' + (i ? 'derecha' : 'izquierda') + ' de la cabaña');
        b.style.cssText = 'left:' + f1(r.x - pad) + 'px;top:' + f1(r.y - padY) + 'px;width:' + f1(r.w + 2 * pad) + 'px;height:' + f1(r.h + 2 * padY) + 'px';
        b.addEventListener('click', open);
        box.appendChild(b);
      });
    },
    fecha: function (t) { cuando = t; var c = $('v-when'); if (c) c.textContent = 'La puerta se abre ' + t + '.'; }
  };

  var css = document.createElement('style');
  css.textContent = '#cabana{position:absolute;inset:0;pointer-events:none}#cabana svg{position:absolute;inset:0;overflow:visible}#cabana button{pointer-events:auto;position:absolute;z-index:2;border:0;padding:0;background:none;border-radius:8px;cursor:zoom-in;-webkit-tap-highlight-color:transparent}' +
    '#cabana button:focus-visible{outline:3px solid var(--mint);outline-offset:-2px}' +
    '.cb-pot{animation:cb-pot 4s ease-in-out infinite alternate;transform-box:fill-box;transform-origin:50% 0}@keyframes cb-pot{from{transform:rotate(-5deg)}to{transform:rotate(5deg)}}' +
    '#ventana{position:fixed;inset:0;z-index:6;display:grid;place-items:center;padding:16px;background:#04141cd9}' +
    '#ventana .box{width:min(460px,100%);text-align:center}#ventana svg{width:100%;height:auto;display:block}' +
    '#ventana h2{margin:14px 0 4px;font:400 26px/1.1 Caprasimo,Georgia,serif}#ventana p{margin:0 0 14px;color:var(--soft)}' +
    '#v-close{min-height:46px;padding:0 22px;border:0;border-radius:23px;background:#c8281c;color:#fff;font:600 17px Figtree,system-ui,sans-serif;cursor:pointer}' +
    '#v-close:focus-visible{outline:3px solid var(--mint);outline-offset:2px}' +
    '@media(prefers-reduced-motion:reduce){.cb-pot{animation:none}}';
  document.head.appendChild(css);

  var v = document.createElement('div');
  v.id = 'ventana'; v.hidden = true;
  v.setAttribute('role', 'dialog'); v.setAttribute('aria-modal', 'true'); v.setAttribute('aria-labelledby', 'v-title');
  v.innerHTML = '<div class="box"><svg viewBox="0 0 360 280" role="img" aria-label="Por la ventana se ve una mesa con cuatro platos de trufas, numerados del 1 al 4">' + interior() + '</svg>' +
    '<h2 id="v-title">Cuatro dosis, una para cada uno</h2><p id="v-when"></p><button id="v-close" type="button">Volver al bosque</button></div>';
  document.body.appendChild(v);
  if (cuando) window.Cabana.fecha(cuando);
  $('v-close').addEventListener('click', close);
  v.addEventListener('click', function (ev) { if (ev.target === v) close(); });
  addEventListener('keydown', function (ev) { if (ev.key === 'Escape') close(); });
})();
