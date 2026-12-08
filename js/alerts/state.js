// Relum alerts: module state, Data-field keys, filter, table and column definitions.
let ALL = [], ROWS = [], charts = {}, Q = {}, page = 0;
const KEYS = [
  ['Anomaly Type','anomaly'], ['Rule Name','rule'], ['API Player ID','player'], ['Player ID','player'], ['PlayerId','player'], ['Date','date'],
  ['Project Id','projectId'], ['Project Type','projectType'], ['Project Status','projectStatus'], ['Project','project'], ['Provider Id','providerId'],
  ['Provider Name','provider'], ['Provider','provider'], ['Round Id','_round'], ['Game Category','category'], ['Game Name','game'], ['Game','game'],
  ['GGR Amount','ggr'], ['Bet Amount','bet'], ['Win Amount','win'], ['Amount','ggr'], ['Multiplier','mult'],
  ['Number of Consecutive Cancels','consec'], ['Number of Consecutive Wins','consec'], ['Deviation','dev']
];
const KRE = new RegExp('(' + KEYS.map(k => k[0]).sort((a,b) => b.length-a.length).join('|') + ')\\s*:', 'gi');
const KMAP = Object.fromEntries(KEYS.map(([a,b]) => [a.toLowerCase(), b]));
const SEL = [['subject','Subject'],['anomaly','Anomaly type'],['rule','Rule name'],['projectId','Project ID'],['project','Project'],['providerId','Provider ID'],['provider','Provider'],['category','Game category'],['game','Game'],['to','Recipient'],['hour','Hour']];
const NUMF = [['ggrMin','GGR min','ggr',1],['ggrMax','GGR max','ggr',0],['betMin','Bet min','bet',1],['winMin','Win min','win',1],['consecMin','Consec. min','consec',1],['devMin','Deviation min','dev',1]];
const GC = [['key','Name'],['n','Alerts'],['share','Share %'],['ggr','GGR sum'],['ggrAvg','GGR avg'],['bet','Bet sum'],['win','Win sum'],['multMax','Max mult.'],['consecMax','Max consec.'],['devMax','Max dev.']];
const SC = [...GC.slice(0,7), ['topAnomaly','Top anomaly type'], ['topRule','Top rule']];
const GROUPS = [['anomaly','Anomaly type'],['rule','Rule name'],['player','Player ID'],['projectId','Project ID'],['project','Project'],['provider','Provider'],['category','Game category'],['game','Game'],['to','Recipient']];
const RC = [['n','N'],['dateTime','Date'],['subject','Subject'],['anomaly','Anomaly type'],['rule','Rule'],['player','Player ID'],['projectId','Project ID'],['project','Project'],['providerId','Provider ID'],['provider','Provider'],['category','Category'],['game','Game'],['ggr','GGR'],['bet','Bet'],['win','Win'],['mult','Multiplier'],['consec','Consecutive'],['dev','Deviation'],['to','Recipient']];
