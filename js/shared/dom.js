// DOM query and HTML escaping.
const $ = selector => document.querySelector(selector);
const esc = value => String(value ?? '').replace(/[&<>\"]/g, char => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;' }[char]));
