export const INBOX_AUDIO_MAX_BYTES=10*1024*1024;
export type InboxAudioMime='audio/webm'|'audio/wav'|'audio/mpeg'|'audio/mp4'|'audio/ogg';
export function inboxAudioMime(type:string):InboxAudioMime{
 const mime=type.split(';')[0].trim().toLowerCase();
 if(mime==='audio/x-wav')return 'audio/wav';
 if(mime==='audio/m4a'||mime==='audio/x-m4a')return 'audio/mp4';
 if(['audio/webm','audio/wav','audio/mpeg','audio/mp4','audio/ogg'].includes(mime))return mime as InboxAudioMime;
 throw new Error('INBOX_AUDIO_FORMAT_UNSUPPORTED');
}
export async function inboxAudioPayload(blob:Blob){
 if(!blob.size||blob.size>INBOX_AUDIO_MAX_BYTES)throw new Error('INBOX_AUDIO_SIZE_UNSUPPORTED');
 const mimeType=inboxAudioMime(blob.type);
 const bytes=new Uint8Array(await blob.arrayBuffer());
 let binary='';
 for(let i=0;i<bytes.length;i+=8192)binary+=String.fromCharCode(...bytes.subarray(i,i+8192));
 return {audioBase64:btoa(binary),mimeType};
}
