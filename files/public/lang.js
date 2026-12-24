"use strict";
/* The language Run Compass speaks while you play: the game's.
   - Names (items, places, bosses, enemies) come from the game itself, in the language it shows: scripts/live-reader.ps1 reads
     them from its memory into RunCompassText.json, keyed by FCrc::StrCrc32 of the English text, which is what the game keys them by.
   - The guide's own texts (how to get things, puzzle answers) come from public/i18n/<language>.json.
   - The words around them are in UI below.
   English wherever there's nothing in the language. */
const LANG = { culture: "en", lang: "en", texts: null, guide: {}, mtime: -1, guideFor: "" };
const LANG_CRC = (() => { const t = new Uint32Array(256); for (let n = 0; n < 256; n++) { let c = n; for (let k = 0; k < 8; k++) c = c & 1 ? 0xedb88320 ^ (c >>> 1) : c >>> 1; t[n] = c >>> 0; } return t; })();
const langHashes = new Map();
/** FCrc::StrCrc32: CRC-32 over each character as 4 bytes, as hex. */
function langHash(s) {
  let h = langHashes.get(s);
  if (h) return h;
  let c = 0xffffffff;
  for (const ch of s) { let x = ch.codePointAt(0); for (let k = 0; k < 4; k++) { c = (c >>> 8) ^ LANG_CRC[(c ^ x) & 0xff]; x >>>= 8; } }
  h = ((~c) >>> 0).toString(16).toUpperCase();
  langHashes.set(s, h);
  return h;
}
const gameText = (en) => (LANG.texts && en ? LANG.texts[langHash(en)] || null : null);
/** A name, as the game calls it in its language. */
const nm = (en) => (LANG.lang === "en" || !en ? en : gameText(en) || LANG.guide[en] || (/ Set$/.test(en) ? say("{x} Set", { x: nm(en.slice(0, -4)) }) : en));
/** One of the guide's own texts, in the game's language. */
const tx = (en) => (LANG.lang === "en" || !en ? en : LANG.guide[en] || LANG.guide[String(en).trim()] || gameText(en) || en);

