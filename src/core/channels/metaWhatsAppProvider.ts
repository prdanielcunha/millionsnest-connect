import { mediaMime, whatsappUploadFormat, WHATSAPP_MEDIA_LIMIT, type WhatsAppMediaUpload } from './whatsappMedia';

export type WhatsAppInteractiveRow = { id: string; title: string; description?: string };
export type WhatsAppInteractive = {
  menuId: string;
  body: string;
  rows: readonly WhatsAppInteractiveRow[];
  listButton?: string;
};

export type WhatsAppProviderSendTextInput = {
  phoneNumberId: string;
  recipientPhone: string;
  text: string;
  interactive?: WhatsAppInteractive;
  replyToProviderId?: string;
};

export type WhatsAppProviderSendResult = {
  providerMessageId: string;
};

export interface WhatsAppProvider {
  sendText(input: WhatsAppProviderSendTextInput): Promise<WhatsAppProviderSendResult>;
  sendReaction?(input:{phoneNumberId:string;recipientPhone:string;targetProviderId:string;emoji:string}):Promise<WhatsAppProviderSendResult>;
  sendMedia?(input: { phoneNumberId: string; recipientPhone: string; mediaId: string; file: WhatsAppMediaUpload }): Promise<WhatsAppProviderSendResult>;
  uploadMedia?(phoneNumberId: string, file: WhatsAppMediaUpload): Promise<string>;
}

export type MetaWhatsAppProviderOptions = {
  accessToken: string;
  graphApiVersion: string;
  fetchImpl?: typeof fetch;
  timeoutMs?: number;
};

function safeId(value: string, maxLength: number): string {
  const clean = value.trim();
  if (!clean || clean.length > maxLength || !/^[a-zA-Z0-9._:-]+$/.test(clean)) {
    throw new Error('WHATSAPP_PROVIDER_ID_INVALID');
  }
  return clean;
}

function safePhone(value: string): string {
  const clean = value.replace(/\D/g, '');
  if (clean.length < 8 || clean.length > 20) {
    throw new Error('WHATSAPP_RECIPIENT_INVALID');
  }
  return clean;
}

function safeText(value: string): string {
  const clean = value.replace(/\u0000/g, '').trim();
  if (!clean || clean.length > 4096) {
    throw new Error('WHATSAPP_REPLY_TEXT_INVALID');
  }
  return clean;
}

function safeVersion(value: string): string {
  const clean = value.trim();
  if (!/^v\d{1,3}\.\d{1,3}$/.test(clean)) {
    throw new Error('WHATSAPP_GRAPH_VERSION_INVALID');
  }
  return clean;
}

/**
 * Official Meta WhatsApp Business Platform adapter.
 *
 * Policy windows, pricing and template rules are intentionally not hard-coded.
 * Activation requires an explicit server-side policy acknowledgement and Meta
 * remains the final authority for whether a message is accepted.
 */
function interactivePayload({ body, rows, listButton }: WhatsAppInteractive) {
  if (!body || body.length > 1024 || rows.length < 1 || rows.length > (listButton ? 10 : 3) ||
      (listButton && listButton.length > 20) ||
      new Set(rows.map(row => row.id)).size !== rows.length ||
      rows.some(row => !/^[a-z0-9:_-]{1,100}$/.test(row.id) || !row.title ||
        row.title.length > (listButton ? 24 : 20) || (row.description?.length ?? 0) > 72)) {
    throw new Error('WHATSAPP_INTERACTIVE_INVALID');
  }
  return listButton
    ? { type: 'list', body: { text: body }, action: { button: listButton, sections: [{ rows }] } }
    : { type: 'button', body: { text: body }, action: {
        buttons: rows.map(({ id, title }) => ({ type: 'reply', reply: { id, title } })),
      } };
}

export class MetaWhatsAppProvider implements WhatsAppProvider {
  private readonly accessToken: string;
  private readonly graphApiVersion: string;
  private readonly fetchImpl: typeof fetch;
  private readonly timeoutMs: number;

  constructor(options: MetaWhatsAppProviderOptions) {
    this.accessToken = options.accessToken.trim();
    if (!this.accessToken) throw new Error('WHATSAPP_ACCESS_TOKEN_MISSING');
    this.graphApiVersion = safeVersion(options.graphApiVersion);
    this.fetchImpl = options.fetchImpl ?? globalThis.fetch.bind(globalThis);
    this.timeoutMs = Math.max(1_000, Math.min(options.timeoutMs ?? 10_000, 30_000));
  }

