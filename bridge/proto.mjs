// ZAFA Bridge: minimal proto2 parser + binary codec, no dependencies.
// The Rithmic .proto files are licensed and are NOT in this repository: they are read from the owner's local kit.
import {readdirSync,readFileSync} from 'node:fs';
import {join} from 'node:path';

const SCALAR={string:2,bytes:2,double:1,float:5,int32:0,int64:0,uint32:0,uint64:0,sint32:0,sint64:0,bool:0,fixed32:5,fixed64:1,sfixed32:5,sfixed64:1};

/** Parse proto2 text with flat messages and nested enums (the shape R|Protocol uses). */
export function parseProto(text){
  const src=text.replace(/\/\*[\s\S]*?\*\//g,'').replace(/\/\/.*$/gm,'');
  const out={};
  const re=/\bmessage\s+(\w+)\s*\{/g;let m;
  while((m=re.exec(src))){
    let depth=1,i=re.lastIndex;
    while(depth&&i<src.length){if(src[i]==='{')depth++;else if(src[i]==='}')depth--;i++}
    const body=src.slice(re.lastIndex,i-1);re.lastIndex=i;
    const enums={};
    for(const e of body.matchAll(/\benum\s+(\w+)\s*\{([^}]*)\}/g)){
      const vals={};for(const v of e[2].matchAll(/(\w+)\s*=\s*(-?\d+)/g))vals[v[1]]=+v[2];enums[e[1]]=vals;
    }
    const flat=body.replace(/\benum\s+\w+\s*\{[^}]*\}/g,'');
    const fields={},byNum={};
    for(const f of flat.matchAll(/\b(optional|required|repeated)\s+([\w.]+)\s+(\w+)\s*=\s*(\d+)\s*(\[[^\]]*\])?\s*;/g)){
      const [,label,type,name,num]=f;
      const fd={label,type,name,num:+num,enum:enums[type]||null};
      if(!SCALAR.hasOwnProperty(type)&&!fd.enum)throw Error(`unsupported type ${type} in ${m[1]}.${name}`);
      fields[name]=fd;byNum[fd.num]=fd;
    }
    out[m[1]]={name:m[1],fields,byNum,enums};
  }
  return out;
}

export function loadProtoDir(dir){
  const all={};
  for(const f of readdirSync(dir))if(f.endsWith('.proto'))Object.assign(all,parseProto(readFileSync(join(dir,f),'utf8')));
  if(!Object.keys(all).length)throw Error('no .proto files in '+dir);
  return all;
}

// ---------- wire helpers ----------
function pushVarint(out,v){ // v: BigInt >= 0
  while(v>127n){out.push(Number(v&127n)|128);v>>=7n}out.push(Number(v));
}
const enc=new TextEncoder(),dec=new TextDecoder();

function wireOf(fd){return fd.enum?0:SCALAR[fd.type]}

function encodeValue(out,fd,v){
  const t=fd.type;
  pushVarint(out,BigInt(fd.num*8+wireOf(fd)));
  if(fd.enum){let n=typeof v==='string'?fd.enum[v]:v;if(n===undefined)throw Error(`bad enum ${v} for ${fd.name}`);pushVarint(out,BigInt.asUintN(64,BigInt(n)));return}
  switch(t){
    case 'string':case 'bytes':{const b=t==='string'?enc.encode(String(v)):Uint8Array.from(v);pushVarint(out,BigInt(b.length));for(const x of b)out.push(x);return}
    case 'double':{const b=new Uint8Array(8);new DataView(b.buffer).setFloat64(0,Number(v),true);out.push(...b);return}
    case 'float':{const b=new Uint8Array(4);new DataView(b.buffer).setFloat32(0,Number(v),true);out.push(...b);return}
    case 'bool':out.push(v?1:0);return;
    case 'int32':case 'int64':{if(!Number.isInteger(Number(v))&&typeof v!=='bigint')throw Error(`${fd.name} must be an integer`);pushVarint(out,BigInt.asUintN(64,BigInt(v)));return}
    case 'uint32':case 'uint64':{const b=BigInt(v);if(b<0n)throw Error(`${fd.name} must be >= 0`);pushVarint(out,b);return}
    case 'sint32':case 'sint64':{const b=BigInt(v);pushVarint(out,b>=0n?b*2n:-b*2n-1n);return}
    default:throw Error('cannot encode '+t);
  }
}

