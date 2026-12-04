import { degreeNote, LETTERS, mod12, NATURAL, parseChord, pcOf, QUALITIES, SUFFIX } from "./engine/theory.mjs";
import { scalePcs, TUNINGS } from "./engine/tunings.mjs";
import { createFavoritesView } from "./favorites.mjs";
import { createGuitarView } from "./guitar-duo.mjs";
import { createMotionView } from "./guitar-motion.mjs";
import { PIANO_CHOICES, renderPiano } from "./piano.mjs";

const el = id => document.getElementById(id);
let tuningId = "openD";
let instrument = "guitar";
let guitarSelection = null;
let pianoSelection = null;
const guitar = createGuitarView(el,drawResults);
const motion = createMotionView(el);
const favorites = createFavoritesView(el,openFavorite);

/* Tonalidades en orden de quintas. Parejas de relativo mayor / menor. */
const CIRCLE=[
 ["C","Am"],["G","Em"],["D","Bm"],["A","F#m"],["E","C#m"],["B","G#m"],
 ["F#","D#m"],["Db","Bbm"],["Ab","Fm"],["Eb","Cm"],["Bb","Gm"],["F","Dm"]
];
const MAJOR=[0,2,4,5,7,9,11],MINOR=[0,2,3,5,7,8,10];
const TRI_MAJ=["maj","min","min","maj","maj","min","dim"];
const TRI_MIN=["min","dim","maj","min","min","maj","maj"];
const SEV_MAJ=["maj7","m7","m7","maj7","7","m7","m7b5"];
const SEV_MIN=["m7","m7b5","maj7","m7","m7","maj7","7"];
const ROM_MAJ=["I","ii","iii","IV","V","vi","vii°"];
const ROM_MIN=["i","ii°","III","iv","v","VI","VII"];
let currentKey="C",currentMode="maj",degree=0,useSevenths=false,custom=false;
function noteSpell(rootName,mode){
 const start=LETTERS.indexOf(rootName.charAt(0));
 const intervals=mode==="maj"?MAJOR:MINOR;
 return intervals.map((d,i)=>{
  const letter=LETTERS[(start+i)%7];
  const diff=mod12(pcOf(rootName)+d-NATURAL[letter]);
  return letter+(diff===0?"":diff===1?"#":diff===11?"b":diff===2?"##":"");
 });
}
function currentDegrees(){
 const root=currentMode==="min"?currentKey.slice(0,-1):currentKey;
 const names=noteSpell(root,currentMode);
 const qualities=useSevenths?(currentMode==="maj"?SEV_MAJ:SEV_MIN):(currentMode==="maj"?TRI_MAJ:TRI_MIN);
 const romans=currentMode==="maj"?ROM_MAJ:ROM_MIN;
 return names.map((name,i)=>({root:name,qual:qualities[i],roman:romans[i],name:name+SUFFIX[qualities[i]]}));
}
function currentChord(){
 if(custom){
  const name=document.getElementById("root").value,qual=document.getElementById("quality").value;
  return {root:name,qual,name:name+SUFFIX[qual]};
 }
 return currentDegrees()[degree];
}
function xy(r,a){
 const t=a*Math.PI/180;return [180+r*Math.cos(t),180+r*Math.sin(t)];
}
function sector(r1,r2,a1,a2){
 const a=xy(r2,a1),b=xy(r2,a2),c=xy(r1,a2),d=xy(r1,a1);
 return "M"+a.join(" ")+" A"+r2+" "+r2+" 0 0 1 "+b.join(" ")+" L"+c.join(" ")+" A"+r1+" "+r1+" 0 0 0 "+d.join(" ")+" Z";
}
function drawCircle(){
 let html='<svg viewBox="0 0 360 360" role="group" aria-label="Círculo de quintas">';
 CIRCLE.forEach((pair,i)=>{
  ["maj","min"].forEach(mode=>{
   const key=pair[mode==="maj"?0:1];
   const selected=currentKey===key&&currentMode===mode;
   const angle=-90+i*30,r1=mode==="maj"?118:69,r2=mode==="maj"?169:116;
   const c=xy((r1+r2)/2,angle);
   html+='<g class="wheel-sector" data-key="'+key+'" data-mode="'+mode+'" role="button" tabindex="0" aria-label="'+key+' '+(mode==="maj"?"mayor":"menor")+'" aria-pressed="'+selected+'">';
   html+='<path d="'+sector(r1,r2,angle-14.6,angle+14.6)+'"/>';
   html+='<text x="'+c[0].toFixed(2)+'" y="'+c[1].toFixed(2)+'" font-size="'+(mode==="maj"?17:13)+'" font-weight="650" text-anchor="middle" dominant-baseline="central">'+key+'</text></g>';
  });
 });
 html+='<circle cx="180" cy="180" r="66" class="wheel-core"/>';
 html+='<text x="180" y="174" font-size="27" font-weight="700" text-anchor="middle">'+currentKey+'</text>';
 html+='<text x="180" y="198" font-size="11" letter-spacing="2" text-anchor="middle">'+(currentMode==="maj"?"MAYOR":"MENOR")+'</text></svg>';
 document.getElementById("circle").innerHTML=html;
}
function drawChords(){
 document.getElementById("keyName").textContent=currentKey+(currentMode==="maj"?" mayor":" menor");
 document.getElementById("triads").classList.toggle("on",!useSevenths);
 document.getElementById("sevenths").classList.toggle("on",useSevenths);
 document.getElementById("triads").setAttribute("aria-pressed",String(!useSevenths));
 document.getElementById("sevenths").setAttribute("aria-pressed",String(useSevenths));
 document.getElementById("degreeChords").innerHTML=currentDegrees().map((c,i)=>'<button type="button" class="degree'+(!custom&&i===degree?" on":"")+'" data-degree="'+i+'" aria-pressed="'+(!custom&&i===degree)+'"><span class="roman">'+c.roman+'</span><strong>'+c.name+'</strong></button>').join("");
 document.getElementById("extraBox").hidden=!custom;
 document.getElementById("extraToggle").setAttribute("aria-expanded",String(custom));
 document.getElementById("extraToggle").textContent=custom?"Volver a los acordes de la tonalidad":"Elegir otro acorde";
}
function drawResults() {
 const chord=parseChord(currentChord().name);
 const isPiano=instrument==="piano";
 el("duoSwitch").hidden=isPiano;
 el("duoPairs").hidden=isPiano || !guitar.isDuo();
 el("shapes").hidden=!isPiano && guitar.isDuo();
 favorites.render(tuningId,isPiano ? null : chord);
 if(isPiano){
  renderPiano(chord);
  guitar.resetContext();
  motion.update(null);
  return;
 }
 const scale=scalePcs(currentMode==="min"?currentKey.slice(0,-1):currentKey,currentMode);
 el("chosenChord").textContent=chord.name;
 el("notesLine").textContent=QUALITIES[chord.qual].int.map(n=>degreeNote(chord.root,n,chord.qual)).join(" · ");
 motion.update(guitar.render(tuningId,chord,scale));
}

