// Reads Remnant 2's memory from outside (read only) to find what the RunCompassLive mod would tell: the world you're in,
// also as a co-op guest, and the area you're in. For when the mod isn't running yet (it needs a restart of the game).
// Offsets come from a UE4SS object dump of this game (UE 5.2, Remnant 2 of December 2026); see reader/live-reader.ps1.
using System;
using System.Collections.Generic;
using System.Diagnostics;
using System.Runtime.InteropServices;
using System.Text;

public class RemnantMemory {
  [DllImport("kernel32.dll")] static extern IntPtr OpenProcess(int access, bool inherit, int pid);
  [DllImport("kernel32.dll")] static extern bool ReadProcessMemory(IntPtr h, IntPtr addr, byte[] buf, IntPtr size, out IntPtr read);
  [DllImport("kernel32.dll")] static extern bool CloseHandle(IntPtr h);

  IntPtr h; public long Base, Size; public int Pid;
  public RemnantMemory(Process p) {
    Pid = p.Id; h = OpenProcess(0x0010 | 0x0400, false, p.Id); // PROCESS_VM_READ | PROCESS_QUERY_INFORMATION
    if (h == IntPtr.Zero) throw new Exception("can't open the game process");
    Base = p.MainModule.BaseAddress.ToInt64(); Size = p.MainModule.ModuleMemorySize;
  }
  public void Close() { CloseHandle(h); }

  public byte[] Read(long a, int n) { if (a <= 0 || n <= 0) return null; var b = new byte[n]; IntPtr r; return ReadProcessMemory(h, (IntPtr)a, b, (IntPtr)n, out r) ? b : null; }
  public long Q(long a) { var b = Read(a, 8); return b == null ? 0 : BitConverter.ToInt64(b, 0); }
  public int I(long a) { var b = Read(a, 4); return b == null ? 0 : BitConverter.ToInt32(b, 0); }
  public int B(long a) { var b = Read(a, 1); return b == null ? 0 : b[0]; }
  static bool Ptr(long v) { return v > 0x10000 && v < 0x7FFFFFFFFFFF; }
  /** A piece of the game's module; what can't be read in it stays 0, a page at a time. */
  byte[] Module(long off, int n) {
    var b = Read(Base + off, n); if (b != null) return b;
    b = new byte[n]; for (int i = 0; i < n; i += 0x1000) { var p = Read(Base + off + i, Math.Min(0x1000, n - i)); if (p != null) Buffer.BlockCopy(p, 0, b, i, p.Length); }
    return b;
  }

  // ---------------------------------------------------------------- names (FNamePool)
  long[] blocks = null; long pool = 0;
  /** The pool's blocks. The game adds blocks as it loads (areas, enemies), so this is read again when a name is in one we don't have. */
  void Blocks() { var list = new List<long>(); for (int k = 0; k < 8192; k++) { long bk = Q(pool + k * 8L); if (!Ptr(bk)) break; list.Add(bk); } blocks = list.ToArray(); }
  /** Finds the name pool: the module holds an array of pointers to blocks, and block 0 starts with "None", "ByteProperty". */
  public bool FindNames() {
    const int chunk = 4 << 20;
    for (long off = 0; off < Size; off += chunk) {
      var buf = Module(off, (int)Math.Min(chunk, Size - off));
      for (int i = 0; i + 16 <= buf.Length; i += 8) {
        long v = BitConverter.ToInt64(buf, i);
        if (!Ptr(v) || (v & 0xF) != 0 || (v >= Base && v < Base + Size)) continue;
        var e = Read(v, 24);
        if (e == null || e[2] != 'N' || e[3] != 'o' || e[4] != 'n' || e[5] != 'e') continue;
        if (Encoding.ASCII.GetString(e, 8, 12) != "ByteProperty") continue;
        pool = Base + off + i; Blocks();
        return true;
      }
    }
    return false;
  }
  Dictionary<int, string> names = new Dictionary<int, string>();
  public string Name(int index, int number) {
    string s;
    if (!names.TryGetValue(index, out s)) {
      s = "";
      int blk = (int)((uint)index >> 16), ofs = (index & 0xFFFF) * 2;
      if (pool != 0 && blk < 8192 && blk >= blocks.Length) Blocks();
      if (blocks != null && blk < blocks.Length) {
        var hd = Read(blocks[blk] + ofs, 2);
        if (hd != null) {
          int header = BitConverter.ToUInt16(hd, 0), len = header >> 6; bool wide = (header & 1) != 0;
          if (len > 0 && len < 1024) { var raw = Read(blocks[blk] + ofs + 2, wide ? len * 2 : len); if (raw != null) s = wide ? Encoding.Unicode.GetString(raw) : Encoding.ASCII.GetString(raw); }
        }
      }
      if (s != "") names[index] = s; // nothing there: maybe not yet
    }
    return number > 0 ? s + "_" + (number - 1) : s;
  }
  public string FName(long a) { var b = Read(a, 8); return b == null ? "" : Name(BitConverter.ToInt32(b, 0), BitConverter.ToInt32(b, 4)); }

  /** FString (TArray of UTF-16 with the 0 at the end). */
  public string FString(long a) {
    long p = Q(a); int n = I(a + 8);
    if (!Ptr(p) || n <= 0 || n > 2048) return "";
    var b = Read(p, n * 2); return b == null ? "" : Encoding.Unicode.GetString(b, 0, (n - 1) * 2);
  }
  /** FText -> { English source, shown text }. The text's data keeps the source inline (+0x30) and points to what's shown (+0x40). */
  public string[] FText(long a) {
    long td = Q(a);
    if (!Ptr(td)) return new[] { "", "" };
    string src = FString(td + 0x30), shown = "";
    long sp = Q(td + 0x40); if (Ptr(sp)) shown = FString(sp);
    if (src == "") src = shown; if (shown == "") shown = src;
    return new[] { src, shown };
  }

  // ---------------------------------------------------------------- the game's texts, in the language it's showing
  /** Every text the game has in its current language, by the hash of its English source (FCrc::StrCrc32, see TextHash).
      FTextLocalizationManager's DisplayStringLookupTable: the manager is a static in the module, its table a TSet of 0x40 byte
      elements { FTextId (0x20), TSharedRef<FString> DisplayString (object, controller), uint32 SourceStringHash, hash links }. */
  public Dictionary<uint, string> Texts() {
    long table = 0; int count = 0;
    const int chunk = 4 << 20;
    for (long off = 0; off < Size && table == 0; off += chunk) {
      var buf = Module(off, (int)Math.Min(chunk, Size - off));
      for (int i = 0; i + 16 <= buf.Length; i += 8) {
        long p = BitConverter.ToInt64(buf, i); int num = BitConverter.ToInt32(buf, i + 8), max = BitConverter.ToInt32(buf, i + 12);
        if (num < 5000 || num > 4000000 || max < num || !Ptr(p) || (p & 0xF) != 0 || (p >= Base && p < Base + Size)) continue;
        int good = 0;
        var e = Read(p, 0x40 * 16); if (e == null) continue;
        for (int k = 0; k < 16; k++) { long obj = BitConverter.ToInt64(e, k * 0x40 + 0x20), ctl = BitConverter.ToInt64(e, k * 0x40 + 0x28); if (Ptr(obj) && obj == ctl + 0x10) good++; }
        if (good >= 12) { table = p; count = num; break; }
      }
    }
    var outd = new Dictionary<uint, string>();
    if (table == 0) return outd;
    const int per = 8192;
    for (int start = 0; start < count; start += per) {
      int n = Math.Min(per, count - start);
      var e = Read(table + start * 0x40L, n * 0x40); if (e == null) continue;
      for (int k = 0; k < n; k++) {
        long obj = BitConverter.ToInt64(e, k * 0x40 + 0x20), ctl = BitConverter.ToInt64(e, k * 0x40 + 0x28);
        if (!Ptr(obj) || obj != ctl + 0x10) continue; // a free slot
        uint hash = BitConverter.ToUInt32(e, k * 0x40 + 0x30);
        if (hash == 0 || outd.ContainsKey(hash)) continue;
        string s = FString(obj); if (s != "") outd[hash] = s;
      }
    }
    return outd;
  }
  /** {"culture":..,"texts":{"<hash, hex>":"text"}}: what ui/words.js looks names up in. */
  public static string TextsJson(Dictionary<uint, string> texts, string culture) {
    var sb = new StringBuilder("{\"culture\":").Append(Js(culture)).Append(",\"texts\":{"); bool first = true;
    foreach (var kv in texts) { sb.Append(first ? "" : ",").Append('"').Append(kv.Key.ToString("X")).Append("\":").Append(Js(kv.Value)); first = false; }
    return sb.Append("}}").ToString();
  }
  static string Js(string s) {
    var sb = new StringBuilder("\"");
    foreach (char c in s) { if (c == '"') sb.Append("\\\""); else if (c == '\\') sb.Append("\\\\"); else if (c < 0x20) sb.Append("\\u" + ((int)c).ToString("x4")); else sb.Append(c); }
    return sb.Append('"').ToString();
  }  /** FCrc::StrCrc32: CRC-32 over each character as 4 bytes. What the table above is keyed by. */
  public static uint TextHash(string s) {
    uint c = 0xFFFFFFFF;
    for (int i = 0; i < s.Length; i++) {
      uint x = char.IsSurrogatePair(s, i) ? (uint)char.ConvertToUtf32(s, i++) : s[i];
      for (int k = 0; k < 4; k++) { c = (c >> 8) ^ Crc[(c ^ x) & 0xFF]; x >>= 8; }
    }
    return ~c;
  }
  static readonly uint[] Crc = MakeCrc();
  static uint[] MakeCrc() { var t = new uint[256]; for (uint n = 0; n < 256; n++) { uint c = n; for (int k = 0; k < 8; k++) c = (c & 1) != 0 ? 0xEDB88320 ^ (c >> 1) : c >> 1; t[n] = c; } return t; }

