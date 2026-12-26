"use strict";
/* The words around the game's names, in English and Portuguese, and the game's own names in the language it shows.
   The reader writes the game's texts keyed by FCrc::StrCrc32 of the English one, which is how the game keys them. */
(function (root) {
  const PT = {
    "Defeat {x}": "Derrote {x}", "Defeat the boss of {x}": "Derrote o chefe: {x}", "Explore {x}": "Explore {x}", "Go to {x}": "Vá para {x}", "Back to {x}": "Volte para {x}",
    "This place is done": "Aqui já está feito", "Side dungeon": "Masmorra opcional", "Boss dungeon": "Masmorra com chefe", "World boss": "Chefe do mundo", "Side area": "Área opcional", "You have it": "Você já tem", "Reward": "Recompensa", "how you win decides what you get": "o jeito de vencer decide o que você ganha", "What your materials can become": "Com os seus materiais dá para fazer", "{n} Lumenite Crystal short": "falta {n} Cristal de Lumenita", "{n} Lumenite Crystals short": "faltam {n} Cristais de Lumenita", "and {n} more": "e mais {n}", "it takes {x}": "exige: {x}", "This world is done": "Este mundo está concluído", "Talk to Nimue: she sends you there": "Fale com Nimue: ela leva você até lá", "The story goes on there": "A história continua lá",
    "Finish the story of {x}": "Termine a história de {x}", "Through {x}": "Por {x}", "Follow the game's own marks": "Siga as marcas do próprio jogo", "no arrow: the way there isn't known yet": "sem seta: o caminho ainda não é conhecido", "The campaign is done": "Campanha concluída", "Look around for what's left": "Procure o que ainda falta por aqui",
    "Use the Biome Portal Key on its portal": "Use a Chave do Portal do Bioma no portal desse mundo",
    "Survive the siege": "Sobreviva ao cerco", "Go through the fog, break the glowing cube in the center and beat the four waves: the door opens": "Atravesse a névoa, quebre o cubo brilhante no centro e vença as quatro ondas: a porta abre",
    "From Fractured Ingress, through the portal that keeps changing": "Do Ingresso Fraturado, pelo portal que fica mudando", "Get the {x}": "Pegue: {x}", "Behind the door the siege opens": "Atrás da porta que o cerco abre",
    "Put the key on the altar": "Coloque a chave no altar", "By the World Stone: it opens the way to the boss": "Perto da Pedra do Mundo: abre o caminho até o chefe", "Through the portal the key opened": "Pelo portal que a chave abriu",
    "Talk to the Keeper": "Fale com a Sentinela", "Up the stairs, with Clementine: you get the key to the other worlds": "Suba a escada, com a Clementine: você recebe a chave dos outros mundos", "Take the {x} to the Keeper": "Leve à Sentinela: {x}", "The world's boss dropped it": "O chefe do mundo deixou cair",
    "the story goes through it": "a história passa por ela", "This place is done: go on through it": "Aqui já está feito: siga em frente por dentro",
    "the door is locked for now": "a porta está trancada por enquanto", "Locked door": "Porta trancada", "Not now: after this world's boss, the World Stone takes you there": "Agora não: depois do chefe deste mundo, a Pedra do Mundo leva você até lá", "It doesn't open from here yet": "Ainda não abre por aqui",
    "It opens with": "Abre com", "You have the key": "Você tem a chave", "straight line": "em linha reta", "Take the lift up": "Suba de elevador", "Take the lift down": "Desça de elevador", "Locked": "Trancada",
    "The game's objective": "Objetivo do jogo",
    "Main path": "Caminho principal",
    "Then": "Depois", "In this area": "Nesta área", "Ring": "Anel", "Amulet": "Amuleto", "Side room with a reward": "Sala extra com recompensa", "Special encounter": "Encontro especial", "Blood Moon altar": "Altar da Lua de Sangue",
    "{n} chest": "{n} baú", "{n} chests": "{n} baús", "Chest": "Baú", "Rare chest": "Baú raro", "Objective": "Objetivo", "Quest item": "Item de missão", "Rare item": "Item raro", "Exit": "Saída", "You": "Você", "Where you've been": "Por onde você passou",
    "Phases": "Fases", "Attacks": "Ataques", "How to beat it": "Como vencer", "Weak spot": "Ponto fraco", "Weak to": "Fraco contra", "Resists": "Resiste a", "Immune to": "Imune a", "{n} weak spot left": "Falta {n} ponto fraco", "{n} weak spots left": "Faltam {n} pontos fracos",
    "Ward 13: go through the World Stone": "Setor 13: use a Pedra do Mundo", "The guide starts when you're in a world": "O guia começa quando você entra em um mundo", "Loading": "Carregando", "Waiting for Remnant 2": "Esperando o Remnant 2",
    "Around you": "Ao seu redor", "The whole area": "A área inteira", "No map of this area yet": "Ainda não há mapa desta área", "Map data missing: run install.bat": "Faltam os dados do mapa: rode install.bat", "next view": "próxima visão",
    "options": "opções", "map": "mapa", "hide": "esconder", "Back to the game": "Voltar ao jogo", "Map": "Mapa", "Show or hide": "Mostrar ou esconder", "Skip this step": "Pular este passo", "Bring back {n} skipped": "Trazer de volta: {n}", "Do this one now": "Fazer este agora",
    "Drag the panel or the arrow to move them": "Arraste o painel ou a seta para mover", "Panel": "Painel", "One step": "Um passo", "Everything": "Tudo", "Size": "Tamanho", "Background": "Fundo", "Arrow": "Seta", "Trail on the floor": "Trilha no chão", "Chevrons": "Setas", "Line": "Linha", "Off": "Não", "On": "Sim",
    "Enemies on the minimap": "Inimigos no minimapa", "Enemy card": "Ficha do inimigo", "Strong ones": "Só os fortes", "All": "Todos", "Chests nearby": "Baús por perto", "Quiet in a fight": "Discreto em luta", "Keys": "Teclas", "Press a key": "Aperte uma tecla", "Taken by another program": "Em uso por outro programa",
    "Put everything back in place": "Voltar às posições originais", "Default options": "Opções padrão", "Options": "Opções", "Guide": "Guia", "Smaller": "Menor", "Bigger": "Maior",
    "Open the game and this follows you by itself.": "Abra o jogo e isto acompanha você sozinho.", "Following your game": "Acompanhando seu jogo", "The game is open, waiting for a world": "O jogo está aberto, esperando você entrar em um mundo", "The game has to be in borderless window mode.": "O jogo precisa estar no modo janela sem bordas.",
    "Closing this window turns the guide off. You can minimize it.": "Fechar esta janela desliga o guia. Pode minimizar.", "use the panel with the mouse, options": "usar o painel com o mouse, opções", "the map: around you, whole area, off": "o mapa: ao redor, área inteira, fechado", "show or hide everything": "mostrar ou esconder tudo",
    "The reader couldn't find the game's data. See {x}": "O leitor não encontrou os dados do jogo. Veja {x}",
  };
  // the game's worlds, by the category it gives their ways
  const WORLD = { Fae: "Losomn", Jungle: "Yaesha", Nerud: "N'Erud", Labyrinth: "The Labyrinth", RootEarth: "Root Earth" };
  const T = new Uint32Array(256); for (let n = 0; n < 256; n++) { let c = n; for (let k = 0; k < 8; k++) c = c & 1 ? 0xedb88320 ^ (c >>> 1) : c >>> 1; T[n] = c >>> 0; }
  /** FCrc::StrCrc32: CRC-32 over each character as 4 bytes, as hex. */
  function hash(s) { let c = 0xffffffff; for (const ch of s) { let x = ch.codePointAt(0); for (let k = 0; k < 4; k++) { c = (c >>> 8) ^ T[(c ^ x) & 0xff]; x >>>= 8; } } return (~c >>> 0).toString(16).toUpperCase(); }
  /** texts: the game's (RunCompassText.json), or null. */
  function words(lang, texts) {
    const pt = lang === "pt";
    const say = (en, vars) => { const s = (pt && PT[en]) || en; return vars ? s.replace(/\{(\w+)\}/g, (all, k) => (vars[k] === undefined ? all : vars[k])) : s; };
    const known = (en) => (texts && en && texts[hash(en)]) || null;
    return { lang, say, known, name: (en) => known(en) || en, sayN: (n, one, many) => say(n === 1 ? one : many, { n }) };
  }
  const api = { words, hash, PT, WORLD };
  if (typeof module !== "undefined") module.exports = api; else root.Words = api;
})(typeof self !== "undefined" ? self : this);
