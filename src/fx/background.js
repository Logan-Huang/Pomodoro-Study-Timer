// Living sky + per-theme nature scenery, in two WebGL passes per frame (see shader.js): the sky into
// an offscreen texture (two small programs, night sky and sunlit sky: whichever the sun's height
// needs is drawn, and through blue hour both, blended by the sunlit sky's weight), then one frame
// program over it.
//
// The scenery is painted, not computed: each scene is a painting (paintings/*.js) baked once out of
// brush dabs into three material textures (paint/engine.js; the dabs are generated in a worker, so
// a detailed painting never stalls the page), and the frame program only relights that bake for the
// time of day (paint/composite.js). So the per-frame cost is small and the same for every scene,
// there is nothing big to compile, and a theme's painting is loaded only when it is first shown.
// While a painting loads and bakes, the plain sky shows; then the scene fades in.
//
// Resolution adapts both ways: it steps down on slow frames, and where the GPU can be timed it may
// step up once (see BOOST_*) toward native resolution on big high-DPR screens. A painted scene is
// re-baked at the new size (the old bake keeps showing meanwhile).

import { VERT, buildSkyShader, buildSceneShader, skyLitWeight, SKY_ONLY_GLSL } from './shader.js';
import { lightAt, hourFor } from './timeofday.js';
import { createPaintEngine, setLook } from './paint/engine.js';
import { PAINT_LIGHT, PAINT_SCENE, PAINT_UNIFORMS } from './paint/composite.js';
import { sceneKey, loadPainting } from './paintings/index.js';

const ease = (t) => (t < 0.5 ? 4 * t * t * t : 1 - Math.pow(-2 * t + 2, 3) / 2);
const clamp = (v, a, b) => Math.min(b, Math.max(a, v));
const lerp = (a, b, t) => a + (b - a) * t;

function hexToRgb(hex) {
  const h = String(hex || '#000000').replace('#', '');
  const full = h.length === 3 ? h.replace(/./g, (c) => c + c) : h.padEnd(6, '0');
  const n = parseInt(full.slice(0, 6), 16) || 0;
  return [((n >> 16) & 255) / 255, ((n >> 8) & 255) / 255, (n & 255) / 255];
}

const DEFAULT_BG = ['#120a2e', '#1b1250', '#0a2a4a', '#2a0f3d'];
const DEFAULT_ACC = ['#a78bfa', '#22d3ee', '#f472b6'];

const SKY_UNIFORMS = [
  'u_time', 'u_res', 'u_c0', 'u_c1', 'u_c2', 'u_c3', 'u_a0', 'u_a1', 'u_a2', 'u_energy', 'u_progress', 'u_intensity', 'u_mouse', 'u_aurora',
  'u_day', 'u_golden', 'u_sunElev', 'u_sun', 'u_dawn', 'u_tod', 'u_ring',
];
const SCENE_UNIFORMS = [...SKY_UNIFORMS, 'u_pulse', 'u_center', 'u_skyTex', 'u_alpha'];
// Time-of-day values eased together when the time or mode changes.
const TOD_KEYS = ['day', 'golden', 'sunElev', 'sunX', 'sunY', 'dawn', 'tod'];
// Resolution: the sky is soft, so it renders at half the scene's resolution; the scenery renders at
// device resolution (crisp silhouettes and stars), capped, and steps down automatically on slow GPUs.
const SKY_SCALE = 0.5;
const SKY_MAX_SIDE = 1600;
const MAX_SCENE_PIXELS = 2560 * 1600;
const MAX_DPR = 2;
const MIN_QUALITY = 0.55;
// Boost: where the GPU can be timed (WebGL2 + EXT_disjoint_timer_query_webgl2, desktop pointer),
// both passes are timed for a couple of seconds once the scene is up. If the projected cost at a
// higher resolution stays within BOOST_SHARE of the frame interval (and BOOST_MAX_MS), the scene
// may grow toward native resolution (up to BOOST_DPR / BOOST_SCENE_PIXELS, as far as the budget
// allows) and the sky renders at BOOST_SKY_SCALE. Every machine starts at the standard size, so a
// slow or untimeable GPU never pays for this; a boost that later runs heavy is dropped for good.
const BOOST_SKY_SCALE = 0.75;
const BOOST_SKY_MAX_SIDE = 2880;
const BOOST_SCENE_PIXELS = 3840 * 2400;
const BOOST_DPR = 3;
const BOOST_SHARE = 0.2;
const BOOST_MAX_MS = 3.5;
const BOOST_SAMPLES = 90;
const REVEAL_MS = 1600; // fade-in when a scene becomes ready after it was requested
const POLL_MS = 120;
const SKY_INTERVAL_MS = 30; // the sky drifts slowly: redraw its texture ~30 times a second, not every frame
const BAKE_SLICE_MS = 7; // main-thread time a frame may spend painting a scene's bake

/**
 * @param {HTMLCanvasElement} canvas
 * @param {{ preserveDrawingBuffer?: boolean, onError?: (err: Error) => void }} [options]
 */
