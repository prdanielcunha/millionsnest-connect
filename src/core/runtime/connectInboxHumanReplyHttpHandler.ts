import { mediaFilename, mediaMime, whatsappAttachmentSource, type WhatsAppMediaUpload } from '../channels/whatsappMedia';
import express from 'express';
import type {
  CanonicalContextProvider,
  CanonicalContextResolution,
} from './connectCore';
import { evaluateConnectInboxAuthority,inboxQueueScope } from '../inbox/inboxAuthority';
import type { HumanReplyService } from '../inbox/humanReplyService';
import { createTelegramReplyChannel } from '../channels/telegram';
import { createInstagramHumanReplyChannel } from '../channels/instagramReply';
import { isWhatsAppHumanReplyConfigured } from '../channels/metaWhatsAppProvider';

export interface ConnectInboxHumanReplyHttpHandlerOptions {
  contextProvider: CanonicalContextProvider;
  service?: HumanReplyService;
  env?: NodeJS.ProcessEnv;
  attachment?: boolean;
  preview?: boolean;
  logger?: {
    info(message: string, meta?: Record<string, unknown>): void;
    warn?(message: string, meta?: Record<string, unknown>): void;
    error?(message: string, meta?: Record<string, unknown>): void;
  };
}

function bearer(req: express.Request): string {
  const value = req.headers.authorization;
  return typeof value === 'string' && /^Bearer\s+\S+$/i.test(value.trim())
    ? value.trim()
    : '';
}

function safeId(value: unknown, maxLength = 180): string {
  if (typeof value !== 'string') return '';
  const clean = value.trim();
  if (!clean || clean.length > maxLength || clean.includes('/') || clean.includes('\\')) return '';
  return clean;
}

function safeText(value: unknown): string {
  if (typeof value !== 'string') return '';
  const clean = value.replace(/\u0000/g, '').trim();
  return clean.length <= 4096 ? clean : '';
}

function resolutionError(resolution: CanonicalContextResolution) {
  if (resolution.status === 'identity_required') return { status: 401, code: 'IDENTITY_REQUIRED' };
  if (resolution.status === 'organization_required') return { status: 400, code: 'ORGANIZATION_REQUIRED' };
  return { status: 403, code: 'CANONICAL_ACCESS_DENIED' };
}

function publicFailure(error: unknown): { status: number; code: string } {
  const code = error instanceof Error ? error.message : '';
  if (code === 'THREAD_NOT_FOUND') return { status: 404, code };
  if (code === 'THREAD_CLAIM_REQUIRED' || code === 'THREAD_MUST_REOPEN') return { status: 409, code };
  if (
    code === 'WHATSAPP_RECIPIENT_CONTEXT_MISSING' ||
    code === 'WHATSAPP_CONNECTION_NOT_MAPPED' || code === 'INSTAGRAM_RECIPIENT_CONTEXT_MISSING' ||
    code === 'INSTAGRAM_CONNECTION_NOT_MAPPED' || code === 'INSTAGRAM_REPLY_WINDOW_CLOSED' || code==='TELEGRAM_CONNECTION_NOT_MAPPED'||code==='TELEGRAM_RECIPIENT_CONTEXT_MISSING'
  ) {
    return { status: 409, code };
  }
  if (
    code === 'HUMAN_REPLY_DISPATCH_IN_PROGRESS' ||
    code === 'HUMAN_REPLY_PREVIOUSLY_FAILED' ||
    code === 'HUMAN_REPLY_REQUIRES_REVIEW' ||
    code === 'HUMAN_REPLY_ACCEPTED_PERSISTENCE_INCOMPLETE'
  ) {
    return { status: 409, code };
  }
  if (
    code === 'WHATSAPP_REPLY_TEXT_INVALID' ||
    code === 'WHATSAPP_REPLY_TARGET_INVALID' || code === 'WHATSAPP_REACTION_INVALID' ||
    code === 'HUMAN_REPLY_REQUEST_ID_INVALID' ||
    code === 'HUMAN_REPLY_IDEMPOTENCY_COLLISION'
  ) {
    return { status: 400, code };
  }
  if(code.startsWith('WHATSAPP_MEDIA_')&&code!=='WHATSAPP_MEDIA_UPLOAD_UNAVAILABLE')return {status:code==='WHATSAPP_MEDIA_PROCESSING_BUSY'?429:code==='WHATSAPP_MEDIA_TOO_LARGE'?413:422,code};
  if(code.startsWith('WHATSAPP_VIDEO_'))return {status:code==='WHATSAPP_VIDEO_PROCESSING_BUSY'?429:code==='WHATSAPP_VIDEO_SOURCE_TOO_LARGE'?413:422,code};
  if (code.startsWith('WHATSAPP_PROVIDER_REJECTED:')) {
    return { status: 502, code: 'WHATSAPP_PROVIDER_REJECTED' };
  }
  if(code==='TELEGRAM_TEXT_ONLY'||code==='TELEGRAM_REPLY_TEXT_INVALID')return {status:400,code};
  if(code==='TELEGRAM_PROVIDER_UNCONFIRMED')return {status:503,code:'HUMAN_REPLY_REQUIRES_REVIEW'};
  if(code==='INSTAGRAM_TEXT_ONLY')return {status:400,code};
  if(code==='INSTAGRAM_PROVIDER_REJECTED')return {status:502,code};
  if (code === 'WHATSAPP_PROVIDER_TIMEOUT') {
    return { status: 504, code };
  }
  return { status: 503, code: 'HUMAN_REPLY_UNAVAILABLE' };
}

