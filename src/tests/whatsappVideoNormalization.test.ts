import assert from 'node:assert/strict';
import {execFileSync} from 'node:child_process';
import {mkdtempSync,readFileSync,rmSync,writeFileSync} from 'node:fs';
import {join} from 'node:path';
import {tmpdir} from 'node:os';
import {normalizeWhatsAppVideo} from '../core/channels/normalizeWhatsAppVideo';
const dir=mkdtempSync(join(tmpdir(),'connect-video-test-'));
try{
  const source=join(dir,'sample.mov');
  execFileSync('ffmpeg',['-v','error','-f','lavfi','-i','testsrc2=size=180x320:rate=24','-f','lavfi','-i','sine=frequency=440','-t','2','-c:v','mpeg4','-c:a','aac',source]);
  const converted=await normalizeWhatsAppVideo({bytes:readFileSync(source),kind:'video',mime:'video/quicktime',filename:'convite.MOV'});
  assert.equal(converted.mime,'video/mp4');assert.equal(converted.filename,'convite.mp4');assert.ok(converted.bytes.length<15_000_000);
  const out=join(dir,'result.mp4');writeFileSync(out,converted.bytes);
  const info=JSON.parse(execFileSync('ffprobe',['-v','error','-show_streams','-show_format','-of','json',out],{encoding:'utf8'}));
  assert.equal(info.streams.find((s:any)=>s.codec_type==='video').codec_name,'h264');
  assert.equal(info.streams.find((s:any)=>s.codec_type==='audio').codec_name,'aac');
  assert.ok(Math.abs(Number(info.format.duration)-2)<0.2);
  const same=await normalizeWhatsAppVideo(converted);assert.deepEqual(same.bytes,converted.bytes);
  await assert.rejects(normalizeWhatsAppVideo({bytes:Buffer.from('not a video'),kind:'video',mime:'video/mp4',filename:'broken.mp4'}),/WHATSAPP_VIDEO_INVALID/);
  console.log('WhatsApp video normalization: real MOV to MP4, H.264/AAC, duration preserved, compatible MP4 unchanged, invalid rejected');
}finally{rmSync(dir,{recursive:true,force:true});}
