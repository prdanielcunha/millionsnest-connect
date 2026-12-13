import React from 'react';
import {whatsappInline,whatsappLinePrefix} from '../../core/client/whatsappTextFormat';
import {splitInboxLinks} from '../../core/client/inboxComposerCommands';
function Inline({text,links,depth=0}:{text:string;links:boolean;depth?:number}){
 const plain=(value:string)=>links?splitInboxLinks(value).map((part,i)=>part.url?<a key={i} href={part.url} target="_blank" rel="noopener noreferrer" className="break-all text-[#9FE7F3] underline underline-offset-2">{part.text}</a>:<React.Fragment key={i}>{part.text}</React.Fragment>):value;
 if(depth>=3)return <>{plain(text)}</>;
 return <>{whatsappInline(text).map((part,i)=>{
  if(part.kind==='text')return <React.Fragment key={i}>{plain(part.text)}</React.Fragment>;
  if(part.kind==='mono'||part.kind==='code')return <code key={i} className="rounded bg-black/20 px-0.5 font-mono text-[0.92em]">{part.text}</code>;
  const content=<Inline text={part.text} links={links} depth={depth+1}/>;
  return part.kind==='bold'?<strong key={i} className="font-bold">{content}</strong>:part.kind==='italic'?<em key={i}>{content}</em>:<s key={i}>{content}</s>;
 })}</>;
}
export function InboxFormattedText({text,links=true}:{text:string;links?:boolean}){
 // Preserve line breaks and avoid converting list markers within a fenced code block.
 const chunks=text.split(/(\x60\x60\x60[\s\S]+?\x60\x60\x60)/g);
 return <>{chunks.map((chunk,i)=>{
  if(chunk.startsWith('\x60\x60\x60')&&chunk.endsWith('\x60\x60\x60')&&chunk.length>6)return <code key={i} className="rounded bg-black/20 px-0.5 font-mono text-[0.92em]">{chunk.slice(3,-3)}</code>;
  return <React.Fragment key={i}>{chunk.split('\n').map((line,j)=>{
   const block=(j===0&&i>0&&!chunks[i-1].endsWith('\n'))?{kind:'text',prefix:'',body:line}:whatsappLinePrefix(line);
   return <React.Fragment key={j}>{j>0?'\n':''}{block.kind==='quote'?<span className="border-l-2 border-[#8AD8E7]/65 pl-2 text-[#C7DCE4]"><Inline text={block.body} links={links}/></span>:<>{block.kind==='bullet'?'• ':block.prefix}<Inline text={block.body} links={links}/></>}</React.Fragment>;
  })}</React.Fragment>;
 })}</>;
}