  // ---------------------------------------------------------------- objects (GUObjectArray)
  public struct Obj { public long Addr, Class, Outer; public int NameIndex, NameNumber; }
  /** Every object: its class, name and outer. UObject: ClassPrivate +0x10, NamePrivate +0x18, OuterPrivate +0x20. */
  public List<Obj> Objects(long guobjectarray) {
    var outl = new List<Obj>();
    long chunks = Q(guobjectarray + 0x10); int num = I(guobjectarray + 0x24), nchunks = I(guobjectarray + 0x2C);
    const int perChunk = 64 * 1024, item = 0x18;
    for (int c = 0; c < nchunks; c++) {
      long cp = Q(chunks + c * 8L); if (!Ptr(cp)) continue;
      int count = Math.Min(perChunk, num - c * perChunk); if (count <= 0) break;
      var items = Read(cp, count * item); if (items == null) continue;
      for (int i = 0; i < count; i++) {
        long o = BitConverter.ToInt64(items, i * item); if (!Ptr(o)) continue;
        var hd = Read(o + 0x10, 0x18); if (hd == null) continue;
        outl.Add(new Obj { Addr = o, Class = BitConverter.ToInt64(hd, 0), NameIndex = BitConverter.ToInt32(hd, 8), NameNumber = BitConverter.ToInt32(hd, 12), Outer = BitConverter.ToInt64(hd, 16) });
      }
    }
    return outl;
  }
  /** Is this the game's list of objects? Its counts fit together, and the first object is the package /Script/CoreUObject. */
  public bool IsObjects(long a) { var b = Read(a, 0x30); return b != null && Counts(b, 0) && First(BitConverter.ToInt64(b, 0x10)); }
  // FUObjectArray: chunks +0x10, MaxElements +0x20, NumElements +0x24, MaxChunks +0x28, NumChunks +0x2C; 64k objects a chunk
  static bool Counts(byte[] b, int i) {
    int max = BitConverter.ToInt32(b, i + 0x20), num = BitConverter.ToInt32(b, i + 0x24), mc = BitConverter.ToInt32(b, i + 0x28), nc = BitConverter.ToInt32(b, i + 0x2C);
    return num > 0 && num <= max && max <= 1 << 26 && mc > 0 && nc >= (num + 0xFFFF) >> 16 && nc <= mc && Math.Abs(mc - (max >> 16)) <= 1 && Ptr(BitConverter.ToInt64(b, i + 0x10));
  }
  bool First(long chunks) { long c = Q(chunks), o = Ptr(c) ? Q(c) : 0; return Ptr(o) && ObjName(o) == "/Script/CoreUObject"; }
  /** Finds the list of objects in the module by its shape, so nothing else has to say where it is. After FindNames(). 0 when it isn't there (yet). */
  public long FindObjects() {
    const int chunk = 4 << 20;
    for (long off = 0; off < Size; off += chunk) {
      var buf = Module(off, (int)Math.Min(chunk + 0x30, Size - off)); // a bit over, for one across the edge
      for (int i = 0; i + 0x30 <= buf.Length; i += 8) if (Counts(buf, i) && First(BitConverter.ToInt64(buf, i + 0x10))) return Base + off + i;
    }
    return 0;
  }
  public string ObjName(long o) { return FName(o + 0x18); }
  /** The class and all it's built on (UStruct::SuperStruct +0x40), by name. */
  public List<string> ClassChain(long cls) {
    var l = new List<string>();
    for (int n = 0; Ptr(cls) && n < 32; n++) { l.Add(ObjName(cls)); cls = Q(cls + 0x40); }
    return l;
  }
  /** The package an object is in: the outermost outer's name, e.g. /Game/Quest_98_Container. */
  public string Package(long o) {
    long top = o;
    for (int n = 0; n < 16; n++) { long up = Q(top + 0x20); if (!Ptr(up)) break; top = up; }
    return ObjName(top);
  }
}

/** The world you are in: its areas, ways, quests and what you carry (src/guide.js reads it). */
public class LiveReader {
  readonly RemnantMemory m; readonly long guo;
  public LiveReader(RemnantMemory mem, long guobjectarray) { m = mem; guo = guobjectarray; }

  // offsets, from the UE4SS object dump (DumpOffsetsAndSizes): what's used when the game doesn't say (see BY_NAME)
  int Z_ID = 0x2D0, Z_PARENT = 0x2E8, Z_QUEST = 0x2EC, Z_NAMEID = 0x2F0, Z_LABEL = 0x2F8, Z_LINKS = 0x468, Z_PLAYERS = 0x4C0;
  int L_SIZE = 144, L_NAMEID = 0xC, L_CATEGORY = 0x1C, L_LABEL = 0x28, L_TYPE = 0x70, L_USED = 0x75, L_DEST = 0x7C;
  int Q_ID = 0x330, Q_SEED = 0x338, Q_STATE = 0x33C, Q_DIFF = 0x444, Q_ZONE = 0x454, Q_RESPZONE = 0x4F0, Q_RESPLINK = 0x4F4;
  int INV_ITEMS = 0x1D8, I_SIZE = 40, I_BP = 0x8, I_HIDDEN = 0x12, I_INST = 0x18, I_SLOT = 0x14, INST_QTY = 0x2C, INST_LEVEL = 0x28;
  int T_LIST = 0x170, T_POINTS = 0xD4, T_SIZE = 0x50, T_BP = 0x38, T_LEVEL = 0x28, T_MODS = 0x8, TM_SIZE = 2, TM_LEVEL = 1;
  int PR_SEGMENTS = 0x58, PR_ROLL = 0x6C, PR_XP = 0x84, PS_SIZE = 0x28, PS_ROW = 0, PS_LEVEL = 8;
  static bool Ptr(long v) { return v > 0x10000 && v < 0x7FFFFFFFFFFF; }
  int Q_GOALS = 0x350, G_LABEL = 0xA0, G_TEXT = 0xB8, G_HIDDEN = 0xD4, G_STATE = 0xD6;
  int SUB_QUESTID = 0x358, E_SPAWNS = 0x3F8, S_SIZE = 168, S_TYPE = 0x0, S_BP_PKG = 0x10, S_BP_ASSET = 0x18, S_DESTROYED = 0x90;
  static readonly string[] LINK = { "EZoneLinkType::Link", "EZoneLinkType::Checkpoint", "EZoneLinkType::Waypoint" };
  static readonly string[] STATE = { "EQuestState::None", "EQuestState::Active", "EQuestState::Complete" };
  static readonly string[] SPAWN = { "ESpawnType::All", "ESpawnType::Actor", "ESpawnType::Item", "ESpawnType::Character" };

  class Q { public long A, Cls; public string Name, Pkg; public bool Chest; }
  List<Q> zones = new List<Q>(), quests = new List<Q>(), subs = new List<Q>(), parts = new List<Q>(); List<long> invs = new List<long>(); List<Q> icons = new List<Q>(), acts = new List<Q>(), pawns = new List<Q>(), cubes = new List<Q>(), flights = new List<Q>(), loot = new List<Q>(); long gameInstance, minimap, manager; List<long> pieces = new List<long>(); int objects; int hereZone = -1; bool inTown; List<Q> people = new List<Q>();
  Dictionary<long, List<string>> chains = new Dictionary<long, List<string>>();
  public DateTime Scanned = DateTime.MinValue;
  string world = ""; // the world you're in (its seed): trails are kept per world

  List<string> Chain(long cls) { List<string> c; if (!chains.TryGetValue(cls, out c)) { c = m.ClassChain(cls); chains[cls] = c; } return c; }
  /* The game knows where each of its properties is, by name (Field()). Asking it keeps the reader working when an update moves
     them; a struct's size is there too (UStruct::PropertiesSize +0x58, MinAlignment +0x5C). */
  static readonly string[] BY_NAME = {
    "Z_ID ZoneActor.ID", "Z_PARENT ZoneActor.ParentZoneID", "Z_QUEST ZoneActor.QuestID", "Z_NAMEID ZoneActor.NameID", "Z_LABEL ZoneActor.Label", "Z_LINKS ZoneActor.ZoneLinks", "Z_PLAYERS ZoneActor.Players",
    "L_SIZE ZoneLinkInfo", "L_NAMEID ZoneLinkInfo.NameID", "L_CATEGORY ZoneLinkInfo.Category", "L_LABEL ZoneLinkInfo.Label", "L_TYPE ZoneLinkInfo.Type", "L_USED ZoneLinkInfo.Used", "L_DEST ZoneLinkInfo.DestinationZone",
    "Q_ID RemnantQuest.ID", "Q_SEED RemnantQuest.Seed", "Q_STATE RemnantQuest.QuestState", "Q_DIFF RemnantQuest.Difficulty", "Q_ZONE RemnantQuest.ZoneID", "Q_RESPZONE RemnantQuest.RespawnZoneID", "Q_RESPLINK RemnantQuest.RespawnLinkNameID",
    "INV_ITEMS InventoryComponent.Items", "I_SIZE InventoryItem", "I_BP InventoryItem.ItemBP", "I_HIDDEN InventoryItem.Hidden", "I_INST InventoryItem.InstanceData", "INST_QTY ItemInstanceData.Quantity", "I_SLOT InventoryItem.EquipmentSlotIndex", "INST_LEVEL ItemInstanceData.Level",
    "T_LIST TraitsComponent.Traits", "T_POINTS TraitsComponent.TraitPoints", "T_SIZE TraitInfo", "T_BP TraitInfo.TraitBP", "T_LEVEL TraitInfo.Level", "T_MODS TraitInfo.LevelMods", "TM_SIZE TraitModLevel", "TM_LEVEL TraitModLevel.Level",
    "PR_SEGMENTS PrismStoneInstanceData.CurrentSegments", "PR_ROLL PrismStoneInstanceData.PendingRoll", "PR_XP PrismStoneInstanceData.PendingExperience", "PS_SIZE PrismSegment", "PS_ROW PrismSegment.RowName", "PS_LEVEL PrismSegment.Level",
    "Q_GOALS Quest.QuestObjectives", "G_LABEL QuestObjective.Label", "G_TEXT QuestObjective.Description", "G_HIDDEN QuestObjective.Hidden", "G_STATE QuestObjective.State",
    "SUB_QUESTID RemnantQuestSubQuest.QuestID", "E_SPAWNS RemnantQuestEntity.Spawns", "S_SIZE RemnantQuestEntityInfo", "S_DESTROYED RemnantQuestEntityInfo.Destroyed",
    "A_ROOT Actor.RootComponent", "GI_PLAYERS GameInstance.LocalPlayers", "LP_PC Player.PlayerController", "PC_PAWN PlayerController.AcknowledgedPawn", "PC_CAMERA PlayerController.PlayerCameraManager", "PC_HUD PlayerController.MyHUD", "HUD_STACK UIHud.UIActorStack", "CAM_CACHE PlayerCameraManager.CameraCachePrivate",
    "UA_WIDGET UIActor.WidgetInstance", "W_VISIBLE Widget.Visibility", "W_TIP Widget.ToolTipWidget", "W_TREE UserWidget.WidgetTree", "WT_ROOT WidgetTree.RootWidget", "PW_SLOTS PanelWidget.Slots", "PS_CONTENT PanelSlot.Content", "SW_ACTIVE WidgetSwitcher.ActiveWidgetIndex", "I_ID InventoryItem.ID", "DO_ATTRIBUTES DialogOption.Attributes", "EA_SIZE EventTreeAttrib", "EA_VALUE EventTreeAttrib.Value",
    "MM_CAMERA ExplorableMinimapManager.CameraSceneComponent", "CAP_FOV SceneCaptureComponent2D.FOVAngle", "CAP_TARGET SceneCaptureComponent2D.TextureTarget", "RT_X TextureRenderTarget2D.SizeX",
    "MM_MODEL ExplorableMinimapManager.ExplorableMinimapModel", "MODEL_SCENE ExplorableMinimapModel.MinimapScene", "SC_CHILDREN SceneComponent.AttachChildren", "SM_MESH StaticMeshComponent.StaticMesh",
    "CH_INVENTORY CharacterGunfire.CachedInventory", "CH_MANAGER CharacterGunfire.CharacterManager", "MGR_CHARS CharacterManager.Characters", "CH_FACTION CharacterGunfire.Faction", "CH_HEALTH CharacterGunfire.HealthNormalized", "CH_TARGET CharacterGunfire.Target", "CH_HITLOG CharacterGunfire.HitLogComp",
    "HL_LIST HitLogComponent.HitLocations", "HL_SIZE HitLocationInfo", "HL_WEAK HitLocationInfo.bIsWeakSpot", "HL_GONE HitLocationInfo.Destroyed",
  };
  static readonly HashSet<string> OWNERS = new HashSet<string>(Array.ConvertAll(BY_NAME, x => x.Split(' ')[1].Split('.')[0]));
  bool resolved = false; int byName = 0; string moved = "";
  void Resolve(Dictionary<string, long> owners) {
    byName = 0; moved = "";
    foreach (var e in BY_NAME) {
      var p = e.Split(' ', '.'); long cls; if (!owners.TryGetValue(p[1], out cls)) continue;
      int v; if (p.Length == 3) v = Field(cls, p[2])[0]; else { int al = Math.Max(1, m.I(cls + 0x5C)); v = al > 16 ? -1 : (m.I(cls + 0x58) + al - 1) / al * al; if (v == 0) v = -1; }
      if (v < 0 || v > 0x8000) continue;
      var f = typeof(LiveReader).GetField(p[0], System.Reflection.BindingFlags.NonPublic | System.Reflection.BindingFlags.Instance);
      byName++; int was = (int)f.GetValue(this); if (was == v) continue;
      moved += " " + p[0] + ":" + was.ToString("X") + ">" + v.ToString("X"); f.SetValue(this, v);
    }
    resolved = byName > 0;
  }

