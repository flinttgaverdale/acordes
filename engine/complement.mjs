import { chordPcs, identify, mod12, pitchClasses, QUALITIES, unique } from "./theory.mjs";
import { makeVoicing, mergeVoicings, seedVoicings } from "./library.mjs";
import { principalVoicings, searchFingerings } from "./generation.mjs";
import { classify } from "./sonority.mjs";
import { TUNINGS } from "./tunings.mjs";

function colorIntervals(chord) {
  const relative = QUALITIES[chord.qual].int.map(mod12);
  if (relative.includes(4)) {
    return [[2],[9],[11],[10],[2,9],[2,11],[2,10],[5],[6],[2,5],[2,9,10],[2,9,11]];
  }
  if (relative.includes(3)) return [[2],[5],[9],[10],[11],[2,9],[2,10],[5,10],[2,5],[2,5,10],[2,9,10]];
  if (chord.qual === "sus2" || chord.qual === "sus4") return [[10],[2],[5]];
  return [];
}

export function analyzePair(base, lead, chord, scale = null) {
  const baseRelative = base.pcs.map(n => mod12(n-chord.pc));
  const leadRelative = lead.pcs.map(n => mod12(n-chord.pc));
  const added = leadRelative.filter(n => !baseRelative.includes(n)).sort((a,b) => a-b);
  const colors = colorIntervals(chord);
  const sanctioned = !added.length || colors.some(group => added.every(n => group.includes(n)));
  const common = unique(base.midi.filter(n => lead.midi.includes(n)));
  const notes = base.midi.concat(lead.midi);
  const result = identify(notes,chord);
  const severe = [];
  const tensions = [];
  let lowDensity = 0;
  for (const a of base.midi) for (const b of lead.midi) {
    const distance = Math.abs(a-b);
    const otherPitch = mod12(b-chord.pc);
    const originalPitch = mod12(a-chord.pc);
    if (a < 51 && b < 51 && distance > 0 && distance < 5) lowDensity++;
    if (!added.includes(otherPitch)) continue;
    if (distance === 1 || distance === 13) {
      const thirdAgainstFourth = originalPitch === 4 && otherPitch === 5;
      const low = Math.min(a,b) < 52;
      if ((thirdAgainstFourth && (distance === 1 || low)) || (low && distance === 1)) severe.push([a,b]);
      else tensions.push([a,b]);
    }
    if (originalPitch === 4 && otherPitch === 5 && Math.abs(a-b) > 1 && distance !== 13) tensions.push([a,b]);
  }
  // Evalúa también una cuarta añadida contra la tercera dentro del acompañamiento.
  if (added.includes(5)) {
    for (const a of lead.midi.filter(n => mod12(n-chord.pc) === 4)) {
      for (const b of lead.midi.filter(n => mod12(n-chord.pc) === 5)) {
        const distance = Math.abs(a-b);
        if (distance === 1 || (distance === 13 && Math.min(a,b) < 52)) severe.push([a,b]);
        else tensions.push([a,b]);
      }
    }
  }
  const tonalOutliers = scale ? added.filter(n => !scale.has(mod12(chord.pc+n))).length : 0;
  const qualityConflict = added.includes(3) && baseRelative.includes(4) ||
    added.includes(4) && (baseRelative.includes(3) || chord.qual.startsWith("sus"));
  const unresolved = added.length > 0 && !result.exact;
  const contextual = tensions.length > 0 || tonalOutliers > 0 || unresolved;
  const compatible = sanctioned && !qualityConflict && severe.length === 0;
  return { compatible, contextual, added, result, common, tensions, severe, lowDensity, tonalOutliers,
    midi:unique(notes), pcs:pitchClasses(notes), bassMidi:Math.min(...notes), topMidi:Math.max(...notes) };
}

