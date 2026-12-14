import {execFile} from 'node:child_process';
import {promisify} from 'node:util';
import {mkdtemp,writeFile,readFile,stat,rm} from 'node:fs/promises';
import {tmpdir} from 'node:os';
import {join} from 'node:path';
import {whatsappUploadFormat,WHATSAPP_ATTACHMENT_SOURCE_LIMIT,type WhatsAppMediaUpload} from './whatsappMedia';
import {normalizeWhatsAppVideo} from './normalizeWhatsAppVideo';
const exec=promisify(execFile);
const imageCoders:Record<string,string>={'image/jpeg':'jpeg','image/png':'png','image/heic':'heic','image/heif':'heic','image/webp':'webp','image/bmp':'bmp','image/tiff':'tiff'};
const imageLimits=['-limit','thread','2','-limit','memory','96MiB','-limit','map','96MiB','-limit','disk','128MiB','-limit','area','40MP','-limit','width','12000','-limit','height','12000'];
const audioInput=['-protocol_whitelist','file,pipe','-format_whitelist','mov,matroska,webm,mp3,wav,ogg,flac,aac,amr,aiff','-max_alloc','67108864'];
let active=false;
export async function normalizeWhatsAppAttachment(file:WhatsAppMediaUpload):Promise<WhatsAppMediaUpload>{
  if(file.kind==='document')return file;
  if(!file.bytes.length||file.bytes.length>WHATSAPP_ATTACHMENT_SOURCE_LIMIT)throw Error('WHATSAPP_MEDIA_TOO_LARGE');
  if(active)throw Error('WHATSAPP_MEDIA_PROCESSING_BUSY');
  active=true;
  let dir:string|undefined;
  try{
    if(file.kind==='video')return await normalizeWhatsAppVideo(file);
    const deadline=Date.now()+25_000;
    const run=(name:string,args:string[])=>exec(name,args,{timeout:Math.max(1,deadline-Date.now()),maxBuffer:128*1024,killSignal:'SIGKILL'});
    dir=await mkdtemp(join(tmpdir(),'connect-attachment-'));
    const source=join(dir,'source');await writeFile(source,file.bytes,{mode:0o600});
    const rename=(ext:string)=>(file.filename.replace(/\.[^.]+$/,'').slice(0,150)||'anexo')+'.'+ext;
    const get=async(path:string,max:number)=>{const size=(await stat(path)).size;if(size<=0||size>max)throw Error('WHATSAPP_MEDIA_COMPRESSION_LIMIT');return readFile(path);};
    if(file.kind==='image'){
      const coder=imageCoders[file.mime];if(!coder)throw Error('WHATSAPP_MEDIA_FORMAT_UNSUPPORTED');
      const input=coder+':'+source+'[0]';
      // Explicit raster coder, no URL/delegate input, capped resources.
      const dimensions=await run('identify',[...imageLimits,'-ping','-format','%w %h',input]);
      const [width,height]=dimensions.stdout.trim().split(/\s+/).map(Number);
      if(!width||!height||width*height>40_000_000)throw Error('WHATSAPP_MEDIA_FORMAT_UNSUPPORTED');
      if((file.mime==='image/jpeg'||file.mime==='image/png')&&file.bytes.length<=4_900_000)return file;
      const output=join(dir,'image.jpg');
      for(const [edge,quality] of [['2560','90'],['1920','82'],['1280','75']]){
        await run('convert',[...imageLimits,input,'-auto-orient','-resize',edge+'x'+edge+'>','-background','white','-alpha','remove','-alpha','off','-strip','-quality',quality,'jpeg:'+output]);
        if((await stat(output)).size<=4_900_000)return {kind:'image',mime:'image/jpeg',filename:rename('jpg'),bytes:await get(output,4_900_000)};
      }
      throw Error('WHATSAPP_MEDIA_COMPRESSION_LIMIT');
    }
    const info=JSON.parse((await run('ffprobe',['-v','error',...audioInput,'-show_streams','-show_format','-of','json',source])).stdout);
    const audio=info.streams?.filter((s:any)=>s.codec_type==='audio')??[], duration=Number(info.format?.duration), container=String(info.format?.format_name??'');
    if(audio.length!==1||!Number.isFinite(duration)||duration<=0)throw Error('WHATSAPP_MEDIA_FORMAT_UNSUPPORTED');
    const codec=audio[0].codec_name;
    const compatible=(file.mime==='audio/mpeg'&&codec==='mp3'&&container.includes('mp3'))||(file.mime==='audio/mp4'&&codec==='aac'&&container.includes('mp4'))||(file.mime==='audio/aac'&&codec==='aac'&&container==='aac')||(file.mime==='audio/amr'&&['amr_nb','amr_wb'].includes(codec)&&container==='amr')||(file.mime==='audio/ogg'&&codec==='opus'&&container==='ogg'&&audio[0].channels===1);
    if(compatible&&file.bytes.length<=15_000_000)return file;
    if(duration>1800)throw Error('WHATSAPP_MEDIA_DURATION_LIMIT');
    const bitrate=Math.min(128000,Math.floor(15_000_000*8*0.9/duration));
    if(bitrate<32000)throw Error('WHATSAPP_MEDIA_DURATION_LIMIT');
    const output=join(dir,'audio.mp3');
    await run('ffmpeg',['-nostdin','-v','error','-y',...audioInput,'-i',source,'-map','0:a:0','-vn','-sn','-dn','-map_metadata','-1','-threads','2','-c:a','libmp3lame','-b:a',String(bitrate),'-ac','1','-f','mp3',output]);
    const result=JSON.parse((await run('ffprobe',['-v','error','-show_format','-of','json',output])).stdout);
    if(Math.abs(Number(result.format?.duration)-duration)>1.5)throw Error('WHATSAPP_MEDIA_PROCESSING_FAILED');
    return {kind:'audio',mime:'audio/mpeg',filename:rename('mp3'),bytes:await get(output,15_000_000)};
  }catch(error){if(error instanceof Error&&/^WHATSAPP_(MEDIA|VIDEO)_[A-Z_]+$/.test(error.message))throw error;throw Error('WHATSAPP_MEDIA_PROCESSING_FAILED');}
  finally{try{if(dir)await rm(dir,{recursive:true,force:true});}finally{active=false;}}
}
