# ZAFA launcher (Windows): starts the local ZAFA Bridge without a console window, opens the terminal
# in the default browser and keeps a tray icon (open, restart, Rithmic kit, start with Windows, update, quit).
# Settings: %APPDATA%\ZAFA\launcher.json · logs: %APPDATA%\ZAFA\logs. Nothing here holds a password:
# Rithmic and cTrader logins are typed in the terminal page, as before.
param([switch]$SelfTest,[int]$Port=0)
$ErrorActionPreference='Stop'
$ProgressPreference='SilentlyContinue'
$Root=Split-Path -Parent $PSScriptRoot
$Data=Join-Path $env:APPDATA 'ZAFA'
$Logs=Join-Path $Data 'logs'
$CfgFile=Join-Path $Data 'launcher.json'
New-Item -ItemType Directory -Force -Path $Logs | Out-Null
Add-Type -AssemblyName System.Windows.Forms
Add-Type -AssemblyName System.Drawing

function Read-Cfg {
  $c=[ordered]@{kit='';port=8770;approved=$false;ctraderLive=$false;openOnStart=$true}
  if(Test-Path $CfgFile){try{$j=Get-Content $CfgFile -Raw -Encoding UTF8|ConvertFrom-Json;foreach($p in $j.PSObject.Properties){$c[$p.Name]=$p.Value}}catch{}}
  if($Port -gt 0){$c.port=$Port}
  return $c
}
function Save-Cfg($c){$c|ConvertTo-Json|Set-Content -Path $CfgFile -Encoding UTF8}
function Test-Kit($dir){return ($dir -and (Test-Path -LiteralPath $dir) -and @(Get-ChildItem -LiteralPath $dir -Filter *.proto -ErrorAction SilentlyContinue).Count -gt 0)}
function Test-Up($port){try{$r=Invoke-WebRequest -UseBasicParsing -TimeoutSec 2 -Uri "http://127.0.0.1:$port/terminal.html";return $r.StatusCode -eq 200}catch{return $false}}
function Get-Node{$n=Get-Command node -ErrorAction SilentlyContinue;if($n){return $n.Source};return $null}

$script:Proc=$null;$script:Stopping=$false;$script:External=$false;$script:Restarts=@()

function Start-Bridge{
  $c=Read-Cfg;$node=Get-Node
  if(-not $node){throw 'Node.js nu e instalat. Instalează-l de pe nodejs.org (versiunea LTS), apoi pornește ZAFA din nou.'}
  $a=@('"'+(Join-Path $Root 'bridge\zafa-bridge.mjs')+'"')
  if(Test-Kit $c.kit){$a+=@('--kit','"'+$c.kit+'"')}else{$a+='--ctrader'}
  $a+=@('--port',[string]$c.port,'--log','"'+(Join-Path $Logs 'conformance.jsonl')+'"')
  if($c.approved -eq $true){$a+='--approved'}
  if($c.ctraderLive -eq $true){$a+='--ctrader-live'}
  $log=Join-Path $Logs ('bridge-'+(Get-Date -Format 'yyyy-MM-dd')+'.log')
  Add-Content -LiteralPath $log -Encoding UTF8 -Value ("`r`n===== "+(Get-Date -Format 'yyyy-MM-dd HH:mm:ss')+" ZAFA launcher: starting the bridge =====")
  # cmd only redirects the output to the day's log; the console stays hidden
  $si=New-Object System.Diagnostics.ProcessStartInfo
  $si.FileName=Join-Path $env:SystemRoot 'System32\cmd.exe'
  $si.Arguments='/d /s /c ""'+$node+'" '+($a -join ' ')+' >> "'+$log+'" 2>&1"'
  $si.WorkingDirectory=$Root;$si.UseShellExecute=$false;$si.CreateNoWindow=$true
  $script:Stopping=$false;$script:Proc=[System.Diagnostics.Process]::Start($si)
  for($i=0;$i -lt 40;$i++){if(Test-Up $c.port){return $true};if($script:Proc.HasExited){return $false};Start-Sleep -Milliseconds 500}
  return (Test-Up $c.port)
}
function Stop-Bridge{
  $script:Stopping=$true
  # cmd and the node process under it: taskkill /T stops the whole tree
  if($script:Proc -and -not $script:Proc.HasExited){Start-Process -FilePath (Join-Path $env:SystemRoot 'System32\taskkill.exe') -ArgumentList ('/PID '+$script:Proc.Id+' /T /F') -WindowStyle Hidden -Wait;try{$script:Proc.WaitForExit(5000)|Out-Null}catch{}}
  $script:Proc=$null
}
function Clear-OldLogs{Get-ChildItem -LiteralPath $Logs -Filter 'bridge-*.log' -ErrorAction SilentlyContinue|Where-Object{$_.LastWriteTime -lt (Get-Date).AddDays(-14)}|Remove-Item -Force -ErrorAction SilentlyContinue}