  /** Looks through every object for areas, quests and their parts. About a second. */
  public void Scan() {
    var z = new List<Q>(); var q = new List<Q>(); var s = new List<Q>(); var p = new List<Q>(); var inv = new List<long>(); var ic = new List<Q>(); var ac = new List<Q>(); var pw = new List<Q>(); var cu = new List<Q>(); var fl = new List<Q>(); var lo = new List<Q>(); long gi = 0, mgr = 0, cm = 0; var pc = new List<long>(); var pe = new List<Q>(); var own = new Dictionary<string, long>();
    int total = 0;
    chains.Clear(); fields.Clear(); itemNames.Clear(); // an area's classes go with it, and another can take their place in memory
    foreach (var o in m.Objects(guo)) {
      var ch = Chain(o.Class); if (ch.Count == 0) continue;
      string c = ch[0]; total++;
      if (c == "Class" || c == "ScriptStruct") { if (!resolved) { string on = m.Name(o.NameIndex, o.NameNumber); if (OWNERS.Contains(on)) own[on] = o.Addr; } continue; }
      if (c == "ZoneActor") z.Add(new Q { A = o.Addr, Cls = o.Class, Name = c, Pkg = m.Package(o.Addr) });
      else if (c == "RemnantPlayerInventoryComponent") inv.Add(o.Addr);
      else if (c.StartsWith("MiniMap_Icon_")) { string pk = m.Package(o.Addr); if (pk.StartsWith("/Game/Zone_")) ic.Add(new Q { A = o.Addr, Cls = o.Class, Name = c.Substring(13, c.Length - 15), Pkg = pk }); }
      else if ((c == GLIDER || c == CURRENT) && !m.Name(o.NameIndex, o.NameNumber).StartsWith("Default__")) { string pk = m.Package(o.Addr); if (pk.StartsWith("/Game/Zone_")) fl.Add(new Q { A = o.Addr, Cls = o.Class, Name = c, Pkg = pk }); }
      else if ((ch.Contains("BP_TriggerActor_C") || ch.Contains("LootContainer")) && !m.Name(o.NameIndex, o.NameNumber).StartsWith("Default__")) { string pk = m.Package(o.Addr); if (pk.StartsWith("/Game/Zone_")) ac.Add(new Q { A = o.Addr, Cls = o.Class, Name = c.EndsWith("_C") ? c.Substring(0, c.Length - 2) : c, Pkg = pk, Chest = ch.Contains("Interactive_LootContainer_Base_C") }); }
      else if (ch.Contains("Item") && ch.Contains("Actor") && !m.Name(o.NameIndex, o.NameNumber).StartsWith("Default__")) { string pk = m.Package(o.Addr); if (pk.StartsWith("/Game/Zone_")) lo.Add(new Q { A = o.Addr, Cls = o.Class, Name = c.EndsWith("_C") ? c.Substring(0, c.Length - 2) : c, Pkg = pk }); } // what lies in an area to be taken
      else if (ch.Contains("Character_Lab_Boss_C") && !c.Contains("Dummy") && !m.Name(o.NameIndex, o.NameNumber).StartsWith("Default__")) cu.Add(new Q { A = o.Addr, Cls = o.Class, Name = c, Pkg = "" }); // the Labyrinth Sentinel's cubes
      else if (ch.Contains("PlayerGunfire") && !m.Name(o.NameIndex, o.NameNumber).StartsWith("Default__")) pw.Add(new Q { A = o.Addr, Cls = o.Class, Name = c, Pkg = "" }); // you and the others in your game
      else if (c.StartsWith("Character_NPC_") && ch.Contains("CharacterGunfire") && !m.Name(o.NameIndex, o.NameNumber).StartsWith("Default__")) pe.Add(new Q { A = o.Addr, Cls = o.Class, Name = c.Substring(14, c.Length - (c.EndsWith("_C") ? 16 : 14)), Pkg = "" }); // who lives in Ward 13
      else if (c == "ExplorableMinimapManager" && !m.Name(o.NameIndex, o.NameNumber).StartsWith("Default__")) mgr = o.Addr;
      else if (c == "CharacterManager" && !m.Name(o.NameIndex, o.NameNumber).StartsWith("Default__")) cm = o.Addr;
      else if (ch.Contains("ExplorableStaticMeshComponent") && !m.Name(o.NameIndex, o.NameNumber).StartsWith("Default__")) pc.Add(o.Addr);
      else if (ch.Contains("GameInstance") && !m.Name(o.NameIndex, o.NameNumber).StartsWith("Default__")) gi = o.Addr;
      else if (c == "RemnantQuestSubQuest") s.Add(new Q { A = o.Addr, Cls = o.Class, Name = m.Name(o.NameIndex, o.NameNumber), Pkg = "" });
      else if (c == "RemnantQuestEntity" || ch.Contains("RemnantQuestEntity")) p.Add(new Q { A = o.Addr, Cls = o.Class, Name = m.Name(o.NameIndex, o.NameNumber), Pkg = "" });
      else if (ch.Contains("RemnantQuest") && !c.StartsWith("Default__")) {
        if (m.Name(o.NameIndex, o.NameNumber).StartsWith("Default__")) continue; // the class's template, not a quest
        q.Add(new Q { A = o.Addr, Cls = o.Class, Name = c, Pkg = m.Package(o.Addr) });
      }
    }
    zones = z; quests = q; subs = s; parts = p; invs = inv; icons = ic; acts = ac; pawns = pw; cubes = cu; flights = fl; loot = lo; gameInstance = gi; minimap = mgr; manager = cm; pieces = pc; people = pe; objects = total; if (!resolved) Resolve(own); Scanned = DateTime.Now;
  }
  /** Still the same objects? (an area unloaded and memory reused: look again) */
  public bool Fresh() {
    if (zones.Count == 0 || (DateTime.Now - Scanned).TotalSeconds > 60) return false;
    foreach (var z in zones) if (m.Q(z.A + 0x10) != z.Cls) return false;
    foreach (var q in quests) if (m.Q(q.A + 0x10) != q.Cls) return false;
    foreach (var i in icons) if (m.Q(i.A + 0x10) != i.Cls) return false; // picked up: its icon went
    return true;
  }

