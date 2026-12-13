import express from 'express';
import {validInboxSalesStage} from '../inbox/inboxSalesStage';
import {SUPPORT_PRODUCTS,type SupportContext} from '../routing/supportIntake';
import type {
  CanonicalContextProvider,
  CanonicalContextResolution,
} from './connectCore';
import {
  evaluateConnectInboxAuthority,canAccessInboxQueue,inboxQueueScope,inboxQueueAllowed,canSuperviseInboxQueues,
} from '../inbox/inboxAuthority';
import {
  ConnectThreadCommandService,
} from '../inbox/threadService';
import type {
  ConnectThreadStore,
} from '../inbox/threadStore';
import type { ConnectInboxOperatorDirectory } from '../inbox/hubFirestoreInboxOperatorDirectory';

export interface ConnectInboxThreadHttpHandlerOptions {
  contextProvider: CanonicalContextProvider;
  store: ConnectThreadStore;
  /** Canonical Hub members; fail-closed if not configured for transfer. */
  operatorDirectory?: ConnectInboxOperatorDirectory;
}

type InboxCommandAction =
  | 'assign'
  | 'claim'
  | 'classify_product'
  | 'transfer_queue'
  | 'set_followup'
  | 'clear_followup'
  | 'set_sales_stage'
  | 'clear_sales_stage'
  | 'handoff'
  | 'wait_for_person'
  | 'resolve'
  | 'reopen'
  | 'archive';

const COMMAND_FIELDS = new Set([
  'organizationId',
  'action',
  'requestId',
  'evidenceRef',
  'assigneeType',
  'assigneeRef',
  'reasonCode','product','expectedVersion','followUpAt','salesStage',
]);

function bearerFromRequest(req: express.Request): string {
  const value = req.headers.authorization;
  return typeof value === 'string' && /^Bearer\s+\S+$/i.test(value.trim())
    ? value.trim()
    : '';
}

function safeScopedId(value: unknown, maxLength = 180): string {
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

function safeRef(value: unknown, maxLength = 260): string {
  if (typeof value !== 'string') return '';
  const clean = value.trim();
  return /^[a-zA-Z0-9._:/-]{3,260}$/.test(clean)
    ? clean.slice(0, maxLength)
    : '';
}

function safeReasonCode(value: unknown): string | undefined {
  if (value === undefined) return undefined;
  if (typeof value !== 'string') return undefined;
  const clean = value.trim();
  if (!clean || !/^[a-zA-Z0-9._:-]{2,120}$/.test(clean)) return undefined;
  return clean;
}

function resolveStatus(resolution: CanonicalContextResolution): {
  status: number;
  code: string;
  summary: string;
} {
  if (resolution.status === 'identity_required') {
    return {
      status: 401,
      code: 'IDENTITY_REQUIRED',
      summary: 'Sua sessão precisa ser confirmada novamente.',
    };
  }
  if (resolution.status === 'organization_required') {
    return {
      status: 400,
      code: 'ORGANIZATION_REQUIRED',
      summary: 'Selecione uma organização válida no MillionsNest.',
    };
  }
  return {
    status: 403,
    code: 'INBOX_ACCESS_DENIED',
    summary: 'Sua conta não está autorizada a acessar esta caixa de entrada.',
  };
}

async function resolveAuthorizedContext(
  req: express.Request,
  res: express.Response,
  options: ConnectInboxThreadHttpHandlerOptions,
  organizationId: string,
  action: 'read' | 'manage',
) {
  const authorization = bearerFromRequest(req);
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
    const mapped = resolveStatus(resolution);
    res.status(mapped.status).json({
      success: false,
      code: mapped.code,
      humanSummary: mapped.summary,
    });
    return null;
  }

  if (resolution.context.organizationId !== organizationId) {
    res.status(409).json({
      success: false,
      code: 'ORGANIZATION_CONTEXT_MISMATCH',
      humanSummary: 'A organização ativa mudou. Abra o Connect novamente pelo MillionsNest.',
    });
    return null;
  }

  const decision = evaluateConnectInboxAuthority(resolution.context, action);
  if ('reason' in decision) {
    res.status(403).json({
      success: false,
      code: decision.reason,
      humanSummary: action === 'read'
        ? 'Você não possui acesso à caixa de entrada desta organização.'
        : 'Você não possui permissão para alterar esta conversa.',
    });
    return null;
  }

  return resolution.context;
}

