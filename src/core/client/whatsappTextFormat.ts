export type WhatsAppFormat='bold'|'italic'|'strike'|'mono'|'code'|'bullet'|'number'|'quote';
export type TextRange={start:number;end:number};
const marks={bold:'*',italic:'_',strike:'~',mono:'\x60\x60\x60',code:'\x60'} as const;
const max=4096;
export function formatWhatsAppDraft(text:string,range:TextRange,format:WhatsAppFormat){
 let start=Math.max(0,Math.min(text.length,range.start)),end=Math.max(start,Math.min(text.length,range.end));
 let replacement='',selectionStart=start,selectionEnd=end;
 if(format==='bullet'||format==='number'||format==='quote'){
   start=start===0?0:text.lastIndexOf('\n',start-1)+1;
   const nextLine=text.indexOf('\n',end>start&&text[end-1]==='\n'?end-1:end);
   end=nextLine<0?text.length:nextLine;
   const lines=text.slice(start,end).split('\n');
   const pattern=format==='bullet'?/^[-*] /:format==='number'?/^\d+\. /:/^> /;
   const nonempty=lines.filter(line=>line.trim());
   const remove=nonempty.length>0&&nonempty.every(line=>pattern.test(line));
   let count=0;
   replacement=lines.map(line=>{
     if(remove)return line.replace(pattern,'');
     if(!line.trim()&&lines.length>1)return line;
     const body=line.replace(/^(?:[-*] |\d+\. |> )/,'');
     return (format==='bullet'?'- ':format==='number'?String(++count)+'. ':'> ')+body;
   }).join('\n');
   selectionStart=start;selectionEnd=start+replacement.length;
   if(range.start===range.end&&lines.length===1)selectionStart=selectionEnd;
 }else{
   const marker=marks[format],selected=text.slice(start,end);
   if(selected.length>2*marker.length&&selected.startsWith(marker)&&selected.endsWith(marker)){
     replacement=selected.slice(marker.length,-marker.length);selectionStart=start;selectionEnd=start+replacement.length;
   }else if(start>=marker.length&&text.slice(start-marker.length,start)===marker&&text.slice(end,end+marker.length)===marker){
     start-=marker.length;end+=marker.length;replacement=selected;selectionStart=start;selectionEnd=start+replacement.length;
   }else{
     // Keep surrounding whitespace outside inline formatting delimiters.
     const leading=selected.match(/^\s*/)?.[0]??'',trailing=selected.trim()?selected.match(/\s*$/)?.[0]??'':'';
     const core=selected.slice(leading.length,selected.length-trailing.length);
     replacement=leading+marker+core+marker+trailing;
     selectionStart=start+leading.length+marker.length;selectionEnd=selectionStart+core.length;
   }
 }
 const next=text.slice(0,start)+replacement+text.slice(end);
 return next.length<=max?{text:next,start:selectionStart,end:selectionEnd}:null;
}
export type WhatsAppInline={kind:'text'|'bold'|'italic'|'strike'|'mono'|'code';text:string};
/** A conservative display parser, not HTML or a general Markdown interpreter. */
export function whatsappInline(text:string):WhatsAppInline[]{
 const parts:WhatsAppInline[]=[];let offset=0;
 const pattern=/(^|[\s([{>])(\x60\x60\x60[\s\S]+?\x60\x60\x60|\x60[^\x60\r\n]+\x60|\*[^\s*](?:[^*\r\n]*[^\s*])?\*|_[^\s_](?:[^_\r\n]*[^\s_])?_|~[^\s~](?:[^~\r\n]*[^\s~])?~)(?=$|[\s.,!?;:)\]}*~_])/g;
 for(const m of text.matchAll(pattern)){
   const start=(m.index??0)+m[1].length,raw=m[2];
   if(start>offset)parts.push({kind:'text',text:text.slice(offset,start)});
   const marker=raw.startsWith(marks.mono)?marks.mono:raw[0];
   const kind=marker===marks.mono?'mono':marker===marks.code?'code':marker==='*'?'bold':marker==='_'?'italic':'strike';
   parts.push({kind,text:raw.slice(marker.length,-marker.length)});offset=start+raw.length;
 }
 if(offset<text.length)parts.push({kind:'text',text:text.slice(offset)});
 return parts;
}
export function whatsappLinePrefix(line:string):{kind:'bullet'|'number'|'quote'|'text';prefix:string;body:string}{
 const m=/^([-*] |\d+\. |> )/.exec(line);
 if(!m)return {kind:'text',prefix:'',body:line};
 return {kind:m[0]==='> '?'quote':/^\d/.test(m[0])?'number':'bullet',prefix:m[0],body:line.slice(m[0].length)};
}
