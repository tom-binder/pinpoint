// pinpoint · optional Vite plugin (the proxy works without touching the project; this is the in-project variant).
//   import pinpoint from 'pinpoint/vite';
//   export default defineConfig({ plugins: [pinpoint({ store: 'reviews/pinpoint.json', lang: 'de' })] });
import path from 'node:path';
import { handle, injectTag } from './api.js';
import { DEFAULT_STORE } from './store.js';

export default function pinpoint({ store = DEFAULT_STORE, lang, notes } = {}) {
  let opts;
  const mw = (req, res, next) => handle(req, res, opts).then((done) => done || next(), next);
  return {
    name: 'pinpoint',
    apply: 'serve',
    configResolved(cfg) { opts = { store: path.resolve(cfg.root, store), lang, notes: notes && path.resolve(cfg.root, notes) }; },
    configureServer(server) { server.middlewares.use(mw); },
    configurePreviewServer(server) { server.middlewares.use(mw); },
    transformIndexHtml() {
      return [{ tag: 'script', attrs: { type: 'module', src: '/__pinpoint/client.js', ...(lang ? { 'data-lang': lang } : {}) }, injectTo: 'body' }];
    },
  };
}
export { injectTag };
