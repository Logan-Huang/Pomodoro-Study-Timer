// The scenery: each theme's landscape is a painting (see ../paint/), baked once out of brush dabs
// and relit every frame. Paintings are big, so each is loaded only when its theme is shown.

export const SCENE_KEYS = ['alpine', 'glacier', 'forest', 'coast', 'desert', 'sakura'];

/** Normalizes a scene key; anything unknown (or 'none') means sky only. */
export function sceneKey(key) {
  return SCENE_KEYS.includes(key) ? key : 'none';
}

const loading = new Map();

/** Loads a scene's painting (once). Resolves to the painting module's default export. */
export function loadPainting(key) {
  let p = loading.get(key);
  if (!p) {
    p = import(`./${key}.js`).then((m) => {
      const painting = m.default;
      if (!painting || painting.key !== key || typeof painting.paint !== 'function') throw new Error(`painting "${key}" is missing`);
      return painting;
    });
    loading.set(key, p);
  }
  return p;
}
