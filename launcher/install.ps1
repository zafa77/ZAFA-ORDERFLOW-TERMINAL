# ZAFA: one-time setup on Windows. Puts a "ZAFA" shortcut on the Desktop (and optionally in Startup),
# makes the tray icon file and, with -Kit, remembers where the Rithmic R|Protocol "proto" folder is.
# Usage (from the ZAFA folder):  powershell -ExecutionPolicy Bypass -File launcher\install.ps1 [-Kit "E:\...\proto"] [-Startup]
param([string]$Kit='',[switch]$Startup)
$ErrorActionPreference='Stop'
$Root=Split-Path -Parent $PSScriptRoot
$Data=Join-Path $env:APPDATA 'ZAFA'
New-Item -ItemType Directory -Force -Path (Join-Path $Data 'logs')|Out-Null
Add-Type -AssemblyName System.Drawing

# tray / shortcut icon
$ico=Join-Path $Data 'zafa.ico'
$b=New-Object System.Drawing.Bitmap 64,64;$g=[System.Drawing.Graphics]::FromImage($b);$g.SmoothingMode='AntiAlias';$g.TextRenderingHint='AntiAliasGridFit'
$g.FillEllipse((New-Object System.Drawing.SolidBrush ([System.Drawing.Color]::FromArgb(255,255,106,77))),2,2,60,60)
$f=New-Object System.Drawing.Font('Segoe UI',30,[System.Drawing.FontStyle]::Bold);$sf=New-Object System.Drawing.StringFormat;$sf.Alignment='Center';$sf.LineAlignment='Center'
$g.DrawString('Z',$f,[System.Drawing.Brushes]::White,(New-Object System.Drawing.RectangleF(0,2,64,64)),$sf);$g.Dispose()
$icon=[System.Drawing.Icon]::FromHandle($b.GetHicon());$fs=[System.IO.File]::Create($ico);$icon.Save($fs);$fs.Close()

# settings: only the kit path (no passwords)
$cfgFile=Join-Path $Data 'launcher.json'
$cfg=[ordered]@{kit='';port=8770;approved=$false;ctraderLive=$false;openOnStart=$true}
if(Test-Path $cfgFile){try{$j=Get-Content $cfgFile -Raw -Encoding UTF8|ConvertFrom-Json;foreach($p in $j.PSObject.Properties){$cfg[$p.Name]=$p.Value}}catch{}}
if($Kit){
  if(-not (Test-Path -LiteralPath $Kit) -or @(Get-ChildItem -LiteralPath $Kit -Filter *.proto).Count -eq 0){throw "No .proto files in $Kit"}
  $cfg.kit=(Resolve-Path -LiteralPath $Kit).Path
}
$cfg|ConvertTo-Json|Set-Content -Path $cfgFile -Encoding UTF8

function New-Lnk($path){
  $sh=New-Object -ComObject WScript.Shell;$l=$sh.CreateShortcut($path)
  $l.TargetPath=Join-Path $env:SystemRoot 'System32\wscript.exe';$l.Arguments='"'+(Join-Path $PSScriptRoot 'ZAFA.vbs')+'"'
  $l.WorkingDirectory=$Root;$l.IconLocation=$ico;$l.Description='ZAFA · porneste conectorul local si deschide terminalul';$l.Save()
}
$desk=Join-Path ([Environment]::GetFolderPath('Desktop')) 'ZAFA.lnk';New-Lnk $desk
Write-Output "Desktop shortcut: $desk"
if($Startup){$st=Join-Path ([Environment]::GetFolderPath('Startup')) 'ZAFA.lnk';New-Lnk $st;Write-Output "Starts with Windows: $st"}
Write-Output ("Rithmic kit: "+$(if($cfg.kit){$cfg.kit}else{'not set (cTrader only until you choose it from the tray icon)'}))
