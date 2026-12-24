"use strict";
/* What to do now, worked out from the game itself: the areas of your world, the ways between them, and its quests with their
   states, as the memory reader tells them (live.json, and its "poi" line). No list of items or walkthrough is needed, so
   it's always about the world you rolled. Pure functions: tests/guide.test.js.
   A dungeon is an area with its own quest: the quest's ID is the area's QuestID, and the quest's ZoneID is where its entrance is. */
const { WORLD } = require("../ui/words");
const Bestiary = require("../ui/bestiary");
const TACTICS = require("./bosses.json");

// a quest's boss -> its row in the game's tables (ui/bestiary.js), for the ones whose names leave no doubt; the others go by their area
const BOSS = {
  Quest_Miniboss_Amalgam: "Amalgam_Miniboss", Quest_Miniboss_FaeArchon: "Fae_Archon_Mini_Boss", Quest_Miniboss_Harvester: "Harvester_Miniboss", Quest_Miniboss_Hatchery_V2: "Barnacle_Hatchery_Miniboss",
  Quest_Miniboss_Impaler: "Impaler_MiniBoss", Quest_Miniboss_Kiln: "Pan_Kiln_Miniboss", Quest_Miniboss_Phantom: "Phantom_Miniboss", Quest_Miniboss_RootHorror: "Pan_Root_Horror_Champion", Quest_Miniboss_Witch: "Sunken_Witch_MiniBoss",
  Quest_Boss_Lydusa: "Pan_Lydusa", Quest_Boss_NerudGuardian: "Guardian", Quest_Boss_OneTrueKing: "True_King", Quest_Boss_Ravager: "Pan_Root_Wolf", Quest_Boss_TalRatha: "Tal_Ratha",
};
// the campaign's order: the first world, the Labyrinth, the worlds behind its portals, Root Earth
const CAMPAIGN = [100, 103, 101, 102, 104, 105];
/* The Labyrinth's story is a series of things to do in one area, and the game marks little of it. at: where (link: a way or
   checkpoint, act: a thing's class). done: a checkpoint reached (link) or an item carried (carry). A step is done too when a
   later one is. Seen in the game (Dec 2026). */
const ROUTES = {
  "103_Zone_Labyrinth": [
    { text: "Go to {x}", x: "Colosseum of Ruin", sub: "Teleport there from a checkpoint or the World Stone", at: { link: "103_Waypoint_Satellite3" }, done: { link: "103_Waypoint_Satellite3" } },
    { text: "Do the Energy Event", sub: "Shoot the energy ball above the first altar and survive until the Elite Golem: the door opens", at: { act: "Interactive_Labyrinth_SiegeDoor" }, done: { carry: "MasterPortalKey" } },
    { text: "Get the {x}", x: "Master Portal Key", sub: "Behind the door the Energy Event opens", at: { act: "Interactive_MasterPortalKey_LootRack" }, done: { carry: "MasterPortalKey" } },
    { text: "Put the key on the altar", sub: "By the World Stone: it opens the way to the boss", at: { act: "Interactive_MasterPortalPedestal" }, done: { link: "103_Checkpoint_Boss" } },
    { text: "Defeat {x}", boss: "Lab_Cube", sub: "Through the portal the key opened", at: { link: "103_Checkpoint_Boss" }, done: { link: "103_Waypoint_Kernel" } },
    { text: "Find Clementine", sub: "Up the stairs: she gives the key to the other worlds", at: { link: "103_Waypoint_Kernel" }, done: { carry: "BiomePortalKey" } },
  ],
};

