// Relum alerts: Chart.js wrapper and theme colours.
function chart(id, type, labels, datasets, options = {}) {
  charts[id]?.destroy(); const css = getComputedStyle(document.documentElement);
  Chart.defaults.color = css.getPropertyValue('--mute'); Chart.defaults.borderColor = css.getPropertyValue('--line');
  Chart.defaults.font.family = '"IBM Plex Sans",system-ui,sans-serif'; Chart.defaults.font.size = 12;
  Chart.defaults.elements.bar.borderRadius = 4; Chart.defaults.elements.bar.maxBarThickness = 28;
  Chart.defaults.elements.line.borderWidth = 1.6; Chart.defaults.plugins.legend.labels.boxWidth = 10;
  Chart.defaults.plugins.legend.labels.usePointStyle = true; Chart.defaults.scale.ticks.autoSkipPadding = 14;
  Chart.defaults.scale.ticks.maxRotation = 0;
  Chart.defaults.scales.linear.ticks.callback = value => Intl.NumberFormat(undefined,{ notation:'compact', maximumFractionDigits:1 }).format(value);
  Chart.defaults.plugins.tooltip.padding = 10; Chart.defaults.plugins.tooltip.cornerRadius = 8;
  charts[id] = new Chart($('#' + id), { type, data: { labels, datasets }, options: { responsive:true, maintainAspectRatio:false, animation:false, plugins:{ legend:{ display:datasets.length>1 } }, ...options } });
}
const C = () => { const css = getComputedStyle(document.documentElement); return { a:css.getPropertyValue('--acc').trim(), n:css.getPropertyValue('--neg').trim(), p:css.getPropertyValue('--acc2').trim() }; };
