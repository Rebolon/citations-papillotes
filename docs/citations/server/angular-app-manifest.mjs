
export default {
  bootstrap: () => import('./main.server.mjs').then(m => m.default),
  inlineCriticalCss: true,
  routes: undefined,
  assets: new Map([
['index.csr.html', {size: 4299, hash: '96a2e16c920f6230e5f8e51f66ded81108a4d5fd56aaca7e6152c144526ed934', text: () => import('./assets-chunks/index_csr_html.mjs').then(m => m.default)}], 
['index.server.html', {size: 3181, hash: 'fc232a05677f8a6043af1491c7af0805e475b5bdc344804c17d4cd3b39823c4c', text: () => import('./assets-chunks/index_server_html.mjs').then(m => m.default)}], 
['styles-ZFFCLQVE.css', {size: 8750, hash: 'DIqrMPV3LYE', text: () => import('./assets-chunks/styles-ZFFCLQVE_css.mjs').then(m => m.default)}]
]),
  locale: undefined,
};
