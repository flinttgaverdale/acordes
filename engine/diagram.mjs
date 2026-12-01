export function diagramLayout(frets) {
  const positive = frets.filter(n=>n>0);
  const lowest = positive.length ? Math.min(...positive) : 1;
  const highest = positive.length ? Math.max(...positive) : 1;
  const start = lowest<=2 && highest<=5 ? 1 : lowest;
  const rows = Math.max(3,highest-start+1);
  return {start,rows,points:frets.map((f,i)=>({fret:f,string:6-i,row:f>0 ? f-start : null}))};
}

export function svgDiagram(shape,notes) {
  const {start,rows,points}=diagramLayout(shape.frets);
  const padL=30,padT=36,stepX=22,stepY=24;
  const x=i=>padL+i*stepX, y=i=>padT+i*stepY;
  const centerY=row=>y(row)+stepY/2;
  const w=x(5)+18,h=y(rows)+11;
  const label=shape.frets.map(f=>f<0?"x":f).join(", ");
  let svg='<svg class="diag" viewBox="0 0 '+w+' '+h+'" data-start="'+start+'" role="img" aria-label="Posición '+
    label+' de sexta a primera">';
  for (let i=0;i<=rows;i++) {
    const nut=i===0&&start===1;
    svg+='<line class="'+(nut?"diag-nut":"diag-fret")+'" x1="'+padL+'" y1="'+y(i)+'" x2="'+x(5)+'" y2="'+y(i)+
      '" stroke="'+(nut?"#e0e5e0":"#5d696b")+'" stroke-width="'+(nut?3:1)+'"/>';
  }
  for (let i=0;i<6;i++) {
    svg+='<line class="diag-string" x1="'+x(i)+'" y1="'+padT+'" x2="'+x(i)+'" y2="'+y(rows)+
      '" stroke="#708080" stroke-width="'+(2-i*.2)+'"/>';
  }
  if (start>1) svg+='<text x="12" y="'+(centerY(0)+4)+
    '" fill="#b9c3be" font-size="12" text-anchor="middle" class="diag-start">'+start+'</text>';
  for (const {fret,first,last} of shape.grip.barres) {
    const cy=centerY(fret-start);
    svg+='<line class="diag-barre" data-fret="'+fret+'" data-first="'+(6-first)+'" data-last="'+(6-last)+
      '" x1="'+x(first)+'" y1="'+cy+'" x2="'+x(last)+'" y2="'+cy+
      '" stroke="#dfba7b" stroke-width="8" stroke-linecap="round"/>';
  }
  for (const {fret,string,row} of points) {
    const i=6-string;
    svg+='<g data-string="'+string+'" data-fret="'+(fret<0?"x":fret)+'"><text class="diag-label" x="'+x(i)+
      '" y="13" fill="#b5c0bb" font-size="11" font-weight="650" text-anchor="middle">'+notes[i]+'</text>';
    if (fret<0) {
      svg+='<text class="diag-label" x="'+x(i)+'" y="29" text-anchor="middle" fill="#b5c0bb" font-size="13">×</text>';
    } else if (fret===0) {
      svg+='<circle cx="'+x(i)+'" cy="24" r="4" fill="none" stroke="#b5c0bb" stroke-width="1.6" class="diag-open"/>';
    } else {
      const cy=centerY(row);
      svg+='<circle cx="'+x(i)+'" cy="'+cy+'" r="8" fill="#dfba7b" class="diag-mark"/>'+
        '<text x="'+x(i)+'" y="'+(cy+3.6)+'" font-size="10" text-anchor="middle" fill="#252018" font-weight="700" class="diag-number">'+
        fret+'</text>';
    }
    svg+='</g>';
  }
  return svg+'</svg>';
}
