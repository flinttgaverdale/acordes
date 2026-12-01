import { pcOf, QUALITIES } from "./engine/theory.mjs";
import { TUNINGS } from "./engine/tunings.mjs";

const STORAGE_KEY = "acordes:favorites";
const VERSION = 1;

function favoriteKey({tuning,root,quality}) {
  return `${tuning}:${root}:${quality}`;
}

export function mergeFavorites(saved, incoming) {
  return [...new Map([...saved,...incoming].map(entry=>[favoriteKey(entry),entry])).values()];
}

export function decodeFavorites(json) {
  const data = JSON.parse(json);
  if (data?.version !== VERSION || !Array.isArray(data.favorites)) {
    throw new TypeError("El archivo no es una copia de favoritos de Acordes.");
  }
  const normalized = data.favorites.map(entry=>{
    if (!entry || typeof entry.tuning !== "string" || !Object.hasOwn(TUNINGS,entry.tuning) ||
        typeof entry.root !== "string" || pcOf(entry.root) === undefined ||
        typeof entry.quality !== "string" || !Object.hasOwn(QUALITIES,entry.quality)) {
      throw new TypeError("El archivo contiene un acorde o afinación desconocidos.");
    }
    const {tuning,root,quality} = entry;
    return {tuning,root,quality};
  });
  return mergeFavorites([],normalized);
}

function encodeFavorites(favorites) {
  return JSON.stringify({version:VERSION,favorites},null,2)+"\n";
}

export function createFavoritesView(el,openFavorite) {
  const toggle = el("favoriteToggle");
  const list = el("favoritesList");
  const status = el("favoritesStatus");
  const fileInput = el("favoritesFile");
  const download = el("exportFavorites");
  let saved = [];
  let current = null;

  try {
    const json = localStorage.getItem(STORAGE_KEY);
    if (json !== null) saved = decodeFavorites(json);
  } catch {
    // The local list is optional when storage is disabled or unreadable.
  }

  function updateToggle() {
    toggle.hidden = !current;
    if (!current) return;
    const {root,quality,tuning} = current;
    toggle.setAttribute("aria-label",`Favorito: ${root}${QUALITIES[quality].suffix} en ${TUNINGS[tuning].name.split(" · ")[0]}`);
    toggle.setAttribute("aria-pressed",String(saved.some(entry=>favoriteKey(entry)===favoriteKey(current))));
  }

  function updateList() {
    list.replaceChildren(...saved.map(entry=>{
      const item = document.createElement("li");
      const button = document.createElement("button");
      button.type = "button";
      const chord = document.createElement("strong");
      chord.textContent = entry.root+QUALITIES[entry.quality].suffix;
      const tuning = document.createElement("small");
      tuning.textContent = TUNINGS[entry.tuning].name.split(" · ")[0];
      button.append(chord,tuning);
      button.addEventListener("click",()=>openFavorite(entry));
      item.append(button);
      return item;
    }));
    el("favoriteCount").textContent = String(saved.length);
    el("favoritesEmpty").hidden = Boolean(saved.length);
    download.disabled = !saved.length;
  }

  function save(entries) {
    saved = entries;
    updateList();
    updateToggle();
    try {
      localStorage.setItem(STORAGE_KEY,encodeFavorites(saved));
      return true;
    } catch {
      status.textContent = "Favoritos disponibles durante esta sesión. Puedes exportarlos.";
      return false;
    }
  }

  toggle.addEventListener("click",()=>{
    if (!current) return;
    const key = favoriteKey(current);
    const exists = saved.some(entry=>favoriteKey(entry)===key);
    if (save(exists ? saved.filter(entry=>favoriteKey(entry)!==key) : [current,...saved])) {
      status.textContent = exists ? "Favorito quitado." : "Favorito guardado.";
    }
  });

  download.addEventListener("click",()=>{
    const blob = new Blob([encodeFavorites(saved)],{type:"application/json"});
    const href = URL.createObjectURL(blob);
    const link = document.createElement("a");
    link.href = href;
    link.download = "acordes-favoritos.json";
    document.body.append(link);
    link.click();
    link.remove();
    setTimeout(()=>URL.revokeObjectURL(href),1000);
  });

  el("importFavorites").addEventListener("click",()=>fileInput.click());
  fileInput.addEventListener("change",async()=>{
    const [file] = fileInput.files;
    fileInput.value = "";
    if (!file) return;
    try {
      if (file.size > 1024*1024) throw new RangeError();
      const incoming = decodeFavorites(await file.text());
      const merged = mergeFavorites(saved,incoming);
      const added = merged.length-saved.length;
      if (save(merged)) status.textContent = added ? `${added} ${added===1?"favorito añadido":"favoritos añadidos"}.` :
        "La lista ya contiene esos favoritos.";
    } catch {
      status.textContent = "Elige un archivo JSON exportado desde Acordes.";
    }
  });

  updateList();
  return {
    render(tuning,chord) {
      current = chord ? {tuning,root:chord.root,quality:chord.qual} : null;
      el("favoritesPanel").hidden = !current;
      updateToggle();
    },
  };
}
