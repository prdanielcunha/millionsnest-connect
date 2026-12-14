export const WHATSAPP_MEDIA_LIMIT = 16 * 1024 * 1024;

export const whatsappUploadFormats = {
  'image/jpeg': ['image', 5, 'jpg'],
  'image/png': ['image', 5, 'png'],
  'audio/aac': ['audio', 16, 'aac'],
  'audio/mp4': ['audio', 16, 'm4a'],
  'audio/mpeg': ['audio', 16, 'mp3'],
  'audio/amr': ['audio', 16, 'amr'],
  'audio/ogg': ['audio', 16, 'ogg'],
  'video/mp4': ['video', 16, 'mp4'],
  'video/3gpp': ['video', 16, '3gp'],
  'application/pdf': ['document', 25, 'pdf'],
  'text/plain': ['document', 25, 'txt'],
  'application/msword': ['document', 25, 'doc'],
  'application/vnd.openxmlformats-officedocument.wordprocessingml.document': ['document', 25, 'docx'],
  'application/vnd.ms-excel': ['document', 25, 'xls'],
  'application/vnd.openxmlformats-officedocument.spreadsheetml.sheet': ['document', 25, 'xlsx'],
  'application/vnd.ms-powerpoint': ['document', 25, 'ppt'],
  'application/vnd.openxmlformats-officedocument.presentationml.presentation': ['document', 25, 'pptx'],
} as const;

export type WhatsAppMediaKind = 'image' | 'audio' | 'video' | 'document';
export type WhatsAppMediaUpload = { bytes: Uint8Array; mime: string; kind: WhatsAppMediaKind; filename: string };
export type WhatsAppStoredMedia = { id: string; filename?: string };

export function mediaFilename(value: unknown): string {
  return typeof value === 'string'
    ? value.replace(/[\p{C}/\\]/gu, '_').trim().slice(0, 160).replace(/^\.+$/, '')
    : '';
}

export function mediaMime(value: string) {
  return value.split(';', 1)[0].trim().toLowerCase();
}

export function whatsappUploadFormat(value: string) {
  const mime = mediaMime(value);
  return Object.hasOwn(whatsappUploadFormats, mime)
    ? whatsappUploadFormats[mime as keyof typeof whatsappUploadFormats] : undefined;
}

/** Source video intake differs from the official WhatsApp delivery contract. */
export const WHATSAPP_VIDEO_SOURCE_LIMIT=25*1024*1024;
export const whatsappVideoSourceFormats={
  'video/mp4':['mp4','m4v'], 'video/quicktime':['mov','qt'],
  'video/3gpp':['3gp'], 'video/webm':['webm'], 'video/x-matroska':['mkv'],
} as const;
export const WHATSAPP_ATTACHMENT_SOURCE_LIMIT=25*1024*1024;
export const whatsappImageSourceFormats={'image/jpeg':['jpg','jpeg'],'image/png':['png'],'image/heic':['heic'],'image/heif':['heif'],'image/webp':['webp'],'image/bmp':['bmp'],'image/tiff':['tif','tiff']} as const;
export const whatsappAudioSourceFormats={'audio/aac':['aac'],'audio/mp4':['m4a'],'audio/mpeg':['mp3'],'audio/amr':['amr'],'audio/ogg':['ogg','opus'],'audio/wav':['wav'],'audio/x-wav':['wav'],'audio/webm':['webm'],'audio/flac':['flac'],'audio/aiff':['aif','aiff']} as const;
export const whatsappAttachmentAccept=[...new Set([...Object.keys(whatsappUploadFormats),...Object.entries({...whatsappVideoSourceFormats,...whatsappImageSourceFormats,...whatsappAudioSourceFormats}).flatMap(([mime,extensions])=>[mime,...extensions.map(ext=>'.'+ext)])])].join(',');
export function whatsappAttachmentSource(mimeValue:string,filename:string){
  const mime=mediaMime(mimeValue),extension=filename.split('.').at(-1)?.toLowerCase()??'';
  const groups=[['image',whatsappImageSourceFormats],['audio',whatsappAudioSourceFormats],['video',whatsappVideoSourceFormats]] as const;
  for(const [kind,formats] of groups){const match=Object.entries(formats).find(([type])=>type===mime);if(match)return {mime:match[0],kind,maxBytes:WHATSAPP_ATTACHMENT_SOURCE_LIMIT,extension:match[1][0]};}
  // Only infer from suffix when the browser cannot identify the media or uses a generic MIME.
  if(!mime||mime==='application/octet-stream'||mime==='binary/octet-stream')for(const [kind,formats] of [...groups].reverse()){const match=Object.entries(formats).find(([,extensions])=>(extensions as readonly string[]).includes(extension));if(match)return {mime:match[0],kind,maxBytes:WHATSAPP_ATTACHMENT_SOURCE_LIMIT,extension:match[1][0]};}
  const normalized=mime==='video/3gp'?'video/3gpp':mime;
  const known=whatsappUploadFormat(normalized)?normalized:(!mime||mime==='application/octet-stream'||mime==='binary/octet-stream')?Object.entries(whatsappUploadFormats).find(([,format])=>format[2]===extension)?.[0]:undefined;
  const format=known?whatsappUploadFormat(known):undefined;
  return known&&format?{mime:known,kind:format[0],maxBytes:format[1]*1024*1024,extension:format[2]}:undefined;
}
