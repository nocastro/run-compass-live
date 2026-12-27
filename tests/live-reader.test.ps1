# Runs reader/live-reader.ps1 against a stand-in for the game (tests/fake-game.cs) and checks what it says. The game must be closed.
# Needs a UE4SS object dump of the game (UE4SS_ObjectDump.txt, Ctrl+J in the game with UE4SS) and data.
#   powershell -ExecutionPolicy Bypass -File tests\live-reader.test.ps1 -Dump "<game>\Remnant2\Binaries\Win64\UE4SS_ObjectDump.txt"
param([Parameter(Mandatory = $true)][string]$Dump, [string]$Keep = "")
$ErrorActionPreference = "Stop"; $root = Split-Path $PSScriptRoot
if (Get-Process Remnant2* -ErrorAction SilentlyContinue) { throw "close the game first" }
if (Get-Process electron, "Run Compass*" -ErrorAction SilentlyContinue) { throw "close Run Compass first: it would take the stand-in for the game" }
$tmp = Join-Path $env:TEMP ("runcompass-fake-" + [guid]::NewGuid()); New-Item -ItemType Directory $tmp | Out-Null
$exe = Join-Path $tmp "Remnant2-Win64-Shipping.exe"; $scene = Join-Path $tmp "scene.txt"; $res = Join-Path $tmp "room.bin"
[IO.File]::WriteAllBytes($res, [byte[]](, 0xA7 * 65536))
& "$env:WINDIR\Microsoft.NET\Framework64\v4.0.30319\csc.exe" /nologo /platform:x64 "/out:$exe" "/resource:$res" (Join-Path $PSScriptRoot "fake-game.cs"); if ($LASTEXITCODE) { throw "fake-game.cs doesn't compile" }
# the scene: every floor piece of the Labyrinth, and one of each enemy the game's tables know, around you
$ci = [Globalization.CultureInfo]::InvariantCulture; $lines = New-Object Collections.Generic.List[string]; $lines.Add("me 1000 2000 95 30")
$meshes = [regex]::Matches([IO.File]::ReadAllText("$root\data\map.json"), '"(SM_MM_Labyrinth_Main_\d+)"') | ForEach-Object { $_.Groups[1].Value }
foreach ($n in $meshes) { $lines.Add("piece $n 0 0 0 1 0 0 -10000 0.01 0.01 0.01") }
$classes = (ConvertFrom-Json ([IO.File]::ReadAllText("$root\data\enemies.json"))).classes.PSObject.Properties.Name; $i = 0
foreach ($c in $classes) { $lines.Add([string]::Format($ci, "mob {0} {1:0.##} {2:0.##} 95 0.75", $c, 1000 + 3000 * [Math]::Cos($i), 2000 + 3000 * [Math]::Sin($i))); $i++ }
[IO.File]::WriteAllLines($scene, $lines)
$failed = 0; function Check($ok, $what) { if ($ok) { "  ok    $what" } else { $script:failed++; "  WRONG $what" } }
function Try-Reader($title, $shift, $late, $flags) {
  $title; $out = Join-Path $tmp "RunCompassLive.json"; $said = Join-Path $tmp "said.txt"; $err = Join-Path $tmp "err.txt"; $ready = Join-Path $tmp "ready.txt"
  Get-ChildItem $tmp -Filter "RunCompass*" | Remove-Item; Remove-Item $said, $ready -ErrorAction SilentlyContinue
  $g = Start-Process $exe -ArgumentList "`"$Dump`" `"$scene`" $shift $late $flags" -WindowStyle Hidden -PassThru -RedirectStandardOutput $ready
  try {
    for ($k = 0; $k -lt 180 -and -not ((Test-Path $ready) -and (Get-Item $ready).Length); $k++) { Start-Sleep 1; if ($g.HasExited) { throw "the stand-in stopped" } }
    $r = Start-Process powershell.exe -ArgumentList "-NoProfile -NonInteractive -ExecutionPolicy Bypass -File `"$root\reader\live-reader.ps1`" -Out `"$out`"" -WindowStyle Hidden -PassThru -RedirectStandardOutput $said -RedirectStandardError $err
    Start-Sleep (45 + $late)
  } finally { Stop-Process -Id $g.Id -ErrorAction SilentlyContinue }
  if (-not $r.WaitForExit(15000)) { Check $false "the reader stops with the game"; Stop-Process -Id $r.Id } else { Check $true "the reader stops with the game" }
  $all = [IO.File]::ReadAllLines($said); $last = @{}; $count = @{}; foreach ($l in $all) { if ($l -match '^\{"t":"(\w+)"') { $last[$Matches[1]] = $l; $count[$Matches[1]]++ } }
  $json = @{}; foreach ($t in @($last.Keys)) { $json[$t] = ConvertFrom-Json $last[$t] }
  Check ($json.nav -and $json.nav.me[0] -eq 1000 -and $json.nav.me[1] -eq 2000 -and $json.nav.cam[4] -eq 30 -and $json.nav.cam[6] -eq 80) "position and camera ($($count.nav) lines)"
  Check ($json.nav -and $json.nav.mm.Count -eq 10 -and $json.nav.mm[8] -eq 512) "the minimap's camera"
  $on = @($all -match '^\{"t":"nav".*"menu":1[,}]').Count; $off = @($all -match '^\{"t":"nav".*"menu":0[,}]').Count; Check ($on -gt 50 -and $off -gt 1.5 * $on -and $on + $off -eq $count.nav) "a menu open ($on lines); none, or the item wheel ($off)"
  Check ($json.map -and $json.map.zone -eq 48 -and $json.map.pieces.Count -eq $meshes.Count) "the area's pieces: $($json.map.pieces.Count) of $($meshes.Count)"
  Check ($json.mon -and $json.mon.list.Count -eq $classes.Count) "enemies: $($json.mon.list.Count) of $($classes.Count)"
  Check ($json.mon -and @($json.mon.list | Where-Object { $_.f -eq "Faction_Enemy_C" -and $_.hp -eq 0.75 -and $_.on -eq 1 -and "$($_.w)" -eq "Head" }).Count -eq $classes.Count) "their health, faction, target and unbroken weak spot"
  $live = if (Test-Path $out) { ConvertFrom-Json ([IO.File]::ReadAllText($out)) }; Check ($live -and $live.here -eq 48 -and $live.meta.props.Seed -eq 777) "the world and area in RunCompassLive.json"
  Check ($live -and $live.have.Material_HexWreath -eq 3 -and $live.have.Weapon_Nightfall -eq 1 -and -not $live.have.Material_SoulSliver) "what you own: $($live.have | ConvertTo-Json -Compress)"
  $g2 = $live.gear; Check ($g2 -and $g2.lv.Weapon_Nightfall -eq 7 -and "$($g2.on)" -eq "Weapon_Nightfall" -and "$($g2.traits.Trait_Vigor)" -eq "5 3" -and "$($g2.traits.Archetype_Hunter)" -eq "9 0" -and $g2.points -eq 4) "how far it is: $($g2 | ConvertTo-Json -Compress)"
  $pr = $g2.prisms.PrismOfVoracity; Check ($pr -and $pr.roll -eq 1 -and $pr.xp -eq 7000 -and "$($pr.seg[0]) $($pr.seg[1])" -eq "ModDuration 6 SkillDuration 2") "the prism: $($pr | ConvertTo-Json -Compress)"
  "  --- RunCompassReader-check.txt"; Get-Content (Join-Path $tmp "RunCompassReader-check.txt") -ErrorAction SilentlyContinue | Select-Object -First 6 | ForEach-Object { "  $_" }
  $log = Join-Path $tmp "RunCompassReader.log"; if (Test-Path $log) { "  --- RunCompassReader.log"; Get-Content $log | ForEach-Object { "  $_" } }
  if ($Keep) { Copy-Item (Join-Path $tmp "RunCompassReader-sample.jsonl") $Keep -Force }
}
try {
  Try-Reader "1. as the game is today, no UE4SS" 0 0 ""
  Try-Reader "2. reader started at the main menu; the area loads later" 0 20 ""
  Try-Reader "3. after an update that moved everything by 0x20" 32 0 ""
  Try-Reader "4. enemies' manager and the map's tree not where expected" 0 0 "no-manager no-tree"
} finally { Remove-Item $tmp -Recurse -Force -ErrorAction SilentlyContinue }
if ($failed) { "$failed WRONG"; exit 1 } else { "All good" }
