// Number formatting, zero padding and date parsing.
const fmt = n => n == null || isNaN(n) ? '–' : (+n).toLocaleString(undefined, { maximumFractionDigits: 2 });
const p2 = n => String(n).padStart(2, '0');
function parseDate(value) {
  if (value == null || value === '') return null;
  value = String(value).trim(); let m;
  if (/^\d{5}(\.\d+)?$/.test(value)) {
    const d = new Date(Math.round((+value - 25569) * 864e5));
    return new Date(d.getTime() + d.getTimezoneOffset() * 6e4);
  }
  if ((m = /(\d{4})-(\d{1,2})-(\d{1,2})(?:[ T](\d{1,2}):(\d{2}))?/.exec(value))) return new Date(+m[1], m[2] - 1, +m[3], +(m[4] || 0), +(m[5] || 0));
  if ((m = /(\d{1,2})\/(\d{1,2})\/(\d{4})(?:\s+(\d{1,2}):(\d{2}))?/.exec(value))) {
    let a = +m[1], b = +m[2]; if (a > 12) [a, b] = [b, a];
    return new Date(+m[3], a - 1, b, +(m[4] || 0), +(m[5] || 0));
  }
  return null;
}
