# Reads Remnant 2's memory from outside (read only). The world you're in goes to the file -Out; where you are, the camera,
# enemies, marks and the map go to standard output as JSON lines. Started by src/main.js while the game runs; stops with it.
# Finds the game's lists of names and objects by itself: nothing has to be installed in the game.
param([Parameter(Mandatory = $true)][string]$Out)
$ErrorActionPreference = "Stop"

$mutex = New-Object System.Threading.Mutex($false, "Local\RunCompassLiveReader")
if (-not $mutex.WaitOne(0)) { exit 0 } # already running

Add-Type -Path (Join-Path $PSScriptRoot "RemnantMemory.cs")
$game = Get-Process Remnant2-Win64-Shipping -ErrorAction SilentlyContinue | Select-Object -First 1
if (-not $game) { exit 0 }
[Front]::Start("Remnant2", 0) # which program is in front, for the overlay

# where the game keeps its names and objects: found by their shape in its memory. If that fails, UE4SS (when it's there) logs the objects' place
$log = Join-Path (Split-Path $game.MainModule.FileName) "UE4SS.log"
$errLog = Join-Path (Split-Path $Out) "RunCompassReader.log"; $lastErr = ""
$mem = New-Object RemnantMemory($game); $guo = 0L; $named = $false
for ($i = 0; -not $guo; $i++) {
  if (-not $named) { $named = $mem.FindNames() }
  if ($named) { $guo = $mem.FindObjects() }
  if ($named -and -not $guo -and (Test-Path $log) -and (Get-Item $log).LastWriteTime -ge $game.StartTime.AddSeconds(-5)) {
    $m = Select-String $log -Pattern 'Found GUObjectArray: 0x([0-9a-fA-F]+)' | Select-Object -Last 1
    if ($m) { $at = [Convert]::ToInt64($m.Matches[0].Groups[1].Value, 16); if ($mem.IsObjects($at)) { $guo = $at } }
  }
  if ($guo) { break }
  if ($game.HasExited) { exit 0 }
  if ($i -ge 60) { Add-Content -Path $errLog -Value "$(Get-Date -Format s) the game's $(if ($named) { 'objects' } else { 'names' }) weren't found in its memory" -Encoding utf8; exit 1 }
  Start-Sleep 5
}
$reader = New-Object LiveReader($mem, $guo)
$streaming = $false
$started = [DateTimeOffset]::new($game.StartTime).ToUnixTimeSeconds()
# the way everyone in your game walked, per world: the markers guide along it
$reader.TrailFile((Join-Path (Split-Path $Out) "RunCompassReader-trail.txt"))

# areas you've been in, kept between times (the game doesn't tell a guest)
$visitedFile = Join-Path (Split-Path $Out) "RunCompassReader-visited.txt"
$visited = New-Object 'System.Collections.Generic.HashSet[string]'
if (Test-Path $visitedFile) { Get-Content $visitedFile | ForEach-Object { [void]$visited.Add($_) } }
$utf8 = New-Object System.Text.UTF8Encoding($false)
$written = ""

# the game's texts in the language it shows, so names in Run Compass follow it. Its language: the one chosen in the game
# (GameUserSettings.ini [Internationalization] Culture), else Windows' own, like Unreal does; English when the texts say so
$textFile = Join-Path (Split-Path $Out) "RunCompassText.json"
function Write-Texts {
  $texts = $mem.Texts(); if ($texts.Count -lt 1000) { return "" }
  $culture = [Globalization.CultureInfo]::CurrentUICulture.Name
  $ini = Join-Path $env:LOCALAPPDATA "Remnant2\Saved\Config\Windows\GameUserSettings.ini"
  if (Test-Path $ini) { $c = Select-String $ini -Pattern '^\s*Culture\s*=\s*(\S+)' | Select-Object -First 1; if ($c) { $culture = $c.Matches[0].Groups[1].Value } }
  $probe = [RemnantMemory]::TextHash("Forlorn Coast")
  if ($texts.ContainsKey($probe) -and $texts[$probe] -eq "Forlorn Coast") { $culture = "en" }
  $sample = if ($texts.ContainsKey($probe)) { $texts[$probe] } else { "" }
  [IO.File]::WriteAllText("$textFile.tmp", [RemnantMemory]::TextsJson($texts, $culture), $utf8)
  if (Test-Path $textFile) { [IO.File]::Replace("$textFile.tmp", $textFile, [NullString]::Value) } else { [IO.File]::Move("$textFile.tmp", $textFile) }
  return "$culture|$sample"
}
$textsAt = [DateTime]::MinValue; $textsWere = ""
$slowAt = [DateTime]::MinValue; $trailAt = [DateTime]::MinValue; $monAt = [DateTime]::MinValue
$stdout = [Console]::Out
# how it's going, for whoever looks into a problem: what was found (check) and a few of the lines sent, to play them back (sample)
$checkFile = Join-Path (Split-Path $Out) "RunCompassReader-check.txt"; $checkAt = [DateTime]::MinValue; $checkWas = ""; $checkFrom = Get-Date -Format s
$sampleFile = Join-Path (Split-Path $Out) "RunCompassReader-sample.jsonl"; $sampleLeft = 4MB; $mapWas = 0; $uiWas = ""
[IO.File]::WriteAllText($sampleFile, "", $utf8)
function Save-Sample($line) { if ($line -and $line.Length -lt $script:sampleLeft) { $script:sampleLeft -= $line.Length; [IO.File]::AppendAllText($sampleFile, "$line`n", $utf8) } }

