// The paint engine: bakes a painting (paintings/*.js) into three material textures by stamping
// its brush dabs as instanced quads, a slice at a time so a big painting never stalls a frame, and
// draws a painting's few moving sprites over the finished frame. The frame shader that relights
// the bake is in composite.js; background.js owns the frame.

import { buildAtlas } from './brush.js';
import { Painter, STRIDE, CHUNK, MODE, rgb } from './kit.js';
import { PAINT_LIGHT, SPRITE_MAIN, BRUSH_GLSL, LOOK_DEFAULTS, PAINT_UNIFORMS } from './composite.js';
import { VERT, buildSpriteShader } from '../shader.js';

const PRECISION = `
#ifdef GL_FRAGMENT_PRECISION_HIGH
precision highp float;
#else
precision mediump float;
#endif
`;

const VS = `
attribute vec2 a_corner;
attribute vec4 a_ou;   // centre, half-axis across
attribute vec2 a_v;    // half-axis base to tip
attribute vec4 a_m0;   // sprite, alpha, distance, flags
attribute vec4 a_c0;   // base colour, lit
attribute vec4 a_c1;   // tip colour, translucency
attribute vec4 a_m1;   // nx, ny, lamp, grain
uniform vec2 u_scale;
uniform float u_h;     // pixels per unit
varying vec2 v_q;
varying vec3 v_px;
varying vec2 v_uv;
varying vec3 v_f;
#ifdef PT_DYN
varying vec4 v_c0;
varying vec4 v_c1;
varying vec3 v_m1;
varying vec3 v_m2;
#else
uniform mediump float u_target;
varying vec4 v_a;
varying vec4 v_b;
#endif
void main() {
  vec2 p = a_ou.xy + a_corner.x * a_ou.zw + a_corner.y * a_v;
  gl_Position = vec4(p.x * u_scale.x, p.y * 2.0 - 1.0, 0.0, 1.0);
  v_q = a_corner;
  // Pixels per unit of q across each axis and across the diagonal (exact for any parallelogram).
  vec2 pu = a_ou.zw * u_h;
  vec2 pv = a_v * u_h;
  float det = abs(pu.x * pv.y - pu.y * pv.x);
  v_px = det / max(vec3(length(pv), length(pu), length(pu - pv)), vec3(1e-4));
  float spr = floor(a_m0.x * 255.0 + 0.5);
  v_uv = (vec2(mod(spr, 8.0), floor(spr / 8.0)) + 0.5 + vec2(a_corner.x, -a_corner.y) * 0.5) / 8.0;
  float fl = floor(a_m0.w * 255.0 + 0.5);
  v_f = vec3(mod(fl, 2.0), mod(floor(fl * 0.5), 2.0), a_m1.w);
#ifdef PT_DYN
  v_c0 = vec4(a_c0.rgb, a_m0.y);
  v_c1 = vec4(a_c1.rgb, spr);
  v_m1 = vec3(a_m1.xy, a_m0.z);
  v_m2 = vec3(a_c0.a, a_c1.a, a_m1.z);
#else
  vec3 g = u_target < 0.5 ? a_c0.rgb : (u_target < 1.5 ? vec3(a_m1.xy, a_m0.z) : vec3(a_c0.a, a_c1.a, a_m1.z));
  v_a = vec4(g, a_m0.y);
  v_b = vec4(a_c1.rgb, spr);
#endif
}
`;

const BAKE_FS = `
uniform mediump float u_target;
varying vec2 v_q;
varying vec3 v_px;
varying vec2 v_uv;
varying vec3 v_f;
varying vec4 v_a;
varying vec4 v_b;
${BRUSH_GLSL}
void main() {
  float cov;
  float tone;
  pt_cover(v_q, v_uv, v_b.a, v_f.x, v_px, cov, tone);
  float a = cov * v_a.a;
  vec3 val = v_a.rgb;
  if (u_target < 0.5) {
    float g = v_f.y > 0.5 ? clamp(length(v_q), 0.0, 1.0) : v_q.y * 0.5 + 0.5;
    val = clamp(mix(v_a.rgb, v_b.rgb, g) * (1.0 + (tone - 0.5) * 1.2 * v_f.z), 0.0, 1.0);
  }
  gl_FragColor = vec4(val * a, a);
}
`;

