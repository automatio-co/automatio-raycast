# Tries the extension in Raycast for Windows on a throwaway machine.
$ErrorActionPreference = 'Continue'; New-Item -ItemType Directory -Force out | Out-Null
Add-Type -AssemblyName System.Windows.Forms, System.Drawing
$script:n = 0
function Shot($name) { $script:n++; $b = [Windows.Forms.SystemInformation]::VirtualScreen
  $i = New-Object Drawing.Bitmap $b.Width, $b.Height; $g = [Drawing.Graphics]::FromImage($i)
  $g.CopyFromScreen($b.X, $b.Y, 0, 0, $i.Size); $i.Save("$PWD\out\$('{0:d2}' -f $script:n)-$name.png") }
Get-ComputerInfo OsName, OsVersion | Out-String
winget --version
winget install --id 9PFXXSHC64H3 --source msstore --accept-package-agreements --accept-source-agreements --disable-interactivity 2>&1 | Select-Object -Last 15
Get-AppxPackage *raycast* | Format-List Name, Version, PackageFamilyName, Status, InstallLocation | Out-String
Get-StartApps | Where-Object Name -match raycast | Out-String
$c = 'automatio\src\lib\client.ts'
(Get-Content $c -Raw).Replace('"https://automatio.ai";', '"http://127.0.0.1:8787";') | Set-Content $c -NoNewline
Start-Process node 'shots/replay.mjs' -RedirectStandardOutput out\replay.log -WindowStyle Hidden
Push-Location automatio; npm ci --silent; npx ray --version; npx ray build 2>&1 | Select-Object -Last 4; Pop-Location
$app = (Get-StartApps | Where-Object Name -match raycast | Select-Object -First 1).AppID
if ($app) {
  Start-Process "shell:AppsFolder\$app"; Start-Sleep 20; Shot started
  Start-Process cmd '/c npx ray develop > ..\out\dev.log 2>&1' -WorkingDirectory "$PWD\automatio" -WindowStyle Hidden; Start-Sleep 30; Shot develop
  Start-Process 'raycast://extensions/automatio/automatio/search-web?arguments=%7B%22query%22%3A%22heat%20pumps%20in%20cold%20climates%20efficiency%22%7D'; Start-Sleep 8; Shot link
  Get-Process | Where-Object Name -match raycast | Format-Table Name, MainWindowTitle | Out-String
  Get-Content out\dev.log -Tail 20; Get-Content out\replay.log
}
exit 0
