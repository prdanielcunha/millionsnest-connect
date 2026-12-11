import { mediaFilename, type WhatsAppStoredMedia } from './whatsappMedia';
import { createHmac, timingSafeEqual } from 'node:crypto';

export type WhatsAppInboundMessage = {
  kind: 'message';
  providerMessageId: string;
  from: string;
  phoneNumberId: string;
  timestamp: string;
  messageType: string;
  text?: string;
  displayBody?: string;
  userCaption?: string;
  lumeviaAd?: true;
  audioMediaId?: string;
  media?: WhatsAppStoredMedia;
  interactiveReply?: { id: string; title: string; parentMessageId: string };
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
        const messageType = clean(message.type, 64);
        if (!providerMessageId || !from || !phoneNumberId) continue;

        const text = messageType === 'text' ? clean(message?.text?.body, 4096) : '';
        const userCaption = messageType === 'button' ? clean(message.button?.text, 256)
          : ['image', 'video', 'document'].includes(messageType) ? clean(message[messageType]?.caption, 4096) : '';
        const displayBody = userCaption || (messageType === 'document' ? clean(message.document?.filename, 256)
          : messageType === 'reaction' ? clean(message.reaction?.emoji, 32)
          : messageType === 'location' ? clean(message.location?.name, 256) || clean(message.location?.address, 512) : '');
        const referral = message.referral;
        const lumeviaAd = referral?.source_type === 'ad' && /\blum[eé]via\b/i.test(
          [clean(referral.headline, 512), clean(referral.body, 2048)].join(' '));
        const replyType = message.interactive?.type;
        const selection = messageType === 'interactive' && ['button_reply', 'list_reply'].includes(replyType)
          ? message.interactive[replyType] : undefined;
        const replyId = clean(selection?.id, 256);
        const parentMessageId = clean(message.context?.id, 300);
        const interactiveReply = replyId && parentMessageId
          ? { id: replyId, title: clean(selection?.title, 100), parentMessageId } : undefined;
        const attachment = ['image', 'video', 'audio', 'document', 'sticker'].includes(messageType)
          ? message[messageType] : undefined;
        const mediaId = clean(attachment?.id, 64);
        const filename = messageType === 'document' ? mediaFilename(attachment?.filename) : '';
        const media = /^\d{1,32}$/.test(mediaId) ? { id: mediaId, ...(filename ? { filename } : {}) } : undefined;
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
          ...(lumeviaAd ? { lumeviaAd: true } : {}),
          ...(interactiveReply ? { interactiveReply } : {}),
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
