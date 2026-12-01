import { mkdir, writeFile } from "node:fs/promises";
import { resolve } from "node:path";
import { pathToFileURL } from "node:url";
import { diagramLayout, svgDiagram } from "../engine/diagram.mjs";
import { describeGrip } from "../engine/grip.mjs";
import { differentVoicing } from "../engine/sonority.mjs";
import { NAMES, parseChord } from "../engine/theory.mjs";
import { scalePcs, TUNINGS } from "../engine/tunings.mjs";

const [baselineDirectory,output] = process.argv.slice(2);
if (!baselineDirectory || !output) throw new Error("Usage: node scripts/compare-voicings.mjs BASELINE_TREE OUTPUT");
const baseline = pathToFileURL(resolve(baselineDirectory)+"/");
const load = async root => {
  const [generation,complement] = await Promise.all([
    import(new URL("engine/generation.mjs",root)),import(new URL("engine/complement.mjs",root)),
  ]);
  return {...generation,...complement};
};
const engines = {before:await load(baseline),after:await load(new URL("../",import.meta.url))};
const totals = {};
const examples = {};
const gallery = [];
const sampleRoot = { standard:"G",openD:"D",openG:"G",dadgad:"D",cgdggd:"C" };

function snap(voicing) {
  return {name:voicing.name, frets:voicing.frets, midi:voicing.midi, open:voicing.openStrings,
    bass:voicing.bassMidi,top:voicing.topMidi,start:diagramLayout(voicing.frets).start};
}

for (const [version,engine] of Object.entries(engines)) {
  totals[version]={};
  examples[version]={};
  for (const tuning of Object.keys(TUNINGS)) {
    const stats={cases:0,principals:0,leads:0,nearPrincipals:0,nearLeads:0,fullLeads:0,
      sparseLeads:0,openHighLeads:0,heldGs:0,splitGs:0,lowerPosition:0,withPure:0,withColor:0,
      namedOutcomes:0,reviewLeads:0,noGripLeads:0};
    const timings=[];
    for (const root of NAMES) for (const suffix of ["","m"]) {
      const chord=parseChord(root+suffix);
      const scale=scalePcs(root,suffix?"min":"maj");
      const start=performance.now();
      const p=engine.diversePrincipals(engine.principalVoicings(tuning,chord));
      const pairs=engine.pairVoicings(tuning,chord,{base:p[0],scale});
      timings.push(performance.now()-start);
      stats.cases++;
      stats.principals+=p.length;
      stats.leads+=pairs.length;
      stats.nearPrincipals+=p.filter((v,i)=>p.slice(0,i).some(other=>!differentVoicing(v,other))).length;
      stats.nearLeads+=pairs.filter((v,i)=>pairs.slice(0,i).some(other=>!differentVoicing(v.lead,other.lead))).length;
      stats.fullLeads+=pairs.filter(pair=>pair.lead.midi.length===6).length;
      stats.sparseLeads+=pairs.filter(pair=>pair.lead.midi.length<=3).length;
      stats.openHighLeads+=pairs.filter(({lead})=>lead.openStrings.length&&lead.grip.minF>=7).length;
      if (tuning==="cgdggd") {
        stats.heldGs+=pairs.filter(({lead})=>lead.frets[3]===0&&lead.frets[4]===0).length;
        stats.splitGs+=pairs.filter(({lead})=>lead.frets[3]===0&&lead.frets[4]>0||lead.frets[4]===0&&lead.frets[3]>0).length;
      }
      stats.lowerPosition+=Number(p[0].grip.minF<=3);
      stats.withPure+=Number(pairs.some(pair=>pair.analysis.added.length===0));
      stats.withColor+=Number(pairs.some(pair=>pair.analysis.added.length>0));
      stats.namedOutcomes+=new Set(pairs.map(pair=>pair.analysis.result.name)).size;
      stats.reviewLeads+=pairs.filter(({lead})=>describeGrip(lead.frets).playable&&describeGrip(lead.frets).review.length).length;
      stats.noGripLeads+=pairs.filter(({lead})=>!describeGrip(lead.frets).playable).length;
      if (!suffix && root===sampleRoot[tuning]) {
        examples[version][tuning]={chord:chord.name,main:p.map(snap),leads:pairs.map(pair=>({
          voicing:snap(pair.lead),combined:pair.analysis.result.name,categories:pair.categories,
        }))};
      }
      if (version==="after" && tuning==="cgdggd") gallery.push({chord,principal:p[0],pairs});
    }
    const sorted=timings.sort((a,b)=>a-b);
    totals[version][tuning]={...stats,p50ms:Math.round(sorted[Math.floor(sorted.length/2)]),
      p95ms:Math.round(sorted[Math.floor(sorted.length*.95)])};
  }
}
await mkdir(output,{recursive:true});
await writeFile(resolve(output,"comparativa.json"),JSON.stringify({totals,examples},null,2)+"\n");