const base = (cls) => String(cls).replace(/_C$/, "");
const complete = (e) => /Complete/.test((e.props && e.props.QuestState) || "");
const away = (a, b) => Math.hypot(a[0] - b[0], a[1] - b[1], a[2] - b[2]);
/** "RingOfTheVain" -> the ways the game may spell it. */
function spellings(s) {
  const w = s.replace(/_/g, " ").replace(/([a-z])([A-Z])/g, "$1 $2").trim(), low = w.replace(/ (Of|The|And|In) /g, (x) => x.toLowerCase()).replace(/ (of|and|in) The /g, " $1 the ");
  const own = low.replace(/^(\w+)s /, "$1's "); // ScavengersBauble: Scavenger's Bauble
  return [...new Set([low, w, own])];
}
/** The rings, amulets, books and side rooms the game put in this area and that are still there: [{ id, kind, name }]. Where exactly, it doesn't say. */
function finds(events, zones, here, L) {
  const out = [], dungeons = new Set(zones.map((z) => z.QuestID));
  for (const e of events) {
    const p = e.props || {}, cls = base(e.cls);
    if (p.ZoneID !== here.ID || complete(e) || dungeons.has(p.ID)) continue;
    const loot = ((e.components || {}).Loot || {}).Spawns || [];
    if (loot.length && loot.every((s) => s.Destroyed)) continue; // picked up
    let m, kind = "", name = "";
    if ((m = /^Quest_Event_(Ring|Amulet)_(.+)$/.exec(cls))) { kind = m[1].toLowerCase(); const real = spellings(m[2]).map(L.known).find(Boolean); name = real || (/^\d+$/.test(m[2]) ? L.say(m[1]) : spellings(m[2])[0]); }
    else if (/^Quest_Event_Trait_?[Bb]ook/.test(cls)) { kind = "book"; name = L.name("Tome of Knowledge"); }
    else if (/^Quest_Event_.*Simulacrum/.test(cls)) { kind = "simulacrum"; name = L.name("Simulacrum"); }
    else if (/^Quest_Event_Bloodmoon/.test(cls)) { kind = "place"; name = L.say("Blood Moon altar"); }
    else if (/^Quest_Injectable_/.test(cls)) { kind = "place"; name = L.say("Side room with a reward"); }
    else if (/^Quest_OverworldPOI_/.test(cls)) { kind = "place"; name = L.say("Special encounter"); }
    if (kind) out.push({ id: "f:" + p.ID, kind, name });
  }
  const order = ["ring", "amulet", "simulacrum", "book", "place"];
  return out.sort((a, b) => order.indexOf(a.kind) - order.indexOf(b.kind));
}
/** The first way to take from `here` towards an area in `ends` (NameIDs), and the area it leads to: { link, next, hops }, or null. */
function route(zones, here, ends) {
  const byName = new Map(zones.map((z) => [z.NameID, z])), from = new Map([[here.NameID, null]]), queue = [here.NameID];
  while (queue.length) {
    const id = queue.shift();
    if (ends.has(id) && id !== here.NameID) { let s = id, hops = 1; while (from.get(s).id !== here.NameID) { s = from.get(s).id; hops++; } return { links: from.get(s).links, next: byName.get(s), hops }; }
    for (const l of byName.get(id).ZoneLinks || []) {
      const to = l.DestinationZone; if (!/Link$/.test(l.Type) || !byName.has(to)) continue;
      const f = from.get(to); if (f === undefined) { from.set(to, { id, links: [l.NameID] }); queue.push(to); } else if (f && f.id === id) f.links.push(l.NameID);
    }
  }
  return null;
}

/** Everything the overlay shows.
    live: the reader's live.json (or null). poi: its last "poi" line. me: where you are. L: words (ui/words.js). enemies: data/enemies.json (or null).
    skipped: ids of the steps you skipped; pinned: the id of the one you want first; status: closed, loading or game. */
