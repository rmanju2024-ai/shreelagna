$ErrorActionPreference = "Stop"
$p = Join-Path $PSScriptRoot "..\android\app\src\main\AndroidManifest.xml"
if (-not (Test-Path $p)) { exit 0 }
$full = (Resolve-Path $p).Path
$t = [IO.File]::ReadAllText($full)

# A previous patch inserted permissions before <manifest>, where xmlns:android is not bound.
$t = [regex]::Replace(
  $t,
  '(?s)^(.*?)(<manifest\b)',
  {
    param($m)
    $head = [regex]::Replace($m.Groups[1].Value, '(?m)^\s*<uses-permission\b[^>]*/>\s*\r?\n?', '')
    $head + $m.Groups[2].Value
  },
  1
)

$perms = @(
  "android.permission.POST_NOTIFICATIONS",
  "android.permission.RECORD_AUDIO",
  "android.permission.MODIFY_AUDIO_SETTINGS"
)
$add = ""
foreach ($perm in $perms) {
  if ($t -notmatch [regex]::Escape($perm)) {
    $add += "    <uses-permission android:name=`"$perm`" />`r`n"
  }
}
if ($add.Length -eq 0) {
  [IO.File]::WriteAllText($full, $t)
  exit 0
}

$m = [regex]::Match($t, '<manifest\b[^>]*>')
if (-not $m.Success) { throw "AndroidManifest.xml has no <manifest> tag." }
$t = $t.Insert($m.Index + $m.Length, "`r`n" + $add)
[IO.File]::WriteAllText($full, $t)
