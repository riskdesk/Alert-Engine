// BO switcher, theme toggle and file-format information popover.
window.ACTIVE_MODULE = 'relum';
$('#bTheme').onclick = () => {
  const root = document.documentElement;
  const dark = root.dataset.theme ? root.dataset.theme === 'dark' : matchMedia('(prefers-color-scheme:dark)').matches;
  root.dataset.theme = dark ? 'light' : 'dark';
  if (ROWS.length) render();
  if (GX_STATE.all.length) gxRenderDashboard();
};

document.querySelectorAll('.tab').forEach(button => button.onclick = async () => {
  const isGalaxsys = button.dataset.tab === 'galaxsys';
  document.querySelectorAll('.tab').forEach(tab => {
    tab.classList.toggle('on', tab === button);
    tab.setAttribute('aria-selected', tab === button ? 'true' : 'false');
  });
  $('#viewRelum').classList.toggle('hide', isGalaxsys);
  $('#viewGalaxsys').classList.toggle('hide', !isGalaxsys);
  $('#fmt-relum').classList.toggle('hide', isGalaxsys);
  $('#fmt-galaxsys').classList.toggle('hide', !isGalaxsys);
  const label = `${isGalaxsys ? 'Galaxsys' : 'Relum'} file format`;
  $('#ib').setAttribute('aria-label', label);
  $('#ip').setAttribute('aria-label', label);
  window.ACTIVE_MODULE = isGalaxsys ? 'galaxsys' : 'relum';
  if (isGalaxsys) {
    try { await loadView('galaxsys'); }
    catch (error) { showError('Could not open Galaxsys', error); }
  }
  syncAppChrome();
  if (!isGalaxsys && ROWS.length) Object.values(charts).forEach(chart => chart.resize());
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
