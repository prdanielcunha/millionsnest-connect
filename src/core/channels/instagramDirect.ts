import { createHmac, timingSafeEqual } from 'node:crypto';
import type express from 'express';
import {
  createConversationIdFromChannelIdentity,
  createMessageEvidenceRef,
  createProviderMessageIndexId,
  type ConnectMessageContentStore,
} from '../inbox/messageContentStore';
import { ConnectThreadCommandService } from '../inbox/threadService';
import type { ConnectThreadStore } from '../inbox/threadStore';

const CHANNEL = 'instagram';
const accountIdPattern = /^\d{1,32}$/;

export interface InstagramDirectConfig {
  accountId: string;
  organizationId: string;
  appSecret: string;
  verifyToken: string;
}

export function readInstagramDirectConfig(env: NodeJS.ProcessEnv): InstagramDirectConfig | null {
  if (env.CONNECT_INSTAGRAM_DIRECT_ENABLED !== 'true' || env.CONNECT_HOMOLOGATION_READ_ONLY === 'true') return null;

  const accountId = env.CONNECT_INSTAGRAM_ACCOUNT_ID?.trim() ?? '';
  const organizationId = env.CONNECT_INSTAGRAM_ORGANIZATION_ID?.trim() ?? '';
  const appSecret = env.CONNECT_INSTAGRAM_APP_SECRET?.trim() ?? '';
  const verifyToken = env.CONNECT_INSTAGRAM_VERIFY_TOKEN?.trim() ?? '';
  if (!accountIdPattern.test(accountId) || !/^[a-zA-Z0-9_-]{1,180}$/.test(organizationId) ||
      appSecret.length < 32 || verifyToken.length < 32) return null;

  return { accountId, organizationId, appSecret, verifyToken };
}

function sameBytes(left: Buffer, right: Buffer): boolean {
  return left.length === right.length && timingSafeEqual(left, right);
}

function object(value: unknown): Record<string, unknown> {
  return value && typeof value === 'object' && !Array.isArray(value) ? value as Record<string, unknown> : {};
}

function array(value: unknown): unknown[] {
  return Array.isArray(value) ? value : [];
}

function accountId(value: unknown): string {
  return typeof value === 'string' && accountIdPattern.test(value) ? value : '';
}