  // ---------------------------------------------------------------- where things are, for the markers
  int A_ROOT = 0x198; const int C_QUAT = 0x240, C_POS = 0x260; // AActor::RootComponent; USceneComponent::ComponentToWorld (rotation, translation)
  int GI_PLAYERS = 0x38, LP_PC = 0x30, PC_PAWN = 0x338, PC_CAMERA = 0x348, PC_HUD = 0x340, HUD_STACK = 0x3E8, CAM_CACHE = 0x22B0; // +0x10 the POV: Location, Rotation (doubles), FOV +0x30
  int MM_CAMERA = 0x40, CAP_FOV = 0x35C, CAP_TARGET = 0x368, RT_X = 0x1E0;
  static string F(double v) { return Math.Round(v, 2).ToString(System.Globalization.CultureInfo.InvariantCulture); }
  static string F4(double v) { return Math.Round(v, 5).ToString(System.Globalization.CultureInfo.InvariantCulture); }
  double[] Ds(long a, int n) { var b = m.Read(a, n * 8); if (b == null) return null; var d = new double[n]; for (int i = 0; i < n; i++) d[i] = BitConverter.ToDouble(b, i * 8); return d; }
  /** Where an actor is in the world, or null. */
  double[] At(long actor) { long rc = m.Q(actor + A_ROOT); return Ptr(rc) ? Ds(rc + C_POS, 3) : null; }
  // what you play on with: the item and ping wheels, and being down
  static readonly string[] PLAYING = { "Dialog_Radial_C", "Dialog_Ping_C", "Dialog_Wounded_C" };
  readonly HashSet<string> screens = new HashSet<string>();
  /** One of the game's own screens is open (menu, map, trader, talk, cutscene, death): its HUD keeps the list, whatever you play with. */
  long topScreen = 0; // the one on top
  bool InMenu(long pc) {
    topScreen = 0;
    long hud = m.Q(pc + PC_HUD), list = Ptr(hud) ? m.Q(hud + HUD_STACK) : 0; int n = Ptr(list) ? Math.Min(m.I(hud + HUD_STACK + 8), 16) : 0; bool open = false;
    for (int i = 0; i < n; i++) {
      long a = m.Q(list + i * 8L); if (!Ptr(a)) continue;
      var ch = Chain(m.Q(a + 0x10)); if (!ch.Contains("UIActor")) continue;
      screens.Add(ch[0]); if (!ch.Exists(c => Array.IndexOf(PLAYING, c) >= 0)) { open = true; topScreen = a; }
    }
    return open;
  }
  // ---------------------------------------------------------------- the game's own screens: which items they show, and where
  int UA_WIDGET = 0x2A0, W_VISIBLE = 0xF4, W_TREE = 0x238, WT_ROOT = 0x30, PW_SLOTS = 0x160, PS_CONTENT = 0x30, SW_ACTIVE = 0x178, I_ID = 0;
  // not among the named properties, measured over the HUD: UWidget's own Slate widget, and in that its geometry on the screen (size, scale, position; floats)
  const int W_SLATE = 0x110, S_GEOMETRY = 0xA8;
  class Shown { public long W, List; public int I, Of; public string Json; public double[] Clip; }
  readonly List<Shown> shown = new List<Shown>(); DateTime walked = DateTime.MinValue; int steps; string screen = "", uiWas = "";
  /** Where a widget is, in the screen's pixels: x, y, width, height. null when it isn't drawn. */
  double[] Rect(long w) {
    long s = m.Q(w + W_SLATE); var b = Ptr(s) ? m.Read(s + S_GEOMETRY, 20) : null; if (b == null) return null;
    var f = new double[5]; for (int i = 0; i < 5; i++) { f[i] = BitConverter.ToSingle(b, i * 4); if (double.IsNaN(f[i]) || Math.Abs(f[i]) > 20000) return null; }
    double x = f[0] * f[2], y = f[1] * f[2]; return x < 4 || y < 4 ? null : new[] { f[3], f[4], x, y };
  }
  int DO_ATTRIBUTES = 0x30, EA_SIZE = 0x28, EA_VALUE = 0x8, W_TIP = 0x70; static readonly string[] ANSWERS = { "Merchant", "Craft", "Upgrade", "Leave", "Currency", "Fight", "Question", "Give" }; // what an answer in a talk leads to: the game picks its sign by it (Widget_DialogueOption)
  static string Bare(string n) { if (n.StartsWith("Default__")) n = n.Substring(9); return n.EndsWith("_C") ? n.Substring(0, n.Length - 2) : n; }
  /** The class an object stands for: itself when it's a class or a class's template, else the one it's made from. */
  string Stands(long o) { if (!Ptr(o)) return ""; string n = m.ObjName(o); if (n.StartsWith("Default__") || Chain(m.Q(o + 0x10)).Exists(c => c == "Class" || c == "BlueprintGeneratedClass")) return Bare(n); return Bare(m.ObjName(m.Q(o + 0x10))); }
  int At(long w, string field) { return Field(m.Q(w + 0x10), field)[0]; }
  /** What a widget is for the guide, or null. */
  string Means(long w, string c) {
    int a, b;
    if (c == "Widget_InventoryItem_C") {
      string cls = ""; if ((a = At(w, "Inventory")) >= 0 && (b = At(w, "ItemId")) >= 0) { // the list's inventory (yours or the trader's) and the number in it
        long inv = m.Q(w + a); int id = m.I(w + b); long list = Ptr(inv) ? m.Q(inv + INV_ITEMS) : 0; int n = Ptr(list) ? m.I(inv + INV_ITEMS + 8) : 0; var bag = n > 0 && n < 4096 ? m.Read(list, n * I_SIZE) : null;
        for (int i = 0; bag != null && i < n; i++) if (BitConverter.ToInt32(bag, i * I_SIZE + I_ID) == id) { long bp = BitConverter.ToInt64(bag, i * I_SIZE + I_BP); if (Ptr(bp)) cls = ItemName(bp); break; }
      }
      if (cls == "" && (a = At(w, "InspectInfo")) >= 0) cls = Stands(m.Q(w + a));
      a = At(w, "Action"); return cls == "" ? null : "\"k\":\"item\",\"c\":" + J(cls) + ",\"do\":" + (a < 0 ? -1 : m.B(w + a));
    }
    if (c == "Widget_Archetype_Skill_Slot_C") { a = At(w, "CachedItemClass"); long bp = a < 0 ? 0 : m.Q(w + a); return Ptr(bp) ? "\"k\":\"skill\",\"c\":" + J(ItemName(bp)) : null; }
    if (c == "Widget_Recipe_C") { a = At(w, "InspectInfo"); b = At(w, "Recipe"); return a < 0 ? null : "\"k\":\"recipe\",\"c\":" + J(Stands(m.Q(w + a))) + ",\"n\":" + J(b < 0 ? "" : Stands(m.Q(w + b + 8))); }
    if (c == "Widget_Trait_C") { a = At(w, "TraitInfo"); long bp = a < 0 ? 0 : m.Q(w + a + T_BP); return Ptr(bp) ? "\"k\":\"trait\",\"c\":" + J(ItemName(bp)) : null; }
    if (c == "Widget_RelicFragmentsScreen_StatChoiceBox_C") { a = At(w, "SegmentRowName"); return a < 0 ? null : "\"k\":\"choice\",\"c\":" + J(m.FName(w + a)); }
    if (c == "Widget_RelicFragmentsScreen_PrismStone_C") return "\"k\":\"prism\",\"c\":\"\"";
    if (c == "Widget_DialogueOption_C") { a = At(w, "DialogueOption"); if (a < 0) return null; string sort = ""; long at = m.Q(w + a + DO_ATTRIBUTES); int n = Ptr(at) ? m.I(w + a + DO_ATTRIBUTES + 8) : 0;
      for (int i = 0; i < n && i < 8; i++) { long td = m.Q(at + (long)i * EA_SIZE + EA_VALUE); for (int o = 0x10; Ptr(td) && sort == "" && o <= 0x60; o += 8) { string v = m.FString(td + o); if (Array.IndexOf(ANSWERS, v) < 0) { long p = m.Q(td + o); v = Ptr(p) ? m.FString(p) : ""; } if (Array.IndexOf(ANSWERS, v) >= 0) sort = v; } } // a text keeps its words in one place or another, by how it was made
      return "\"k\":\"option\",\"c\":" + J(sort); }
    if (c == "Widget_InventoryTab_C" || c == "Widget_TabButton_C" || c == "Widget_InventoryCategoryTab_C") return "\"k\":\"tab\",\"c\":" + J(m.ObjName(w));
    return null;
  }
  /** The adventures to choose from: each is a tall card with its title, known by the title's English source, whatever the language. */
  static readonly string[] ROLLS = { "Losomn", "Yaesha", "N'Erud", "The Awakened King", "The Forgotten Kingdom", "The Dark Horizon" }; long card;
  /** Down a screen's widgets, only the ones that are showing. clip: the list it scrolls in. */
  void Walk(long w, int deep, double[] clip, long list = 0, int i = 0, int of = 0) {
    if (!Ptr(w) || deep > 60 || ++steps > 12000) return;
    int v = m.B(w + W_VISIBLE); if (v == 1 || v == 2) return; // collapsed, hidden
    var ch = Chain(m.Q(w + 0x10)); if (ch.Count == 0) return;
    string means = Means(w, ch[0]); if (means != null) { shown.Add(new Shown { W = w, Json = means, Clip = clip, List = list, I = i, Of = of }); if (ch[0] != "Widget_RelicFragmentsScreen_PrismStone_C") return; }
    if (screen == "Dialog_WorldMenu_C" && card != 0 && ch.Contains("TextBlock")) { int a = At(w, "Text"); string world = a < 0 ? "" : m.FText(w + a)[0]; int k = Array.FindIndex(ROLLS, x => x.Equals(world, StringComparison.OrdinalIgnoreCase)); if (k >= 0) shown.Add(new Shown { W = card, Json = "\"k\":\"world\",\"c\":" + J(ROLLS[k]), Clip = clip }); return; }
    if (ch.Contains("UserWidget")) { long t = m.Q(w + W_TREE), outer = card; if (screen == "Dialog_WorldMenu_C") { var r = Rect(w); if (r != null && r[3] > 1.4 * r[2] && r[2] > 100) card = w; } if (Ptr(t)) Walk(m.Q(t + WT_ROOT), deep + 1, clip); card = outer; }
    if (!ch.Contains("PanelWidget")) return;
    if (ch[0] == "ScrollBox") clip = Rect(w) ?? clip;
    long slots = m.Q(w + PW_SLOTS); int n = Ptr(slots) ? m.I(w + PW_SLOTS + 8) : 0, only = ch.Contains("WidgetSwitcher") ? m.I(w + SW_ACTIVE) : -1; if (n > 2000) return;
    bool wrap = ch[0] == "WrapBox"; for (int j = 0; j < n; j++) { if (only >= 0 && j != only) continue; long s = m.Q(slots + j * 8L); if (Ptr(s)) Walk(m.Q(s + PS_CONTENT), deep + 1, clip, wrap ? w : 0, j, n); }
  }
  /** Where it is now. What's scrolled out of a list isn't drawn and keeps its old place, or none: its place in the list says where it would be. */
  double[] Place(Shown x) {
    var r = Rect(x.W); if (x.List == 0 || x.Of < 2) return r;
    var box = Rect(x.List); if (box == null) return r;
    double[] one = r; for (int i = 0; one == null && i < shown.Count; i++) if (shown[i].List == x.List) one = Rect(shown[i].W); if (one == null) return null;
    int cols = Math.Max(1, (int)((box[2] + 2) / one[2])), rows = (x.Of + cols - 1) / cols; double w = one[2] + (cols > 1 ? Math.Max(0, box[2] - cols * one[2]) / cols : 0), h = box[3] / rows; if (h < one[3] * 0.9) return r;
    double px = box[0] + x.I % cols * w, py = box[1] + x.I / cols * h; return r != null && Math.Abs(r[0] - px) < w / 2 && Math.Abs(r[1] - py) < h / 2 ? r : new[] { px, py, one[2], one[3] };
  }
  /** What the open screen of the game shows, when it changed: {"t":"ui","s":screen,"at":[{"k","c","r":[x,y,w,h],"in":the list it scrolls in}]}. null: as it was. */
  public string Screen() {
    long top = topScreen; if (!Ptr(top)) { shown.Clear(); screen = ""; }
    else if ((DateTime.Now - walked).TotalMilliseconds > 350) { walked = DateTime.Now; shown.Clear(); steps = 0; screen = Chain(m.Q(top + 0x10))[0]; Walk(m.Q(top + UA_WIDGET), 0, null); }
    var sb = new StringBuilder("{\"t\":\"ui\",\"s\":").Append(J(screen)).Append(",\"at\":["); bool first = true;
    foreach (var x in shown) {
      var r = Place(x); if (r == null) continue;
      sb.Append(first ? "{" : ",{").Append(x.Json).Append(",\"r\":[").Append(F(r[0])).Append(',').Append(F(r[1])).Append(',').Append(F(r[2])).Append(',').Append(F(r[3])).Append(']');
      if (x.Clip != null) sb.Append(",\"in\":[").Append(F(x.Clip[0])).Append(',').Append(F(x.Clip[1])).Append(',').Append(F(x.Clip[2])).Append(',').Append(F(x.Clip[3])).Append(']');
      sb.Append('}'); first = false;
    }
    sb.Append(']'); // the card the game opens over the item the mouse is on: nothing is marked on top of it
    foreach (var x in shown) { int a = At(x.W, "Hovered"); if (a < 0 || m.B(x.W + a) == 0) continue; long t = m.Q(x.W + W_TIP); var r = Ptr(t) ? Rect(t) : null; if (r != null) sb.Append(",\"tip\":[").Append(F(r[0])).Append(',').Append(F(r[1])).Append(',').Append(F(r[2])).Append(',').Append(F(r[3])).Append(']'); break; }
    string s = sb.Append("}").ToString(); if (s == uiWas) return null; uiWas = s; return s;
  }
  volatile bool menu = false;
  /** One look at the player: whether a screen of the game's is open, and the line of Nav. */
  public string Frame() {
    long lp = Ptr(gameInstance) ? m.Q(m.Q(gameInstance + GI_PLAYERS)) : 0, pc = Ptr(lp) ? m.Q(lp + LP_PC) : 0; if (!Ptr(pc)) return null;
    menu = InMenu(pc); return Nav();
  }
  [DllImport("winmm.dll")] static extern uint timeBeginPeriod(uint ms);
  /** The camera's line on standard output, in a thread of its own: reading the world takes the other one long enough to see the marks stop.
      At most every `ms`, when something moved; four times a second when nothing does, so it's known the game is there. */
  public void Stream(int ms) {
    var t = new System.Threading.Thread(() => {
      timeBeginPeriod(1); string last = null; var since = Stopwatch.StartNew(); // or a short sleep takes 16 ms
      while (true) { try { string s = Nav(); if (s != null && (s != last || since.ElapsedMilliseconds > 250)) { last = s; since.Restart(); Console.Out.WriteLine(s); Console.Out.Flush(); } } catch (System.IO.IOException) { return; } catch (Exception) { /* memory moved under us: the next one */ } System.Threading.Thread.Sleep(ms); }
    });
    t.IsBackground = true; t.Priority = System.Threading.ThreadPriority.AboveNormal; t.Start();
  }
  /** You, the game's camera, and the camera that films the minimap. null when there's no player. It only reads: any thread can ask. */
  string Nav() {
    if (!Ptr(gameInstance)) return null;
    long lp = m.Q(m.Q(gameInstance + GI_PLAYERS)), pc = Ptr(lp) ? m.Q(lp + LP_PC) : 0;
    if (!Ptr(pc)) return null;
    long pawn = m.Q(pc + PC_PAWN), cam = m.Q(pc + PC_CAMERA);
    var me = Ptr(pawn) ? At(pawn) : null; var pov = Ptr(cam) ? Ds(cam + CAM_CACHE + 0x10, 6) : null;
    if (me == null || pov == null) return null;
    var b = m.Read(cam + CAM_CACHE + 0x40, 4); float fov = b == null ? 90 : BitConverter.ToSingle(b, 0);
    var sb = new StringBuilder("{\"t\":\"nav\",\"me\":[");
    sb.Append(F(me[0])).Append(',').Append(F(me[1])).Append(',').Append(F(me[2])).Append("],\"cam\":[");
    for (int i = 0; i < 6; i++) sb.Append(F(pov[i])).Append(',');
    sb.Append(F(fov)).Append("],\"menu\":").Append(menu ? 1 : 0);
    long cap = Ptr(minimap) ? m.Q(minimap + MM_CAMERA) : 0;
    if (Ptr(cap)) {
      var q = Ds(cap + C_QUAT, 4); var t = Ds(cap + C_POS, 3); var fb = m.Read(cap + CAP_FOV, 4); long rt = m.Q(cap + CAP_TARGET);
      if (q != null && t != null && fb != null) {
        sb.Append(",\"mm\":[").Append(F4(q[0])).Append(',').Append(F4(q[1])).Append(',').Append(F4(q[2])).Append(',').Append(F4(q[3])).Append(',')
          .Append(F4(t[0])).Append(',').Append(F4(t[1])).Append(',').Append(F4(t[2])).Append(',').Append(F(BitConverter.ToSingle(fb, 0)));
        if (Ptr(rt)) sb.Append(',').Append(m.I(rt + RT_X)).Append(',').Append(m.I(rt + RT_X + 4));
        sb.Append(']');
      }
    }
    return sb.Append('}').ToString();
  }

