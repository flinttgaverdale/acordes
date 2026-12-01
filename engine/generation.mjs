import { describeGrip } from "./grip.mjs";
import { makeVoicing, mergeVoicings, seedVoicings } from "./library.mjs";
import { chordPcs, mod12, pcOf, QUALITIES } from "./theory.mjs";
import { differentVoicing } from "./sonority.mjs";
import { TUNINGS } from "./tunings.mjs";

const rawCache = new Map();

export function searchFingerings(tuning, { allowed, required = [], minStrings = 2, maxStrings = 6, maxFret = 16, allowSinglePitch = false }) {
  const tones = [...new Set(allowed)].sort((a,b) => a-b);
  const target = new Set(required);
  const key = JSON.stringify([tuning,tones,[...target].sort(),minStrings,maxStrings,maxFret,allowSinglePitch]);
  if (rawCache.has(key)) return rawCache.get(key);
  const masks = Array.from({length:12},(_,pc) => 1 << pc);
  const requiredMask = [...target].reduce((mask,pc) => mask | masks[pc],0);
  const open = TUNINGS[tuning].midi;
  const seen = new Set();
  const results = [];
  for (let start=1; start<=maxFret; start++) {
    const stop = Math.min(maxFret,start+4);
    const options = open.map(midi => {
      const row = [[-1,0]];
      for (const fret of [0,...Array.from({length:stop-start+1},(_,i) => start+i)]) {
        const pc = mod12(midi+fret);
        if (tones.includes(pc)) row.push([fret,masks[pc]]);
      }
      return row;
    });
    const suffixMask = Array(7).fill(0);
    for (let i=5; i>=0; i--) {
      suffixMask[i] = options[i].reduce((mask,[,bit]) => mask | bit,suffixMask[i+1]);
    }
    const frets = Array(6).fill(-1);
    function walk(index, mask, count, startsHere) {
      if (count > maxStrings || count+6-index < minStrings || ((mask|suffixMask[index])&requiredMask) !== requiredMask) return;
      if (index === 6) {
        // Cada forma se visita por el menor traste pulsado. Las formas abiertas se visitan una sola vez.
        if (!startsHere && (start !== 1 || frets.some(n => n > 0))) return;
        if (!allowSinglePitch && (mask & (mask-1)) === 0) return;
        const id = frets.join(",");
        if (seen.has(id)) return;
        seen.add(id);
        const grip = describeGrip(frets);
        if (grip.playable) results.push({frets:[...frets],grip});
        return;
      }
      for (const [fret,bit] of options[index]) {
        frets[index] = fret;
        walk(index+1,mask|bit,count+Number(fret >= 0),startsHere || fret === start);
      }
    }
    walk(0,0,0,false);
  }
  if (results.length <= 1600) {
    if (rawCache.size >= 16) rawCache.delete(rawCache.keys().next().value);
    rawCache.set(key,results);
  }
  return results;
}

function principalScore(v) {
  const curated = v.sources.some(source => ["conventional","original"].includes(source.type));
  const reach = v.grip.minF <= 3 ? 5 : v.grip.minF <= 6 ? 1 : 0;
  const grounded = v.rootBass && v.bassMidi<54;
  return 14*Number(curated) + 10*Number(v.rootBass) + Number(grounded)*3.5 + Math.min(v.midi.length,5)*1.25
    + Math.min(v.openStrings.length,2)*1.2 + reach - v.grip.cost*1.65
    - v.grip.minF*.52 - v.grip.skips*1.25 - v.grip.review.length*1.9 - 18*v.omissions.length;
}

const principalCache = new Map();
export function principalVoicings(tuning, chord) {
  const key = tuning+":"+chord.name;
  if (principalCache.has(key)) return principalCache.get(key);
  const q = QUALITIES[chord.qual];
  const required = chordPcs(chord.pc,chord.qual);
  const allowed = required.concat(q.optional.map(n => mod12(chord.pc+n)));
  const requestedBass = chord.bass ? pcOf(chord.bass) : null;
  const pedal = requestedBass !== null && !allowed.includes(requestedBass) ? [requestedBass] : [];
  const bassMatches = v => requestedBass === null || mod12(v.bassMidi) === requestedBass;
  const records = (tones, requiredTones) => searchFingerings(tuning,{
    allowed:tones.concat(pedal),required:requiredTones.concat(pedal),minStrings:requiredTones.length+pedal.length,
  }).map(s => makeVoicing(tuning,chord,s.frets,"principal",undefined,s.grip))
    .filter(v => bassMatches(v) && (!pedal.length ||
      v.midi.filter(n => mod12(n) === requestedBass).length === 1));
  let generated = records(allowed,required);
  if (!generated.length && q.int.length >= 5 && q.int.includes(7) && q.int.some(n => n >= 14)) {
    const reduced = required.filter(pc => pc !== mod12(chord.pc+7));
    generated = records(reduced,reduced);
  }
  const curated = seedVoicings(tuning,chord,"principal")
    .filter(v => v.grip.playable && bassMatches(v));
  const result = mergeVoicings(curated.concat(generated))
    .map(v => ({...v,score:principalScore(v)}))
    .sort((a,b) => b.score-a.score || a.id.localeCompare(b.id));
  if (principalCache.size >= 16) principalCache.delete(principalCache.keys().next().value);
  principalCache.set(key,result);
  return result;
}

export function diversePrincipals(choices, count = 4) {
  if (!choices.length || count < 1) return [];
  const selected = [choices[0]];
  while (selected.length<count) {
    let pick, best=-Infinity;
    for (const candidate of choices) {
      if (!selected.every(v => differentVoicing(v,candidate))) continue;
      const register = Math.min(...selected.map(v => Math.max(
        Math.abs(v.topMidi-candidate.topMidi),Math.abs(v.bassMidi-candidate.bassMidi))));
      const newZone = selected.every(v => Math.abs(v.grip.minF-candidate.grip.minF)>=3);
      const diversity = Math.min(register,12)*.35 + (newZone ? 4.5 : 0);
      const rank = candidate.score+diversity;
      if (rank>best) {
        pick=candidate;
        best=rank;
      }
    }
    if (!pick) break;
    selected.push(pick);
  }
  return selected;
}