const leadCache = new Map();
export function leadVoicings(tuning,chord) {
  const key = tuning+":"+chord.name;
  if (leadCache.has(key)) return leadCache.get(key);
  const wanted = chordPcs(chord.pc,chord.qual);
  const found = new Map();
  for (const additions of [[]].concat(colorIntervals(chord))) {
    const required = additions.map(n => mod12(chord.pc+n)).filter(n => !wanted.includes(n));
    if (additions.length && !required.length) continue;
    const allowed = unique(wanted.concat(required));
    if (allowed.length > 7) continue;
    const raw = searchFingerings(tuning,{allowed,required,maxStrings:5});
    const zones = [[],[],[],[]];
    for (const shape of raw) {
      const notes = shape.frets.flatMap((f,i) => f < 0 ? [] : [TUNINGS[tuning].midi[i]+f]);
      const shared = pitchClasses(notes).filter(pc => wanted.includes(pc)).length;
      if (!shared || (required.length >= 2 && shared < 2)) continue;
      const open = shape.frets.filter(f => f === 0).length;
      const rank = open*2.7 + Math.min(shared,3)*1.5 + (notes.length <= 4 ? 1 : 0)
        - shape.grip.cost*1.6 - shape.grip.minF*.30;
      const zone = shape.grip.minF < 3 ? 0 : shape.grip.minF < 6 ? 1 : shape.grip.minF < 10 ? 2 : 3;
      zones[zone].push({shape,rank,top:Math.max(...notes)});
    }
    for (const zone of zones) {
      zone.sort((a,b) => b.rank-a.rank);
      const tops = new Map();
      let kept = 0;
      for (const {shape,top} of zone) {
        const used = tops.get(top) ?? 0;
        if (used >= 3) continue;
        tops.set(top,used+1);
        const id = shape.frets.join(",");
        if (!found.has(id)) found.set(id,makeVoicing(tuning,chord,shape.frets,"complementaria",undefined,shape.grip));
        kept++;
        if (tops.size >= 8 || kept >= 14) break;
      }
    }
  }
  const seeds = seedVoicings(tuning,chord,"complementaria");
  const result = mergeVoicings(seeds.concat([...found.values()]));
  if (leadCache.size >= 12) leadCache.delete(leadCache.keys().next().value);
  leadCache.set(key,result);
  return result;
}

function scorePair(base,lead,analysis) {
  const stringCount = lead.midi.length;
  const color = analysis.result.exact ? analysis.added.length : 0;
  const openUnison = lead.tuning === "cgdggd" && lead.frets[3] === 0 && lead.frets[4] === 0;
  const sharedPedal = analysis.common.some(n => lead.midiByString.some((m,i) => m === n && lead.frets[i] === 0));
  const sameRegister = Math.abs(lead.topMidi-base.topMidi) <= 5 && Math.abs(lead.bassMidi-base.bassMidi) <= 7;
  const authored = lead.sources.some(s => s.type === "original");
  return Math.min(color,1)*7 + Math.max(0,color-1)*2 + lead.openStrings.length*2.7 + Number(openUnison)*4 + Number(sharedPedal)*3
    + Number(lead.characteristics.octaves)*2 + Number(authored)*3
    + Math.min(1,analysis.common.length)*2 + Number(lead.harmony.exact)*3
    + (stringCount <= 4 ? 3 : 0) - (stringCount === 2 ? 2 : 0) - lead.grip.cost*1.3
    - analysis.lowDensity*4 - analysis.tensions.length*3 - analysis.tonalOutliers*5
    - Number(analysis.contextual)*5 - Number(sameRegister && stringCount === 5)*4
    - lead.grip.maxF*.28;
}

export function pairVoicings(tuning,chord,{base = principalVoicings(tuning,chord)[0],scale = null,limit = 4} = {}) {
  if (!base || limit < 1) return [];
  const candidates = leadVoicings(tuning,chord)
    .filter(lead => lead.id !== base.id)
    .flatMap(lead => {
      const analysis = analyzePair(base,lead,chord,scale);
      if (!analysis.compatible || (analysis.added.length && !analysis.result.exact)) return [];
      const categories = classify(base,lead,analysis);
      return [{ base,lead,analysis,categories,score:scorePair(base,lead,analysis) }];
    }).sort((a,b) => b.score-a.score || a.lead.id.localeCompare(b.lead.id));
  const selected = [];
  const results = new Set();
  const styles = new Set();
  function add(pair) {
    selected.push(pair);
    results.add(pair.analysis.result.name.replace(/\/[A-G][#b]{0,2}$/,""));
    styles.add(pair.categories[0]);
  }
  const reference = candidates.find(p => p.lead.sources.some(s => s.type === "user"));
  if (reference) add(reference);
  const independent = candidates.find(p => p.lead.tuning === "cgdggd" && !p.analysis.contextual &&
    p.lead.sources.some(s => s.type === "original"));
  if (independent && selected.length < limit) add(independent);
  for (const pass of [0,1,2]) {
    for (const pair of candidates) {
      if (selected.length >= limit) return selected;
      if (selected.includes(pair)) continue;
      const symbol = pair.analysis.result.name.replace(/\/[A-G][#b]{0,2}$/,"");
      if (pass === 0 && (results.has(symbol) || pair.analysis.contextual)) continue;
      if (pass === 1 && styles.has(pair.categories[0])) continue;
      const similar = selected.some(s => s.lead.frets.filter((f,i) => f !== pair.lead.frets[i]).length < 2);
      if (!similar || pass === 2) add(pair);
    }
  }
  return selected;
}