function model({ live, poi, me, L, enemies, skipped = [], pinned = "", status = "game" }) {
  const zones = (live && live.zones) || [], events = (live && live.events) || [], base0 = { status, lang: L.lang, place: "", world: "", steps: [], finds: [], chests: 0, skipped: 0, nav: null, boss: null };
  if (status !== "game" || !live || live.here == null) return { ...base0, status: status === "closed" ? "closed" : "loading" };
  if (live.here === "town") return { ...base0, status: "town", place: L.name("Ward 13") };
  const here = zones.find((z) => String(z.ID) === String(live.here));
  if (!here) return { ...base0, status: "loading" };
  const P = poi && String(poi.zone) === String(here.ID) ? poi : null, name = (z) => z.LocalLabel || z.Label || "";
  const quest = new Map(events.map((e) => [(e.props || {}).ID, e])), own = quest.get(here.QuestID), been = new Set(live.been || []);
  const isStory = (e) => e && (/^Quest_Story_/.test(e.cls) || /^Quest_RootEarth_Zone/.test(e.cls));
  const worldOf = (id) => { for (const z of zones) if (z.QuestID === id) for (const l of z.ZoneLinks || []) if (WORLD[l.Category]) return L.name(WORLD[l.Category]); const z = zones.find((x) => x.QuestID === id); return z ? name(z) : ""; };
  const nearest = (list) => (me ? [...list].sort((a, b) => away(a.p, me) - away(b.p, me))[0] : list[0]) || null;
  const linkAt = (names) => (P ? nearest((P.links || []).filter((l) => names.includes(l.name))) : null);
  const steps = [], add = (s) => steps.push(s);
  const bossName = (row) => { const e = Bestiary.entries[row]; return e ? L.known(e[0]) || e[L.lang === "pt" ? 1 : 0] : ""; };
  /** A step that's in another area: its way out of this one. */
  const go = (id, ends, step) => {
    const r = route(zones, here, new Set(ends.map((z) => z.NameID))); if (!r) return false;
    const at = linkAt(r.links), via = r.hops > 1 ? L.say("Through {x}", { x: name(r.next) }) : "";
    add({ id, kind: "go", ...step, sub: [step.sub, via].filter(Boolean).join(" · "), at: at && at.p, far: me && at ? away(at.p, me) : Infinity }); return true;
  };
  /** The dungeon of quest e, seen from outside. */
  const dungeon = (e) => {
    const cls = base(e.cls), ends = zones.filter((z) => z.QuestID === e.props.ID), world = /^Quest_Boss_/.test(cls), mini = /^Quest_Miniboss_|TowerBoss/.test(cls);
    return ends.length > 0 && go("d:" + e.props.ID, ends, { text: L.say("Go to {x}", { x: name(ends[0]) }), sub: L.say(world ? "World boss" : mini ? "Boss dungeon" : "Side dungeon"), rank: world ? 2 : e.props.ZoneID === here.ID ? 0 : 1 });
  };

  const carried = ((((live.meta || {}).components || {}).RemnantPlayerInventory || {}).Items || []).map((i) => String(i.ItemBP || ""));
  const inDungeon = own && !isStory(own) && own.props.ZoneID != null;
  if (inDungeon && !complete(own)) {
    const cls = base(own.cls), row = BOSS[cls], fight = /^Quest_(Boss|Miniboss)_|TowerBoss/.test(cls), way = P && nearest((P.links || []).filter((l) => /Boss/i.test(l.name)));
    const mark = P && nearest((P.icons || []).filter((i) => i.k === "Objective"));
    add({ id: "q:" + here.QuestID, kind: fight ? "boss" : "explore", row, text: fight ? (row ? L.say("Defeat {x}", { x: bossName(row) }) : L.say("Defeat the boss of {x}", { x: name(here) })) : L.say("Explore {x}", { x: name(here) }), sub: "", at: ((mark || way) || {}).p || null });
  }
  if (inDungeon) { // the way back to where its entrance is, once it's done
    const out = zones.find((z) => z.ID === own.props.ZoneID);
    if (out) go("b:" + out.ID, [out], { kind: complete(own) ? "back" : "go", text: L.say("Back to {x}", { x: name(out) }), sub: complete(own) ? L.say("This place is done") : "" });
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
    // what's in this world still to do, the nearest first: before the story when its entrance is here, after it when it's elsewhere
    const its = new Set(zones.filter((z) => z.QuestID === here.QuestID).map((z) => z.ID)), was = steps.length;
    if (isStory(own) && !ROUTES[here.NameID]) events.filter((e) => !isStory(e) && !complete(e) && e.props && its.has(e.props.ZoneID) && !notDungeon(e)).forEach(dungeon);
    const todo = steps.splice(was).sort((a, b) => a.rank - b.rank || a.far - b.far), rankOf = (n) => todo.filter((s) => s.rank === n);
    if (inStory && !ROUTES[here.NameID]) {
      const mark = P && nearest((P.icons || []).filter((i) => i.k === "Objective")); // the game marks the way itself
      steps.push(...rankOf(0));
      for (const z of zones) if (its.has(z.ID) && z.ID !== here.ID && !been.has(z.ID)) go("z:" + z.ID, [z], { kind: "story", text: L.say("Go to {x}", { x: name(z) }), sub: L.say("The story goes on there") });
      steps.push(...rankOf(2));
      if (mark || !rankOf(2).length) add({ id: "s:" + here.QuestID, kind: "story", text: L.say("Finish the story of {x}", { x: worldOf(here.QuestID) }), sub: L.say(mark ? "Follow the game's own marks" : "Look around for what's left"), at: mark && mark.p });
      steps.push(...rankOf(1));
    }
    const open = stories.filter((e) => !complete(e) && e !== own), after = (inStory && open.find((e) => rank(e.props.ID) > rank(own.props.ID))) || open[0];
    if (after) go("s:" + after.props.ID, zones.filter((z) => z.QuestID === after.props.ID), { kind: "story", text: L.say("Go to {x}", { x: worldOf(after.props.ID) }), sub: here.NameID === "103_Zone_Labyrinth" ? L.say("Use the Biome Portal Key on its portal") : L.say("The story goes on there") });
    if (!inStory) steps.push(...todo);
    if (!steps.length) add({ id: "done", kind: "done", text: L.say(stories.length && stories.every(complete) ? "The campaign is done" : "Look around for what's left"), sub: "", at: null });
  }

  const skip = new Set(skipped), left = steps.filter((s) => !skip.has(s.id));
  const i = left.findIndex((s) => s.id === pinned); if (i > 0) left.unshift(...left.splice(i, 1));
  const now = left[0] || null, boss = now && now.row ? bossInfo(now.row, L, enemies, bossName(now.row), ((P && P.weak) || []).length) : null;
  const wq = own && !isStory(own) ? (zones.find((z) => z.ID === own.props.ZoneID) || here).QuestID : here.QuestID;
  return {
    ...base0, status: "game", place: name(here), world: worldOf(wq),
    steps: left.map(({ id, kind, text, sub }) => ({ id, kind, text, sub: sub || "" })), skipped: steps.length - left.length,
    finds: finds(events, zones, here, L), chests: ((P && P.acts) || []).filter((a) => a.open === false).length, boss,
    nav: now ? { id: now.id, at: now.at || null, text: now.text } : null,
  };
}
const notDungeon = (e) => /^Quest_(Global|Event|Injectable|OverworldPOI)/.test(e.cls);
/** How to beat it: its own card comes from the game's tables, the fight from src/bosses.json. */
function bossInfo(row, L, enemies, name, weakLeft) {
  const n = L.lang === "pt" ? 1 : 0, t = TACTICS[row] || {}, c = enemies && Bestiary.cardOf(enemies, row, L.lang), pick = (x) => x[n];
  return { row, name, weakLeft, spot: c ? c.spot : "", weak: c ? c.weak : [], tip: c ? c.tip : "", phases: t.phases ? pick(t.phases) : "", attacks: (t.attacks || []).map(pick), tips: (t.tips || []).map(pick) };
}
module.exports = { model, route, finds, spellings };