# ---------- self test (no window, no tray): start on a spare port, check the page, stop ----------
if($SelfTest){
  if($Port -le 0){$Port=8799}
  if(Test-Up $Port){Write-Output "port $Port is busy";exit 2}
  $ok=Start-Bridge;Write-Output ("bridge up: "+$ok);$up=Test-Up $Port;Stop-Bridge;Start-Sleep -Milliseconds 800
  $down=-not (Test-Up $Port);Write-Output ("page served: "+$up+" · stopped: "+$down)
  if($ok -and $up -and $down){exit 0}else{exit 1}
}

# ---------- one launcher per Windows user ----------
$created=$false;$mutex=New-Object System.Threading.Mutex($true,'ZAFA-Launcher-'+$env:USERNAME,[ref]$created)
$cfg=Read-Cfg
$Url="http://127.0.0.1:$($cfg.port)"
if(-not $created){Start-Process "$Url/terminal.html";exit 0}

function New-ZafaIcon{
  $b=New-Object System.Drawing.Bitmap 32,32;$g=[System.Drawing.Graphics]::FromImage($b);$g.SmoothingMode='AntiAlias';$g.TextRenderingHint='AntiAliasGridFit'
  $g.FillEllipse((New-Object System.Drawing.SolidBrush ([System.Drawing.Color]::FromArgb(255,255,106,77))),1,1,30,30)
  $f=New-Object System.Drawing.Font('Segoe UI',15,[System.Drawing.FontStyle]::Bold);$sf=New-Object System.Drawing.StringFormat;$sf.Alignment='Center';$sf.LineAlignment='Center'
  $g.DrawString('Z',$f,[System.Drawing.Brushes]::White,(New-Object System.Drawing.RectangleF(0,1,32,32)),$sf);$g.Dispose()
  return [System.Drawing.Icon]::FromHandle($b.GetHicon())
}
$StartupLnk=Join-Path ([Environment]::GetFolderPath('Startup')) 'ZAFA.lnk'
function Set-Autostart($on){
  if($on){$sh=New-Object -ComObject WScript.Shell;$l=$sh.CreateShortcut($StartupLnk);$l.TargetPath=Join-Path $env:SystemRoot 'System32\wscript.exe';$l.Arguments='"'+(Join-Path $PSScriptRoot 'ZAFA.vbs')+'"';$l.WorkingDirectory=$Root
    $ico=Join-Path $Data 'zafa.ico';if(Test-Path $ico){$l.IconLocation=$ico};$l.Description='ZAFA · porneste conectorul local';$l.Save()}
  elseif(Test-Path $StartupLnk){Remove-Item -LiteralPath $StartupLnk -Force}
}
function Select-Kit{
  $d=New-Object System.Windows.Forms.FolderBrowserDialog
  $d.Description='Alege folderul "proto" din kit-ul R|Protocol de la Rithmic (fișierele .proto). Kit-ul rămâne pe calculatorul tău.'
  $c=Read-Cfg;if(Test-Kit $c.kit){$d.SelectedPath=$c.kit}
  if($d.ShowDialog() -ne 'OK'){return $false}
  if(-not (Test-Kit $d.SelectedPath)){[System.Windows.Forms.MessageBox]::Show('În acest folder nu sunt fișiere .proto. Alege folderul "proto" din kit.','ZAFA')|Out-Null;return $false}
  $c.kit=$d.SelectedPath;Save-Cfg $c;return $true
}

$tray=New-Object System.Windows.Forms.NotifyIcon
$tray.Icon=New-ZafaIcon;$tray.Text='ZAFA · pornește…';$tray.Visible=$true
function Show-Tip($title,$text,$icon){$tray.BalloonTipTitle=$title;$tray.BalloonTipText=$text;$tray.BalloonTipIcon=$icon;$tray.ShowBalloonTip(5000)}
function Open-Page($p){Start-Process "$Url/$p"}
function Set-Status{
  $c=Read-Cfg;$kit=if(Test-Kit $c.kit){'Rithmic + cTrader'}else{'doar cTrader (fără kit Rithmic)'}
  $t=if($script:External){'ZAFA · conector pornit din altă fereastră'}elseif($script:Proc -and -not $script:Proc.HasExited){"ZAFA · conector pornit · $kit"}else{'ZAFA · conector oprit'}
  if($t.Length -gt 63){$t=$t.Substring(0,63)};$tray.Text=$t
}

$menu=New-Object System.Windows.Forms.ContextMenuStrip
$miOpen=$menu.Items.Add('Deschide terminalul');$miOpen.Font=New-Object System.Drawing.Font($miOpen.Font,[System.Drawing.FontStyle]::Bold)
$miMulti=$menu.Items.Add('Deschide Multi-chart')
$menu.Items.Add('-')|Out-Null
$miRestart=$menu.Items.Add('Repornește conectorul')
$miKit=$menu.Items.Add('Kit Rithmic…')
$miAuto=$menu.Items.Add('Pornește cu Windows');$miAuto.CheckOnClick=$true;$miAuto.Checked=(Test-Path $StartupLnk)
$miUpdate=$menu.Items.Add('Actualizează ZAFA')
$miLogs=$menu.Items.Add('Deschide jurnalele')
$menu.Items.Add('-')|Out-Null
$miQuit=$menu.Items.Add('Închide ZAFA')
$tray.ContextMenuStrip=$menu

