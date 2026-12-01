import { chordPcs, identify, mod12, pcOf, pitchClasses, QUALITIES, unique } from "./theory.mjs";
import { makeVoicing, mergeVoicings, seedVoicings } from "./library.mjs";
import { principalVoicings, searchFingerings } from "./generation.mjs";
import { classify, differentVoicing } from "./sonority.mjs";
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

export function analyzePair(base,lead,chord,scale = null) {
  const formula = QUALITIES[chord.qual];
  const wanted = formula.int.map(mod12);
  const baseRelative = base.pcs.map(n => mod12(n-chord.pc));
  const leadRelative = lead.pcs.map(n => mod12(n-chord.pc));
  const added = leadRelative.filter(n => !baseRelative.includes(n) && !wanted.includes(n)).sort((a,b) => a-b);
  const colors = colorIntervals(chord);
  const sanctioned = !added.length || colors.some(group => added.every(n => group.includes(n)));
  const baseMidi = unique(base.midi), leadMidi = unique(lead.midi);
  const common = baseMidi.filter(n => leadMidi.includes(n));
  const midi = unique(baseMidi.concat(leadMidi));
  const bassMidi = midi[0], topMidi = midi.at(-1);
  const result = identify(midi,chord);
  const severe = [], tensions = [];
  let lowDensity = 0;
  for (const a of baseMidi) for (const b of leadMidi) {
    const distance = Math.abs(a-b);
    if (a < 51 && b < 51 && distance > 0 && distance < 5) lowDensity++;
  }
  for (const color of leadMidi.filter(n=>added.includes(mod12(n-chord.pc)))) {
    const degree = mod12(color-chord.pc);
    for (const note of midi) {
      const known = mod12(note-chord.pc);
      const distance = Math.abs(note-color);
      const againstThird = known === 4 && degree === 5;
      const low = Math.min(note,color) < 52;
      if ((againstThird && (distance === 1 || (distance === 13 && low))) || (low && distance === 1)) {
        severe.push([note,color]);
      } else if (againstThird || distance === 1 || distance === 13) {
        tensions.push([note,color]);
      }
    }
  }
  const combined = unique(midi.map(n=>mod12(n-chord.pc)));
  const conflicts = [[3,4],[10,11]].some(([a,b])=>combined.includes(a) && combined.includes(b) &&
    (added.includes(a) || added.includes(b)));
  const bassColor = !baseMidi.includes(bassMidi) && added.includes(mod12(bassMidi-chord.pc));
  const wrongBass = chord.bass && mod12(bassMidi)!==pcOf(chord.bass);
  const tonalOutliers = scale ? added.filter(n => !scale.has(mod12(chord.pc+n))).length : 0;
  const contextual = tensions.length>0 || tonalOutliers>0;
  const compatible = sanctioned && !conflicts && !wrongBass && !bassColor && !severe.length &&
    result.exact && base.grip.playable && lead.grip.playable;
  const newRegister = leadMidi.filter(n=>!baseMidi.includes(n)).length;
  return { compatible, contextual, added, result, common, tensions, severe, lowDensity, tonalOutliers,
    midi, pcs:pitchClasses(midi), bassMidi, topMidi, newRegister };
}

const leadCache = new Map();
export function leadVoicings(tuning,chord) {
  const key = tuning+":"+chord.name;
  if (leadCache.has(key)) return leadCache.get(key);
  const wanted = chordPcs(chord.pc,chord.qual);
  const found = new Map(), profiles = new Set();
  for (const additions of [[]].concat(colorIntervals(chord))) {
    const required = unique(additions.map(n => mod12(chord.pc+n)).filter(n => !wanted.includes(n)));
    const profile = required.join(",");
    const allowed = unique(wanted.concat(required));
    if (profiles.has(profile) || allowed.length > 7) continue;
    if (required.length && !identify(allowed.map(n=>60+n),{...chord,bass:null}).exact) continue;
    profiles.add(profile);
    const raw = searchFingerings(tuning,{allowed,required,allowSinglePitch:!required.length});
    const groups = new Map();
    for (const shape of raw) {
      const notes = shape.frets.flatMap((f,i) => f < 0 ? [] : [TUNINGS[tuning].midi[i]+f]);
      const shared = pitchClasses(notes).filter(pc => wanted.includes(pc)).length;
      if (!shared || (required.length >= 2 && shared < 2)) continue;
      const open = shape.frets.filter(f => f === 0).length;
      const {grip} = shape;
      const span = Math.max(...notes)-Math.min(...notes);
      const splitG = tuning==="cgdggd" && (
        shape.frets[3]===0 && shape.frets[4]>0 || shape.frets[4]===0 && shape.frets[3]>0);
      const rank = Math.min(open,2)*.9 + Math.min(shared,3)*.65 + Math.min(span,24)*.04 + Number(splitG)*.75
        - grip.cost - grip.review.length - grip.minF*.13;
      const zone = grip.minF < 3 ? 0 : grip.minF < 6 ? 1 : grip.minF < 10 ? 2 : 3;
      const family = notes.length <= 3 ? "sparse" : notes.length === 6 ? "full" : "middle";
      const group = zone+family+(open && grip.minF>=6 ? "open" : "");
      if (!groups.has(group)) groups.set(group,[]);
      groups.get(group).push({shape,rank,top:Math.max(...notes)});
    }
    for (const group of groups.values()) {
      group.sort((a,b) => b.rank-a.rank);
      const tops = new Map();
      let kept = 0;
      for (const {shape,top} of group) {
        const used = tops.get(top) ?? 0;
        if (used >= 2) continue;
        tops.set(top,used+1);
        const id = shape.frets.join(",");
        if (!found.has(id)) found.set(id,makeVoicing(tuning,chord,shape.frets,"complementaria",undefined,shape.grip));
        if (++kept >= 6) break;
      }
    }
  }
  const seeds = seedVoicings(tuning,chord,"complementaria").filter(v=>v.grip.playable);
  const result = mergeVoicings(seeds.concat([...found.values()]));
  if (leadCache.size >= 12) leadCache.delete(leadCache.keys().next().value);
  leadCache.set(key,result);
  return result;
}

