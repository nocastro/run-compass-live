--[[ RunCompassLive: a UE4SS mod for Remnant 2 that tells Run Compass, live, where you are and what rolled in the
     world you're in. Also when that world is someone else's: a co-op guest's own save never has it.

     It only reads the game. Every second it looks which area you're in; when areas load (a loading screen) it reads
     the world: its areas (ZoneActor), what's in them (quests: events, dungeons, bosses) and what's been picked up.
     That is written, in the same shape as the game's own save (see public/save-reader.js live()), to
       %USERPROFILE%\Saved Games\Remnant2\RunCompassLive.json
     next to the save folders, where Run Compass already looks.

     Area names: Run Compass knows them in English. Playing in another language, the mod switches the game's language
     to English for a moment when it sees areas it doesn't know yet, reads their names and switches back
     (not saved in the game's settings). Names it learnt are kept in labels.txt, so that happens once per area. ]]

local MOD = "[RunCompassLive] "
local function log(s) print(MOD .. tostring(s) .. "\n") end

local here_dir = (debug.getinfo(1, "S").source:match("^@(.+)[\\/]Scripts[\\/]") or ".")
local OUT = (os.getenv("USERPROFILE") or ".") .. "\\Saved Games\\Remnant2\\RunCompassLive.json"
local LABELS = here_dir .. "\\labels.txt"   -- local name <tab> English name
local VISITED = here_dir .. "\\visited.txt" -- roll seed <space> area id
local STARTED = os.time()

-- ---------------------------------------------------------------- small helpers
local ARR = {} -- metatable that marks a table as a JSON array (also when empty)
local function arr(t) return setmetatable(t or {}, ARR) end
local function esc(s)
  return (s:gsub('[%c"\\]', function(c)
    if c == '"' then return '\\"' elseif c == "\\" then return "\\\\" elseif c == "\n" then return "\\n"
    elseif c == "\r" then return "\\r" elseif c == "\t" then return "\\t" else return string.format("\\u%04x", c:byte()) end
  end))
end
local function json(v)
  local t = type(v)
  if t == "string" then return '"' .. esc(v) .. '"'
  elseif t == "number" then return (v ~= v or v == math.huge or v == -math.huge) and "0" or (math.type and math.type(v) == "integer" and tostring(v) or string.format("%.17g", v))
  elseif t == "boolean" then return v and "true" or "false"
  elseif t == "table" then
    local out = {}
    if getmetatable(v) == ARR or #v > 0 then
      for i = 1, #v do out[#out + 1] = json(v[i]) end
      return "[" .. table.concat(out, ",") .. "]"
    end
    for k, x in pairs(v) do if x ~= nil then out[#out + 1] = json(tostring(k)) .. ":" .. json(x) end end
    return "{" .. table.concat(out, ",") .. "}"
  end
  return "null"
end
local function str(x) -- FName / FText / FString -> Lua string, "" when there's nothing
  if x == nil then return "" end
  local ok, s = pcall(function() return x:ToString() end)
  return ok and s or ""
end
local function valid(o) return o ~= nil and o:IsValid() end
local function fullName(o) local ok, s = pcall(function() return o:GetFullName() end); return ok and s or "" end
local function clsName(o) local ok, s = pcall(function() return o:GetClass():GetFName():ToString() end); return ok and s or "" end
local function each(tarray, fn) -- TArray -> fn(element) for every element
  if tarray == nil then return end
  pcall(function() tarray:ForEach(function(_, e) fn(e:get()) end) end)
end
local ENUM = {
  quest = { [0] = "EQuestState::None", [1] = "EQuestState::Active", [2] = "EQuestState::Complete" },
  link = { [0] = "EZoneLinkType::Link", [1] = "EZoneLinkType::Checkpoint", [2] = "EZoneLinkType::Waypoint" },
  spawn = { [1] = "ESpawnType::Actor", [2] = "ESpawnType::Item", [3] = "ESpawnType::Character" },
}

-- ---------------------------------------------------------------- remembered between game sessions
local english = {} -- local area name -> English
do
  local f = io.open(LABELS, "rb")
  if f then for line in f:lines() do local a, b = line:match("^(.-)\t(.+)$"); if a then english[a] = b end end; f:close() end
end
local function saveLabels()
  local f = io.open(LABELS, "wb"); if not f then return end
  for a, b in pairs(english) do f:write(a, "\t", b, "\n") end
  f:close()
end
local visited = {} -- seed -> { [area id] = true }
do
  local f = io.open(VISITED, "rb")
  if f then for line in f:lines() do local s, id = line:match("^(%S+) (%d+)$"); if s then visited[s] = visited[s] or {}; visited[s][tonumber(id)] = true end end; f:close() end
end
local function remember(seed, id)
  visited[seed] = visited[seed] or {}
  if visited[seed][id] then return end
  visited[seed][id] = true
  local f = io.open(VISITED, "ab"); if f then f:write(seed, " ", id, "\n"); f:close() end
end

-- ---------------------------------------------------------------- the game's objects
local zones = {}      -- address -> ZoneActor, collected as the game makes them
local dirty = 0       -- when areas last appeared: the world gets read again a little after that
NotifyOnNewObject("/Script/Remnant.ZoneActor", function(z) zones[z:GetAddress()] = z; dirty = os.clock() end)
pcall(function() for _, z in ipairs(FindAllOf("ZoneActor") or {}) do zones[z:GetAddress()] = z end; dirty = os.clock() end) -- loaded later than the game (reload)

local pc = nil
local function localController()
  if valid(pc) then return pc end
  pc = nil
  for _, c in ipairs(FindAllOf("PlayerController") or {}) do
    local ok, isLocal = pcall(function() return c:IsLocalController() end)
    if valid(c) and ok and isLocal then pc = c; break end
  end
  return pc
end
local function isHost(c)
  local ok, r = pcall(function()
    return StaticFindObject("/Script/Engine.Default__KismetSystemLibrary"):IsServer(c)
  end)
  return ok and r or false
end

-- ---------------------------------------------------------------- English names
local intl = nil
local lastFlip = -1000
local function translate(names) -- names: { [local name] = true } not known yet
  if next(names) == nil or os.clock() - lastFlip < 20 then return end
  lastFlip = os.clock()
  intl = intl or StaticFindObject("/Script/Engine.Default__KismetInternationalizationLibrary")
  if not valid(intl) then return end
  local was = str(intl:GetCurrentLanguage())
  if was == "" then return end
  if was:sub(1, 2) == "en" then for n in pairs(names) do english[n] = n end; return end
  local zs = {}
  for _, z in pairs(zones) do if valid(z) then zs[#zs + 1] = z end end
  local before = {}
  for i, z in ipairs(zs) do
    before[i] = { str(z.Label), {} }
    each(z.ZoneLinks, function(l) table.insert(before[i][2], str(l.Label)) end)
  end
  local ok, err = pcall(function()
    intl:SetCurrentLanguage("en", false)
    for i, z in ipairs(zs) do
      local a = before[i][1]; local b = str(z.Label)
      if a ~= "" and b ~= "" then english[a] = b end
      local k = 0
      each(z.ZoneLinks, function(l) k = k + 1; local la = before[i][2][k]; local lb = str(l.Label); if la and la ~= "" and lb ~= "" then english[la] = lb end end)
    end
  end)
  pcall(function() intl:SetCurrentLanguage(was, false) end) -- always back
  if not ok then log("reading English names failed: " .. tostring(err)) end
  saveLabels()
  log("learnt area names in English (game language " .. was .. ")")
end
local function en(name) return english[name] or name end

-- ---------------------------------------------------------------- reading the world
local world = nil -- the last read: { meta, mode, container, seed, zones, events }
local function readWorld()
  -- the quest that holds the worlds: Quest_Campaign_Main (campaign) or Quest_AdventureMode_* (adventure), in the Main map
  local quests = FindAllOf("RemnantQuest") or {}
  local metas = {}
  for _, q in ipairs(quests) do
    local c = clsName(q)
    if (c:find("^Quest_Campaign") or c:find("^Quest_AdventureMode")) and fullName(q):find("/Game/Maps/Main%.Main:PersistentLevel%.[^%.]+$") then metas[#metas + 1] = q end
  end
  local zlist = {}
  for a, z in pairs(zones) do if valid(z) then zlist[#zlist + 1] = z else zones[a] = nil end end
  local meta, container = nil, nil
  for _, m in ipairs(metas) do
    local box = "/Game/Quest_" .. tostring(m.ID) .. "_Container."
    for _, z in ipairs(zlist) do if fullName(z):find(box, 1, true) then meta, container = m, box; break end end
    if meta then break end
  end
  if not meta then world = nil; return end

  local metaAddr = meta:GetAddress()
  local comps = {}
  for _, s in ipairs(FindAllOf("RemnantQuestSubQuest") or {}) do
    local ok, outer = pcall(function() return s:GetOuter() end)
    if ok and valid(outer) and outer:GetAddress() == metaAddr then comps[str(s:GetFName())] = { QuestID = s.QuestID } end
  end
  local mp = { ID = meta.ID, Seed = meta.Seed, Difficulty = meta.Difficulty, RespawnZoneID = meta.RespawnZoneID }
  local rl = str(meta.RespawnLinkNameID); if rl ~= "" and rl ~= "None" then mp.RespawnLinkNameID = rl end

  -- the quests in this world, and their parts with spawn lists (Loot, Simulacrum...): kept, their state is read again later
  local mine = {}
  local qs = {}
  for _, q in ipairs(quests) do
    if fullName(q):find(container, 1, true) then qs[#qs + 1] = { obj = q, cls = clsName(q), parts = {} }; mine[q:GetAddress()] = qs[#qs] end
  end
  for _, e in ipairs(FindAllOf("RemnantQuestEntity") or {}) do
    local ok, outer = pcall(function() return e:GetOuter() end)
    local q = ok and valid(outer) and mine[outer:GetAddress()]
    if q then q.parts[#q.parts + 1] = { obj = e, name = str(e:GetFName()) } end
  end
  world = { meta = meta, mode = clsName(meta):find("^Quest_Campaign") and "campaign" or "adventure", container = container,
            seed = tostring(meta.Seed), props = mp, comps = comps, quests = qs, zones = zlist }
end

-- the notes a quest keeps that tell which way a choice went (public/save-map.js choiceNotes): quest class -> variable names
local NOTES = {
  Quest_Injectable_SecurityDrone_DLC_C = { "IsChallengeComplete", "Flawless" },
  Quest_SideD_FaeCouncil_C = { "CouncilDead", "Council1AccuseCorrectly", "Council2AccuseCorrectly", "Council3AccuseCorrectly" },
}
local function notes(q, names)
  local vc = q.VariableComponent
  if not valid(vc) then return nil end
  local out = {}
  for _, n in ipairs(names) do
    local ok, v = pcall(function() return vc:GetVariableInt(FName(n)) end)
    if not ok or type(v) ~= "number" then ok, v = pcall(function() return vc:GetVariableBool(FName(n)) and 1 or 0 end) end
    if ok and type(v) == "number" then out[n] = v end
  end
  return out
end

-- what's in the world now: each quest's state, and what's been picked up
local function events()
  local out = arr()
  for _, q in ipairs(world.quests) do
    local o = q.obj
    if valid(o) then
      local p = { ID = o.ID }
      local zid = o.ZoneID; if zid and zid > 0 then p.ZoneID = zid end
      local st = ENUM.quest[o.QuestState]; if st and st ~= "EQuestState::None" then p.QuestState = st end
      local comps = {}
      for _, part in ipairs(q.parts) do
        if valid(part.obj) then
          local spawns = arr()
          each(part.obj.Spawns, function(s)
            local se = {}
            pcall(function() se.Type = ENUM.spawn[s.SpawnEntry.Type] end)
            pcall(function() local b = str(s.SpawnEntry.ActorBP); if b ~= "" then se.ActorBP = b end end)
            spawns[#spawns + 1] = { Destroyed = s.Destroyed and true or false, SpawnEntry = se }
          end)
          comps[part.name] = { Spawns = spawns }
        end
      end
      if NOTES[q.cls] then comps.Variables = notes(o, NOTES[q.cls]) end
      out[#out + 1] = { cls = q.cls, props = p, components = comps }
    end
  end
  return out
end

local function zoneJson(z, unknown)
  local label = str(z.Label)
  if label ~= "" and not english[label] then unknown[label] = true end
  local links = arr()
  each(z.ZoneLinks, function(l)
    local ll = str(l.Label)
    if ll ~= "" and not english[ll] then unknown[ll] = true end
    links[#links + 1] = { NameID = str(l.NameID), Type = ENUM.link[l.Type] or "", Label = en(ll), DestinationZone = str(l.DestinationZone), Category = str(l.Category), Used = l.Used and true or false }
  end)
  local o = { ID = z.ID, QuestID = z.QuestID, NameID = str(z.NameID), Label = en(label), LocalLabel = label, ZoneLinks = links }
  local parent = z.ParentZoneID; if parent and parent > 0 then o.ParentZoneID = parent end
  return o
end

-- the area you're in: the one that has your controller among its players; else the one area that's loaded
local function whereAmI(c)
  local addr = c and c:GetAddress()
  local loaded = {}
  for _, z in pairs(zones) do
    if valid(z) then
      local found = false
      each(z.Players, function(p) if addr and valid(p) and p:GetAddress() == addr then found = true end end)
      if found then return z end
      local ok, init = pcall(function() return z.ZoneLevelInitialized end)
      if ok and init then loaded[#loaded + 1] = z end
    end
  end
  if #loaded == 1 then return loaded[1] end
  return nil
end

-- ---------------------------------------------------------------- every second
local written, lastRead, lastBuild, hereId = "", -1000, -1000, nil
local function tick()
  local c = localController()
  if not c then return end
  local now = os.clock()
  local z = whereAmI(c)
  local zid = z and z.ID or nil
  -- look the world up again (the costly part): a little after areas appeared (a loading screen), or when you change area
  local moved = zid ~= hereId
  if (dirty > lastRead and now - dirty > 3) or moved or (not world and now - lastRead > 10) then
    lastRead = now
    readWorld()
  end
  hereId = zid
  if not world then return end
  if not moved and now - lastBuild < 5 then return end -- what's in it: every 5 seconds, and right away when you move
  lastBuild = now
  local here = nil
  if z then
    if fullName(z):find(world.container, 1, true) then here = z.ID; remember(world.seed, z.ID) else here = "town" end
  end
  local unknown, zs, been = {}, arr(), arr()
  local mine = visited[world.seed] or {}
  for _, x in ipairs(world.zones) do
    if valid(x) and fullName(x):find(world.container, 1, true) then
      local o = zoneJson(x, unknown)
      zs[#zs + 1] = o
      local used = false
      for _, l in ipairs(o.ZoneLinks) do if l.Used then used = true end end
      if mine[o.ID] or used then been[#been + 1] = o.ID end
    end
  end
  if next(unknown) then
    translate(unknown)
    for _, o in ipairs(zs) do o.Label = en(o.LocalLabel); for _, l in ipairs(o.ZoneLinks) do l.Label = en(l.Label) end end
  end
  local out = json({ v = 1, started = STARTED, host = isHost(c), mode = world.mode, here = here,
    meta = { props = world.props, components = world.comps }, zones = zs, events = events(), been = been })
  if out ~= written then
    local f = io.open(OUT, "wb")
    if f then f:write(out); f:close(); written = out end
  end
end

LoopAsync(1000, function()
  ExecuteInGameThread(function()
    local ok, err = pcall(tick)
    if not ok then log("error: " .. tostring(err)) end
  end)
  return false -- keep going
end)
log("started, writing " .. OUT)
