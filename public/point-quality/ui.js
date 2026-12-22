'use strict';
const $ = id => document.getElementById(id);
let current = null, generation = 0;
const feature = (x,y) => ({type:'Feature',geometry:{type:'Point',coordinates:[x,y]},properties:{}});
const sample = {type:'FeatureCollection',features:[feature(32.73,39.87),feature(32.73,39.87),feature(32,95),feature(181,39),null,feature(32.75,39.88)]};
function reset(message) {
  current = null; $('download').disabled = true; $('stats').hidden = true; $('stats').replaceChildren(); $('issues').replaceChildren(); $('note').textContent = ''; $('status').textContent = message;
}
function show(input) {
  reset('Checking…');
  try { current = DiDEPointQuality.inspect(input); } catch(e) { reset(e.message); return; }
  const r = current;
  for (const [label,value] of [['Total',r.total],['Valid',r.validCount],['Invalid',r.invalidCount],['Repeated',r.duplicateCount]]) {
    const div=document.createElement('div');div.className='stat';const strong=document.createElement('strong');strong.textContent=value;div.append(strong,document.createTextNode(label));$('stats').append(div);
  }
  $('stats').hidden=false;
  for (const issue of r.issues.slice(0,500)) { const row=document.createElement('tr');for(const v of [issue.row,issue.level,issue.code,issue.firstRow??'—']){const cell=document.createElement('td');cell.textContent=v;row.append(cell);} $('issues').append(row); }
  $('note').textContent=r.issues.length>500 ? `Showing first 500 of ${r.issues.length} issues.` : `${r.issues.length} issue(s) found.`;
  $('status').textContent='Check complete. Invalid records are excluded from the downloaded file.';$('download').disabled=!r.validCount;
}
$('sample').addEventListener('click',()=>{ generation++; $('file').value='';show(sample); });
$('file').addEventListener('change',async()=>{const token=++generation;const file=$('file').files[0];reset('Reading file…');if(!file){reset('No file selected.');return;}if(file.size>10*1024*1024){reset('File exceeds 10 MB.');return;}try{const data=JSON.parse(await file.text());if(token===generation)show(data);}catch(e){if(token===generation)reset('Invalid JSON file.');}});
$('download').addEventListener('click',()=>{if(!current)return;const url=URL.createObjectURL(new Blob([JSON.stringify(current.cleaned,null,2)],{type:'application/geo+json'}));const a=document.createElement('a');a.href=url;a.download='dide-valid-points.geojson';a.click();setTimeout(()=>URL.revokeObjectURL(url),1000);});
