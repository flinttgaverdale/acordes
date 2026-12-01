import { midiLabel, parseChord } from "./engine/theory.mjs";
import { progressionOptions } from "./engine/voice-leading.mjs";
import { guitarCard } from "./guitar-duo.mjs";

const PROGRESSIONS = ["G D Em C","D A Bm G","C G Am F","Am F C G","Em C G D"];

export function createMotionView(el) {
  const panel=el("motionPanel");
  const body=el("motionBody");
  body.innerHTML='<form class="motion-controls" id="motionForm">'+
    '<label class="arrange-field"><span>Progresiones</span><select id="motionPreset"><option value="">Último cambio de acorde</option>'+
    PROGRESSIONS.map(value=>'<option value="'+value+'">'+value.split(" ").join(" – ")+'</option>').join("")+'</select></label>'+
    '<label class="arrange-field"><span>Acordes (de 2 a 8)</span><input id="motionChords" type="text" maxlength="160" placeholder="G D Em C"></label>'+
    '<label class="arrange-field"><span>Prioridad</span><select id="motionStyle"><option value="equilibrada">Equilibrada</option>'+
    '<option value="melódica">Melodía superior</option><option value="bordones">Bordones</option></select></label>'+
    '<button type="submit">Comparar trayectorias</button></form>'+
    '<p class="motion-line" id="motionStatus" role="status"></p>'+
    '<label class="arrange-field" id="motionRouteField" hidden><span>Trayectoria</span><select id="motionRoute"></select></label>'+
    '<div id="motionSteps"></div>';
  const input=el("motionChords"), presets=el("motionPreset"), style=el("motionStyle"), route=el("motionRoute");
  let context=null, previous=null, auto=[], routes=[], renderedChords=[], lastKey=null, manual=false;
  function show() {
    const selected=routes[Number(route.value)];
    el("motionSteps").innerHTML=selected ? selected.steps.map((pair,i)=>{
      const chord=renderedChords[i];
      const edge=selected.edges[i-1];
      const pedal=edge?.pedal.map(n=>midiLabel(n,chord.root.includes("b"))).join(", ");
      return '<section class="motion-phase"><h3>'+chord.name+' · '+pair.analysis.result.name+'</h3>'+
        '<div class="duo-grid">'+guitarCard(pair.base,"Guitarra 1")+guitarCard(pair.lead,"Guitarra 2")+'</div>'+
        (edge?'<p class="motion-line">Voz superior '+(edge.topMove>0?"+":"")+edge.topMove+' st · '+
          (edge.mainCommon.length+edge.leadCommon.length)+' notas comunes'+(pedal?' · Bordón '+pedal:'')+'</p>':'')+'</section>';
    }).join("") : "";
  }
  function calculate() {
    if (!context?.visible || !panel.open) return;
    const tokens=input.value.trim().split(/[\s,→–—]+/).filter(token=>token && token!=="-");
    const chords=tokens.map(parseChord);
    const key=JSON.stringify([context.tuningId,[...context.scale],tokens,style.value]);
    if (key===lastKey) return;
    lastKey=key;
    el("motionLabel").textContent=chords.every(Boolean)?chords.map(c=>c.name).join(" → "):"";
    const valid=chords.length>=2 && chords.length<=8 && chords.every(Boolean);
    routes=valid?progressionOptions(context.tuningId,chords,context.scale,style.value):[];
    renderedChords=chords;
    route.replaceChildren(...routes.map((path,i)=>new Option(
      (i===0?"Preferida":"Alternativa "+i)+" · "+path.steps.map(s=>midiLabel(s.lead.topMidi)).join(" → "),i)));
    el("motionRouteField").hidden=routes.length<2;
    el("motionStatus").textContent=routes.length?"" : valid ? "Algún acorde carece de una pareja viable en esta afinación." :
      "Escribe entre dos y ocho acordes separados por espacios. Por ejemplo, G D Em C.";
    show();
  }
  el("motionForm").addEventListener("submit",event=>{event.preventDefault();manual=true;calculate();});
  input.addEventListener("input",()=>{manual=true;presets.value="";});
  presets.addEventListener("change",()=>{
    manual=Boolean(presets.value);
    input.value=manual?presets.value:auto.map(c=>c.name).join(" ");
    calculate();
  });
  style.addEventListener("change",calculate);
  route.addEventListener("change",show);
  panel.addEventListener("toggle",calculate);
  return {
    update(next) {
      panel.hidden=!next?.visible;
      if (!next) { previous=null; return; }
      context=next;
      if (previous && previous.name!==next.chord.name) auto=[previous,next.chord];
      previous=next.chord;
      if (!manual && auto.length) {
        input.value=auto.map(c=>c.name).join(" ");
        el("motionLabel").textContent=auto.map(c=>c.name).join(" → ");
      }
      calculate();
    },
  };
}
