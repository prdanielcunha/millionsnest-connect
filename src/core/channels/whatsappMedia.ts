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
  'application/pdf': ['document', 16, 'pdf'],
  'text/plain': ['document', 16, 'txt'],
  'application/msword': ['document', 16, 'doc'],
  'application/vnd.openxmlformats-officedocument.wordprocessingml.document': ['document', 16, 'docx'],
  'application/vnd.ms-excel': ['document', 16, 'xls'],
  'application/vnd.openxmlformats-officedocument.spreadsheetml.sheet': ['document', 16, 'xlsx'],
  'application/vnd.ms-powerpoint': ['document', 16, 'ppt'],
  'application/vnd.openxmlformats-officedocument.presentationml.presentation': ['document', 16, 'pptx'],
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
export const whatsappAttachmentAccept=[...Object.keys(whatsappUploadFormats),...Object.keys(whatsappVideoSourceFormats),'.mov','.qt','.m4v','.mp4','.webm','.mkv','.3gp','.jpeg'].join(',');
export function whatsappAttachmentSource(mimeValue:string,filename:string){
  const mime=mediaMime(mimeValue),extension=filename.split('.').at(-1)?.toLowerCase()??'';
  const video=Object.entries(whatsappVideoSourceFormats).find(([type])=>type===mime)??Object.entries(whatsappVideoSourceFormats).find(([,extensions])=>(extensions as readonly string[]).includes(extension));
  if(video)return {mime:video[0],kind:'video' as const,maxBytes:WHATSAPP_VIDEO_SOURCE_LIMIT,extension:video[1][0]};
  const normalized=mime==='video/3gp'?'video/3gpp':mime;
  const known=whatsappUploadFormat(normalized)?normalized:Object.entries(whatsappUploadFormats).find(([,format])=>format[2]===extension||extension==='jpeg'&&format[2]==='jpg')?.[0];
  const format=known?whatsappUploadFormat(known):undefined;
  return known&&format?{mime:known,kind:format[0],maxBytes:format[1]*1024*1024,extension:format[2]}:undefined;
}
