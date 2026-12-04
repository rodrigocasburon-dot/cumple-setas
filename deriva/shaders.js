/* Shaders GLSL ES 1.00 (válidos en WebGL2 y WebGL1).
   - main: escena a pantalla completa que mezcla 4 familias según uW.
   - rd:   paso de simulación Gray-Scott (reacción-difusión) en ping-pong. */
(function () {
  'use strict';
  var PV = window.PV;

  var vert = [
    'attribute vec2 aPos;',
    'varying vec2 vUv;',
    'void main() {',
    '  vUv = aPos * 0.5 + 0.5;',
    '  gl_Position = vec4(aPos, 0.0, 1.0);',
    '}'
  ].join('\n');

  var main = `
#ifdef GL_FRAGMENT_PRECISION_HIGH
precision highp float;
#else
precision mediump float;
#endif

#ifdef LITE
#define OCT 3
#define JITER 18
#else
#define OCT 5
#define JITER 44
#endif

#define TAU 6.28318530718

uniform vec2  uRes;
uniform float uTime;
uniform vec4  uWa;      // familia actual (one-hot): túnel, hexágonos, fractal, reacción-difusión
uniform vec4  uWb;      // familia entrante (one-hot, ceros si no hay transición)
uniform float uProg;    // progreso de la transición 0..1
uniform vec4  uVar;     // x: brazos espiral, y: simetría caleidoscopio, z: fase Julia, w: espejo RD
uniform vec2  uCenter;
uniform vec3  uPA;
uniform vec3  uPB;
uniform vec3  uPC;
uniform vec3  uPD;
uniform vec4  uAudio;   // graves, medios, agudos, pulso (ya suavizados)
uniform float uSat;
uniform float uBright;
uniform float uWarp;
uniform float uColorT;  // tiempo del color (independiente del movimiento)
uniform float uContrast;
uniform float uFlow;     // fuerza de la deformación líquida (ajuste del usuario)
uniform float uRefuge;   // 0..1: refugio visual (degradado suave casi estático, tecla B)
uniform float uFade;     // 0..1: fundido de entrada al abrir la página
uniform sampler2D uRD;
uniform float uRDOn;
uniform float uRDTexel;

// Paleta coseno + filtro de rojos: un rojo puro y saturado se desplaza hacia magenta/carmesí.
vec3 pal(float t) {
  vec3 c = uPA + uPB * cos(TAU * (uPC * t + uPD));
  float red = smoothstep(0.25, 0.6, c.r - max(c.g, c.b));
  c.b += red * 0.45 * c.r;
  c.g += red * 0.08 * c.r;
  return c;
}
const vec3 BG = vec3(0.045, 0.035, 0.105);   // fondo: azul-violeta oscuro, nunca negro puro
mat2 rot(float a) { float c = cos(a), s = sin(a); return mat2(c, -s, s, c); }

float hash21(vec2 p) {
  // mod 289: el ruido es periódico en un dominio enorme, y así la precisión no se degrada
  // aunque el tiempo crezca durante sesiones de horas.
  p = mod(p, 289.0);
  p = fract(p * vec2(123.34, 456.21));
  p += dot(p, p + 45.32);
  return fract(p.x * p.y);
}
float vnoise(vec2 p) {
  vec2 i = floor(p), f = fract(p);
  vec2 u = f * f * (3.0 - 2.0 * f);
  float a = hash21(i), b = hash21(i + vec2(1.0, 0.0));
  float c = hash21(i + vec2(0.0, 1.0)), d = hash21(i + vec2(1.0, 1.0));
  return mix(mix(a, b, u.x), mix(c, d, u.x), u.y);
}
float fbm(vec2 p) {
  float v = 0.0, a = 0.5;
  mat2 m = mat2(1.6, 1.2, -1.2, 1.6);
  for (int i = 0; i < OCT; i++) { v += a * vnoise(p); p = m * p; a *= 0.5; }
  return v;
}

/* 1 · Túnel / embudo y espirales (constantes de forma de Klüver) */
vec3 famTunnel(vec2 p, float t) {
  float r = length(p) + 1e-4;
  float a = atan(p.y, p.x);
  float arms = uVar.x;
  float u = log(r) - t * 0.22 * (1.0 + 0.35 * uAudio.x);
  float s1 = sin(arms * a + 9.0 * u);
  float s2 = sin(arms * 2.0 * a - 6.0 * u + t * 0.1);
  float rings = sin(14.0 * u);
  float v = s1 * 0.5 + s2 * 0.3 * (0.5 + 0.5 * sin(t * 0.05)) + rings * 0.35 * (0.5 + 0.5 * cos(t * 0.043));
  v = 0.5 + 0.5 * v / 1.15;
  float fade = smoothstep(0.0, 0.35, r);          // evita aliasing en la singularidad central
  v = mix(0.6, v, fade);
  float ln = pow(1.0 - abs(s1), 6.0) * fade;
  vec3 col = pal(u * 0.18 + v * 0.35 + 0.05 * sin(a * arms));
  col *= 0.5 + 0.6 * v;
  col += pal(u * 0.18 + 0.5) * ln * (0.35 + 0.25 * uAudio.z);
  col += pal(uColorT * 0.02 + 0.3) * 0.5 * exp(-r * 6.0);
  return col;
}

/* 2 · Retículas y panales hexagonales con simetría caleidoscópica */
vec2 kaleido(vec2 p, float n) {
  float a = atan(p.y, p.x), r = length(p);
  float seg = TAU / n;
  a = mod(a, seg);
  a = abs(a - seg * 0.5);
  return vec2(cos(a), sin(a)) * r;
}
vec4 hexCoords(vec2 p) {
  vec2 s = vec2(1.0, 1.7320508);
  vec4 hC = floor(vec4(p, p - vec2(0.5, 1.0)) / s.xyxy) + 0.5;
  vec4 h = vec4(p - hC.xy * s, p - (hC.zw + 0.5) * s);
  return dot(h.xy, h.xy) < dot(h.zw, h.zw) ? vec4(h.xy, hC.xy) : vec4(h.zw, hC.zw + 0.5);
}
float hexDist(vec2 p) { p = abs(p); return max(dot(p, vec2(0.5, 0.8660254)), p.x); }

vec3 famHex(vec2 p, float t) {
  vec2 q = kaleido(rot(t * 0.03) * p, uVar.y);
  q = rot(t * 0.05) * q;
  q *= 3.0 + 0.9 * sin(t * 0.07) + 0.25 * uAudio.x;
  q += vec2(t * 0.15, t * 0.07);
  vec4 h = hexCoords(q);
  float d = hexDist(h.xy);
  float id = hash21(h.zw);
  float glow = exp(-abs(d - 0.45) * 18.0);
  float inner = 0.5 + 0.5 * sin(d * 25.0 - t * 0.8 + id * TAU);
  vec3 col = pal(id * 0.3 + length(p) * 0.4 - uColorT * 0.04 + d * 0.3);
  col *= 0.45 + 0.4 * inner * (1.0 - d);
  col += pal(0.5 + id * 0.2 + uColorT * 0.03) * glow * (0.75 + 0.25 * uAudio.z);
  return col;
}

/* 3 · Fractal: domain warping + conjunto de Julia con trampa orbital */
vec3 famFractal(vec2 p, float t) {
  vec2 q = p * 1.4;
  float tt = t * 0.06;
  vec2 a = vec2(fbm(q + vec2(0.0, tt)), fbm(q + vec2(5.2, 1.3) - tt));
  float w = 3.0 * uWarp;
  vec2 b = vec2(fbm(q + w * a + vec2(1.7, 9.2) + 0.7 * tt), fbm(q + w * a + vec2(8.3, 2.8) - 0.5 * tt));
  float f = fbm(q + w * b);

  float ang = t * 0.017 + uVar.z;
  vec2 c = 0.7885 * vec2(cos(ang), sin(ang));
  vec2 z = rot(t * 0.01) * p * 1.15 + (b - 0.5) * 0.25 * uWarp;
  float trap = 10.0, n = 0.0, esc = 0.0;
  for (int i = 0; i < JITER; i++) {
    z = vec2(z.x * z.x - z.y * z.y, 2.0 * z.x * z.y) + c;
    float d2 = dot(z, z);
    trap = min(trap, abs(sqrt(d2) - 0.6));
    if (d2 > 64.0) { esc = 1.0; break; }
    n += 1.0;
  }
  float sn = esc > 0.5 ? (n - log2(log2(dot(z, z))) + 4.0) / float(JITER) : 1.0;
  // Contribución de Julia moderada: su borde tiene detalle infinito y podría titilar.
  float j = smoothstep(0.0, 1.0, sqrt(clamp(sn, 0.0, 1.0)));
  vec3 col = pal(f * 1.3 + j * 0.2 + uColorT * 0.018);
  col *= 0.55 + 0.65 * f;
  col += pal(trap * 2.0 + 0.3 + uColorT * 0.012) * exp(-trap * 6.0) * 0.45;
  return col;
}

/* 4 · Reacción-difusión (Turing). Usa la simulación si existe; si no, una aproximación. */
vec3 famRD(vec2 p, float t) {
  vec2 q = rot(t * 0.012) * p;
  if (uVar.w > 0.5) q = abs(q);
  vec2 uv = q * 0.42 * (1.0 + 0.08 * sin(t * 0.04)) + vec2(0.5) + vec2(t * 0.002, t * 0.0013);
  float v;
  vec2 g = vec2(0.0);
  if (uRDOn > 0.5) {
    float e = uRDTexel;
    float c0 = texture2D(uRD, uv).y;
    float cx = texture2D(uRD, uv + vec2(e, 0.0)).y;
    float cy = texture2D(uRD, uv + vec2(0.0, e)).y;
    g = vec2(cx - c0, cy - c0) * 20.0;
    v = clamp(c0 * 3.2, 0.0, 1.0);
  } else {
    float nn = fbm(q * 2.0 + t * 0.01);
    v = smoothstep(0.35, 0.65, 0.5 + 0.5 * sin(nn * 24.0 + t * 0.15));
  }
  vec3 base = pal(0.55 + length(p) * 0.15 + uColorT * 0.01) * 0.6 + 0.08;
  vec3 hi = pal(v * 0.6 + uColorT * 0.015 + length(p) * 0.25) * 1.1;
  vec3 col = mix(base, hi, smoothstep(0.15, 0.6, v));
  col *= clamp(0.85 + dot(g, vec2(0.6, 0.8)), 0.5, 1.4);
  return col;
}

void main() {
  vec2 fc = gl_FragCoord.xy;
  vec2 p0 = (fc - 0.5 * uRes) / uRes.y * 2.0;
  vec2 p = p0 - uCenter;
  float t = uTime;
  p *= 1.0 - 0.05 * uAudio.w - 0.03 * uAudio.x;          // respiración con el pulso
  p = rot(0.05 * sin(t * 0.013)) * p;                     // deriva global

  vec3 col = vec3(0.0);
  float rim = 0.0;
  bool scene = uRefuge < 0.999;   // en refugio total no se calcula la escena

  // Lámpara de lava: deformación líquida lenta, más intensa en mitad de una transición.
  if (scene && uFlow > 0.001) {                             // uFlow = 0 → sin deformación
    float morph = sin(3.14159265 * clamp(uProg, 0.0, 1.0));
    vec2 flow = vec2(fbm(p * 0.7 + vec2(t * 0.05, -t * 0.04)),
                     fbm(p * 0.7 + vec2(3.1 - t * 0.04, 1.7 + t * 0.05))) - 0.5;
    p += flow * (0.14 + 0.5 * morph + 0.06 * uWarp) * uFlow;
  }

  // La familia entrante aparece en manchas orgánicas que crecen y se funden.
  if (scene) {
    vec4 W = uWa;
    if (uProg > 0.0) {
      float n = smoothstep(0.28, 0.72, fbm(p0 * 0.9 + vec2(t * 0.02, -t * 0.015)));
      float r = 0.3;
      float s = smoothstep(n - r, n + r, uProg * (1.0 + 2.0 * r) - r);
      W = uWa * (1.0 - s) + uWb * s;
      rim = 1.0 - abs(2.0 * s - 1.0);
    }
    if (W.x > 0.002) col += W.x * famTunnel(p, t);
    if (W.y > 0.002) col += W.y * famHex(p, t);
    if (W.z > 0.002) col += W.z * famFractal(p, t);
    if (W.w > 0.002) col += W.w * famRD(p, t);
    col /= max(W.x + W.y + W.z + W.w, 1e-3);
    col *= 1.0 + 0.18 * rim * rim;                         // borde luminoso suave entre manchas
  }

  // Refugio visual: degradado amplio de dos tonos del preset, con deriva casi imperceptible.
  if (uRefuge > 0.001) {
    float g = smoothstep(-1.4, 1.4, p0.y + 0.35 * p0.x + 0.15 * sin(uColorT * 0.01));
    vec3 ref = mix(pal(0.12 + 0.05 * sin(uColorT * 0.004)), pal(0.62), g) * 0.62;
    col = mix(col, ref, uRefuge);
  }

  col *= 1.0 - 0.22 * smoothstep(0.7, 2.0, length(p0));    // viñeta suave
  col = max(col, 0.0);
  float l = dot(col, vec3(0.299, 0.587, 0.114));
  col = max(mix(vec3(l), col, uSat), 0.0);                  // uSat > 1 sobresatura
  col = max((col - 0.5) * uContrast + 0.5, 0.0);
  col *= uBright;
  col = col / (1.0 + 0.22 * col) * 1.12;                    // tonemap suave
  // Brillo máximo limitado (rodilla suave desde 0,78 y techo en 0,9) para no deslumbrar en tele/proyector.
  col = min(col, vec3(0.78) + max(col - 0.78, 0.0) * 0.35);
  col = min(col, vec3(0.9));
  col = BG + col * (1.0 - BG);                              // nunca negro ni blanco puros
  col = mix(BG, col, uFade);                                // fundido de entrada lento
  gl_FragColor = vec4(col, 1.0);
}
`;

  var rd = `
precision highp float;
varying vec2 vUv;
uniform sampler2D uState;
uniform vec2 uTexel;
uniform vec2 uFK;
uniform vec3 uDrop;
void main() {
  vec2 c  = texture2D(uState, vUv).xy;
  vec2 n  = texture2D(uState, vUv + vec2(0.0, uTexel.y)).xy;
  vec2 s  = texture2D(uState, vUv - vec2(0.0, uTexel.y)).xy;
  vec2 e  = texture2D(uState, vUv + vec2(uTexel.x, 0.0)).xy;
  vec2 w  = texture2D(uState, vUv - vec2(uTexel.x, 0.0)).xy;
  vec2 ne = texture2D(uState, vUv + uTexel).xy;
  vec2 sw = texture2D(uState, vUv - uTexel).xy;
  vec2 nw = texture2D(uState, vUv + vec2(-uTexel.x, uTexel.y)).xy;
  vec2 se = texture2D(uState, vUv + vec2(uTexel.x, -uTexel.y)).xy;
  vec2 lap = 0.2 * (n + s + e + w) + 0.05 * (ne + nw + se + sw) - c;
  float A = c.x, B = c.y;
  float r = A * B * B;
  float nA = A + (1.0 * lap.x - r + uFK.x * (1.0 - A));
  float nB = B + (0.5 * lap.y + r - (uFK.x + uFK.y) * B);
  if (uDrop.z > 0.0) {
    vec2 d = vUv - uDrop.xy;
    d -= floor(d + 0.5);
    if (length(d) < uDrop.z) nB = max(nB, 0.9);
  }
  gl_FragColor = vec4(clamp(nA, 0.0, 1.0), clamp(nB, 0.0, 1.0), 0.0, 1.0);
}
`;

  PV.shaders = { vert: vert, main: main, rd: rd };
})();
