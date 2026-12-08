// Relum alerts: grouping and KPIs.
function grp(rows, key) {
  const map = new Map();
  for (const row of rows) {
    const name = row[key] ?? '(blank)';
    let group = map.get(name);
    if (!group) map.set(name, group = { key: name, n: 0, ggr: 0, gn: 0, bet: 0, win: 0, consecMax: null, devMax: null, multMax: null, _a: {}, _r: {} });
    group.n++; if (row.ggr != null) { group.ggr += row.ggr; group.gn++; }
    group.bet += row.bet || 0; group.win += row.win || 0;
    for (const [field, summary] of [['consec','consecMax'],['dev','devMax'],['mult','multMax']]) if (row[field] != null && (group[summary] == null || row[field] > group[summary])) group[summary] = row[field];
    group._a[row.anomaly] = (group._a[row.anomaly] || 0) + 1; if (row.rule) group._r[row.rule] = (group._r[row.rule] || 0) + 1;
  }
  return [...map.values()].map(group => ({ ...group, share: group.n / rows.length * 100, ggrAvg: group.gn ? group.ggr / group.gn : null, topAnomaly: topOf(group._a), topRule: topOf(group._r) })).sort((a,b) => b.n-a.n);
}
function kpiList() {
  const ggr = st(ROWS,'ggr'), bet = st(ROWS,'bet'), win = st(ROWS,'win'), dev = st(ROWS,'dev'), consec = st(ROWS,'consec');
  const unique = key => new Set(ROWS.map(row => row[key]).filter(Boolean)).size;
  return [['Total alerts',ROWS.length],['Unique players',unique('player')],['Unique projects',unique('project')],['Unique providers',unique('provider')],['Unique rules',unique('rule')],['Net GGR',ggr?.sum],['Total bet',bet?.sum],['Total win',win?.sum],['Max deviation',dev?.max],['Avg deviation',dev?.avg],['Max consecutive',consec?.max],['Avg consecutive',consec?.avg]];
}
const uniqR = key => grp(ROWS,key).map(group => group.key);
