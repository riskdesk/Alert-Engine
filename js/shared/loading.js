// Status line and loading overlay (#ov) with progress bar.
const status = text => $('#status').textContent = text;
function loading(title, sub = '', pct = null) {
  $('#ov').classList.remove('hide'); $('#ovT').textContent = title; $('#ovS').textContent = sub;
  $('#ovP').style.width = (pct ?? 0) + '%'; $('#ovP').parentElement.style.visibility = pct == null ? 'hidden' : 'visible';
}
const done = () => $('#ov').classList.add('hide');
const tick = () => new Promise(resolve => requestAnimationFrame(() => setTimeout(resolve)));