function mapCommandError(error: unknown): {
  status: number;
  code: string;
  summary: string;
} {
  const code = error instanceof Error ? error.message : 'INBOX_COMMAND_FAILED';

  if (
    code === 'THREAD_ALREADY_ASSIGNED' ||
    code === 'THREAD_VERSION_CONFLICT' ||
    code === 'EVENT_ID_COLLISION' ||
    code === 'THREAD_MUST_REOPEN' ||
    code === 'THREAD_MUST_BE_RESOLVED_BEFORE_ARCHIVE' ||
    code === 'ONLY_RESOLVED_THREAD_CAN_REOPEN' ||
    code === 'ARCHIVED_THREAD_IMMUTABLE'
  ) {
    return {
      status: 409,
      code,
      summary: 'A conversa mudou enquanto você agia. Atualize o contexto e tente novamente.',
    };
  }

  if (code === 'INBOX_STORAGE_NOT_READY') {
    return {
      status: 503,
      code,
      summary: 'A persistência da caixa de entrada ainda não está pronta para uso.',
    };
  }

  if (
    code === 'ASSIGNEE_REQUIRED' ||
    code === 'INVALID_EXPECTED_VERSION' ||
    code.startsWith('INVALID_')
  ) {
    return {
      status: 400,
      code,
      summary: 'Os dados da ação não são válidos.',
    };
  }

  return {
    status: 503,
    code: 'INBOX_COMMAND_FAILED',
    summary: 'Não foi possível concluir esta ação agora.',
  };
}

function setPrivateResponseHeaders(res: express.Response): void {
  res.setHeader('Cache-Control', 'no-store');
  res.setHeader('Pragma', 'no-cache');
}

export function createConnectInboxThreadReadHttpHandler(
  options: ConnectInboxThreadHttpHandlerOptions,
) {
  return async function connectInboxThreadReadHttpHandler(
    req: express.Request,
    res: express.Response,
  ) {
    setPrivateResponseHeaders(res);

    const organizationId = safeScopedId(req.query.organizationId);
    const conversationId = safeScopedId(req.params.conversationId);

    if (!organizationId || !conversationId) {
      return res.status(400).json({
        success: false,
        code: 'INBOX_SCOPE_REQUIRED',
        humanSummary: 'Organização e conversa válidas são obrigatórias.',
      });
    }

    const context = await resolveAuthorizedContext(
      req,
      res,
      options,
      organizationId,
      'read',
    );
    if (!context) return;

    let projection;
    try {
      projection = await options.store.load({
        organizationId: context.organizationId,
        conversationId,
      });
    } catch (error) {
      const code = error instanceof Error ? error.message : '';
      return res.status(503).json({
        success: false,
        code: code === 'INBOX_STORAGE_NOT_READY'
          ? 'INBOX_STORAGE_NOT_READY'
          : 'INBOX_STORAGE_UNAVAILABLE',
        humanSummary: 'A caixa de entrada ainda não está disponível para leitura.',
      });
    }

    if (!projection||projection.organizationId!==context.organizationId||!canAccessInboxQueue(context,projection)) {
      return res.status(404).json({
        success: false,
        code: 'THREAD_NOT_FOUND',
        humanSummary: 'Esta conversa ainda não existe na caixa de entrada.',
      });
    }

    return res.status(200).json({
      success: true,
      thread: projection,
    });
  };
}