  /** Read-only discovery of the already configured number. No registration or configuration mutation. */
  async getCoexistenceStatus(id:string):Promise<'active'|'not_active'|'unknown'> {
    const phoneNumberId=safeId(id,128);
    try{
      const url=new URL('https://graph.facebook.com/'+this.graphApiVersion+'/'+encodeURIComponent(phoneNumberId));
      url.searchParams.set('fields','is_on_biz_app,platform_type');
      const response=await this.fetchImpl(url,{method:'GET',redirect:'error',cache:'no-store',signal:AbortSignal.timeout(this.timeoutMs),headers:{Authorization:'Bearer '+this.accessToken,Accept:'application/json'}});
      if(!response.ok)return 'unknown';
      const data=await response.json();
      if(data?.id!==phoneNumberId||typeof data.is_on_biz_app!=='boolean'||typeof data.platform_type!=='string')return 'unknown';
      return data.is_on_biz_app&&data.platform_type==='CLOUD_API'?'active':'not_active';
    }catch{return 'unknown';}
  }

  async getDisplayPhoneNumber(id: string): Promise<string> {
    const phoneNumberId = safeId(id, 128);
    try {
      const response = await this.fetchImpl(`https://graph.facebook.com/${this.graphApiVersion}/${encodeURIComponent(phoneNumberId)}?fields=display_phone_number`, {
        method: 'GET', redirect: 'error', signal: AbortSignal.timeout(this.timeoutMs),
        headers: { Authorization: `Bearer ${this.accessToken}`, Accept: 'application/json' },
      });
      if (!response.ok) throw new Error();
      const data = await response.json();
      if (data?.id !== phoneNumberId || typeof data.display_phone_number !== 'string' || !/^\+?[0-9 ()-]{8,32}$/.test(data.display_phone_number)) throw new Error();
      const number = data.display_phone_number.replace(/\D/g, '');
      if (!/^[1-9][0-9]{7,14}$/.test(number)) throw new Error();
      return number;
    } catch { throw new Error('WHATSAPP_SUPPORT_NUMBER_UNAVAILABLE'); }
  }

  /** Retrieves only a bounded Ogg voice message from this registered number. */
  async downloadVoiceMessage(phoneNumberId: string, mediaId: string): Promise<Buffer> {
    const { bytes } = await this.downloadMedia(phoneNumberId, mediaId, 512 * 1024, true);
    if (bytes.toString('ascii', 0, 4) !== 'OggS') throw new Error('WHATSAPP_AUDIO_FORMAT_DENIED');
    return bytes;
  }

  async downloadMedia(phoneNumberId: string, mediaId: string, limit = WHATSAPP_MEDIA_LIMIT, voiceOnly = false) {
    if (!/^\d{1,32}$/.test(mediaId)) throw new Error('WHATSAPP_MEDIA_ID_INVALID');
    const metadataUrl = new URL(`https://graph.facebook.com/${this.graphApiVersion}/${mediaId}`);
    metadataUrl.searchParams.set('phone_number_id', safeId(phoneNumberId, 128));
    const options: RequestInit = {
      method: 'GET', redirect: 'error', cache: 'no-store',
      signal: AbortSignal.timeout(this.timeoutMs), headers: { Authorization: `Bearer ${this.accessToken}` },
    };
    const response = await this.fetchImpl(metadataUrl, options);
    if (!response.ok) throw new Error('WHATSAPP_AUDIO_METADATA_UNAVAILABLE');
    const metadata = await response.json();
    if (metadata?.id !== mediaId || typeof metadata.url !== 'string' ||
        (voiceOnly && !/^audio\/ogg(?:;|$)/i.test(metadata.mime_type ?? '')) ||
        !Number.isSafeInteger(Number(metadata.file_size)) || Number(metadata.file_size) < 1 || Number(metadata.file_size) > limit) {
      throw new Error('WHATSAPP_AUDIO_METADATA_INVALID');
    }

    const url = new URL(metadata.url);
    if (!['https://lookaside.fbsbx.com', 'https://lookaside.facebook.com'].includes(url.origin) || url.username || url.password) {
      throw new Error('WHATSAPP_AUDIO_ORIGIN_DENIED');
    }
    const download = await this.fetchImpl(url, options);
    if (!download.ok || !download.body || Number(download.headers.get('content-length')) > limit) {
      await download.body?.cancel();
      throw new Error('WHATSAPP_AUDIO_DOWNLOAD_INVALID');
    }
    const reader = download.body.getReader();
    const chunks: Uint8Array[] = [];
    let bytes = 0;
    try {
      for (;;) {
        const part = await reader.read();
        if (part.done) break;
        bytes += part.value.byteLength;
        if (bytes > limit || bytes > Number(metadata.file_size)) throw new Error('WHATSAPP_AUDIO_TOO_LARGE');
        chunks.push(part.value);
      }
    } finally {
      await reader.cancel().catch(() => {});
    }
    if (bytes !== Number(metadata.file_size)) throw new Error('WHATSAPP_AUDIO_DOWNLOAD_INVALID');
    const mime = mediaMime(typeof metadata.mime_type === 'string' ? metadata.mime_type : '');
    const type = whatsappUploadFormat(mime) || mime === 'image/webp' || mime === 'image/gif' ? mime : 'application/octet-stream';
    return { bytes: Buffer.concat(chunks, bytes), mime: type };
  }

