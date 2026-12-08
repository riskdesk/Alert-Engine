// Relum alerts: PDF report (jsPDF + AutoTable).
function exportPdf() {
  status('Building PDF…');
  try {
    const { jsPDF } = window.jspdf, doc = new jsPDF({ orientation:'landscape',unit:'pt',format:'a4' });
    const ascii = value => String(value ?? '').replace(/[^\x20-\x7E]/g,'');
    doc.autoTableSetDefaults({ headStyles:{fillColor:[17,17,17],textColor:255},alternateRowStyles:{fillColor:[246,246,247]},styles:{lineColor:[232,232,234]} });
    doc.setFontSize(16); doc.text('Risk Analysis - Alert Report',40,40); doc.setFontSize(9);
    doc.text(`Generated ${new Date().toLocaleString()} | ${ROWS.length} alerts`,40,56);
    doc.text(doc.splitTextToSize(ascii('Filters: '+filterText()),760),40,70);
    doc.autoTable({startY:92,head:[['Metric','Value']],body:kpiList().map(([label,value]) => [label,fmt(value)]),styles:{fontSize:8},tableWidth:300});
    const section = (title,columns,rows) => {
      let y = doc.lastAutoTable.finalY + 24; if (y > 500) { doc.addPage(); y = 40; }
      doc.setFontSize(11); doc.text(title,40,y);
      doc.autoTable({startY:y+6,head:[columns.map(column => column[1])],body:rows.slice(0,15).map(row => columns.map(([key]) => typeof row[key] === 'number' ? fmt(row[key]) : ascii(row[key]))),styles:{fontSize:7}});
    };
    section('Subjects',SC,grp(ROWS,'subject')); section('Anomaly types',GC,grp(ROWS,'anomaly'));
    [['rule','Top rules'],['player','Top players'],['project','Top projects'],['provider','Top providers'],['game','Top games']].forEach(([key,title]) => section(title,GC,grp(ROWS.filter(row => row[key]),key)));
    Object.values(charts).forEach((chart,index) => {
      if (index % 2 === 0) doc.addPage();
      const canvas = document.createElement('canvas'); canvas.width = chart.canvas.width; canvas.height = chart.canvas.height;
      const context = canvas.getContext('2d'); context.fillStyle = '#fff'; context.fillRect(0,0,canvas.width,canvas.height); context.drawImage(chart.canvas,0,0);
      doc.text(ascii(chart.canvas.closest('.card').querySelector('h2').textContent),40,index%2?310:40);
      doc.addImage(canvas.toDataURL('image/png'),'PNG',40,index%2?320:50,760*.7,240);
    });
    doc.save('risk-alert-report.pdf'); done(); status('PDF exported'); notify('PDF exported','risk-alert-report.pdf',1);
  } catch (error) { showError('PDF export failed',error); }
}
