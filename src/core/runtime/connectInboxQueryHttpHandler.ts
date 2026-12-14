import type { MetaWhatsAppProvider } from '../channels/metaWhatsAppProvider';
import type { WhatsAppConnectionRegistry } from '../channels/whatsappConnectionRegistry';
import { whatsappUploadFormat } from '../channels/whatsappMedia';
import express from 'express';
import type {
  CanonicalContextProvider,
  CanonicalContextResolution,
} from './connectCore';
import {getInboxSupervisorSnapshot} from '../inbox/inboxSupervisorMetrics';
import { evaluateConnectInboxAuthority,canAccessInboxQueue,inboxQueueScope,canSuperviseInboxQueues } from '../inbox/inboxAuthority';
import type { ConnectThreadStore } from '../inbox/threadStore';
import type { ConnectMessageContentStore } from '../inbox/messageContentStore';
import type { InboxContactProfileStore } from '../inbox/inboxContactProfileStore';
import { filterAuthorizedInboxContactProfiles, inboxContactSearchTerm } from '../inbox/inboxContactProfileStore';

export interface ConnectInboxQueryHttpHandlerOptions {
  contextProvider: CanonicalContextProvider;
  threadStore: ConnectThreadStore;
  messageStore: ConnectMessageContentStore;
  contactProfileStore?: InboxContactProfileStore;
}

function bearer(req: express.Request): string {
  const raw = req.headers.authorization;
  return typeof raw === 'string' && /^Bearer\s+\S+$/i.test(raw.trim())
    ? raw.trim()
    : '';
}

function safeId(value: unknown, maxLength = 180): string {
  if (typeof value !== 'string') return '';
  const clean = value.trim();
  if (
    !clean ||
    clean.length > maxLength ||
    clean.includes('/') ||
    clean.includes('\\')
  ) {
    return '';
  }
  return clean;
}

function limitOf(value: unknown, fallback: number, max: number): number {
  if (typeof value !== 'string' || !value.trim()) return fallback;
  const parsed = Number(value);
  return Number.isSafeInteger(parsed)
    ? Math.max(1, Math.min(parsed, max))
    : fallback;
}

function setPrivateHeaders(res: express.Response): void {
  res.setHeader('Cache-Control', 'no-store');
  res.setHeader('Pragma', 'no-cache');
}

function mapResolution(resolution: CanonicalContextResolution): {
  status: number;
  code: string;
} {
  if (resolution.status === 'identity_required') {
    return { status: 401, code: 'IDENTITY_REQUIRED' };
  }
  if (resolution.status === 'organization_required') {
    return { status: 400, code: 'ORGANIZATION_REQUIRED' };
  }
  return { status: 403, code: 'INBOX_ACCESS_DENIED' };
}

async function resolveReadContext(
  req: express.Request,
  res: express.Response,
  options: ConnectInboxQueryHttpHandlerOptions,
  organizationId: string,
) {
  const authorization = bearer(req);
  if (!authorization) {
    res.status(401).json({
      success: false,
      code: 'AUTH_REQUIRED',
      humanSummary: 'Sua sessão precisa ser confirmada novamente.',
    });
    return null;
  }

  let resolution: CanonicalContextResolution;
  try {
    resolution = await options.contextProvider.resolve({
      authToken: authorization,
      requestedOrganizationId: organizationId,
    });
  } catch {
    res.status(503).json({
      success: false,
      code: 'CANONICAL_CONTEXT_UNAVAILABLE',
      humanSummary: 'Não foi possível confirmar sua autorização agora.',
    });
    return null;
  }

  if (resolution.status !== 'resolved') {
    const mapped = mapResolution(resolution);
    res.status(mapped.status).json({
      success: false,
      code: mapped.code,
    });
    return null;
  }

  if (resolution.context.organizationId !== organizationId) {
    res.status(409).json({
      success: false,
      code: 'ORGANIZATION_CONTEXT_MISMATCH',
    });
    return null;
  }

  const authority = evaluateConnectInboxAuthority(resolution.context, 'read');
  if ('reason' in authority) {
    res.status(403).json({
      success: false,
      code: authority.reason,
    });
    return null;
  }

  return resolution.context;
}

function storageFailure(error: unknown): {
  status: number;
  code: string;
} {
  const code = error instanceof Error ? error.message : '';
  if (code === 'INBOX_STORAGE_NOT_READY') {
    return { status: 503, code };
  }
  return { status: 503, code: 'INBOX_STORAGE_UNAVAILABLE' };
}