function scorePair(base,lead,analysis) {
  const open = lead.openStrings.length;
  const span = lead.topMidi-lead.bassMidi;
  const pedal = lead.midiByString.some((n,i)=>lead.frets[i]===0 && base.midi.includes(n));
  const openHigh = open && lead.grip.minF>=6 && span>=17;
  const unisonG = lead.tuning==="cgdggd" && lead.frets[3]===0 && lead.frets[4]===0;
  const splitG = lead.tuning==="cgdggd" && (
    lead.frets[3]===0 && lead.frets[4]>0 || lead.frets[4]===0 && lead.frets[3]>0);
  const repeatedLayout = analysis.newRegister===0 && lead.midi.length>=base.midi.length;
  const crosses = lead.bassMidi<base.bassMidi-5;
  return Math.min(open,2)*.95 + Number(openHigh)*1.8 + Number(pedal)*1.25
    + Number(unisonG)*1.25 + Number(splitG)*.9 + Number(lead.characteristics.octaves)*.75
    + Math.min(analysis.newRegister,3)*1.35 + Number(lead.harmony.complete)*1.25
    + (analysis.added.length===1 ? 2.45 : analysis.added.length ? 1.7 : 0)
    - Number(repeatedLayout)*3.2 - Number(crosses)*1.7 - lead.grip.cost*1.35
    - lead.grip.review.length*1.65 - analysis.lowDensity*2.7
    - Math.min(analysis.tensions.length,3)*2.1 - analysis.tonalOutliers*3.1 - lead.grip.maxF*.09;
}

export function pairVoicings(tuning,chord,{base = principalVoicings(tuning,chord)[0],scale = null,limit = 4,
  continuity = () => 0} = {}) {
  if (!base || limit < 1) return [];
  const candidates = leadVoicings(tuning,chord).flatMap(lead => {
    if (lead.id===base.id) return [];
    const analysis = analyzePair(base,lead,chord,scale);
    if (!analysis.compatible) return [];
    const pair = {base,lead,analysis,categories:classify(base,lead,analysis),score:scorePair(base,lead,analysis)};
    pair.rank = pair.score+Math.max(-1,Math.min(1,continuity(pair)));
    return [pair];
  }).sort((a,b) => b.rank-a.rank || a.lead.id.localeCompare(b.lead.id));
  const selected = [];
  const best = candidates[0]?.rank ?? -Infinity;
  const reference = candidates.find(p => p.lead.sources.some(s => s.type === "user"));
  if (reference) selected.push(reference);

  while (selected.length<limit) {
    const remaining = candidates.filter(p=>selected.every(s=>differentVoicing(s.lead,p.lead)));
    if (!remaining.length) break;
    const acceptable = remaining.filter(p=>p.rank>=best-9 && (!p.analysis.contextual || p.rank>=best-4));
    if (selected.length>=3 && !acceptable.length) break;
    const available = acceptable.length ? acceptable : remaining;
    const unused = available.filter(p=>!p.analysis.added.length ||
      selected.every(s=>p.analysis.result.quality!==s.analysis.result.quality));
    const pool = unused.length ? unused : available;
    const symbols = new Set(selected.map(p=>p.analysis.result.quality));
    const hasPure = selected.some(p=>!p.analysis.added.length);
    const hasColor = selected.some(p=>p.analysis.added.length);
    let pick, winning = -Infinity;
    for (const p of pool) {
      const variant = selected.length ? Math.min(...selected.map(s=>Math.max(
        Math.abs(s.lead.topMidi-p.lead.topMidi),Math.abs(s.lead.bassMidi-p.lead.bassMidi)))) : 0;
      const style = p.categories.some(c=>selected.every(s=>!s.categories.includes(c)));
      const needed = selected.length>0 && (p.analysis.added.length ? !hasColor && !p.analysis.contextual : !hasPure);
      const rank = p.rank + Math.min(variant,12)*.27 + Number(style)*1.35
        + Number(!symbols.has(p.analysis.result.quality))*1.1 + Number(needed)*2.8;
      if (rank>winning) {
        pick=p;
        winning=rank;
      }
    }
    selected.push(pick);
  }
  return selected;
}
