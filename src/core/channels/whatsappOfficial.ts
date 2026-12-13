import { mediaFilename, type WhatsAppStoredMedia } from './whatsappMedia';
import { createHmac, timingSafeEqual } from 'node:crypto';

export type WhatsAppContentIssue = { code?: number; originalType?: string };

export type WhatsAppInboundMessage = {
  kind: 'message';
  providerMessageId: string;
  from: string;
  phoneNumberId: string;
  timestamp: string;
  messageType: string;
  text?: string;
  displayBody?: string;
  contentIssue?: WhatsAppContentIssue;
  userCaption?: string;
  lumeviaAd?: true;
  audioMediaId?: string;
  media?: WhatsAppStoredMedia;
  interactiveReply?: { id: string; title: string; parentMessageId: string };
  replyToProviderId?:string;
  /** Self-reported profile label, not a verified legal identity. */
  senderDisplayName?: string;
};

export function asWhatsAppConversationInput(event: WhatsAppInboundMessage): WhatsAppInboundMessage {
  return event.userCaption ? { ...event, messageType: 'text', text: event.userCaption } : event;
}

export type WhatsAppInboundStatus = {
  kind: 'status';
  providerMessageId: string;
  phoneNumberId: string;
  timestamp: string;
  status: string;
  recipientId?: string;
};

export type WhatsAppNormalizedEvent = WhatsAppInboundMessage | WhatsAppInboundStatus;

function clean(value: unknown, max = 1024): string {
  return typeof value === 'string' ? value.trim().slice(0, max) : '';
}

function isLumeviaAd(referral: { source_type?: unknown; headline?: unknown; body?: unknown; source_url?: unknown } | undefined): boolean {
  if (referral?.source_type !== 'ad') return false;
  if (/\blum[eé]via\b/i.test([clean(referral.headline, 512), clean(referral.body, 2048)].join(' '))) return true;
  try {
    const url = new URL(clean(referral.source_url, 2048));
    return url.protocol === 'https:' && url.hostname === 'lumevia.millionsnest.com';
  } catch {
    return false;
  }
}

export function verifyWhatsAppWebhookChallenge(
  query: Record<string, unknown>,
  verifyToken: string,
): { ok: true; challenge: string } | { ok: false } {
  const mode = clean(query['hub.mode'], 64);
  const token = clean(query['hub.verify_token'], 512);
  const challenge = clean(query['hub.challenge'], 4096);

  if (
    mode !== 'subscribe' ||
    !verifyToken ||
    token !== verifyToken ||
    !challenge
  ) {
    return { ok: false };
  }

  return { ok: true, challenge };
}

export function verifyWhatsAppSignature(
  rawBody: Buffer,
  signatureHeader: string | undefined,
  appSecret: string,
): boolean {
  const signature = clean(signatureHeader, 256);
  if (!appSecret || !signature.startsWith('sha256=')) return false;

  const suppliedHex = signature.slice('sha256='.length);
  if (!/^[a-f0-9]{64}$/i.test(suppliedHex)) return false;

  const expectedHex = createHmac('sha256', appSecret).update(rawBody).digest('hex');

  const supplied = Buffer.from(suppliedHex, 'hex');
  const expected = Buffer.from(expectedHex, 'hex');
  return supplied.length === expected.length && timingSafeEqual(supplied, expected);
}

/**
 * Normalizes only the provider envelope. This function does not persist,
 * authorize, classify or log message bodies. Domain routing remains in Core.
 */