const parseAttachment = express.raw({ type: '*/*', limit: '25mb', inflate: false });

export function createConnectInboxHumanReplyHttpHandler(
  options: ConnectInboxHumanReplyHttpHandlerOptions,
) {
  const env = options.env ?? process.env;
  const logger = options.logger ?? console;

  return async function connectInboxHumanReplyHttpHandler(
    req: express.Request,
    res: express.Response,
  ) {
    res.setHeader('Cache-Control', 'no-store');
    res.setHeader('Pragma', 'no-cache');

    const authorization = bearer(req);
    if (!authorization) {
      return res.status(401).json({ success: false, code: 'AUTH_REQUIRED' });
    }

    const organizationId = safeId(options.attachment ? req.query.organizationId : req.body?.organizationId);
    const conversationId = safeId(req.params.conversationId);
    const requestId = safeId(options.attachment ? req.query.requestId : req.body?.requestId);
    const text = safeText(req.body?.text);
    const replyToMessageId=options.attachment?undefined:safeId(req.body?.replyToMessageId,300)||undefined;
    const reaction=options.attachment?undefined:req.body?.reaction;
    const reacting=reaction!==undefined;
    if(!options.attachment && ((req.body?.replyToMessageId!==undefined&&!replyToMessageId)||(reacting&&(!replyToMessageId||typeof reaction!=='string'||!['👍','❤️','😂','😮','😢','🙏',''].includes(reaction)||text)))) return res.status(400).json({success:false,code:'WHATSAPP_REPLY_TARGET_INVALID'});

    if (!organizationId || !conversationId || !requestId || (!options.attachment && !text && !reacting)) {
      return res.status(400).json({ success: false, code: 'HUMAN_REPLY_REQUEST_INVALID' });
    }

    const allowedFields = new Set(['organizationId', 'requestId', 'text','replyToMessageId','reaction']);
    if (!options.attachment && (
      !req.body ||
      typeof req.body !== 'object' ||
      Array.isArray(req.body) ||
      Object.keys(req.body).some((key) => !allowedFields.has(key))
    )) {
      return res.status(400).json({ success: false, code: 'UNKNOWN_FIELD' });
    }

    let resolution: CanonicalContextResolution;
    try {
      resolution = await options.contextProvider.resolve({
        authToken: authorization,
        requestedOrganizationId: organizationId,
      });
    } catch {
      return res.status(503).json({
        success: false,
        code: 'CANONICAL_CONTEXT_UNAVAILABLE',
      });
    }

    if (resolution.status !== 'resolved') {
      const mapped = resolutionError(resolution);
      return res.status(mapped.status).json({ success: false, code: mapped.code });
    }

    if (resolution.context.organizationId !== organizationId) {
      return res.status(409).json({
        success: false,
        code: 'ORGANIZATION_CONTEXT_MISMATCH',
      });
    }

    const authority = evaluateConnectInboxAuthority(resolution.context, 'manage');
    if ('reason' in authority) {
      return res.status(403).json({
        success: false,
        code: authority.reason,
      });
    }

    const instagram = conversationId.startsWith('instagram_');
    if (instagram && (options.attachment || reacting || replyToMessageId)) return res.status(400).json({success:false,code:'INSTAGRAM_TEXT_ONLY'});
    const telegram=conversationId.startsWith('telegram_');
    if(telegram&&(options.attachment||reacting||replyToMessageId))return res.status(400).json({success:false,code:'TELEGRAM_TEXT_ONLY'});
    if (telegram ? createTelegramReplyChannel(env)?.organizationId!==organizationId : instagram ? createInstagramHumanReplyChannel(env)?.organizationId !== organizationId : !isWhatsAppHumanReplyConfigured(env)) {
      return res.status(409).json({
        success: false,
        code: 'HUMAN_REPLY_NOT_READY',
      });
    }

    if (!options.service) {
      return res.status(503).json({
        success: false,
        code: 'HUMAN_REPLY_CONFIGURATION_MISSING',
      });
    }

    let file: WhatsAppMediaUpload | undefined;
    if (options.attachment) {
      const mime = mediaMime(req.get('content-type') || '');
      let filename:string;
      try{filename=mediaFilename(decodeURIComponent(req.get('x-connect-file-name')||''));}catch{return res.status(400).json({success:false,code:'HUMAN_REPLY_REQUEST_INVALID'});}
      const format=whatsappAttachmentSource(mime,filename);
      if (!format||format.mime!==mime) return res.status(415).json({ success: false, code: 'WHATSAPP_MEDIA_FORMAT_UNSUPPORTED' });
      const parseError = await new Promise<{ status?: number } | undefined>(resolve => parseAttachment(req, res, resolve));
      if (parseError?.status === 413) return res.status(413).json({ success: false, code: 'WHATSAPP_MEDIA_TOO_LARGE' });
      if (parseError || !Buffer.isBuffer(req.body) || !req.body.length) {
        return res.status(415).json({ success: false, code: 'WHATSAPP_MEDIA_FORMAT_UNSUPPORTED' });
      }
      if (req.body.length > format.maxBytes) return res.status(413).json({ success: false, code: 'WHATSAPP_MEDIA_TOO_LARGE' });
      file={bytes:req.body,mime,kind:format.kind,filename:filename||`anexo.${format.extension}`};
    }

    try {
      if(options.preview){
        if(!file)return res.status(400).json({success:false,code:'HUMAN_REPLY_REQUEST_INVALID'});
        const prepared=await options.service.previewAttachment({organizationId,conversationId,actorUid:resolution.context.actorUid,queueScope:inboxQueueScope(resolution.context),file});
        res.setHeader('Content-Type',prepared.mime);
        res.setHeader('X-Content-Type-Options','nosniff');
        res.setHeader('Content-Disposition',"attachment; filename*=UTF-8''"+encodeURIComponent(prepared.filename).replace(/[!'()*]/g,c=>'%'+c.charCodeAt(0).toString(16)));
        return res.status(200).send(Buffer.from(prepared.bytes));
      }
      const result = await options.service.send({
        organizationId,
        conversationId,
        requestId,
        actorUid:resolution.context.actorUid,
        queueScope:inboxQueueScope(resolution.context),
        ...(file ? { file } : { text,...(replyToMessageId?{replyToMessageId}:{}),...(reacting?{reaction}: {}) }),
      });

      logger.info('CONNECT_INBOX_HUMAN_REPLY', {
        organizationId,
        conversationId,
        actorUid: resolution.context.actorUid.length > 6
          ? `${resolution.context.actorUid.slice(0, 3)}***${resolution.context.actorUid.slice(-3)}`
          : '***',
        requestId,
        outcome: result.kind,
        deliveryStatus: result.deliveryStatus,
      });

      return res.status(result.kind === 'sent' ? 201 : 200).json({
        success: true,
        kind: result.kind,
        conversationId,
        messageId: result.messageId,
        deliveryStatus: result.deliveryStatus,
      });
    } catch (error) {
      const mapped = publicFailure(error);
      logger.warn?.('CONNECT_INBOX_HUMAN_REPLY_BLOCKED', {
        organizationId,
        conversationId,
        requestId,
        code: mapped.code,
      });
      return res.status(mapped.status).json({
        success: false,
        code: mapped.code,
      });
    }
  };
}