  // ---------------------------------------------------------------- the way you've all walked, to follow it back
  /* Every player in your game leaves a trail: a point every 2.5 m, linked to the one before (a jump of more than 15 m, like
     a teleport, starts a new piece). Those are ways that are known to work, doors and stairs included: the markers find a
     way along them (ui/marks.js). Kept in a file per world, so a way walked yesterday still counts. */
  class TP { public int Zone; public float X, Y, Z; public int Prev; }
  readonly List<TP> trail = new List<TP>(); readonly Dictionary<long, int> lastOf = new Dictionary<long, int>();
  string trailFile, trailWorld = ""; int trailSent = -1;
  public void TrailFile(string path) { trailFile = path; }
  /** Send the trail again next time, grown or not (a markers window that just opened has none). */
  public void TrailAgain() { trailSent = -1; }
  /** Once a second: adds where each player is now. */
  public void Track() {
    if (hereZone <= 0 || inTown || world == "") return;
    if (world != trailWorld) { // a world of its own: its trail
      trail.Clear(); lastOf.Clear(); trailWorld = world; trailSent = -1;
      if (trailFile != null && System.IO.File.Exists(trailFile))
        foreach (var line in System.IO.File.ReadAllLines(trailFile)) {
          var a = line.Split(' '); if (a.Length != 6 || a[0] != world) continue;
          var ic = System.Globalization.CultureInfo.InvariantCulture;
          trail.Add(new TP { Zone = int.Parse(a[1]), X = float.Parse(a[2], ic), Y = float.Parse(a[3], ic), Z = float.Parse(a[4], ic), Prev = int.Parse(a[5]) });
        }
    }
    var add = new StringBuilder();
    foreach (var p in pawns) {
      if (m.Q(p.A + 0x10) != p.Cls) continue; // gone (left, or a new area)
      var at = At(p.A); if (at == null) continue;
      int last; float x = (float)at[0], y = (float)at[1], z = (float)at[2];
      if (lastOf.TryGetValue(p.A, out last)) {
        var l = trail[last]; double d = Math.Sqrt((l.X - x) * (l.X - x) + (l.Y - y) * (l.Y - y) + (l.Z - z) * (l.Z - z));
        if (d < 250) continue;
        if (d > 1500 || l.Zone != hereZone) last = -1;
      } else last = -1;
      trail.Add(new TP { Zone = hereZone, X = x, Y = y, Z = z, Prev = last });
      lastOf[p.A] = trail.Count - 1;
      add.Append(world).Append(' ').Append(hereZone).Append(' ').Append((int)x).Append(' ').Append((int)y).Append(' ').Append((int)z).Append(' ').Append(last).Append('\n');
    }
    if (add.Length > 0 && trailFile != null) try { System.IO.File.AppendAllText(trailFile, add.ToString()); } catch { }
  }
  /** The trail in the area you're in, when it grew: {"t":"trail","zone":N,"pts":[[x,y,z,prev],...]} (prev: index in pts, or -1). null when unchanged. */
  public string Trail() {
    if (hereZone <= 0 || trail.Count == trailSent) return null;
    trailSent = trail.Count;
    var idx = new Dictionary<int, int>(); var sb = new StringBuilder("{\"t\":\"trail\",\"zone\":").Append(hereZone).Append(",\"pts\":[");
    for (int i = 0; i < trail.Count; i++) {
      var p = trail[i]; if (p.Zone != hereZone) continue;
      int prev; if (p.Prev < 0 || !idx.TryGetValue(p.Prev, out prev)) prev = -1;
      sb.Append(idx.Count == 0 ? "" : ",").Append('[').Append((int)p.X).Append(',').Append((int)p.Y).Append(',').Append((int)p.Z).Append(',').Append(prev).Append(']');
      idx[i] = idx.Count;
    }
    return sb.Append("]}").ToString();
  }
  // N'Erud's gliders (where each one waits: the glider itself is only there with you near) and the currents of air that lift them
  const string GLIDER = "SpawnPoint_Interactive_Glider_C", CURRENT = "BP_PhysicsBound_AirCurrent_C";
  /** ,"gliders":[[x, y, z]],"air":[[x, y, z of its middle, radius, half its height]]: a current is a cylinder of 1 m made bigger by its scale (measured against its bounds). */
  void Flights(string pre, StringBuilder sb) {
    foreach (var kind in new[] { GLIDER, CURRENT }) {
      sb.Append(kind == GLIDER ? ",\"gliders\":[" : ",\"air\":["); bool first = true;
      if (hereZone > 0) foreach (var f in flights) {
        if (f.Name != kind || !f.Pkg.StartsWith(pre) || m.Q(f.A + 0x10) != f.Cls) continue;
        var p = At(f.A); if (p == null) continue; var s = kind == CURRENT ? Ds(m.Q(f.A + A_ROOT) + C_SCALE, 3) : null; if (kind == CURRENT && s == null) continue;
        sb.Append(first ? "" : ",").Append('[').Append(F(p[0])).Append(',').Append(F(p[1])).Append(',').Append(F(p[2])); first = false;
        if (s != null) sb.Append(',').Append(F(Math.Abs(s[0]) * 50)).Append(',').Append(F(Math.Abs(s[2]) * 50));
        sb.Append(']');
      }
      sb.Append(']');
    }
  }
  /** Once a second: what's marked in the area you're in (the game's own minimap icons), and its ways out with where they lead. */
  public string Pois() {
    var sb = new StringBuilder("{\"t\":\"poi\",\"zone\":").Append(hereZone).Append(",\"icons\":[");
    string pre = "/Game/Zone_" + hereZone + "_"; bool first = true;
    if (hereZone > 0) foreach (var i in icons) {
      if (!i.Pkg.StartsWith(pre) || m.Q(i.A + 0x10) != i.Cls) continue;
      var p = At(i.A); if (p == null) continue;
      if (p[2] < -5000) { p[0] *= 100; p[1] *= 100; p[2] = (p[2] + 10000) * 100; } // an icon on the minimap's model of the area (the world at 1:100, 10000 below): back to the world
      sb.Append(first ? "" : ",").Append("{\"k\":").Append(J(i.Name)).Append(",\"p\":[").Append(F(p[0])).Append(',').Append(F(p[1])).Append(',').Append(F(p[2])).Append("]}"); first = false;
    }
    sb.Append("],\"acts\":["); first = true; // the things in the area you can use: bells, levers, chests... (src/guide.js says which a step means)
    if (hereZone > 0) foreach (var a in acts) {
      if (!a.Pkg.StartsWith(pre) || m.Q(a.A + 0x10) != a.Cls) continue;
      var p = At(a.A); if (p == null) continue;
      sb.Append(first ? "" : ",").Append("{\"c\":").Append(J(a.Name));
      // Interactive_LootContainer_Base_C.Open (0x398): 1 once someone opened it (seen in the game: the chest you opened, and only it)
      if (a.Chest) sb.Append(",\"open\":").Append((m.B(a.A + 0x398) & 1) != 0 ? "true" : "false");
      Lock(a, sb);
      int[] op = a.Name.Contains("BacktrackDoor") ? Field(a.Cls, "Open") : null; if (op != null && op[0] >= 0 && (m.B(a.A + op[0]) & op[1]) == 0) sb.Append(",\"shut\":true"); // a way back that opens from its other side only, and nobody opened it yet
      int[] use = Field(a.Cls, "CanBeUsed"); if (use[0] >= 0) sb.Append(",\"use\":").Append((m.B(a.A + use[0]) & use[1]) != 0 ? "true" : "false"); // a terminal, and whether it still does something
      int[] main = Field(a.Cls, "IsObjective"); if (main[0] >= 0 && (m.B(a.A + main[0]) & main[1]) != 0) sb.Append(",\"main\":true"); // the game's own "!": the main path goes through here
      sb.Append(",\"p\":[").Append(F(p[0])).Append(',').Append(F(p[1])).Append(',').Append(F(p[2])).Append("]}"); first = false;
    }
    sb.Append("],\"loot\":["); first = true; // the items lying in it, and where
    if (hereZone > 0) foreach (var i in loot) {
      if (!i.Pkg.StartsWith(pre) || m.Q(i.A + 0x10) != i.Cls) continue;
      var p = At(i.A); if (p == null) continue;
      sb.Append(first ? "" : ",").Append("{\"c\":").Append(J(i.Name)).Append(",\"p\":[").Append(F(p[0])).Append(',').Append(F(p[1])).Append(',').Append(F(p[2])).Append("]}"); first = false;
    }
    sb.Append("],\"weak\":["); first = true; // the boss's weak spots still there (the Labyrinth Sentinel's cubes)
    foreach (var w in WeakSpots()) { sb.Append(first ? "" : ",").Append('[').Append(F(w[0])).Append(',').Append(F(w[1])).Append(',').Append(F(w[2])).Append(']'); first = false; }
    sb.Append("],\"links\":["); first = true;
    foreach (var z in zones) {
      if (hereZone <= 0 || m.I(z.A + Z_ID) != hereZone) continue;
      long lp = m.Q(z.A + Z_LINKS); int ln = m.I(z.A + Z_LINKS + 8);
      for (int i = 0; i < ln && i < 64; i++) {
        long l = lp + (long)i * L_SIZE, actor = m.Q(l); var p = Ptr(actor) ? At(actor) : null; if (p == null) continue;
        sb.Append(first ? "" : ",").Append("{\"name\":").Append(J(m.FName(l + L_NAMEID))).Append(",\"type\":").Append(m.B(l + L_TYPE))
          .Append(",\"dest\":").Append(J(m.FName(l + L_DEST))).Append(",\"label\":").Append(J(m.FText(l + L_LABEL)[1])).Append(",\"active\":").Append(m.B(l + 0x71) != 0 ? "true" : "false")
          .Append(",\"p\":[").Append(F(p[0])).Append(',').Append(F(p[1])).Append(',').Append(F(p[2])).Append("]}"); first = false;
      }
      break;
    }
    sb.Append(']'); Flights(pre, sb);
    sb.Append(",\"people\":["); first = true;
    if (inTown) foreach (var n in people) {
      var p = m.Q(n.A + 0x10) == n.Cls ? At(n.A) : null; if (p == null) continue;
      sb.Append(first ? "" : ",").Append("{\"c\":").Append(J(n.Name)).Append(",\"p\":[").Append(F(p[0])).Append(',').Append(F(p[1])).Append(',').Append(F(p[2])).Append("]}"); first = false;
    }
    return sb.Append("]}").ToString();
  }
  /** What the game says to do now for a quest, in its own words and language: ,"goals":[[label, text]]. Only the active ones it shows. */
  void Goals(long quest, StringBuilder sb) {
    long at = m.Q(quest + Q_GOALS); int n = m.I(quest + Q_GOALS + 8); bool first = true; if (!Ptr(at)) return;
    for (int i = 0; i < n && i < 32; i++) {
      long g = m.Q(at + i * 8L); if (!Ptr(g) || m.B(g + G_STATE) != 1 || (m.B(g + G_HIDDEN) & 1) != 0) continue;
      string text = System.Text.RegularExpressions.Regex.Replace(m.FText(g + G_TEXT)[1] ?? "", "<[^>]*>", "").Trim(); if (text == "") continue;
      sb.Append(first ? ",\"goals\":[" : ",").Append('[').Append(J(m.FText(g + G_LABEL)[1])).Append(',').Append(J(text)).Append(']'); first = false;
    }
    if (!first) sb.Append(']');
  }
  /** A locked door, or a console that opens one: "lock", and the items that open it. The game keeps both in the thing itself:
      Locked, and Key (one item's class, or a list of them on the doors between areas). */
  void Lock(Q a, StringBuilder sb) {
    int[] l = Field(a.Cls, "Locked"), k = Field(a.Cls, "Key");
    if (l[0] < 0 || (m.B(a.A + l[0]) & l[1]) == 0) return;
    sb.Append(",\"lock\":true,\"keys\":["); bool first = true;
    if (k[0] >= 0) {
      bool list = Chain(a.Cls).Contains("Interactive_ZoneDoor_Default_C"); long at = list ? m.Q(a.A + k[0]) : a.A + k[0]; int n = list ? m.I(a.A + k[0] + 8) : 1;
      if (Ptr(at)) for (int i = 0; i < n && i < 8; i++) { long c = m.Q(at + i * 8L); if (Ptr(c)) { sb.Append(first ? "" : ",").Append(J(m.ObjName(c))); first = false; } }
    }
    sb.Append(']');
  }