export function createConnectInboxThreadCommandHttpHandler(
  options: ConnectInboxThreadHttpHandlerOptions,
) {
  const service = new ConnectThreadCommandService(options.store);

  return async function connectInboxThreadCommandHttpHandler(
    req: express.Request,
    res: express.Response,
  ) {
    setPrivateResponseHeaders(res);

    if (!req.body || typeof req.body !== 'object' || Array.isArray(req.body)) {
      return res.status(400).json({
        success: false,
        code: 'INVALID_REQUEST',
        humanSummary: 'A ação enviada não é válida.',
      });
    }

    const body = req.body as Record<string, unknown>;
    const unknownFields = Object.keys(body).filter((key) => !COMMAND_FIELDS.has(key));
    if (unknownFields.length > 0) {
      return res.status(400).json({
        success: false,
        code: 'UNKNOWN_FIELD',
        humanSummary: 'A ação contém campos que não são aceitos.',
      });
    }

    const organizationId = safeScopedId(body.organizationId);
    const conversationId = safeScopedId(req.params.conversationId);
    const requestId = safeScopedId(body.requestId);
    const evidenceRef = safeRef(body.evidenceRef);
    const action = typeof body.action === 'string'
      ? body.action.trim() as InboxCommandAction
      : '';
    const reasonCode = safeReasonCode(body.reasonCode);

    const allowedActions = new Set<InboxCommandAction>([
      'assign','claim','classify_product','transfer_queue','set_followup','clear_followup','set_sales_stage','clear_sales_stage',
      'handoff',
      'wait_for_person',
      'resolve',
      'reopen',
      'archive',
    ]);

    if (
      !organizationId ||
      !conversationId ||
      !requestId ||
      !evidenceRef ||
      !allowedActions.has(action as InboxCommandAction) ||
      (body.reasonCode !== undefined && !reasonCode)
    ) {
      return res.status(400).json({
        success: false,
        code: 'INVALID_REQUEST',
        humanSummary: 'A ação enviada não é válida.',
      });
    }

    const product=typeof body.product==='string'&&Object.hasOwn(SUPPORT_PRODUCTS,body.product)?body.product as SupportContext['product']:undefined;
    const followUpAction=action==='set_followup'||action==='clear_followup';
    if(action==='set_followup'?(typeof body.followUpAt!=='string'||!/^\d{4}-\d{2}-\d{2}T\d{2}:\d{2}:\d{2}\.\d{3}Z$/.test(body.followUpAt)):body.followUpAt!==undefined)return res.status(400).json({success:false,code:'INVALID_FOLLOWUP_DATE'});
    if(followUpAction&&body.product!==undefined)return res.status(400).json({success:false,code:'INVALID_REQUEST'});
    const salesAction=action==='set_sales_stage'||action==='clear_sales_stage';
    if(action==='set_sales_stage'?!validInboxSalesStage(body.salesStage):body.salesStage!==undefined)return res.status(400).json({success:false,code:'INVALID_SALES_STAGE'});
    if(salesAction&&body.product!==undefined)return res.status(400).json({success:false,code:'INVALID_REQUEST'});
    const scopedAction=action==='claim'||action==='classify_product'||action==='transfer_queue'||followUpAction||salesAction;
    if(scopedAction?(!Number.isSafeInteger(body.expectedVersion)||Number(body.expectedVersion)<1||body.product!==undefined&&!product||action==='classify_product'&&!product||body.assigneeRef!==undefined||body.assigneeType!==undefined||body.reasonCode!==undefined):(body.product!==undefined||body.expectedVersion!==undefined||body.reasonCode==='operator_claim'||body.reasonCode==='operator_product_selected'||body.reasonCode==='operator_queue_transfer'))return res.status(400).json({success:false,code:'INVALID_REQUEST'});
    const context = await resolveAuthorizedContext(
      req,
      res,
      options,
      organizationId,
      'manage',
    );
    if (!context) return;

    const base = {
      requestId,
      organizationId: context.organizationId,
      conversationId,
      evidenceRef,
      reasonCode,
    };

    try {
      const currentThread=await options.store.load({organizationId:context.organizationId,conversationId});
      const queueScope=inboxQueueScope(context);
      if(!currentThread||currentThread.organizationId!==context.organizationId||!canAccessInboxQueue(context,currentThread))return res.status(404).json({success:false,code:'THREAD_NOT_FOUND'});
      if((action==='claim'||action==='classify_product')&&product&&!inboxQueueAllowed(queueScope,product))return res.status(403).json({success:false,code:'INBOX_QUEUE_DENIED'});
      const supervisor=canSuperviseInboxQueues(context);
      // Ordinary operators cannot mutate another person's assigned ticket. Explicit transfers remain version-checked.
      if(!supervisor&&currentThread.assignedTo?.type==='user'&&currentThread.assignedTo.ref!==context.actorUid)return res.status(409).json({success:false,code:'THREAD_ALREADY_ASSIGNED'});
      const guardedBase={...base,expectedVersion:currentThread.sourceEventCount};
      let result;
      if(salesAction)result=await service.operatorSalesStage({...base,actorUid:context.actorUid,supervisor,expectedVersion:Number(body.expectedVersion),salesStage:validInboxSalesStage(body.salesStage)?body.salesStage:null});
      else if(followUpAction)result=await service.operatorFollowUp({...base,actorUid:context.actorUid,supervisor,expectedVersion:Number(body.expectedVersion),followUpAt:action==='clear_followup'?null:String(body.followUpAt)});
      else if(action==='claim') result=await service.operatorClaim({...base,actorUid:context.actorUid,product,expectedVersion:Number(body.expectedVersion)});
      else if(action==='transfer_queue')result=await service.operatorTransferQueue({...base,actorUid:context.actorUid,supervisor,product,expectedVersion:Number(body.expectedVersion)});
      else if(action==='classify_product')result=await service.operatorClassify({...base,actorUid:context.actorUid,product:product!,expectedVersion:Number(body.expectedVersion)});
      else if (action === 'assign' || action === 'handoff') {
        const assigneeType =
          body.assigneeType === 'user' || body.assigneeType === 'team'
            ? body.assigneeType
            : null;
        const assigneeRef = safeScopedId(body.assigneeRef);
        if (!assigneeType || !assigneeRef) {
          return res.status(400).json({
            success: false,
            code: 'ASSIGNEE_REQUIRED',
            humanSummary: 'Selecione uma pessoa ou equipe válida para esta ação.',
          });
        }

        if (action === 'assign') {
          // A self-claim can only use the canonical Hub actor. Never accept an
          // arbitrary client-selected uid or team under this action.
          if (assigneeType !== 'user' || assigneeRef !== context.actorUid) {
            return res.status(403).json({ success: false, code: 'ASSIGNEE_NOT_AUTHORIZED' });
          }
          const current=await options.store.load({organizationId:context.organizationId,conversationId});
          if(!current)return res.status(404).json({success:false,code:'THREAD_NOT_FOUND'});
          result = await service.operatorClaim({...base,actorUid:context.actorUid,expectedVersion:currentThread.sourceEventCount});
        } else {
          // Transfer is available only if Hub membership and the target's
          // active account are checked again immediately before mutation.
          if (assigneeType !== 'user' || !options.operatorDirectory) {
            return res.status(503).json({ success: false, code: 'INBOX_DIRECTORY_UNAVAILABLE' });
          }
          let eligible = false;
          try {
            eligible = await options.operatorDirectory.verify({
              organizationId: context.organizationId,
              uid: assigneeRef,product:currentThread.supportContext?.product,checkQueue:true,
            });
          } catch {
            return res.status(503).json({ success: false, code: 'INBOX_DIRECTORY_UNAVAILABLE' });
          }
          if (!eligible) {
            return res.status(403).json({ success: false, code: 'ASSIGNEE_NOT_AUTHORIZED' });
          }
          result = await service.handoff({ ...guardedBase, assigneeType, assigneeRef });
        }
      } else if (action === 'wait_for_person') {
        result = await service.waitForPerson(guardedBase);
      } else if (action === 'resolve') {
        result = await service.resolve(guardedBase);
      } else if (action === 'reopen') {
        result = await service.reopen(guardedBase);
      } else {
        result = await service.archive(guardedBase);
      }

      // A transfer out of the operator's scope returns only acknowledgement and the target projection they just authored.
      return res.status(200).json({
        success: true,
        outcome: result.kind,
        thread: result.projection,
      });
    } catch (error) {
      const mapped = mapCommandError(error);
      return res.status(mapped.status).json({
        success: false,
        code: mapped.code,
        humanSummary: mapped.summary,
      });
    }
  };
}
