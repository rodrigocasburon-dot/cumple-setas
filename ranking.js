/* Ranking de los cuatro, guardado en Supabase. Cada uno elige su nombre una vez (se recuerda en
   su navegador) y, al acabar una partida, si mejora su marca, se apunta. La tabla y sus permisos
   están en supabase.sql. Sin URL ni clave, el ranking no aparece y el juego sigue igual. */
(function () {
  'use strict';
  // Datos públicos del proyecto (Supabase > Project Settings > API): la URL y la clave
  // «publishable» o «anon». Nunca la «secret» ni la «service_role».
  var URL = 'https://ourrzpiwzglrfokwghyx.supabase.co';
  var KEY = 'sb_publishable_VtQK8oCFJHE9ny2K_Wjyhw_b3DXlKS4';
  var NOMBRES = ['Dani', 'Kerry', 'Mikel', 'Rodrigo'];
  var QUIEN = 'setas.quien', ENVIADO = 'setas.enviado.v4', PEND = 'setas.pendiente.v4';

  var $ = function (id) { return document.getElementById(id); };
  var on = !!(URL && KEY && window.fetch);
  var quien = null, pendiente = 0, ultimo = null, falloEnvio = false;
  try { quien = localStorage.getItem(QUIEN); } catch (e) { /* sin almacenamiento */ }
  if (NOMBRES.indexOf(quien) < 0) quien = null;

  function cabeceras(extra) {
    var h = { apikey: KEY, 'Content-Type': 'application/json' };
    if (/^eyJ/.test(KEY)) h.Authorization = 'Bearer ' + KEY;   // clave «anon» antigua (JWT)
    for (var k in extra) h[k] = extra[k];
    return h;
  }
  function pedir(ruta, op) {
    var ctl = window.AbortController ? new AbortController() : null, t = setTimeout(function () { if (ctl) ctl.abort(); }, 8000);
    op = op || {}; if (ctl) op.signal = ctl.signal;
    return fetch(URL.replace(/\/$/, '') + '/rest/v1/' + ruta, op).then(function (r) {
      clearTimeout(t);
      if (!r.ok) throw new Error('HTTP ' + r.status);
      return r.status === 204 || r.status === 201 ? null : r.json();
    }, function (e) { clearTimeout(t); throw e; });
  }
  function leer() {
    return pedir('puntuaciones?select=nombre,puntos&order=puntos.desc&limit=400', { headers: cabeceras({}) }).then(function (filas) {
      var mejor = {};
      NOMBRES.forEach(function (n) { mejor[n] = 0; });
      (filas || []).forEach(function (f) { if (f && mejor.hasOwnProperty(f.nombre) && f.puntos > mejor[f.nombre]) mejor[f.nombre] = f.puntos; });
      return mejor;
    });
  }
  function enviado() { try { return parseInt(localStorage.getItem(ENVIADO + '.' + quien) || '0', 10) || 0; } catch (e) { return 0; } }
  // Si no hay conexión, la mejor marca sin enviar se guarda y se reintenta en la siguiente partida
  function guardada(k, v) {
    try { if (v != null) localStorage.setItem(k + '.' + quien, String(v)); return parseInt(localStorage.getItem(k + '.' + quien) || '0', 10) || 0; } catch (e) { return v || 0; }
  }
  function apuntar(p) {
    if (!quien) return Promise.resolve(0);
    p = Math.max(p || 0, guardada(PEND));
    if (!(p > 0) || p <= enviado()) return Promise.resolve(0);
    guardada(PEND, p);
    return pedir('puntuaciones', { method: 'POST', headers: cabeceras({ Prefer: 'return=minimal' }), body: JSON.stringify({ nombre: quien, puntos: p }) })
      .then(function () { guardada(ENVIADO, p); guardada(PEND, 0); return p; });
  }

  function pintar(mejor, aviso) {
    var ol = $('rk-list');
    ol.textContent = '';
    NOMBRES.slice().sort(function (a, b) { return mejor[b] - mejor[a] || NOMBRES.indexOf(a) - NOMBRES.indexOf(b); }).forEach(function (n, i) {
      var li = document.createElement('li'), a = document.createElement('span'), b = document.createElement('span');
      a.textContent = (mejor[n] && i === 0 ? '👑 ' : '') + n + (n === quien ? ' (tú)' : '');
      b.textContent = mejor[n] ? String(mejor[n]) : '—';
      if (n === quien) li.className = 'yo';
      li.appendChild(a); li.appendChild(b); ol.appendChild(li);
    });
    $('rk-msg').textContent = aviso || '';
  }
  function cargar(aviso) {
    $('rk-msg').textContent = 'Cargando el ranking…';
    leer().then(function (m) { ultimo = m; pintar(m, aviso || (falloEnvio ? 'Sin conexión: tu marca se apuntará en la próxima partida.' : '')); falloEnvio = false; }, function () {
      var m = falloEnvio ? 'Sin conexión: tu marca se apuntará en la próxima partida.' : 'Sin conexión: no se ha podido actualizar el ranking.';
      falloEnvio = false;
      if (ultimo) pintar(ultimo, m); else $('rk-msg').textContent = m;
    });
  }
  function elegirVisible(v) {
    $('rk-who').hidden = !v;
    $('rk-change').hidden = v || !quien;
  }
  function fin(puntos) {
    if (!on) return;
    $('g-rank').hidden = false;
    if (!quien) { pendiente = puntos; elegirVisible(true); cargar(); return; }
    elegirVisible(false);
    apuntar(puntos).then(function (p) { cargar(p ? 'Apuntado: ' + p + ' para ' + quien + '.' : ''); },
      function () { falloEnvio = true; cargar(); });
  }

  window.Ranking = { fin: fin, activo: on };
  if (!on) return;
  var box = $('rk-names');
  NOMBRES.forEach(function (n) {
    var b = document.createElement('button');
    b.type = 'button'; b.className = 'alt'; b.textContent = n;
    b.addEventListener('click', function () {
      quien = n;
      try { localStorage.setItem(QUIEN, n); } catch (e) { /* se pedirá otra vez */ }
      var p = pendiente; pendiente = 0;
      fin(p);
    });
    box.appendChild(b);
  });
  $('rk-change').addEventListener('click', function () { pendiente = 0; elegirVisible(true); });
})();
