// BO switcher, theme toggle and file-format information popover.
window.ACTIVE_MODULE = 'relum';

$('#bTheme').onclick = () => {
  const root = document.documentElement;
  const dark = root.dataset.theme ? root.dataset.theme === 'dark' : matchMedia('(prefers-color-scheme:dark)').matches;
  root.dataset.theme = dark ? 'light' : 'dark';
  if (ROWS.length) render();
  if (typeof GX_STATE !== 'undefined' && GX_STATE.all.length) gxRenderDashboard();
  if (typeof CT_STATE !== 'undefined' && CT_STATE.all.length) ctRenderDashboard();
};

document.querySelectorAll('.tab').forEach(button => button.onclick = async () => {
  const module = button.dataset.tab;
  document.querySelectorAll('.tab').forEach(tab => {
    tab.classList.toggle('on', tab === button);
    tab.setAttribute('aria-selected', tab === button ? 'true' : 'false');
  });

  $('#viewRelum').classList.toggle('hide', module !== 'relum');
  $('#viewGalaxsys').classList.toggle('hide', module !== 'galaxsys');
  $('#viewCentrivo').classList.toggle('hide', module !== 'centrivo');
  $('#fmt-relum').classList.toggle('hide', module !== 'relum');
  $('#fmt-galaxsys').classList.toggle('hide', module !== 'galaxsys');
  $('#fmt-centrivo').classList.toggle('hide', module !== 'centrivo');

  const label = `${module === 'galaxsys' ? 'Galaxsys' : module === 'centrivo' ? 'Centrivo' : 'Relum'} file format`;
  $('#ib').setAttribute('aria-label', label);
  $('#ip').setAttribute('aria-label', label);
  window.ACTIVE_MODULE = module;

  if (module !== 'relum') {
    try { await loadView(module); }
    catch (error) { showError(`Could not open ${module}`, error); }
  }
  syncAppChrome();
  if (module === 'relum' && ROWS.length) Object.values(charts).forEach(chart => chart.resize());
  if (module === 'galaxsys' && GX_STATE.all.length) Object.values(GX_STATE.charts).forEach(chart => chart?.resize());
  if (module === 'centrivo' && CT_STATE.all.length) Object.values(CT_STATE.charts).forEach(chart => chart?.resize());
});

$('#ib').onclick = event => {
  event.stopPropagation();
  const open = $('#ip').classList.toggle('open');
  $('#ib').setAttribute('aria-expanded', open ? 'true' : 'false');
};
document.addEventListener('click', event => {
  if (!event.target.closest('.info')) {
    $('#ip').classList.remove('open');
    $('#ib').setAttribute('aria-expanded', 'false');
  }
});
document.addEventListener('keydown', event => {
  if (event.key === 'Escape') {
    $('#ip').classList.remove('open');
    $('#ib').setAttribute('aria-expanded', 'false');
  }
});