export function normalizeWhatsAppWebhookEnvelope(payload: unknown): WhatsAppNormalizedEvent[] {
  if (!payload || typeof payload !== 'object' || Array.isArray(payload)) return [];
  const root = payload as Record<string, unknown>;
  if (root.object !== 'whatsapp_business_account') return [];

  const events: WhatsAppNormalizedEvent[] = [];
  const entries = Array.isArray(root.entry) ? root.entry : [];

  for (const rawEntry of entries) {
    if (!rawEntry || typeof rawEntry !== 'object' || Array.isArray(rawEntry)) continue;
    const changes = Array.isArray((rawEntry as any).changes) ? (rawEntry as any).changes : [];

    for (const rawChange of changes) {
      const value = rawChange && typeof rawChange === 'object' ? (rawChange as any).value : null;
      if (!value || typeof value !== 'object') continue;

      const phoneNumberId = clean(value?.metadata?.phone_number_id, 128);

      const messages = Array.isArray(value.messages) ? value.messages : [];
      const contacts = Array.isArray(value.contacts) ? value.contacts : [];
      for (const rawMessage of messages) {
        if (!rawMessage || typeof rawMessage !== 'object') continue;
        const message = rawMessage as any;
        const providerMessageId = clean(message.id, 256);
        const from = clean(message.from, 64);
        const timestamp = clean(message.timestamp, 64);
        const providerType = clean(message.type, 64);
        const messageType = /^[a-z][a-z0-9_]*$/.test(providerType) ? providerType : 'unknown';
        if (!providerMessageId || !from || !phoneNumberId) continue;

        const text = messageType === 'text' ? clean(message?.text?.body, 4096) : '';
        const userCaption = messageType === 'button' ? clean(message.button?.text, 256)
          : ['image', 'video', 'document'].includes(messageType) ? clean(message[messageType]?.caption, 4096) : '';
        const lumeviaAd = isLumeviaAd(message.referral);
        const replyType = message.interactive?.type;
        const selection = messageType === 'interactive' && ['button_reply', 'list_reply'].includes(replyType)
          ? message.interactive[replyType] : undefined;
        const replyId = clean(selection?.id, 256);
        const parentMessageId = clean(message.context?.id, 300);
        const replyToProviderId=messageType==='reaction'?clean(message.reaction?.message_id,300):parentMessageId;
        const interactiveReply = replyId && parentMessageId
          ? { id: replyId, title: clean(selection?.title, 100), parentMessageId } : undefined;
        const attachment = ['image', 'video', 'audio', 'document', 'sticker'].includes(messageType)
          ? message[messageType] : undefined;
        const mediaId = clean(attachment?.id, 64);
        const filename = messageType === 'document' ? mediaFilename(attachment?.filename) : '';
        const media = /^\d{1,32}$/.test(mediaId) ? { id: mediaId, ...(filename ? { filename } : {}) } : undefined;
        const location = message.location;
        const coordinates = typeof location?.latitude === 'number' && Math.abs(location.latitude) <= 90 &&
          typeof location?.longitude === 'number' && Math.abs(location.longitude) <= 180
          ? `${location.latitude}, ${location.longitude}` : '';
        const locationBody = [clean(location?.name, 256), clean(location?.address, 512), coordinates].filter(Boolean).join('\n');
        const sharedContacts = messageType === 'contacts' && Array.isArray(message.contacts)
          ? message.contacts.slice(0, 12).map((contact: any) => [
            clean(contact?.name?.formatted_name, 256),
            ...(Array.isArray(contact?.phones) ? contact.phones.slice(0, 5).map((phone: any) => clean(phone?.phone, 64)) : []),
          ].filter(Boolean).join(' · ')).filter(Boolean).join('\n') : '';
        const displayBody = userCaption || (messageType === 'document' ? clean(message.document?.filename, 256)
          : messageType === 'reaction' ? clean(message.reaction?.emoji, 32)
          : messageType === 'location' ? locationBody
          : messageType === 'interactive' ? clean(selection?.title, 100)
          : sharedContacts);
        const code = Array.isArray(message.errors)
          ? message.errors.map((error: any) => error?.code).find((value: unknown) =>
            typeof value === 'number' && Number.isSafeInteger(value) && value > 0) : undefined;
        const subtype = clean(message.unsupported?.type, 64);
        const originalType = /^[a-z][a-z0-9_]*$/.test(subtype) ? subtype : undefined;
        const contentIssue = !text && !displayBody && !media && (code || originalType)
          ? { ...(code ? { code } : {}), ...(originalType ? { originalType } : {}) } : undefined;
        // Only trust the contact object whose wa_id matches this actual sender.
        // Do not transfer a label from another contact in the same envelope.
        const matchingContact = contacts.find((contact: any) =>
          contact && clean(contact.wa_id, 64) === from);
        const senderDisplayName = typeof matchingContact?.profile?.name === 'string'
          ? matchingContact.profile.name : '';
        events.push({
          kind: 'message',
          providerMessageId,
          from,
          phoneNumberId,
          timestamp,
          messageType,
          ...(text ? { text } : {}),
          ...(userCaption ? { userCaption } : {}),
          ...(displayBody ? { displayBody } : {}),
          ...(contentIssue ? { contentIssue } : {}),
          ...(lumeviaAd ? { lumeviaAd: true } : {}),
          ...(interactiveReply ? { interactiveReply } : {}),
          ...(replyToProviderId?{replyToProviderId}:{}),
          ...(media ? { media } : {}),
          ...(media && messageType === 'audio' ? { audioMediaId: media.id } : {}),
          ...(senderDisplayName ? { senderDisplayName } : {}),
        });
      }

      const statuses = Array.isArray(value.statuses) ? value.statuses : [];
      for (const rawStatus of statuses) {
        if (!rawStatus || typeof rawStatus !== 'object') continue;
        const status = rawStatus as any;
        const providerMessageId = clean(status.id, 256);
        const timestamp = clean(status.timestamp, 64);
        const statusName = clean(status.status, 64);
        if (!providerMessageId || !phoneNumberId || !statusName) continue;

        const recipientId = clean(status.recipient_id, 64);
        events.push({
          kind: 'status',
          providerMessageId,
          phoneNumberId,
          timestamp,
          status: statusName,
          ...(recipientId ? { recipientId } : {}),
        });
      }
    }
  }

  return events;
}
