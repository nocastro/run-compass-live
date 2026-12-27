"use strict";
/* Who you're facing and how to beat it. The memory reader says which characters are around you (LiveReader.Monsters: "mon");
   health, damage and resistances come from the game's own tables (data/enemies.json, reader/game-data.mjs).
   Written here: names, the weak spot and one line on how it fights, by the name of its row in those tables. Summed up in our
   own words from the enemy pages of remnant2.wiki.gg (Dec 2026). Portuguese names are the game's own where it has one. */
(function (root) {
  const SPOT = {
    under: ["Open mouth and underside", "Boca aberta e barriga"], blackorb: ["Black orb inside, when the shell opens", "Orbe negro por dentro, quando a casca abre"],
    pustule: ["Pustules", "Pústulas"], flower: ["Open flower", "Flor aberta"], flesh: ["Glowing flesh", "Carne brilhante"],
    head: ["Head", "Cabeça"], eye: ["Eye", "Olho"], core: ["Core in the chest", "Núcleo no peito"], orb: ["Orb in the chest", "Orbe no peito"], cube: ["Glowing cube", "Cubo brilhante"],
    crystal: ["Blue crystals, while they glow", "Cristais azuis, enquanto brilham"], maw: ["Mouth in the belly", "Boca na barriga"], none: ["None", "Nenhum"], gas: ["Gas sac", "Bolsa de gás"],
    mouth: ["Open mouth", "Boca aberta"], suit: ["Tear in the suit", "Rasgo no traje"], spine: ["Open spine", "Coluna exposta"], torso: ["Open torso", "Torso exposto"], belly: ["Belly, once the armor breaks", "Abdômen, depois de quebrar a armadura"],
    lights: ["Lights on the torso", "Luzes do torso"], heart: ["Heart", "Coração"], thrown: ["The heart it throws", "O coração que ele arremessa"], back: ["Growth on its back", "Massa nas costas"], hole: ["Orb between its hands", "Orbe entre as mãos"],
    all: ["Whole body", "O corpo todo"], face: ["Crystal in the face, while it moves", "Cristal no rosto, enquanto se move"], cub: ["The cub it carries", "O filhote que carrega"], spines: ["Glowing spines", "Espinhos brilhantes"], tendril: ["Tendril, as it charges up", "Tentáculo, enquanto carrega"], glow: ["Glowing back", "Costas brilhantes"], sentinel: ["Purple spots on the cubes", "Pontos roxos nos cubos"],
  };
  // row: [English, Portuguese, weak spot, how it fights (English), (Portuguese)]
  const E = {
    // Losomn
    Dran_Melee: ["Melee Dran", "Dran corpo a corpo", "head", "Sprints into a stab, then three hits", "Corre e dá uma estocada, depois três golpes"],
    Dran_Torch: ["Dran Torchbearer", "Dran da Tocha", "head", "Every hit burns: four quick swings", "Todo golpe queima: quatro golpes rápidos"],
    Dran_Thrower: ["Dran Thrower", "Dran Arremessador", "head", "Throws its weapon, accurate from far too", "Arremessa a arma, com mira boa até de longe"],
    Dran_Nurses: ["Dran Nurse", "Enfermeira Dran", "head", "Throws its weapon, accurate from far too", "Arremessa a arma, com mira boa até de longe"],
    Dran_Bomber: ["Dran Grenadier", "Dran Granadeiro", "none", "Shoot the bomb in its hand; the helmet halves damage to the head", "Atire na bomba na mão dele; o capacete corta metade do dano na cabeça"],
    Dran_Immolator: ["Dran Immolator", "Dran Imolador", "head", "Stands still among burnt bodies as an ambush; throws axes", "Fica parado entre corpos queimados para emboscar; arremessa machados"],
    Dran_Rifle: ["Dran Rifleman", "Dran Fuzileiro", "head", "Three shots, then moves; reloads after five", "Três tiros e muda de lugar; recarrega depois de cinco"],
    Dran_Shotgunner: ["Dran Shotgunner", "Dran da Escopeta", "head", "Deadly up close; reloads after two shots", "Letal de perto; recarrega depois de dois tiros"],
    Dran_Chainsaw: ["Dran Demolisher", "Dran Demolidor", "head", "Saw raised to the chest: a grab that kills. Dodge it first", "Serra erguida no peito: agarrão que mata. Desvie dele antes de tudo"],
    Dran_Bloat: ["Bloat", "Inchado", "none", "Hides in water and on ceilings; stay out of deep water", "Se esconde na água e no teto; fique fora da água funda"],
    Dran_Bloat_Variant: ["Green Bloat", "Inchado Verde", "none", "Keep your distance", "Mantenha distância"],
    Dran_Bloat_Mini_Boss: ["Bloat King", "Rei Inchado", "orb", "Armored while its orb is out: shoot the orb first", "Blindado enquanto o orbe existe: atire no orbe primeiro"],
    Dran_Miniboss: ["Gwendil: The Unburnt", "Gwendil", "head", "Clear the riflewomen first; stay off the tar, it catches fire", "Elimine as fuzileiras primeiro; saia do piche, ele pega fogo"],
    Dran_Rat: ["Rat", "Rato", "", "", ""],
    Preacher: ["Dran Preacher", "Pregador Dran", "", "", ""],
    Fae_Soldier: ["Fae Soldier", "Soldado Fae", "head", "Can pose as a gargoyle; flies and stabs", "Pode se passar por gárgula; voa e dá estocadas"],
    Fae_Soldier_Armored: ["Armored Fae Soldier", "Soldado Fae Blindado", "none", "Two wide swings, then one from above; can't fly", "Dois golpes largos e um de cima; não voa"],
    Fae_Archer: ["Fae Archer", "Arqueiro Fae", "head", "Two arrows in a row from the back line", "Duas flechas seguidas, lá de trás"],
    Fae_Royal_Archer: ["Royal Fae Archer", "Arqueiro Fae Real", "head", "Its fire arrow leaves burning ground; the gold armor protects nothing", "A flecha de fogo deixa o chão queimando; a armadura dourada não protege"],
    Fae_Penitent: ["Fae Penitent", "Penitente Fae", "none", "Aim at the body: the armored head halves damage", "Mire no corpo: a cabeça blindada corta metade do dano"],
    Fae_Penitent_Variant: ["Fae Penitent Healer", "Penitente Fae Curandeiro", "none", "Kill it first: its hits heal its friends", "Mate primeiro: os acertos dele curam os aliados"],
    Fae_Painless: ["Fae Painless (Club)", "Fae Insensível (Clava)", "head", "Has a grab; its club comes from a sprint", "Tem agarrão; a clava vem depois da corrida"],
    Fae_Iron_Maiden: ["Fae Painless (Iron Maiden)", "Fae Insensível (Donzela de Ferro)", "spine", "Get behind it: the spine is open", "Vá para as costas: a coluna fica exposta"],
    Fae_Executioner: ["Fae Executioner", "Carrasco Fae", "none", "Aim at the torso; its slam sends a shockwave in a line", "Mire no torso; a pancada manda uma onda em linha"],
    Fae_Knight_Golden: ["Golden Fae Knight", "Cavaleiro Fae Dourado", "none", "Teleports between sword and fire throws; its hits build Curse", "Alterna espada e fogo com teleporte; os golpes acumulam Maldição"],
    Fae_Knight_Shaed: ["Fae Shaed Knight", "Cavaleiro Shaed", "none", "Can't be hurt while a copy lives: kill both copies first", "Não leva dano enquanto houver cópia viva: mate as duas primeiro"],
    Fae_Shaed_Knight_Duplicate: ["Shaed Knight's copy", "Cópia do Cavaleiro Shaed", "none", "Kill it first: the real one can't be hurt until then", "Mate primeiro: o verdadeiro fica invulnerável até lá"],
    Fae_Knight_Council: ["Fae Council Knight", "Cavaleiro do Conselho Fae", "none", "", ""],
    Fae_Archon: ["Fae Scion", "Descendente Fae", "maw", "Shoot the belly mouth: the lantern and staff take almost nothing", "Atire na boca da barriga: lanterna e cajado quase não levam dano"],
    Fae_Archon_Mini_Boss: ["Magister Dullain", "Magíster Dullain", "maw", "His maw opens when he rears up to spit acid", "A boca abre quando ele se ergue para cuspir ácido"],
    Fae_Bone_Harvestor: ["Bone Harvester", "Ceifador de Ossos", "head", "Under 40% health it flees into a drain to heal: finish it", "Abaixo de 40% ele foge para um bueiro e se cura: termine logo"],
    Fae_Bone_Harvestor_Albino: ["Bone Harvester Albino", "Ceifador de Ossos Albino", "head", "Under 40% health it flees to heal: finish it", "Abaixo de 40% ele foge e se cura: termine logo"],
    Fae_Pig_Beast: ["Losomn Pig", "Porco de Losomn", "", "", ""],
    Pig: ["Pig", "Porco", "", "", ""],
    Small_Faerie: ["Faerie Familiar", "Fada Familiar", "", "", ""],
    Fae_Huntress: ["The Huntress", "A Caçadora", "head", "Aim at her head, not the mount's", "Mire na cabeça dela, não na da montaria"],
    Fae_Crimson_King: ["The Red Prince", "O Príncipe Vermelho", "head", "Teleports into his strikes; mixes sword and fire", "Teleporta para golpear; mistura espada e fogo"],
    Fae_King: ["Imposter King", "Rei Impostor", "head", "Takes more damage as the fight goes on: he loses bulwark", "Leva mais dano com o tempo: ele vai perdendo o baluarte"],
    Fae_King_Portal: ["Javelin Portal", "Portal de Dardos", "", "Don't stand in front of it", "Não fique na frente dele"],
    Nightweaver: ["The Nightweaver", "A Tecelã da Noite", "heart", "Stay away from the walls after she teleports", "Fique longe das paredes depois que ela teleporta"],
    Nightweaver_Add: ["Nightweaver's Minion", "Cria da Tecelã", "", "", ""],
    Forgotten: ["Sunken Forgotten", "Esquecido Submerso", "pustule", "Shoots spores from walls and ceilings; its slam scatters more", "Atira esporos de paredes e teto; a pancada no chão espalha mais"],
    Forgotten_Variant: ["Sunken Jumper", "Saltador Submerso", "pustule", "Leaves a mine at each landing; its slam sets them off", "Deixa uma mina em cada pouso; a pancada detona todas"],
    Impaler: ["Fae Impaler", "Empalador Fae", "torso", "Three stabs, or a sprint and kick that knocks you down", "Três estocadas, ou corrida com chute que derruba"],
    Impaler_MiniBoss: ["Bruin, Blade of the King", "Bruin, Lâmina do Rei", "belly", "His charged dash kills if it leaves you under 30%", "A investida carregada mata se deixar você abaixo de 30%"],
    Sunken_Witch: ["Sunken Witch", "Bruxa Submersa", "head", "Anchor uppercut, then a slam from above", "Gancho com a âncora e depois pancada de cima"],
    Sunken_Witch_MiniBoss: ["The Sunken Witch", "Bruxa Submersa", "head", "The second overhead hit comes late and reaches farther", "O segundo golpe de cima demora e alcança mais"],
    True_King: ["The One True King", "O Rei Legítimo", "mouth", "A glowing circle shows where he reappears", "Um círculo brilhante mostra onde ele reaparece"],
    Fae_Knight: ["Fae Knight", "Cavaleiro Fae", "", "", ""],
    RitualPig: ["Ritual Pig", "Porco do Ritual", "", "", ""],
    Dran_CH_Bloat: ["Bloat", "Inchado", "none", "Hides in water and on ceilings; stay out of deep water", "Se esconde na água e no teto; fique fora da água funda"],
    Dran_Bloat_Mini_Boss_Bomb: ["Bloat King's Bomb", "Bomba do Rei Inchado", "", "", ""],
    Dran_Bloat_Mini_Boss_Orb: ["Bloat King's Orb", "Orbe do Rei Inchado", "all", "", ""],
    Fae_Archon_Mini_Boss_Add: ["Dullain's Corpse", "Cadáver de Dullain", "", "", ""],
    // Yaesha
    Pan_Root_Infected: ["Root Infected", "Raiz de Infecção", "head", "Hides on trunks and in the ground; spits from far", "Se esconde em troncos e no chão; cospe de longe"],
    Pan_Root_Infected_Variant: ["Burrowing Root Infected", "Infectado Escavador", "head", "Its thorns stick around and blow up: move away", "Os espinhos ficam presos e explodem: afaste-se"],
    Pan_Root_Horror: ["Root Terror", "Terror da Raiz", "head", "Tendrils in the ground: a snare that builds root rot", "Tentáculos no chão: prendem você e acumulam Peste"],
    Pan_Root_Horror_Variant: ["Armored Root Terror", "Terror da Raiz Blindado", "thrown", "90% resistant all over: shoot the heart it throws, within 3 s", "Resiste a 90% no corpo todo: atire no coração que ele arremessa, em até 3 s"],
    Pan_Root_Horror_Champion: ["Kaeula's Shadow", "Sombra de Kaeula", "none", "Fight on the red growth: the water slows you, and fire won't stick", "Lute sobre a vegetação vermelha: a água atrasa você e o fogo não pega"],
    Pan_Root_Wraith: ["Root Wraith", "Espectro da Raiz", "head", "Two arrows, then teleports; may come in pairs", "Duas flechas e teleporta; pode vir em dupla"],
    Pan_Root_Wraith_Variant: ["Root Wraith (Islands)", "Espectro da Raiz (Ilhas)", "head", "Beams fall on you three times: keep moving", "Feixes caem três vezes em você: continue andando"],
    Pan_Root_Wraith_Champion: ["Shrewd", "Perspicácia", "head", "The lit platform is where it stands", "A plataforma iluminada é onde ele está"],
    Pan_Root_Ray: ["Root Ray", "Raia da Raiz", "", "Circles above, then dives", "Circula no alto e mergulha"],
    Pan_Root_Ray_Mother: ["Root Ray Mother", "Raia-mãe da Raiz", "", "Its young attack together with it", "Os filhotes atacam junto"],
    Pan_Root_Zombies: ["Root Zombie", "Zumbi da Raiz", "head", "Slow, but it can grab", "Lento, mas pode agarrar"],
    Pan_Root_Zombie_Exploder: ["Root Zombie Exploder", "Zumbi Explosivo da Raiz", "none", "Blows up: kill it from far", "Explode: mate de longe"],
    Pan_Root_Brute: ["Root Behemoth", "Colosso da Raiz", "core", "Throws axes that stick and blow up when you get close: shoot them", "Arremessa machados que ficam presos e explodem se você chega perto: atire neles"],
    Pan_Root_Brute_Variant: ["Armored Root Behemoth", "Colosso da Raiz Blindado", "core", "Its axe sends a shockwave in a line: sidestep", "O machado manda uma onda em linha: saia de lado"],
    Pan_Root_Cultist: ["Root Cultist", "Cultista da Raiz", "", "Raises zombies: kill it first", "Levanta zumbis: mate primeiro"],
    Pan_Root_Cultist_Variant: ["Apostate", "Apóstata", "head", "Beams strike while her shield is up: break it", "Feixes caem enquanto o escudo existe: quebre-o"],
    Pan_Root_Cultist_Champion: ["Legion", "Legião", "eye", "Only the open eye takes full damage, but looking at it builds Madness; shockwaves raise zombies", "Só o olho aberto leva dano cheio, mas olhar para ele causa Loucura; as ondas de choque levantam zumbis"],
    Pan_Root_Hunter: ["Root Hunter", "Caçador da Raiz", "none", "", ""],
    Pan_Root_Bowman: ["Root Ambusher", "Emboscador da Raiz", "head", "More of them wait on walls and ceilings; bursts of three", "Há mais deles em paredes e teto; rajadas de três"],
    Pan_Root_Hollow: ["Root Hollow", "Desalmado da Raiz", "mouth", "", ""],
    Pan_Root_Impaler: ["Root Grenadier", "Granadeiro da Raiz", "core", "Reloads after six shots: go in then", "Recarrega depois de seis tiros: avance nessa hora"],
    Pan_Root_Flyer: ["Root Flyer", "Voador da Raiz", "mouth", "Its rush can grab you", "A investida pode agarrar"],
    Pan_Root_Flyer_Variant: ["Teleporting Root Flyer", "Voador da Raiz Teleportador", "mouth", "Turns up behind you; its rush can grab", "Aparece atrás de você; a investida pode agarrar"],
    Pan_Root_Flyer_Cub: ["Flyer Cub", "Filhote de Voador", "head", "", ""],
    Pan_Root_Flyer_Champion: ["Mother Mind", "Mente Mãe", "mouth", "Dust shows where the debris will fall", "A poeira mostra onde os destroços vão cair"],
    Pan_Root_Nemesis: ["Root Nemesis", "Nêmesis da Raiz", "cub", "Only melee: keep your distance", "Só corpo a corpo: mantenha distância"],
    Pan_Root_Nexus: ["Befouled Altar", "Altar Profanado", "", "", ""],
    Pan_Root_Nexus_Large: ["Root Nexus", "Nexo da Raiz", "flesh", "", ""],
    Pan_Root_Wolf: ["Corrupted Ravager", "Devastador Corrompido", "back", "Shoot his back after each dodge", "Atire nas costas depois de cada esquiva"],
    Pan_Root_ManyFaces_Motherbrain: ["Corruptor", "Corruptor", "under", "Its underside opens while it revives the guardian", "A barriga fica exposta enquanto ele revive o guardião"],
    Pan_Root_ManyFaces: ["Many Faces", "Muitas Faces", "head", "Its head only opens when it attacks", "A cabeça só abre quando ele ataca"],
    Pan_Root_Sightline: ["Pan Statue", "Estátua Pan", "face", "Only moves when nobody looks: keep your eyes on it", "Só se move quando ninguém olha: não tire os olhos dela"],
    Pan_Kiln: ["Living Stone Kiln", "Forno de Pedra Viva", "crystal", "The top crystals glow during its barrage", "Os cristais do topo brilham durante a rajada"],
    Pan_Kiln_Miniboss: ["Cinderclad Forge", "Forja Chamuscada", "crystal", "Three rings, each with its own attack", "Três anéis, cada um com seu ataque"],
    Pan_Kiln_Add: ["Mini Mortar Kiln", "Forno Morteiro", "crystal", "", ""],
    Pan_ShiftingSoldier: ["Living Stone Soldier", "Soldado de Pedra Viva", "crystal", "Can pose as a statue; the crystals only glow as it attacks", "Pode se passar por estátua; os cristais só brilham quando ataca"],
    Pan_ShiftingSoldier_Evolved: ["Evolved Living Stone Soldier", "Soldado de Pedra Viva Evoluído", "crystal", "The crystals only glow as it attacks", "Os cristais só brilham quando ataca"],
    Pan_ShiftingSoldier_Miniboss: ["The Stonewarden", "O Guardião de Pedra", "crystal", "Its pickaxe swings to the right open its back", "Os golpes de picareta para a direita expõem as costas"],
    Pan_Howitzer: ["Living Stone Gargoyle", "Gárgula de Pedra Viva", "crystal", "After its dive slams a tremor follows: back off", "Depois das pancadas vem um tremor: recue"],
    Pan_Lydusa: ["Lydusa", "Lydusa", "head", "Her crystal lance homes in: strafing isn't enough, dodge", "A lança de cristal persegue: só andar de lado não basta, esquive"],
    Deer: ["Sanctuary Deer", "Cervo do Santuário", "head", "Charges in a straight line", "Investe em linha reta"],
    Harsgaard_Variant: ["Stonescarred Spriggan", "Spriggan de Pedra", "flower", "The third hit lunges and shatters rocks", "O terceiro golpe avança e estilhaça pedras"],
    Pan_NobleSword_Aberration: ["Pan Swordsman", "Espadachim Pan", "head", "", ""],
    Pan_RedDoe: ["Red Doe", "Corça Vermelha", "", "", ""],
    Pan_Flautist: ["Pan Flautist", "Flautista Pan", "", "", ""],
    Pan_Root_Wolf_Flea: ["Ravager's Pod", "Casulo do Devastador", "", "", ""],
    Pan_Root_ManyFaces_Hand: ["Corruptor's Hand", "Mão do Corruptor", "", "", ""],
    // N'Erud
    Riot_Sentinel: ["Riot Sentinel", "Vigia de Contenção", "eye", "Can call others; some wait under the sand", "Pode chamar outros; alguns esperam sob a areia"],
    Riot_Sentinel_Heavy: ["Heavy Riot Sentinel", "Vigia de Contenção Pesado", "eye", "Its shield doesn't come back; four missiles follow you", "O escudo não volta; quatro mísseis perseguem você"],
    Sentinel_Sprayer: ["Sprayer Sentinel", "Vigia Pulverizador", "eye", "Comes close to spray gas: back off", "Chega perto para soltar gás: recue"],
    Hollowed: ["Hollowed Drzyr", "Drzyr Oco", "suit", "Don't shoot the head: it bursts and sprays fluid", "Não atire na cabeça: ela estoura e espirra fluido"],
    Hollowed_Psyker: ["Hollowed Psyker", "Psíquico Oco", "torso", "Throws 3 or 4 rocks, then must gather more", "Arremessa 3 ou 4 pedras e precisa juntar mais"],
    Psyker_Hermit: ["Hollowed Hermit", "Eremita Oco", "none", "Keep hitting it: the shield recharges at once", "Não pare de acertar: o escudo recarrega na hora"],
    Service_Drone: ["Repair Service Drone", "Drone de Reparo", "lights", "", ""],
    Service_Drone_Welder: ["Welder Drone", "Drone Soldador", "lights", "The shield stops shots, not melee or explosions", "O escudo bloqueia tiros, mas não golpes nem explosões"],
    Engineering_Drone: ["Shielded Engineering Drone", "Drone de Engenharia com Escudo", "eye", "", ""],
    Engineering_Drone_Variant: ["Cloaked Engineering Drone", "Drone de Engenharia Invisível", "eye", "Its small drones give it away; it sends more at three left", "Os drones pequenos entregam onde está; manda mais quando restam três"],
    Engineering_Drone_SmallDrone: ["Small Drone", "Drone Pequeno", "all", "", ""],
    CustodianSupervisor: ["Custodian Supervisor", "Supervisor Custodiante", "head", "Its barrier stops shots from the front, then turns into a lance", "A barreira bloqueia tiros de frente e depois vira lança"],
    CustodianSupervisor_Sniper: ["Custodian Sniper Supervisor", "Supervisor Custodiante Atirador", "head", "Laser turns red: dodge", "O laser ficou vermelho: esquive"],
    CustodianEye: ["Custodian Eye", "Olho de Vigia", "eye", "Strafe its grenades, dodge the last ones; watch the third beam", "Ande de lado contra as granadas e esquive das últimas; cuidado com o terceiro feixe"],
    CustodianEye_Stasis: ["Custodian Eye (Stasis)", "Olho de Vigia (Estase)", "eye", "The shield doubles its health", "O escudo dobra a vida"],
    CustodianEye_Miniboss: ["The Custodian's Eye", "O Olho de Vigia", "eye", "Red beam: hide behind the floor pieces that rise", "Feixe vermelho: esconda-se atrás das placas que sobem"],
    Harvester: ["Harvester", "Coletor", "gas", "Leave the gas at once: it sets it off", "Saia do gás na hora: ele detona"],
    Harvester_Miniboss: ["N'Erudian Reaper", "Ceifador N'erudiano", "gas", "Teleports high up, then slams down", "Teleporta para o alto e cai com tudo"],
    Amalgam: ["Amalgam", "Amálgama", "head", "", ""],
    Amalgam_Miniboss: ["The Amalgam Duo", "Dupla de Amálgamas", "head", "At 80% it charges across, then sends a whirlwind", "Com 80% investe de ponta a ponta e solta um redemoinho"],
    Phantom_Overworld: ["Wastes Phantom", "Fantasma do Deserto", "orb", "Its dash leaves a sphere that bursts", "A esquiva deixa uma esfera que estoura"],
    Phantom_Towers: ["Tower Phantom", "Fantasma da Torre", "orb", "Can rise under your feet: move", "Pode surgir sob seus pés: saia do lugar"],
    Phantom_Stasis: ["Stasis Phantom", "Fantasma da Estase", "orb", "Holds its head: explosions follow", "Segurou a cabeça: vêm explosões"],
    Phantom_Tormented: ["Black Hole Phantom", "Fantasma do Buraco Negro", "orb", "Its shots make vortexes that slow you", "Os tiros criam vórtices que atrasam você"],
    Phantom_Miniboss: ["The Astropath", "O Astropata", "orb", "Shoot what it leaves behind when it dodges", "Atire no que ele deixa para trás ao esquivar"],
    Barnacle_Base: ["Barnacle", "Craca", "mouth", "", ""],
    Barnacle_Big: ["Septisite", "Septisito", "mouth", "", ""],
    Barnacle_Crab: ["Space Crab", "Caranguejo Espacial", "mouth", "", ""],
    Barnacle_Crab_Hatchery: ["Small Space Crab", "Caranguejo Espacial Pequeno", "", "", ""],
    Barnacle_Hatchery: ["Barnacle Hatchery", "Incubadora de Cracas", "eye", "", ""],
    Barnacle_Hatchery_Miniboss: ["Barnacle Hatchery", "Incubadora de Cracas", "eye", "The Primogenitor on its back is an extra weak spot", "O Primogênito nas costas dela é um ponto fraco a mais"],
    Crab_Hatchery_Miniboss: ["Primogenitor", "Primogênito", "all", "The whole body is weak while it's on a hatchery", "O corpo todo é ponto fraco enquanto está preso à incubadora"],
    Abomination: ["Hollowed Abomination", "Aberração Oca", "core", "", ""],
    Abomination_Miniboss: ["Abomination", "Aberração", "core", "Break a plate, then blow up the canister under it: the core opens", "Quebre uma placa e estoure o cilindro embaixo: o núcleo abre"],
    Tal_Ratha: ["Tal Ratha", "Tal Ratha", "mouth", "Shoot the mouth as he sucks you in", "Atire na boca quando ele puxar você"],
    TalRatha_MP: ["Tal Ratha (Metaphysical)", "Tal Ratha (Metafísica)", "head", "", ""],
    Guardian: ["Sha'Hala", "Sha'Hala", "hole", "Never stand still", "Nunca fique parado"],
    Guardian_Phantom: ["Sha'Hala: Spectral Guardian", "Sha'Hala Espectral", "hole", "Never stand still", "Nunca fique parado"],
    Guardian_Hand: ["Sha'Hala's Hand", "Mão de Sha'Hala", "", "Shoot the orb instead", "Prefira atirar no orbe"],
    Alepsis_Taura: ["Alepsis-Taura", "Alepsis-Taura", "blackorb", "", ""],
    // Labyrinth
    Lab_Creature: ["Labyrinth Creature", "Criatura do Labirinto", "cube", "The stone halves damage: only the cube", "A pedra corta metade do dano: só o cubo"],
    Lab_Creature_0_Arms: ["Labyrinth Charger", "Corredor do Labirinto", "cube", "", ""],
    Lab_Creature_Elite: ["Labyrinth Obelisk", "Obelisco do Labirinto", "cube", "Its arm in the ground blows up: move away", "O braço cravado no chão explode: afaste-se"],
    Lab_Brute: ["Labyrinth Watcher", "Observador do Labirinto", "cube", "The cube is on its shoulder", "O cubo fica no ombro"],
    Lab_Sphere: ["Labyrinth Sphere", "Esfera do Labirinto", "cube", "Shoot when the shell opens", "Atire quando a casca abrir"],
    Lab_Pillar: ["Labyrinth Pillar", "Pilar do Labirinto", "cube", "Let it crash: it loses its shield and 20% of its health", "Deixe-o cair: perde o escudo e 20% da vida"],
    Lab_Cube: ["Labyrinth Sentinel", "Vigia do Labirinto", "sentinel", "", ""],
    // Root Earth
    Root_Knight: ["Root Knight", "Cavaleiro da Raiz", "core", "Cape and spear cut 75%: shoot the core", "Capa e lança cortam 75% do dano: atire no núcleo"],
    Root_Fodder: ["Root Fodder", "Cria da Raiz", "head", "Drops from ceilings; a scream, then a charge", "Cai do teto; um grito e depois a investida"],
    Root_Fodder_Hound: ["Root Hound", "Cão da Raiz", "back", "Travels burrowed; close to you, it leaps out and explodes", "Anda enterrado; perto de você, salta e solta uma explosão"],
    Root_Fodder_Thresher: ["Root Thresher", "Debulhador da Raiz", "tendril", "Up close its tendril swings in a wide arc", "De perto, o tentáculo varre um arco largo"],
    Root_Mantis: ["Root Mantis", "Louva-a-Deus da Raiz", "core", "Long arms: its reach is bigger than it looks", "Braços longos: alcança mais do que parece"],
    Root_Walker: ["Root Walker", "Andarilho da Raiz", "eye", "", ""],
    Root_Walker_Aberration: ["Bane", "Ruína", "eye", "", ""],
    Root_Spriggan: ["Root Spriggan", "Spriggan da Raiz", "glow", "The whole body is weak while it's unstable", "O corpo todo fica vulnerável enquanto está instável"],
    Root_Spriggan_Miniboss: ["Cancer", "Câncer", "glow", "", ""],
    Root_Knight_Miniboss: ["Venom", "Peçonha", "core", "Cape and spear cut 75%: aim at the chest", "Capa e lança cortam 75% do dano: mire no peito"],
    Root_WorldBoss: ["Annihilation", "Aniquilação", "head", "", ""],
    Root_Brute: ["Root Brute", "Brutamontes da Raiz", "", "", ""],
    Root_Intro_Miniboss: ["Root Mantis", "Louva-a-Deus da Raiz", "head", "Long arms: its reach is bigger than it looks", "Braços longos: alcança mais do que parece"],
  };
  const LOOKS = { Root_Spriggan_Miniboss_TEMP_HARDMODE: "Root_Spriggan_Miniboss", Pan_Sightline: "Pan_Root_Sightline", LighthouseAberration_Chainsaw: "Dran_Chainsaw", LighthouseAberration_Shotgunner: "Dran_Shotgunner", Impaler_Variant: "Impaler", Fae_Crimson_King_Clone: "Fae_Crimson_King", Phantom_SplitStasis: "Phantom_Stasis", Phantom_SplitTowers: "Phantom_Towers", Root_Hollow: "Pan_Root_Hollow", Crab_Hatchery_Miniboss_HealthBar: "Crab_Hatchery_Miniboss", Crab_Hatchery_Miniboss_HealthBar_V2: "Crab_Hatchery_Miniboss", FaeBoneHarvestorMiniBoss: "Fae_Bone_Harvestor" };
  const ELEMENT = { bleed: ["Bleed", "Sangramento"], fire: ["Fire", "Fogo"], shock: ["Shock", "Choque"], acid: ["Corrosive", "Corrosivo"], blight: ["Blight", "Praga"], physical: ["Physical", "Físico"], all: ["Everything", "Tudo"] };

  /** Its row in the game's tables: from its class, or the nearest class it's built on that has one. */
  // aberrations' own names, in the game's words where it has them. Not here: rows that two of them share
  const ABERRATION = { Deer: ["Protector of the Grove", "Protetor da Floresta"], Pan_NobleSword: ["The Bloodless Heir", "O Herdeiro Sanguinário"], Pan_Howitzer: ["Stonewing Lurker", "Espreitador de Asa de Pedra"], Pan_Kiln: ["Charred Sentry", "Sentinela Carbonizada"], Pan_ShiftingSoldier: ["The Fractured", "O Fraturado"], Forgotten: ["Dire Fiend", "Diabo Terrível"], Forgotten_Variant: ["Cursed Wretch", "Miserável Amaldiçoado"], LighthouseAberration_Chainsaw: ["Gorecarver", "Escultor de Sangue"], LighthouseAberration_Shotgunner: ["Thunderpiercer", "Perfurador de Trovões"], Pan_Root_Ray: ["Mantagora", "Mantágora"], Pan_Root_Brute: ["Rot", "Peste"], Pan_Root_Brute_Variant: ["Deathsower", "Semeador da Morte"], Pan_Root_Hunter: ["Atrophy", "Atrofia"], Pan_Root_Impaler: ["Goreglut", "Fartura de Sangue"], Pan_Root_Cultist: ["Deceitful Augur", "Áugure Vigarista"], Pan_Root_Cultist_Variant: ["Sorrow Weaver", "Tecelão da Mágoa"], Pan_Root_Zombies: ["Fester", "Apodrecimento"], Pan_Root_Infected: ["Desolate Stalker", "Predador Desolado"], Pan_Root_Infected_Variant: ["Defiler", "Profanador"], Pan_Root_Flyer_Cub: ["Wither", "Fenecimento"], Pan_Root_Wraith_Variant: ["Ruinweaver", "Tecelã de Ruínas"], Barnacle_Big: ["The Progeny", "A Progênie"], Barnacle_Hatchery: ["Befouled Larva", "Larva Profanada"], CustodianEye: ["C.E. Theta", "O.V. Theta"], CustodianEye_Stasis: ["C.E. Sigma", "O.V. Sigma"], Phantom_Towers: ["Void Illusion", "Ilusão do Vazio"], Engineering_Drone_Variant: ["E.D.V.A", "E.D.V.A"], Fae_Bone_Harvestor: ["Barghest the Vile", "Barghest, a Criatura Vil"], Fae_Knight_Golden: ["Maleficent Glimmer", "Centelha Maléfica"], Dran_Bloat: ["Blightspawn", "Cria da Praga"], Dran_Bloat_Variant: ["Blightspawn", "Cria da Praga"], Dran_Nurses: ["Malpractitioner", "Negligente"], Lab_Brute: ["Bastion", "Bastião"], Root_Walker: ["Bane", "Ruína"], Harvester: ["Astral Harvester", "Coletor Astral"], Engineering_Drone: ["E.D. Alpha", "E.D. Alfa"], Hollowed: ["Fetid Corpse", "Cadáver Fétido"], Fae_Royal_Archer: ["Firth: The Oathkeeper", "Firth: Cumpre-Juramento"], Fae_Pig_Beast: ["Gorge", "Ravina"], Psyker_Hermit: ["Inverted Shambler", "Trôpego Invertido"], Pan_Root_Flyer_Variant: ["Lichwing", "Asa de Lich"], RitualPig: ["Little Gorge", "Ravina Pequena"], Fae_Penitent: ["Mangled Atoner", "Expiador Mutilado"], Phantom_Tormented: ["Netherbound Specter", "Espectro Ancorado"], Pan_Root_Zombie_Exploder: ["Plaguebringer", "Arauto da Praga"], Hollowed_Psyker: ["Restless Spirit", "Espírito Inquieto"], Dran_Chainsaw: ["Ripsaw", "Motosserra"], Riot_Sentinel: ["S.D. 0C1", "S.D. 0C1"], Riot_Sentinel_Heavy: ["S.D. 0A7", "S.D. 0A7"], Service_Drone: ["S.D.R. 17", "S.D.R. 17"], Service_Drone_Welder: ["W.D. 109", "W.D. 109"], Phantom_Stasis: ["Severed Husk", "Casca Decepada"], Fae_Soldier_Armored: ["Shadowrend Warden", "Guarda da Sombra Lacerante"], Fae_Archon: ["Seer of the Veil", "Vidente do Véu"], Phantom_Overworld: ["Soulshrieker", "Guinchador de Almas"], Pan_Root_Horror: ["Squalid Creeper", "Rastejante Esquálido"], Pan_Root_Flyer: ["Talonscythe", "Foice de Garra"], Fae_Executioner: ["The Executioner", "O Carrasco"], Pan_Sightline: ["The Emissary", "O Emissário"], CustodianSupervisor: ["The Prototype", "O Protótipo"], Dran_Immolator: ["Tortured Flame", "Chama Torturada"], Sentinel_Sprayer: ["V. Sentinel-23", "V. Vigia-23"], Pan_Root_Wraith: ["Veilstalker", "Predador do Véu"], Pan_Root_Horror_Variant: ["Venomspine", "Espinha Peçonhenta"], Amalgam: ["Void Amalgamate", "Amálgama do Vazio"], Barnacle_Base: ["Voidmite", "Estilha de Vazio"], Pan_Root_Hollow: ["Voidmaw", "Mandíbula do Vazio"], Fae_Knight: ["Wraithliege", "Espectro Soberano"], Pan_Root_Nemesis: ["Wither", "Fenecimento"], Barnacle_Crab: ["Wretched Crawler", "Rastejante Ignóbil"] };
  function rowOf(data, classes) { for (const c of classes) if (data.classes[c]) return data.classes[c]; return null; }
  /** Is it against you? The players', the townspeople's and neutral ones aren't. Nor is what only counts as a character: loose tendrils, planted staves, health bars. */
  const hostile = (mon) => (mon.f ? /^Faction_Enemy/.test(mon.f) : true) && !/NPC|Companion|Summon|Critter|Drone_Player|Perk_|_Tendril|PlantedStaff|Health_Displayer|Penitent_Variant_Wall|_Caged_/i.test(mon.c[0] || "");
  /** The list with what changed since the one before (dt seconds earlier): how fast each goes (v), and whether it was hurt.
      The game's health goes from 1 to 0, but a dungeon's boss was seen going from 1000 (N'Erudian Reaper), and others start at 2 to 9 for a moment while they come in:
      hp is always the part left, of the most it had (top); raw is the game's number. Coming down to 1 from under 10 is having come in, not a wound. */
  function follow(was, list, dt) {
    const by = new Map(was.map((x) => [x.id, x]));
    return list.map((m) => { const q = by.get(m.id); const raw = m.hp, settled = q && q.top <= 10 && q.raw > 1.001 && raw <= 1.001, top = Math.max(raw > 10 ? 1000 : 1, raw, q && !settled ? q.top : 0);
      return { ...m, raw, top, hp: raw / top, v: q && dt > 0.05 && dt < 1 ? m.p.map((v, i) => (v - q.p[i]) / dt) : [0, 0, 0], hurt: !!q && !settled && (q.raw - raw) / top > 0.0002 }; });
  }
  /** boss, aberration, elite or plain. */
  function rank(key, r) {
    if (/Aberration/.test(key)) return "aberration";
    if (/Mini_?Boss$|Champion$|Miniboss_TEMP_HARDMODE$/i.test(key) || /^(Dran_Miniboss|Fae_King|Fae_Crimson_King|Fae_Huntress|Nightweaver|True_King|Pan_Lydusa|Alepsis_Taura|Tal_Ratha|TalRatha_MP|Guardian|Guardian_Phantom|Pan_Root_Wolf|Pan_Root_ManyFaces|Pan_Root_ManyFaces_Motherbrain|Lab_Cube|Root_WorldBoss)$/.test(key)) return "boss";
    return r && r.xp >= 120 ? "elite" : "plain";
  }
  /** Its card: { key, rank, name, spot, tip, weak, resist, immune, hp } in lang ("pt" or "en"); null when the game's tables don't know it. */
  function card(data, classes, lang) {
    const key = rowOf(data, classes); return key ? cardOf(data, key, lang) : null;
  }
  /** The same, by its row in the game's tables. */
  function cardOf(data, key, lang) {
    if (!data.rows[key]) return null;
    const r = data.rows[key], L = lang === "pt" ? 1 : 0, kind = rank(key, r), base = key.replace(/_Aberration(_Clone)?$/, "");
    const e = E[key] || E[LOOKS[key]] || E[base] || E[LOOKS[base]], raw = base.replace(/_/g, " ");
    const res = Object.entries(r.res).filter(([k]) => ELEMENT[k]), say = (xs) => xs.map(([k, v]) => `${ELEMENT[k][L]}${Math.abs(v) >= 100 ? "" : ` ${v > 0 ? "−" : "+"}${Math.abs(v)}%`}`);
    return {
      key, rank: kind, name: (kind === "aberration" && ABERRATION[base] ? ABERRATION[base][L] : e ? e[L] : raw) + (kind === "aberration" ? (L ? " (Aberração)" : " (Aberration)") : ""), spot: e && e[2] ? SPOT[e[2]][L] : "", bare: !!e && e[2] === "none", tip: e ? e[3 + L] : "",
      weak: say(res.filter(([, v]) => v < 0).sort((a, b) => a[1] - b[1])), resist: say(res.filter(([, v]) => v > 0 && v < 100).sort((a, b) => b[1] - a[1])), immune: say(res.filter(([, v]) => v >= 100)),
    };
  }
  const api = { follow, card, cardOf, rowOf, rank, hostile, entries: E, LOOKS, SPOT };
  if (typeof module !== "undefined") module.exports = api; else root.Bestiary = api;
})(typeof self !== "undefined" ? self : this);