  /** Only Meta-approved, parameter-free templates; never arbitrary first-contact text. */
  async sendApprovedTemplate(input:{
    phoneNumberId:string
    recipientPhone:string
    templateName:string
    language:'pt_BR'|'en_US'|'es'
  }):Promise<WhatsAppProviderSendResult>{
    const phoneNumberId=safeId(input.phoneNumberId,128);
    const recipientPhone=safePhone(input.recipientPhone);
    const templateName=input.templateName.trim();
    if(!/^[a-z0-9_]{1,512}$/.test(templateName))throw new Error('WHATSAPP_TEMPLATE_NAME_INVALID');
    if(!['pt_BR','en_US','es'].includes(input.language))throw new Error('WHATSAPP_TEMPLATE_LANGUAGE_INVALID');
    const controller=new AbortController();
    const timeout=setTimeout(()=>controller.abort(),this.timeoutMs);
    try{
      const response=await this.fetchImpl(
        'https://graph.facebook.com/'+this.graphApiVersion+'/'+encodeURIComponent(phoneNumberId)+'/messages',{
          method:'POST',
          headers:{
            Authorization:'Bearer '+this.accessToken,
            'Content-Type':'application/json',Accept:'application/json',
          },
          body:JSON.stringify({
            messaging_product:'whatsapp',
            recipient_type:'individual',
            to:recipientPhone,
            type:'template',
            template:{name:templateName,language:{code:input.language}},
          }),
          signal:controller.signal,cache:'no-store',
        },
      );
      const payload=await response.json().catch(()=>({})) as {
        messages?:Array<{id?:unknown}>;error?:{code?:unknown}
      };
      if(!response.ok){
        const code=String(payload.error?.code??response.status).slice(0,40);
        throw new Error('WHATSAPP_PROVIDER_REJECTED:'+code);
      }
      const providerMessageId=payload.messages?.[0]?.id;
      if(typeof providerMessageId!=='string'||!providerMessageId.trim())
        throw new Error('WHATSAPP_PROVIDER_RESPONSE_INVALID');
      return {providerMessageId:providerMessageId.trim().slice(0,300)};
    }catch(error){
      if(error instanceof Error&&error.name==='AbortError')
        throw new Error('WHATSAPP_PROVIDER_TIMEOUT');
      throw error;
    }finally{clearTimeout(timeout)}
  }


  async sendText(input: WhatsAppProviderSendTextInput): Promise<WhatsAppProviderSendResult> {
    const text = safeText(input.text);
    return this.sendMessage(input.phoneNumberId, input.recipientPhone, input.interactive
      ? { type: 'interactive', interactive: interactivePayload(input.interactive) }
      : { type: 'text', text: { preview_url: false, body: text }, ...(input.replyToProviderId ? { context:{message_id:input.replyToProviderId} } : {}) });
  }

  async sendReaction(input:{phoneNumberId:string;recipientPhone:string;targetProviderId:string;emoji:string}) {
    if (!['👍','❤️','😂','😮','😢','🙏',''].includes(input.emoji) || !input.targetProviderId || input.targetProviderId.length>300) throw new Error('WHATSAPP_REACTION_INVALID');
    return this.sendMessage(input.phoneNumberId,input.recipientPhone,{type:'reaction',reaction:{message_id:input.targetProviderId,emoji:input.emoji}});
  }

