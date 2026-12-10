// Paints a scene off the main thread: runs a painting's paint() here and posts its dab batches back
// for the engine to draw, so even a very detailed painting never stalls the page while it bakes.

import { Painter, STRIDE } from './kit.js';

self.onmessage = async (ev) => {
  const { id, url, env } = ev.data;
  try {
    const t0 = performance.now();
    const painting = (await import(url)).default;
    const painter = new Painter(env, (buf, count, mode) => {
      const chunk = buf.slice(0, count * STRIDE);
      self.postMessage({ id, chunk, count, mode }, [chunk]);
    });
    const it = painting.paint(painter, env);
    if (it && typeof it.next === 'function') while (!it.next().done) { /* run through the yields */ }
    painter.flush();
    const look = typeof painting.look === 'function' ? painting.look(env) : painting.look;
    self.postMessage({ id, done: true, look: look || null, dabs: painter.total, ms: performance.now() - t0 });
  } catch (err) {
    self.postMessage({ id, error: String((err && err.message) || err) });
  }
};