function render(){drawCircle();drawChords();drawResults();}
function chooseWheel(el){
 const restoreFocus=document.activeElement===el;
 currentKey=el.dataset.key;currentMode=el.dataset.mode;degree=0;custom=false;render();
 if(restoreFocus)document.querySelector('#circle [aria-pressed="true"]').focus({preventScroll:true});
}
function showStrings() {
 el("strings").replaceChildren(...TUNINGS[tuningId].notes.map((note,index)=>{
  const item=document.createElement("span");
  item.className="stringnote";
  item.title=TUNINGS[tuningId].pitches[index];
  item.textContent=note;
  return item;
 }));
}

function setTuning(tuning) {
 tuningId=tuning;
 el("preset").value=tuning;
 try { localStorage.setItem("acordes:tuning",tuning); } catch {}
 showStrings();
}

function openFavorite({tuning,root,quality}) {
 setTuning(tuning);
 const roots=el("root");
 if (![...roots.options].some(option=>option.value===root)) roots.add(new Option(root,root));
 roots.value=root;
 el("quality").value=quality;
 custom=true;
 drawChords();
 drawResults();
 el("resultsHeading").focus();
}

function boot(){
 const preset=document.getElementById("preset");
 for(const [key,value] of Object.entries(TUNINGS)){
  preset.add(new Option(value.name.split(" · ")[0],key));
 }
 /* Recordar afinación: inicio Open D; después respetar la última elección. */
 let savedTuning="openD";
 try{const prior=localStorage.getItem("acordes:tuning");
   if(prior&&Object.hasOwn(TUNINGS,prior))savedTuning=prior;}catch(_){}
 preset.value=savedTuning;tuningId=savedTuning;
 const root=document.getElementById("root"),qual=document.getElementById("quality");
 for(const n of ["C","C#","Db","D","D#","Eb","E","F","F#","Gb","G","G#","Ab","A","A#","Bb","B"]){
  const o=document.createElement("option");o.value=n;o.textContent=n;root.appendChild(o);
 }
 for(const k of Object.keys(QUALITIES)){
  const o=document.createElement("option");o.value=k;o.textContent=QUALITIES[k].name;qual.appendChild(o);
 }
 root.value="C";qual.value="maj";
 preset.addEventListener("change",()=>{setTuning(preset.value);drawResults();});
 document.getElementById("circle").addEventListener("click",e=>{
  const el=e.target.closest(".wheel-sector");if(el)chooseWheel(el);
 });
 document.getElementById("circle").addEventListener("keydown",e=>{
  if(e.key!=="Enter"&&e.key!==" ")return;
  const el=e.target.closest(".wheel-sector");
  if(el){e.preventDefault();chooseWheel(el);}
 });
 document.getElementById("degreeChords").addEventListener("click",e=>{
  const el=e.target.closest("[data-degree]");if(!el)return;
  const restoreFocus=document.activeElement===el;
  degree=Number(el.dataset.degree);custom=false;drawChords();drawResults();
  if(restoreFocus)document.querySelector('#degreeChords [aria-pressed="true"]').focus({preventScroll:true});
 });
 document.getElementById("triads").addEventListener("click",()=>{useSevenths=false;drawChords();drawResults();});
 document.getElementById("sevenths").addEventListener("click",()=>{useSevenths=true;drawChords();drawResults();});
 document.getElementById("extraToggle").addEventListener("click",()=>{custom=!custom;drawChords();drawResults();});
 root.addEventListener("change",()=>{custom=true;drawChords();drawResults();});
 qual.addEventListener("change",()=>{custom=true;drawChords();drawResults();});
 showStrings();
 const wide = matchMedia("(min-width: 760px)");
 el("keyPanel").open = wide.matches;
 wide.addEventListener("change",event=>{el("keyPanel").open=event.matches;});
 render();
}
function switchInstrument(next) {
 if(next===instrument)return;
 const root=el("root"), quality=el("quality");
 const selection={root:root.value,qual:quality.value,custom};
 if(instrument==="guitar")guitarSelection=selection;
 else pianoSelection=selection;
 instrument=next;
 const piano=next==="piano";
 const prior=piano?pianoSelection:guitarSelection;
 const choices=piano?PIANO_CHOICES:Object.entries(QUALITIES).map(([key,q])=>[key,q.name]);
 quality.replaceChildren(...choices.map(([key,label])=>new Option(label,key)));
 const target=prior||selection;
 const supported=choices.some(([key])=>key===target.qual);
 quality.value=supported?target.qual:"maj";
 root.value=target.root;
 custom=target.custom;
 document.body.classList.toggle("is-piano",piano);
 for(const [tab,active] of [["guitarTab",!piano],["pianoTab",piano]]){
  el(tab).classList.toggle("on",active);
  el(tab).setAttribute("aria-pressed",String(active));
 }
 el("tuningPanel").hidden=piano;
 el("legendGuitar").hidden=piano;
 el("legendPiano").hidden=!piano;
 render();
}
el("guitarTab").addEventListener("click",()=>switchInstrument("guitar"));
el("pianoTab").addEventListener("click",()=>switchInstrument("piano"));
boot();

