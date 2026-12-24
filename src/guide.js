"use strict";
/* What to do now, worked out from the game itself: the areas of your world, the ways between them, and its quests with their
   states, as the memory reader tells them (live.json, and its "poi" line). No list of items or walkthrough is needed, so
   it's always about the world you rolled. Pure functions: tests/guide.test.js.
   A dungeon is an area with its own quest: the quest's ID is the area's QuestID, and the quest's ZoneID is where its entrance is. */
const { WORLD } = require("../ui/words");
const Bestiary = require("../ui/bestiary");
const TACTICS = require("./bosses.json");
const ITEMS = require("./items.json"); // from the wiki, by the game's own classes: { classes: name -> class, crafts: [material, its name, what it makes, who], bosses: row -> what it gives }
const PLACES = require("./places.json"); // side rooms and encounters: what they give and how, by the class of their quest

// a quest's boss -> its row in the game's tables (ui/bestiary.js), checked against each boss's page and row name in remnant2.wiki.gg
const BOSS = {
  Quest_Miniboss_Amalgam: "Amalgam_Miniboss", Quest_Miniboss_FaeArchon: "Fae_Archon_Mini_Boss", Quest_Miniboss_Harvester: "Harvester_Miniboss", Quest_Miniboss_Hatchery_V2: "Crab_Hatchery_Miniboss",
  Quest_Miniboss_Impaler: "Impaler_MiniBoss", Quest_Miniboss_Kiln: "Pan_Kiln_Miniboss", Quest_Miniboss_Phantom: "Phantom_Miniboss", Quest_Miniboss_RootHorror: "Pan_Root_Horror_Champion", Quest_Miniboss_Witch: "Sunken_Witch_MiniBoss",
  Quest_Miniboss_Abomination: "Abomination_Miniboss", Quest_Miniboss_BloatKing: "Dran_Bloat_Mini_Boss", Quest_Miniboss_CustodianEye: "CustodianEye_Miniboss", Quest_Miniboss_DranGrenadier: "Dran_Miniboss", Quest_Miniboss_MotherMind: "Pan_Root_Flyer_Champion",
  Quest_Miniboss_RedPrince: "Fae_Crimson_King", Quest_Miniboss_RootCultist: "Pan_Root_Cultist_Champion", Quest_Miniboss_ShiftingSoldier: "Pan_ShiftingSoldier_Miniboss", Quest_Miniboss_Shrewd: "Pan_Root_Wraith_Champion",
  Quest_Boss_AlepsisTaura: "Alepsis_Taura", Quest_Boss_Faelin: "Fae_King", Quest_Boss_Faerlin: "Fae_King", Quest_Boss_ManyFaces: "Pan_Root_ManyFaces_Motherbrain", Quest_Boss_NightWeaver: "Nightweaver", Quest_RootEarth_TowerBoss: "Root_WorldBoss",
  Quest_Boss_Lydusa: "Pan_Lydusa", Quest_Boss_NerudGuardian: "Guardian_Phantom", Quest_Boss_OneTrueKing: "True_King", Quest_Boss_Ravager: "Pan_Root_Wolf", Quest_Boss_TalRatha: "Tal_Ratha",
};
// the campaign's order: the first world, the Labyrinth, the worlds behind its portals, Root Earth
const CAMPAIGN = [100, 103, 101, 102, 104, 105];
/* The Labyrinth's story is a series of things to do in one area, and the game marks little of it. at: where (link: a way or
   checkpoint, act: a thing's class). done: a checkpoint reached (link) or an item carried (carry). A step is done too when a
   later one is. Seen in the game and checked in its files and wiki (Dec 2026). */