  async uploadMedia(phoneNumberId: string, file: WhatsAppMediaUpload) {
    const data = new FormData();
    data.set('messaging_product', 'whatsapp');
    data.set('file', new Blob([new Uint8Array(file.bytes)], { type: file.mime }), file.filename);
    const response = await this.fetchImpl(
      `https://graph.facebook.com/${this.graphApiVersion}/${safeId(phoneNumberId, 128)}/media`,
      { method: 'POST', headers: { Authorization: `Bearer ${this.accessToken}` }, body: data,
        signal: AbortSignal.timeout(30000), redirect: 'error', cache: 'no-store' },
    );
    const result = await response.json().catch(() => null);
    if (!response.ok || typeof result?.id !== 'string' || !/^\d{1,32}$/.test(result.id)) {
      throw new Error('WHATSAPP_MEDIA_UPLOAD_UNAVAILABLE');
    }
    return result.id;
  }

  async sendMedia(input: { phoneNumberId: string; recipientPhone: string; mediaId: string; file: WhatsAppMediaUpload }) {
    const { kind, filename } = input.file;
    return this.sendMessage(input.phoneNumberId, input.recipientPhone, {
      type: kind, [kind]: { id: input.mediaId, ...(kind === 'document' ? { filename } : {}) },
    });
  }

  private async sendMessage(numberId: string, recipient: string, message: Record<string, unknown>) {
    const phoneNumberId = safeId(numberId, 128);
    const recipientPhone = safePhone(recipient);
    const controller = new AbortController();
    const timeout = setTimeout(() => controller.abort(), this.timeoutMs);

    try {
      const response = await this.fetchImpl(
        `https://graph.facebook.com/${this.graphApiVersion}/${encodeURIComponent(phoneNumberId)}/messages`,
        {
          method: 'POST',
          headers: {
            Authorization: `Bearer ${this.accessToken}`,
            'Content-Type': 'application/json',
            Accept: 'application/json',
          },
          body: JSON.stringify({
            messaging_product: 'whatsapp',
            recipient_type: 'individual',
            to: recipientPhone,
            ...message,
          }),
          signal: controller.signal,
          cache: 'no-store',
        },
      );

      const payload = await response.json().catch(() => ({})) as {
        messages?: Array<{ id?: unknown }>;
        error?: { code?: unknown; type?: unknown };
      };

      if (!response.ok) {
        const providerCode =
          typeof payload.error?.code === 'number' || typeof payload.error?.code === 'string'
            ? String(payload.error.code).slice(0, 40)
            : String(response.status);
        throw new Error(`WHATSAPP_PROVIDER_REJECTED:${providerCode}`);
      }

      const providerMessageId = payload.messages?.[0]?.id;
      if (typeof providerMessageId !== 'string' || !providerMessageId.trim()) {
        throw new Error('WHATSAPP_PROVIDER_RESPONSE_INVALID');
      }

      return { providerMessageId: providerMessageId.trim().slice(0, 300) };
    } catch (error) {
      if (error instanceof Error && error.name === 'AbortError') {
        throw new Error('WHATSAPP_PROVIDER_TIMEOUT');
      }
      throw error;
    } finally {
      clearTimeout(timeout);
    }
  }
}

export function createMetaWhatsAppProviderFromEnv(
  env: NodeJS.ProcessEnv,
  fetchImpl?: typeof fetch,
): MetaWhatsAppProvider {
  return new MetaWhatsAppProvider({
    accessToken: env.CONNECT_WHATSAPP_ACCESS_TOKEN || '',
    graphApiVersion: env.CONNECT_WHATSAPP_GRAPH_API_VERSION || '',
    fetchImpl,
  });
}

export function isWhatsAppHumanReplyConfigured(env: NodeJS.ProcessEnv): boolean {
  return (
    env.CONNECT_INBOX_HUMAN_REPLY_ENABLED?.trim().toLowerCase() === 'true' &&
    env.CONNECT_WHATSAPP_PROVIDER_DISPATCH_ENABLED?.trim().toLowerCase() === 'true' &&
    env.CONNECT_WHATSAPP_REPLY_POLICY_ACK?.trim() === 'CONNECT_WHATSAPP_REPLY_POLICY_READY' &&
    Boolean(env.CONNECT_WHATSAPP_ACCESS_TOKEN?.trim()) &&
    /^v\d{1,3}\.\d{1,3}$/.test(env.CONNECT_WHATSAPP_GRAPH_API_VERSION?.trim() || '')
  );
}