// The bake's summary: coverage and lamp light averaged down to 1/8 size, then blurred. The frame
// shader marches light shafts through it and takes the lamps' glow from it, a few cheap reads of a
// small texture instead of many scattered reads of the full-size bake.
const SUM_FS = `
precision mediump float;
uniform sampler2D u_a;
uniform sampler2D u_b;
uniform vec2 u_px;
uniform vec2 u_size;
void main() {
  vec2 uv = gl_FragCoord.xy / u_size;
  float cov = 0.0;
  float em = 0.0;
  for (int j = 0; j < 4; j++) {
    for (int i = 0; i < 4; i++) {
      vec2 o = (vec2(float(i), float(j)) - 1.5) * 2.0 * u_px;
      cov += texture2D(u_a, uv + o).a;
      em += texture2D(u_b, uv + o).b;
    }
  }
  gl_FragColor = vec4(cov / 16.0, em / 16.0, 0.0, 1.0);
}
`;

const BLUR_FS = `
precision mediump float;
uniform sampler2D u_a;
uniform vec2 u_px;
uniform vec2 u_size;
void main() {
  vec2 uv = gl_FragCoord.xy / u_size;
  vec4 s = texture2D(u_a, uv) * 0.227;
  s += (texture2D(u_a, uv + u_px * 1.385) + texture2D(u_a, uv - u_px * 1.385)) * 0.316;
  s += (texture2D(u_a, uv + u_px * 3.231) + texture2D(u_a, uv - u_px * 3.231)) * 0.070;
  gl_FragColor = s;
}
`;

const SUM_SCALE = 8;

const ATTRS = ['a_corner', 'a_ou', 'a_v', 'a_m0', 'a_c0', 'a_c1', 'a_m1'];

// What each MODE writes: targets, colour mask, and whether it lays new paint (else it retouches).
const WRITES = [
  { t: [0, 1, 2], mask: [true, true, true, true], over: true }, // PAINT
  { t: [0], mask: [true, true, true, false] }, // GLAZE
  { t: [2], mask: [true, false, false, false] }, // LIGHT
  { t: [2], mask: [false, false, true, false] }, // GLOW
  { t: [1], mask: [false, false, true, false] }, // DEPTH
  { t: [2], mask: [false, true, false, false] }, // TRANS
];

/** A painting's look with defaults filled in. */
export function resolveLook(look) {
  return { ...LOOK_DEFAULTS, ...(look || {}) };
}

/** Sets the u_p* uniforms (and the bake's texture units 1-3) for a look. */
export function setLook(gl, u, look, aspect) {
  const tint = rgb(look.waterTint);
  const lamp = rgb(look.lamp);
  const m = look.moon;
  gl.uniform1i(u.u_g0, 1);
  gl.uniform1i(u.u_g1, 2);
  gl.uniform1i(u.u_g2, 3);
  gl.uniform1i(u.u_gs, 4);
  gl.uniform4f(u.u_pWater, look.water, look.ripple, look.waves, look.mirror);
  gl.uniform4f(u.u_pTint, tint[0], tint[1], tint[2], look.waterBody);
  gl.uniform4f(u.u_pHaze, look.haze, look.hazeAt, look.hazeGold, look.nightLift);
  gl.uniform4f(u.u_pFx, look.sway, look.rays, look.bloom, look.lampGlow);
  gl.uniform4f(u.u_pLamp, lamp[0], lamp[1], lamp[2], look.flicker);
  if (m) gl.uniform4f(u.u_pMoon, 0.5 + m[0] / aspect, m[1], m[2] || 0.03, m[3] === undefined ? 1 : m[3]);
  else gl.uniform4f(u.u_pMoon, 0.7, 0.9, 0, 0.6);
  gl.uniform4f(u.u_pGrade, look.saturation, 0, look.exposure, look.shade);
}