function card(v,label) {
  const line=v.frets.map(n=>n<0?"×":n).join("–");
  return '<figure><figcaption><span>'+label+'</span><strong>'+v.name+'</strong></figcaption>'+
    svgDiagram(v,TUNINGS.cgdggd.notes)+'<p class="frets">'+line+'</p>'+
    '<p class="notes">'+v.notesByString.map(n=>n??"×").join(" · ")+'</p></figure>';
}
const sections=gallery.map(({chord,principal,pairs})=>{
  const first=pairs[0];
  const second=pairs.find(p=>p.analysis.result.quality!==first.analysis.result.quality);
  const two=second ? [first,second] : [first];
  return '<section><h2>'+chord.name+'</h2><div class="cards">'+card(principal,"Principal")+
    two.map(pair=>card(pair.lead,"Dúo · "+pair.analysis.result.name)).join("")+'</div></section>';
}).join("");
const css=`*{box-sizing:border-box}body{margin:0 auto;padding:24px;max-width:1260px;background:#111719;color:#e5ebe8;
font:16px/1.4 system-ui}h1{font-size:clamp(2rem,4.5vw,3rem);margin:.1rem 0} header p{color:#b4c5ba}
main{display:grid;grid-template-columns:repeat(auto-fit,minmax(min(100%,520px),1fr));gap:15px}
section{min-width:0;background:#1a2224;border:1px solid #354342;border-radius:12px;padding:12px}
h2{font-size:1.13rem;margin:.1rem 0 .65rem;color:#c4e7da}.cards{display:grid;grid-template-columns:repeat(3,minmax(0,1fr));gap:6px}
figure{min-width:0;min-height:188px;margin:0;background:#232c2e;border-radius:6px;padding:6px;text-align:center}
figcaption{display:grid;align-content:space-between;min-height:3.3rem;gap:.12rem}figcaption span{color:#bbd7c7;font-size:.72rem}
figcaption strong{font-size:.84rem;overflow-wrap:anywhere}svg{display:block;width:100%;height:auto;max-width:165px;margin:auto}
.frets,.notes{margin:.25rem .05rem;font: .72rem/1.45 ui-monospace,monospace;overflow-wrap:anywhere}.notes{color:#b4c5ba}
@media(max-width:620px){body{padding:10px}section{padding:8px}.cards{grid-template-columns:repeat(2,minmax(0,1fr))}
figure:first-child{grid-column:1/-1}.notes{font-size:.7rem}}`;
await writeFile(resolve(output,"galeria-cgdggd.html"),
  '<!doctype html><html lang="es"><meta charset="utf-8"><meta name="viewport" content="width=device-width, initial-scale=1">'+
  '<title>Galería de digitaciones CGDGGD</title><style>'+css+'</style><header><h1>Digitaciones CGDGGD</h1>'+
  '<p>C2 · G2 · D3 · G3 · G3 · D4 &nbsp;|&nbsp; Posiciones mayores y menores de sexta a primera cuerda</p></header>'+
  '<main>'+sections+'</main></html>');
console.log(JSON.stringify(totals,null,2));
