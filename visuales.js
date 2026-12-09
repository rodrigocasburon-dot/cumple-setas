/* Reproduce los visuales de Deriva sin su interfaz: escena, símbolos y pulso interno.
   Los módulos de deriva/ son copia literal del artefacto Deriva; este archivo sustituye a su main.js. */
(function () {
  'use strict';
  var PV = window.PV;
  if (!PV || !PV.Renderer || !PV.Director || !PV.SymbolLayer || !PV.AudioEngine) return;
  var $ = function (id) { return document.getElementById(id); };
  var mq = function (q) { return !!(window.matchMedia && window.matchMedia(q).matches); };
  var RD_PRESETS = [[0.0545, 0.062], [0.0367, 0.0649], [0.029, 0.057], [0.046, 0.063], [0.039, 0.058], [0.03, 0.055]];
  var BASE_SPEED = 0.45, BEAT = 0.4, BPM = 50;

  window.startVisuals = function () {
    window.startVisuals = function () {};
    var stage = $('stage'), glCanvas = $('gl'), LITE = PV.LITE;
    stage.hidden = false;
    var rng = PV.rng(PV.randSeed());

    var renderer = null;
    try { renderer = new PV.Renderer(glCanvas, LITE); }
    catch (e) { console.warn('WebGL no disponible:', e); stage.classList.add('nogl'); }

    var director = new PV.Director(rng), audio = new PV.AudioEngine();
    var symbols = new PV.SymbolLayer($('sym'), LITE ? null : $('symglow'), LITE, rng);
    symbols.setEnabled(true);
    director.setFamilies([true, true, true, true], true);

    var calm = mq('(prefers-reduced-motion: reduce)'), refuge = false;
    var S = { calmK: calm ? 1 : 0, refugeK: 0, sceneT: PV.range(rng, 0, 200), realT: 0, bright: 1, hue: 0, bassSat: 0, fadeT: 0,
      mx: 0, my: 0, tmx: 0, tmy: 0, warm: 0, fk: RD_PRESETS[0].slice(), target: RD_PRESETS[0].slice(), drop: 2, retarget: 45 };

    function seedRD() {
      if (!renderer || !renderer.rd) return;
      renderer.seedRD(rng);
      S.warm = 90;
      S.fk = PV.pick(rng, RD_PRESETS).slice();
      S.target = S.fk.slice();
      S.retarget = PV.range(rng, 35, 70);
    }
    director.onFamilyStart = function (n) { if (n === 3) seedRD(); };
    if (director.cur === 3) seedRD();

    function stepRD(dt, motion) {
      if (!renderer.rd) return;
      var active = director.w[3] > 0.0001 || director.next === 3;
      if (!active && S.warm <= 0) return;
      S.retarget -= dt;
      if (S.retarget <= 0) { S.target = PV.pick(rng, RD_PRESETS).slice(); S.retarget = PV.range(rng, 35, 70); }
      S.fk[0] = PV.damp(S.fk[0], S.target[0], 15, dt);
      S.fk[1] = PV.damp(S.fk[1], S.target[1], 15, dt);
      var drop = null;
      S.drop -= dt;
      if (S.drop <= 0) { drop = [rng(), rng(), PV.range(rng, 0.01, 0.025)]; S.drop = PV.range(rng, 1.5, 4); }
      var steps = S.warm > 0 ? (S.warm--, 32) : Math.round(PV.clamp(12 * motion, 1, 24));
      renderer.stepRD(steps, S.fk[0], S.fk[1], drop);
    }

    /* Resolución adaptativa: baja si el dispositivo no llega y sube poco a poco si le sobra. */
    var TOUCH = mq('(pointer: coarse)') && !mq('(pointer: fine)');
    var R = { res: 1, max: 1, min: 0.5, acc: 0, n: 0, good: 0, bad: 0, cool: 2, ceil: 99, target: 60, calib: 1, calibN: 0, wait: 0.6, gap: false };
    function computeMax() {
      var pix = LITE || TOUCH ? 1280 * 720 : 1920 * 1080 * 1.02;
      R.max = Math.min(window.devicePixelRatio || 1, Math.sqrt(pix / Math.max(1, innerWidth * innerHeight)));
      R.min = Math.min(R.max, LITE ? 0.35 : 0.5);
    }
    function applyRes() {
      var w = Math.max(2, Math.round(innerWidth * R.res)), h = Math.max(2, Math.round(innerHeight * R.res));
      if (glCanvas.width !== w || glCanvas.height !== h) { glCanvas.width = w; glCanvas.height = h; }
    }
    computeMax();
    R.res = R.min;
    applyRes();
    symbols.resize();
    window.addEventListener('resize', function () {
      computeMax();
      R.res = Math.min(R.res, R.max);
      applyRes();
      symbols.resize();
    });
    function perf(dt) {
      if (R.wait > 0) { R.wait -= dt; return; }
      if (R.calib > 0) {
        if (dt > 0.15) { R.calib = 1; R.calibN = 0; return; }
        R.calib -= dt; R.calibN++;
        if (R.calib <= 0) { R.target = PV.clamp(R.calibN, 24, 60); R.res = Math.min(R.max * 0.85, R.max); applyRes(); }
        return;
      }
      R.acc += dt; R.n++;
      if (dt > 0.15) R.gap = true;
      if (R.acc < 1.5) return;
      var fps = R.n / R.acc, gap = R.gap;
      R.acc = 0; R.n = 0; R.gap = false;
      if (document.hidden || gap) return;
      if (fps > R.target * 1.08) R.target = Math.min(60, fps);
      R.cool--;
      R.ceil = Math.min(R.max, R.ceil * 1.01);
      if (fps < R.target * 0.84 && R.res > R.min) {
        R.good = 0;
        if (++R.bad >= 2) { R.ceil = R.res * 0.98; R.res = Math.max(R.min, R.res * 0.85); R.bad = 0; R.cool = 6; applyRes(); }
      } else if (fps >= R.target * 0.95) {
        R.bad = 0;
        if (++R.good >= 5 && R.cool <= 0 && R.res < Math.min(R.max, R.ceil) - 0.01) {
          R.res = Math.min(R.max, R.ceil, R.res * 1.08); R.good = 0; applyRes();
        }
      } else { R.good = 0; R.bad = 0; }
    }

    if (renderer) {
      glCanvas.addEventListener('webglcontextlost', function (e) {
        e.preventDefault();
        renderer.lost = true;
        stage.classList.add('nogl');
      });
      glCanvas.addEventListener('webglcontextrestored', function () {
        try {
          renderer._init();
          renderer.lost = false;
          stage.classList.remove('nogl');
          if (director.w[3] > 0 || director.next === 3) seedRD();
        } catch (e) { console.warn(e); }
      });
    }

    /* Controles mínimos: aparecen al tocar o mover y se ocultan tras 3 s. */
    var bar = $('bar'), idle;
    function activity(ms) {
      stage.classList.remove('idle');
      clearTimeout(idle);
      idle = setTimeout(function () { if (!bar.contains(document.activeElement) || !document.activeElement.matches(':focus-visible')) stage.classList.add('idle'); }, ms);
    }
    ['pointermove', 'pointerdown', 'keydown'].forEach(function (ev) {
      window.addEventListener(ev, function () { activity(3000); lockScreen(); }, { passive: true });
    });
    window.addEventListener('pointermove', function (e) {
      if (e.pointerType !== 'mouse') return;
      S.tmx = e.clientX / innerWidth - 0.5;
      S.tmy = e.clientY / innerHeight - 0.5;
    });
    activity(6000);

    var wake = null;
    function lockScreen() {
      if (wake || !navigator.wakeLock || document.visibilityState !== 'visible') return;
      wake = true;
      navigator.wakeLock.request('screen').then(function (l) {
        wake = l;
        l.addEventListener('release', function () { wake = null; });
      }).catch(function () { /* opcional; no se reintenta */ });
    }
    document.addEventListener('visibilitychange', lockScreen);
    lockScreen();

    function toggle(btn, on) { btn.setAttribute('aria-pressed', on ? 'true' : 'false'); }
    toggle($('b-calm'), calm);
    $('b-calm').addEventListener('click', function () { calm = !calm; toggle(this, calm); });
    $('b-ref').addEventListener('click', function () { refuge = !refuge; toggle(this, refuge); });
    $('b-play').addEventListener('click', function () { if (window.openGame) window.openGame(); });
    var root = document.documentElement, reqFS = root.requestFullscreen || root.webkitRequestFullscreen;
    if (!reqFS || !(document.fullscreenEnabled || document.webkitFullscreenEnabled)) $('b-fs').hidden = true;
    $('b-fs').addEventListener('click', function () {
      var p;
      try {
        if (document.fullscreenElement || document.webkitFullscreenElement) p = (document.exitFullscreen || document.webkitExitFullscreen).call(document);
        else p = reqFS.call(root);
      } catch (e) { /* opcional */ }
      if (p && p.catch) p.catch(function () { /* opcional */ });
    });

    var ds = { time: 0, cur: 0, next: -1, prog: 0, vars: null, center: [0, 0], pal: null, audio: [0, 0, 0, 0] };
    var AE = { bass: 0, mid: 0, treble: 0, pulse: 0, energy: 0 };
    var last = performance.now();

    function frame(now) {
      requestAnimationFrame(frame);
      if (document.body.classList.contains('jugando')) { last = now; return; }   // con el juego abierto, en pausa
      var raw = (now - last) / 1000;
      last = now;
      if (!(raw > 0)) raw = 1 / 60;
      var dt = Math.min(raw, 0.1);
      S.realT += dt;
      perf(raw);

      S.calmK = PV.damp(S.calmK, calm ? 1 : 0, 1, dt);
      S.refugeK = PV.damp(S.refugeK, refuge ? 1 : 0, 3, dt);
      S.fadeT += dt;
      var mul = PV.lerp(1, 0.4, S.calmK), ref = PV.smoothstep(S.refugeK), fade = PV.smoothstep((S.fadeT - 0.3) / 4);
      var motion = BASE_SPEED * mul * (1 - 0.85 * ref);
      S.sceneT += dt * motion;

      audio.update(dt, S.realT, BPM);
      var A = audio.out;
      S.hue = PV.damp(S.hue, 0.04 * A.treble * mul, 1.2, dt);
      director.hueShift = S.hue;
      director.update(dt * mul, dt * mul, dt);
      S.mx = PV.damp(S.mx, S.tmx, 1.2, dt);
      S.my = PV.damp(S.my, S.tmy, 1.2, dt);

      var beat = A.pulse * BEAT * mul;
      AE.bass = A.bass; AE.mid = A.mid; AE.treble = A.treble; AE.energy = A.energy; AE.pulse = A.pulse * BEAT;
      S.bright = PV.damp(S.bright, (1 + 0.09 * beat + 0.06 * (A.bass - 0.4) * mul) * PV.lerp(1, 0.88, S.calmK), 0.25, dt);
      S.bassSat = PV.damp(S.bassSat, 0.12 * A.bass * mul, 0.4, dt);
      var sat = (1 + S.bassSat) * mul;

      if (renderer && !renderer.lost) {
        stepRD(dt, motion);
        ds.time = S.sceneT;
        ds.cur = director.cur;
        ds.next = director.next;
        ds.prog = PV.smoothstep(director.prog);
        ds.vars = director.vars;
        ds.center[0] = S.mx * 0.35 * (innerWidth / Math.max(1, innerHeight));
        ds.center[1] = -S.my * 0.35;
        ds.pal = director.pal;
        ds.audio[0] = A.bass * mul; ds.audio[1] = A.mid * mul; ds.audio[2] = A.treble * mul; ds.audio[3] = beat;
        ds.sat = sat;
        ds.bright = S.bright;
        ds.warp = 1 + 0.6 * A.mid * mul;
        ds.colorT = director.colorT;
        ds.contrast = 1;
        ds.flow = 1;
        ds.refuge = ref;
        ds.fade = fade;
        renderer.draw(ds);
      }
      symbols.mx = S.mx;
      symbols.my = S.my;
      symbols.globalA = fade * (1 - ref);
      symbols.update(dt, motion, AE, director, sat, mul);
      symbols.draw();
    }
    requestAnimationFrame(function (t) { last = t; stage.classList.add('on'); frame(t); });
    setTimeout(function () { document.querySelector('main').style.visibility = 'hidden'; }, 6000);
  };
})();