const ROUTES = {
  "103_Zone_Labyrinth": [
    { text: "Go to {x}", x: "Colosseum of Ruin", sub: "From Fractured Ingress, through the portal that keeps changing", at: { link: "103_Waypoint_Satellite3" }, done: { link: "103_Waypoint_Satellite3" } },
    { text: "Survive the siege", sub: "Go through the fog, break the glowing cube in the center and beat the four waves: the door opens", at: { act: "Interactive_Labyrinth_SiegeDoor" }, done: { carry: "MasterPortalKey" } },
    { text: "Get the {x}", x: "Master Portal Key", sub: "Behind the door the siege opens", at: { act: "Interactive_MasterPortalKey_LootRack" }, done: { carry: "MasterPortalKey" } },
    { text: "Put the key on the altar", sub: "By the World Stone: it opens the way to the boss", at: { act: "Interactive_MasterPortalPedestal" }, done: { link: "103_Checkpoint_Boss" } },
    { text: "Defeat {x}", boss: "Lab_Cube", sub: "Through the portal the key opened", at: { link: "103_Checkpoint_Boss" }, done: { link: "103_Waypoint_Kernel" } },
    { text: "Talk to the Keeper", sub: "Up the stairs, with Clementine: you get the key to the other worlds", at: { link: "103_Waypoint_Kernel" }, done: { carry: "LabyrinthZoneDoorKey" } },
  ],
};

/* From the game's quest files and the wiki (Dec 2026). Stories whose dungeons with both doors in the same area can be left out: */
const SKIPPABLE = /^Quest_Story_(Empress|DLC3)/;
// an area that sends you on by itself, with no way in its list
const WARPS = [["_Zone_Nimue", "_Zone2_DranCity", "Talk to Nimue: she sends you there"]];
// what a world's boss needs before you can fight it: its class, the item's name, and its class
const NEEDS = { Quest_Boss_TalRatha: [["Soul Spark Cylinder", "DryzrEmbro"]], Quest_Boss_Lydusa: [["Cherished Fracture", "Story_McGuffin"]], Quest_Boss_NightWeaver: [["Soulkey Tribute", "Asylum_NightweaverKey"]], Quest_Boss_Faelin: [["Faelin Mural Piece", "MuralPiece2"], ["Faerin Mural Piece", "MuralPiece1"]], Quest_Boss_Faerlin: [["Faelin Mural Piece", "MuralPiece2"], ["Faerin Mural Piece", "MuralPiece1"]] };
const SIDE_AREA = /_Zone_?DranCity1?$/; // Brocwithe Quarter in The Imposter King
const isBoss = (e) => /^Quest_Boss_/.test(e.cls);

