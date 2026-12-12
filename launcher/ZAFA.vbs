' ZAFA: starts launcher\zafa.ps1 with no console window (used by the Desktop and Startup shortcuts).
Set fso = CreateObject("Scripting.FileSystemObject")
dir = fso.GetParentFolderName(WScript.ScriptFullName)
CreateObject("WScript.Shell").Run "powershell.exe -NoProfile -ExecutionPolicy Bypass -STA -WindowStyle Hidden -File """ & dir & "\zafa.ps1""", 0, False
