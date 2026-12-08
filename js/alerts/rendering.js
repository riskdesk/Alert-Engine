// Relum alerts: dashboard, breakdown, drill-down and records rendering.
function render() {
  const colors = C();
  $('#kpis').innerHTML = kpiList().map(([label,value]) => `<div class="kpi"><b>${fmt(value)}</b><span>${label}</span></div>`).join('');
  $('#quality').textContent = `Rows read ${Q.read.toLocaleString()} · parsed ${Q.parsed.toLocaleString()} · skipped (blank Body) ${Q.skipped} · other emails ignored (not alerts) ${Q.nonAlert || 0} · missing date ${Q.noDate} · missing player ID ${ALL.filter(row => !row.player).length.toLocaleString()} (provider-level alerts have none)`;
  const days = grp(ROWS.filter(row => row.day),'day').sort((a,b) => a.key < b.key ? -1 : 1);
  chart('cDay','bar',days.map(day => day.key),[{label:'Alerts',data:days.map(day => day.n),backgroundColor:colors.a,yAxisID:'y'},{type:'line',label:'GGR',data:days.map(day => day.ggr),borderColor:colors.n,pointRadius:0,yAxisID:'y1'}],{scales:{y1:{position:'right',grid:{display:false}}}});
  const hours = Array.from({length:24},(_,i) => p2(i)), hourCounts = grp(ROWS,'hour');
  chart('cHour','bar',hours,[{label:'Alerts',data:hours.map(hour => hourCounts.find(group => group.key === hour)?.n || 0),backgroundColor:colors.a}]);
  const subjects = grp(ROWS,'subject');
  chart('cSub','bar',subjects.map(subject => subject.key.replace(/^Alert:\s*|\s*Detected$/g,'')),[{label:'Alerts',data:subjects.map(subject => subject.n),backgroundColor:colors.a,xAxisID:'x'},{label:'GGR sum',data:subjects.map(subject => subject.ggr),backgroundColor:colors.n,xAxisID:'x1'},{label:'Bet sum',data:subjects.map(subject => subject.bet),backgroundColor:colors.p,xAxisID:'x1'}],{indexAxis:'y',scales:{x1:{position:'top',grid:{display:false}}}});
  const providers = grp(ROWS.filter(row => row.provider),'provider').slice(0,10);
  chart('cProv','bar',providers.map(item => item.key),[{label:'Alerts',data:providers.map(item => item.n),backgroundColor:colors.a}],{indexAxis:'y'});
  const rules = grp(ROWS.filter(row => row.rule),'rule').slice(0,10);
  chart('cRule','bar',rules.map(item => item.key),[{label:'Alerts',data:rules.map(item => item.n),backgroundColor:colors.a}],{indexAxis:'y'});
  const consecutive = grp(ROWS.filter(row => row.consec != null),'consec').sort((a,b) => a.key-b.key);
  chart('cCon','bar',consecutive.map(item => item.key),[{label:'Alerts',data:consecutive.map(item => item.n),backgroundColor:colors.a}]);
  table($('#tSub'),SC,subjects); drawGroup(); drawDrill(); drawRec();
}
function drawGroup() { table($('#tGrp'),GC.map(column => column[0] === 'key' ? ['key',GROUPS.find(group => group[0] === $('#gBy').value)[1]] : column),grp(ROWS,$('#gBy').value)); }
function drawDrill() {
  const types = uniqR('anomaly'), select = $('#dSel'), current = select.value;
  select.innerHTML = types.map(type => `<option${type === current ? ' selected' : ''}>${esc(type)}</option>`).join('');
  const subset = ROWS.filter(row => row.anomaly === select.value), chips = [['Alerts',subset.length]], ggr = st(subset,'ggr');
  if (ggr) {
    const negative = st(subset.filter(row => row.ggr < 0),'ggr'), positive = st(subset.filter(row => row.ggr >= 0),'ggr');
    chips.push(['GGR sum',ggr.sum],['GGR avg',ggr.avg],['GGR min',ggr.min],['GGR max',ggr.max],['Negative GGR (house loss)',`${fmt(negative?.sum)} in ${negative?.n || 0}`],['Positive GGR',`${fmt(positive?.sum)} in ${positive?.n || 0}`]);
  }
  for (const [key,label] of [['bet','Bet'],['win','Win'],['mult','Multiplier'],['dev','Deviation'],['consec','Consecutive']]) { const stats = st(subset,key); if (stats) chips.push([label+' avg',stats.avg],[label+' max',stats.max]); }
  $('#dChips').innerHTML = chips.map(([label,value]) => `<div>${label}<br><b>${typeof value === 'number' ? fmt(value) : value}</b></div>`).join('');
  $('#dTabs').innerHTML = [['player','Player ID'],['rule','Rule name'],['provider','Provider'],['game','Game']].map(([key,label]) => `<div><h2>By ${label.toLowerCase()}</h2><div class="tbl" data-g="${key}" style="max-height:420px"></div></div>`).join('');
  $('#dTabs').querySelectorAll('[data-g]').forEach(el => table(el,[['key',el.previousElementSibling.textContent.slice(3)],['n','Alerts'],['ggr','GGR sum'],['bet','Bet sum'],['win','Win sum'],['multMax','Max mult.'],['consecMax','Max consec.'],['devMax','Max dev.']],grp(subset,el.dataset.g),25));
}
function drawRec() {
  const pageSize = 100, pages = Math.max(1,Math.ceil(ROWS.length/pageSize)); page = Math.min(page,pages-1);
  $('#pInfo').textContent = `Page ${page+1} of ${pages}`;
  const visible = RC.filter(([key]) => key === 'n' || ROWS.slice(page*pageSize,page*pageSize+pageSize).some(row => row[key] != null && row[key] !== ''));
  $('#tRec').innerHTML = '<table><thead><tr>' + visible.map(column => `<th>${column[1]}</th>`).join('') + '</tr></thead><tbody>' +
    ROWS.slice(page*pageSize,page*pageSize+pageSize).map((row,index) => `<tr class="rec" data-i="${page*pageSize+index}">` + visible.map(([key]) =>
      typeof row[key] === 'number' && key !== 'n' ? `<td class="num${row[key] < 0 ? ' neg' : ''}">${fmt(row[key])}</td>` : `<td>${esc(row[key])}</td>`).join('') + '</tr>').join('') + '</tbody></table>';
}