function showWelcome() {
 el("studioShell").hidden=true;
 el("welcomeCover").hidden=false;
 window.scrollTo(0,0);
 el("welcomeEnter").focus({preventScroll:true});
}
el("welcomeEnter").addEventListener("click",()=>{
 el("studioShell").hidden=false;
 el("welcomeCover").hidden=true;
 window.scrollTo(0,0);
 el(instrument==="piano"?"pianoTab":"guitarTab").focus({preventScroll:true});
});
el("welcomeHome").addEventListener("click",showWelcome);
window.addEventListener("pageshow",event=>{if(event.persisted)showWelcome();});

if ("serviceWorker" in navigator) {
 const update=el("updateApp");
 let updating=false;
 navigator.serviceWorker.addEventListener("controllerchange",()=>{
  if(updating) location.reload();
 });
 window.addEventListener("load",async()=>{
  try {
   const expected=new URL("./service-worker.js",location.href);
   const scoped=await navigator.serviceWorker.getRegistration(expected.href);
   const active=scoped?.active?.scriptURL;
   // Reuse the legacy query string on existing installations.
   const script=active && new URL(active).pathname===expected.pathname ? active : expected.href;
   const registration=await navigator.serviceWorker.register(script,{updateViaCache:"none"});
   function checkUpdate(){
    update.hidden=!(registration.waiting && navigator.serviceWorker.controller);
   }
   update.addEventListener("click",()=>{
    if(!registration.waiting)return;
    updating=true;
    registration.waiting.postMessage("activate-update");
   });
   const followInstallation=()=>registration.installing?.addEventListener("statechange",checkUpdate);
   registration.addEventListener("updatefound",followInstallation);
   followInstallation();
   checkUpdate();
  } catch {
   // La app sigue disponible si el navegador bloquea el almacenamiento.
  }
 });
}