  // ---------------------------------------------------------------- the rooms of the area, and who's in it
  int MM_MODEL = 0x78, MODEL_SCENE = 0x3A0, SC_CHILDREN = 0xC0, SM_MESH = 0x5B0; const int C_SCALE = C_QUAT + 0x40; // FTransform: rotation, translation, scale, 0x20 each
  string mapSent = "", mapFrom = "";
  /** Send the map again next time (a markers window that just opened has none). */
  public void MapAgain() { mapSent = ""; }
  /* The game's minimap is a model of the area: one ExplorableStaticMeshComponent per piece of a room, the world at 1:100 and
     10000 lower. Which mesh (SM_MM_*) and where it stands is all that's needed: the floors themselves come from the game's
     files (reader/game-data.mjs). */
  void Pieces(long comp, int depth, Dictionary<long, bool> seen, StringBuilder sb) {
    if (!Ptr(comp) || depth > 4 || seen.Count > 4000 || seen.ContainsKey(comp)) return;
    seen[comp] = true;
    if (Chain(m.Q(comp + 0x10)).Contains("ExplorableStaticMeshComponent")) {
      long mesh = m.Q(comp + SM_MESH); string n = Ptr(mesh) ? m.ObjName(mesh) : "";
      var q = Ds(comp + C_QUAT, 4); var t = Ds(comp + C_POS, 3); var s = Ds(comp + C_SCALE, 3);
      if (n.StartsWith("SM_MM_") && q != null && t != null && s != null) {
        sb.Append(sb.Length == 0 ? "" : ",").Append('[').Append(J(n));
        foreach (var d in new[] { q, t, s }) foreach (double v in d) sb.Append(',').Append(v.ToString("G9", System.Globalization.CultureInfo.InvariantCulture));
        sb.Append(']');
      }
    }
    long kids = m.Q(comp + SC_CHILDREN); int kn = m.I(comp + SC_CHILDREN + 8);
    if (Ptr(kids)) for (int i = 0; i < kn && i < 4000; i++) Pieces(m.Q(kids + i * 8L), depth + 1, seen, sb);
  }
  /** The pieces in the area you're in: {"t":"map","zone":N,"pieces":[[mesh, quat x4, pos x3, scale x3],...]}. null when unchanged or not there yet. */
  public string Map() {
    long model = Ptr(minimap) ? m.Q(minimap + MM_MODEL) : 0; if (hereZone <= 0 || !Ptr(model)) return null;
    var sb = new StringBuilder(); var seen = new Dictionary<long, bool>();
    Pieces(m.Q(model + MODEL_SCENE), 0, seen, sb); Pieces(m.Q(model + A_ROOT), 0, seen, sb);
    mapFrom = "model"; if (sb.Length == 0) { mapFrom = "objects"; foreach (long c in pieces) if (m.Q(c + 0x20) == model) Pieces(c, 4, seen, sb); } // not in its tree: those the model owns, from the last look at every object
    if (sb.Length == 0 || m.Q(model + 0x10) == 0) return null; // gone while we read it (the game closing): half a map is worse than none
    string line = "{\"t\":\"map\",\"zone\":" + hereZone + ",\"pieces\":[" + sb + "]}";
    if (line == mapSent) return null;
    mapSent = line; return line;
  }

