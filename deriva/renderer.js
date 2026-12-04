/* Renderer WebGL2 (con respaldo a WebGL1): shader principal a pantalla completa
   y simulación de reacción-difusión en texturas flotantes (ping-pong). */
(function () {
  'use strict';
  var PV = window.PV;

  function Renderer(canvas, lite) {
    this.canvas = canvas;
    this.lite = lite;
    this.lost = false;
    var attrs = { alpha: false, antialias: false, depth: false, stencil: false,
      preserveDrawingBuffer: false, powerPreference: 'high-performance' };
    var gl = null;
    if (!lite) gl = canvas.getContext('webgl2', attrs);
    this.gl2 = !!gl;
    if (!gl) gl = canvas.getContext('webgl', attrs) || canvas.getContext('experimental-webgl', attrs);
    if (!gl) throw new Error('Este navegador no soporta WebGL.');
    this.gl = gl;
    this._init();
  }

  Renderer.prototype._init = function () {
    var gl = this.gl;
    this.buf = gl.createBuffer();
    gl.bindBuffer(gl.ARRAY_BUFFER, this.buf);
    // Triángulo que cubre toda la pantalla.
    gl.bufferData(gl.ARRAY_BUFFER, new Float32Array([-1, -1, 3, -1, -1, 3]), gl.STATIC_DRAW);

    this.dummy = gl.createTexture();
    gl.bindTexture(gl.TEXTURE_2D, this.dummy);
    gl.texImage2D(gl.TEXTURE_2D, 0, gl.RGBA, 1, 1, 0, gl.RGBA, gl.UNSIGNED_BYTE, new Uint8Array([0, 0, 0, 255]));
    gl.texParameteri(gl.TEXTURE_2D, gl.TEXTURE_MIN_FILTER, gl.NEAREST);
    gl.texParameteri(gl.TEXTURE_2D, gl.TEXTURE_MAG_FILTER, gl.NEAREST);

    var defs = this.lite ? '#define LITE\n' : '';
    this.main = this._program(PV.shaders.vert, defs + PV.shaders.main);
    this.rd = null;
    if (this.gl2 && !this.lite) {
      try { this._initRD(); } catch (e) { console.warn('Reacción-difusión no disponible:', e); this.rd = null; }
    }
  };

  Renderer.prototype._shader = function (type, src) {
    var gl = this.gl, s = gl.createShader(type);
    gl.shaderSource(s, src);
    gl.compileShader(s);
    if (!gl.getShaderParameter(s, gl.COMPILE_STATUS) && !gl.isContextLost()) {
      var log = gl.getShaderInfoLog(s);
      gl.deleteShader(s);
      throw new Error('Error compilando shader: ' + log);
    }
    return s;
  };

  Renderer.prototype._program = function (vs, fs) {
    var gl = this.gl, p = gl.createProgram();
    gl.attachShader(p, this._shader(gl.VERTEX_SHADER, vs));
    gl.attachShader(p, this._shader(gl.FRAGMENT_SHADER, fs));
    gl.bindAttribLocation(p, 0, 'aPos');
    gl.linkProgram(p);
    if (!gl.getProgramParameter(p, gl.LINK_STATUS) && !gl.isContextLost()) {
      throw new Error('Error enlazando programa: ' + gl.getProgramInfoLog(p));
    }
    return { prog: p, locs: {} };
  };

  Renderer.prototype._u = function (p, name) {
    var l = p.locs[name];
    if (l === undefined) l = p.locs[name] = this.gl.getUniformLocation(p.prog, name);
    return l;
  };

  Renderer.prototype._quad = function () {
    var gl = this.gl;
    gl.bindBuffer(gl.ARRAY_BUFFER, this.buf);
    gl.enableVertexAttribArray(0);
    gl.vertexAttribPointer(0, 2, gl.FLOAT, false, 0, 0);
  };

  /* ---------- reacción-difusión ---------- */
  Renderer.prototype._initRD = function () {
    var gl = this.gl;
    if (!gl.getExtension('EXT_color_buffer_float')) return;
    var linear = !!gl.getExtension('OES_texture_float_linear');
    var N = 384;
    var fmt = linear ? gl.RGBA32F : gl.RGBA16F;
    var rd = { N: N, tex: [], fbo: [], cur: 0 };
    for (var i = 0; i < 2; i++) {
      var t = gl.createTexture();
      gl.bindTexture(gl.TEXTURE_2D, t);
      gl.texImage2D(gl.TEXTURE_2D, 0, fmt, N, N, 0, gl.RGBA, gl.FLOAT, null);
      gl.texParameteri(gl.TEXTURE_2D, gl.TEXTURE_MIN_FILTER, gl.LINEAR);
      gl.texParameteri(gl.TEXTURE_2D, gl.TEXTURE_MAG_FILTER, gl.LINEAR);
      gl.texParameteri(gl.TEXTURE_2D, gl.TEXTURE_WRAP_S, gl.REPEAT);
      gl.texParameteri(gl.TEXTURE_2D, gl.TEXTURE_WRAP_T, gl.REPEAT);
      var f = gl.createFramebuffer();
      gl.bindFramebuffer(gl.FRAMEBUFFER, f);
      gl.framebufferTexture2D(gl.FRAMEBUFFER, gl.COLOR_ATTACHMENT0, gl.TEXTURE_2D, t, 0);
      if (gl.checkFramebufferStatus(gl.FRAMEBUFFER) !== gl.FRAMEBUFFER_COMPLETE) {
        gl.bindFramebuffer(gl.FRAMEBUFFER, null);
        return;
      }
      rd.tex.push(t);
      rd.fbo.push(f);
    }
    gl.bindFramebuffer(gl.FRAMEBUFFER, null);
    rd.prog = this._program(PV.shaders.vert, PV.shaders.rd);
    this.rd = rd;
  };

  Renderer.prototype.seedRD = function (rng) {
    var rd = this.rd;
    if (!rd) return;
    var gl = this.gl, N = rd.N;
    var data = new Float32Array(N * N * 4);
    for (var i = 0; i < N * N; i++) { data[i * 4] = 1; data[i * 4 + 3] = 1; }
    var blobs = 45;
    for (var b = 0; b < blobs; b++) {
      var cx = Math.floor(rng() * N), cy = Math.floor(rng() * N), r = 2 + Math.floor(rng() * 5);
      for (var y = -r; y <= r; y++) {
        for (var x = -r; x <= r; x++) {
          if (x * x + y * y > r * r) continue;
          var px = (cx + x + N) % N, py = (cy + y + N) % N, k = (py * N + px) * 4;
          data[k] = 0; data[k + 1] = 1;
        }
      }
    }
    for (var j = 0; j < 2; j++) {
      gl.bindTexture(gl.TEXTURE_2D, rd.tex[j]);
      gl.texSubImage2D(gl.TEXTURE_2D, 0, 0, 0, N, N, gl.RGBA, gl.FLOAT, data);
    }
  };

  Renderer.prototype.stepRD = function (steps, f, k, drop) {
    var rd = this.rd;
    if (!rd || this.lost) return;
    var gl = this.gl, p = rd.prog;
    gl.useProgram(p.prog);
    this._quad();
    gl.viewport(0, 0, rd.N, rd.N);
    gl.activeTexture(gl.TEXTURE0);
    gl.uniform1i(this._u(p, 'uState'), 0);
    gl.uniform2f(this._u(p, 'uTexel'), 1 / rd.N, 1 / rd.N);
    gl.uniform2f(this._u(p, 'uFK'), f, k);
    for (var i = 0; i < steps; i++) {
      var w = 1 - rd.cur;
      gl.bindFramebuffer(gl.FRAMEBUFFER, rd.fbo[w]);
      gl.bindTexture(gl.TEXTURE_2D, rd.tex[rd.cur]);
      if (i === 0 && drop) gl.uniform3f(this._u(p, 'uDrop'), drop[0], drop[1], drop[2]);
      else gl.uniform3f(this._u(p, 'uDrop'), 0, 0, 0);
      gl.drawArrays(gl.TRIANGLES, 0, 3);
      rd.cur = w;
    }
    gl.bindFramebuffer(gl.FRAMEBUFFER, null);
  };

  /* ---------- escena principal ---------- */
  Renderer.prototype.draw = function (s) {
    if (this.lost) return;
    var gl = this.gl, p = this.main, u = this._u.bind(this, p);
    gl.bindFramebuffer(gl.FRAMEBUFFER, null);
    gl.viewport(0, 0, this.canvas.width, this.canvas.height);
    gl.useProgram(p.prog);
    this._quad();
    gl.uniform2f(u('uRes'), this.canvas.width, this.canvas.height);
    gl.uniform1f(u('uTime'), s.time);
    var a = s.cur, b = s.next;
    gl.uniform4f(u('uWa'), a === 0 ? 1 : 0, a === 1 ? 1 : 0, a === 2 ? 1 : 0, a === 3 ? 1 : 0);
    gl.uniform4f(u('uWb'), b === 0 ? 1 : 0, b === 1 ? 1 : 0, b === 2 ? 1 : 0, b === 3 ? 1 : 0);
    gl.uniform1f(u('uProg'), b >= 0 ? s.prog : 0);
    gl.uniform4f(u('uVar'), s.vars[0], s.vars[1], s.vars[2], s.vars[3]);
    gl.uniform2f(u('uCenter'), s.center[0], s.center[1]);
    gl.uniform3fv(u('uPA'), s.pal.a);
    gl.uniform3fv(u('uPB'), s.pal.b);
    gl.uniform3fv(u('uPC'), s.pal.c);
    gl.uniform3fv(u('uPD'), s.pal.d);
    gl.uniform4f(u('uAudio'), s.audio[0], s.audio[1], s.audio[2], s.audio[3]);
    gl.uniform1f(u('uSat'), s.sat);
    gl.uniform1f(u('uBright'), s.bright);
    gl.uniform1f(u('uWarp'), s.warp);
    gl.uniform1f(u('uColorT'), s.colorT);
    gl.uniform1f(u('uContrast'), s.contrast);
    gl.uniform1f(u('uFlow'), s.flow);
    gl.uniform1f(u('uRefuge'), s.refuge);
    gl.uniform1f(u('uFade'), s.fade);
    gl.activeTexture(gl.TEXTURE0);
    gl.bindTexture(gl.TEXTURE_2D, this.rd ? this.rd.tex[this.rd.cur] : this.dummy);
    gl.uniform1i(u('uRD'), 0);
    gl.uniform1f(u('uRDOn'), this.rd ? 1 : 0);
    gl.uniform1f(u('uRDTexel'), this.rd ? 1 / this.rd.N : 0);
    gl.drawArrays(gl.TRIANGLES, 0, 3);
  };

  PV.Renderer = Renderer;
})();
