/* Ranking en Supabase, registro de partidas y mensaje del líder.
   - Cada persona escribe su nombre la primera vez (se recuerda en su navegador y se puede cambiar).
   - Periodo de prueba hasta el domingo 6/12 00:00 (Madrid); torneo hasta el lunes 7/12 22:00. En el torneo
     solo cuentan las marcas apuntadas desde su inicio; la fecha la pone el servidor.
   - Al acabar cada partida se envía una fila a «partidas» (seguimiento), sin esperar ni bloquear el juego.
   - Quien va primero puede dejar un mensaje; el servidor comprueba que de verdad va primero.
   Las tablas y sus permisos están en supabase.sql y supabase-v2.sql. Todo el texto ajeno se pinta con
   textContent, nunca como HTML. */
(function () {
  'use strict';
  // Datos públicos del proyecto: la URL y la clave «publishable». Nunca la «secret» ni la «service_role».
  var URL = 'https://ourrzpiwzglrfokwghyx.supabase.co';
  var KEY = 'sb_publishable_VtQK8oCFJHE9ny2K_Wjyhw_b3DXlKS4';
  var INI = Date.parse('2026-12-05T23:00:00Z'), FIN = Date.parse('2026-12-07T21:00:00Z');
  var QUIEN = 'setas.quien', ENVIADO = 'setas.enviado.v5', PEND = 'setas.pendiente.v5', TOP = 10;
  window.TORNEO = { ini: INI, fin: FIN };

  var $ = function (id) { return document.getElementById(id); };
  var on = !!(URL && KEY && window.fetch);
  var quien = null, pendiente = null, partidaPend = null, ultimo = null, falloEnvio = false, lider = null;

  function periodo() { var t = Date.now(); return t < INI ? 'prueba' : t < FIN ? 'torneo' : 'fin'; }
  // Nombre: sin caracteres de control, espacios seguidos reducidos y recortado; de 1 a 20 caracteres
  function limpio(t) { return String(t == null ? '' : t).replace(/[\u0000-\u001f\u007f-\u009f]/g, '').replace(/\s+/g, ' ').trim(); }
  function largo(t) { return Array.from(t).length; }
  function nombreOk(t) { return largo(t) >= 1 && largo(t) <= 20; }
  try { quien = limpio(localStorage.getItem(QUIEN)); } catch (e) { /* sin almacenamiento */ }
  if (!quien || !nombreOk(quien)) quien = null;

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
      if (!r.ok) { var e = new Error('HTTP ' + r.status); e.status = r.status; throw e; }
      return r.status === 204 || r.status === 201 ? null : r.json();
    }, function (e) { clearTimeout(t); throw e; });
  }
  function enviar(tabla, fila) {
    return pedir(tabla, { method: 'POST', headers: cabeceras({ Prefer: 'return=minimal' }), body: JSON.stringify(fila) });
  }
  // Filtro del periodo: en prueba, lo anterior al torneo; en el torneo y después, solo lo del torneo
  function filtro() {
    var a = new Date(INI).toISOString(), b = new Date(FIN).toISOString();
    return periodo() === 'prueba' ? '&creado=lt.' + a : '&and=(creado.gte.' + a + ',creado.lt.' + b + ')';
  }
  // Mejor marca de cada nombre; empate: quien la consiguió antes (la misma regla que lider_actual() en el servidor)
  function leer() {
    return pedir('puntuaciones?select=nombre,puntos,creado&order=puntos.desc,creado.asc&limit=2000' + filtro(), { headers: cabeceras({}) }).then(function (filas) {
      var visto = {}, lista = [];
      (filas || []).forEach(function (f) { if (f && typeof f.nombre === 'string' && !visto[f.nombre]) { visto[f.nombre] = 1; lista.push({ nombre: f.nombre, puntos: f.puntos | 0 }); } });
      return lista;
    });
  }
  function leerMensaje() {
    var desde = periodo() === 'prueba' ? '' : '&creado=gte.' + new Date(INI).toISOString();
    return pedir('mensajes_lider?select=nombre,texto&order=creado.desc&limit=1' + desde, { headers: cabeceras({}) })
      .then(function (f) { return f && f[0] ? f[0] : null; }, function () { return null; });
  }

  // Marcas por nombre y periodo: solo se envía si mejora la mejor ya enviada; sin red, se reintenta luego
  function clave(k) { return k + '.' + periodo() + '.' + quien; }
  function guardada(k, v) {
    try { if (v != null) localStorage.setItem(clave(k), String(v)); return parseInt(localStorage.getItem(clave(k)) || '0', 10) || 0; } catch (e) { return v || 0; }
  }
  function apuntar(p) {
    if (!quien || periodo() === 'fin') return Promise.resolve(0);
    p = Math.max(p || 0, guardada(PEND));
    if (!(p > 0) || p <= guardada(ENVIADO)) return Promise.resolve(0);
    guardada(PEND, p);
    return enviar('puntuaciones', { nombre: quien, puntos: Math.min(999, p) }).then(function () { guardada(ENVIADO, p); guardada(PEND, 0); return p; });
  }
  function partida(d) {
    var fila = { nombre: quien, puntos: Math.max(0, Math.min(999, d.puntos | 0)), duracion: Math.max(0, Math.min(7200, Math.round(d.duracion * 10) / 10)),
      modo: d.modo, causa: d.causa, bonificador: d.bonificador || null, version: String(d.version || 'local').slice(0, 20) };
    enviar('partidas', fila).catch(function () { /* el seguimiento nunca molesta al juego */ });
  }

  function fase() {
    var p = periodo();
    $('rk-fase').textContent = p === 'prueba' ? 'Prueba · el torneo empieza el domingo a las 00:00' : p === 'torneo' ? 'Torneo · hasta el lunes a las 22:00' : 'Torneo terminado';
    $('rk-fase').className = 'f-' + p;
  }
  function pintar(lista, aviso) {
    var ol = $('rk-list');
    ol.textContent = '';
    lider = lista[0] ? lista[0].nombre : null;
    var yo = -1;
    lista.forEach(function (f, i) { if (f.nombre === quien) yo = i; });
    lista.forEach(function (f, i) {
      if (i >= TOP && i !== yo) return;
      var li = document.createElement('li'), a = document.createElement('span'), b = document.createElement('span');
      a.textContent = (i + 1) + '. ' + (i === 0 ? '👑 ' : '') + f.nombre + (f.nombre === quien ? ' (tú)' : '');
      b.textContent = String(f.puntos);
      if (f.nombre === quien) li.className = 'yo';
      li.appendChild(a); li.appendChild(b); ol.appendChild(li);
    });
    if (!lista.length) { var v = document.createElement('li'); v.className = 'vacio'; v.textContent = 'Aún no hay marcas en este periodo.'; ol.appendChild(v); }
    $('rk-msg').textContent = aviso || '';
    $('rk-msgform').hidden = !(quien && lider === quien && periodo() !== 'fin');
  }
  function pintarMensaje(m) {
    var box = $('rk-lider');
    box.hidden = !m;
    if (!m) return;
    $('rk-lider-txt').textContent = '«' + m.texto + '»';
    $('rk-lider-de').textContent = 'Mensaje del líder · ' + m.nombre;
  }
  function cargar(aviso) {
    fase();
    $('rk-msg').textContent = 'Cargando el ranking…';
    leerMensaje().then(pintarMensaje);
    leer().then(function (l) { ultimo = l; if (window.metaJuego) window.metaJuego(); pintar(l, aviso || (falloEnvio ? 'Sin conexión: tu marca se apuntará en la próxima partida.' : '')); falloEnvio = false; }, function () {
      var m = falloEnvio ? 'Sin conexión: tu marca se apuntará en la próxima partida.' : 'Sin conexión: no se ha podido actualizar el ranking.';
      falloEnvio = false;
      if (ultimo) pintar(ultimo, m); else $('rk-msg').textContent = m;
    });
  }
  function elegirVisible(v) {
    $('rk-who').hidden = !v;
    $('rk-change').hidden = v || !quien;
    if (v) { $('rk-name').value = quien || ''; $('rk-err').textContent = ''; }
  }
  // d = { puntos, duracion, modo, causa, bonificador, version }
  function fin(puntos, d) {
    if (!on) return;
    if (d) { d.puntos = puntos; if (quien) partida(d); else partidaPend = d; }
    $('g-rank').hidden = false;
    $('rk-msgform').hidden = true;
    if (!quien) { pendiente = puntos; elegirVisible(true); cargar(); return; }
    elegirVisible(false);
    apuntar(puntos).then(function (p) { cargar(p ? 'Apuntado: ' + p + ' para ' + quien + '.' : ''); },
      function () { falloEnvio = true; cargar(); });
  }

  // Lo que hay que batir: la mejor marca del periodo y la tuya (null si aún no hay datos)
  function objetivos() {
    if (!ultimo) return null;
    var yo = null;
    if (quien) { yo = 0; ultimo.forEach(function (f) { if (f.nombre === quien && f.puntos > yo) yo = f.puntos; }); }
    var l = ultimo[0] || null;
    return { lider: l ? { nombre: l.nombre, puntos: l.puntos, tu: l.nombre === quien } : null, yo: yo };
  }
  function precargar(cb) {
    if (!on) return;
    leer().then(function (l) { ultimo = l; if (cb) cb(); }, function () { /* sin red: se queda lo último */ });
  }
  window.Ranking = { fin: fin, activo: on, periodo: periodo, objetivos: objetivos, precargar: precargar };
  if (!on) return;
  $('rk-who').addEventListener('submit', function (ev) {
    ev.preventDefault();
    var n = limpio($('rk-name').value);
    if (!nombreOk(n)) { $('rk-err').textContent = 'Escribe un nombre de 1 a 20 caracteres.'; return; }
    quien = n;
    try { localStorage.setItem(QUIEN, n); } catch (e) { /* se pedirá otra vez */ }
    if (partidaPend) { partida(partidaPend); partidaPend = null; }
    var p = pendiente; pendiente = null;
    fin(p || 0);
  });
  $('rk-change').addEventListener('click', function () { pendiente = null; elegirVisible(true); $('rk-name').focus(); });
  $('rk-msgform').addEventListener('submit', function (ev) {
    ev.preventDefault();
    var t = limpio($('rk-txt').value);
    if (!largo(t) || largo(t) > 80) { $('rk-msg').textContent = 'El mensaje debe tener de 1 a 80 caracteres.'; return; }
    $('rk-msg').textContent = 'Publicando…';
    enviar('mensajes_lider', { nombre: quien, texto: t }).then(function () {
      $('rk-txt').value = ''; cargar('Mensaje publicado.');
    }, function (e) {
      cargar(e && (e.status === 401 || e.status === 403) ? 'Solo puede escribir quien va primero ahora mismo.' : 'No se ha podido publicar el mensaje.');
    });
  });
})();
