import { diversePrincipals, principalVoicings } from "./generation.mjs";
import { pairVoicings } from "./complement.mjs";
import { unique } from "./theory.mjs";

export function alignment(from,to) {
  const a = unique(from), b = unique(to);
  let row = Array.from({length:b.length+1},(_,i) => i*5);
  for (let i=0; i<a.length; i++) {
    const next = [(i+1)*5];
    for (let j=0; j<b.length; j++) {
      const diff = Math.abs(a[i]-b[j]);
      next.push(Math.min(row[j+1]+5,next[j]+5,row[j]+diff+Math.max(0,diff-4)*.7));
    }
    row = next;
  }
  return row.at(-1);
}

export function transition(from,to,style = "equilibrada") {
  const common = (a,b) => unique(a.midi.filter(n => b.midi.includes(n)));
  const mainCommon = common(from.base,to.base);
  const leadCommon = common(from.lead,to.lead);
  const bassMove = to.analysis.bassMidi-from.analysis.bassMidi;
  const topMove = to.lead.topMidi-from.lead.topMidi;
  const inner = [from.lead,to.lead].map(v => unique(v.midi).slice(1,-1));
  const innerMove = alignment(inner[0],inner[1]);
  const fretMove = Math.abs(from.base.grip.minF-to.base.grip.minF) + Math.abs(from.lead.grip.minF-to.lead.grip.minF);
  const leadPositions = from.lead.midiByString.flatMap((m,i) =>
    m === to.lead.midiByString[i] && m !== null && from.lead.frets[i] === 0 ? [m] : []);
  const pedal = unique(leadPositions);
  const melodic = style === "melódica";
  const resonant = style === "bordones";
  const nextPitches = to.analysis.pcs;
  const resolutions = unique(from.analysis.tensions.map(([,note]) => note))
    .filter(note => !nextPitches.includes(note%12) && to.lead.midi.some(n => Math.abs(note-n) <= 2)).length;
  const cost = alignment(from.base.midi,to.base.midi)*.7 + alignment(from.lead.midi,to.lead.midi)*.75
    + Math.abs(bassMove)*.9 + Math.max(0,Math.abs(topMove)-4)*(melodic ? 2.8 : 1.6)
    + fretMove*.85 + innerMove*.35 - (mainCommon.length+leadCommon.length)*2
    - pedal.length*(resonant ? 5 : 2) - resolutions*2
    - (melodic && Math.abs(topMove) >= 1 && Math.abs(topMove) <= 4 ? 4 : 0);
  return { cost,mainCommon,leadCommon,bassMove,topMove,innerMove,fretMove,pedal,resolutions };
}

export function progressionOptions(tuning,chords,scale,style,limit = 3) {
  const layers = chords.map(chord => diversePrincipals(principalVoicings(tuning,chord),3)
    .flatMap(base => pairVoicings(tuning,chord,{base,scale,limit:5})));
  return bestPaths(layers,style,limit);
}

export function bestPaths(layers,style = "equilibrada",limit = 3) {
  if (!layers.length || layers.some(layer => !layer.length)) return [];
  const intrinsic = pair => -(pair.base.score*.13+pair.score*.24);
  let paths = layers[0].map(pair => [{steps:[pair],edges:[],cost:intrinsic(pair)}]);
  for (const layer of layers.slice(1)) {
    paths = layer.map(next => {
      const choices = paths.flatMap(previous => {
        const edge = transition(previous[0].steps.at(-1),next,style);
        return previous.map(path => ({
          steps:path.steps.concat(next),edges:path.edges.concat(edge),cost:path.cost+edge.cost+intrinsic(next),
        }));
      });
      return choices.sort((a,b) => a.cost-b.cost).slice(0,limit);
    });
  }
  return paths.flat().sort((a,b) => a.cost-b.cost).slice(0,limit);
}
