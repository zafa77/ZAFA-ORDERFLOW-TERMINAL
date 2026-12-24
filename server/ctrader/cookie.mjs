// Encrypted session cookie of the cTrader sign-in (AES-GCM).
export const enc=new TextEncoder();
const dec=new TextDecoder();
export const b64=u8=>btoa(String.fromCharCode(...u8)).replace(/\+/g,'-').replace(/\//g,'_').replace(/=+$/,'');
const unb64=s=>Uint8Array.from(atob(s.replace(/-/g,'+').replace(/_/g,'/')),c=>c.charCodeAt(0));

// the cookie key comes from the Client Secret, so changing the secret signs everybody out
async function keyOf(env){const base=await crypto.subtle.importKey('raw',enc.encode(env.CTRADER_CLIENT_SECRET),'HKDF',false,['deriveKey']);
  return crypto.subtle.deriveKey({name:'HKDF',hash:'SHA-256',salt:enc.encode('zafa-ctrader'),info:enc.encode('session-cookie-v1')},base,{name:'AES-GCM',length:256},false,['encrypt','decrypt'])}
export async function seal(env,data){const iv=crypto.getRandomValues(new Uint8Array(12)),ct=new Uint8Array(await crypto.subtle.encrypt({name:'AES-GCM',iv},await keyOf(env),enc.encode(JSON.stringify(data))));return b64(iv)+'.'+b64(ct)}
export async function unseal(env,text){try{const [iv,ct]=String(text).split('.');return JSON.parse(dec.decode(await crypto.subtle.decrypt({name:'AES-GCM',iv:unb64(iv)},await keyOf(env),unb64(ct))))}catch{return null}}
