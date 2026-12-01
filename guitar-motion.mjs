import { midiLabel } from "./engine/theory.mjs";
import { transition } from "./engine/voice-leading.mjs";

export function createMotionView(el) {
  const panel=el("motionPanel");
  return {
    update(link) {
      panel.hidden=!link;
      if (!link) {
        panel.open=false;
        return;
      }
      const {previous,current}=link;
      const edge=transition(previous.pair,current.pair);
      const common=Array.from(new Set(edge.leadCommon.concat(edge.pedal))).map(n=>midiLabel(n));
      el("motionLabel").textContent=previous.chord.name+" → "+current.chord.name;
      el("motionBody").textContent=common.length
        ? "La segunda guitarra conserva "+common.join(", ")+"."
        : "Las dos digitaciones cambian de posición entre ambos acordes.";
    },
  };
}