const base = (cls) => String(cls).replace(/_C$/, "").replace(/_OneShot$/, "");
const complete = (e) => /Complete/.test((e.props && e.props.QuestState) || "");
const away = (a, b) => Math.hypot(a[0] - b[0], a[1] - b[1], a[2] - b[2]);
/** "RingOfTheVain" -> the ways the game may spell it. */
function spellings(s) {
  const w = s.replace(/_/g, " ").replace(/([a-z])([A-Z])/g, "$1 $2").trim(), low = w.replace(/ (Of|The|And|In) /g, (x) => x.toLowerCase()).replace(/ (of|and|in) The /g, " $1 the ");
  const own = low.replace(/^(\w+)s /, "$1's "); // ScavengersBauble: Scavenger's Bauble
  return [...new Set([low, w, own])];
}
/** Whether you own an item, by its English name (have: what the reader says you own, or null). */
const owns = (have, n) => !!have && ITEMS.classes[n] in have;
/** What beating a boss gives, and how: which way you win decides it, once a run. Only what you don't own yet; null when that's nothing. */
function prize(row, L, have, boss) {
  const p = ITEMS.bosses[row]; if (!p) return null;
  const get = p.get.filter(([names]) => !names.every((n) => owns(have, n))).map(([names, en, pt]) => ({ name: names.filter((n) => !owns(have, n)).map(L.name).join(", "), how: (L.lang === "pt" ? pt : en) || "" }));
  return get.length ? { row, boss, choice: !!p.or, get } : null;
}
/** What the people of Ward 13 can make for you with the materials you carry, what you can pay for first. */
function crafts(L, have) {
  const crystals = (have || {}).Material_LumeniteCrystal || 0;
  return ITEMS.crafts.filter(([mat, , result]) => have && mat in have && !owns(have, result))
    .map(([, from, result, who]) => ({ name: L.name(result), from: L.name(from), who, lack: Math.max(0, (/^Weapon_/.test(ITEMS.classes[result]) ? 7 : 5) - crystals) })).sort((a, b) => a.lack - b.lack);
}
/** The rings, amulets, books and side rooms the game put in this area and that are still there: [{ id, kind, name }]. Where exactly, it doesn't say. */
function finds(events, zones, here, L, have = null) {
  const out = [], dungeons = new Set(zones.map((z) => z.QuestID));
  for (const e of events) {
    const p = e.props || {}, cls = base(e.cls);
    if (p.ZoneID !== here.ID || complete(e) || dungeons.has(p.ID)) continue;
    const loot = ((e.components || {}).Loot || {}).Spawns || [];
    if (loot.length && loot.every((s) => s.Destroyed)) continue; // picked up
    let m, kind = "", name = "", how = "", mine = false;
    if ((m = /^Quest_Event_(Ring|Amulet)_(.+)$/.exec(cls))) { kind = m[1].toLowerCase(); const real = spellings(m[2]).map(L.known).find(Boolean); name = real || (/^\d+$/.test(m[2]) ? L.say(m[1]) : spellings(m[2])[0]); mine = !!have && `${m[1]}_${m[2]}` in have; }
    else if (/^Quest_Event_Trait_?[Bb]ook/.test(cls)) { kind = "book"; name = L.name("Tome of Knowledge"); }
    else if (/^Quest_Event_.*Simulacrum/.test(cls)) { kind = "simulacrum"; name = L.name("Simulacrum"); }
    else if (/^Quest_Event_Bloodmoon/.test(cls)) { kind = "place"; name = L.say("Blood Moon altar"); }
    else if (PLACES[cls]) { const x = PLACES[cls], left = x.items.filter((n) => !owns(have, n)), got = (left.length ? left : x.items).map(L.name).join(", "); mine = !left.length; kind = "place"; name = x.name ? L.name(x.name) + ": " + got : got; how = x.how[L.lang === "pt" ? 1 : 0]; }
    else if (/^Quest_Injectable_/.test(cls)) { kind = "place"; name = L.say("Side room with a reward"); }
    else if (/^Quest_OverworldPOI_/.test(cls)) { kind = "place"; name = L.say("Special encounter"); }
    if (kind) out.push({ id: "f:" + p.ID, kind, name, how, have: mine });
  }
  const order = ["ring", "amulet", "simulacrum", "book", "place"];
  return out.sort((a, b) => a.have - b.have || order.indexOf(a.kind) - order.indexOf(b.kind));
}
/** The first way to take from `here` towards an area in `ends` (NameIDs), and the area it leads to: { links, next, hops }, or null.
    enter(from, to): can you go in that way? */
function route(zones, here, ends, enter = () => true) {
  const byName = new Map(zones.map((z) => [z.NameID, z])), from = new Map([[here.NameID, null]]), queue = [here.NameID];
  while (queue.length) {
    const id = queue.shift();
    if (ends.has(id) && id !== here.NameID) { let s = id, hops = 1; while (from.get(s).id !== here.NameID) { s = from.get(s).id; hops++; } return { links: from.get(s).links, next: byName.get(s), hops }; }
    const warp = WARPS.find((w) => id.endsWith(w[0]));
    for (const l of [...(byName.get(id).ZoneLinks || []), ...(warp ? [{ Type: "Link", NameID: "", DestinationZone: id.replace(warp[0], warp[1]) }] : [])]) {
      const to = l.DestinationZone; if (!/Link$/.test(l.Type) || !byName.has(to) || !enter(byName.get(id), byName.get(to))) continue;
      const f = from.get(to); if (f === undefined) { from.set(to, { id, links: [l.NameID] }); queue.push(to); } else if (f && f.id === id) f.links.push(l.NameID);
    }
  }
  return null;
}

/** Everything the overlay shows.
    live: the reader's live.json (or null). poi: its last "poi" line. me: where you are. L: words (ui/words.js). enemies: data/enemies.json (or null).
    skipped: ids of the steps you skipped; pinned: the id of the one you want first; current: the id of the one shown now, kept while it's about as near as another; status: closed, loading or game. */
