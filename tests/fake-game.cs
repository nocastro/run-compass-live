// A stand-in for the game, to try reader/live-reader.ps1 for real without it: a program with the game's name whose memory is laid
// out like the game's, from a UE4SS object dump of it (its classes, names, properties and offsets). On top, a made-up scene: you,
// the cameras, an area with its minimap model, and enemies. tests/live-reader.test.ps1 builds and runs it. Nothing here is the game's code.
// fake.exe <dump> <scene.txt> <shift> <late seconds> [no-manager] [no-tree]
//   shift: every property 1 KB and further into its class moves by this much, as after a game update
//   late: the names and objects of the area only come after so many seconds, as when the reader starts at the main menu
using System; using System.Collections.Generic; using System.Globalization; using System.IO; using System.Runtime.InteropServices; using System.Text; using System.Threading;
static class Fake {
  [DllImport("kernel32")] static extern IntPtr VirtualAlloc(IntPtr a, IntPtr n, int type, int prot);
  [DllImport("kernel32")] static extern bool VirtualProtect(IntPtr a, IntPtr n, int prot, out int old);
  const long ROOM = unchecked((long)0xA7A7A7A7A7A7A7A7);
  static long cur, end;
  static long New(int n) { n = (n + 15) & ~15; if (cur + n > end) { int c = Math.Max(64 << 20, n); cur = (long)VirtualAlloc(IntPtr.Zero, (IntPtr)c, 0x3000, 4); end = cur + c; } long r = cur; cur += n; return r; }
  static void Q(long a, long v) { Marshal.WriteInt64((IntPtr)a, v); } static void I(long a, int v) { Marshal.WriteInt32((IntPtr)a, v); } static void B(long a, int v) { Marshal.WriteByte((IntPtr)a, (byte)v); }
  static long RQ(long a) { return Marshal.ReadInt64((IntPtr)a); }
  static void D(long a, params double[] v) { for (int i = 0; i < v.Length; i++) Q(a + 8 * i, BitConverter.DoubleToInt64Bits(v[i])); }
  static void Fl(long a, float v) { Marshal.Copy(BitConverter.GetBytes(v), 0, (IntPtr)a, 4); }
  // names
  static readonly List<long> blocks = new List<long>(); static int ofs = 0; static readonly Dictionary<string, int> ids = new Dictionary<string, int>();
  static int Id(string s) {
    int id; if (ids.TryGetValue(s, out id)) return id;
    if (s.Length > 1000) s = s.Substring(0, 1000); int n = 2 + s.Length + (s.Length & 1);
    if (blocks.Count == 0 || ofs + n > 0x20000) { blocks.Add(New(0x20000)); ofs = 0; }
    long at = blocks[blocks.Count - 1] + ofs; Marshal.WriteInt16((IntPtr)at, (short)(s.Length << 6)); Marshal.Copy(Encoding.ASCII.GetBytes(s), 0, (IntPtr)(at + 2), s.Length);
    id = (blocks.Count - 1) << 16 | ofs / 2; ofs += n; ids[s] = id; return id;
  }
  static void Name(long a, string s) {
    int u = s.LastIndexOf('_'), num; if (u > 0 && u < s.Length - 1 && s[u + 1] != '0' && int.TryParse(s.Substring(u + 1), NumberStyles.None, null, out num) && num < int.MaxValue) { I(a, Id(s.Substring(0, u))); I(a + 4, num + 1); } else I(a, Id(s));
  }
  // objects
  static readonly List<long> objs = new List<long>(); static readonly Dictionary<string, long> byAddr = new Dictionary<string, long>(), byPath = new Dictionary<string, long>(); static readonly Dictionary<string, List<long>> ofClass = new Dictionary<string, List<long>>();
  static long Obj(string cls, long c, string name, long outer, int size) { long o = New(size); Q(o + 0x10, c); Name(o + 0x18, name); Q(o + 0x20, outer); objs.Add(o); if (name.StartsWith("Default__")) return o; List<long> l; if (!ofClass.TryGetValue(cls, out l)) ofClass[cls] = l = new List<long>(); l.Add(o); return o; }
  static readonly Dictionary<string, int> off = new Dictionary<string, int>(); static int shift;
  static int P(string p) { return off[p]; }
  static string Tag(string l, string t) { int i = l.IndexOf(" [" + t + ": ", StringComparison.Ordinal); if (i < 0) return null; i += t.Length + 4; return l.Substring(i, l.IndexOf(']', i) - i); }
  static string Leaf(string path) { int i = path.LastIndexOfAny(new[] { '.', ':' }); return i < 0 ? path : path.Substring(i + 1); }
  static long Comp(string cls, long outer, double[] q, double[] t, double[] s) { long c = Obj(cls, byPath[cls], cls + "_" + (objs.Count + 5), outer, 0x1000); D(c + 0x240, q); D(c + 0x260, t); D(c + 0x280, s); return c; }
  static readonly double[] NOQ = { 0, 0, 0, 1 }, ONE = { 1, 1, 1 };
  static double[] Nums(string[] a, int from, int n) { var r = new double[n]; for (int i = 0; i < n; i++) r[i] = double.Parse(a[from + i], CultureInfo.InvariantCulture); return r; }