function Restart-Bridge($why){
  if($script:External){Show-Tip 'ZAFA' 'Conectorul a fost pornit din altă fereastră. Închide-l acolo, apoi folosește Repornește.' 'Info';return}
  Stop-Bridge;$tray.Text='ZAFA · repornește…'
  try{if(Start-Bridge){Show-Tip 'ZAFA' ($why+' Reîncarcă pagina terminalului (F5) și conectează-te din nou.') 'Info'}else{Show-Tip 'ZAFA' 'Conectorul nu a pornit. Vezi jurnalele (meniu > Deschide jurnalele).' 'Error'}}catch{Show-Tip 'ZAFA' $_.Exception.Message 'Error'}
  Set-Status
}
$miOpen.add_Click({Open-Page 'terminal.html'})
$miMulti.add_Click({Open-Page 'multi.html'})
$tray.add_DoubleClick({Open-Page 'terminal.html'})
$miRestart.add_Click({Restart-Bridge 'Conectorul a fost repornit.'})
$miKit.add_Click({if(Select-Kit){Restart-Bridge 'Kit-ul Rithmic a fost setat.'}})
$miAuto.add_Click({try{Set-Autostart $miAuto.Checked;Show-Tip 'ZAFA' ($(if($miAuto.Checked){'ZAFA pornește odată cu Windows.'}else{'ZAFA nu mai pornește cu Windows.'})) 'Info'}catch{$miAuto.Checked=(Test-Path $StartupLnk);Show-Tip 'ZAFA' $_.Exception.Message 'Error'}})
$miLogs.add_Click({Start-Process explorer.exe -ArgumentList ('"'+$Logs+'"')})
$miUpdate.add_Click({
  $git=Get-Command git -ErrorAction SilentlyContinue
  if(-not $git -or -not (Test-Path (Join-Path $Root '.git'))){Show-Tip 'ZAFA' 'Actualizarea are nevoie de Git și de folderul instalat din GitHub.' 'Warning';return}
  $env:GIT_TERMINAL_PROMPT='0';$env:GCM_INTERACTIVE='never';$ErrorActionPreference='Continue'
  $out=& $git.Source -C $Root pull --ff-only 2>&1|Out-String
  if($LASTEXITCODE -ne 0){Show-Tip 'ZAFA · actualizare oprită' ($out.Trim()) 'Warning';return}
  if($out -match 'Already up to date'){Show-Tip 'ZAFA' 'Ai deja ultima versiune.' 'Info';return}
  Restart-Bridge 'ZAFA a fost actualizat.'
})
$miQuit.add_Click({Stop-Bridge;$tray.Visible=$false;$tray.Dispose();[System.Windows.Forms.Application]::Exit()})

# watch the bridge: a crash restarts it (at most 3 times in 10 minutes)
$timer=New-Object System.Windows.Forms.Timer;$timer.Interval=4000
$timer.add_Tick({
  if($script:External){if(-not (Test-Up $cfg.port)){$script:External=$false;Restart-Bridge 'Conectorul pornit din altă fereastră s-a oprit; ZAFA l-a pornit din nou.'};return}
  if($script:Proc -and $script:Proc.HasExited -and -not $script:Stopping){
    $now=Get-Date;$script:Restarts=@($script:Restarts|Where-Object{$_ -gt $now.AddMinutes(-10)})
    if($script:Restarts.Count -lt 3){$script:Restarts+=$now;Restart-Bridge 'Conectorul s-a oprit neașteptat și a fost repornit.'}
    else{$script:Proc=$null;Show-Tip 'ZAFA' 'Conectorul tot se oprește. Vezi jurnalele, apoi folosește Repornește.' 'Error';Set-Status}
  }
})

Clear-OldLogs
if(Test-Up $cfg.port){$script:External=$true;Set-Status}
else{
  if(-not (Test-Kit $cfg.kit)){
    $r=[System.Windows.Forms.MessageBox]::Show("Pentru Rithmic, ZAFA are nevoie de folderul 'proto' din kit-ul R|Protocol.`n`nVrei să-l alegi acum? (Nu = pornește doar cu cTrader; îl poți alege oricând din iconița ZAFA de lângă ceas.)",'ZAFA',[System.Windows.Forms.MessageBoxButtons]::YesNo)
    if($r -eq 'Yes'){Select-Kit|Out-Null}
  }
  try{$ok=Start-Bridge}catch{[System.Windows.Forms.MessageBox]::Show($_.Exception.Message,'ZAFA')|Out-Null;$tray.Visible=$false;exit 1}
  if(-not $ok){Show-Tip 'ZAFA' 'Conectorul nu a pornit. Vezi jurnalele (clic dreapta pe iconiță > Deschide jurnalele).' 'Error'}
  Set-Status
}
if($cfg.openOnStart -ne $false){Open-Page 'terminal.html'}
$timer.Start()
[System.Windows.Forms.Application]::Run()
$mutex.ReleaseMutex()
