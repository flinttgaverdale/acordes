import assert from "node:assert/strict";
import test from "node:test";
import { describeGrip } from "../engine/grip.mjs";
import { TUNINGS, stringMidi, scalePcs } from "../engine/tunings.mjs";
import { parseChord, chordMidiLabel, identify, identifyVoicing, chordPcs, QUALITIES, mod12, NAMES } from "../engine/theory.mjs";
import { diversePrincipals, principalVoicings, searchFingerings } from "../engine/generation.mjs";
import { libraryRecords, hasCompleteChord, makeVoicing, mergeVoicings } from "../engine/library.mjs";
import { analyzePair, leadVoicings, pairVoicings } from "../engine/complement.mjs";
import { differentVoicing } from "../engine/sonority.mjs";
import { bestPaths, progressionOptions, transition } from "../engine/voice-leading.mjs";
import { diagramLayout, svgDiagram } from "../engine/diagram.mjs";

const PROGRESSIONS = ["G D Em C","D A Bm G","C G Am F","Am F C G","Em C G D"];
const c = parseChord;
const stats = {};
const tunings = {
  standard:[40,45,50,55,59,64], openD:[38,45,50,54,57,62], openG:[38,43,50,55,59,62],
  dadgad:[38,45,50,55,57,62], cgdggd:[36,43,50,55,55,62],
};

test("cinco afinaciones y octavas reales, incluida la pareja G3", () => {
  for (const [tuning,midi] of Object.entries(tunings)) {
    assert.deepEqual(TUNINGS[tuning].midi,midi);
    assert.deepEqual(stringMidi(tuning,[0,0,0,0,0,0]),midi);
    assert.deepEqual(stringMidi(tuning,[-1,4,0,3,-1,12]),[null,midi[1]+4,midi[2],midi[3]+3,null,midi[5]+12]);
  }
  assert.deepEqual(TUNINGS.cgdggd.pitches,["C2","G2","D3","G3","G3","D4"]);
  assert.throws(()=>stringMidi("standard",[0,0]),RangeError);
  assert.throws(()=>stringMidi("standard",[0,0,0,0,0,25]),RangeError);
  assert.throws(()=>stringMidi("other",[0,0,0,0,0,0]),RangeError);
});

test("cifrado estricto, intervalos compuestos y bajo explícito", () => {
  for (const [symbol,interval] of [["C11",17],["Cm11",17],["Cmaj11",17],["C13",21],
    ["Cm13",21],["Cmaj13",21],["Cmaj7♯11",18],["C6/9",14],["C9",14]]) {
    assert.ok(QUALITIES[c(symbol).qual].int.includes(interval),symbol);
  }
  assert.equal(c("D♭Δ7/F").name,"Dbmaj7/F");
  assert.equal(c("F##m").pc,7);
  assert.equal(c("C6/9/E").bass,"E");
  for (const text of ["Cmaj19","C7nota","C13/99","C#b",null]) assert.equal(c(text),null);
  assert.equal(chordMidiLabel(60,c("C#maj7")),"B#3");
  assert.equal(identify([57,60,63,66],c("Cdim7")).name,"Cdim7/Bbb");
  const c13=identify([48,52,55,58,62,69],c("C13"));
  assert.equal(c13.name,"C13");
  assert.ok(c13.extensions.includes(21));
  assert.equal(identify([48,52,55,58,62],c("C13")).name,"C9");
  assert.equal(identify([48,52,58,62,65],c("C11")).name,"C11(sin 5ª)");
  assert.equal(identifyVoicing([52,55,59],c("C")).name,"Em");
  assert.equal(identify([48,52,55,59],c("C")).name,"Cmaj7");
  assert.equal(identify([44,48,51,54],c("Cdim7")).exact,false);
});

