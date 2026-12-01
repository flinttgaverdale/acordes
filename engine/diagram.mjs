export function svgDiagram(shape,tns){
 const played=shape.frets.filter(f=>f>0);
 const minF=played.length?Math.min(...played):1;
 const startFret=(minF<=4 && shape.maxF<=5)?1:minF;
 const nStrings=tns.length,padL=28,padT=27,stepX=19,stepY=24,count=5;
 const sx=i=>padL+i*stepX, fy=i=>padT+i*stepY;
 const w=padL*2+(nStrings-1)*stepX,h=padT+count*stepY+9;
 let svg='<svg class="diag" viewBox="0 0 '+w+' '+h+'" role="img" aria-label="Posición '+shape.frets.map(f=>f<0?"x":f).join(", ")+'">';
 for(let i=1;i<=count;i++)svg+='<line x1="'+padL+'" y1="'+fy(i)+'" x2="'+sx(nStrings-1)+'" y2="'+fy(i)+'" stroke="#5d696b" stroke-width="1"/>';
 for(let i=0;i<nStrings;i++)svg+='<line x1="'+sx(i)+'" y1="'+padT+'" x2="'+sx(i)+'" y2="'+fy(count)+'" stroke="#708080" stroke-width="'+(2-i*.2)+'"/>';
 if(startFret===1)svg+='<line x1="'+padL+'" y1="'+padT+'" x2="'+sx(nStrings-1)+'" y2="'+padT+'" stroke="#e0e5e0" stroke-width="3.6"/>';
 else svg+='<text x="12" y="'+(padT+17)+'" fill="#aeb9b5" font-size="11" text-anchor="middle">'+startFret+'</text>';
 for(const {fret,first,last} of shape.grip.barres){
  const y=fy(fret-startFret+1)-stepY/2;
  svg+='<line class="diag-barre" x1="'+sx(first)+'" y1="'+y+'" x2="'+sx(last)+'" y2="'+y+'" stroke="#dfba7b" stroke-width="9" stroke-linecap="round"/>';
 }
 for(let i=0;i<nStrings;i++){
  const f=shape.frets[i],x=sx(i);
  svg+='<text x="'+x+'" y="12" fill="#b5c0bb" font-size="10" font-weight="650" text-anchor="middle">'+tns[i]+'</text>';
  if(f<0)svg+='<text x="'+x+'" y="'+(padT-8)+'" text-anchor="middle" fill="#b5c0bb" font-size="13">×</text>';
  else if(f===0)svg+='<circle cx="'+x+'" cy="'+(padT-9)+'" r="4" fill="none" stroke="#b5c0bb" stroke-width="1.6"/>';
  else{
   const y=fy(f-startFret+1)-stepY/2;
   if(y>=padT&&y<=fy(count)){
    svg+='<circle cx="'+x+'" cy="'+y+'" r="8" fill="#dfba7b"/>';
    svg+='<text x="'+x+'" y="'+(y+3.6)+'" font-size="10" text-anchor="middle" fill="#252018" font-weight="700">'+f+'</text>';
   }
  }
 }
 return svg+'</svg>';
}
