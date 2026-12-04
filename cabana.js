/* La cabaña amarilla donde será el cumpleaños: puerta cerrada, dos ventanas y macetas colgando.
   Tocar una ventana abre la vista de dentro: las trufas preparadas en cuatro dosis.
   Cabana.scene(e) devuelve el SVG (colina + cabaña) y Cabana.botones() coloca las ventanas tocables. */
(function () {
  'use strict';
  var $ = function (id) { return document.getElementById(id); };
  var wins = [], house = '', opener = null, cuando = '';
  var f1 = function (v) { return Math.round(v * 10) / 10; };

  // Cabaña en unidades propias: base en (0,0), 100 de ancho y unos 100 de alto
  // Cabaña dibujada a mano (img/cabana.webp, 1368×914 en el original): 124 unidades de ancho, pies en (0,0).
  // Las ventanas, medidas sobre el dibujo, quedan en x −43,7…−20,6 y 20,5…43,6; y −41,5…−17,5.
  var VENT = [-43.7, 20.5], VY = -41.5, VW = 23.1, VH = 24;
  function cabin() {
    var s = '';
    for (var i = 0; i < 3; i++) s += '<circle class="cs-smoke" style="animation-delay:' + (-i * 2) + 's" cx="36" cy="-86" r="4" fill="#e7e2d6" opacity=".7"/>';
    return s + '<image href="img/cabana.webp" x="-62" y="-82.8" width="124" height="82.8"/>';
  }



  // Interior dibujado a mano (img/interior.webp, 4:3) con los números 1-4 delante de cada plato
  function interior() {
    var s = '<image href="img/interior.webp" width="360" height="270"/>';
    [90, 146.7, 213.8, 269.2].forEach(function (x, k) {
      s += '<rect x="' + (x - 8) + '" y="193" width="16" height="15" rx="3" fill="#fff4df" stroke="#4a2c1a" stroke-width="1.5"/>' +
        '<text x="' + x + '" y="204.5" text-anchor="middle" font-size="12" font-weight="600" fill="#4a2c1a" font-family="Figtree,system-ui,sans-serif">' + (k + 1) + '</text>';
    });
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
      var k = Math.max(0.75, Math.min(1.35, e.W / 420)), half = 62 * k;
      var x = e.caps.length > 2 ? (e.caps[0].x + e.caps[1].x) / 2 + 8 : e.W * 0.3;
      x = Math.max(half + 6, Math.min(e.W - half - 6, x));
      var base = e.ground - 40;
      e.caps.forEach(function (c) { if (Math.abs(c.x - x) < half + c.w / 2) base = Math.min(base, c.top - 6); });
      if (base - 100 * k < 6) { k = Math.max(0.5, (base - 6) / 100); half = 62 * k; }
      wins = VENT.map(function (wx) { return { x: x + wx * k, y: base + VY * k, w: VW * k, h: VH * k }; });
      var R = half * 1.9;
      // Loma dibujada a mano (img/loma.webp, 900×145): la meseta queda a un 11 % de su alto, bajo la cabaña
      var lh = (e.ground + 8 - base) / 0.89;
      return '<image class="bosque" href="img/loma.webp" x="' + f1(x - R * 1.6) + '" y="' + f1(base - lh * 0.11) + '" width="' + f1(R * 3.2) + '" height="' + f1(lh) + '" preserveAspectRatio="none"/>' +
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
  v.innerHTML = '<div class="box"><svg viewBox="0 0 360 270" role="img" aria-label="Por la ventana se ve una mesa con cuatro platos de trufas, numerados del 1 al 4">' + interior() + '</svg>' +
    '<h2 id="v-title">Cuatro dosis, una para cada uno</h2><p id="v-when"></p><button id="v-close" type="button">Volver al bosque</button></div>';
  document.body.appendChild(v);
  if (cuando) window.Cabana.fecha(cuando);
  $('v-close').addEventListener('click', close);
  v.addEventListener('click', function (ev) { if (ev.target === v) close(); });
  addEventListener('keydown', function (ev) { if (ev.key === 'Escape') close(); });
})();