/** Encode a plain object as message `type`. Unknown keys are an error (typos must never reach an order gateway). */
export function encode(schema,type,obj){
  const md=schema[type];if(!md)throw Error('unknown message '+type);
  const out=[];
  for(const [k,v] of Object.entries(obj)){
    if(v===undefined||v===null)continue;
    const fd=md.fields[k];if(!fd)throw Error(`unknown field ${type}.${k}`);
    if(fd.label==='repeated'){for(const x of [].concat(v))encodeValue(out,fd,x)}else encodeValue(out,fd,v);
  }
  for(const fd of Object.values(md.fields))if(fd.label==='required'&&obj[fd.name]==null)throw Error(`missing required ${type}.${fd.name}`);
  return Uint8Array.from(out);
}

function readVarint(buf,st){let r=0n,s=0n,b;do{if(st.i>=buf.length)throw Error('truncated varint');b=buf[st.i++];r|=BigInt(b&127)<<s;s+=7n}while(b&128);return r}

function scalarFromVarint(fd,v){
  if(fd.enum){const n=Number(BigInt.asIntN(32,v));const name=Object.keys(fd.enum).find(k=>fd.enum[k]===n);return name??n}
  switch(fd.type){
    case 'bool':return v!==0n;
    case 'int32':return Number(BigInt.asIntN(32,v));
    case 'uint32':return Number(BigInt.asUintN(32,v));
    case 'int64':{const n=BigInt.asIntN(64,v);return Number.isSafeInteger(Number(n))?Number(n):n}
    case 'uint64':return Number.isSafeInteger(Number(v))?Number(v):v;
    case 'sint32':case 'sint64':return Number((v>>1n)^-(v&1n));
    default:return Number(v);
  }
}

/** Read the template_id without the schema (field 154467). */
export function peekTemplate(buf){
  const st={i:0};
  while(st.i<buf.length){
    const key=readVarint(buf,st),num=Number(key>>3n),w=Number(key&7n);
    if(w===0){const v=readVarint(buf,st);if(num===154467)return Number(v)}
    else if(w===2){st.i+=Number(readVarint(buf,st))}
    else if(w===1)st.i+=8;else if(w===5)st.i+=4;else throw Error('bad wire type '+w);
  }
  return null;
}

/** Decode bytes as message `type`. Unknown fields are skipped (forward compatible). */
export function decode(schema,type,buf){
  const md=schema[type];if(!md)throw Error('unknown message '+type);
  const out={},st={i:0},put=(fd,v)=>{if(fd.label==='repeated')(out[fd.name]??=[]).push(v);else out[fd.name]=v};
  while(st.i<buf.length){
    const key=readVarint(buf,st),num=Number(key>>3n),w=Number(key&7n),fd=md.byNum[num];
    if(w===0){const v=readVarint(buf,st);if(fd)put(fd,scalarFromVarint(fd,v))}
    else if(w===1){if(st.i+8>buf.length)throw Error('truncated');if(fd)put(fd,fd.type==='double'?new DataView(buf.buffer,buf.byteOffset+st.i,8).getFloat64(0,true):Number(new DataView(buf.buffer,buf.byteOffset+st.i,8).getBigUint64(0,true)));st.i+=8}
    else if(w===5){if(st.i+4>buf.length)throw Error('truncated');if(fd)put(fd,fd.type==='float'?new DataView(buf.buffer,buf.byteOffset+st.i,4).getFloat32(0,true):new DataView(buf.buffer,buf.byteOffset+st.i,4).getUint32(0,true));st.i+=4}
    else if(w===2){
      const len=Number(readVarint(buf,st));if(st.i+len>buf.length)throw Error('truncated');const bytes=buf.subarray(st.i,st.i+len);st.i+=len;
      if(!fd)continue;
      if(fd.type==='string')put(fd,dec.decode(bytes));
      else if(fd.type==='bytes')put(fd,Uint8Array.from(bytes));
      else if(fd.label==='repeated'){ // packed repeated scalars
        const ps={i:0};
        while(ps.i<bytes.length){const wt=wireOf(fd);
          if(wt===0)put(fd,scalarFromVarint(fd,readVarint(bytes,ps)));
          else if(wt===1){put(fd,new DataView(bytes.buffer,bytes.byteOffset+ps.i,8).getFloat64(0,true));ps.i+=8}
          else{put(fd,new DataView(bytes.buffer,bytes.byteOffset+ps.i,4).getFloat32(0,true));ps.i+=4}}
      }else throw Error(`length-delimited data for scalar ${type}.${fd.name}`);
    }else throw Error('bad wire type '+w);
  }
  return out;
}
