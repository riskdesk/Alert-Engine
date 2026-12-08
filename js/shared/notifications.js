// Toast messages and global error handling.
function notify(title, message, ok) {
  const toast = document.createElement('div'); toast.className = 'toast' + (ok ? ' ok' : '');
  toast.innerHTML = `<b>${esc(title)}</b><p>${esc(message)}</p><button aria-label="Dismiss">✕</button>`;
  toast.querySelector('button').onclick = () => toast.remove(); $('#toasts').append(toast);
  setTimeout(() => toast.remove(), ok ? 4000 : 12000);
}
function showError(title, error) {
  done(); const message = error?.message || String(error || ''); console.error(title, error);
  status(title); notify(title, message);
}
window.addEventListener('error', event => showError('Something went wrong', event.error || event.message));
window.addEventListener('unhandledrejection', event => showError('Something went wrong', event.reason));