  int CH_MANAGER = 0xB10, MGR_CHARS = 0x38, CH_FACTION = 0x6A8, CH_HEALTH = 0x890, CH_TARGET = 0xA10, CH_HITLOG = 0x660, HL_LIST = 0xA8, HL_SIZE = 0x80, HL_WEAK = 0x49, HL_GONE = 0x4A;
  string monFrom = ""; int monMax = 0; readonly SortedDictionary<string, string> met = new SortedDictionary<string, string>();
  long Me() {
    if (!Ptr(gameInstance)) return 0;
    long lp = m.Q(m.Q(gameInstance + GI_PLAYERS)), pc = Ptr(lp) ? m.Q(lp + LP_PC) : 0; return Ptr(pc) ? m.Q(pc + PC_PAWN) : 0;
  }
  /** The characters near you that aren't players, from the game's own list (CharacterManager.Characters): which one (id, the same while it lives), class and what it's
      built on (c), faction (f), health 0..1 (hp), after you (on), weak spots not broken yet, by the game's name for them (w). null when the game closed meanwhile. */
  public string Monsters() {
    var sb = new StringBuilder("{\"t\":\"mon\",\"list\":["); bool first = true; int near = 0; long me = Me(), mgr = Ptr(me) ? m.Q(me + CH_MANAGER) : 0;
    monFrom = "you"; if (!Ptr(mgr) || !Chain(m.Q(mgr + 0x10)).Contains("CharacterManager")) { mgr = manager; monFrom = "objects"; } // you don't have it: the one found among the objects
    var my = Ptr(me) ? At(me) : null;
    if (my != null && Ptr(mgr) && Chain(m.Q(mgr + 0x10)).Contains("CharacterManager")) {
      long list = m.Q(mgr + MGR_CHARS); int n = Math.Min(m.I(mgr + MGR_CHARS + 8), 1024);
      for (int i = 0; i < n && Ptr(list); i++) {
        long c = m.Q(list + i * 8L); if (!Ptr(c)) continue;
        var ch = Chain(m.Q(c + 0x10)); if (!ch.Contains("AICharacter") || ch.Contains("PlayerGunfire")) continue;
        var p = At(c); var hb = m.Read(c + CH_HEALTH, 4); if (p == null || hb == null) continue;
        float hp = BitConverter.ToSingle(hb, 0); if (!(hp > 0) || hp > 1e6) continue; // dead (or not a number). Some count from 1000, not from 1: ui/bestiary.js, follow
        double d = Math.Sqrt((p[0] - my[0]) * (p[0] - my[0]) + (p[1] - my[1]) * (p[1] - my[1]) + (p[2] - my[2]) * (p[2] - my[2])); if (d > 15000) continue;
        long fac = m.Q(c + CH_FACTION);
        sb.Append(first ? "" : ",").Append("{\"id\":").Append(c).Append(",\"c\":["); first = false; near++;
        if (!met.ContainsKey(ch[0])) met[ch[0]] = (Ptr(fac) ? m.ObjName(fac) : "no faction") + " hp " + F(hp);
        for (int k = 0; k < ch.Count && ch[k] != "AICharacter"; k++) sb.Append(k == 0 ? "" : ",").Append(J(ch[k]));
        sb.Append("],\"f\":").Append(J(Ptr(fac) ? m.ObjName(fac) : "")).Append(",\"p\":[").Append(F(p[0])).Append(',').Append(F(p[1])).Append(',').Append(F(p[2]))
          .Append("],\"hp\":").Append(hp.ToString("0.#####", System.Globalization.CultureInfo.InvariantCulture)).Append(",\"on\":").Append(m.Q(c + CH_TARGET) == me ? 1 : 0).Append(",\"w\":[");
        long hl = m.Q(c + CH_HITLOG), hs = Ptr(hl) ? m.Q(hl + HL_LIST) : 0; int hn = Ptr(hs) ? Math.Min(m.I(hl + HL_LIST + 8), 32) : 0; bool fw = true;
        if (d < 6000) for (int k = 0; k < hn; k++) {
          long h = hs + (long)k * HL_SIZE; if ((m.B(h + HL_WEAK) & 1) == 0 || (m.B(h + HL_GONE) & 1) != 0) continue;
          sb.Append(fw ? "" : ",").Append(J(m.FName(h))); fw = false;
        }
        sb.Append("]}");
      }
    }
    if (Ptr(mgr) && m.Q(mgr + 0x10) == 0) return null; // gone while we read it (the game closing): some of them would look like all
    if (near > monMax) monMax = near;
    return sb.Append("]}").ToString();
  }
  /** What works and what doesn't, in words, for RunCompassReader-check.txt: read it instead of asking the player. */
  public string Check() {
    var sb = new StringBuilder(); int n = 0; long model = Ptr(minimap) ? m.Q(minimap + MM_MODEL) : 0; foreach (char c in mapSent) if (c == '[') n++;
    sb.Append("objects ").Append(objects).Append(", offsets by name ").Append(byName).Append(" of ").Append(BY_NAME.Length).Append(moved == "" ? "" : ", moved:" + moved).Append('\n');
    sb.Append("areas ").Append(zones.Count).Append(", in area ").Append(hereZone).Append(", players ").Append(pawns.Count).Append(", position ").Append(Frame() != null ? "yes" : "NO").Append('\n');
    sb.Append("minimap ").Append(Ptr(minimap) ? "yes" : "NO").Append(", its model ").Append(Ptr(model) ? "yes" : "NO").Append(", pieces ").Append(Math.Max(0, n - 1)).Append(" (").Append(mapFrom).Append(")\n");
    sb.Append("enemies: most at once ").Append(monMax).Append(" (").Append(monFrom).Append(")\n");
    sb.Append("items you own: ").Append(hadCount).Append('\n');
    sb.Append("screens opened: ").Append(string.Join(", ", screens)).Append('\n');
    foreach (var k in met) sb.Append("  ").Append(k.Key).Append(": ").Append(k.Value).Append('\n');
    return sb.ToString();
  }

  /* A property of a class (or what it's built on) by name, from the game's own reflection: FField Next +0x20, Name +0x28,
     Offset_Internal +0x4C; a BoolProperty's byte +0x79 and bit mask +0x7B. -1 when there's none. */
  readonly Dictionary<string, int[]> fields = new Dictionary<string, int[]>();
  int[] Field(long cls, string name) {
    string key = cls.ToString("X") + "." + name; int[] r;
    if (fields.TryGetValue(key, out r)) return r;
    r = new[] { -1, 0 };
    for (long c = cls; Ptr(c) && r[0] < 0; c = m.Q(c + 0x40))
      for (long f = m.Q(c + 0x50); Ptr(f); f = m.Q(f + 0x20))
        if (m.FName(f + 0x28) == name) { bool b = m.FName(m.Q(f + 0x8)) == "BoolProperty"; r = new[] { m.I(f + 0x4C) + (b ? m.B(f + 0x79) : 0), b ? m.B(f + 0x7B) : 0 }; break; }
    fields[key] = r; return r;
  }
  static readonly string[] CUBE_SPOTS = { "topWeakspot", "leftWeakspot", "frontWeakspot" };
  /** Where the Labyrinth Sentinel's weak spots still are: each cube has three (top, left, front), each a mesh the game hides once
      it's broken (USceneComponent bVisible). Seen in a fight: the visible ones match each cube's own count (spotsLeft) exactly. */
  public List<double[]> WeakSpots() {
    var l = new List<double[]>();
    foreach (var cu in cubes) {
      if (m.Q(cu.A + 0x10) != cu.Cls) continue;
      foreach (var s in CUBE_SPOTS) {
        int[] f = Field(cu.Cls, s); if (f[0] < 0) continue;
        long comp = m.Q(cu.A + f[0]); if (!Ptr(comp)) continue;
        int[] vis = Field(m.Q(comp + 0x10), "bVisible"); if (vis[0] < 0 || (m.B(comp + vis[0]) & vis[1]) == 0) continue;
        var p = Ds(comp + C_POS, 3); if (p != null) l.Add(p);
      }
    }
    return l;
  }

  static string J(string s) {
    var sb = new StringBuilder("\"");
    foreach (char c in s) { if (c == '"') sb.Append("\\\""); else if (c == '\\') sb.Append("\\\\"); else if (c < 0x20) sb.Append("\\u" + ((int)c).ToString("x4")); else sb.Append(c); }
    return sb.Append('"').ToString();
  }
  static string E(string[] t, int v) { return v >= 0 && v < t.Length ? t[v] : ""; }