const UI = {
  pt: {
    "Now": "Agora", "Here": "Aqui", "Choice": "Escolha", "Puzzle": "Enigma",
    "{n} step": "{n} passo", "{n} steps": "{n} passos", "and {n} more": "e mais {n}",
    "Co-op, host's world": "Co-op, mundo do anfitrião", "Main menu": "Menu principal",
    "In someone else's world": "No mundo de outro jogador", "Before your first world": "Antes do seu primeiro mundo",
    "You can't undo this.": "Não dá para desfazer.", "★ best for you": "★ melhor para você", "nothing you still need": "nada que você ainda precise",
    "Get {x}": "Pegue {x}", "Go to {x}": "Vá para {x}", "Back in {x}": "Volte para {x}", "You left {x}": "Ficou para trás: {x}",
    "Solve {x}": "Resolva: {x}", "Gives {x}. The answer is below.": "Dá {x}. A resposta está abaixo.", "The answer is below.": "A resposta está abaixo.",
    "{t}: choose {x}": "{t}: escolha {x}", "{t}: think before you choose": "{t}: pense antes de escolher",
    "Gives {x}. You can't undo this.": "Dá {x}. Não dá para desfazer.", "Every option gives something you still need. You can't undo this.": "Toda opção dá algo que você ainda precisa. Não dá para desfazer.",
    "{x} needs {y} first": "{x} precisa de {y} antes", "Nothing left to get here": "Nada mais para pegar aqui", "Move on: this page follows you.": "Siga em frente: isto acompanha você.",
    "lies somewhere in this area": "está em algum lugar desta área", "Lies somewhere in this area": "Está em algum lugar desta área",
    "{n} item": "{n} item", "{n} items": "{n} itens",
    "You have {x}. Still need {y}": "Você tem {x}. Falta {y}", "You have {x}": "Você tem {x}", "You have {x}: {y}": "Você tem {x}: {y}", "{x} and {y}": "{x} e {y}",
    "Your run": "Sua run", "Back in town": "De volta à cidade",
    "Story zone": "Área da história", "World boss": "Chefe do mundo", "Boss dungeon": "Masmorra de chefe", "Side dungeon": "Masmorra secundária",
    "World event": "Evento do mundo", "Event": "Evento", "Secret": "Segredo", "Area": "Área", "Event (always there)": "Evento (sempre presente)",
    "Anywhere": "Qualquer lugar", "Field area": "Área aberta", "The Labyrinth": "O Labirinto",
    "Go through the red crystal in Ward 13": "Atravesse o cristal vermelho no Setor 13",
    "Your first world is picked when you go through. The steps start here as soon as the game saves it.": "Seu primeiro mundo é sorteado quando você atravessa. Os passos começam aqui assim que o jogo salvar.",
    "Load a character: its run shows up here by itself.": "Carregue um personagem: a run dele aparece aqui sozinha.",
    "Start Remnant 2 and this follows you.": "Abra o Remnant 2 e isto acompanha você.",
    "Mouse mode: scroll here, drag by the title.": "Modo mouse: role aqui, arraste pelo título.", "back to the game": "volta ao jogo",
    "game saved {x}": "jogo salvo {x}", "just now": "agora há pouco", "{n} min ago": "há {n} min", "at {x}": "às {x}",
    "Probably co-op in someone else's world: your own world save hasn't changed for {n} min.": "Provavelmente co-op no mundo de outro jogador: o save do seu mundo não muda há {n} min.",
    "Around you": "Ao seu redor", "The whole area": "A área inteira", "No map of this area yet": "Ainda não há mapa desta área", "Map data missing: run scripts/build-game-data.mjs": "Faltam os dados do mapa: rode scripts/build-game-data.mjs",
    "Exit to {x}": "Saída para {x}", "{x} Set": "Conjunto {x}", "Objective": "Objetivo", "Quest item": "Item de missão", "Rare item": "Item raro", "{n} weak spot left": "Falta {n} ponto fraco", "{n} weak spots left": "Faltam {n} pontos fracos", "Boss": "Chefe", "Weak spot": "Ponto fraco", "Weak to": "Fraco contra", "Resists": "Resiste a", "Immune to": "Imune a", "How it changes": "Fases", "Attacks": "Ataques", "How to beat it": "Como vencer", "Shock": "Choque", "Fire": "Fogo", "Bleed": "Sangramento", "Status effects": "Efeitos de status", "Do the Energy Event": "Faça o Evento de Energia", "Shoot the energy ball above the first altar and survive the Golem waves until the Elite Golem: the door opens": "Atire na bola de energia acima do primeiro altar e sobreviva às ondas de Golems até o Golem de Elite: a porta se abre", "Teleport there from a checkpoint or the World Stone": "Teleporte de um ponto de controle ou da Pedra do Mundo", "Get the Master Portal Key": "Pegue a Chave do Portal Mestre", "Behind the door the Energy Event opens": "Atrás da porta que o Evento de Energia abre", "Put the Master Portal Key on the altar": "Coloque a Chave do Portal Mestre no altar", "Fractured Ingress, by the World Stone: it opens the way to the boss": "Ingresso Fraturado, perto da Pedra do Mundo: abre o caminho até o chefe", "Through the portal the key opened": "Pelo portal que a chave abriu", "Find Clementine in the Inner Sanctum": "Encontre a Clementine no Santuário Interno", "Up the stairs: she gives the Biome Portal Key, which opens the portals to the other worlds": "Suba a escada: ela dá a Chave do Portal do Bioma, que abre os portais para os outros mundos", "Then: go to {x}": "Depois: vá para {x}", "Use the Biome Portal Key on its portal": "Use a Chave do Portal do Bioma no portal desse mundo", "Open {n} chest here": "Abra {n} baú aqui", "Open {n} chests here": "Abra {n} baús aqui", "The nearest: {x}": "O mais perto: {x}", "Defeat {x}": "Derrote {x}", "Finish the story of {x}": "Termine a história de {x}", "The story: next": "História: próximo passo", "Chest": "Baú", "Rare chest": "Baú raro", "Way to {x}": "Caminho para {x}", "{n} m": "{n} m",
  },
};
/** A word or sentence around the names, in the game's language; {x} and the like filled in from vars. */
function say(en, vars) {
  const s = (UI[LANG.lang] && UI[LANG.lang][en]) || en;
  return vars ? s.replace(/\{(\w+)\}/g, (all, k) => (vars[k] === undefined ? all : vars[k])) : s;
}
const sayN = (n, one, many) => say(n === 1 ? one : many, { n });
/** "A, B and C", in the game's language. */
const sayList = (xs) => (xs.length < 2 ? xs.join("") : say("{x} and {y}", { x: xs.slice(0, -1).join(", "), y: xs[xs.length - 1] }));

/** Picks up the game's texts when the reader has (new) ones, and the guide's texts for that language. */
async function langLoad() {
  if (!window.runCompass || !window.runCompass.gameTexts) return;
  try {
    const r = await window.runCompass.gameTexts(LANG.mtime);
    if (!r || r.mtime === LANG.mtime) return;
    LANG.mtime = r.mtime;
    if (r.texts) { LANG.texts = r.texts; LANG.culture = r.culture || "en"; }
    LANG.lang = /^pt/i.test(LANG.culture) ? "pt" : "en";
    const file = LANG.lang === "pt" ? "pt-BR" : "";
    if (file && LANG.guideFor !== file) { LANG.guide = await (await fetch(`i18n/${file}.json`)).json(); LANG.guideFor = file; }
    if (!file) { LANG.guide = {}; LANG.guideFor = ""; }
  } catch { /* not there yet: English */ }
}
langLoad();
setInterval(langLoad, 15000);