/** Customer number is derived from already-authorized private channel evidence, never caller input. */
function whatsappContactPhone(records: readonly import('../inbox/messageContentStore').ConnectMessageContentRecord[], organizationId: string, conversationId: string): string | undefined {
  for (const record of [...records].reverse()) {
    if (record.organizationId !== organizationId || record.conversationId !== conversationId || record.channel !== 'whatsapp') continue;
    const value = record.direction === 'inbound' ? record.senderRef : record.recipientRef;
    if (typeof value === 'string' && /^[1-9]\d{7,14}$/.test(value)) return '+' + value;
  }
  return undefined;
}
export function createConnectInboxConversationListHttpHandler(
  options: ConnectInboxQueryHttpHandlerOptions,
) {
  return async function connectInboxConversationListHttpHandler(
    req: express.Request,
    res: express.Response,
  ) {
    setPrivateHeaders(res);

    const organizationId = safeId(req.query.organizationId);
    const limit = limitOf(req.query.limit, 50, 100);
    const cursor = typeof req.query.cursor === 'string' ? req.query.cursor.trim() : '';
    if (!organizationId || cursor.length > 1024) {
      return res.status(400).json({
        success: false,
        code: 'INBOX_SCOPE_REQUIRED',
      });
    }

    const context = await resolveReadContext(req, res, options, organizationId);
    if (!context) return;

    try {
      if(req.query.overview==='1'){
        if(!canSuperviseInboxQueues(context))return res.status(403).json({success:false,code:'INBOX_SUPERVISOR_REQUIRED'});
        if(cursor)return res.status(400).json({success:false,code:'INBOX_CURSOR_INVALID'});
        return res.status(200).json({success:true,overview:await getInboxSupervisorSnapshot(options.threadStore,context.organizationId)});
      }
      if (cursor && !options.threadStore.listPageByOrganization) {
        return res.status(400).json({ success: false, code: 'INBOX_CURSOR_INVALID' });
      }
      const page = options.threadStore.listPageByOrganization
        ? await options.threadStore.listPageByOrganization({
            organizationId: context.organizationId,
            limit,
            ...(cursor ? { cursor } : {}),
          })
        : {
            threads: await options.threadStore.listByOrganization({
              organizationId: context.organizationId,
              limit,
            }),
            nextCursor: null,
          };
      const conversations = page.threads.filter(thread=>thread.organizationId===context.organizationId&&canAccessInboxQueue(context,thread));
      // Identity enrichment is derived only from these authorized threads.
      // No caller-supplied phone number or arbitrary profile ID is accepted.
      let profiles: Awaited<ReturnType<InboxContactProfileStore['list']>> = [];
      if (options.contactProfileStore && conversations.length) {
        try {
          profiles = await options.contactProfileStore.list({
            organizationId: context.organizationId,
            conversationIds: conversations.map(thread => thread.conversationId),
          });
        } catch {
          // Contact display labels are optional; remain functional without them.
        }
      }
      const profileById = new Map(
        filterAuthorizedInboxContactProfiles(
          profiles,
          context.organizationId,
          conversations.map(thread => thread.conversationId),
        ).map(profile => [profile.conversationId, profile]),
      );
      const phones = new Map<string, string>();
      if (req.query.includeContact === '1') {
        for (let offset = 0; offset < conversations.length; offset += 8) {
          await Promise.all(conversations.slice(offset, offset + 8).map(async thread => {
            try {
              const records = await options.messageStore.listConversation({ organizationId: context.organizationId, conversationId: thread.conversationId, limit: 1 });
              const phone = whatsappContactPhone(records, context.organizationId, thread.conversationId);
              if (phone) phones.set(thread.conversationId, phone);
            } catch { /* Optional identity lookup must not hide the conversation. */ }
          }));
        }
      }
      return res.status(200).json({
        success: true,
        organizationId: context.organizationId,
        nextCursor: page.nextCursor,
        queueScope:inboxQueueScope(context)===null?null:[...inboxQueueScope(context)!],
        canSupervise:canSuperviseInboxQueues(context),
        conversations: conversations.map(conversation => {
          const profile = profileById.get(conversation.conversationId);
          const phone = phones.get(conversation.conversationId);
          return {
            ...conversation,
            ...(profile || phone ? {
              contact: {
                displayName: profile?.displayName ?? '',
                ...(phone ? { phone } : {}),
                source: 'whatsapp_profile',
              },
            } : {}),
          };
        }),
      });
    } catch (error) {
      if (error instanceof Error && (error.message === 'INBOX_CURSOR_INVALID' || error.message === 'INBOX_PAGINATION_UNAVAILABLE')) {
        return res.status(400).json({ success: false, code: 'INBOX_CURSOR_INVALID' });
      }
      const mapped = storageFailure(error);
      return res.status(mapped.status).json({
        success: false,
        code: mapped.code,
      });
    }
  };
}