while (-not $game.HasExited) {
  try {
    $now = Get-Date
    if ($now -ge $slowAt) { # once a second: the world, and what's marked around you
      $slowAt = $now.AddSeconds(1)
      if (-not $reader.Fresh()) { $reader.Scan() }
      $n = $visited.Count
      $json = $reader.Json($started, $visited)
      if ($visited.Count -ne $n) { [IO.File]::WriteAllLines($visitedFile, [string[]]@($visited), $utf8) }
      if ($json -and $json -ne $written) {
        $tmp = "$Out.tmp"
        [IO.File]::WriteAllText($tmp, $json, $utf8)
        if (Test-Path $Out) { [IO.File]::Replace($tmp, $Out, [NullString]::Value) } else { [IO.File]::Move($tmp, $Out) }
        $written = $json
      }
      $poi = $reader.Pois(); $stdout.WriteLine($poi)
      if ($now -ge $trailAt) { $trailAt = $now.AddSeconds(10); $reader.TrailAgain(); $reader.MapAgain() }
      $map = $reader.Map(); if ($map) { $stdout.WriteLine($map); $mapKey = $map.GetHashCode(); if ($mapKey -ne $mapWas) { $mapWas = $mapKey; Save-Sample $map } }
      $reader.Track(); $tr = $reader.Trail(); if ($tr) { $stdout.WriteLine($tr) }
      if ($now -ge $checkAt) {
        $checkAt = $now.AddSeconds(10); $check = $reader.Check(); Save-Sample $poi; Save-Sample $reader.Frame(); Save-Sample $reader.Monsters()
        if ($check -ne $checkWas) { $checkWas = $check; [IO.File]::WriteAllText($checkFile, "game started $($game.StartTime.ToString('s')), reader $checkFrom, written $(Get-Date -Format s)`n$check", $utf8) }
      }
      if ($now -ge $textsAt) { $textsAt = $now.AddMinutes(2); $w = Write-Texts; if ($w) { $textsWere = $w } }
    }
    if ($now -ge $monAt) { $monAt = $now.AddMilliseconds(200); $mon = $reader.Monsters(); if ($mon) { $stdout.WriteLine($mon) } } # who's around you: 5 times a second
    $frame = $reader.Frame()
    if ($frame) { if (-not $streaming) { $streaming = $true; $reader.Stream(10) } $ui = $reader.Screen(); if ($ui) { $stdout.WriteLine($ui); $uiKey = $ui -replace ',"(r|in)":\[[^\]]*\]'; if ($uiKey -ne $uiWas) { $uiWas = $uiKey; Save-Sample $ui } } } # what the game's open screen shows
    $stdout.Flush()
  } catch { # loading, or memory moved under us: try again; a new kind of failure goes in the log
    $e = "$($_.Exception.Message) (line $($_.InvocationInfo.ScriptLineNumber))"
    if ($e -ne $lastErr) { $lastErr = $e; Add-Content -Path $errLog -Value "$(Get-Date -Format s) $e" -Encoding utf8 }
    Start-Sleep 2
  }
  Start-Sleep -Milliseconds 30
}
$mem.Close()