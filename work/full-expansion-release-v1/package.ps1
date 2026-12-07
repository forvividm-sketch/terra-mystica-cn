$ErrorActionPreference = 'Stop'
Add-Type -AssemblyName System.IO.Compression.FileSystem

$work = $PSScriptRoot
$repo = (Get-Item (Join-Path $work '..\..')).FullName
$releaseName = '神秘大地_全扩中文桌面版_2026-12-05'
$stageRoot = Join-Path $work 'stage'
$stage = Join-Path $stageRoot '神秘大地'
$unpack = Join-Path $work 'unpacked'
$zip = Join-Path $work "$releaseName.zip"
$outDir = Join-Path $repo "outputs\$releaseName"
$hadLegacyOut = Test-Path -LiteralPath (Join-Path $repo 'outputs\五人双扩_2026-11-30_113005\开局棋谱.json')

foreach ($dir in @($stageRoot, $unpack, $zip, $outDir)) {
  if (Test-Path -LiteralPath $dir) { Remove-Item -LiteralPath $dir -Recurse -Force }
}
[void][IO.Directory]::CreateDirectory($stage)
$utf8 = New-Object System.Text.UTF8Encoding($false)

function Get-RelPath([string]$baseDir, [string]$fullPath) {
  $b = $baseDir.TrimEnd('\', '/') + '\'
  if (!$fullPath.StartsWith($b, [StringComparison]::OrdinalIgnoreCase)) {
    throw "Path outside base directory: $fullPath"
  }
  return $fullPath.Substring($b.Length).Replace('\', '/')
}

$assets = 'game/assets/classic-v1.0.1'
$manifest = Get-Content -LiteralPath "$repo\$assets\manifest.json" -Raw -Encoding UTF8 | ConvertFrom-Json
if ($manifest.entries.Count -ne 144) { throw 'Unexpected art manifest count' }
$extraManifest = Get-Content -LiteralPath "$repo\$assets\extra-manifest.json" -Raw -Encoding UTF8 | ConvertFrom-Json
if ($extraManifest.entries.Count -lt 60) { throw 'Unexpected extra art manifest count' }

$files = @(
  'game/index.html', 'game/src/art.js', 'game/src/hex-board.js', 'game/ART_SOURCES.md',
  "$assets/catalog.js", "$assets/manifest.json", "$assets/extra-manifest.json",
  'game/启动局域网房间.cmd', 'game/管理局域网存档.cmd'
)
foreach ($row in $manifest.entries) {
  foreach ($pair in @(@($row.sourceFile, $row.sha256), @($row.sprite, $row.spriteSha256))) {
    $rel = "$assets/$($pair[0])"
    $actual = (Get-FileHash -LiteralPath "$repo\$rel" -Algorithm SHA256).Hash.ToLowerInvariant()
    if ($rel -match '\.\.|:' -or $actual -ne $pair[1].ToLowerInvariant()) {
      throw "Invalid asset hash: $rel"
    }
    $files += $rel
  }
}
foreach ($row in $extraManifest.entries) {
  $rel = "$assets/$($row.sprite)"
  $actual = (Get-FileHash -LiteralPath "$repo\$rel" -Algorithm SHA256).Hash.ToLowerInvariant()
  if ($rel -match '\.\.|:' -or $actual -ne $row.spriteSha256.ToLowerInvariant()) {
    throw "Invalid extra asset hash: $rel"
  }
  $files += $rel
}

foreach ($slice in @('build-leech-v1', 'frontier-v2')) {
  $html = "game/slices/$slice/index.html"
  $files += $html
  $content = Get-Content -LiteralPath "$repo\$html" -Raw -Encoding UTF8
  foreach ($m in [regex]::Matches($content, '(?:src|href)="([^"]+\.(?:js|css))"')) {
    $source = (Get-Item -LiteralPath "$repo\game\slices\$slice\$($m.Groups[1].Value)").FullName
    $rel = Get-RelPath $repo $source
    if (!$rel.StartsWith('game/')) { throw "Asset outside game directory: $rel" }
    $files += $rel
  }
}
foreach ($module in @('host', 'room-library', 'room-store', 'room-transfer', 'room-menu')) {
  $files += "game/lan/$module.cjs"
}

$runtime = @($files | Sort-Object -Unique)
foreach ($required in @('special-landscapes.js', 'fan-factions-base.js', 'fan-factions-fi.js', 'llm-bot.js', 'tabletop-fx.js', 'term-data.js', 'term-help.js', 'faction-help.js', 'cult-help.js')) {
  if ("game/slices/frontier-v2/$required" -notin $runtime) {
    throw "Missing required module in published game entry: $required"
  }
}

foreach ($rel in $runtime) {
  $dest = Join-Path $stage ($rel.Replace('/', '\'))
  [void][IO.Directory]::CreateDirectory([IO.Path]::GetDirectoryName($dest))
  [IO.File]::Copy((Join-Path $repo ($rel.Replace('/', '\'))), $dest)
}

foreach ($launcher in @('启动局域网房间', '管理局域网存档')) {
  $src = [IO.File]::ReadAllText((Join-Path $stage "game\$launcher.cmd"))
  if (!$src.Contains('%~dp0lan\')) { throw "Unexpected path in $launcher" }
  $patched = ($src.Replace('%~dp0lan\', '%~dp0game\lan\') -replace '\r?\n', "`r`n")
  [IO.File]::WriteAllText((Join-Path $stage "$launcher.cmd"), $patched, [Text.Encoding]::ASCII)
}
[IO.File]::WriteAllLines((Join-Path $stage '打开单机游戏.cmd'), @('@echo off', 'start "" "%~dp0game\index.html"'), [Text.Encoding]::ASCII)

[IO.File]::Copy((Join-Path $work '开局与联机说明.md'), (Join-Path $stage '开局与联机说明.md'))
[IO.File]::Copy((Join-Path $work '开局与联机说明.html'), (Join-Path $stage '开局与联机说明.html'))

function Get-FilesByHash([string]$dir) {
  @(Get-ChildItem -LiteralPath $dir -File -Recurse | ForEach-Object {
    [ordered]@{
      path = Get-RelPath $dir $_.FullName
      sha256 = (Get-FileHash -LiteralPath $_.FullName -Algorithm SHA256).Hash.ToLowerInvariant()
    }
  } | Sort-Object { $_.path })
}

$checks = @(Get-FilesByHash $stage)
[IO.File]::WriteAllText((Join-Path $stage '文件校验.json'), ($checks | ConvertTo-Json -Depth 3), $utf8)

[IO.Compression.ZipFile]::CreateFromDirectory($stage, $zip, [IO.Compression.CompressionLevel]::Optimal, $true, $utf8)
[IO.Compression.ZipFile]::ExtractToDirectory($zip, $unpack, $utf8)

$beforeJson = @(Get-FilesByHash $stage) | ConvertTo-Json -Compress
$afterJson = @(Get-FilesByHash (Join-Path $unpack '神秘大地')) | ConvertTo-Json -Compress
if ($beforeJson -cne $afterJson) { throw 'Extracted archive bytes differ from staged files' }

foreach ($rel in $runtime) {
  $h1 = (Get-FileHash -LiteralPath (Join-Path $repo ($rel.Replace('/', '\'))) -Algorithm SHA256).Hash
  $h2 = (Get-FileHash -LiteralPath (Join-Path $unpack ("神秘大地\" + $rel.Replace('/', '\'))) -Algorithm SHA256).Hash
  if ($h1 -ne $h2) { throw "Runtime byte mismatch: $rel" }
}

# Verify previous release packages remain untouched when present
if ($hadLegacyOut -and -not (Test-Path -LiteralPath (Join-Path $repo 'outputs\五人双扩_2026-11-30_113005\开局棋谱.json'))) {
  throw 'Existing release folder outputs\五人双扩_2026-11-30_113005 missing'
}

[void][IO.Directory]::CreateDirectory($outDir)
[IO.File]::Copy($zip, (Join-Path $outDir "$releaseName.zip"))
[IO.File]::Copy((Join-Path $work '开局与联机说明.html'), (Join-Path $outDir '开局与联机说明.html'))
$zipHash = (Get-FileHash -LiteralPath (Join-Path $outDir "$releaseName.zip") -Algorithm SHA256).Hash.ToLowerInvariant()
[IO.File]::WriteAllText((Join-Path $outDir 'SHA256.txt'), "$zipHash  $releaseName.zip`n", $utf8)

[pscustomobject]@{
  release = $releaseName
  runtimeFiles = $runtime.Count
  totalPackagedFiles = $checks.Count + 1
  zipBytes = (Get-Item (Join-Path $outDir "$releaseName.zip")).Length
  sha256 = $zipHash
  outputDir = $outDir
} | ConvertTo-Json
