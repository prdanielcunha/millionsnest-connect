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
