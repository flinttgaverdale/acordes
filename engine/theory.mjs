export const NAMES = ["C","C#","D","D#","E","F","F#","G","G#","A","A#","B"];
const FLATS = ["C","Db","D","Eb","E","F","Gb","G","Ab","A","Bb","B"];
export const NATURAL = { C:0, D:2, E:4, F:5, G:7, A:9, B:11 };
export const LETTERS = Object.keys(NATURAL);
export const mod12 = n => ((n % 12) + 12) % 12;
export const spell = (pc, flat = false) => (flat ? FLATS : NAMES)[mod12(pc)];

export function pcOf(note) {
  const match = /^([A-G])(b{1,2}|#{0,2})$/.exec(note);
  if (!match) return undefined;
  const [, letter, accidental] = match;
  return mod12(NATURAL[letter] + accidental.length * (accidental.startsWith("b") ? -1 : 1));
}

function quality(name, suffix, int, optional = []) {
  return { name, suffix, int, optional };
}

export const QUALITIES = {
  maj: quality("Mayor", "", [0,4,7]),
  min: quality("Menor", "m", [0,3,7]),
  "7": quality("Séptima (7)", "7", [0,4,7,10]),
  maj7: quality("Maj7", "maj7", [0,4,7,11]),
  m7: quality("Menor 7", "m7", [0,3,7,10]),
  m7b5: quality("Semidisminuido", "m7b5", [0,3,6,10]),
  dim: quality("Disminuido", "dim", [0,3,6]),
  dim7: quality("Disminuido 7", "dim7", [0,3,6,9]),
  aug: quality("Aumentado", "aug", [0,4,8]),
  sus2: quality("Sus2", "sus2", [0,2,7]),
  sus4: quality("Sus4", "sus4", [0,5,7]),
  "7sus4": quality("7sus4", "7sus4", [0,5,7,10]),
  "6": quality("Sexta", "6", [0,4,7,9]),
  m6: quality("Menor 6", "m6", [0,3,7,9]),
  add9: quality("Add9", "add9", [0,4,7,14]),
  madd9: quality("Menor add9", "m(add9)", [0,3,7,14]),
  add11: quality("Add11", "add11", [0,4,7,17]),
  madd11: quality("Menor add11", "m(add11)", [0,3,7,17]),
  "6/9": quality("Sexta y novena", "6/9", [0,4,7,9,14]),
  "9": quality("Novena", "9", [0,4,7,10,14]),
  maj9: quality("Maj9", "maj9", [0,4,7,11,14]),
  m9: quality("Menor 9", "m9", [0,3,7,10,14]),
  "11": quality("Oncena", "11", [0,4,7,10,14,17]),
  maj11: quality("Maj11", "maj11", [0,4,7,11,14,17]),
  m11: quality("Menor 11", "m11", [0,3,7,10,14,17]),
  "13": quality("Trecena", "13", [0,4,7,10,14,21], [17]),
  maj13: quality("Maj13", "maj13", [0,4,7,11,14,21], [17]),
  m13: quality("Menor 13", "m13", [0,3,7,10,14,21], [17]),
  "maj7#11": quality("Maj7 ♯11", "maj7#11", [0,4,7,11,18]),
  "5": quality("Quinta (5)", "5", [0,7]),
  mM7: quality("Menor-Maj7", "m(maj7)", [0,3,7,11]),
};

// Colores que el motor puede identificar a partir de dos guitarras.
Object.assign(QUALITIES,{
  m7add11:quality("Menor 7 add11","m7(add11)",[0,3,7,10,17]),
  m6add9:quality("Menor 6 add9","m6(add9)",[0,3,7,9,14]),
  "7add11":quality("Séptima add11","7(add11)",[0,4,7,10,17]),
  maj7add11:quality("Maj7 add11","maj7(add11)",[0,4,7,11,17]),
});

export const SUFFIX = Object.fromEntries(Object.entries(QUALITIES).map(([key,q]) => [key,q.suffix]));
const alias = new Map(Object.entries(QUALITIES).flatMap(([key,q]) => [[key,key],[q.suffix,key]]));
for (const [symbol, key] of Object.entries({
  M:"maj", min7:"m7", "m7-5":"m7b5", ø:"m7b5", ø7:"m7b5", o7:"dim7",
  "+":"aug", sus:"sus4", "7sus":"7sus4", mMaj7:"mM7",
})) alias.set(symbol, key);

export function parseChord(text) {
  if (typeof text !== "string") return null;
  const token = text.trim().replace(/\s/g,"").replaceAll("♯","#").replaceAll("♭","b").replace("−","m");
  const match = /^([A-Ga-g])(b{1,2}|#{0,2})(.*)$/.exec(token);
  if (!match) return null;
  const root = match[1].toUpperCase() + match[2];
  const [, suffix, bass] = /^(.*?)(?:\/([A-G](?:b{1,2}|#{0,2})))?$/.exec(match[3]);
  const key = alias.get(suffix.replace(/^Δ/,"maj").replace(/^M(?=\d)/,"maj"));
  if (!key) return null;
  return { root, pc:pcOf(root), qual:key, bass:bass ?? null, name:root + SUFFIX[key] + (bass ? "/" + bass : "") };
}

export const unique = values => [...new Set(values)].sort((a,b) => a-b);
export const pitchClasses = midi => unique(midi.map(mod12));
export const chordPcs = (root, quality) => unique(QUALITIES[quality].int.map(int => mod12(root+int)));
export const relative = (midi, root) => unique(midi.map(n => mod12(n-root)));
export const midiLabel = (midi, flat = false) => spell(midi,flat) + (Math.floor(midi/12)-1);

export function degreeNote(root, interval, qual) {
  const naturalDegree = {
    0:0, 1:1, 2:1, 3:2, 4:2, 5:3, 6:4, 7:4, 8:4, 9:5, 10:6, 11:6,
    14:1, 17:3, 18:3, 21:5,
  };
  const degree = interval === 9 && qual === "dim7" ? 6 : naturalDegree[interval];
  const letter = LETTERS[(LETTERS.indexOf(root[0])+degree)%7];
  const accidental = mod12(pcOf(root)+interval-NATURAL[letter]);
  return letter + ({0:"",1:"#",2:"##",10:"bb",11:"b"}[accidental] ?? "");
}

const chromaticDegrees = [0,1,14,3,4,17,18,7,8,21,10,11];

export function namedMidi(midi,note) {
  const accidental = note.slice(1);
  const offset = accidental.startsWith("b") ? -accidental.length : accidental.length;
  const unwrapped = NATURAL[note[0]]+offset;
  return note+(Math.floor((midi-unwrapped)/12)-1);
}

export function chordMidiLabel(midi,chord,quality = chord.qual) {
  const relativePc = mod12(midi-chord.pc);
  const formula = QUALITIES[quality] ?? QUALITIES[chord.qual];
  const interval = formula.int.concat(formula.optional).find(n => mod12(n) === relativePc);
  return namedMidi(midi,degreeNote(chord.root,interval ?? chromaticDegrees[relativePc],quality));
}

function inversion(root, bass, quality, key) {
  if (mod12(bass) === pcOf(root)) return "";
  const degree = quality?.int.concat(quality.optional).find(n => mod12(n+pcOf(root)) === mod12(bass));
  return "/" + (degree === undefined ? spell(bass,root.includes("b")) : degreeNote(root,degree,key));
}

const definitions = Object.entries(QUALITIES).map(([key,q]) => [
  key,q,q.int.map(mod12),q.int.concat(q.optional).map(mod12),
]);
const independentQualities = new Set(["5","maj","min","7","maj7","m7","m7b5","dim","aug","sus2","sus4"]);
const voicingNames = new Map();
for (const [key,q] of definitions.filter(([key]) => independentQualities.has(key))) {
  for (let root=0; root<12; root++) {
    const notes=chordPcs(root,key).join(",");
    if (!voicingNames.has(notes)) voicingNames.set(notes,[]);
    voicingNames.get(notes).push({root,key,q});
  }
}

export function identify(midi, chord) {
  const {root, pc, qual} = chord;
  const bass = Math.min(...midi);
  const formula = QUALITIES[qual];
  const pedal = chord.bass ? pcOf(chord.bass) : null;
  const bassIsExternal = pedal !== null && !formula.int.concat(formula.optional).map(n=>mod12(n+pc)).includes(pedal);
  const pedalNotes = bassIsExternal && mod12(bass) === pedal && midi.filter(n=>mod12(n)===pedal).length===1;
  const harmonyNotes = pedalNotes ? midi.filter(n=>n!==bass) : midi;
  const intervals = relative(harmonyNotes,pc);
  const bassSuffix = (q,key) => pedalNotes ? "/"+chord.bass : inversion(root,bass,q,key);
  const preferred = definitions.find(([key]) => key === qual);
  const ordered = [preferred,...definitions.filter(entry=>entry!==preferred)];
  for (const [key,q,required,allowed] of ordered) {
    if (required.every(n => intervals.includes(n)) && intervals.every(n => allowed.includes(n))) {
      const explicit = q.optional.filter(n => intervals.includes(mod12(n)));
      const extensions = q.int.concat(explicit).filter(n => n >= 14);
      const extras = explicit.includes(17) ? "(add11)" : "";
      return { name:root+q.suffix+extras+bassSuffix(q,key), quality:key, extensions, exact:true, complete:true, omitted:[] };
    }
  }
  const q = QUALITIES[qual];
  const omissions = q.int.filter(n => !intervals.includes(mod12(n)));
  const fifthOnly = omissions.length === 1 && omissions[0] === 7;
  if (fifthOnly && q.int.some(n => n >= 14) && intervals.every(n => q.int.map(mod12).includes(n))) {
    return { name:root+q.suffix+"(sin 5ª)"+bassSuffix(q,qual), quality:qual,
      extensions:q.int.filter(n => n >= 14), exact:true, complete:false, omitted:[7] };
  }
  const notes = relative(midi,pc).map(n => degreeNote(root,chromaticDegrees[n],qual));
  const qualifier = notes.length === 1 ? (new Set(midi).size > 1 ? "octavas" : "unísono") : "parcial";
  return { name:notes.join(" · ")+" · "+qualifier, quality:null, complete:false, omitted:omissions,
    extensions:intervals.filter(n => [2,5,6,9].includes(n) && !q.int.map(mod12).includes(n))
      .map(n => ({2:14,5:17,6:18,9:21}[n])), exact:false };
}

export function identifyVoicing(midi,chord) {
  const relativeName = identify(midi,chord);
  if (relativeName.exact) return relativeName;
  const candidates = voicingNames.get(pitchClasses(midi).join(",")) ?? [];
  const bass = Math.min(...midi);
  const grounded = candidates.filter(option => option.root === mod12(bass));
  const options = grounded.length ? grounded : candidates;
  if (options.length !== 1) return relativeName;
  const selected = options[0];
  const root = spell(selected.root,chord.root.includes("b"));
  return { name:root+selected.q.suffix+inversion(root,bass,selected.q,selected.key), quality:selected.key,
    extensions:[], root, pc:selected.root, exact:true, complete:true, omitted:[] };
}