  static void Main(string[] a) {
    shift = int.Parse(a[2]); int late = int.Parse(a[3]); bool noManager = Array.IndexOf(a, "no-manager") > 0, noTree = Array.IndexOf(a, "no-tree") > 0;
    // room in our own module for the two things the reader looks for there
    long mod = (long)Marshal.GetHINSTANCE(typeof(Fake).Module); int size = System.Diagnostics.Process.GetCurrentProcess().MainModule.ModuleMemorySize;     int at = 0; for (int i = 0x2000; i + 0x9040 < size && at == 0; i += 0x10) if (Marshal.ReadInt64((IntPtr)(mod + i)) == ROOM && Marshal.ReadInt64((IntPtr)(mod + i + 0x40)) == ROOM) at = i;
    if (at == 0) throw new Exception("no room"); int old; long hole = mod + at; if (!VirtualProtect((IntPtr)hole, (IntPtr)0x9000, 4, out old)) throw new Exception("protect"); for (int i = 0; i < 0x9000; i += 8) Q(hole + i, 0);
    long pool = hole, guo = hole + 0x8800;
    Id("None"); Id("ByteProperty");
    var types = new Dictionary<string, long>(); var last = new Dictionary<string, long>(); var links = new List<string[]>();
    foreach (var l in File.ReadLines(a[0])) {
      if (l.Length < 30 || l[0] != '[') continue; int e = l.IndexOf(']'), sp = l.IndexOf(' ', e + 2), tg = l.IndexOf(" [", sp + 1, StringComparison.Ordinal); if (sp < 0 || tg < 0) continue;
      string id = l.Substring(1, e - 1), cls = l.Substring(e + 2, sp - e - 2), path = l.Substring(sp + 1, tg - sp - 1), o = Tag(l, "o"), owr = Tag(l, "owr");
      if (owr != null) { // a property, after the ones before it in its class
        if (o == null || path[0] != '/' || !byAddr.ContainsKey(owr)) continue; int v = int.Parse(o, NumberStyles.HexNumber); if (v >= 0x400) v += shift;
        long f = New(0x80), t; if (!types.TryGetValue(cls, out t)) { t = New(16); I(t, Id(cls)); types[cls] = t; }
        Q(f + 8, t); Name(f + 0x28, Leaf(path)); I(f + 0x4C, v); if (cls == "BoolProperty") B(f + 0x7B, int.Parse(Tag(l, "bm") ?? "1", NumberStyles.HexNumber));
        long w = byAddr[owr]; if (last.ContainsKey(owr)) Q(last[owr] + 0x20, f); else Q(w + 0x50, f); last[owr] = f; string cp = path.Substring(0, path.LastIndexOf(':')); off[Leaf(cp) + "." + Leaf(path)] = v; continue;
      }
      string c = Tag(l, "c"), or = Tag(l, "or"), sps = Tag(l, "sps"); if (c == null || or == null) continue;
      bool live = path.StartsWith("/Game/Maps/Main.") || path.StartsWith("/Game/Quest_") || path.StartsWith("/Engine/Transient.");
      long b = Obj(cls, 0, path[0] == '/' && cls == "Package" ? path : Leaf(path), 0, live ? 0x1000 + (path.Contains("CameraManager") ? 0x2000 : 0) : 0x60); byAddr[id] = b; if (cls.EndsWith("Class") || cls == "ScriptStruct" || cls == "Package") byPath[Leaf(path)] = b;
      links.Add(new[] { id, c, or, sps });
    }
    foreach (var x in links) { long b = byAddr[x[0]], v; if (byAddr.TryGetValue(x[1], out v)) Q(b + 0x10, v); if (byAddr.TryGetValue(x[2], out v)) Q(b + 0x20, v); if (x[3] != null && byAddr.TryGetValue(x[3], out v)) Q(b + 0x40, v); }
    foreach (var s in new[] { "HitLocationInfo 7C", "ZoneLinkInfo 90", "InventoryItem 28", "TraitInfo 50", "TraitModLevel 2", "RemnantQuestEntityInfo A8" }) { long b = byPath[s.Split(' ')[0]]; I(b + 0x58, int.Parse(s.Split(' ')[1], NumberStyles.HexNumber)); I(b + 0x5C, 8); }

    // the scene
    Func<string, long> one = c => ofClass[c][ofClass[c].Count - 1]; // never a class's Default__
    long gi = one("BP_RemnantGameInstance_C"), lp = one("LocalPlayer"), pc = one("Remnant_PlayerController_C"), cam = one("TPSPlayerCameraManager_C"), me = one("Character_Master_Player_C"), mm = one("ExplorableMinimapManager"), model = one("Explorable_Minimap_Model_C"), cm = one("CharacterManager"), quest = one("Quest_Campaign_Main_C");
    long arr = New(8); Q(arr, lp); Q(gi + P("GameInstance.LocalPlayers"), arr); I(gi + P("GameInstance.LocalPlayers") + 8, 1); Q(lp + P("Player.PlayerController"), pc); Q(pc + P("PlayerController.AcknowledgedPawn"), me); Q(pc + P("PlayerController.PlayerCameraManager"), cam);
    I(quest + P("Quest.ID"), 98); I(quest + P("Quest.Seed"), 777);
    var zs = ofClass["ZoneActor"]; long zone = 0, box = byPath["/Game/Quest_98_Container"]; int zn = 0; foreach (long z in zs) { long o = z; while (RQ(o + 0x20) != 0) o = RQ(o + 0x20); if (o == box) zone = z; } foreach (long z in zs) I(z + P("ZoneActor.ID"), 100 + zn++); I(zone + P("ZoneActor.ID"), 48); I(zone + P("ZoneActor.Players") + 8, 1);
    var pieces = new List<long>(); var chars = new List<long>(); long root = Comp("SceneComponent", model, NOQ, new double[] { 0, 0, -10000 }, ONE);
    long fac = byPath["Faction_Enemy_C"], pkg = RQ(me + 0x20); double[] mine = null;
    foreach (var l in File.ReadAllLines(a[1])) { var w = l.Split(' ');
      if (w[0] == "me") { mine = Nums(w, 1, 3); var yaw = Nums(w, 4, 1)[0]; Q(me + P("Actor.RootComponent"), Comp("SceneComponent", me, NOQ, mine, ONE)); D(cam + P("PlayerCameraManager.CameraCachePrivate") + 0x10, mine[0], mine[1], mine[2] + 100, -5, yaw, 0); Fl(cam + P("PlayerCameraManager.CameraCachePrivate") + 0x40, 80); }
      else if (w[0] == "piece") { long mesh = Obj("StaticMesh", byPath["StaticMesh"], w[1], 0, 0x60), c = Comp("ExplorableStaticMeshComponent", model, Nums(w, 2, 4), Nums(w, 6, 3), Nums(w, 9, 3)); Q(c + P("StaticMeshComponent.StaticMesh"), mesh); pieces.Add(c); }
      else if (w[0] == "mob") { // class, position, health, weak spots
        long c; if (!byPath.TryGetValue(w[1], out c)) { c = Obj("BlueprintGeneratedClass", byPath["BlueprintGeneratedClass"], w[1], 0, 0x80); Q(c + 0x40, byPath["AICharacter"]); byPath[w[1]] = c; }
        long o = Obj(w[1], c, w[1] + "_" + (objs.Count + 7), pkg, 0x2000), hl = New(0x400), hs = New(0x80 * 3); var p = Nums(w, 2, 3); Q(o + P("Actor.RootComponent"), Comp("SceneComponent", o, NOQ, p, ONE));
        Fl(o + P("CharacterGunfire.HealthNormalized"), (float)Nums(w, 5, 1)[0]); Q(o + P("CharacterGunfire.Faction"), fac); Q(o + P("CharacterGunfire.Target"), me); Q(o + P("CharacterGunfire.HitLogComp"), hl); Q(hl + P("HitLogComponent.HitLocations"), hs); I(hl + P("HitLogComponent.HitLocations") + 8, 3);
        Name(hs, "Body"); Name(hs + 0x80, "Head"); B(hs + 0x80 + P("HitLocationInfo.bIsWeakSpot"), 1); Name(hs + 0x100, "BrokenOrb"); B(hs + 0x100 + P("HitLocationInfo.bIsWeakSpot"), 1); B(hs + 0x100 + P("HitLocationInfo.Destroyed"), 1); chars.Add(o); }
    }
    chars.Add(me); long list = New(8 * chars.Count); for (int i = 0; i < chars.Count; i++) Q(list + 8 * i, chars[i]); Q(cm + P("CharacterManager.Characters"), list); I(cm + P("CharacterManager.Characters") + 8, chars.Count); if (!noManager) Q(me + P("CharacterGunfire.CharacterManager"), cm);
    long kids = New(8 * pieces.Count + 8); for (int i = 0; i < pieces.Count; i++) Q(kids + 8 * i, pieces[i]); Q(root + P("SceneComponent.AttachChildren"), kids); I(root + P("SceneComponent.AttachChildren") + 8, pieces.Count);
    Q(mm + P("ExplorableMinimapManager.ExplorableMinimapModel"), model); if (!noTree) Q(model + P("ExplorableMinimapModel.MinimapScene"), root);
    long cap = one("SceneCaptureComponent2D"), rt = New(0x400); D(cap + 0x240, 0, .7071, 0, .7071); D(cap + 0x260, mine[0] / 100, mine[1] / 100, -9900); Fl(cap + P("SceneCaptureComponent2D.FOVAngle"), 30); Q(cap + P("SceneCaptureComponent2D.TextureTarget"), rt); I(rt + P("TextureRenderTarget2D.SizeX"), 512); I(rt + P("TextureRenderTarget2D.SizeX") + 4, 512); Q(mm + P("ExplorableMinimapManager.CameraSceneComponent"), cap);

    long wheel = Obj("Dialog_Radial_C", byPath["Dialog_Radial_C"], "Dialog_Radial_C_9", 0, 0x400);

    // the lists, as the game keeps them: at first what the main menu has
    int n = (objs.Count + 0xFFFF) >> 16; long chunks = New(8 * n); for (int c = 0; c < n; c++) { long ck = New(0x18 << 16); Q(chunks + 8 * c, ck); for (int i = 0; i < 1 << 16 && (c << 16) + i < objs.Count; i++) Q(ck + 0x18 * i, objs[(c << 16) + i]); }
    int first = late > 0 ? 20000 : objs.Count, firstBlocks = late > 0 ? Math.Min(blocks.Count, 12) : blocks.Count;
    Action<int, int> show = (cnt, bl) => { for (int i = 0; i < bl; i++) Q(pool + 8 * i, blocks[i]); I(guo + 0x20, objs.Count); I(guo + 0x24, cnt); I(guo + 0x28, n); I(guo + 0x2C, (cnt + 0xFFFF) >> 16); Q(guo + 0x10, chunks); };
    show(first, firstBlocks); Console.WriteLine("ready objects " + objs.Count + " names " + ids.Count + " blocks " + blocks.Count + " guo " + guo.ToString("X")); Console.Out.Flush();
    if (late > 0) { Thread.Sleep(late * 1000); show(objs.Count, blocks.Count); }
    // what you own: a material (3 of it), another all used up, a weapon, a prism
    long bag = New(4 * 0x28), inv = ofClass["RemnantPlayerInventoryComponent"].Find(x => RQ(x + 0x20) == me); string[] own = { "Material_HexWreath_C", "Material_SoulSliver_C", "Weapon_Nightfall_C", "PrismOfVoracity_C" };
    for (int i = 0; i < 4; i++) { long bp; if (!byPath.TryGetValue(own[i], out bp)) bp = Obj("BlueprintGeneratedClass", byPath["BlueprintGeneratedClass"], own[i], 0, 0x80); long inst = i == 3 ? Obj("PrismStoneInstanceData", byPath["PrismStoneInstanceData"], "Prism", me, 0x100) : New(0x80); I(inst + P("ItemInstanceData.Quantity"), i == 0 ? 3 : 0); Q(bag + i * 0x28 + P("InventoryItem.ItemBP"), bp); Q(bag + i * 0x28 + P("InventoryItem.InstanceData"), inst);
      I(bag + i * 0x28 + P("InventoryItem.EquipmentSlotIndex"), i == 2 ? 1 : -1); if (i == 2) B(inst + P("ItemInstanceData.Level"), 7); // the weapon: +7, in your hands
      if (i == 3) { long sg = New(2 * 0x28); Name(sg, "ModDuration"); I(sg + 8, 6); Name(sg + 0x28, "SkillDuration"); I(sg + 0x30, 2); Q(inst + P("PrismStoneInstanceData.CurrentSegments"), sg); I(inst + P("PrismStoneInstanceData.CurrentSegments") + 8, 2); B(inst + P("PrismStoneInstanceData.PendingRoll"), 1); Fl(inst + P("PrismStoneInstanceData.PendingExperience"), 7000); } } // two bonuses on it, three choices waiting
    // your traits: 5 points in one and 3 more from the archetype, the archetype's own level, 9 points ever earned (4 left)
    long tc = byPath["RemnantTraitsComponent"], tr = Obj("RemnantTraitsComponent", tc, "Traits", me, 0x1000), tl = New(2 * 0x50), up = New(16); string[] know = { "Trait_Vigor_C", "Archetype_Hunter_C" };
    for (int i = 0; i < 2; i++) { long bp; if (!byPath.TryGetValue(know[i], out bp)) bp = Obj("BlueprintGeneratedClass", byPath["BlueprintGeneratedClass"], know[i], 0, 0x80); Q(tl + i * 0x50 + P("TraitInfo.TraitBP"), bp); I(tl + i * 0x50 + P("TraitInfo.Level"), i == 0 ? 5 : 9); }
    B(up + P("TraitModLevel.Level"), 3); Q(tl + P("TraitInfo.LevelMods"), up); I(tl + P("TraitInfo.LevelMods") + 8, 1); Q(tr + P("TraitsComponent.Traits"), tl); I(tr + P("TraitsComponent.Traits") + 8, 2); I(tr + P("TraitsComponent.TraitPoints"), 9); Q(me + P("Character_Master_Player_Base_C.Traits"), tr);
    Q(me + P("CharacterGunfire.CachedInventory"), inv); Q(inv + P("InventoryComponent.Items"), bag); I(inv + P("InventoryComponent.Items") + 8, 4);
    // the game's list of open screens, in turns: none, the menu, the item wheel (you play on with it)
    long hud = one("TPSHud_C"), open = New(8), menu = one("Dialog_InGameMenu_C"), stack = hud + P("UIHud.UIActorStack"); Q(pc + P("PlayerController.MyHUD"), hud); Q(stack, open);
    for (int i = 0; ; i++) { if (i % 3 > 0) Q(open, i % 3 == 1 ? menu : wheel); I(stack + 8, i % 3 == 0 ? 0 : 1); Thread.Sleep(3000); }
  }
}
