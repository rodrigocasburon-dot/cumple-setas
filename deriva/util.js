/* Utilidades compartidas: espacio de nombres global PV, matemáticas y RNG con semilla. */
(function () {
  'use strict';
  var PV = window.PV = window.PV || {};

  PV.TAU = Math.PI * 2;
  PV.clamp = function (x, a, b) { return x < a ? a : x > b ? b : x; };
  PV.lerp = function (a, b, t) { return a + (b - a) * t; };
  PV.smoothstep = function (t) { t = PV.clamp(t, 0, 1); return t * t * (3 - 2 * t); };
  // Suavizado exponencial independiente del framerate (tau en segundos).
  PV.damp = function (cur, target, tau, dt) {
    return tau <= 0 ? target : cur + (target - cur) * (1 - Math.exp(-dt / tau));
  };

  // mulberry32: RNG rápido y reproducible.
  PV.rng = function (seed) {
    var a = seed >>> 0;
    return function () {
      a = (a + 0x6D2B79F5) | 0;
      var t = Math.imul(a ^ (a >>> 15), 1 | a);
      t = (t + Math.imul(t ^ (t >>> 7), 61 | t)) ^ t;
      return ((t ^ (t >>> 14)) >>> 0) / 4294967296;
    };
  };
  PV.randSeed = function () { return (Math.random() * 4294967296) >>> 0; };
  PV.pick = function (rng, arr) { return arr[Math.floor(rng() * arr.length)]; };
  PV.range = function (rng, a, b) { return a + (b - a) * rng(); };
  PV.sign = function (rng) { return rng() < 0.5 ? -1 : 1; };

  var params = new URLSearchParams(location.search);
  PV.params = params;
  PV.LITE = params.get('lite') === '1';
})();
