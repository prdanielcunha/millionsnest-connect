import {knowledgeText} from './inboxKnowledge';
export type SharedInboxResource={id:string;kind:'macro'|'link';label:string;value:string;createdAt:string};
export function validateSharedInboxResource(kind:unknown,label:unknown,value:unknown):{kind:'macro'|'link';label:string;value:string}|null{
 const name=knowledgeText(label,60);
 if(!name||name.length<2||typeof value!=='string')return null;
 if(kind==='macro'){const text=knowledgeText(value,1600);return text&&text.length>=3?{kind,label:name,value:text}:null;}
 if(kind!=='link'||value.length>500)return null;
 try{
  const url=new URL(value.trim());
  const host=url.hostname.toLowerCase();
  if(url.protocol!=='https:'||url.username||url.password||url.port||url.search||!(host==='millionsnest.com'||host.endsWith('.millionsnest.com')||['www.instagram.com','www.youtube.com','www.tiktok.com'].includes(host)))return null;
  if(!/^[\w/@.%-]*$/.test(url.pathname)||url.hash&&!/^#[a-z0-9_-]+$/i.test(url.hash))return null;
  return {kind,label:name,value:url.href};
 }catch{return null;}
}