export function createInstagramDirectHandlers(
  config: InstagramDirectConfig,
  messages: Pick<ConnectMessageContentStore, 'put'>,
  threadStore: ConnectThreadStore,
) {
  const threads = new ConnectThreadCommandService(threadStore);

  const verify: express.RequestHandler = (req, res) => {
    res.setHeader('Cache-Control', 'no-store');
    const { 'hub.mode': mode, 'hub.verify_token': token, 'hub.challenge': challenge } = req.query;
    if (mode !== 'subscribe' || typeof token !== 'string' ||
        !sameBytes(Buffer.from(token), Buffer.from(config.verifyToken)) ||
        typeof challenge !== 'string' || !/^\d{1,32}$/.test(challenge)) {
      res.sendStatus(403);
      return;
    }
    res.type('text/plain').send(challenge);
  };

  const receive: express.RequestHandler = async (req, res) => {
    res.setHeader('Cache-Control', 'no-store');
    const signature = req.get('X-Hub-Signature-256') ?? '';
    if (!Buffer.isBuffer(req.body) || !/^sha256=[a-f0-9]{64}$/i.test(signature) ||
        !sameBytes(Buffer.from(signature.slice(7), 'hex'), createHmac('sha256', config.appSecret).update(req.body).digest())) {
      res.sendStatus(403);
      return;
    }

    let envelope: Record<string, unknown>;
    try {
      envelope = object(JSON.parse(req.body.toString('utf8')));
    } catch {
      res.sendStatus(400);
      return;
    }

    if (envelope.object !== CHANNEL) {
      res.sendStatus(204);
      return;
    }

    try {
      for (const rawEntry of array(envelope.entry)) {
        const entry = object(rawEntry);
        if (entry.id !== config.accountId) continue;

        for (const rawEvent of array(entry.messaging)) {
          const event = object(rawEvent);
          const senderId = accountId(object(event.sender).id);
          const recipientId = accountId(object(event.recipient).id);
          const message = object(event.message);
          const providerMessageId = message.mid;
          const timestamp = event.timestamp;
          const body = typeof message.text === 'string' ? message.text : undefined;
          if (!senderId || senderId === config.accountId || recipientId !== config.accountId ||
              message.is_echo || message.is_deleted || typeof providerMessageId !== 'string' ||
              providerMessageId.trim() !== providerMessageId ||
              !/^[^/\\\u0000-\u001f]{1,300}$/.test(providerMessageId) ||
              !Number.isSafeInteger(timestamp) || typeof timestamp !== 'number' ||
              timestamp <= 0 || timestamp > Date.now() + 60_000) continue;

          const hasAttachment = Array.isArray(message.attachments) && message.attachments.length > 0;
          if (!body?.trim() && !hasAttachment) continue;

          const conversationId = createConversationIdFromChannelIdentity({
            organizationId: config.organizationId, channel: CHANNEL,
            connectionRef: config.accountId, channelUserId: senderId,
          });
          const scope = { organizationId: config.organizationId, conversationId };
          let thread = await threads.getThread(scope);
          const evidenceRef = createMessageEvidenceRef(CHANNEL, providerMessageId);
          const messageId = createProviderMessageIndexId(CHANNEL, providerMessageId);
          const occurredAt = new Date(timestamp).toISOString();
          const { record } = await messages.put({
            ...scope, schemaVersion: 1, messageId, channel: CHANNEL, direction: 'inbound',
            providerMessageId, senderRef: senderId, recipientRef: recipientId,
            messageType: body?.trim() ? 'text' : 'attachment', body,
            occurredAt, recordedAt: new Date().toISOString(), deliveryStatus: 'received', evidenceRef,
          });

          // A provider message ID collision must not link foreign tenant evidence.
          if (record.organizationId !== scope.organizationId || record.conversationId !== scope.conversationId ||
              record.channel !== CHANNEL || record.direction !== 'inbound' ||
              record.senderRef !== senderId || record.recipientRef !== recipientId ||
              record.providerMessageId !== providerMessageId) throw new Error('INSTAGRAM_EVIDENCE_SCOPE_MISMATCH');

          // A provider delivery may be late. Thread transitions use arrival time
          // while Inbox history keeps the original timestamp on the message.
          const command = { ...scope, evidenceRef, occurredAt: new Date(Math.max(
            Date.parse(record.recordedAt), thread ? Date.parse(thread.updatedAt) + 1 : 0,
          )) };
          if (!thread) {
            const opened = await threads.open({ ...command, requestId: `ig-00-${messageId}`, channel: CHANNEL });
            thread = opened.projection;
          }
          if (thread.status === 'archived') continue;
          if (thread.status === 'resolved') {
            // Re-delivery of a message already reviewed must not reopen the Inbox.
            if (Date.parse(record.recordedAt) <= Date.parse(thread.updatedAt) &&
                (await threadStore.readEvents(scope)).some(event => event.evidenceRef === evidenceRef)) continue;
            await threads.reopen({ ...command, requestId: `ig-01-${messageId}`, reasonCode: 'instagram_new_message' });
          }
          const received = await threads.recordPersonReply({ ...command, requestId: `ig-10-${messageId}` });
          if (!received.projection.assignedTo && received.projection.status !== 'archived' && received.projection.status !== 'resolved') {
            await threads.requestHumanReview({
              ...command, requestId: `ig-15-${messageId}`, reasonCode: 'instagram_direct_received',
            });
          }
        }
      }
      res.sendStatus(204);
    } catch {
      // Meta can retry; message and thread event identifiers are deterministic.
      res.sendStatus(503);
    }
  };

  return { verify, receive };
}
