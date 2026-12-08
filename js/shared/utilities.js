// Statistics helpers.
function st(rows, key) {
  const values = rows.map(row => row[key]).filter(value => value != null);
  if (!values.length) return null;
  let sum = 0, min = Infinity, max = -Infinity;
  for (const value of values) { sum += value; if (value < min) min = value; if (value > max) max = value; }
  return { n: values.length, sum, avg: sum / values.length, min, max };
}
const topOf = obj => Object.entries(obj).sort((a, b) => b[1] - a[1])[0]?.[0] ?? '';
