import { svgDiagram } from "./engine/diagram.mjs";
import { diversePrincipals, principalVoicings } from "./engine/generation.mjs";
import { pairVoicings } from "./engine/complement.mjs";
import { descriptions } from "./engine/sonority.mjs";
import { degreeNote } from "./engine/theory.mjs";
import { transition } from "./engine/voice-leading.mjs";
import { TUNINGS } from "./engine/tunings.mjs";

export function guitarCard(voicing, detail = "") {
  const {review} = voicing.grip;
  const pitches = voicing.notesByString.map(n=>n??"×").join(" · ");
  const frets = voicing.frets.map(n => n < 0 ? "×" : n).join("–");
  const caution = review.length ? '<span class="grip-review">A comprobar</span>' : "";
  return '<article class="shape" data-voicing="'+voicing.id+'"><div class="head"><span class="cname">'+
    voicing.name+'</span><span class="pos">'+voicing.difficulty+'</span></div>'+
    '<div class="diagwrap">'+svgDiagram(voicing,TUNINGS[voicing.tuning].notes)+'</div>'+
    '<div class="duo-frets" aria-label="Trastes de sexta a primera">'+frets+'</div>'+caution+
    '<details class="guitar-details"><summary>Notas y digitación</summary>'+
    '<div class="duo-notes" aria-label="Notas de sexta a primera">'+pitches+'</div>'+
    '<p class="duo-hint">'+voicing.grip.fingers+' dedo'+(voicing.grip.fingers===1?"":"s")+
    ' estimado'+(voicing.grip.fingers===1?"":"s")+(review.length?" · "+review.join(", "):"")+'</p>'+
    (detail ? '<p class="duo-hint">'+detail+'</p>' : '')+'</details></article>';
}

function contribution(pair,chord) {
  const {analysis,lead,categories,base} = pair;
  if (lead.sources.some(s=>s.type==="user")) return "Refuerza Sol mayor desde el registro grave y medio, con Si en dos octavas.";
  if (analysis.added.length) {
    const colors = analysis.added.map(pc => degreeNote(chord.root,({2:14,5:17,6:18,9:21})[pc]??pc,chord.qual));
    const sustain = lead.openStrings.length >= 2 ? " con resonancia al aire" : "";
    return (analysis.contextual ? "Color contextual de " : "Añade ")+colors.join(" y ")+sustain+".";
  }
  if (lead.topMidi < base.topMidi && categories.includes("Cálida")) return descriptions.Cálida;
  return descriptions[categories[0]] ?? "Redistribuye las notas del acorde.";
}

export function createGuitarView(el,redraw) {
  let duo=false;
  let last=null, previous=null;
  const bases=new Map();
  for (const [id,value] of [["soloView",false],["duoView",true]]) {
    el(id).addEventListener("click",()=>{duo=value;redraw();});
  }
  return {
    isDuo:()=>duo,
    resetContext() { last=null; previous=null; },
    render(tuning,chord,scale) {
      for (const [id,active] of [["soloView",!duo],["duoView",duo]]) {
        el(id).classList.toggle("on",active);
        el(id).setAttribute("aria-pressed",String(active));
      }
      el("resultKind").textContent=duo?"Dos guitarras · ":"Posiciones de ";
      const shapes=diversePrincipals(principalVoicings(tuning,chord));
      if (!duo) {
        last=null; previous=null;
        el("count").textContent=shapes.length+" posiciones";
        el("shapes").innerHTML=shapes.map(shape=>guitarCard(shape)).join("") ||
          '<p id="empty">No se encontraron posiciones para este acorde y afinación.</p>';
        return;
      }
      const container=el("duoPairs");
      const key=tuning+":"+chord.name;
      const base=shapes.find(shape=>shape.id===bases.get(key)) ?? shapes[0];
      const count=el("count");
      if (!base) {
        last=null; previous=null;
        count.textContent="0 alternativas";
        container.innerHTML='<p id="empty">No se encontró una posición principal para este acorde y afinación.</p>';
        return;
      }
      if (last?.tuning!==tuning) previous=null;
      else if (last.chord.name!==chord.name) previous=last;
      const continuity=previous ? pair=>-transition(previous.pair,pair).cost/24 : undefined;
      const pairs=pairVoicings(tuning,chord,{base,scale,continuity});
      count.textContent=pairs.length+" alternativa"+(pairs.length===1?"":"s");
      const selector=shapes.length>1 ? '<label class="arrange-field"><span>Posición principal</span><select id="principalShape">'+
        shapes.map(s=>'<option value="'+s.id+'"'+(s===base?' selected':'')+'>'+s.name+' · '+
          s.frets.map(n=>n<0?"×":n).join("–")+'</option>').join("")+'</select></label>' : "";
      const styles=new Set();
      container.innerHTML='<section class="duo-main"><div class="duo-part-title"><strong>Guitarra 1 · Principal</strong></div>'+
        '<div class="duo-main-card">'+guitarCard(base)+'</div>'+selector+'</section>'+
        '<div class="duo-options-title"><strong>Guitarra 2 · Complementaria</strong></div>'+
        '<div class="duo-alternatives">'+(pairs.map(pair=>{
          const style=pair.categories.find(label=>!styles.has(label))??pair.categories[0]??"Voces de apoyo";
          styles.add(style);
          return '<div class="duo-alt"><p class="duo-alt-head">'+style+'</p>'+guitarCard(pair.lead,contribution(pair,chord))+
            '<p class="duo-result">En conjunto <strong>'+pair.analysis.result.name+'</strong></p></div>';
        }).join("") ||
          '<p class="duo-hint">No se encontraron acompañamientos compatibles para esta posición.</p>')+'</div>';
      el("principalShape")?.addEventListener("change",event=>{
        bases.set(key,event.target.value);
        redraw();
        el("principalShape")?.focus({preventScroll:true});
      });
      last=pairs[0] ? {tuning,chord,pair:pairs[0]} : null;
      return previous && last ? {previous,current:last} : null;
    },
  };
}
