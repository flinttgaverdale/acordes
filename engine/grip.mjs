// Cada cejilla cubre notas iguales; entre ellas solo puede haber notas más altas.
export function describeGrip(frets) {
  const pressed = frets.map((fret,index) => ({fret,index})).filter(n => n.fret > 0);
  const minF = pressed.length ? Math.min(...pressed.map(n => n.fret)) : 0;
  const maxF = pressed.length ? Math.max(...pressed.map(n => n.fret)) : 0;
  const barres = [];
  let fingers = pressed.length;
  for (const fret of new Set(pressed.map(n => n.fret))) {
    const indices = pressed.filter(n => n.fret === fret).map(n => n.index);
    let first = indices[0];
    let last = first;
    for (const index of indices.slice(1).concat(frets.length)) {
      if (index < frets.length && frets.slice(last+1,index).every(n => n > fret)) {
        fingers--;
      } else {
        if (first < last) barres.push({ fret, first, last });
        first = index;
      }
      last = index;
    }
  }
  let skips = 0;
  const firstSound = frets.findIndex(n => n >= 0);
  const lastSound = frets.findLastIndex(n => n >= 0);
  if (firstSound >= 0) skips = frets.slice(firstSound,lastSound).filter(n => n < 0).length;
  const span = maxF-minF;
  const stretch = span * (minF <= 3 ? 1.25 : 0.9);
  const reach = 2 ** (-(Math.max(1,minF)-1)/12) - 2 ** (-Math.max(1,maxF)/12);
  const cost = fingers*1.35 + stretch + barres.length*0.85 + skips*1.2 + maxF*0.07;
  const playable = fingers <= 4 && span <= 4 && reach < 0.26 && !(span === 4 && minF <= 3 && fingers >= 3);
  const difficulty = cost < 5 ? "Fácil" : cost < 9 ? "Media" : "Alta";
  return { minF, maxF, span, reach, fingers, barres, skips, cost, playable, difficulty };
}
