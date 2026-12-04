/* Motor de audio.
   Modo 'system': captura el audio del sistema con getDisplayMedia (se descarta el vídeo)
                  y lo analiza con un AnalyserNode (FFT).
   Modo 'internal': pulso interno suave a 60 bpm.
   Todas las salidas se suavizan con inercia para que nada sea nervioso. */
(function () {
  'use strict';
  var PV = window.PV;

  function AudioEngine() {
    this.mode = 'internal';
    this.ctx = null;
    this.an = null;
    this.src = null;
    this.stream = null;
    this.buf = null;
    this.out = { bass: 0.4, mid: 0.4, treble: 0.3, pulse: 0, energy: 0.35 };
    this.peak = { bass: 0.2, mid: 0.2, treble: 0.2 };
    this.levels = [0, 0, 0];
    this.fast = 0;
    this.slow = 0;
    this.beat = 0;
    this.sinceBeat = 1;
    this.silentT = 0;
    this.silMix = 0;
    this.onModeChange = null;
  }

  AudioEngine.prototype.supported = function () {
    return !!(navigator.mediaDevices && navigator.mediaDevices.getDisplayMedia) &&
      !!(window.AudioContext || window.webkitAudioContext);
  };

  AudioEngine.prototype.startSystem = function () {
    var self = this;
    if (!this.supported()) {
      var e = new Error('Este navegador no permite capturar el audio del sistema.');
      e.code = 'unsupported';
      return Promise.reject(e);
    }
    // El AudioContext se crea dentro del gesto del usuario para evitar el bloqueo de autoplay.
    var AC = window.AudioContext || window.webkitAudioContext;
    if (!this.ctx) this.ctx = new AC();
    var resumeP = this.ctx.state === 'suspended' ? this.ctx.resume() : Promise.resolve();

    return navigator.mediaDevices.getDisplayMedia({
      video: { frameRate: { ideal: 1, max: 5 } },
      audio: { echoCancellation: false, noiseSuppression: false, autoGainControl: false },
      systemAudio: 'include',
      surfaceSwitching: 'exclude',
      monitorTypeSurfaces: 'include'
    }).then(function (stream) {
      var audioTracks = stream.getAudioTracks();
      if (!audioTracks.length) {
        stream.getTracks().forEach(function (t) { t.stop(); });
        var err = new Error('No llegó audio: marca «Compartir audio del sistema» en el diálogo.');
        err.code = 'noaudio';
        throw err;
      }
      // Descartamos la imagen: la pista de vídeo se desactiva y nunca se usa.
      // (No se detiene porque en algunos navegadores eso corta también el audio.)
      stream.getVideoTracks().forEach(function (t) { t.enabled = false; });
      return resumeP.then(function () {
        self._release();
        self.src = self.ctx.createMediaStreamSource(new MediaStream(audioTracks));
        self.an = self.ctx.createAnalyser();
        self.an.fftSize = 2048;
        self.an.smoothingTimeConstant = 0.55;
        self.an.minDecibels = -90;
        self.an.maxDecibels = -15;
        self.src.connect(self.an);   // sin conectar a destination: no se reproduce nada
        self.buf = new Uint8Array(self.an.frequencyBinCount);
        self.stream = stream;
        self.peak = { bass: 0.2, mid: 0.2, treble: 0.2 };
        audioTracks[0].addEventListener('ended', function () {
          if (self.stream === stream) self.stop();
        });
        self.mode = 'system';
        self._notify();
      });
    });
  };

  AudioEngine.prototype._release = function () {
    if (this.stream) {
      this.stream.getTracks().forEach(function (t) { t.stop(); });
      this.stream = null;
    }
    if (this.src) { try { this.src.disconnect(); } catch (e) { /* ya desconectado */ } this.src = null; }
    this.an = null;
  };

  AudioEngine.prototype.stop = function () {
    var was = this.mode;
    this._release();
    this.mode = 'internal';
    if (was !== 'internal') this._notify();
  };

  AudioEngine.prototype._notify = function () {
    if (this.onModeChange) this.onModeChange(this.mode);
  };

  AudioEngine.prototype._band = function (lo, hi) {
    var hz = this.ctx.sampleRate / this.an.fftSize;
    var a = Math.max(1, Math.floor(lo / hz)), b = Math.min(this.buf.length - 1, Math.ceil(hi / hz));
    var s = 0;
    for (var i = a; i <= b; i++) s += this.buf[i];
    return s / ((b - a + 1) * 255);
  };

  AudioEngine.prototype.update = function (dt, t, bpm) {
    // Pulso interno: pico suave en cada latido. La fase se acumula para que cambiar
    // el ritmo no provoque saltos.
    this.phase = ((this.phase || 0) + dt * (bpm || 60) / 60) % 1;
    var iPulse = Math.pow(0.5 + 0.5 * Math.cos(PV.TAU * this.phase), 4);
    var iBass = 0.5 + 0.2 * Math.sin(t * 0.23);
    var iMid = 0.4 + 0.25 * Math.sin(t * 0.17 + 1.3);
    var iTreble = 0.35 + 0.2 * Math.sin(t * 0.29 + 2.1);
    var bass = iBass, mid = iMid, treble = iTreble, pulse = iPulse;

    if (this.mode === 'system' && this.an) {
      this.an.getByteFrequencyData(this.buf);
      var rb = this._band(30, 160), rm = this._band(160, 2000), rt = this._band(2000, 9000);
      this.levels = [rb, rm, rt];
      var pk = this.peak, decay = Math.exp(-dt / 8);
      pk.bass = Math.max(rb, pk.bass * decay);
      pk.mid = Math.max(rm, pk.mid * decay);
      pk.treble = Math.max(rt, pk.treble * decay);
      var sb = PV.clamp(rb / Math.max(pk.bass, 0.08), 0, 1);
      var sm = PV.clamp(rm / Math.max(pk.mid, 0.08), 0, 1);
      var st = PV.clamp(rt / Math.max(pk.treble, 0.08), 0, 1);

      // Detector de pulso: envolvente rápida de graves frente a la media lenta.
      this.fast = PV.damp(this.fast, rb, 0.05, dt);
      this.slow = PV.damp(this.slow, rb, 1.2, dt);
      this.sinceBeat += dt;
      if (this.fast > this.slow * 1.18 + 0.02 && this.sinceBeat > 0.4) { this.beat = 1; this.sinceBeat = 0; }
      this.beat *= Math.exp(-dt / 0.32);

      // Si hay silencio prolongado, se vuelve poco a poco al pulso interno.
      this.silentT = (rb + rm + rt) < 0.01 ? this.silentT + dt : 0;
      this.silMix = PV.damp(this.silMix, this.silentT > 4 ? 1 : 0, 1.5, dt);
      var k = this.silMix;
      bass = PV.lerp(sb, iBass, k);
      mid = PV.lerp(sm, iMid, k);
      treble = PV.lerp(st, iTreble, k);
      pulse = PV.lerp(this.beat, iPulse, k);
    } else {
      this.levels = [iBass * 0.6, iMid * 0.6, iTreble * 0.6];
    }

    var o = this.out;
    o.bass = PV.damp(o.bass, bass, bass > o.bass ? 0.12 : 0.45, dt);
    o.mid = PV.damp(o.mid, mid, mid > o.mid ? 0.2 : 0.6, dt);
    o.treble = PV.damp(o.treble, treble, treble > o.treble ? 0.15 : 0.5, dt);
    o.pulse = PV.damp(o.pulse, pulse, pulse > o.pulse ? 0.08 : 0.3, dt);
    o.energy = PV.damp(o.energy, (bass + mid + treble) / 3, 0.5, dt);
  };

  PV.AudioEngine = AudioEngine;
})();