export function createConnectInboxMessageListHttpHandler(
  options: ConnectInboxQueryHttpHandlerOptions,
) {
  return async function connectInboxMessageListHttpHandler(
    req: express.Request,
    res: express.Response,
  ) {
    setPrivateHeaders(res);

    const organizationId = safeId(req.query.organizationId);
    const conversationId = safeId(req.params.conversationId);
    const limit = limitOf(req.query.limit, 100, 200);
    const cursor = typeof req.query.cursor === 'string' ? req.query.cursor.trim() : '';
    if (!organizationId || !conversationId || cursor.length > 2048) {
      return res.status(400).json({
        success: false,
        code: 'INBOX_SCOPE_REQUIRED',
      });
    }

    const context = await resolveReadContext(req, res, options, organizationId);
    if (!context) return;

    let thread;
    try {
      thread = await options.threadStore.load({
        organizationId: context.organizationId,
        conversationId,
      });
    } catch (error) {
      const mapped = storageFailure(error);
      return res.status(mapped.status).json({
        success: false,
        code: mapped.code,
      });
    }

    if (!thread||thread.organizationId!==context.organizationId||!canAccessInboxQueue(context,thread)) {
      return res.status(404).json({
        success: false,
        code: 'THREAD_NOT_FOUND',
      });
    }

    try {
      if (cursor && !options.messageStore.listHistoryPage) {
        return res.status(400).json({ success: false, code: 'INBOX_MESSAGE_CURSOR_INVALID' });
      }
      const page = options.messageStore.listHistoryPage
        ? await options.messageStore.listHistoryPage({
            organizationId: context.organizationId,
            conversationId,
            limit,
            ...(cursor ? { cursor } : {}),
          })
        : {
            messages: await options.messageStore.listConversation({
              organizationId: context.organizationId, conversationId, limit,
            }),
            olderCursor: null,
          };
      const records = page.messages;
      let contact: { displayName: string; phone?: string; source: 'whatsapp_profile' } | undefined;
      if (req.query.includeContact === '1') {
        const phone = whatsappContactPhone(records, context.organizationId, conversationId);
        let displayName = '';
        try {
          const profiles = await options.contactProfileStore?.list({organizationId:context.organizationId,conversationIds:[conversationId]}) ?? [];
          displayName = filterAuthorizedInboxContactProfiles(profiles,context.organizationId,[conversationId])[0]?.displayName ?? '';
        } catch { /* Preserve the timeline even without profile metadata. */ }
        if (phone || displayName) contact = {displayName,...(phone ? {phone} : {}),source:'whatsapp_profile'};
      }

      // Deliberately omit senderRef, recipientRef and providerMessageId from
      // the browser contract. Authorized operators get the conversation body
      // without leaking raw channel identifiers or provider correlation keys.
      const messages = records.map((record) => ({
        messageId: record.messageId,
        channel: record.channel,
        direction: record.direction,
        messageType: record.messageType,
        ...(record.replyToMessageId?{replyToMessageId:record.replyToMessageId}:{}),
        body: record.body ?? null,
        ...(record.contentIssue ? { contentIssue: record.contentIssue } : {}),
        ...(record.media ? { attachment: { filename: record.media.filename ?? null } } : {}),
        occurredAt: record.occurredAt,
        deliveryStatus: record.deliveryStatus,
        deliveryUpdatedAt: record.deliveryUpdatedAt ?? null,
      }));

      return res.status(200).json({
        success: true,
        organizationId: context.organizationId,
        conversationId,
        olderCursor: page.olderCursor,
        ...(contact ? {contact} : {}),
        messages,
      });
    } catch (error) {
      if (error instanceof Error && error.message === 'INBOX_MESSAGE_CURSOR_INVALID') {
        return res.status(400).json({ success: false, code: error.message });
      }
      return res.status(503).json({
        success: false,
        code: 'MESSAGE_CONTENT_UNAVAILABLE',
      });
    }
  };
}

/**
 * Scoped Inbox contact search. Only index-backed, expiring, self-reported
 * display labels are searched. A matching label cannot bypass canonical
 * thread membership or Hub's read authority.
 */
