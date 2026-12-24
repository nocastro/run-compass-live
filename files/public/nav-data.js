"use strict";
/* Which of the game's things a step is about, so the markers can point at them (public/markers.js):
   a Run Compass item, puzzle or place id -> the class of the thing in the game's world (without _C), as the memory reader sends
   it (scripts/RemnantMemory.cs, LiveReader.Pois "acts"). Only what was seen in the game: add more the same way.
   Steps without an entry still get the game's own marks in the area (objective, quest item, rare item) and the way out. */
const NAV_THINGS = {
  // Forlorn Coast (The Awakened King): the three bells to shoot, the hanging witch whose body drops the Zealot's Set
  "p-bells": ["Interactive_DLC_Fae_DockBell"],
  "bells-event": ["Interactive_DLC_Fae_DockBell"],
  "dark-pact": ["Interactive_DLC_Fae_DockBell"],
  "zealots-set": ["Interactive_DLC_HangingRope"],
};

/* The story of an area that is a series of things to do inside it (the game marks little of it), step by step, by the area's
   NameID in the live world. Each step: text and sub (English, said in the game's language), x (a name in it), at (where the
   marker points: link, a way or checkpoint of the area; act, a thing in it, as in NAV_THINGS), done (what in the live world
   says it's behind you: link, that checkpoint reached; carry, an item class in the inventory). A step is done too when a
   later one is. Seen in the game (Dec 2026): the checkpoints' "active" flag is set for the ones the group reached. */
const NAV_ROUTES = {
  // The Labyrinth (Fextralife: Labyrinth, Master Portal Key, Labyrinth Sentinel): the Energy Event opens the door to the Master
  // Portal Key, the key on the altar opens the way to the Sentinel, and past it Clementine gives the Biome Portal Key that
  // opens the portals to the other worlds
  "103_Zone_Labyrinth": [
    { text: "Go to {x}", x: "Colosseum of Ruin", sub: "Teleport there from a checkpoint or the World Stone", at: { link: "103_Waypoint_Satellite3" }, done: { link: "103_Waypoint_Satellite3" } },
    { text: "Do the Energy Event", sub: "Shoot the energy ball above the first altar and survive the Golem waves until the Elite Golem: the door opens", at: { act: "Interactive_Labyrinth_SiegeDoor" }, done: { carry: "MasterPortalKey" } },
    { text: "Get the Master Portal Key", sub: "Behind the door the Energy Event opens", at: { act: "Interactive_MasterPortalKey_LootRack" }, done: { carry: "MasterPortalKey" } },
    { text: "Put the Master Portal Key on the altar", sub: "Fractured Ingress, by the World Stone: it opens the way to the boss", at: { act: "Interactive_MasterPortalPedestal" }, done: { link: "103_Checkpoint_Boss" } },
    { text: "Defeat {x}", x: "Labyrinth Sentinel", boss: true, sub: "Through the portal the key opened", at: { link: "103_Checkpoint_Boss" }, done: { link: "103_Waypoint_Kernel" } },
    { text: "Find Clementine in the Inner Sanctum", sub: "Up the stairs: she gives the Biome Portal Key, which opens the portals to the other worlds", at: { link: "103_Waypoint_Kernel" }, done: { carry: "BiomePortalKey" } },
  ],
};
