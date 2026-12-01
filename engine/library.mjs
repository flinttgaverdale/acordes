import { chordMidiLabel, chordPcs, identifyVoicing, mod12, namedMidi, parseChord, pcOf, pitchClasses, QUALITIES, relative } from "./theory.mjs";
import { stringMidi, TUNINGS } from "./tunings.mjs";
import { describeGrip } from "./grip.mjs";

const own = { type:"original", source:"Acordes Studio", distribution:"public" };
const traditional = { type:"conventional", source:"Digitación convencional", distribution:"public" };
const computed = { type:"generated", source:"Búsqueda de Acordes Studio", distribution:"public" };

const conventional = {
  C:[-1,3,2,0,1,0], D:[-1,-1,0,2,3,2], E:[0,2,2,1,0,0], G:[3,2,0,0,0,3],
  A:[-1,0,2,2,2,0], F:[1,3,3,2,1,1], Am:[-1,0,2,2,1,0],
  Em:[0,2,2,0,0,0], Dm:[-1,-1,0,2,3,1], Bm:[-1,2,4,4,3,2],
  D7:[-1,-1,0,2,1,2], A7:[-1,0,2,0,2,0], E7:[0,2,0,1,0,0],
  Cmaj7:[-1,3,2,0,0,0], Am7:[-1,0,2,0,1,0], Em7:[0,2,2,0,3,0],
};

const INDEPENDENT = {
  openD:{ D:[0,0,0,0,0,0] },
  openG:{ G:[-1,0,0,0,0,0] },
  dadgad:{ D:[0,0,0,2,0,4] },
  cgdggd:{
    C:[0,0,2,0,0,2], D:[2,2,0,2,2,4], Em:[4,4,2,0,0,2], G:[-1,0,0,4,0,0],
    Am:[-1,2,2,2,5,2], Bm:[-1,4,0,4,4,4], F:[5,5,3,2,2,3],
  },
};

const COLORS = [
  ["standard","G",[3,2,0,4,-1,-1],{type:"user",source:"Referencia del usuario",distribution:"public"}],
  ["cgdggd","C",[0,0,2,0,0,0],own],
  ["cgdggd","C",[0,0,2,4,0,0],own],
  ["cgdggd","D",[2,2,0,0,0,0],own],
  ["cgdggd","Em",[4,4,0,0,0,2],own],
  ["cgdggd","Em",[4,4,0,0,2,2],own],
  ["cgdggd","F",[5,5,3,2,0,3],own],
  ["cgdggd","G",[-1,0,2,4,0,0],own],
  ["cgdggd","G",[-1,0,0,4,0,7],own],
];

export function makeVoicing(tuning, chord, frets, role, sources = [computed], grip = describeGrip(frets)) {
  const midiByString = stringMidi(tuning,frets);
  const midi = midiByString.filter(n => n !== null).sort((a,b) => a-b);
  if (midi.length < 2) throw new RangeError("Un voicing requiere dos cuerdas sonando");
  const pcs = pitchClasses(midi);
  const intervals = relative(midi,chord.pc);
  const q = QUALITIES[chord.qual];
  const harmony = identifyVoicing(midi,chord);
  const label = n => chord.bass && n === midi[0] && mod12(n) === pcOf(chord.bass)
    ? namedMidi(n,chord.bass) : chordMidiLabel(n,harmony.root ? harmony : chord,harmony.quality);
  const noteNames = midi.map(label);
  const notesByString = midiByString.map(n => n === null ? null : label(n));
  const openStrings = frets.flatMap((f,i) => f === 0 ? [6-i] : []);
  const mutedStrings = frets.flatMap((f,i) => f < 0 ? [6-i] : []);
  const characteristics = {
    unisons:midi.length-new Set(midi).size,
    octaves:midi.some(n => midi.includes(n+12)),
    openPedal:openStrings.length >= 2,
    lowMiddle:midi.at(-1) <= 61,
    internalOpen:frets.slice(1,5).includes(0),
  };
  const bassMidi = midi[0];
  const topMidi = midi.at(-1);
  return {
    id:tuning+":"+frets.map(n => n < 0 ? "x" : n).join("-"), tuning, reference:chord.name,
    role, name:harmony.name, harmony, frets:[...frets], midiByString, notesByString, midi, noteNames, pcs, intervals,
    bassMidi, topMidi, rootBass:mod12(bassMidi) === chord.pc, extensions:harmony.extensions,
    omissions:q.int.filter(n => !intervals.includes(mod12(n))),
    openStrings, mutedStrings, grip, difficulty:grip.difficulty,
    zone:grip.minF <= 2 ? "abierta/baja" : grip.minF <= 5 ? "media-baja" : grip.minF <= 9 ? "media" : "alta",
    characteristics, sources:[...sources], validation:"algorithmic",
    distribution:sources.every(s => s.distribution === "public") ? "public" : "private",
  };
}

export function mergeVoicings(records) {
  const groups = new Map();
  for (const record of records) {
    const existing = groups.get(record.id);
    if (!existing) {
      groups.set(record.id,{ ...record, sources:[...record.sources] });
      continue;
    }
    const sources = new Map(existing.sources.concat(record.sources).map(s =>
      [JSON.stringify(Object.entries(s).sort(([a],[b]) => a.localeCompare(b))),s]));
    existing.sources = [...sources.values()];
    existing.distribution = existing.sources.every(s => s.distribution === "public") ? "public" : "private";
  }
  return [...groups.values()];
}

const seeds = Object.entries(TUNINGS).flatMap(([tuning]) =>
  Object.entries(tuning === "standard" ? conventional : INDEPENDENT[tuning] ?? {})
    .map(([symbol,frets]) => [tuning,symbol,frets,tuning === "standard" ? traditional : own,"principal"]))
  .concat(COLORS.map(seed => seed.concat("complementaria")))
  .map(([tuning,symbol,frets,source,role]) => {
    const chord = parseChord(symbol);
    return { tuning, chord, role, record:makeVoicing(tuning,chord,frets,role,[source]) };
  });

export function seedVoicings(tuning, chord, role) {
  return seeds.filter(s => s.tuning === tuning && s.chord.pc === chord.pc &&
    s.chord.qual === chord.qual && s.role === role)
    .map(s => makeVoicing(tuning,chord,s.record.frets,role,s.record.sources,s.record.grip));
}

export function libraryRecords() {
  return seeds.map(s => s.record);
}

export function hasCompleteChord(voicing, chord) {
  const expected = chordPcs(chord.pc,chord.qual);
  const allowed = expected.concat(QUALITIES[chord.qual].optional.map(n => mod12(chord.pc+n)));
  const bass = chord.bass ? pcOf(chord.bass) : null;
  if (bass !== null && mod12(voicing.bassMidi) !== bass) return false;
  const pedal = bass !== null && !allowed.includes(bass) && voicing.midi.filter(n => mod12(n)===bass).length===1;
  return expected.every(n => voicing.pcs.includes(n)) &&
    voicing.pcs.every(n => allowed.includes(n) || pedal && n===bass);
}
