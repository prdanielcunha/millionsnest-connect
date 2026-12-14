import {execFile} from 'node:child_process';
import {promisify} from 'node:util';
import {mkdtemp,writeFile,readFile,stat,rm} from 'node:fs/promises';
import {tmpdir} from 'node:os';
import {join} from 'node:path';
import {WHATSAPP_VIDEO_SOURCE_LIMIT,type WhatsAppMediaUpload} from './whatsappMedia';

const execute=promisify(execFile);
const TARGET_BYTES=15_000_000;
let active=false;
type Stream={codec_type?:string;codec_name?:string;pix_fmt?:string;width?:number;height?:number};
type Probe={streams?:Stream[];format?:{duration?:string;format_name?:string;tags?:{major_brand?:string}}};
const inputOptions=['-protocol_whitelist','file,pipe','-format_whitelist','mov,matroska,webm','-max_alloc','134217728'];
async function probe(path:string,timeout:number):Promise<Probe>{
  const {stdout}=await execute('ffprobe',['-v','error',...inputOptions,'-show_streams','-show_format','-of','json',path],{timeout,maxBuffer:256*1024,killSignal:'SIGKILL'});
  return JSON.parse(stdout);
}
function compatible(data:Probe){
  const video=data.streams?.filter(s=>s.codec_type==='video')??[], audio=data.streams?.filter(s=>s.codec_type==='audio')??[];
  return video.length===1&&video[0].codec_name==='h264'&&video[0].pix_fmt==='yuv420p'&&audio.length<=1&&audio.every(s=>s.codec_name==='aac')&&data.format?.format_name?.includes('mp4')===true&&!/^qt\s*$/i.test(data.format?.tags?.major_brand??'');
}
/** Convert only when needed. No external service, no public URL, no retained source.
 * Bound the duration, memory, subprocesses and wall time for Cloud Run/Firebase.
 */
export async function normalizeWhatsAppVideo(file:WhatsAppMediaUpload):Promise<WhatsAppMediaUpload>{
  if(file.kind!=='video')return file;
  if(!file.bytes.length||file.bytes.length>WHATSAPP_VIDEO_SOURCE_LIMIT)throw Error('WHATSAPP_VIDEO_SOURCE_TOO_LARGE');
  if(active)throw Error('WHATSAPP_VIDEO_PROCESSING_BUSY');
  active=true;
  let dir:string|undefined;
  try{
    const deadline=Date.now()+35_000;
    const remaining=()=>Math.max(1,deadline-Date.now());
    dir=await mkdtemp(join(tmpdir(),'connect-video-'));
    const source=join(dir,'source'),output=join(dir,'prepared.mp4');
    await writeFile(source,file.bytes,{mode:0o600});
    let info:Probe;
    try{info=await probe(source,Math.min(remaining(),5000));}catch{throw Error('WHATSAPP_VIDEO_INVALID');}
    const video=info.streams?.find(s=>s.codec_type==='video'),duration=Number(info.format?.duration);
    if(!video||!Number.isFinite(duration)||duration<=0||!video.width||!video.height||video.width>4096||video.height>4096)throw Error('WHATSAPP_VIDEO_INVALID');
    const filename=(file.filename.replace(/\.[^.]+$/,'').slice(0,150)||'video')+'.mp4';
    if(file.mime==='video/mp4'&&file.bytes.length<=TARGET_BYTES&&compatible(info))return {...file,filename};
    if(duration>180)throw Error('WHATSAPP_VIDEO_DURATION_LIMIT');
    const base=['-nostdin','-v','error','-y',...inputOptions,'-i',source,'-map','0:v:0','-map','0:a:0?','-map_metadata','-1','-map_chapters','-1','-sn','-dn'];
    const finish=['-movflags','+faststart','-f','mp4',output];
    const run=async(args:string[])=>execute('ffmpeg',args,{timeout:remaining(),maxBuffer:128*1024,killSignal:'SIGKILL'});
    const audio=info.streams?.filter(s=>s.codec_type==='audio')??[];
    if(video.codec_name==='h264'&&video.pix_fmt==='yuv420p'&&audio.every(s=>s.codec_name==='aac')&&file.bytes.length<=TARGET_BYTES){
      try{await run([...base,'-c','copy',...finish]);}catch{/* fall through to encoding */}
      const size=await stat(output).then(s=>s.size).catch(()=>0);
      if(size>0&&size<=TARGET_BYTES&&compatible(await probe(output,Math.min(remaining(),3000))))return {bytes:await readFile(output),kind:'video',mime:'video/mp4',filename};
    }
    const bitrate=Math.min(5_000_000,Math.floor(TARGET_BYTES*8*0.87/duration)-96_000);
    if(bitrate<180_000)throw Error('WHATSAPP_VIDEO_DURATION_LIMIT');
    await run([...base,'-vf','scale=w='min(1920,iw)':h='min(1920,ih)':force_original_aspect_ratio=decrease:force_divisible_by=2','-filter_threads','1','-threads','2','-c:v','libx264','-preset','veryfast','-pix_fmt','yuv420p','-b:v',String(bitrate),'-maxrate',String(bitrate),'-bufsize',String(bitrate*2),'-fpsmax','30','-c:a','aac','-b:a','96k','-ac','2',...finish]);
    const size=(await stat(output)).size;
    if(size<=0||size>TARGET_BYTES)throw Error('WHATSAPP_VIDEO_COMPRESSION_LIMIT');
    const result=await probe(output,Math.min(remaining(),3000));
    if(!compatible(result)||Math.abs(Number(result.format?.duration)-duration)>1.5)throw Error('WHATSAPP_VIDEO_INVALID');
    return {bytes:await readFile(output),kind:'video',mime:'video/mp4',filename};
  }catch(error){
    if(error instanceof Error&&/^WHATSAPP_VIDEO_[A-Z_]+$/.test(error.message))throw error;
    throw Error('WHATSAPP_VIDEO_PROCESSING_FAILED');
  }finally{try{if(dir)await rm(dir,{recursive:true,force:true});}finally{active=false;}}
}