export function createConnectInboxContactSearchHttpHandler(
  options: ConnectInboxQueryHttpHandlerOptions,
) {
  return async function inboxContactSearchHttpHandler(
    req: express.Request,
    res: express.Response,
  ) {
    setPrivateHeaders(res);
    const organizationId = safeId(req.query.organizationId);
    const term = typeof req.query.q === 'string' ? req.query.q.trim() : '';
    const limit = limitOf(req.query.limit, 20, 30);
    if (!organizationId || term.length < 2 || term.length > 80 || !inboxContactSearchTerm(term)) {
      return res.status(400).json({ success: false, code: 'INBOX_SEARCH_INVALID' });
    }
    const context = await resolveReadContext(req, res, options, organizationId);
    if (!context) return;

    if (!options.contactProfileStore?.search) {
      return res.status(200).json({
        success: true,
        organizationId: context.organizationId,
        enabled: false,
        conversations: [],
      });
    }
    try {
      const candidates = await options.contactProfileStore.search({
        organizationId: context.organizationId,
        term,
        limit,
      });
      const profiles = filterAuthorizedInboxContactProfiles(
        candidates,
        context.organizationId,
        candidates.map(item => item.conversationId),
      ).slice(0, limit);
      const conversations = await Promise.all(profiles.map(async profile => {
        const projection = await options.threadStore.load({
          organizationId: context.organizationId,
          conversationId: profile.conversationId,
        });
        if (!projection||projection.organizationId!==context.organizationId||!canAccessInboxQueue(context,projection)) return null;
        return {
          ...projection,
          contact: { displayName: profile.displayName, source: 'whatsapp_profile' as const },
        };
      }));
      return res.status(200).json({
        success: true,
        organizationId: context.organizationId,
        enabled: true,
        conversations: conversations.filter(Boolean),
      });
    } catch (error) {
      const mapped = storageFailure(error);
      return res.status(mapped.status).json({ success: false, code: mapped.code });
    }
  };
}

export function createConnectInboxMediaHttpHandler(options: ConnectInboxQueryHttpHandlerOptions & {
  provider: Pick<MetaWhatsAppProvider, 'downloadMedia'>;
  registry: WhatsAppConnectionRegistry;
}) {
  return async (req: express.Request, res: express.Response) => {
    setPrivateHeaders(res);
    const organizationId = safeId(req.query.organizationId);
    const conversationId = safeId(req.params.conversationId);
    const messageId = safeId(req.params.messageId, 300);
    if (!organizationId || !conversationId || !messageId) {
      return res.status(400).json({ code: 'INBOX_SCOPE_REQUIRED' });
    }
    const context=await resolveReadContext(req,res,options,organizationId);if(!context)return;
    const scope = { organizationId, conversationId };
    try {
      const thread = await options.threadStore.load(scope);
      const record = thread && thread.organizationId===organizationId&&canAccessInboxQueue(context,thread) && await options.messageStore.get({ ...scope, messageId });
      if (!record?.media || record.channel !== 'whatsapp' || record.organizationId !== organizationId ||
          record.conversationId !== conversationId || record.messageId !== messageId) {
        return res.status(404).json({ code: 'INBOX_MEDIA_NOT_FOUND' });
      }
      const numberId = record.direction === 'inbound' ? record.recipientRef : record.senderRef;
      if (!numberId || options.registry.resolve(numberId)?.organizationId !== organizationId) {
        return res.status(404).json({ code: 'INBOX_MEDIA_NOT_FOUND' });
      }
      const media = await options.provider.downloadMedia(numberId, record.media.id,record.messageType==='document'?25*1024*1024:undefined);
      const extension = whatsappUploadFormat(media.mime)?.[2] ?? (media.mime === 'image/webp' ? 'webp' : media.mime === 'image/gif' ? 'gif' : 'bin');
      const filename = record.media.filename ?? `whatsapp-${record.messageType}.${extension}`;
      res.setHeader('Content-Type', media.mime);
      res.setHeader('X-Content-Type-Options', 'nosniff');
      res.setHeader('Content-Disposition', `attachment; filename*=UTF-8''${encodeURIComponent(filename).replace(/[!'()*]/g, char => '%' + char.charCodeAt(0).toString(16))}`);
      return res.send(media.bytes);
    } catch {
      return res.status(502).json({ code: 'INBOX_MEDIA_UNAVAILABLE' });
    }
  };
}
