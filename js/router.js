// Loads HTML view fragments from /pages into their containers (once per view).
const VIEWS = {
  relum: { el: 'viewRelum', file: 'relum.html', init: () => initAlerts() },
  galaxsys: { el: 'viewGalaxsys', file: 'galaxsys.html', init: () => initGalaxsys() },
  centrivo: { el: 'viewCentrivo', file: 'centrivo.html', init: () => initCentrivo() }
};
const loadedViews = {};
function loadView(id) {
  const view = VIEWS[id];
  if (!view) return Promise.reject(new Error(`Unknown view: ${id}`));
  if (!loadedViews[id]) loadedViews[id] = (async () => {
    let response;
    try { response = await fetch(new URL(`pages/${view.file}`, document.baseURI)); }
    catch (error) {
      throw Error(location.protocol === 'file:'
        ? 'Pages cannot be loaded from a local file. Open the tool through GitHub Pages or a local web server (python -m http.server).'
        : `Network error while loading pages/${view.file}.`);
    }
    if (!response.ok) throw Error(`Could not load pages/${view.file} (HTTP ${response.status}).`);
    document.getElementById(view.el).innerHTML = await response.text();
    view.init?.();
  })().catch(error => { delete loadedViews[id]; throw error; });
  return loadedViews[id];
}
