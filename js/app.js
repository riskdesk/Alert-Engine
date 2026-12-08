// Application bootstrap: load the default Relum view.
(async () => { try { await loadView('relum'); syncAppChrome(); } catch (error) { showError('Could not start the tool',error); } })();
