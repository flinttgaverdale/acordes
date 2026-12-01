const SCALE_MM = 648;
const fretPosition = fret => SCALE_MM*(1-2**(-(fret-.30)/12));
const positions = Array.from({length:25},(_,fret) => fret === 0 ? 0 : fretPosition(fret));
const cache = new Map();

// Explores finger contacts (single notes or supported bars) for a normal four-finger hand.
export function describeGrip(frets) {
  const key = frets.join(",");
  if (cache.has(key)) return cache.get(key);
  const pressed = frets.filter(f => f > 0);
  const minF = pressed.length ? Math.min(...pressed) : 0;
  const maxF = pressed.length ? Math.max(...pressed) : 0;
  const span = maxF-minF;
  const reachMm = positions[maxF]-positions[minF];
  const sounding = frets.map((f,i) => f >= 0 ? i : -1).filter(i => i >= 0);
  const skips = sounding.length ? sounding.at(-1)-sounding[0]+1-sounding.length : 0;
  const mask = frets.reduce((bits,f,i) => f > 0 ? bits|(1<<i) : bits,0);
  let minFingers = pressed.length;
  let best;

  const contacts = frets.map((fret,first) => {
    if (fret <= 0) return [];
    let bits = 1<<first;
    const options = [{fret,first,last:first,bits}];
    for (let last=first+1; last<6 && frets[last]>=fret; last++) {
      if (frets[last] !== fret) continue;
      bits |= 1<<last;
      // A wide upper barre over a lower planted finger is too speculative for this model.
      if (fret === minF || last-first <= 2) options.push({fret,first,last,bits});
    }
    return options;
  });
  const plan = [];
  function evaluate() {
    minFingers = Math.min(minFingers,plan.length);
    const barres = plan.filter(n => n.last>n.first);
    const wide = barres.find(n => n.last-n.first >= 3);
    const upperBars = barres.filter(n => n.fret !== minF);
    const stretchLimit = wide ? 129 : plan.length <= 2 ? 154 : plan.length === 3 ? 141 : minF <= 3 ? 124 : 134;
    if (reachMm > stretchLimit || upperBars.length > 1) return;
    let diagonal = 0;
    for (const a of plan) for (const b of plan) {
      if (b.fret <= a.fret || a.last-a.first >= 3) continue;
      const transverse = Math.max(0,a.first-b.last,b.first-a.last);
      const distance = positions[b.fret]-positions[a.fret];
      if (distance > 111 && transverse >= 4) return;
      if (distance > 78 && transverse >= 3) diagonal++;
    }
    const stacked = plan.length-new Set(plan.map(n => n.fret)).size;
    const review = [];
    if (reachMm > 104 || diagonal) review.push("estiramiento");
    if (skips > 1) review.push("apagado interior");
    if (upperBars.length) review.push("cejilla superior");
    if (stacked >= 3) review.push("dedos juntos");
    const cost = plan.length*1.28 + reachMm/34 + skips*.85 + diagonal
      + barres.reduce((sum,n) => sum+(n.fret === minF ? .48+(n.last-n.first)*.13 : 1.65),0)
      + stacked*.22 + maxF*.045;
    if (!best || cost < best.cost) {
      best = {cost,review,fingers:plan.length,barres:barres.map(({fret,first,last}) => ({fret,first,last}))};
    }
  }
  function cover(bits) {
    if (!bits) return evaluate();
    if (plan.length===4) return;
    const first = 31-Math.clz32(bits & -bits);
    for (const contact of contacts[first]) {
      if ((bits & contact.bits) !== contact.bits) continue;
      plan.push(contact);
      cover(bits ^ contact.bits);
      plan.pop();
    }
  }
  if (span <= 4 && reachMm <= 154) cover(mask);
  const playable = Boolean(best);
  const cost = best?.cost ?? Infinity;
  const difficulty = cost < 5 ? "Fácil" : cost < 9 ? "Media" : "Alta";
  const result = {
    minF,maxF,span,reach:reachMm/SCALE_MM,reachMm,
    minimumFingers:minFingers,fingers:best?.fingers ?? pressed.length,barres:best?.barres ?? [],
    skips,cost,playable,difficulty,review:best?.review ?? ["sin plan de cuatro dedos"],
  };
  if (cache.size >= 30000) cache.clear();
  cache.set(key,result);
  return result;
}
