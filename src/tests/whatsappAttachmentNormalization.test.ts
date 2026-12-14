import assert from 'node:assert/strict';
import {execFileSync} from 'node:child_process';
import {mkdtempSync,readFileSync,rmSync,writeFileSync} from 'node:fs';
import {join} from 'node:path';
import {tmpdir} from 'node:os';
import {normalizeWhatsAppAttachment} from '../core/channels/normalizeWhatsAppAttachment';
const dir=mkdtempSync(join(tmpdir(),'connect-attachment-test-'));
try{
 const pic=join(dir,'pic.webp');execFileSync('convert',['-size','320x240','gradient:blue-red',pic]);
 const image=await normalizeWhatsAppAttachment({kind:'image',mime:'image/webp',filename:'pic.webp',bytes:readFileSync(pic)});
 assert.equal(image.mime,'image/jpeg');assert.ok(image.bytes.length<4_900_000);
 const heic=join(dir,'pic.heic');execFileSync('convert',['-limit','thread','1',pic,heic],{stdio:'ignore'});
 execFileSync('identify',['-ping',heic],{stdio:'inherit'});
 const apple=await normalizeWhatsAppAttachment({kind:'image',mime:'image/heic',filename:'pic.heic',bytes:readFileSync(heic)});
 assert.equal(apple.mime,'image/jpeg');
 assert.deepEqual((await normalizeWhatsAppAttachment(image)).bytes,image.bytes);
 const wav=join(dir,'voice.wav');execFileSync('ffmpeg',['-v','error','-f','lavfi','-i','sine=frequency=440','-t','2',wav]);
 const audio=await normalizeWhatsAppAttachment({kind:'audio',mime:'audio/wav',filename:'voice.wav',bytes:readFileSync(wav)});
 assert.equal(audio.mime,'audio/mpeg');assert.ok(audio.bytes.length<15_000_000);
 assert.deepEqual((await normalizeWhatsAppAttachment(audio)).bytes,audio.bytes);
 const doc={kind:'document' as const,mime:'application/pdf',filename:'file.pdf',bytes:Buffer.alloc(20*1024*1024)};
 assert.equal(await normalizeWhatsAppAttachment(doc),doc);
 await assert.rejects(normalizeWhatsAppAttachment({kind:'image',mime:'image/heic',filename:'bad.heic',bytes:Buffer.from('invalid')}),/WHATSAPP_MEDIA_/);
 console.log('Real image HEIC/WebP -> JPEG, audio WAV -> MP3, original document preserved');
}finally{rmSync(dir,{recursive:true,force:true});}
