import { midiLabel, mod12, pcOf } from "./theory.mjs";

function tuning(label, midi) {
  const pitches = midi.map(n => midiLabel(n));
  const notes = pitches.map(n => n.slice(0,-1));
  return Object.freeze({
    name:label+" · "+notes.join(" "),
    notes:Object.freeze(notes),
    pitches:Object.freeze(pitches),
    midi:Object.freeze(midi),
  });
}

export const TUNINGS = Object.freeze({
  standard:tuning("Standard",[40,45,50,55,59,64]),
  openD:tuning("Open D",[38,45,50,54,57,62]),
  openG:tuning("Open G",[38,43,50,55,59,62]),
  dadgad:tuning("DADGAD",[38,45,50,55,57,62]),
  cgdggd:tuning("CGDGGD",[36,43,50,55,55,62]),
});

export function stringMidi(tuningId, frets) {
  if (!TUNINGS[tuningId]) throw new RangeError("Afinación desconocida: "+tuningId);
  if (frets.length !== 6 || [...frets].some(f => !Number.isInteger(f) || f < -1 || f > 24)) {
    throw new RangeError("Se requieren seis trastes entre -1 y 24");
  }
  return TUNINGS[tuningId].midi.map((n,i) => frets[i] < 0 ? null : n + frets[i]);
}

export function scalePcs(root, mode) {
  const start = pcOf(root);
  return new Set((mode === "min" ? [0,2,3,5,7,8,10] : [0,2,4,5,7,9,11]).map(n => mod12(start+n)));
}