test("principal en las doce fundamentales de cada afinación", () => {
  for (const tuning of Object.keys(tunings)) {
    stats[tuning]={complete:0,colors:0,routes:0};
    for (const root of NAMES) for (const suffix of ["","m","7","maj7","m7","sus2","sus4"]) {
      const chord=c(root+suffix);
      const positions=diversePrincipals(principalVoicings(tuning,chord));
      assert.ok(positions.length>0,tuning+" "+chord.name);
      for (const v of positions) {
        assert.ok(hasCompleteChord(v,chord),v.name);
        assert.equal(v.bassMidi,Math.min(...v.midi));
        assert.equal(v.topMidi,Math.max(...v.midi));
        assert.ok(v.grip.playable);
        assert.deepEqual(v.pcs,chordPcs(chord.pc,chord.qual));
      }
      stats[tuning].complete++;
    }
  }
  assert.deepEqual(principalVoicings("standard",c("G"))[0].frets,[3,2,0,0,0,3]);
  assert.ok(principalVoicings("standard",c("C/E")).every(v=>mod12(v.bassMidi)===4));
  for (const quality of ["dim","dim7","aug","m7b5","5","7sus4","mM7","6","m6","add9","6/9","9","maj9","m9",
    "11","maj11","m11","13","maj13","m13","maj7#11"]) {
    const chord=c("C"+(QUALITIES[quality].suffix));
    for (const tuning of Object.keys(tunings)) {
      const shapes=principalVoicings(tuning,chord);
      for (const shape of shapes.slice(0,5)) {
        const required=QUALITIES[quality].int.filter(n=>n!==7);
        assert.ok(required.every(n=>shape.intervals.includes(mod12(n))),tuning+" "+shape.name);
        assert.ok(shape.harmony.exact);
      }
    }
  }
});

