// Local, encrypted store for a saved broker login (opt-in "Remember on this computer").
// Windows only: the data is encrypted with DPAPI for the current Windows user, so the file is useless on another
// account or computer. Secrets travel to PowerShell through stdin, never on a command line, and are never logged.
// The file lives in the user's profile (%APPDATA%\ZAFA), outside the project folder and any repository.
import {execFile} from 'node:child_process';
import {existsSync,mkdirSync,readFileSync,writeFileSync,rmSync} from 'node:fs';
import {join,dirname} from 'node:path';
import {homedir} from 'node:os';

export const supported=process.platform==='win32';
export const defaultPath=name=>join(process.env.APPDATA||join(homedir(),'AppData','Roaming'),'ZAFA',name);

const PS=mode=>'$ErrorActionPreference="Stop";Add-Type -AssemblyName System.Security;$i=[Console]::In.ReadToEnd().Trim();'+
  '$b=[Convert]::FromBase64String($i);$s=[System.Security.Cryptography.DataProtectionScope]::CurrentUser;'+
  '$o=[System.Security.Cryptography.ProtectedData]::'+mode+'($b,[Text.Encoding]::UTF8.GetBytes("zafa-vault-v1"),$s);[Console]::Out.Write([Convert]::ToBase64String($o))';

function dpapi(mode,b64){return new Promise((res,rej)=>{
  const p=execFile('powershell.exe',['-NoProfile','-NonInteractive','-Command',PS(mode)],{windowsHide:true,timeout:20000,maxBuffer:1<<20},(e,out)=>{if(e)rej(Error('Windows could not '+(mode==='Protect'?'encrypt':'decrypt')+' the saved login.'));else res(String(out).trim())});
  p.stdin.end(b64)})}

export function createVault(file,{protect=b=>dpapi('Protect',b),unprotect=b=>dpapi('Unprotect',b),enabled=supported}={}){
  return {
    enabled,file,
    has(){return enabled&&existsSync(file)},
    async save(obj){if(!enabled)throw Error('Remember is available on Windows only.');const enc=await protect(Buffer.from(JSON.stringify(obj),'utf8').toString('base64'));mkdirSync(dirname(file),{recursive:true});writeFileSync(file,JSON.stringify({v:1,data:enc}),{mode:0o600})},
    async load(){if(!this.has())return null;const j=JSON.parse(readFileSync(file,'utf8'));const raw=await unprotect(j.data);return JSON.parse(Buffer.from(raw,'base64').toString('utf8'))},
    forget(){if(existsSync(file))rmSync(file,{force:true});return true}};
}
