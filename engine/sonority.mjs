export const descriptions = {
  Abierta:"Deja sonar cuerdas al aire.",
  Resonante:"Los unísonos u octavas refuerzan la sonoridad.",
  Aguda:"Despeja el registro grave y lleva la voz superior más arriba.",
  "Cálida":"Refuerza el registro grave o medio.",
  "Atmosférica":"Sostiene cuerdas al aire entre voces alejadas o con notas de color.",
  "Inversión":"Redistribuye el acorde con otra nota en el bajo.",
  Minimalista:"Deja espacio a la guitarra principal con dos o tres notas.",
  Color:"Introduce un grado nuevo en el conjunto.",
};

export function differentVoicing(a,b) {
  const subset = (left,right) => left.frets.every((f,i)=>f<0 || f===right.frets[i]);
  if (a.name===b.name && (subset(a,b) || subset(b,a))) return false;
  const change = a.frets.filter((f,i) => f !== b.frets[i]).length;
  const newRegister = Math.abs(a.topMidi-b.topMidi)>=4 || Math.abs(a.bassMidi-b.bassMidi)>=4;
  if (newRegister && change > 0) return true;
  if (change < 2) return false;
  const differentPitches = a.midi.length !== b.midi.length || a.midi.some((n,i) => n !== b.midi[i]);
  return differentPitches || a.openStrings.length !== b.openStrings.length;
}

export function classify(base, lead, analysis) {
  const styles = [];
  if (analysis.added.length) styles.push("Color");
  if (lead.harmony.exact && /\/[A-G][#b]{0,2}$/.test(lead.name)) styles.push("Inversión");
  if (lead.openStrings.length >= 2 && (lead.topMidi-lead.bassMidi >= 22 || analysis.added.length)) {
    styles.push("Atmosférica");
  }
  if (lead.topMidi >= base.topMidi+5 && lead.bassMidi >= base.bassMidi+5) styles.push("Aguda");
  if (lead.midi.length <= 3) styles.push("Minimalista");
  if (lead.topMidi <= base.topMidi-3 && lead.bassMidi <= base.bassMidi+5) styles.push("Cálida");
  if (lead.characteristics.unisons || lead.characteristics.octaves) styles.push("Resonante");
  if (lead.openStrings.length) styles.push("Abierta");
  return styles;
}