/**
 * @param {WebGLRenderingContext|WebGL2RenderingContext} gl
 * @param {() => void} restore rebinds the caller's full-screen triangle after we used the attributes
 * @param {string[]} sharedUniforms uniform names the caller sets on the sprite program
 * @returns the engine, or null where instanced drawing is unavailable
 */
export function createPaintEngine(gl, restore, sharedUniforms) {
  const gl2 = typeof WebGL2RenderingContext !== 'undefined' && gl instanceof WebGL2RenderingContext;
  const inst = gl2 ? null : gl.getExtension('ANGLE_instanced_arrays');
  if (!gl2 && !inst) return null;
  const parallel = gl.getExtension('KHR_parallel_shader_compile');
  const divisor = (loc, n) => (gl2 ? gl.vertexAttribDivisor(loc, n) : inst.vertexAttribDivisorANGLE(loc, n));
  const drawInst = (n) => (gl2 ? gl.drawArraysInstanced(gl.TRIANGLE_STRIP, 0, 4, n) : inst.drawArraysInstancedANGLE(gl.TRIANGLE_STRIP, 0, 4, n));

  function program(vsSrc, fsSrc, names, attrs = ATTRS) {
    const vs = gl.createShader(gl.VERTEX_SHADER);
    gl.shaderSource(vs, vsSrc);
    gl.compileShader(vs);
    const fs = gl.createShader(gl.FRAGMENT_SHADER);
    gl.shaderSource(fs, fsSrc);
    gl.compileShader(fs);
    const prog = gl.createProgram();
    gl.attachShader(prog, vs);
    gl.attachShader(prog, fs);
    attrs.forEach((n, i) => gl.bindAttribLocation(prog, i, n));
    gl.linkProgram(prog);
    const e = { prog, uni: null, ready: false, failed: false, error: null };
    e.poll = (force) => {
      if (e.ready || e.failed) return e.ready;
      if (parallel && !force && !gl.getProgramParameter(prog, parallel.COMPLETION_STATUS_KHR)) return false;
      if (!gl.getProgramParameter(prog, gl.LINK_STATUS)) {
        e.failed = true;
        e.error = new Error('Paint shader failed: ' + (gl.getShaderInfoLog(vs) || gl.getShaderInfoLog(fs) || gl.getProgramInfoLog(prog) || 'unknown error'));
        console.warn('[fx]', e.error.message);
        return false;
      }
      e.uni = {};
      for (const n of names) e.uni[n] = gl.getUniformLocation(prog, n);
      gl.deleteShader(vs);
      gl.deleteShader(fs);
      e.ready = true;
      return true;
    };
    return e;
  }

  const bakeProg = program(VS, PRECISION + BAKE_FS, ['u_scale', 'u_h', 'u_target', 'u_atlas']);
  const sumProg = program(VERT, SUM_FS, ['u_a', 'u_b', 'u_px', 'u_size'], ['a_pos']);
  const blurProg = program(VERT, BLUR_FS, ['u_a', 'u_px', 'u_size'], ['a_pos']);
  // (Compiled up front, in the background, so a scene's moving sprites are there from its first frame.)
  const spriteProg = program('#define PT_DYN\n' + VS, buildSpriteShader(PAINT_LIGHT, BRUSH_GLSL + SPRITE_MAIN), [...sharedUniforms, ...PAINT_UNIFORMS, 'u_skyTex', 'u_atlas', 'u_alpha', 'u_scale', 'u_h']);

  const cornerBuf = gl.createBuffer();
  gl.bindBuffer(gl.ARRAY_BUFFER, cornerBuf);
  gl.bufferData(gl.ARRAY_BUFFER, new Float32Array([-1, -1, 1, -1, -1, 1, 1, 1]), gl.STATIC_DRAW);
  const instBuf = gl.createBuffer();
  gl.bindBuffer(gl.ARRAY_BUFFER, instBuf);
  gl.bufferData(gl.ARRAY_BUFFER, CHUNK * STRIDE, gl.DYNAMIC_DRAW);

  const atlases = new Map(); // painting key -> texture
  function atlasFor(painting) {
    let tex = atlases.get(painting.key);
    if (tex) return tex;
    tex = gl.createTexture();
    gl.bindTexture(gl.TEXTURE_2D, tex);
    gl.pixelStorei(gl.UNPACK_PREMULTIPLY_ALPHA_WEBGL, true);
    gl.texImage2D(gl.TEXTURE_2D, 0, gl.LUMINANCE_ALPHA, gl.LUMINANCE_ALPHA, gl.UNSIGNED_BYTE, buildAtlas(painting.sprites));
    gl.pixelStorei(gl.UNPACK_PREMULTIPLY_ALPHA_WEBGL, false);
    gl.generateMipmap(gl.TEXTURE_2D);
    gl.texParameteri(gl.TEXTURE_2D, gl.TEXTURE_MIN_FILTER, gl.LINEAR_MIPMAP_LINEAR);
    gl.texParameteri(gl.TEXTURE_2D, gl.TEXTURE_MAG_FILTER, gl.LINEAR);
    gl.texParameteri(gl.TEXTURE_2D, gl.TEXTURE_WRAP_S, gl.CLAMP_TO_EDGE);
    gl.texParameteri(gl.TEXTURE_2D, gl.TEXTURE_WRAP_T, gl.CLAMP_TO_EDGE);
    atlases.set(painting.key, tex);
    return tex;
  }

  function bindAttrs() {
    gl.bindBuffer(gl.ARRAY_BUFFER, cornerBuf);
    gl.enableVertexAttribArray(0);
    gl.vertexAttribPointer(0, 2, gl.FLOAT, false, 0, 0);
    divisor(0, 0);
    gl.bindBuffer(gl.ARRAY_BUFFER, instBuf);
    const at = (loc, size, type, norm, off) => {
      gl.enableVertexAttribArray(loc);
      gl.vertexAttribPointer(loc, size, type, norm, STRIDE, off);
      divisor(loc, 1);
    };
    at(1, 4, gl.FLOAT, false, 0);
    at(2, 2, gl.FLOAT, false, 16);
    at(3, 4, gl.UNSIGNED_BYTE, true, 24);
    at(4, 4, gl.UNSIGNED_BYTE, true, 28);
    at(5, 4, gl.UNSIGNED_BYTE, true, 32);
    at(6, 4, gl.UNSIGNED_BYTE, true, 36);
  }

  function unbindAttrs() {
    for (let i = 1; i < ATTRS.length; i++) {
      divisor(i, 0);
      gl.disableVertexAttribArray(i);
    }
    gl.colorMask(true, true, true, true);
    gl.disable(gl.BLEND);
    gl.bindFramebuffer(gl.FRAMEBUFFER, null);
    gl.activeTexture(gl.TEXTURE0);
    restore();
  }

  function upload(buf, count) {
    gl.bindBuffer(gl.ARRAY_BUFFER, instBuf);
    gl.bufferSubData(gl.ARRAY_BUFFER, 0, new Uint8Array(buf, 0, count * STRIDE));
  }

  const smallTex = (w, h) => {
    const t = gl.createTexture();
    gl.bindTexture(gl.TEXTURE_2D, t);
    gl.texImage2D(gl.TEXTURE_2D, 0, gl.RGBA, w, h, 0, gl.RGBA, gl.UNSIGNED_BYTE, null);
    gl.texParameteri(gl.TEXTURE_2D, gl.TEXTURE_MIN_FILTER, gl.LINEAR);
    gl.texParameteri(gl.TEXTURE_2D, gl.TEXTURE_MAG_FILTER, gl.LINEAR);
    gl.texParameteri(gl.TEXTURE_2D, gl.TEXTURE_WRAP_S, gl.CLAMP_TO_EDGE);
    gl.texParameteri(gl.TEXTURE_2D, gl.TEXTURE_WRAP_T, gl.CLAMP_TO_EDGE);
    return t;
  };

  // Builds the bake's summary texture (see SUM_FS). Uses the caller's full-screen triangle.
  function summarize(tex, w, h) {
    if (!sumProg.poll(true) || !blurProg.poll(true)) return null;
    const sw = Math.max(2, Math.round(w / SUM_SCALE));
    const sh = Math.max(2, Math.round(h / SUM_SCALE));
    const a = smallTex(sw, sh);
    const b = smallTex(sw, sh);
    const fbo = gl.createFramebuffer();
    const into = (t) => {
      gl.bindFramebuffer(gl.FRAMEBUFFER, fbo);
      gl.framebufferTexture2D(gl.FRAMEBUFFER, gl.COLOR_ATTACHMENT0, gl.TEXTURE_2D, t, 0);
    };
    gl.disable(gl.BLEND);
    gl.colorMask(true, true, true, true);
    gl.viewport(0, 0, sw, sh);
    restore();
    gl.useProgram(sumProg.prog);
    gl.activeTexture(gl.TEXTURE1);
    gl.bindTexture(gl.TEXTURE_2D, tex[2]);
    gl.activeTexture(gl.TEXTURE0);
    gl.bindTexture(gl.TEXTURE_2D, tex[0]);
    gl.uniform1i(sumProg.uni.u_a, 0);
    gl.uniform1i(sumProg.uni.u_b, 1);
    gl.uniform2f(sumProg.uni.u_px, 1 / w, 1 / h);
    gl.uniform2f(sumProg.uni.u_size, sw, sh);
    into(a);
    gl.drawArrays(gl.TRIANGLES, 0, 3);
    gl.useProgram(blurProg.prog);
    gl.uniform1i(blurProg.uni.u_a, 0);
    gl.uniform2f(blurProg.uni.u_size, sw, sh);
    for (let i = 0; i < 2; i++) {
      gl.bindTexture(gl.TEXTURE_2D, a);
      gl.uniform2f(blurProg.uni.u_px, 1 / sw, 0);
      into(b);
      gl.drawArrays(gl.TRIANGLES, 0, 3);
      gl.bindTexture(gl.TEXTURE_2D, b);
      gl.uniform2f(blurProg.uni.u_px, 0, 1 / sh);
      into(a);
      gl.drawArrays(gl.TRIANGLES, 0, 3);
    }
    gl.bindFramebuffer(gl.FRAMEBUFFER, null);
    gl.deleteFramebuffer(fbo);
    gl.deleteTexture(b);
    return a;
  }

  const envFor = (w, h) => {
    const W = w / h;
    return { W, x0: -W / 2, x1: W / 2, px: 1 / h, aspect: W, portrait: W < 0.8, wide: W > 2 };
  };

  // The painting worker (paint/worker.js), created on first use; null where it cannot run.
  let worker;
  let jobSeq = 0;
  const remotes = new Map(); // job id -> { queue, done, look, dabs, ms, error }
  function startRemote(painting, env) {
    if (worker === undefined) {
      try {
        worker = new Worker(new URL('./worker.js', import.meta.url), { type: 'module' });
        worker.onmessage = (ev) => {
          const m = ev.data;
          const r = remotes.get(m.id);
          if (!r) return;
          if (m.chunk) r.queue.push(m);
          else if (m.done) Object.assign(r, { done: true, look: m.look, dabs: m.dabs, ms: m.ms });
          else if (m.error) r.error = m.error;
        };
        worker.onerror = (ev) => {
          ev.preventDefault?.();
          worker = null;
          for (const r of remotes.values()) r.error = 'worker unavailable';
        };
      } catch {
        worker = null;
      }
    }
    if (!worker) return null;
    const id = ++jobSeq;
    const r = {
      queue: [], done: false, look: null, dabs: 0, ms: 0, error: null,
      drop: () => {
        if (!remotes.delete(id) || r.done || r.error || !worker) return;
        worker.terminate();
        worker = undefined;
        for (const o of remotes.values()) o.error = 'worker restarted';
      },
    };
    remotes.set(id, r);
    worker.postMessage({ id, url: new URL(`../paintings/${painting.key}.js`, import.meta.url).href, env });
    return r;
  }

  /**
   * Starts painting `painting` at w x h. Call step(ms) until it returns true; then `result` is the
   * bake ({ tex, w, h, look }) or `failed` is set.
   */
  function bake(painting, w, h) {
    const tex = [];
    const fbo = [];
    for (let i = 0; i < 3; i++) {
      const t = smallTex(w, h);
      const f = gl.createFramebuffer();
      gl.bindFramebuffer(gl.FRAMEBUFFER, f);
      gl.framebufferTexture2D(gl.FRAMEBUFFER, gl.COLOR_ATTACHMENT0, gl.TEXTURE_2D, t, 0);
      tex.push(t);
      fbo.push(f);
    }
    const clear = () => {
      gl.colorMask(true, true, true, true);
      gl.clearColor(0, 0, 0, 0);
      for (const f of fbo) {
        gl.bindFramebuffer(gl.FRAMEBUFFER, f);
        gl.clear(gl.COLOR_BUFFER_BIT);
      }
      gl.bindFramebuffer(gl.FRAMEBUFFER, null);
    };
    clear();
    const env = envFor(w, h);
    const draw = (buf, count, mode) => {
      const wr = WRITES[mode] || WRITES[0];
      upload(buf, count);
      if (wr.over) gl.blendFunc(gl.ONE, gl.ONE_MINUS_SRC_ALPHA);
      else gl.blendFuncSeparate(gl.DST_ALPHA, gl.ONE_MINUS_SRC_ALPHA, gl.ZERO, gl.ONE);
      gl.colorMask(wr.mask[0], wr.mask[1], wr.mask[2], wr.mask[3]);
      for (const t of wr.t) {
        gl.bindFramebuffer(gl.FRAMEBUFFER, fbo[t]);
        gl.uniform1f(bakeProg.uni.u_target, t);
        drawInst(count);
      }
    };
    const begin = () => {
      gl.useProgram(bakeProg.prog);
      gl.activeTexture(gl.TEXTURE0);
      gl.bindTexture(gl.TEXTURE_2D, atlasFor(painting));
      gl.uniform1i(bakeProg.uni.u_atlas, 0);
      gl.uniform2f(bakeProg.uni.u_scale, 2 / env.W, 2);
      gl.uniform1f(bakeProg.uni.u_h, h);
      gl.viewport(0, 0, w, h);
      gl.enable(gl.BLEND);
      bindAttrs();
    };
    const job = { w, h, result: null, failed: null, dabs: 0, ms: 0, via: 'main' };
    const finish = (err, look) => {
      for (const f of fbo) gl.deleteFramebuffer(f);
      if (err) {
        for (const t of tex) gl.deleteTexture(t);
        job.failed = err;
      } else {
        job.result = { tex, sum: summarize(tex, w, h), w, h, look: resolveLook(look), env };
      }
    };

    // Off the main thread when possible: the worker paints, we only draw what it sends.
    let remote = null;
    let asked = false;
    // On the main thread otherwise (no worker, or the whole bake is wanted right now).
    let painter = null;
    let iter = null;
    const local = (budgetMs, t0) => {
      let done = false;
      let error = null;
      try {
        if (!painter) {
          painter = new Painter(env, draw);
          const r = painting.paint(painter, env);
          iter = r && typeof r.next === 'function' ? r : null;
        }
        while (iter) {
          if (iter.next().done) iter = null;
          else if (performance.now() - t0 > budgetMs) break;
        }
        if (!iter) {
          painter.flush();
          done = true;
        }
      } catch (err) {
        error = err;
        done = true;
      }
      if (done) job.dabs = painter ? painter.total : 0;
      return { done, error };
    };

    job.cancel = () => {
      if (remote) remote.drop();
      if (!job.result && !job.failed) finish(new Error('cancelled'));
    };
    job.step = (budgetMs) => {
      if (job.result || job.failed) return true;
      if (!bakeProg.poll(true)) {
        finish(bakeProg.error || new Error('paint shader unavailable'));
        return true;
      }
      if (!asked) {
        asked = true;
        if (budgetMs !== Infinity) remote = startRemote(painting, env);
      }
      if (remote && (remote.error || budgetMs === Infinity)) {
        // The worker failed, or the bake is wanted now: start over here.
        remote.drop();
        remote = null;
        clear();
      }
      if (remote && !remote.queue.length && !remote.done) return false;
      const t0 = performance.now();
      begin();
      let done = false;
      let error = null;
      let look = null;
      if (remote) {
        while (remote.queue.length) {
          const c = remote.queue.shift();
          draw(c.chunk, c.count, c.mode);
          if (performance.now() - t0 > budgetMs) break;
        }
        if (remote.done && !remote.queue.length) {
          done = true;
          look = remote.look;
          job.dabs = remote.dabs;
          job.via = 'worker';
          job.ms += remote.ms;
          remote.drop();
        }
      } else {
        ({ done, error } = local(budgetMs, t0));
        if (done && !error) {
          try {
            look = typeof painting.look === 'function' ? painting.look(env) : painting.look;
          } catch (err) {
            error = err;
          }
        }
      }
      unbindAttrs();
      job.ms += performance.now() - t0;
      if (done) finish(error, look);
      return done;
    };
    return job;
  }

  function free(b) {
    if (b && b.tex) for (const t of b.tex) gl.deleteTexture(t);
    if (b && b.sum) gl.deleteTexture(b.sum);
  }

  /**
   * Draws a painting's moving sprites (its animate(D, env, t, light)) over the frame just drawn.
   * setShared(u) sets the caller's uniforms; MODE.GLOW batches add light instead of covering.
   * force: wait for the sprite program to compile (stills and previews) instead of skipping.
   */
  function sprites(painting, b, alpha, setShared, time, light, w, h, force) {
    if (!spriteProg.poll(force)) return;
    const u = spriteProg.uni;
    gl.useProgram(spriteProg.prog);
    setShared(u);
    setLook(gl, u, b.look, w / h);
    gl.uniform1i(u.u_skyTex, 0);
    gl.uniform1i(u.u_atlas, 4);
    gl.uniform1f(u.u_alpha, alpha);
    gl.uniform2f(u.u_scale, 2 / b.env.W, 2);
    gl.uniform1f(u.u_h, h);
    gl.activeTexture(gl.TEXTURE4);
    gl.bindTexture(gl.TEXTURE_2D, atlasFor(painting));
    gl.activeTexture(gl.TEXTURE0);
    gl.enable(gl.BLEND);
    bindAttrs();
    const emit = (buf, count, mode) => {
      upload(buf, count);
      if (mode === MODE.GLOW) gl.blendFunc(gl.SRC_ALPHA, gl.ONE);
      else gl.blendFuncSeparate(gl.SRC_ALPHA, gl.ONE_MINUS_SRC_ALPHA, gl.ONE, gl.ONE_MINUS_SRC_ALPHA);
      drawInst(count);
    };
    if (!b.live) b.live = new Painter(b.env, emit);
    b.live.emit = emit;
    b.live.m = MODE.PAINT;
    try {
      painting.animate(b.live, b.env, time, light);
      b.live.flush();
    } catch (err) {
      b.live.n = 0;
      if (!painting.animateWarned) {
        painting.animateWarned = true;
        console.warn(`[fx] painting "${painting.key}" animate failed:`, err);
      }
    }
    unbindAttrs();
  }

  function destroy() {
    try {
      gl.deleteProgram(bakeProg.prog);
      gl.deleteProgram(sumProg.prog);
      gl.deleteProgram(blurProg.prog);
      gl.deleteProgram(spriteProg.prog);
      gl.deleteBuffer(cornerBuf);
      gl.deleteBuffer(instBuf);
      for (const t of atlases.values()) gl.deleteTexture(t);
      if (worker) worker.terminate();
    } catch { /* context already gone */ }
  }

  return { bake, free, sprites, destroy };
}
