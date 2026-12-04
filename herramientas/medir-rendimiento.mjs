// Mide el rendimiento del minijuego con Chrome sin interfaz, controlado por CDP (Node 22+, sin dependencias).
// Uso: sirve la carpeta (p. ej. python -m http.server 8791) y ejecuta: node herramientas/medir-rendimiento.mjs <etiqueta> [segundos]
// Variables: BASE=http://localhost:8792/ para medir otra copia; MOVIL=1 para medir solo el móvil emulado (390×844, DPR 3, CPU ×4).
// Supabase nunca se toca: fetch está simulado antes de que cargue la página. Guarda resultado-<etiqueta>.json en la carpeta actual.
import { spawn } from 'node:child_process';
import { mkdtempSync, writeFileSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { join } from 'node:path';

const CHROME = 'C:/Program Files/Google/Chrome/Application/chrome.exe';
const URL = (process.env.BASE || 'http://localhost:8791/') + '?medir=1';
const label = process.argv[2] || 'run';
const SECS = +(process.argv[3] || 20);
const PORT = 9300 + Math.floor(Math.random() * 500);
const sleep = ms => new Promise(r => setTimeout(r, ms));

const prof = mkdtempSync(join(tmpdir(), 'setas-perf-'));
const chrome = spawn(CHROME, ['--headless=new', `--remote-debugging-port=${PORT}`, `--user-data-dir=${prof}`,
  '--no-first-run', '--no-default-browser-check', '--use-angle=d3d11', '--enable-gpu-rasterization',
  '--autoplay-policy=no-user-gesture-required', '--window-size=1280,800', 'about:blank'], { stdio: 'ignore' });

async function cdpPage() {
  for (let i = 0; i < 50; i++) { try { const l = await (await fetch(`http://127.0.0.1:${PORT}/json/list`)).json(); const p = l.find(t => t.type === 'page'); if (p) return p.webSocketDebuggerUrl; } catch {} await sleep(200); }
  throw new Error('sin Chrome');
}
const ws = new WebSocket(await cdpPage());
await new Promise(r => ws.addEventListener('open', r, { once: true }));
let id = 0; const pend = new Map();
ws.addEventListener('message', ev => { const m = JSON.parse(ev.data); if (m.id && pend.has(m.id)) { const [ok, ko] = pend.get(m.id); pend.delete(m.id); m.error ? ko(new Error(JSON.stringify(m.error))) : ok(m.result); } });
const send = (method, params = {}) => new Promise((ok, ko) => { const i = ++id; pend.set(i, [ok, ko]); ws.send(JSON.stringify({ id: i, method, params })); });
const ev = async (expr) => { const r = await send('Runtime.evaluate', { expression: expr, awaitPromise: true, returnByValue: true }); if (r.exceptionDetails) throw new Error(JSON.stringify(r.exceptionDetails).slice(0, 400)); return r.result.value; };

// Nunca toca Supabase: fetch simulado antes de que cargue la página.
const PRE = `
  (() => {
    const real = window.fetch.bind(window);
    window.fetch = (u, o) => /supabase\\.co/.test(String(u)) ? Promise.resolve(new Response((o && o.method && o.method !== 'GET') ? null : '[]', { status: (o && o.method && o.method !== 'GET') ? 201 : 200 })) : real(u, o);
    // Tiempo de JS de cada callback de requestAnimationFrame y separación entre fotogramas
    const raf = window.requestAnimationFrame.bind(window);
    window.__m = { js: [], gap: [], last: 0, long: [], on: false, picos: [] };
    window.requestAnimationFrame = cb => raf(t => { const a = performance.now(); cb(t); const b = performance.now(); const M = window.__m; if (M.on) { M.js.push(b - a); if (M.last) { M.gap.push(t - M.last); if (t - M.last > 100) { const s = window.__juego && __juego.state(); M.picos.push({ ms: Math.round(t - M.last), js: Math.round(b - a), estado: s && s.state, modo: s && s.L && s.L.mode, pts: s && s.L && s.L.score }); } } } M.last = t; });
    try { new PerformanceObserver(l => { for (const e of l.getEntries()) if (window.__m.on) window.__m.long.push(e.duration); }).observe({ type: 'longtask', buffered: false }); } catch (e) {}
  })();`;

async function run(cfg) {
  await send('Page.enable'); await send('Runtime.enable'); await send('Profiler.enable'); await send('Performance.enable');
  await send('Network.enable'); await send('Network.setCacheDisabled', { cacheDisabled: true });
  await send('Emulation.setDeviceMetricsOverride', cfg.movil ? { width: 390, height: 844, deviceScaleFactor: 3, mobile: true } : { width: 1280, height: 800, deviceScaleFactor: 1, mobile: false });
  await send('Emulation.setTouchEmulationEnabled', { enabled: !!cfg.movil });
  await send('Emulation.setCPUThrottlingRate', { rate: cfg.movil ? 4 : 1 });
  const { identifier } = await send('Page.addScriptToEvaluateOnNewDocument', { source: PRE });
  await send('Page.navigate', { url: URL + '&t=' + Date.now() });
  await sleep(500);
  for (let i = 0; i < 60; i++) { if (await ev(`document.readyState === 'complete' && !!window.openGame`)) break; await sleep(250); }
  const inicio = await ev(`(() => { const n = performance.getEntriesByType('navigation')[0]; const r = performance.getEntriesByType('resource');
    const fcp = performance.getEntriesByName('first-contentful-paint')[0];
    return { domContentLoaded: Math.round(n.domContentLoadedEventEnd), load: Math.round(n.loadEventEnd), fcp: fcp ? Math.round(fcp.startTime) : null,
      recursos: r.length, kb: Math.round(r.reduce((s, e) => s + (e.transferSize || 0), 0) / 1024),
      lentos: r.map(e => ({ n: e.name.split('/').pop().split('?')[0], ms: Math.round(e.responseEnd - e.startTime), kb: Math.round((e.transferSize || 0) / 1024), fin: Math.round(e.responseEnd) })).sort((a, b) => b.fin - a.fin).slice(0, 6) }; })()`);
  const gl = await ev(`(() => { try { const g = document.createElement('canvas').getContext('webgl'); const d = g.getExtension('WEBGL_debug_renderer_info'); return d ? g.getParameter(d.UNMASKED_RENDERER_WEBGL) : 'webgl'; } catch (e) { return 'sin webgl'; } })()`);
  // Abre el juego, salta la intro y juega solo: toca cada ~0,45 s; al perder, reinicia.
  await ev(`(async () => { document.getElementById('play').disabled = false; document.getElementById('play').click(); await new Promise(r => setTimeout(r, 400)); __juego.tap(); })()`);
  if (!cfg.visuales) await ev(`(() => { const f = __juego.state().fx; if (f) f.off = true; return !!f; })()`);
  await sleep(300);
  await send('Profiler.setSamplingInterval', { interval: 200 });
  await send('Profiler.start');
  const met0 = Object.fromEntries((await send('Performance.getMetrics')).metrics.map(m => [m.name, m.value]));
  await ev(`(() => { const M = window.__m; M.js = []; M.gap = []; M.long = []; M.picos = []; M.last = 0; M.on = true; M.partidas = 0;
    const c = document.getElementById('g-canvas');
    window.__bot = setInterval(() => { const s = __juego.state(); if (s.state === 'over') { M.partidas++; __juego.tap(); } else c.dispatchEvent(new PointerEvent('pointerdown', { bubbles: true })); }, 450); })()`);
  await sleep(SECS * 1000);
  const datos = await ev(`(() => { clearInterval(window.__bot); const M = window.__m; M.on = false; const s = __juego.state();
    return { picos: M.picos, js: M.js, gap: M.gap, long: M.long, partidas: M.partidas, fxActivo: !!(s.fx && !s.fx.off), fxCalidad: s.fx ? s.fx.q : null,
      canvas: [document.getElementById('g-canvas').width, document.getElementById('g-canvas').height], fxCanvas: [document.getElementById('g-fx').width, document.getElementById('g-fx').height] }; })()`);
  const met1 = Object.fromEntries((await send('Performance.getMetrics')).metrics.map(m => [m.name, m.value]));
  const hilo = Object.fromEntries(['TaskDuration', 'ScriptDuration', 'RecalcStyleDuration', 'LayoutDuration', 'RecalcStyleCount', 'LayoutCount'].map(k => [k, /Count/.test(k) ? met1[k] - met0[k] : Math.round((met1[k] - met0[k]) * 1000)]));
  const { profile } = await send('Profiler.stop');
  // Al cerrar el juego: ¿queda trabajo por fotograma?
  await ev(`(() => { window.__m.js = []; window.__m.on = true; window.closeGame(); })()`);
  await sleep(1500);
  const trasCerrar = await ev(`(() => { const M = window.__m; M.on = false; return { callbacks: M.js.length, ms: Math.round(M.js.reduce((a, b) => a + b, 0)) }; })()`);
  await send('Page.removeScriptToEvaluateOnNewDocument', { identifier });
  // Funciones con más tiempo propio
  const self = new Map(), byId = new Map(profile.nodes.map(n => [n.id, n]));
  const dts = profile.timeDeltas; let total = 0;
  profile.samples.forEach((sid, i) => { const n = byId.get(sid); const f = n.callFrame; const k = (f.functionName || '(anónima)') + ' ' + f.url.split('/').pop().split('?')[0] + ':' + (f.lineNumber + 1); const d = dts[i] || 0; total += d; self.set(k, (self.get(k) || 0) + d); });
  const top = [...self.entries()].filter(([k]) => !/^\(idle\)|^\(program\)|^\(garbage/.test(k)).sort((a, b) => b[1] - a[1]).slice(0, 12).map(([k, v]) => [k, +(v / 1000).toFixed(0)]);
  const gc = [...self.entries()].filter(([k]) => /garbage/.test(k)).reduce((a, [, v]) => a + v, 0) / 1000;
  const q = (a, p) => { const s = [...a].sort((x, y) => x - y); return s.length ? +s[Math.min(s.length - 1, Math.floor(p * s.length))].toFixed(2) : null; };
  return { picos: datos.picos, cfg, gl, inicio, partidas: datos.partidas, fxActivo: datos.fxActivo, fxCalidad: datos.fxCalidad, canvas: datos.canvas, fxCanvas: datos.fxCanvas,
    fotogramas: datos.gap.length, fps: +(1000 / (datos.gap.reduce((a, b) => a + b, 0) / datos.gap.length)).toFixed(1),
    gap: { p50: q(datos.gap, .5), p95: q(datos.gap, .95), p99: q(datos.gap, .99), max: q(datos.gap, 1), tirones: datos.gap.filter(g => g > 25).length },
    js: { p50: q(datos.js, .5), p95: q(datos.js, .95), max: q(datos.js, 1), media: +(datos.js.reduce((a, b) => a + b, 0) / datos.js.length).toFixed(2) },
    tareasLargas: { n: datos.long.length, max: datos.long.length ? Math.round(Math.max(...datos.long)) : 0 },
    hilo, gcMs: Math.round(gc), perfilMs: Math.round(total / 1000), top, trasCerrar };
}

const res = [];
try {
  for (const cfg of (process.env.MOVIL ? [{ movil: true, visuales: true }, { movil: true, visuales: false }] : [{ movil: false, visuales: true }, { movil: false, visuales: false }, { movil: true, visuales: true }, { movil: true, visuales: false }])) {
    const r = await run(cfg); res.push(r);
    console.log(`${cfg.movil ? 'móvil ×4 CPU' : 'escritorio'} · visuales ${cfg.visuales ? 'sí' : 'no'}: ${r.fps} fps, hueco p95 ${r.gap.p95} ms, max ${r.gap.max}, tirones>25ms ${r.gap.tirones}/${r.fotogramas}, JS p50 ${r.js.p50} p95 ${r.js.p95} max ${r.js.max}, largas ${r.tareasLargas.n}, hilo ${JSON.stringify(r.hilo)}, GC ${r.gcMs} ms, partidas ${r.partidas}, tras cerrar ${r.trasCerrar.callbacks} cb`);
  }
} finally {
  writeFileSync(`resultado-${label}.json`, JSON.stringify(res, null, 1));
  ws.close(); chrome.kill();
}