export function initBackground(canvas, options = {}) {
  if (!canvas) {
    console.warn('[fx] background: canvas missing');
    return null;
  }
  const root = document.documentElement;
  const opts = { alpha: false, antialias: false, depth: false, stencil: false, powerPreference: 'high-performance', preserveDrawingBuffer: !!options.preserveDrawingBuffer };

  let gl = null;
  let parallel = null;
  let buffer = null;
  let skyTex = null;
  let skyFbo = null;
  let skyNight = null; // the sky pass is two programs: night sky and sunlit sky (see shader.js)
  let skyLit = null;
  const scenes = new Map(); // scene key ('none' = sky only) -> program entry, or a painted scene
  let paint = null; // paint engine (painted scenes: baked once, relit per frame; see paint/)
  let paintProg = null; // the one frame shader all painted scenes share
  let destroyed = false;
  let enabled = true;
  let reduced = root.dataset.reducedMotion === 'true';
  let contextLost = false;
  let rafId = 0;
  let stillPending = false;
  let pollTimer = 0;
  let lastTs = 0;
  let simTime = Math.random() * 100;
  let width = 1; // scene pass = canvas size
  let height = 1;
  let skyW = 1; // sky pass = offscreen texture size
  let skyH = 1;
  let skyAt = 0; // when the sky texture was last drawn (0 = must draw)
  let quality = 1; // adaptive resolution multiplier for the scene pass
  let slowFrames = 0;
  let frameAvg = 16.7;
  // GPU-timed boost (see BOOST_*): boostPx > 0 = boosted, with that many scene pixels allowed.
  let boostPx = 0;
  let boostOff = false; // ruled out for this session
  let timer = null; // { ext, idle: [], busy: [] } pairs of TIME_ELAPSED queries (sky pass, scene pass)
  let gpuSky = 0; // smoothed GPU ms per pass at the current size
  let gpuScene = 0;
  let gpuN = 0;
  let gpuGen = 0; // bumped on resize, so stale results are dropped

  // Animated state.
  let colors = flatten(DEFAULT_BG, DEFAULT_ACC);
  let palFrom = colors.slice();
  let palTo = colors.slice();
  let palStart = 0;
  let palDur = 0;
  let energy = 0.35;
  let energyFrom = energy;
  let energyTo = energy;
  let energyStart = 0;
  let energyDur = 0;
  let progress = 0;
  let progressShown = 0;
  let pulse = 0;
  let pulseCenter = [0.5, 0.5];
  let intensity = 0.8;
  let mouse = [0.5, 0.5];
  let mouseTarget = [0.5, 0.5];
  // Scenery: `scene` fades in over `scenePrev`; `sceneWanted` is promoted once its program is ready.
  let scene = 'none';
  let scenePrev = 'none';
  let sceneWanted = 'none';
  let sceneWantedMs = 0;
  let sceneMix = 1;
  let sceneStart = 0;
  let sceneDur = 0;
  let aurora = 1;
  let auroraFrom = 1;
  let auroraTo = 1;
  let auroraStart = 0;
  let auroraDur = 0;
  // Time of day (night by default until fx/index.js sets it).
  const NIGHT = { day: 0, golden: 0, sunElev: -1, sunX: 0.5, sunY: -0.8, dawn: 0, tod: 23 };
  let tod = { ...NIGHT };
  let todFrom = { ...NIGHT };
  let todTo = { ...NIGHT };
  let todStart = 0;
  let todDur = 0;
  let ring = [0.5, 0.54];
  let ringCheck = 0;
  const readyWaiters = [];

  function flatten(bg, acc) {
    return [...bg.slice(0, 4).flatMap(hexToRgb), ...acc.slice(0, 3).flatMap(hexToRgb)];
  }

  /* ---------- programs ---------- */

  // Starts compiling; completion is checked later with poll() so the main thread never blocks.
  function createProgram(fragSrc, names) {
    const vs = gl.createShader(gl.VERTEX_SHADER);
    gl.shaderSource(vs, VERT);
    gl.compileShader(vs);
    const fs = gl.createShader(gl.FRAGMENT_SHADER);
    gl.shaderSource(fs, fragSrc);
    gl.compileShader(fs);
    const program = gl.createProgram();
    gl.attachShader(program, vs);
    gl.attachShader(program, fs);
    gl.bindAttribLocation(program, 0, 'a_pos');
    gl.linkProgram(program);
    return { program, vs, fs, names, uni: null, ready: false, failed: false, error: null };
  }

  // force: wait for the compile to finish (still frames for previews / screenshots only).
  function poll(entry, force = false) {
    if (!entry || entry.failed) return false;
    if (entry.ready) return true;
    if (parallel && !force && !gl.getProgramParameter(entry.program, parallel.COMPLETION_STATUS_KHR)) return false;
    if (!gl.getProgramParameter(entry.program, gl.LINK_STATUS)) {
      const log = gl.getShaderInfoLog(entry.fs) || gl.getProgramInfoLog(entry.program) || 'unknown error';
      entry.failed = true;
      entry.error = new Error('Shader compile failed: ' + log);
      return false;
    }
    entry.uni = {};
    for (const n of entry.names) entry.uni[n] = gl.getUniformLocation(entry.program, n);
    gl.deleteShader(entry.vs);
    gl.deleteShader(entry.fs);
    entry.ready = true;
    return true;
  }

  // The entry for a scene key: the sky-only frame program for 'none' (and for every key where
  // painted scenes cannot run), or a painted scene, whose painting starts loading here.
  function sceneProgram(key) {
    let entry = scenes.get(key);
    if (!entry && gl && !contextLost) {
      if (key === 'none' || !paint) {
        entry = scenes.get('none') || createProgram(buildSceneShader(SKY_ONLY_GLSL), SCENE_UNIFORMS);
      } else {
        if (!paintProg) paintProg = createProgram(buildSceneShader(PAINT_LIGHT + PAINT_SCENE), [...SCENE_UNIFORMS, ...PAINT_UNIFORMS]);
        const e = { painted: true, painting: null, prog: paintProg, bake: null, job: null, failed: false, error: null };
        loadPainting(key).then((p) => {
          e.painting = p;
        }, (err) => {
          e.failed = true;
          e.error = err instanceof Error ? err : new Error(String(err));
        });
        entry = e;
      }
      scenes.set(key, entry);
    }
    return entry;
  }

  // A scene can be shown: its program is compiled and, for a painted scene, its painting is loaded
  // and its bake exists.
  // Advances a pending bake by a slice (all of it when forced or when no frame loop is running).
  function sceneReady(entry, force = false) {
    if (!entry) return false;
    if (!entry.painted) return poll(entry, force);
    if (entry.failed || !entry.painting) return false;
    if (!poll(entry.prog, force)) {
      if (entry.prog.failed) {
        entry.failed = true;
        entry.error = entry.prog.error;
      }
      return false;
    }
    if (entry.bake && entry.bake.w === width && entry.bake.h === height) return true;
    if (!entry.job || entry.job.w !== width || entry.job.h !== height) {
      if (entry.job) entry.job.cancel();
      entry.job = paint.bake(entry.painting, width, height);
    }
    if (entry.job.step(force || !isAnimating() ? Infinity : BAKE_SLICE_MS)) {
      if (entry.job.failed) {
        entry.failed = true;
        entry.error = entry.job.failed;
      } else {
        paint.free(entry.bake);
        entry.bake = entry.job.result;
        root.dataset.sceneDabs = String(entry.job.dabs);
        root.dataset.sceneBakeMs = entry.job.ms.toFixed(1);
        root.dataset.sceneBakeVia = entry.job.via;
      }
      entry.job = null;
    }
    // (While a new size paints, the bake at the old size keeps showing.)
    return !!entry.bake;
  }

  // Can be drawn right now, without doing any work.
  function drawable(entry) {
    if (!entry) return false;
    return entry.painted ? !!entry.bake && entry.prog.ready : entry.ready;
  }

  // Frees the bakes of painted scenes that are neither showing nor about to.
  function freeIdleBakes() {
    for (const [key, e] of scenes) {
      if (!e.painted || key === scene || key === sceneWanted || (key === scenePrev && sceneDur > 0)) continue;
      if (e.job) {
        e.job.cancel();
        e.job = null;
      }
      if (e.bake) {
        paint.free(e.bake);
        e.bake = null;
      }
    }
  }

  function bindQuad() {
    gl.bindBuffer(gl.ARRAY_BUFFER, buffer);
    gl.enableVertexAttribArray(0);
    gl.vertexAttribPointer(0, 2, gl.FLOAT, false, 0, 0);
  }

  function setupTarget() {
    skyAt = 0;
    if (!skyTex) skyTex = gl.createTexture();
    gl.bindTexture(gl.TEXTURE_2D, skyTex);
    gl.texImage2D(gl.TEXTURE_2D, 0, gl.RGBA, skyW, skyH, 0, gl.RGBA, gl.UNSIGNED_BYTE, null);
    gl.texParameteri(gl.TEXTURE_2D, gl.TEXTURE_MIN_FILTER, gl.LINEAR);
    gl.texParameteri(gl.TEXTURE_2D, gl.TEXTURE_MAG_FILTER, gl.LINEAR);
    gl.texParameteri(gl.TEXTURE_2D, gl.TEXTURE_WRAP_S, gl.CLAMP_TO_EDGE);
    gl.texParameteri(gl.TEXTURE_2D, gl.TEXTURE_WRAP_T, gl.CLAMP_TO_EDGE);
    if (!skyFbo) skyFbo = gl.createFramebuffer();
    gl.bindFramebuffer(gl.FRAMEBUFFER, skyFbo);
    gl.framebufferTexture2D(gl.FRAMEBUFFER, gl.COLOR_ATTACHMENT0, gl.TEXTURE_2D, skyTex, 0);
    gl.bindFramebuffer(gl.FRAMEBUFFER, null);
  }

  function setupGL() {
    gl = canvas.getContext('webgl2', opts) || canvas.getContext('webgl', opts) || canvas.getContext('experimental-webgl', opts);
    if (!gl) throw new Error('WebGL unavailable');
    parallel = gl.getExtension('KHR_parallel_shader_compile');
    timer = null;
    gpuN = 0;
    try {
      const desktop = window.matchMedia ? window.matchMedia('(pointer: fine)').matches : false;
      const ext = desktop && typeof WebGL2RenderingContext !== 'undefined' && gl instanceof WebGL2RenderingContext ? gl.getExtension('EXT_disjoint_timer_query_webgl2') : null;
      if (ext) timer = { ext, idle: [], busy: [] };
    } catch { timer = null; }
    if (!timer && !boostPx) boostOff = true;
    skyTex = null;
    skyFbo = null;
    scenes.clear();
    paintProg = null;
    if (paint) paint.destroy();
    paint = null;
    // Sky programs are created on first use (see skyProgram), so only the half the time of day
    // needs compiles at startup, and first in the queue (the time of day itself arrives just after
    // init, so the local clock picks it); the other follows once the scene is up.
    skyNight = null;
    skyLit = null;
    try {
      skyProgram(skyLitWeight(lightAt(hourFor('auto')).elevation) > 0.5, true);
    } catch { /* created on first draw instead */ }
    buffer = gl.createBuffer();
    gl.bindBuffer(gl.ARRAY_BUFFER, buffer);
    gl.bufferData(gl.ARRAY_BUFFER, new Float32Array([-1, -1, 3, -1, -1, 3]), gl.STATIC_DRAW);
    bindQuad();
    try {
      paint = createPaintEngine(gl, bindQuad, [...SKY_UNIFORMS, 'u_pulse', 'u_center']);
    } catch (err) {
      console.warn('[fx] painted scenes unavailable:', err);
      paint = null;
    }
    bindQuad();
    sceneProgram('none');
    if (sceneWanted !== 'none') sceneProgram(sceneWanted);
    setupTarget();
    gl.viewport(0, 0, width, height);
    watchCompiles();
  }

  function fail(err) {
    console.warn('[fx] background disabled:', err && err.message ? err.message : err);
    report(err);
    root.dataset.bg = 'off';
    destroyed = true;
    stopLoop();
  }

  function report(err) {
    try {
      options.onError?.(err);
    } catch { /* ignore */ }
  }

  /* ---------- scene switching ---------- */

  function startTransition(key, ms, now = performance.now()) {
    if (key === scene) return;
    scenePrev = sceneMix >= 0.5 ? scene : scenePrev;
    scene = key;
    sceneStart = now;
    sceneDur = reduced || !enabled || !(ms > 0) ? 0 : ms;
    sceneMix = sceneDur === 0 ? 1 : 0;
  }

  // Promotes the requested scene once compiled; a failed compile falls back to the plain sky.
  function settleScene(now) {
    if (sceneWanted === scene) return;
    const entry = sceneProgram(sceneWanted);
    if (sceneReady(entry)) {
      startTransition(sceneWanted, sceneWantedMs, now);
      resolveWaiters();
      // Now the other half of the sky, so blue hour can blend them whenever it comes.
      skyProgram(false, true);
      skyProgram(true, true);
    } else if (entry && entry.failed) {
      console.warn(`[fx] scene "${sceneWanted}" unavailable:`, entry.error?.message);
      report(entry.error);
      sceneWanted = scene;
      resolveWaiters();
    }
  }

  function resolveWaiters() {
    while (readyWaiters.length) readyWaiters.shift()();
  }

  // Which sky programs the sun's height needs: the night sky, the sunlit sky, or both (blended)
  // through blue hour. w: weight of the sunlit sky.
  function skyNeeds() {
    const w = skyLitWeight(tod.sunElev);
    return { w, night: w < 0.999, lit: w > 0.001 };
  }

  // The night or sunlit sky program, started compiling on first request when create is set.
  function skyProgram(lit, create) {
    if (create && gl && !contextLost) {
      if (lit && !skyLit) skyLit = createProgram(buildSkyShader('lit'), SKY_UNIFORMS);
      if (!lit && !skyNight) skyNight = createProgram(buildSkyShader('night'), SKY_UNIFORMS);
    }
    return lit ? skyLit : skyNight;
  }

  // True once the sky programs needed now (all: both) are compiled. create: start any that are
  // missing (draws and previews do; the compile watcher only waits on what exists).
  function skyReady(all = false, force = false, create = true) {
    const n = skyNeeds();
    const okN = !(all || n.night) || poll(skyProgram(false, create), force);
    const okL = !(all || n.lit) || poll(skyProgram(true, create), force);
    return okN && okL;
  }

  // Every sky program created so far has finished compiling.
  function skyIdle() {
    return (!skyNight || skyNight.ready || skyNight.failed || poll(skyNight)) && (!skyLit || skyLit.ready || skyLit.failed || poll(skyLit));
  }

  function skyFailed() {
    if (skyNight && skyNight.failed) return skyNight;
    if (skyLit && skyLit.failed) return skyLit;
    return null;
  }

  // Polls pending compiles even when no animation loop is running (reduced motion, previews).
  let skyShown = false;
  let skyAllShown = false;
  function watchCompiles() {
    clearTimeout(pollTimer);
    pollTimer = 0;
    if (destroyed || contextLost || !gl) return;
    const skyOk = skyReady(false, false, false);
    if (skyOk && sceneWanted === scene) {
      skyProgram(false, true);
      skyProgram(true, true);
    }
    const allOk = skyIdle();
    const bad = skyFailed();
    if (bad) {
      fail(bad.error);
      return;
    }
    if (!rafId) {
      const before = scene;
      settleScene(performance.now());
      // Only redraw when something new can be shown.
      if (scene !== before || (skyOk && !skyShown) || (allOk && !skyAllShown)) {
        skyShown = skyOk;
        skyAllShown = allOk;
        requestStill();
      }
    }
    if (!allOk || sceneWanted !== scene) pollTimer = setTimeout(watchCompiles, POLL_MS);
  }

  /* ---------- sizing & helpers ---------- */

  // Scene and sky sizes for a boost level (0 = standard caps, else the scene pixels allowed). The sky
  // follows the scene's resolution (as sharp on a high-DPR screen as on a 1x one, and dropping with
  // it on a slow GPU), capped on the long side.
  function sizesFor(bpx) {
    const cssW = Math.max(1, canvas.clientWidth || window.innerWidth);
    const cssH = Math.max(1, canvas.clientHeight || window.innerHeight);
    const maxPx = bpx > 0 ? bpx : MAX_SCENE_PIXELS;
    let scale = Math.min(window.devicePixelRatio || 1, bpx > 0 ? BOOST_DPR : MAX_DPR) * quality;
    if (cssW * cssH * scale * scale > maxPx) scale = Math.sqrt(maxPx / (cssW * cssH));
    const w = Math.max(2, Math.round(cssW * scale));
    const h = Math.max(2, Math.round(cssH * scale));
    const side = bpx > 0 ? BOOST_SKY_MAX_SIDE : SKY_MAX_SIDE;
    let sky = bpx > 0 ? BOOST_SKY_SCALE : SKY_SCALE;
    if (Math.max(w, h) * sky > side) sky = side / Math.max(w, h);
    return { w, h, sw: Math.max(2, Math.round(w * sky)), sh: Math.max(2, Math.round(h * sky)) };
  }

  function resize() {
    const s = sizesFor(boostPx);
    width = s.w;
    height = s.h;
    skyW = s.sw;
    skyH = s.sh;
    gpuGen++;
    gpuN = 0;
    if (canvas.width !== width) canvas.width = width;
    if (canvas.height !== height) canvas.height = height;
    if (gl && !contextLost && skyTex) {
      setupTarget();
      gl.viewport(0, 0, width, height);
    }
    requestStill();
  }

  let resizeTimer = 0;
  function onResize() {
    clearTimeout(resizeTimer);
    resizeTimer = setTimeout(resize, 120);
  }

  function ringCenter() {
    const el = document.getElementById('timer-ring');
    const vw = window.innerWidth || 1;
    const vh = window.innerHeight || 1;
    if (el) {
      const r = el.getBoundingClientRect();
      if (r.width > 0) return [clamp((r.left + r.width / 2) / vw, 0, 1), clamp(1 - (r.top + r.height / 2) / vh, 0, 1)];
    }
    return [0.5, 0.5];
  }

  function currentColors(now) {
    if (palDur <= 0) return palTo;
    const k = clamp((now - palStart) / palDur, 0, 1);
    if (k >= 1) {
      palDur = 0;
      colors = palTo.slice();
      return palTo;
    }
    const e = ease(k);
    for (let i = 0; i < colors.length; i++) colors[i] = lerp(palFrom[i], palTo[i], e);
    return colors;
  }

  function currentEnergy(now) {
    if (energyDur <= 0) return energyTo;
    const k = clamp((now - energyStart) / energyDur, 0, 1);
    if (k >= 1) {
      energyDur = 0;
      energy = energyTo;
      return energy;
    }
    energy = lerp(energyFrom, energyTo, ease(k));
    return energy;
  }

  function currentSceneMix(now) {
    if (sceneDur <= 0) return sceneMix;
    const k = clamp((now - sceneStart) / sceneDur, 0, 1);
    sceneMix = ease(k);
    if (k >= 1) {
      sceneDur = 0;
      sceneMix = 1;
    }
    return sceneMix;
  }

  function currentTod(now) {
    if (todDur <= 0) return tod;
    const k = clamp((now - todStart) / todDur, 0, 1);
    const e = ease(k);
    for (const key of TOD_KEYS) tod[key] = lerp(todFrom[key], todTo[key], e);
    if (k >= 1) todDur = 0;
    return tod;
  }

  function currentAurora(now) {
    if (auroraDur <= 0) return auroraTo;
    const k = clamp((now - auroraStart) / auroraDur, 0, 1);
    aurora = lerp(auroraFrom, auroraTo, ease(k));
    if (k >= 1) auroraDur = 0;
    return aurora;
  }

  function isAnimating() {
    return enabled && !reduced && !document.hidden && !contextLost && !destroyed;
  }

  /* ---------- drawing ---------- */

  function setShared(u, c, e, a, w, h) {
    gl.uniform1f(u.u_time, simTime);
    gl.uniform2f(u.u_res, w, h);
    gl.uniform3f(u.u_c0, c[0], c[1], c[2]);
    gl.uniform3f(u.u_c1, c[3], c[4], c[5]);
    gl.uniform3f(u.u_c2, c[6], c[7], c[8]);
    gl.uniform3f(u.u_c3, c[9], c[10], c[11]);
    gl.uniform3f(u.u_a0, c[12], c[13], c[14]);
    gl.uniform3f(u.u_a1, c[15], c[16], c[17]);
    gl.uniform3f(u.u_a2, c[18], c[19], c[20]);
    gl.uniform1f(u.u_energy, e);
    gl.uniform1f(u.u_progress, progressShown);
    gl.uniform1f(u.u_intensity, intensity);
    gl.uniform2f(u.u_mouse, mouse[0], mouse[1]);
    gl.uniform1f(u.u_aurora, a);
    gl.uniform1f(u.u_day, tod.day);
    gl.uniform1f(u.u_golden, tod.golden);
    gl.uniform1f(u.u_sunElev, tod.sunElev);
    gl.uniform2f(u.u_sun, tod.sunX, tod.sunY);
    gl.uniform1f(u.u_dawn, tod.dawn);
    gl.uniform1f(u.u_tod, tod.tod);
    gl.uniform2f(u.u_ring, ring[0], ring[1]);
  }

  function drawScene(entry, alpha, c, e, a, force) {
    const pe = entry.painted ? entry.prog : entry;
    const u = pe.uni;
    gl.useProgram(pe.program);
    setShared(u, c, e, a, width, height);
    gl.uniform1f(u.u_pulse, pulse);
    gl.uniform2f(u.u_center, pulseCenter[0], pulseCenter[1]);
    gl.uniform1i(u.u_skyTex, 0);
    gl.uniform1f(u.u_alpha, alpha);
    if (!entry.painted) {
      gl.drawArrays(gl.TRIANGLES, 0, 3);
      return;
    }
    // A painted scene: its bake on texture units 1-3, relit by the shared frame shader, then its
    // few moving sprites.
    const b = entry.bake;
    for (let i = 0; i < 3; i++) {
      gl.activeTexture(gl.TEXTURE1 + i);
      gl.bindTexture(gl.TEXTURE_2D, b.tex[i]);
    }
    gl.activeTexture(gl.TEXTURE4);
    gl.bindTexture(gl.TEXTURE_2D, b.sum || b.tex[0]);
    gl.activeTexture(gl.TEXTURE0);
    setLook(gl, u, b.look, width / height);
    gl.drawArrays(gl.TRIANGLES, 0, 3);
    if (entry.painting.animate) {
      const light = { day: tod.day, golden: tod.golden, elevation: tod.sunElev, sun: [tod.sunX, tod.sunY], dawn: tod.dawn > 0.5, hour: tod.tod, night: 1 - clamp((tod.day - 0.2) / 0.5, 0, 1), energy: e };
      paint.sprites(entry.painting, b, alpha, (su) => {
        setShared(su, c, e, a, width, height);
        gl.uniform1f(su.u_pulse, pulse);
        gl.uniform2f(su.u_center, pulseCenter[0], pulseCenter[1]);
      }, simTime, light, width, height, force);
      if (alpha < 1) {
        gl.enable(gl.BLEND);
        gl.blendFunc(gl.SRC_ALPHA, gl.ONE_MINUS_SRC_ALPHA);
      }
    }
  }

  /* ---------- GPU timing (boost) ---------- */

  // Begins timing a frame (a query pair: sky pass, scene pass) when a boost decision is pending or
  // a boost is in force; null otherwise.
  function timerBegin() {
    if (!timer || (boostOff && !boostPx) || timer.busy.length >= 4) return null;
    try {
      const q = timer.idle.pop() || { a: gl.createQuery(), b: gl.createQuery(), gen: 0 };
      q.gen = gpuGen;
      gl.beginQuery(timer.ext.TIME_ELAPSED_EXT, q.a);
      return q;
    } catch {
      timer = null;
      return null;
    }
  }

  function timerPoll() {
    if (!timer || !timer.busy.length) return;
    try {
      const disjoint = gl.getParameter(timer.ext.GPU_DISJOINT_EXT);
      while (timer.busy.length) {
        const q = timer.busy[0];
        if (!gl.getQueryParameter(q.b, gl.QUERY_RESULT_AVAILABLE)) break;
        timer.busy.shift();
        timer.idle.push(q);
        if (disjoint || q.gen !== gpuGen) continue;
        const a = gl.getQueryParameter(q.a, gl.QUERY_RESULT) / 1e6;
        const b = gl.getQueryParameter(q.b, gl.QUERY_RESULT) / 1e6;
        const k = gpuN < 20 ? 1 / (gpuN + 1) : 0.05;
        gpuSky += (a - gpuSky) * k;
        gpuScene += (b - gpuScene) * k;
        gpuN++;
      }
    } catch {
      timer = null;
      if (!boostPx) boostOff = true;
    }
  }

  // Grants a boost when the measured GPU cost leaves room for it, sized to that room; drops it (for
  // good) if a boosted frame later runs heavy, e.g. at night or after switching to a richer scene.
  function considerBoost() {
    if (!timer || gpuN < BOOST_SAMPLES || sceneDur > 0 || scene !== sceneWanted) return;
    const budget = Math.min(BOOST_MAX_MS, clamp(frameAvg, 6.9, 33) * BOOST_SHARE);
    if (boostPx) {
      if (gpuSky + gpuScene > budget * 1.6) {
        boostPx = 0;
        boostOff = true;
        resize();
      }
      return;
    }
    if (boostOff) return;
    boostOff = true; // one decision per session
    if (quality < 1) return;
    const lo = sizesFor(0);
    const hi = sizesFor(BOOST_SCENE_PIXELS);
    const kSky = (hi.sw * hi.sh) / (lo.sw * lo.sh);
    const loPx = lo.w * lo.h;
    const kScene = Math.min((hi.w * hi.h) / loPx, (budget - gpuSky * kSky) / Math.max(gpuScene, 0.01));
    if (kScene < 1 || (kSky < 1.05 && kScene < 1.05)) return;
    boostPx = Math.max(loPx, Math.floor(loPx * kScene * 0.95));
    boostOff = false;
    resize();
  }

  function drawSky(entry, c, e, a) {
    gl.useProgram(entry.program);
    setShared(entry.uni, c, e, a, skyW, skyH);
    gl.drawArrays(gl.TRIANGLES, 0, 3);
  }

  // timed: GPU-time this frame (animation loop); force: finish pending compiles first (stills).
  function draw(now, timed = false, force = false) {
    if (!gl || contextLost || destroyed) return;
    currentTod(now);
    if (!skyReady(false, force)) {
      const bad = skyFailed();
      if (bad) fail(bad.error);
      else if (!pollTimer && !rafId) pollTimer = setTimeout(watchCompiles, POLL_MS);
      return;
    }
    settleScene(now);
    const cur = scenes.get(scene);
    if (!sceneReady(cur, force)) return;
    if (sceneDur === 0) freeIdleBakes();
    const c = currentColors(now);
    const e = currentEnergy(now);
    const a = currentAurora(now);
    if (now - ringCheck > 1000) {
      ringCheck = now;
      ring = ringCenter();
    }

    // Pass 1: sky -> texture. Through blue hour the sunlit sky is blended over the night sky by its
    // weight (the alpha, the clear-sky fraction, blends with it to 1 - weight * cloud cover).
    // (In the animation loop the sky texture is only refreshed every SKY_INTERVAL_MS; stills and
    // previews always draw it.)
    const skyDue = !timed || !skyAt || now - skyAt >= SKY_INTERVAL_MS;
    const q = timed && skyDue ? timerBegin() : null;
    if (skyDue) {
      skyAt = now || 1;
      const sk = skyNeeds();
      gl.bindFramebuffer(gl.FRAMEBUFFER, skyFbo);
      gl.viewport(0, 0, skyW, skyH);
      gl.disable(gl.BLEND);
      if (sk.night) drawSky(skyNight, c, e, a);
      if (sk.lit) {
        if (sk.night) {
          gl.enable(gl.BLEND);
          gl.blendColor(0, 0, 0, sk.w);
          gl.blendFunc(gl.CONSTANT_ALPHA, gl.ONE_MINUS_CONSTANT_ALPHA);
        }
        drawSky(skyLit, c, e, a);
        gl.disable(gl.BLEND);
      }
    }
    if (q) {
      gl.endQuery(timer.ext.TIME_ELAPSED_EXT);
      gl.beginQuery(timer.ext.TIME_ELAPSED_EXT, q.b);
    }

    // Pass 2: scene(s) over the sky, to the canvas.
    gl.bindFramebuffer(gl.FRAMEBUFFER, null);
    gl.viewport(0, 0, width, height);
    gl.activeTexture(gl.TEXTURE0);
    gl.bindTexture(gl.TEXTURE_2D, skyTex);
    const mix = currentSceneMix(now);
    const prev = scenes.get(scenePrev);
    if (mix < 1 && scenePrev !== scene && drawable(prev)) {
      drawScene(prev, 1, c, e, a, force);
      gl.enable(gl.BLEND);
      gl.blendFunc(gl.SRC_ALPHA, gl.ONE_MINUS_SRC_ALPHA);
      drawScene(cur, mix, c, e, a, force);
      gl.disable(gl.BLEND);
    } else {
      drawScene(cur, 1, c, e, a, force);
    }
    if (q) {
      gl.endQuery(timer.ext.TIME_ELAPSED_EXT);
      timer.busy.push(q);
    }
  }

  function frame(ts) {
    rafId = 0;
    if (!isAnimating()) return;
    const dt = lastTs ? Math.min(0.1, (ts - lastTs) / 1000) : 0.016;
    lastTs = ts;
    const e = currentEnergy(ts);
    simTime += dt * (0.25 + 0.75 * e);
    progressShown += (progress - progressShown) * Math.min(1, dt * 3);
    if (pulse > 0) pulse = Math.max(0, pulse - dt / 1.8);
    mouse[0] += (mouseTarget[0] - mouse[0]) * Math.min(1, dt * 2);
    mouse[1] += (mouseTarget[1] - mouse[1]) * Math.min(1, dt * 2);
    timerPoll();
    draw(ts, true);
    adaptQuality(dt * 1000);
    considerBoost();
    rafId = requestAnimationFrame(frame);
  }

  // If frames stay slow (< ~40 fps) for a couple of seconds, render the scenery at a lower
  // resolution (a boost, if any, goes first, for good). Only steps down, so it never oscillates.
  function adaptQuality(ms) {
    if (ms <= 0 || ms > 250) return; // ignore tab switches / hitches
    frameAvg += (ms - frameAvg) * 0.05;
    slowFrames = frameAvg > 25 ? slowFrames + 1 : 0;
    if (slowFrames > 120 && (boostPx || quality > MIN_QUALITY)) {
      if (boostPx) {
        boostPx = 0;
        boostOff = true;
      } else {
        quality = Math.max(MIN_QUALITY, quality - 0.15);
      }
      slowFrames = 0;
      frameAvg = 16.7;
      resize();
    }
  }

  function startLoop() {
    if (rafId || !isAnimating()) return;
    lastTs = 0;
    rafId = requestAnimationFrame(frame);
  }

  function stopLoop() {
    if (rafId) cancelAnimationFrame(rafId);
    rafId = 0;
    lastTs = 0;
  }

  // Reduced motion / paused: draw one still frame when something changed.
  function requestStill() {
    if (destroyed || !enabled || contextLost || stillPending || rafId) return;
    stillPending = true;
    requestAnimationFrame((ts) => {
      stillPending = false;
      if (destroyed || !enabled || contextLost) return;
      settle();
      draw(ts);
    });
  }

  // Jumps every transition to its end state (still frames, previews).
  function settle() {
    palDur = 0;
    colors = palTo.slice();
    energyDur = 0;
    energy = energyTo;
    progressShown = progress;
    sceneDur = 0;
    sceneMix = 1;
    auroraDur = 0;
    aurora = auroraTo;
    todDur = 0;
    tod = { ...todTo };
    ring = ringCenter();
  }

  function onVisibility() {
    if (document.hidden) stopLoop();
    else if (reduced) requestStill();
    else startLoop();
  }

  function onMouse(ev) {
    mouseTarget = [ev.clientX / (window.innerWidth || 1), 1 - ev.clientY / (window.innerHeight || 1)];
  }

  function onLost(ev) {
    ev.preventDefault();
    contextLost = true;
    clearTimeout(pollTimer);
    stopLoop();
  }

  function onRestored() {
    try {
      contextLost = false;
      scene = 'none';
      scenePrev = 'none';
      setupGL();
      resize();
      if (reduced) requestStill();
      else startLoop();
    } catch (err) {
      fail(err);
    }
  }

  try {
    resize();
    setupGL();
  } catch (err) {
    fail(err);
    return makeNoop();
  }

  canvas.addEventListener('webglcontextlost', onLost);
  canvas.addEventListener('webglcontextrestored', onRestored);
  window.addEventListener('resize', onResize);
  document.addEventListener('visibilitychange', onVisibility);
  window.addEventListener('pointermove', onMouse, { passive: true });

  if (reduced) requestStill();
  else startLoop();

  return {
    setPalette(bgHex4, accentHex3, ms = 1400) {
      const next = flatten(bgHex4 || DEFAULT_BG, accentHex3 || DEFAULT_ACC);
      const now = performance.now();
      palFrom = currentColors(now).slice();
      palTo = next;
      palStart = now;
      palDur = reduced || !enabled ? 0 : Math.max(0, ms);
      if (palDur === 0) colors = next.slice();
      requestStill();
    },
    setEnergy(v, ms = 1200) {
      const now = performance.now();
      energyFrom = currentEnergy(now);
      energyTo = clamp(Number(v) || 0, 0, 1);
      energyStart = now;
      energyDur = reduced ? 0 : Math.max(0, ms);
      if (energyDur === 0) energy = energyTo;
      requestStill();
    },
    setProgress(p) {
      progress = clamp(Number(p) || 0, 0, 1);
      if (reduced) requestStill();
    },
    pulse(strength = 1) {
      if (reduced || !enabled) return;
      pulse = clamp(Math.max(pulse * 0.5, strength), 0, 1);
      pulseCenter = ringCenter();
      startLoop();
    },
    /**
     * Crossfades the landscape to scene `key` ('none' = sky only). If its program is still compiling,
     * the current view stays up and the new scene fades in as soon as it's ready.
     */
    setScene(key, ms = 1800) {
      const next = sceneKey(key);
      if (next === sceneWanted) return;
      sceneWanted = next;
      const entry = sceneProgram(next);
      const ready = entry && entry.painted ? drawable(entry) && entry.bake.w === width && entry.bake.h === height : poll(entry);
      sceneWantedMs = ready ? ms : Math.max(ms, REVEAL_MS);
      if (ready) {
        startTransition(next, ms);
        resolveWaiters();
      }
      watchCompiles();
      if (sceneDur > 0) startLoop();
      requestStill();
    },
    /**
     * Time of day from timeofday.js lightAt(): { day, golden, elevation, sun:[x,y], dawn, hour }.
     * Eased over `ms` (mode switches); minute-by-minute clock updates pass a short or zero ms.
     */
    setTimeOfDay(light, ms = 2500) {
      if (!light) return;
      const now = performance.now();
      todFrom = { ...currentTod(now) };
      todTo = {
        day: clamp(Number(light.day) || 0, 0, 1),
        golden: clamp(Number(light.golden) || 0, 0, 1),
        sunElev: clamp(Number(light.elevation) || 0, -1, 1),
        sunX: Number(light.sun?.[0]) || 0.5,
        sunY: Number(light.sun?.[1]) || -0.8,
        dawn: light.dawn ? 1 : 0,
        tod: Number(light.hour) || 0,
      };
      todStart = now;
      todDur = reduced || !enabled || !(ms > 0) ? 0 : ms;
      if (todDur === 0) tod = { ...todTo };
      requestStill();
    },
    /** Aurora curtain strength 0..1 (per theme), eased over `ms`. */
    setAurora(v, ms = 1800) {
      const now = performance.now();
      auroraFrom = currentAurora(now);
      auroraTo = clamp(Number.isFinite(Number(v)) ? Number(v) : 1, 0, 1);
      auroraStart = now;
      auroraDur = reduced || !enabled || !(ms > 0) ? 0 : ms;
      if (auroraDur === 0) aurora = auroraTo;
      requestStill();
    },
    /** Resolves once the requested scene's program is compiled (or failed). */
    whenReady() {
      // (The sky half for another time of day compiles when first drawn; renderNow() waits for it.)
      if (sceneWanted === scene && skyReady()) return Promise.resolve();
      return new Promise((resolve) => {
        readyWaiters.push(resolve);
        watchCompiles();
      }).then(() => new Promise((resolve) => {
        const check = () => (skyReady() || skyFailed() ? resolve() : setTimeout(check, POLL_MS));
        check();
      }));
    },
    /** Pins the animation clock (seconds); used for deterministic previews. */
    setTime(t) {
      if (Number.isFinite(t)) simTime = t;
      requestStill();
    },
    /** Draws one frame immediately with all transitions settled (previews / screenshots). */
    renderNow() {
      settle();
      draw(performance.now(), false, true);
    },
    setIntensity(v) {
      intensity = clamp(Number(v), 0, 1.5);
      if (!Number.isFinite(intensity)) intensity = 0.8;
      requestStill();
    },
    setEnabled(on) {
      enabled = !!on;
      if (!enabled) stopLoop();
      else if (reduced) requestStill();
      else startLoop();
    },
    setReducedMotion(on) {
      reduced = !!on;
      if (reduced) {
        stopLoop();
        pulse = 0;
        requestStill();
      } else startLoop();
    },
    destroy() {
      destroyed = true;
      stopLoop();
      clearTimeout(resizeTimer);
      clearTimeout(pollTimer);
      canvas.removeEventListener('webglcontextlost', onLost);
      canvas.removeEventListener('webglcontextrestored', onRestored);
      window.removeEventListener('resize', onResize);
      document.removeEventListener('visibilitychange', onVisibility);
      window.removeEventListener('pointermove', onMouse);
      try {
        if (gl) {
          if (skyNight) gl.deleteProgram(skyNight.program);
          if (skyLit) gl.deleteProgram(skyLit.program);
          for (const e of new Set(scenes.values())) {
            if (e.painted) {
              if (e.job) e.job.cancel();
              paint.free(e.bake);
            } else gl.deleteProgram(e.program);
          }
          if (paintProg) gl.deleteProgram(paintProg.program);
          if (paint) paint.destroy();
          if (buffer) gl.deleteBuffer(buffer);
          if (skyTex) gl.deleteTexture(skyTex);
          if (skyFbo) gl.deleteFramebuffer(skyFbo);
          if (timer) for (const q of [...timer.idle, ...timer.busy]) { gl.deleteQuery(q.a); gl.deleteQuery(q.b); }
        }
      } catch { /* context already gone */ }
    },
  };
}

function makeNoop() {
  const n = () => {};
  return {
    setPalette: n, setEnergy: n, setProgress: n, pulse: n, setScene: n, setAurora: n, setTimeOfDay: n, whenReady: () => Promise.resolve(),
    setTime: n, renderNow: n, setIntensity: n, setEnabled: n, setReducedMotion: n, destroy: n,
  };
}
