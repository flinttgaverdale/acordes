const definitions = [
  ["Abierta","Las cuerdas al aire sostienen el acorde."],
  ["Resonante","Los unísonos u octavas refuerzan la sonoridad."],
  ["Melódica","La voz superior dibuja un contorno distinto."],
  ["Cálida","Las voces más bajas cambian el peso del acorde."],
  ["Atmosférica","Las cuerdas al aire sostienen notas de color."],
  ["Extendida","Añade notas de color a la armonía principal."],
  ["Minimalista","Dos o tres alturas dejan espacio a la guitarra principal."],
  ["De transición","Una tensión que puede funcionar de paso hacia el acorde siguiente."],
];
export const descriptions = Object.fromEntries(definitions);

export function classify(base, lead, analysis) {
  const traits = new Set();
  if (lead.openStrings.length) traits.add("Abierta");
  if (lead.characteristics.unisons || lead.characteristics.octaves ||
      lead.midi.some(midi => base.midi.includes(midi))) traits.add("Resonante");
  const distance = Math.abs(base.topMidi-lead.topMidi);
  if (distance >= 2 && distance <= 9 && !base.midi.includes(lead.topMidi)) traits.add("Melódica");
  if (lead.topMidi <= base.topMidi && lead.bassMidi <= base.bassMidi+12) traits.add("Cálida");
  if (lead.openStrings.length >= 2 && analysis.added.length) traits.add("Atmosférica");
  if (analysis.added.length && analysis.result.exact) traits.add("Extendida");
  if (lead.midi.length <= 3) traits.add("Minimalista");
  if (analysis.contextual) traits.add("De transición");
  return ["De transición","Atmosférica","Extendida","Cálida","Minimalista","Melódica","Resonante","Abierta"]
    .filter(label => traits.has(label));
}