function model({ live, poi, me, L, enemies, skipped = [], pinned = "", current = "", status = "game" }) {
  const zones = (live && live.zones) || [], events = ((live && live.events) || []).map((e) => { // Tal'Ratha's quest hangs from no area: it's the first one and the last one of its story
    if (!isBoss(e) || !e.props || e.props.ZoneID != null) return e;
    const l = zones.filter((z) => z.QuestID === e.props.ID).flatMap((z) => z.ZoneLinks || []).filter((x) => zones.some((z) => z.NameID === x.DestinationZone && z.QuestID !== e.props.ID && z.NameID !== "103_Zone_Labyrinth")), way = l.find((x) => /Boss/.test(x.NameID)) || l[0];
    return way ? { ...e, props: { ...e.props, ZoneID: zones.find((z) => z.NameID === way.DestinationZone).ID } } : e;
  }), base0 = { status, lang: L.lang, place: "", world: "", steps: [], finds: [], chests: 0, skipped: 0, nav: null, boss: null, prize: null, crafts: [] };
  if (status !== "game" || !live || live.here == null) return { ...base0, status: status === "closed" ? "closed" : "loading" };
  if (live.here === "town") return { ...base0, status: "town", place: L.name("Ward 13"), crafts: crafts(L, live.have) };
  const here = zones.find((z) => String(z.ID) === String(live.here));
  if (!here) return { ...base0, status: "loading" };
  const P = poi && String(poi.zone) === String(here.ID) ? poi : null, name = (z) => z.LocalLabel || z.Label || "";
  const quest = new Map(events.map((e) => [(e.props || {}).ID, e])), own = quest.get(here.QuestID), been = new Set(live.been || []);
  const isStory = (e) => e && (/^Quest_Story_/.test(e.cls) || /^Quest_RootEarth_Zone/.test(e.cls));
  const worldOf = (id) => { for (const z of zones) if (z.QuestID === id) for (const l of z.ZoneLinks || []) if (WORLD[l.Category]) return L.name(WORLD[l.Category]); const z = zones.find((x) => x.QuestID === id); return z ? name(z) : ""; };
  const nearest = (list) => (me ? [...list].sort((a, b) => away(a.p, me) - away(b.p, me))[0] : list[0]) || null;
  const linkAt = (names) => (P ? nearest((P.links || []).filter((l) => names.includes(l.name))) : null);
  const steps = [], add = (s) => steps.push(s), reach = (s) => s.far * (s.id === current ? 0.6 : 1);
  const bossName = (row) => { const e = Bestiary.entries[row]; return e ? L.known(e[0]) || e[L.lang === "pt" ? 1 : 0] : ""; };
  /** A step that's in another area: its way out of this one. */
  const go = (id, ends, step, may = enter) => {
    const r = route(zones, here, new Set(ends.map((z) => z.NameID)), may); if (!r) return false;
    const wrong = own && !isStory(own) && complete(own) ? /_Zone_Child$|Entrance/ : own && isBoss(own) ? /McGuffinRoom/ : /Exit|Backtrack/, right = r.links.filter((n) => !wrong.test(n)); // a dungeon with two doors: in by the first, out by the last
    const at = linkAt(right.length ? right : r.links), via = r.links.includes("") ? L.say(WARPS.find((w) => here.NameID.endsWith(w[0]))[2]) : r.hops > 1 ? L.say("Through {x}", { x: name(r.next) }) : "";
    add({ id, kind: "go", ...step, sub: [step.sub, via].filter(Boolean).join(" · "), at: at && at.p, far: me && at ? away(at.p, me) : Infinity, hops: r.hops, next: r.next.NameID, ends: ends.map((z) => z.NameID) }); return true;
  };
  /** A dungeon that isn't done yet opens only from the area its entrance is in: its other door is locked. */
  const enter = (from, to) => { const e = quest.get(to.QuestID); return !e || isStory(e) || isBoss(e) || from.QuestID === to.QuestID || complete(e) || e.props.ZoneID == null || e.props.ZoneID === from.ID || !zones.some((z) => z.ID === e.props.ZoneID); };
  /** The story goes through it: it leads to another area, or comes out elsewhere in the same one. */
  const through = (z, e) => { const l = (z.ZoneLinks || []).filter((x) => /Link$/.test(x.Type) && zones.some((o) => o.NameID === x.DestinationZone && o.QuestID !== z.QuestID)), home = zones.find((o) => o.ID === e.props.ZoneID), story = home && quest.get(home.QuestID); return new Set(l.map((x) => x.DestinationZone)).size > 1 || (new Set(l.map((x) => x.NameID)).size > 1 && !(story && SKIPPABLE.test(story.cls))); };
  const missing = (e) => (NEEDS[base(e.cls)] || []).filter(([, c]) => !carried.some((x) => x.includes(c))).map(([n]) => L.say("it takes {x}", { x: L.name(n) }));
  /** The dungeon of quest e, seen from outside. */
  const dungeon = (e) => {
    const cls = base(e.cls), ends = zones.filter((z) => z.QuestID === e.props.ID), world = /^Quest_Boss_/.test(cls), mini = /^Quest_Miniboss_|TowerBoss/.test(cls), needed = !world && ends.some((z) => through(z, e));
    return ends.length > 0 && go("d:" + e.props.ID, ends, { text: L.say("Go to {x}", { x: name(ends[0]) }), sub: [L.say(world ? "World boss" : mini ? "Boss dungeon" : "Side dungeon"), needed ? L.say("the story goes through it") : "", ...missing(e)].filter(Boolean).join(" · "), rank: world ? 2 : e.props.ZoneID === here.ID ? 0 : needed ? 1 : 3, prize: BOSS[cls] });
  };

  const carried = ((((live.meta || {}).components || {}).RemnantPlayerInventory || {}).Items || []).map((i) => String(i.ItemBP || ""));
  const inDungeon = own && !isStory(own) && own.props.ZoneID != null;
  if (inDungeon && !complete(own)) {
    const cls = base(own.cls), row = BOSS[cls], fight = /^Quest_(Boss|Miniboss)_|TowerBoss/.test(cls), doors = new Set((here.ZoneLinks || []).filter((l) => /Link$/.test(l.Type)).map((l) => l.NameID)), way = P && nearest((P.links || []).filter((l) => /Boss/i.test(l.name) && !doors.has(l.name))); // a door named after the boss isn't where it is
    const mark = P && nearest((P.icons || []).filter((i) => i.k === "Objective"));
    if (isBoss(own)) { // the story passes through its area before the fight: Lydusa, Tal'Ratha
      const home = zones.find((z) => z.ID === own.props.ZoneID), ahead = (a, b) => enter(a, b) && !(a === here && b === home);
      if (home) for (const z of zones.filter((x) => x.QuestID === home.QuestID && !been.has(x.ID) && !SIDE_AREA.test(x.NameID)).map((z) => [z, route(zones, here, new Set([z.NameID]), ahead)]).filter((x) => x[1]).sort((a, b) => a[1].hops - b[1].hops)) go("z:" + z[0].ID, [z[0]], { kind: "story", text: L.say("Go to {x}", { x: name(z[0]) }), sub: L.say("The story goes on there") }, ahead);
    }
    add({ id: "q:" + here.QuestID, kind: fight ? "boss" : "explore", row, text: fight ? (row ? L.say("Defeat {x}", { x: bossName(row) }) : L.say("Defeat the boss of {x}", { x: name(here) })) : L.say("Explore {x}", { x: name(here) }), sub: "", at: ((mark || way) || {}).p || null });
  }
  if (inDungeon) { // the way back to where its entrance is, once it's done
    const out = zones.find((z) => z.ID === own.props.ZoneID);
    // done, and what comes next is on the other side: go on through it, not back
    const plan = out && out !== here && complete(own) ? model({ live: { ...live, here: out.ID }, L, skipped, pinned, status }) : null, ahead = plan && plan.nav && plan.nav.next ? route(zones, here, new Set(plan.nav.ends), enter) : null, on = ahead && ahead.next !== out && ahead.hops <= plan.nav.hops ? plan : null;
    if (on) go(on.nav.id, zones.filter((z) => on.nav.ends.includes(z.NameID)), { kind: on.steps[0].kind, text: on.nav.text, sub: L.say("This place is done: go on through it") });
    else if (out) go("b:" + out.ID, [out], { kind: complete(own) ? "back" : "go", text: L.say("Back to {x}", { x: name(out) }), sub: complete(own) ? L.say("This place is done") : "" });
  } else {
    // the story you're in, or the campaign's next
    const rank = (id) => (CAMPAIGN.includes(id) ? CAMPAIGN.indexOf(id) : 99);
    const stories = events.filter((e) => isStory(e) && zones.some((z) => z.QuestID === e.props.ID)).sort((a, b) => rank(a.props.ID) - rank(b.props.ID) || a.props.ID - b.props.ID);
    const inStory = isStory(own) && !complete(own);
    if (inStory && ROUTES[here.NameID]) {
      const link = (n) => (P && (P.links || []).find((l) => l.name === n)) || null, R = ROUTES[here.NameID];
      const past = (s) => (s.done.link ? !!(link(s.done.link) || {}).active : carried.some((c) => c.includes(s.done.carry)));
      let last = -1; R.forEach((s, i) => { if (past(s)) last = i; });
      R.slice(last + 1).forEach((s, i) => {
        const at = s.at.link ? link(s.at.link) : P && nearest((P.acts || []).filter((a) => a.c === s.at.act));
        add({ id: `r:${here.QuestID}:${last + 1 + i}`, kind: s.boss ? "boss" : "story", row: s.boss, text: L.say(s.text, { x: s.boss ? bossName(s.boss) : L.name(s.x || "") }), sub: L.say(s.sub), at: at && at.p });
      });
    }
    if (here.NameID === "103_Zone_Labyrinth" && carried.some((c) => /LabyrinthZoneDoorKey/.test(c)) && carried.some((c) => /LabyrinthSegment_[23]/.test(c))) {
      const at = linkAt(["103_Waypoint_Kernel"]); add({ id: "segment", kind: "story", text: L.say("Take the {x} to the Keeper", { x: L.name("Segment") }), sub: L.say("The world's boss dropped it"), at: at && at.p });
    }
    // what's in this world still to do, the nearest first: before the story when its entrance is here, after it when it's elsewhere
    const its = new Set(zones.filter((z) => z.QuestID === here.QuestID).map((z) => z.ID)), was = steps.length;
    if (isStory(own) && !ROUTES[here.NameID]) events.filter((e) => !isStory(e) && !complete(e) && e.props && its.has(e.props.ZoneID) && !notDungeon(e)).forEach(dungeon);
    const todo = steps.splice(was).filter((s, i, all) => s.rank !== 2 || (!complete(own) && s === all.filter((x) => x.rank === 2).sort((a, b) => a.hops - b.hops)[0])).sort((a, b) => a.rank - b.rank || (reach(a) === reach(b) ? 0 : reach(a) - reach(b))), rankOf = (n) => todo.filter((s) => s.rank === n);
    if (inStory && !ROUTES[here.NameID]) {
      const mark = P && nearest((P.icons || []).filter((i) => i.k === "Objective")); // the game marks the way itself
      steps.push(...rankOf(0));
      const hops = (z) => (route(zones, here, new Set([z.NameID]), enter) || { hops: 99 }).hops;
      const extra = (x) => SIDE_AREA.test(x.NameID);
      for (const z of zones.filter((x) => its.has(x.ID) && x.ID !== here.ID && !been.has(x.ID) && !extra(x)).sort((a, b) => hops(a) - hops(b))) go("z:" + z.ID, [z], { kind: "story", text: L.say("Go to {x}", { x: name(z) }), sub: L.say("The story goes on there") });
      steps.push(...rankOf(1), ...rankOf(2));
      if (mark || !(rankOf(1).length + rankOf(2).length)) add({ id: "s:" + here.QuestID, kind: "story", text: L.say("Finish the story of {x}", { x: worldOf(here.QuestID) }), sub: L.say(mark ? "Follow the game's own marks" : "Look around for what's left"), at: mark && mark.p });
      for (const z of zones.filter((x) => its.has(x.ID) && x.ID !== here.ID && !been.has(x.ID) && extra(x))) go("z:" + z.ID, [z], { kind: "go", text: L.say("Go to {x}", { x: name(z) }), sub: L.say("Side area") });
      steps.push(...rankOf(3));
    }
    const passed = (e) => complete(e) || (e.props.ID === 103 && zones.some((z) => been.has(z.ID) && CAMPAIGN.indexOf(z.QuestID) > 1)); // the Labyrinth's quest stays open after you're done there
    const open = stories.filter((e) => !passed(e) && e !== own), after = (inStory && open.find((e) => rank(e.props.ID) > rank(own.props.ID))) || open[0];
    if (after) go("s:" + after.props.ID, zones.filter((z) => z.QuestID === after.props.ID), { kind: "story", text: L.say("Go to {x}", { x: worldOf(after.props.ID) === worldOf(here.QuestID) ? name(zones.find((z) => z.QuestID === after.props.ID)) : worldOf(after.props.ID) }), sub: here.NameID === "103_Zone_Labyrinth" ? L.say("Use the Biome Portal Key on its portal") : L.say("The story goes on there") });
    if (!inStory) steps.push(...todo);
    if (!steps.length) add({ id: "done", kind: "done", text: L.say(stories.length && stories.every(passed) ? (stories.length > 1 ? "The campaign is done" : "This world is done") : "Look around for what's left"), sub: "", at: null });
  }

  const skip = new Set(skipped), left = steps.filter((s) => !skip.has(s.id));
  const i = left.findIndex((s) => s.id === pinned); if (i > 0) left.unshift(...left.splice(i, 1));
  if (left[0] && P && !left[0].at && /^(go|back|story)$/.test(left[0].kind)) left[0].sub = [left[0].sub, L.say("no arrow: the way there isn't known yet")].filter(Boolean).join(" · ");
  const now = left[0] || null, boss = now && now.row ? bossInfo(now.row, L, enemies, bossName(now.row), ((P && P.weak) || []).length) : null;
  // a choice made before you get to the boss: said where it's made
  const early = Object.keys(ITEMS.bosses).find((r) => (ITEMS.bosses[r].at || []).some((n) => n === here.Label || L.name(n) === name(here)) && events.some((e) => BOSS[base(e.cls)] === r && !complete(e)));
  const won = early || (now && (now.row || now.prize));
  const wq = own && !isStory(own) ? (zones.find((z) => z.ID === own.props.ZoneID) || here).QuestID : here.QuestID;
  return {
    ...base0, status: "game", place: name(here), world: worldOf(wq),
    steps: left.map(({ id, kind, text, sub }) => ({ id, kind, text, sub: sub || "" })), skipped: steps.length - left.length,
    finds: finds(events, zones, here, L, live.have), chests: ((P && P.acts) || []).filter((a) => a.open === false).length, boss, prize: won ? prize(won, L, live.have, bossName(won)) : null,
    nav: now ? { id: now.id, at: now.at || null, text: now.text, next: now.next, ends: now.ends, hops: now.hops } : null,
  };
}
const notDungeon = (e) => /^(?:Quest_)?(?:Global|Event|Injectable|OverworldPOI)/.test(e.cls);
/** How to beat it: its own card comes from the game's tables, the fight from src/bosses.json. */
function bossInfo(row, L, enemies, name, weakLeft) {
  const n = L.lang === "pt" ? 1 : 0, t = TACTICS[row] || {}, c = enemies && Bestiary.cardOf(enemies, row, L.lang), pick = (x) => x[n];
  return { row, name, weakLeft, spot: c ? c.spot : "", weak: c ? c.weak : [], tip: c ? c.tip : "", phases: t.phases ? pick(t.phases) : "", attacks: (t.attacks || []).map(pick), tips: (t.tips || []).map(pick) };
}
module.exports = { prize, crafts, model, route, finds, spellings };