  int CH_INVENTORY = 0x9F0; int hadCount = 0; readonly Dictionary<long, string> itemNames = new Dictionary<long, string>();
  string gear = null;
  string ItemName(long bp) { string name; if (!itemNames.TryGetValue(bp, out name)) { name = m.ObjName(bp); if (name.EndsWith("_C")) name = name.Substring(0, name.Length - 2); itemNames[bp] = name; } return name; }
  /** How far your things are: "lv" the level of each item that has one, "on" what's equipped, "traits" the points in each trait and the level
      of each archetype (the game keeps both in one list; what the archetype itself gives is in LevelMods), "points" the ones left to spend:
      the game keeps the total ever earned, and what each trait took of it is its Level. */
  string Gear(long me, byte[] bag, int n) {
    var lv = new SortedDictionary<string, int>(StringComparer.Ordinal); var on = new SortedSet<string>(StringComparer.Ordinal); int worn = 0, was; var prisms = new StringBuilder();
    for (int i = 0; i < n; i++) {
      long bp = BitConverter.ToInt64(bag, i * I_SIZE + I_BP), inst = BitConverter.ToInt64(bag, i * I_SIZE + I_INST); if (!Ptr(bp)) continue; string name = ItemName(bp);
      int level = Ptr(inst) ? m.B(inst + INST_LEVEL) : 0; if (level > 0 && level <= 31 && (!lv.TryGetValue(name, out was) || was < level)) lv[name] = level;
      if (BitConverter.ToInt32(bag, i * I_SIZE + I_SLOT) >= 0) { worn++; on.Add(name); }
      if (name.StartsWith("Prism") && Ptr(inst) && Chain(m.Q(inst + 0x10)).Contains("PrismStoneInstanceData")) { // what's on it, whether three choices are waiting, and its experience not used yet
        long seg = m.Q(inst + PR_SEGMENTS); int k = Ptr(seg) ? m.I(inst + PR_SEGMENTS + 8) : 0; var xp = m.Read(inst + PR_XP, 4);
        prisms.Append(prisms.Length > 0 ? "," : "").Append(J(name)).Append(":{\"roll\":").Append(m.B(inst + PR_ROLL) != 0 ? 1 : 0).Append(",\"xp\":").Append(xp == null ? 0 : (int)BitConverter.ToSingle(xp, 0)).Append(",\"seg\":[");
        for (int j = 0; j < k && j < 16; j++) prisms.Append(j > 0 ? "," : "").Append('[').Append(J(m.FName(seg + (long)j * PS_SIZE + PS_ROW))).Append(',').Append(m.I(seg + (long)j * PS_SIZE + PS_LEVEL)).Append(']');
        prisms.Append("]}");
      }
    }
    var sb = new StringBuilder("{\"lv\":{"); foreach (var k in lv) sb.Append(sb.Length > 7 ? "," : "").Append(J(k.Key)).Append(':').Append(k.Value); sb.Append('}');
    if (worn > 0 && worn < 64) { sb.Append(",\"on\":["); bool first = true; foreach (var k in on) { sb.Append(first ? "" : ",").Append(J(k)); first = false; } sb.Append(']'); } // all of them "equipped": the field isn't what it was
    if (prisms.Length > 0) sb.Append(",\"prisms\":{").Append(prisms).Append('}');
    int at = Field(m.Q(me + 0x10), "Traits")[0]; long t = at < 0 ? 0 : m.Q(me + at), list = Ptr(t) ? m.Q(t + T_LIST) : 0; int c = Ptr(list) ? m.I(t + T_LIST + 8) : 0;
    if (c > 0 && c < 256) {
      var tr = new SortedDictionary<string, int[]>(StringComparer.Ordinal);
      for (int i = 0; i < c; i++) {
        long e = list + (long)i * T_SIZE, bp = m.Q(e + T_BP); if (!Ptr(bp)) continue; string name = ItemName(bp); int level = m.I(e + T_LEVEL), more = 0; if (level < 0 || level > 100) continue;
        long mods = m.Q(e + T_MODS); int k = Ptr(mods) ? m.I(e + T_MODS + 8) : 0; for (int j = 0; j < k && j < 8; j++) more += m.B(mods + (long)j * TM_SIZE + TM_LEVEL);
        if (name.StartsWith("Trait_") || name.StartsWith("Archetype_")) tr[name] = new[] { level, more > 20 ? 0 : more };
      }
      int points = m.I(t + T_POINTS); foreach (var k in tr) if (k.Key.StartsWith("Trait_")) points -= k.Value[0]; sb.Append(",\"traits\":{"); bool first = true; foreach (var k in tr) { sb.Append(first ? "" : ",").Append(J(k.Key)).Append(":[").Append(k.Value[0]).Append(',').Append(k.Value[1]).Append(']'); first = false; }
      sb.Append('}'); if (points >= 0 && points <= 200) sb.Append(",\"points\":").Append(points);
    }
    return sb.Append('}').ToString();
  }
  /** What your character owns: {"class":quantity}. null when it can't be read now (between areas). */
  string Have() {
    long me = Me(), inv = Ptr(me) ? m.Q(me + CH_INVENTORY) : 0, list = Ptr(inv) ? m.Q(inv + INV_ITEMS) : 0; int n = Ptr(list) ? m.I(inv + INV_ITEMS + 8) : 0;
    if (n < 1 || n > 4096) return null;
    var b = m.Read(list, n * I_SIZE); if (b == null) return null;
    var have = new SortedDictionary<string, int>(StringComparer.Ordinal);
    for (int i = 0; i < n; i++) {
      long bp = BitConverter.ToInt64(b, i * I_SIZE + I_BP), inst = BitConverter.ToInt64(b, i * I_SIZE + I_INST); if (!Ptr(bp)) continue; string name = ItemName(bp);
      int q = name.StartsWith("Material_") && Ptr(inst) ? m.I(inst + INST_QTY) : 1, was; if (q < 1) continue; // all used up
      have[name] = have.TryGetValue(name, out was) ? was + q : q;
    }
    gear = Gear(me, b, n); hadCount = have.Count; var sb = new StringBuilder("{");
    foreach (var k in have) sb.Append(sb.Length > 1 ? "," : "").Append(J(k.Key)).Append(':').Append(k.Value);
    return sb.Append('}').ToString();
  }
  /** The JSON, or null when there's no world (main menu, loading). visited: areas you've been in (kept by the caller). */
  public string Json(long started, HashSet<string> visited) {
    Q meta = null; string box = null, mode = null;
    foreach (var q in quests) {
      bool camp = q.Name.StartsWith("Quest_Campaign"), adv = q.Name.StartsWith("Quest_AdventureMode");
      if ((!camp && !adv) || !q.Pkg.StartsWith("/Game/Maps/Main")) continue;
      string b = "/Game/Quest_" + m.I(q.A + Q_ID) + "_Container";
      if (zones.Exists(z => z.Pkg == b)) { meta = q; box = b; mode = camp ? "campaign" : "adventure"; break; }
    }
    if (meta == null) return null;
    int seed = m.I(meta.A + Q_SEED);
    var sb = new StringBuilder();
    sb.Append("{\"v\":1,\"reader\":true,\"started\":").Append(started).Append(",\"mode\":").Append(J(mode));
    // meta
    sb.Append(",\"meta\":{\"props\":{\"ID\":").Append(m.I(meta.A + Q_ID)).Append(",\"Seed\":").Append(seed)
      .Append(",\"Difficulty\":").Append(m.I(meta.A + Q_DIFF)).Append(",\"RespawnZoneID\":").Append(m.I(meta.A + Q_RESPZONE));
    string rl = m.FName(meta.A + Q_RESPLINK); if (rl != "" && rl != "None") sb.Append(",\"RespawnLinkNameID\":").Append(J(rl));
    sb.Append("},\"components\":{");
    bool first = true;
    foreach (var s in subs) if (m.Q(s.A + 0x20) == meta.A) { sb.Append(first ? "" : ",").Append(J(s.Name)).Append(":{\"QuestID\":").Append(m.I(s.A + SUB_QUESTID)).Append("}"); first = false; }
    // the quest items you carry in this run (keys, the scythe's pieces, coins...)
    foreach (var inv in invs) if (m.Q(inv + 0x20) == meta.A) {
      long ip = m.Q(inv + INV_ITEMS); int n = m.I(inv + INV_ITEMS + 8);
      sb.Append(first ? "" : ",").Append("\"RemnantPlayerInventory\":{\"Items\":["); first = false;
      for (int i = 0; i < n && i < 256; i++) {
        long it = ip + (long)i * I_SIZE, inst = m.Q(it + I_INST); int qty = Ptr(inst) ? m.I(inst + INST_QTY) : 1;
        sb.Append(i == 0 ? "" : ",").Append("{\"ItemBP\":").Append(J(m.ObjName(m.Q(it + I_BP)))).Append(",\"Hidden\":").Append(m.B(it + I_HIDDEN) != 0 ? "true" : "false")
          .Append(",\"InstanceData\":{\"props\":{\"Quantity\":").Append(qty > 0 ? qty : 1).Append("}}}");
      }
      sb.Append("]}");
    }
    sb.Append("}}");
    // areas
    string here = null;
    var been = new List<int>(); hereZone = -1; inTown = false;
    sb.Append(",\"zones\":["); first = true;
    foreach (var z in zones) {
      int players = m.I(z.A + Z_PLAYERS + 8), id = m.I(z.A + Z_ID);
      if (players > 0) { here = z.Pkg == box ? id.ToString() : "town"; hereZone = id; inTown = z.Pkg != box; }
      if (z.Pkg != box) continue;
      var lab = m.FText(z.A + Z_LABEL);
      sb.Append(first ? "" : ",").Append("{\"ID\":").Append(id).Append(",\"QuestID\":").Append(m.I(z.A + Z_QUEST));
      int parent = m.I(z.A + Z_PARENT); if (parent > 0) sb.Append(",\"ParentZoneID\":").Append(parent);
      sb.Append(",\"NameID\":").Append(J(m.FName(z.A + Z_NAMEID))).Append(",\"Label\":").Append(J(lab[0])).Append(",\"LocalLabel\":").Append(J(lab[1])).Append(",\"ZoneLinks\":[");
      long lp = m.Q(z.A + Z_LINKS); int ln = m.I(z.A + Z_LINKS + 8); bool used = false;
      for (int i = 0; i < ln && i < 64; i++) {
        long l = lp + (long)i * L_SIZE; var ll = m.FText(l + L_LABEL); bool u = m.B(l + L_USED) != 0; used |= u;
        sb.Append(i == 0 ? "" : ",").Append("{\"NameID\":").Append(J(m.FName(l + L_NAMEID))).Append(",\"Type\":").Append(J(E(LINK, m.B(l + L_TYPE))))
          .Append(",\"Label\":").Append(J(ll[0])).Append(",\"DestinationZone\":").Append(J(m.FName(l + L_DEST))).Append(",\"Category\":").Append(J(m.FName(l + L_CATEGORY))).Append("}");
      }
      sb.Append("]}"); first = false;
      if (players > 0) { visited.Add(seed + " " + id); world = seed.ToString(); }
      if (used || visited.Contains(seed + " " + id)) been.Add(id);
    }
    sb.Append("]");
    // what's in them
    var byQuest = new Dictionary<long, List<Q>>();
    foreach (var p in parts) { long o = m.Q(p.A + 0x20); List<Q> l; if (!byQuest.TryGetValue(o, out l)) byQuest[o] = l = new List<Q>(); l.Add(p); }
    sb.Append(",\"events\":["); first = true;
    foreach (var q in quests) {
      if (q.Pkg != box) continue;
      sb.Append(first ? "" : ",").Append("{\"cls\":").Append(J(q.Name)).Append(",\"props\":{\"ID\":").Append(m.I(q.A + Q_ID));
      int zid = m.I(q.A + Q_ZONE); if (zid > 0) sb.Append(",\"ZoneID\":").Append(zid);
      int st = m.B(q.A + Q_STATE); if (st > 0) sb.Append(",\"QuestState\":").Append(J(E(STATE, st)));
      sb.Append("}"); Goals(q.A, sb);
      sb.Append(",\"components\":{"); first = false;
      List<Q> ps; bool f2 = true;
      if (byQuest.TryGetValue(q.A, out ps)) foreach (var p in ps) {
        long sp = m.Q(p.A + E_SPAWNS); int sn = m.I(p.A + E_SPAWNS + 8);
        sb.Append(f2 ? "" : ",").Append(J(p.Name)).Append(":{\"Spawns\":["); f2 = false;
        for (int i = 0; i < sn && i < 64; i++) {
          long s = sp + (long)i * S_SIZE;
          string pkg = m.FName(s + S_BP_PKG), asset = m.FName(s + S_BP_ASSET);
          sb.Append(i == 0 ? "" : ",").Append("{\"Destroyed\":").Append(m.B(s + S_DESTROYED) != 0 ? "true" : "false").Append(",\"SpawnEntry\":{\"Type\":").Append(J(E(SPAWN, m.B(s + S_TYPE))));
          if (pkg != "" && pkg != "None") sb.Append(",\"ActorBP\":").Append(J(pkg + "." + asset));
          sb.Append("}}");
        }
        sb.Append("]}");
      }
      sb.Append("}}");
    }
    sb.Append("],\"been\":[").Append(string.Join(",", been)).Append("]");
    string have = Have(); if (have != null) sb.Append(",\"have\":").Append(have).Append(",\"gear\":").Append(gear);
    sb.Append(",\"here\":").Append(here == null ? "null" : here == "town" ? "\"town\"" : here).Append("}");
    return sb.ToString();
  }
}

/** Which program is in front, and where the game's window is when it's that: "name" or "name|x|y|width|height", in pixels. On a thread
    of its own: it answers at once also while the reader is busy with the game's memory. */
public static class Front {
  [DllImport("user32.dll")] static extern IntPtr GetForegroundWindow();
  [DllImport("user32.dll")] static extern uint GetWindowThreadProcessId(IntPtr h, out uint p);
  [DllImport("user32.dll")] static extern IntPtr SetThreadDpiAwarenessContext(IntPtr c);
  [DllImport("user32.dll")] static extern bool GetClientRect(IntPtr h, int[] r);
  [DllImport("user32.dll")] static extern bool ClientToScreen(IntPtr h, int[] p);
  static uint was; static string name = "";
  public static string Line(IntPtr h, string game) {
    uint p; GetWindowThreadProcessId(h, out p);
    if (p != was) { was = p; try { using (var x = Process.GetProcessById((int)p)) name = x.ProcessName; } catch (Exception) { name = ""; } }
    var r = new int[4]; var o = new int[2];
    return name.StartsWith(game, StringComparison.OrdinalIgnoreCase) && GetClientRect(h, r) && ClientToScreen(h, o) ? name + "|" + o[0] + "|" + o[1] + "|" + r[2] + "|" + r[3] : name;
  }
  /** Says it on standard output whenever it changes. only: a window to look at instead of the one in front (tests). */
  public static void Start(string game, long only) {
    var t = new System.Threading.Thread(() => {
      SetThreadDpiAwarenessContext(new IntPtr(-4)); string last = null; // real pixels on every screen, whatever its scaling
      while (true) { string s = Line(only != 0 ? new IntPtr(only) : GetForegroundWindow(), game); if (s != last) { last = s; Console.Out.WriteLine("{\"t\":\"front\",\"s\":\"" + s.Replace("\\", "").Replace("\"", "") + "\"}"); Console.Out.Flush(); } System.Threading.Thread.Sleep(300); }
    });
    t.IsBackground = true; t.Start();
  }
}