test("cejillas, abiertos altos, parciales y diagramas", () => {
  const f=describeGrip([1,3,3,2,1,1]);
  assert.deepEqual(f.barres,[{fret:1,first:0,last:5}]);
  assert.equal(f.fingers,4);
  assert.equal(f.minimumFingers,3);
  assert.ok(describeGrip([12,0,14,0,0,-1]).reachMm < describeGrip([1,0,3,0,0,-1]).reachMm);
  assert.ok(describeGrip([1,0,5,0,-1,-1]).review.includes("estiramiento"));
  assert.deepEqual(describeGrip([3,3,0,3,-1,3]).barres,[{fret:3,first:0,last:1}]);
  assert.equal(describeGrip([1,5,4,2,0,0]).playable,false);
  const allowed=chordPcs(7,"maj");
  const high=searchFingerings("standard",{allowed,minStrings:2,maxStrings:3})
    .find(v=>v.grip.minF>=12 && v.frets.includes(0));
  assert.ok(high);
  const partial=makeVoicing("standard",c("G"),[-1,-1,0,0,-1,-1],"complementaria");
  assert.equal(partial.name,"G5/D");
  assert.deepEqual(partial.omissions,[4]);
  const svg=svgDiagram(makeVoicing("standard",c("G"),high.frets,"complementaria"),TUNINGS.standard.notes);
  assert.match(svg,/role="img" aria-label="Posición/);
  assert.match(svg,/r="4" fill="none"/);
  assert.match(svg,/>(12|13|14|15|16)<\/text>/);
  assert.match(svgDiagram(principalVoicings("standard",c("F"))[0],TUNINGS.standard.notes),/class="diag-barre"/);
});

test("biblioteca original, deduplicación y permiso conservador", () => {
  const seeds=libraryRecords();
  assert.ok(seeds.every(v=>v.distribution==="public" && v.validation==="algorithmic" && v.grip.playable));
  const g=seeds.find(v=>v.sources.some(s=>s.type==="user"));
  assert.deepEqual(g.frets,[3,2,0,4,-1,-1]);
  assert.deepEqual(g.midi,[43,47,50,59]);
  const merged=mergeVoicings([g,g,{...g,sources:[{type:"pdf",page:1,distribution:"private"}]}]);
  assert.equal(merged.length,1);
  assert.equal(merged[0].sources.length,2);
  assert.equal(merged[0].distribution,"private");
  const solo=seeds.find(v=>v.tuning==="cgdggd" && v.reference==="C" && v.role==="principal");
  assert.ok(solo.characteristics.unisons);
  assert.deepEqual(solo.midiByString,[36,43,52,55,55,64]);
  const reversed=makeVoicing("cgdggd",c("G"),[-1,0,0,8,0,0],"complementaria");
  assert.equal(reversed.topMidi,63);
  assert.equal(reversed.midiByString.at(-1),62);
});

test("G de referencia y validación de Gsus4 según colocación", () => {
  const chord=c("G"), base=principalVoicings("standard",chord)[0];
  const pairs=pairVoicings("standard",chord,{scale:scalePcs("G","maj")});
  assert.ok(pairs[0].lead.sources.some(s=>s.type==="user"));
  assert.equal(pairs[0].analysis.result.name,"G");
  assert.ok(pairs[0].lead.topMidi<base.topMidi);
  assert.ok(pairs.some(pair=>pair.analysis.added.length>0));
  const clash=makeVoicing("standard",chord,[-1,-1,0,0,1,-1],"complementaria");
  assert.equal(clash.name,"Gsus4/D");
  assert.equal(analyzePair(base,clash,chord).compatible,false);
  const separated=makeVoicing("standard",chord,[-1,-1,0,0,-1,8],"complementaria");
  const contextual=analyzePair(base,separated,chord);
  assert.equal(contextual.compatible,true);
  assert.equal(contextual.contextual,true);
  assert.equal(contextual.result.name,"Gadd11");
});

test("pares validados en doce fundamentales, modos mayor y menor y cinco afinaciones", {timeout:120_000}, () => {
  const start=performance.now();
  for (const tuning of Object.keys(tunings)) {
    for (const root of NAMES) for (const suffix of ["","m"]) {
      const chord=c(root+suffix);
      const pairs=pairVoicings(tuning,chord,{scale:scalePcs(root,suffix?"min":"maj")});
      assert.ok(pairs.length>=3,tuning+" "+chord.name);
      assert.equal(new Set(pairs.map(p=>p.lead.id)).size,pairs.length);
      assert.ok(pairs.every(p=>p.analysis.compatible && p.analysis.result.exact && hasCompleteChord(p.base,chord)));
      assert.ok(pairs.some(p=>p.analysis.added.length>0));
      assert.ok(pairs.every((p,i)=>pairs.slice(0,i).every(other=>differentVoicing(other.lead,p.lead))));
      stats[tuning].colors++;
    }
  }
  assert.ok(performance.now()-start < 115_000,"120 búsquedas frías dentro del presupuesto");
  assert.ok(leadVoicings("cgdggd",c("Em")).some(v=>v.midi.length===2));
});

test("trayectorias completas y costo global frente a elecciones aisladas", {timeout:120_000}, () => {
  for (const tuning of Object.keys(tunings)) for (const text of PROGRESSIONS) {
    const chords=text.split(" ").map(c);
    const scale=scalePcs(chords[0].root,chords[0].qual);
    const paths=progressionOptions(tuning,chords,scale);
    assert.equal(paths.length,3);
    const [best,second]=paths;
    assert.equal(best.steps.length,4);
    assert.equal(best.edges.length,3);
    assert.ok(best.cost<=second.cost);
    const isolated=chords.map(chord=>pairVoicings(tuning,chord,{scale})[0]);
    assert.ok(best.cost<=bestPaths(isolated.map(p=>[p]))[0].cost+1e-8);
    assert.equal(transition(best.steps[0],best.steps[1]).cost,best.edges[0].cost);
    stats[tuning].routes++;
  }
  assert.deepEqual(bestPaths([[],[]]),[]);
  console.log("Cobertura "+JSON.stringify(stats));
});

test("consulta cromática de todos los tipos admitidos y exactitud de puntos", {timeout:120_000}, () => {
  let total=0, withPositions=0, fallback=0, fewerThanThree=0;
  for (const tuning of Object.keys(tunings)) for (const root of NAMES) for (const formula of Object.values(QUALITIES)) {
    const chord=c(root+formula.suffix);
    const positions=diversePrincipals(principalVoicings(tuning,chord));
    total++;
    if (positions.length) withPositions++;
    if (positions.length<3) fewerThanThree++;
    for (const [index,v] of positions.entries()) {
      if (!v.harmony.complete) fallback++;
      assert.ok(v.grip.playable && v.harmony.exact && v.grip.fingers<=4,v.name);
      assert.ok(v.harmony.complete ? hasCompleteChord(v,chord) : v.harmony.omitted.join()=== "7");
      assert.ok(positions.slice(0,index).every(other=>differentVoicing(v,other)));
      assert.deepEqual(v.midiByString,tunings[tuning].map((n,i)=>v.frets[i]>=0?n+v.frets[i]:null));
      const layout=diagramLayout(v.frets);
      assert.ok(layout.rows>=3 && layout.rows<=5);
      assert.ok(layout.points.every(({fret,string,row})=>v.frets[6-string]===fret &&
        (row===null ? fret<=0 : fret===row+layout.start && row>=0 && row<layout.rows)));
    }
  }
  assert.equal(total,Object.keys(tunings).length*NAMES.length*Object.keys(QUALITIES).length);
  assert.ok(withPositions>total*.9);
  console.log("Consulta cromática "+JSON.stringify({total,withPositions,fallback,fewerThanThree}));
});

test("bordón explícito, seis cuerdas, unísonos y suspensiones verificadas", () => {
  const slash=c("C/D");
  const p=principalVoicings("standard",slash)[0];
  assert.ok(hasCompleteChord(p,slash));
  assert.equal(p.name,"C/D");
  assert.notEqual(identify([50,55],slash).name,"G · octavas");
  assert.equal(identify([55,67],c("G")).name,"G · octavas");
  assert.equal(identify([55,55],c("G")).name,"G · unísono");
  assert.equal(identify([50,57,62,64],c("D")).name,"Dsus2");
  assert.equal(identify([50,54,57,64],c("D")).name,"Dadd9");
  assert.ok(pairVoicings("openD",c("D")).some(p=>p.lead.midi.length===6));
  const minor=pairVoicings("cgdggd",c("F#m"));
  assert.ok(minor.every(p=>p.analysis.compatible && !p.lead.openStrings.includes(3) && !p.lead.openStrings.includes(2)));
  const anchored=pairVoicings("cgdggd",c("C"));
  assert.ok(anchored.some(p=>p.lead.frets[3]===0 && p.lead.frets[4]===0));
  const high=makeVoicing("cgdggd",c("C"),[0,-1,14,0,-1,10],"complementaria");
  const svg=svgDiagram(high,TUNINGS.cgdggd.notes);
  assert.match(svg,/data-start="10"/);
  assert.match(svg,/data-string="6" data-fret="0"[^]*?<circle[^]*?cy="24"/);
  assert.match(svg,/data-string="4" data-fret="14"/);
  assert.match(svg,/data-string="1" data-fret="10"/);
  assert.equal(high.notesByString[0],"C2");
});

test("complementariedad sobre todas las fórmulas admitidas en cinco afinaciones", {timeout:120_000}, () => {
  let total=0, shown=0;
  for (const tuning of Object.keys(tunings)) for (const formula of Object.values(QUALITIES)) {
    const chord=c("C"+formula.suffix);
    const pairs=pairVoicings(tuning,chord);
    total++;
    if (pairs.length) shown++;
    assert.ok(pairs.length<=4);
    for (const pair of pairs) {
      assert.ok(pair.analysis.compatible && pair.analysis.result.exact && pair.lead.grip.playable);
      assert.ok(pair.lead.midi.length>=2 && pair.lead.midi.length<=6);
      assert.deepEqual(pair.lead.midiByString,tunings[tuning].map((n,i)=>pair.lead.frets[i]>=0?n+pair.lead.frets[i]:null));
      assert.equal(pair.analysis.bassMidi,Math.min(...pair.base.midi,...pair.lead.midi));
      assert.equal(pair.analysis.topMidi,Math.max(...pair.base.midi,...pair.lead.midi));
      assert.equal(pair.analysis.result.name,identify(pair.base.midi.concat(pair.lead.midi),chord).name);
    }
  }
  assert.ok(shown>total*.9);
  console.log("Complementos por fórmula "+JSON.stringify({total,shown}));
});
