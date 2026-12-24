// Nicknames on the public leaderboard of the home page game: which characters they may hold, which words are refused, and when two are the same.
const SHAPE=/^[A-Za-z0-9\u00C0-\u00D6\u00D8-\u00F6\u00F8-\u024F](?:[ _-]?[A-Za-z0-9\u00C0-\u00D6\u00D8-\u00F6\u00F8-\u024F]){2,15}$/;
const EXTRA={'ø':'o','ł':'l','đ':'d','ð':'d','ß':'ss','æ':'ae','œ':'oe','ı':'i','ŧ':'t','ħ':'h'};
const plain=s=>s.normalize('NFKD').replace(/\p{M}/gu,'').toLowerCase().replace(/[^\x00-\x7f]/g,c=>EXTRA[c]||'');
// "fuuuck" and "fuck" are the same word
const once=s=>s.replace(/(.)\1+/g,'$1');
const LEET={'0':'o','3':'e','4':'a','5':'s','7':'t','8':'b'};
// a digit can stand for a letter or just decorate the word: every reading is checked
const readings=s=>[...new Set(['i','l'].map(one=>s.replace(/\d/g,d=>d==='1'?one:LEET[d]||'')).concat(s.replace(/\d/g,'')))].map(once);
// refused anywhere in the name
const ANYWHERE=['fuck','fuk','shit','cunt','nigger','nigga','faggot','whore','slut','bitch','rapist','hitler','nazist','neonazi','porn','penis','vagina','pussy','dildo','asshole','bastard','retard','pedofil','pedophil','terrorist','terorist','masturb','blowjob','wanker','siegheil','heilh','motherf','killyourself',
 'pizda','pizde','pizdi','muie','muist','futut','futemas','futemi','labagi','bulangi','poponar','cacat','handicapat','bozgor','jidan','gaoaza','gaozar','curvar','prostituat','sugipul','supul','bagpul','pulamea','pulamare','pulata','pulainm','mortiima','mortiita','bagamias','violator'].map(once);
// refused only as a word of their own, because longer harmless words hold them ("popular", "futures", "cocktail")
const WORD=new Set(['dick','dicks','cock','cocks','ass','anal','anus','sex','tits','rape','fag','fags','twat','coon','spic','chink','kike','tranny','nazi','nazis','isis','kkk','fck','cum','wank',
 'pula','pule','pulei','pulii','pulica','fut','fute','futu','futai','curva','curve','coaie','coaiele','laba','sugi','sugeo','matii','mortii','cioara','cioroi','tigan','tiganu','cur','kur','tarfa','tarfe','panarama'].map(once));
// nobody may look like the site or its partners
const OURS=['zafa','admin','moderator','oficial','official','rithmic','ctrader','cloudflare'].map(once);
export const nameKey=name=>plain(name).replace(/[^a-z0-9]/g,'');
/** @returns {{name:string,key:string}|{error:'shape'|'refused'}} */
export function checkName(raw){
  const name=String(raw??'').slice(0,80).normalize('NFKC').trim().replace(/ +/g,' ');
  if(name.length>16||!SHAPE.test(name))return {error:'shape'};
  const key=nameKey(name);if(key.length<3)return {error:'shape'};
  if(/\d{6}/.test(key))return {error:'refused'}; // phone numbers
  const words=[key,...name.replace(/(\p{Ll})(\p{Lu})/gu,'$1 $2').split(/[ _-]/).map(nameKey)].flatMap(readings);
  if(words.some(w=>WORD.has(w))||readings(key).some(w=>[...ANYWHERE,...OURS].some(x=>w.includes(x))))return {error:'refused'};
  return {name,key}}
