import {inboxWhatsAppContactLink} from '../../core/client/inboxWhatsAppContactLink';
import {LumeviaOperatorHelp} from './LumeviaOperatorHelp';
import {lumeviaGuideReferences,readLumeviaGuideCatalog} from '../../core/knowledge/lumeviaOperatorGuide';
import { useInboxLongPress } from './useInboxLongPress';
import {InboxFormattedText} from './InboxFormattedText';
import {InboxRoutingRecommendationPanel} from './InboxRoutingRecommendationPanel';
import {InboxSupervisorOverview} from './InboxSupervisorOverview';
import {InboxSalesStageControl} from './InboxSalesStageControl';
import {INBOX_SALES_STAGES,inboxSalesLabel,type InboxSalesStage} from '../../core/inbox/inboxSalesStage';
import {InboxIntentInsight} from './InboxIntentInsight';
import {InboxFollowUp,followUpDue} from './InboxFollowUp';
import { InboxSmartComposer } from './InboxSmartComposer';
import { InboxKnowledgePanel } from './InboxKnowledgePanel';
import { relevantInboxKnowledge,findInboxKnowledgeCandidates } from '../../core/knowledge/inboxKnowledge';
import type {InboxReplyStyle} from '../../core/client/inboxReplyStyle';
import {inboxAudioPayload} from '../../core/client/inboxAudioPayload';
import { InboxMessageAttachment } from './InboxMessageAttachment';
import { InboxAudioRecorder, InboxAttachmentPreview } from './InboxAudioRecorder';
import { whatsappAttachmentSource, whatsappAttachmentAccept } from '../../core/channels/whatsappMedia';
import { SUPPORT_COPY, SUPPORT_PRODUCTS, type SupportContext, supportDescription, supportResendReply, supportTeamName } from '../../core/routing/supportIntake';
import { useInboxDialogA11y } from './useInboxDialogA11y';
import { InboxPushControls } from '../notifications/InboxPushControls';
import { ConnectPushClient, type InboxUnreadMarkers, readInboxPushLink } from '../../core/client/connectPushClient';
import React, { useEffect, useLayoutEffect, useMemo, useRef, useState } from 'react';
import {
  ArrowLeft,
  ArrowDown,
  CalendarClock,
  FileText,
  Globe2,
  Megaphone,
  Zap,
  CheckCircle2,
  ChevronRight,
  CircleAlert,
  Inbox,
  ListFilter,
  NotebookPen,
  Radio,
  SlidersHorizontal,
  Loader2,
  LockKeyhole,
  MessageSquareText,
  PanelRightOpen,
  Paperclip,
  RefreshCw,
  RotateCcw,
  Search,
  Reply,
  Copy,
  MoreHorizontal,
  Images,
  Send,
  Sparkles,
  ShieldCheck,
  UserPlus,
  UserRound,
  X,
} from 'lucide-react';
import type { LiveConnectSession } from '../../core/client/liveConnectSession';
import {
  LiveInboxClient,
  type LiveInboxConversation,
  type LiveInboxMessage,
  type LiveInboxReadiness,
  type LiveInboxInternalNote,
  type LiveInboxOperator,
} from '../../core/client/liveInboxClient';
import type { LanguageCode } from '../../types';
import { ConnectNestAiClient, withInboxAiDeadline } from '../../core/client/connectNestAiClient';
import { availableInboxThreadActions, canShowInboxManagement, prepareInboxReplyAttempt, prepareInboxThreadActionAttempt, inboxTimelineScope, timelineDayKey, timelineDayLabel, type InboxReplyAttempt, type InboxThreadAction, type InboxThreadActionAttempt } from './liveInboxPresentation';

interface Props {
  session: LiveConnectSession;
  currentLang: LanguageCode;
  onNavigate?: (route: string) => void;
  initialConversationId?: string;
}

type ConversationFilter = 'all' | 'unread' | 'read' | 'open' | 'waiting_team' | 'resolved';
type ContextView = 'summary' | 'notes' | 'actions';

const workspaceCopy = {
  'pt-BR': { queue: 'Fila de atendimento', unread: 'Não lidas', read: 'Lidas', pending: 'Pendentes', filter: 'Filtros', summary: 'Resumo', notes: 'Notas', actions: 'Ações', clear: 'Limpar busca', claim: 'Assumir' },
  'en-US': { queue: 'Support queue', unread: 'Unread', read: 'Read', pending: 'Pending', filter: 'Filters', summary: 'Overview', notes: 'Notes', actions: 'Actions', clear: 'Clear search', claim: 'Claim' },
  'es-ES': { queue: 'Cola de atención', unread: 'Sin leer', read: 'Leídas', pending: 'Pendientes', filter: 'Filtros', summary: 'Resumen', notes: 'Notas', actions: 'Acciones', clear: 'Limpiar búsqueda', claim: 'Asumir' },
} as const;

const statusStyle: Record<LiveInboxConversation['status'], string> = {
  new: 'bg-[#102F39] text-[#90DDE8]',
  waiting_team: 'bg-[#3B3021] text-[#F3CF91]',
  waiting_person: 'bg-[#282942] text-[#D1C9FA]',
  in_progress: 'bg-[#173630] text-[#ADE2CE]',
  resolved: 'bg-[#202A33] text-[#BECCD7]',
  archived: 'bg-[#202A33] text-[#BECCD7]',
};

function ConversationStatus({ status, label }: { status: LiveInboxConversation['status']; label: string }) {
  return (
    <span className={`inline-flex min-w-0 max-w-full items-center gap-1.5 rounded-md px-2 py-0.5 text-[11px] font-medium ${statusStyle[status]}`}>
      <span className="size-1.5 shrink-0 rounded-full bg-current" aria-hidden="true" />
      <span className="truncate">{label}</span>
    </span>
  );
}

function conversationSource(context: NonNullable<LiveInboxConversation['supportContext']>, lang: LanguageCode) {
  return `${SUPPORT_PRODUCTS[context.product]} · ${SUPPORT_COPY[lang].sources[context.source]}`;
}

const copy = {
  'pt-BR': {
    eyebrow: 'TRABALHO',
    title: 'Atendimento',
    subtitle: 'Converse, entenda e resolva com contexto — sem transformar a Inbox em painel técnico.',
    refresh: 'Atualizar',
    loadMore: 'Carregar mais conversas',
    olderMessages: 'Ver mensagens anteriores',
    olderMessagesLoading: 'Carregando histórico…',
    loadingMore: 'Carregando…',
    all: 'Todas',
    open: 'Abertas',
    resolved: 'Resolvidas',
    search: 'Buscar conversas ou pessoas…',
    searchIndex: 'Buscando nomes com segurança…',
    searchLocal: 'Busca nesta lista; índice de nomes ainda não ativado.',
    conversation: 'Conversa',
    unidentified: 'Contato',
    profileLabel: 'Nome do perfil do WhatsApp',
    conversations: 'Conversas',
    noConversation: 'Nenhuma conversa neste filtro',
    noConversationDesc: 'Experimente outro filtro ou ajuste a busca.',
    select: 'Selecione uma conversa',
    selectDesc: 'Escolha uma conversa para abrir o histórico e o contexto.',
    noMessages: 'Nenhuma mensagem persistida nesta conversa.',
    inbound: 'Pessoa',
    outbound: 'Equipe',
    today: 'Hoje',
    replyPlaceholder: 'Escreva uma resposta…',
    send: 'Enviar',
    sending: 'Enviando…',
    sent: 'Resposta aceita pelo canal oficial. Acompanhe a entrega no histórico.',
    alreadySent: 'Esta resposta já foi registrada; nenhum envio duplicado ocorreu.',
    refreshFailed: 'Resposta aceita, mas não foi possível atualizar o histórico. Use Atualizar para conferir.',
    replyHint: 'Envio oficial · auditado · sem automação silenciosa',
    suggest: 'Sugerir com IA',
    suggesting: 'Pensando…',
    suggested: 'Sugestão do NestAI pronta para revisão. Seu rascunho foi preservado.',
    applySuggestion: 'Usar sugestão',
    discardSuggestion: 'Descartar',
    replyLocked: 'Resposta indisponível',
    replyLockedDesc: 'O canal de saída ainda não está liberado para esta conversa.',
    reopenForReply: 'Reabra a conversa antes de responder pelo canal oficial.',
    context: 'Contexto da conversa',
    noteTitle: 'Notas internas',
    noteDesc: 'Visível apenas para a equipe. Nunca enviada ao cliente.',
    notePlaceholder: 'Escreva uma nota interna…',
    noteSave: 'Salvar nota',
    noteSaving: 'Salvando nota…',
    noteSaved: 'Nota interna registrada.',
    noteDuplicate: 'Esta nota já havia sido registrada.',
    claim: 'Assumir atendimento',
    handoff: 'Transferir atendimento',
    chooseOperator: 'Selecione um atendente autorizado',
    transfer: 'Transferir agora',
    transferring: 'Validando transferência…',
    noOperators: 'Sem atendentes autorizados',
    directoryUnavailable: 'Não foi possível consultar a equipe. A transferência está indisponível.',
    waiting: 'Aguardar resposta',
    resolve: 'Resolver',
    reopen: 'Reabrir',
    archive: 'Arquivar',
    threadUpdated: 'Estado do atendimento atualizado e registrado.',
    threadDuplicate: 'A alteração já estava registrada.',
    threadRefreshFailed: 'Alteração salva, mas a lista não atualizou. Use Atualizar.',
    actionProgress: 'Salvando alteração…',
    actionsTitle: 'Gerenciar atendimento',
    actionsHint: 'As ações são confirmadas pelo MillionsNest e auditadas no servidor.',
    close: 'Fechar',
    organization: 'Organização',
    channel: 'Canal',
    responsible: 'Responsável',
    unassigned: 'Não atribuído',
    mine: 'Comigo',
    anotherAgent: 'Atendente designado',
    teamAssigned: 'Equipe designada',
    state: 'Estado',
    mode: 'Modo',
    next: 'Próximo passo',
    nextNew: 'Assuma ou responda a conversa.',
    nextInProgress: 'Continue o atendimento e registre o desfecho.',
    nextWaitingPerson: 'Acompanhe a resposta da pessoa sem duplicar contato.',
    nextWaitingTeam: 'A equipe precisa agir antes de devolver a conversa.',
    nextResolved: 'Reabra somente se houver novo trabalho.',
    nextArchived: 'Conversa arquivada. Reabra no fluxo autorizado se necessário.',
    assist: 'Consultar no Assist',
    assistDesc: 'Use uma ferramenta autorizada do ecossistema sem transformar a consulta em mensagem enviada.',
    availability: 'Disponibilidade',
    available: 'Disponível',
    controlled: 'Ativação controlada',
    blocked: 'Indisponível',
    unavailableTitle: 'Atendimento ainda não está disponível',
    unavailableDesc: 'A leitura de conversas permanece fechada até a infraestrutura real estar pronta. Nenhum dado demonstrativo será usado como fallback.',
    governance: 'Ver estado em Governança',
    safe: 'Identidade e permissão são revalidadas no servidor.',
    back: 'Voltar às conversas',
    openContext: 'Abrir contexto',
    status: {
      new: 'Novo',
      in_progress: 'Em andamento',
      waiting_person: 'Aguardando pessoa',
      waiting_team: 'Aguardando equipe',
      resolved: 'Resolvido',
      archived: 'Arquivado',
    },
    modes: {
      automatic: 'Automático',
      approval: 'Com aprovação',
      human: 'Humano',
    },
    delivery: {
      received: 'Recebida',
      queued: 'Na fila',
      sent: 'Enviada',
      delivered: 'Entregue',
      read: 'Lida',
      failed: 'Falhou',
    },
  },
  'en-US': {
    eyebrow: 'WORK',
    title: 'Support',
    subtitle: 'Talk, understand and resolve with context — without turning Inbox into a technical dashboard.',
    refresh: 'Refresh',
    loadMore: 'Load more conversations',
    olderMessages: 'View earlier messages',
    olderMessagesLoading: 'Loading history…',
    loadingMore: 'Loading…',
    all: 'All',
    open: 'Open',
    resolved: 'Resolved',
    search: 'Search conversations or people…',
    searchIndex: 'Searching names securely…',
    searchLocal: 'Searching this list; the name index is not enabled yet.',
    conversation: 'Conversation',
    unidentified: 'Contact',
    profileLabel: 'WhatsApp profile name',
    conversations: 'Conversations',
    noConversation: 'No conversations in this filter',
    noConversationDesc: 'Inbox only shows real, authorized records. Review the filter or wait for a conversation to arrive.',
    select: 'Select a conversation',
    selectDesc: 'Choose a conversation to open history and context.',
    noMessages: 'No persisted messages in this conversation.',
    inbound: 'Person',
    outbound: 'Team',
    today: 'Today',
    replyPlaceholder: 'Write a reply…',
    send: 'Send',
    sending: 'Sending…',
    sent: 'Reply accepted by the official channel. Track delivery in the conversation.',
    alreadySent: 'This reply was already recorded; no duplicate was sent.',
    refreshFailed: 'Reply accepted, but the conversation could not refresh. Use Refresh to check.',
    replyHint: 'Official delivery · audited · no silent automation',
    suggest: 'Suggest with AI',
    suggesting: 'Thinking…',
    suggested: 'NestAI suggestion ready for review. Your draft is unchanged.',
    applySuggestion: 'Use suggestion',
    discardSuggestion: 'Discard',
    replyLocked: 'Reply unavailable',
    replyLockedDesc: 'The outbound channel is not enabled for this conversation yet.',
    reopenForReply: 'Reopen the conversation before replying through the official channel.',
    context: 'Conversation context',
    noteTitle: 'Internal notes',
    noteDesc: 'Visible only to your team. Never sent to the contact.',
    notePlaceholder: 'Write an internal note…',
    noteSave: 'Save note',
    noteSaving: 'Saving note…',
    noteSaved: 'Internal note saved.',
    noteDuplicate: 'This note was already recorded.',
    claim: 'Take ownership',
    handoff: 'Transfer conversation',
    chooseOperator: 'Choose an authorized operator',
    transfer: 'Transfer now',
    transferring: 'Verifying transfer…',
    noOperators: 'No authorized operators',
    directoryUnavailable: 'Team directory is unavailable. Transfer is blocked.',
    waiting: 'Wait for reply',
    resolve: 'Resolve',
    reopen: 'Reopen',
    archive: 'Archive',
    threadUpdated: 'Conversation state updated and recorded.',
    threadDuplicate: 'This change was already recorded.',
    threadRefreshFailed: 'Change saved, but the list did not refresh. Use Refresh.',
    actionProgress: 'Saving change…',
    actionsTitle: 'Manage conversation',
    actionsHint: 'Changes are authorized by MillionsNest and audited by the server.',
    close: 'Close',
    organization: 'Organization',
    channel: 'Channel',
    responsible: 'Owner',
    unassigned: 'Unassigned',
    mine: 'Assigned to me',
    anotherAgent: 'Assigned agent',
    teamAssigned: 'Assigned team',
    state: 'State',
    mode: 'Mode',
    next: 'Next step',
    nextNew: 'Take ownership or reply to the conversation.',
    nextInProgress: 'Continue support and record the outcome.',
    nextWaitingPerson: 'Wait for the person without duplicating outreach.',
    nextWaitingTeam: 'The team needs to act before returning the conversation.',
    nextResolved: 'Reopen only if new work appears.',
    nextArchived: 'Conversation archived. Reopen through the authorized flow if needed.',
    assist: 'Consult in Assist',
    assistDesc: 'Use an authorized ecosystem tool without turning the consultation into a sent message.',
    availability: 'Availability',
    available: 'Available',
    controlled: 'Controlled activation',
    blocked: 'Unavailable',
    unavailableTitle: 'Support is not available yet',
    unavailableDesc: 'Conversation reading stays closed until real infrastructure is ready. Demo data is never used as fallback.',
    governance: 'View state in Governance',
    safe: 'Identity and permission are revalidated on the server.',
    back: 'Back to conversations',
    openContext: 'Open context',
    status: {
      new: 'New',
      in_progress: 'In progress',
      waiting_person: 'Waiting for person',
      waiting_team: 'Waiting for team',
      resolved: 'Resolved',
      archived: 'Archived',
    },
    modes: {
      automatic: 'Automatic',
      approval: 'With approval',
      human: 'Human',
    },
    delivery: {
      received: 'Received',
      queued: 'Queued',
      sent: 'Sent',
      delivered: 'Delivered',
      read: 'Read',
      failed: 'Failed',
    },
  },
  'es-ES': {
    eyebrow: 'TRABAJO',
    title: 'Atención',
    subtitle: 'Conversa, entiende y resuelve con contexto — sin convertir la bandeja en un panel técnico.',
    refresh: 'Actualizar',
    loadMore: 'Cargar más conversaciones',
    olderMessages: 'Ver mensajes anteriores',
    olderMessagesLoading: 'Cargando historial…',
    loadingMore: 'Cargando…',
    all: 'Todas',
    open: 'Abiertas',
    resolved: 'Resueltas',
    search: 'Buscar conversaciones o personas…',
    searchIndex: 'Buscando nombres de forma segura…',
    searchLocal: 'Buscando en esta lista; el índice de nombres aún no está activo.',
    conversation: 'Conversación',
    unidentified: 'Contacto',
    profileLabel: 'Nombre del perfil de WhatsApp',
    conversations: 'Conversaciones',
    noConversation: 'No hay conversaciones en este filtro',
    noConversationDesc: 'La bandeja solo muestra registros reales y autorizados. Revisa el filtro o espera la llegada de una conversación.',
    select: 'Selecciona una conversación',
    selectDesc: 'Elige una conversación para abrir el historial y el contexto.',
    noMessages: 'No hay mensajes persistidos en esta conversación.',
    inbound: 'Persona',
    outbound: 'Equipo',
    today: 'Hoy',
    replyPlaceholder: 'Escribe una respuesta…',
    send: 'Enviar',
    sending: 'Enviando…',
    sent: 'Respuesta aceptada por el canal oficial. Consulta la entrega en el historial.',
    alreadySent: 'Esta respuesta ya estaba registrada; no se duplicó el envío.',
    refreshFailed: 'Respuesta aceptada, pero no se pudo actualizar el historial. Usa Actualizar para comprobar.',
    replyHint: 'Envío oficial · auditado · sin automatización silenciosa',
    suggest: 'Sugerir con IA',
    suggesting: 'Pensando…',
    suggested: 'Sugerencia de NestAI lista para revisar. Tu borrador se conserva.',
    applySuggestion: 'Usar sugerencia',
    discardSuggestion: 'Descartar',
    replyLocked: 'Respuesta no disponible',
    replyLockedDesc: 'El canal de salida todavía no está habilitado para esta conversación.',
    reopenForReply: 'Reabre la conversación antes de responder por el canal oficial.',
    context: 'Contexto de la conversación',
    noteTitle: 'Notas internas',
    noteDesc: 'Solo tu equipo puede verlas. Nunca se envían al contacto.',
    notePlaceholder: 'Escribe una nota interna…',
    noteSave: 'Guardar nota',
    noteSaving: 'Guardando nota…',
    noteSaved: 'Nota interna guardada.',
    noteDuplicate: 'Esta nota ya estaba registrada.',
    claim: 'Tomar atención',
    handoff: 'Transferir conversación',
    chooseOperator: 'Selecciona un operador autorizado',
    transfer: 'Transferir ahora',
    transferring: 'Verificando transferencia…',
    noOperators: 'No hay operadores autorizados',
    directoryUnavailable: 'No se pudo consultar el equipo. La transferencia está bloqueada.',
    waiting: 'Esperar respuesta',
    resolve: 'Resolver',
    reopen: 'Reabrir',
    archive: 'Archivar',
    threadUpdated: 'Estado de la atención actualizado y registrado.',
    threadDuplicate: 'Esta acción ya estaba registrada.',
    threadRefreshFailed: 'Cambio guardado, pero la lista no se actualizó. Usa Actualizar.',
    actionProgress: 'Guardando cambio…',
    actionsTitle: 'Gestionar atención',
    actionsHint: 'MillionsNest autoriza y audita las acciones en el servidor.',
    close: 'Cerrar',
    organization: 'Organización',
    channel: 'Canal',
    responsible: 'Responsable',
    unassigned: 'Sin asignar',
    mine: 'A mi cargo',
    anotherAgent: 'Agente asignado',
    teamAssigned: 'Equipo asignado',
    state: 'Estado',
    mode: 'Modo',
    next: 'Próximo paso',
    nextNew: 'Asume o responde la conversación.',
    nextInProgress: 'Continúa la atención y registra el resultado.',
    nextWaitingPerson: 'Espera la respuesta sin duplicar el contacto.',
    nextWaitingTeam: 'El equipo debe actuar antes de devolver la conversación.',
    nextResolved: 'Reabre solo si aparece nuevo trabajo.',
    nextArchived: 'Conversación archivada. Reabre por el flujo autorizado si es necesario.',
    assist: 'Consultar en Assist',
    assistDesc: 'Usa una herramienta autorizada del ecosistema sin convertir la consulta en un mensaje enviado.',
    availability: 'Disponibilidad',
    available: 'Disponible',
    controlled: 'Activación controlada',
    blocked: 'No disponible',
    unavailableTitle: 'La atención todavía no está disponible',
    unavailableDesc: 'La lectura de conversaciones permanece cerrada hasta que la infraestructura real esté lista. No se usan datos demo como fallback.',
    governance: 'Ver estado en Gobernanza',
    safe: 'Identidad y permisos se revalidan en el servidor.',
    back: 'Volver a conversaciones',
    openContext: 'Abrir contexto',
    status: {
      new: 'Nuevo',
      in_progress: 'En curso',
      waiting_person: 'Esperando persona',
      waiting_team: 'Esperando equipo',
      resolved: 'Resuelta',
      archived: 'Archivada',
    },
    modes: {
      automatic: 'Automático',
      approval: 'Con aprobación',
      human: 'Humano',
    },
    delivery: {
      received: 'Recibida',
      queued: 'En cola',
      sent: 'Enviada',
      delivered: 'Entregada',
      read: 'Leída',
      failed: 'Falló',
    },
  },
} satisfies Record<LanguageCode, any>;

const attachmentCopy = {
  'pt-BR': { attach: 'Anexar arquivo', remove: 'Remover anexo', invalid: 'Formato não reconhecido. Fotos, áudios, vídeos e documentos compatíveis até 25 MB. Mídias são preparadas automaticamente quando necessário.', pending: 'Envie ou remova o anexo para continuar escrevendo.' },
  'en-US': { attach: 'Attach file', remove: 'Remove attachment', invalid: 'Unsupported file format. Supported photos, audio, videos and documents up to 25 MB; media is prepared when needed.', pending: 'Send or remove the attachment to continue writing.' },
  'es-ES': { attach: 'Adjuntar archivo', remove: 'Quitar adjunto', invalid: 'Formato no compatible. Fotos, audio, vídeos y documentos compatibles hasta 25 MB; preparación automática cuando sea necesaria.', pending: 'Envía o quita el archivo para seguir escribiendo.' },
};

function contactTitle(conversation:LiveInboxConversation, fallback:string) {
  return conversation.contact?.displayName || conversation.contact?.phone || fallback;
}
function contactInitials(name: string | undefined) {
  return name?.trim().split(/\s+/).slice(0, 2).map(word => Array.from(word)[0]).join('').toLocaleUpperCase();
}

const typeLabels: Record<string, [string, string, string]> = {
  image: ['Imagem', 'Image', 'Imagen'], video: ['Vídeo', 'Video', 'Vídeo'],
  audio: ['Áudio', 'Audio', 'Audio'], document: ['Documento', 'Document', 'Documento'],
  sticker: ['Figurinha', 'Sticker', 'Sticker'], location: ['Localização', 'Location', 'Ubicación'],
  contacts: ['Contato compartilhado', 'Shared contact', 'Contacto compartido'],
  reaction: ['Reação', 'Reaction', 'Reacción'], button: ['Resposta a botão', 'Button reply', 'Respuesta a botón'], interactive: ['Resposta interativa', 'Interactive reply', 'Respuesta interactiva'],
};
const incompleteMessageCopy = {
  'pt-BR': {
    unavailable: 'Mensagem sem conteúdo disponível',
    unsupported: 'Conteúdo não recebido do WhatsApp',
    unsupportedDetail: 'A Meta notificou um formato incompatível sem entregar o conteúdo. Você pode solicitar um reenvio se necessário.',
    missing: 'O conteúdo da mensagem não está disponível. Você pode solicitar um reenvio se necessário.',
    resend: 'Preparar pedido de reenvio',
  },
  'en-US': {
    unavailable: 'Message content unavailable',
    unsupported: 'Content not received from WhatsApp',
    unsupportedDetail: 'Meta reported an unsupported format without delivering its content. You can request a resend if needed.',
    missing: 'The message content is unavailable. You can request a resend if needed.',
    resend: 'Prepare resend request',
  },
  'es-ES': {
    unavailable: 'Mensaje sin contenido disponible',
    unsupported: 'Contenido no recibido de WhatsApp',
    unsupportedDetail: 'Meta notificó un formato incompatible sin entregar su contenido. Puedes solicitar un reenvío si hace falta.',
    missing: 'El contenido del mensaje no está disponible. Puedes solicitar un reenvío si hace falta.',
    resend: 'Preparar solicitud de reenvío',
  },
};

function isIncompleteWhatsAppMessage(message: LiveInboxMessage) {
  return message.channel === 'whatsapp' && message.direction === 'inbound' &&
    (!message.body || message.body === '[unsupported]') && !message.attachment && message.messageType !== 'reaction';
}

function inboxMessageLabel(message: LiveInboxMessage, lang: LanguageCode) {
  if (message.body && message.body !== '[unsupported]') return message.body;
  if (isIncompleteWhatsAppMessage(message) && message.contentIssue?.code === 131051) return incompleteMessageCopy[lang].unsupported;
  const labels = Object.hasOwn(typeLabels, message.messageType) ? typeLabels[message.messageType] : undefined;
  if (labels) return labels[lang === 'pt-BR' ? 0 : lang === 'en-US' ? 1 : 2];
  const copy = incompleteMessageCopy[lang];
  return message.contentIssue?.code === 131051 ? copy.unsupported : copy.unavailable;
}

function InboxPreview({ client, conversation, lang }: { client: LiveInboxClient; conversation: LiveInboxConversation; lang: LanguageCode }) {
  const element = useRef<HTMLSpanElement>(null);
  const [message, setMessage] = useState<LiveInboxMessage>();
  useEffect(() => {
    setMessage(undefined);
    let active = true;
    const observer = new IntersectionObserver(entries => {
      if (!entries.some(entry => entry.isIntersecting)) return;
      observer.disconnect();
      void client.listMessages(conversation.conversationId, 1).then(messages => {
        if (active) setMessage(messages.at(-1));
      }).catch(() => {});
    });
    if (element.current) observer.observe(element.current);
    return () => { active = false; observer.disconnect(); };
  }, [client, conversation.conversationId, conversation.lastEvidenceRef]);
  return <span ref={element} className="block min-h-4 truncate">{message && inboxMessageLabel(message, lang)}</span>;
}

function isOpenConversation(conversation: LiveInboxConversation) {
  return !['resolved', 'archived'].includes(conversation.status);
}

function nextStep(status: LiveInboxConversation['status'], t: typeof copy['pt-BR']) {
  switch (status) {
    case 'new': return t.nextNew;
    case 'in_progress': return t.nextInProgress;
    case 'waiting_person': return t.nextWaitingPerson;
    case 'waiting_team': return t.nextWaitingTeam;
    case 'resolved': return t.nextResolved;
    case 'archived': return t.nextArchived;
  }
}

export const LiveInboxPage: React.FC<Props> = ({ session, currentLang, onNavigate, initialConversationId }) => {
  const t = copy[currentLang];
  const ui = workspaceCopy[currentLang];
  const mediaCopy = attachmentCopy[currentLang];
  const [attachment, setAttachment] = useState<{ scope: string; file: File; mime: string; requestId: string } | null>(null);
  const client = useMemo(() => new LiveInboxClient(session), [session]);
  useEffect(() => {
    const link = initialConversationId ? {organizationId:session.expectedOrganizationId,conversationId:initialConversationId} : readInboxPushLink(window.location.href);
    if (!link || link.organizationId !== session.expectedOrganizationId) return;
    let active = true;
    void client.getConversation(link.conversationId).then(thread => {
      if (!active) return;
      setOpenedRemote(thread);
      setSelectedId(thread.conversationId);
    }).catch(() => { if (active) setError('INBOX_CONVERSATION_UNAVAILABLE'); });
    return () => { active = false; };
  }, [client, session.expectedOrganizationId, initialConversationId]);
  const pushClient = useMemo(() => new ConnectPushClient(session), [session]);
  const [unreadMarkers, setUnreadMarkers] = useState<InboxUnreadMarkers>({});
  const nestAi = useMemo(() => new ConnectNestAiClient(session, currentLang), [session, currentLang]);
  const [readiness, setReadiness] = useState<LiveInboxReadiness | null>(null);
  const [conversations, setConversations] = useState<LiveInboxConversation[]>([]);
  const [selectedId, setSelectedId] = useState('');
  const pushLink = initialConversationId ? {organizationId:session.expectedOrganizationId,conversationId:initialConversationId} : readInboxPushLink(window.location.href);
  const [timelineContact,setTimelineContact] = useState<{conversationId:string; contact:NonNullable<LiveInboxConversation['contact']>} | null>(null);
  const [readStatusReady,setReadStatusReady] = useState(false);
  const [messages, setMessages] = useState<LiveInboxMessage[]>([]);
  const [audioResults,setAudioResults]=useState<Record<string,{text?:string;error?:string;busy?:boolean}>>({});
  const audioScopeRef=useRef('');
  const audioTasks=useRef(new Map<string,Promise<string>>());
  const [filter, setFilter] = useState<ConversationFilter>('all');
  const queuePreferenceKey='connect:queue-focus:v1:'+JSON.stringify([session.context.user.uid,session.expectedOrganizationId]);
  const [queueFocus,setQueueFocus]=useState('all');
  const [queueToolsOpen,setQueueToolsOpen]=useState(false);
  const {containerRef:queueToolsRef}=useInboxDialogA11y(queueToolsOpen,()=>setQueueToolsOpen(false));
  useEffect(()=>{setQueueToolsOpen(false);},[queuePreferenceKey]);
  const [authorizedQueues,setAuthorizedQueues]=useState<string[]|null>(null);
  const [supervisorAllowed,setSupervisorAllowed]=useState(false);
  const [followUpOnly,setFollowUpOnly]=useState(false);
  const [salesFilter,setSalesFilter]=useState<InboxSalesStage|''>('');
  const [followUpClock,setFollowUpClock]=useState(Date.now());
  useEffect(()=>{const timer=setInterval(()=>setFollowUpClock(Date.now()),60000);return()=>clearInterval(timer);},[]);
  const [ownershipFilter,setOwnershipFilter]=useState<'all'|'mine'|'unassigned'>('all');
  useEffect(()=>{try{const saved=localStorage.getItem(queuePreferenceKey);setQueueFocus(saved&&(saved==='general'||saved==='all'||Object.hasOwn(SUPPORT_PRODUCTS,saved))?saved:'all');}catch{setQueueFocus('all');}setOwnershipFilter('all');setFollowUpOnly(false);setSalesFilter('');setAuthorizedQueues(null);setSupervisorAllowed(false);},[queuePreferenceKey]);
  const [query, setQuery] = useState('');
  const [remoteConversations, setRemoteConversations] = useState<LiveInboxConversation[]>([]);
  const [openedRemote, setOpenedRemote] = useState<LiveInboxConversation | null>(null);
  const [searchBusy, setSearchBusy] = useState(false);
  const [searchEnabled, setSearchEnabled] = useState<boolean | null>(null);
  const [drafts, setDrafts] = useState<Record<string, string>>({});
  const [loading, setLoading] = useState(true);
  const [nextCursor, setNextCursor] = useState<string | null>(null);
  const [loadingMore, setLoadingMore] = useState(false);
  const [timelineLoading, setTimelineLoading] = useState(false);
  const [messageMenu,setMessageMenu]=useState('');
  const [selectMessageText,setSelectMessageText]=useState(false);
  const [copyRange,setCopyRange]=useState({start:0,end:0});
  const [copyFeedback,setCopyFeedback]=useState('');
  const selectableTextRef=useRef<HTMLTextAreaElement>(null);
  const [assignmentDialog,setAssignmentDialog]=useState<{scope:string;target:LiveInboxConversation;kind:'claim'|'classify_product'|'transfer_queue'}|null>(null);
  const [productChoice,setProductChoice]=useState<SupportContext['product']|''>('');
  const [assignmentBusy,setAssignmentBusy]=useState(false);
  const [assignmentError,setAssignmentError]=useState('');
  const [threadMenu,setThreadMenu]=useState<LiveInboxConversation|null>(null);
  const pressActions=useInboxLongPress();
  const closeActionMenu=()=>{setMessageMenu('');setThreadMenu(null);setSelectMessageText(false);setCopyRange({start:0,end:0});setCopyFeedback('');};
  const openMessageActions=(id:string)=>{setSelectMessageText(false);setCopyRange({start:0,end:0});setCopyFeedback('');backdropPressed.current=false;setThreadMenu(null);setMessageMenu(id);};
  const openThreadActions=(thread:LiveInboxConversation)=>{setSelectMessageText(false);setCopyRange({start:0,end:0});setCopyFeedback('');backdropPressed.current=false;setMessageMenu('');setThreadMenu(thread);};
  const backdropPressed=useRef(false);
  const [knowledgeOpen,setKnowledgeOpen]=useState<{scope:string;sourceId?:string}|null>(null);
  const [quote,setQuote]=useState<{scope:string;message:LiveInboxMessage}|null>(null);
  const [historySearch,setHistorySearch]=useState(false);
  const [historyQuery,setHistoryQuery]=useState('');
  const [galleryOnly,setGalleryOnly]=useState(false);
  const [reactionBusy,setReactionBusy]=useState(false);
  const reactionAttempt=useRef<{key:string;requestId:string}|null>(null);
  const [timelineError,setTimelineError]=useState('');
  const [timelineReload,setTimelineReload]=useState(0);
  const timelineScope=useRef('');
  const [olderCursor, setOlderCursor] = useState<string | null>(null);
  const [olderLoading, setOlderLoading] = useState(false);
  const timelineSequenceRef = useRef(0);
  const [replySending, setReplySending] = useState(false);
  const [threadActing, setThreadActing] = useState(false);
  const [operators, setOperators] = useState<LiveInboxOperator[]>([]);
  const [operatorChoice, setOperatorChoice] = useState('');
  const [directoryLoading, setDirectoryLoading] = useState(false);
  const [directoryError, setDirectoryError] = useState(false);
  const [aiSuggesting, setAiSuggesting] = useState(false);
  const suggestionSequence=useRef(0);
  const invalidateSuggestion=()=>{suggestionSequence.current++;setAiSuggesting(false);setSuggestion(null);setSuggestionError(null);};
  const [suggestionError, setSuggestionError] = useState<{scopeKey:string; code:string;style?:InboxReplyStyle;revisionDraft?:string} | null>(null);
  const [recordingScope, setRecordingScope] = useState('');
  const [suggestion, setSuggestion] = useState<{ scopeKey: string; text: string; knowledgeQuestions?:string[] } | null>(null);
  const [showContext, setShowContext] = useState(false);
  const [quickRequest,setQuickRequest]=useState<{scope:string;tool:'followup'|'proposal';sequence:number}|null>(null);
  const toolsRef=useRef<HTMLDetailsElement>(null);
  const [toolsScope,setToolsScope]=useState('');
  useEffect(()=>{setQuickRequest(null);setToolsScope('')},[selectedId,session.expectedOrganizationId]);
  const showCustomerContext=(view:ContextView)=>{setContextView(view);setShowContext(true);};
  const [contextView, setContextView] = useState<ContextView>('summary');
  const [internalNotes, setInternalNotes] = useState<LiveInboxInternalNote[]>([]);
  const [noteDraft, setNoteDraft] = useState('');
  const [notesLoading, setNotesLoading] = useState(false);
  const [noteSending, setNoteSending] = useState(false);
  const [noteError, setNoteError] = useState('');
  const [notice, setNotice] = useState('');
  const [error, setError] = useState('');
  const pendingReplyRef = useRef<InboxReplyAttempt | null>(null);
  const pendingNoteAttemptRef = useRef<{ scope: string; text: string; id: string } | null>(null);
  const pendingThreadActionRef = useRef<InboxThreadActionAttempt | null>(null);
  const pendingHandoffRef = useRef<{ scope: string; uid: string; requestId: string } | null>(null);
  const loadSequenceRef = useRef(0);
  const selectedScopeRef = useRef('');
  selectedScopeRef.current = `${session.expectedOrganizationId}:${selectedId}`;
  audioScopeRef.current = `${session.context.user.uid}:${selectedScopeRef.current}`;

  const contentReady = readiness?.foundations.some(
    (item) => item.id === 'message_content_store' && item.status === 'ready',
  ) ?? false;
  const internalNotesEnabled = readiness?.internalNotesEnabled === true;
  const telegramSelected=selectedId.startsWith('telegram_');
  const instagramSelected=selectedId.startsWith('instagram_');
  const textOnlyChannel=telegramSelected||instagramSelected;
  const humanReplyReady = telegramSelected ? readiness?.telegramReplyReady===true : instagramSelected ? readiness?.instagramReplyReady === true : (readiness?.foundations.some(
    (item) => item.id === 'human_reply' && item.status === 'ready',
  ) ?? false);

  const load = async () => {
    const sequence = ++loadSequenceRef.current;
    setLoading(true);
    setLoadingMore(false);
    setError('');
    try {
      const nextReadiness = await client.getReadiness();
      if (sequence !== loadSequenceRef.current) return;
      setReadiness(nextReadiness);
      setSupervisorAllowed(false);
      const canRead = nextReadiness.foundations.some(
        (item) => item.id === 'message_content_store' && item.status === 'ready',
      );

      if (!canRead) {
        setConversations([]);
        setNextCursor(null);
        setSelectedId('');
        setMessages([]);
        return;
      }

      const page = await client.listConversationsPage();
      if (sequence !== loadSequenceRef.current) return;
      setConversations(page.conversations);
      setSupervisorAllowed(page.canSupervise===true);
      if(page.queueScope!==undefined){setAuthorizedQueues(page.queueScope);setQueueFocus(current=>current==='all'||page.queueScope===null||page.queueScope?.includes(current)?current:'all');}
      setNextCursor(page.nextCursor);
      setSelectedId((current) => current && (page.conversations.some((item) => item.conversationId === current) || pushLink?.conversationId === current && pushLink.organizationId === session.expectedOrganizationId) ? current : '');
    } catch (e) {
      if (sequence === loadSequenceRef.current) setError(e instanceof Error ? e.message : 'INBOX_READINESS_FAILED');
    } finally {
      if (sequence === loadSequenceRef.current) setLoading(false);
    }
  };

  const loadMore = async () => {
    if (!nextCursor || loading || loadingMore) return;
    const sequence = loadSequenceRef.current;
    setLoadingMore(true);
    try {
      const page = await client.listConversationsPage(50, nextCursor);
      if (sequence !== loadSequenceRef.current) return;
      setConversations(current => [
        ...current,
        ...page.conversations.filter(item => !current.some(old => old.conversationId === item.conversationId)),
      ]);
      setNextCursor(page.nextCursor);
    } catch (e) {
      if (sequence === loadSequenceRef.current) {
        setError(e instanceof Error ? e.message : 'INBOX_PAGINATION_UNAVAILABLE');
      }
    } finally {
      if (sequence === loadSequenceRef.current) setLoadingMore(false);
    }
  };

  useEffect(() => {
    void load();
    return () => { loadSequenceRef.current += 1; };
  }, [client]);

  useEffect(() => {
    // A previous principal/tenant must never leave cached conversations visible
    // while the new session is loading or when its backend is unavailable.
    setReadiness(null);
    setConversations([]);
    setNextCursor(null);
    setRemoteConversations([]);
    setOpenedRemote(null);
    setSearchEnabled(null);
    setSelectedId('');
    setMessages([]);
    setInternalNotes([]);
    setNoteDraft('');
    setNoteError('');
    pendingNoteAttemptRef.current = null;
    setDrafts({});
    setKnowledgeOpen(null);
    setAssignmentDialog(null);setAssignmentBusy(false);setAssignmentError('');
    setAudioResults({});audioTasks.current.clear();
    setThreadActing(false);
    closeActionMenu();
    setQuote(null);setMessageMenu('');setHistorySearch(false);setHistoryQuery('');setGalleryOnly(false);reactionAttempt.current=null;
    invalidateSuggestion();
    setSuggestion(null);
    pendingReplyRef.current = null;
    pendingThreadActionRef.current = null;
    setShowContext(false);
  }, [client]);

  useEffect(() => {
    const trimmed = query.trim();
    if (trimmed.length < 2) {
      setRemoteConversations([]);
      setSearchEnabled(null);
      setSearchBusy(false);
      return;
    }
    let cancelled = false;
    setSearchBusy(true);
    const timer = setTimeout(() => {
      void client.searchConversations(trimmed)
        .then(result => {
          if (cancelled) return;
          setRemoteConversations(result.conversations);
          setSearchEnabled(result.enabled);
        })
        .catch(() => {
          if (cancelled) return;
          setRemoteConversations([]);
          setSearchEnabled(false);
        })
        .finally(() => { if (!cancelled) setSearchBusy(false); });
    }, 360);
    return () => { cancelled = true; clearTimeout(timer); };
  }, [client, query]);

  useEffect(() => {
    const sequence = ++timelineSequenceRef.current;
    const scope=inboxTimelineScope(session.expectedOrganizationId,session.context.user.uid,selectedId);
    if(timelineScope.current!==scope){
      timelineScope.current=scope;
      setOlderCursor(null);
      setTimelineContact(null);
      setMessages([]);
      setContextView('summary');
      setMessageMenu('');setHistorySearch(false);setHistoryQuery('');setGalleryOnly(false);
      setAudioResults({});audioTasks.current.clear();
      invalidateSuggestion();
    }
    setOlderLoading(false);
    setTimelineError('');
    if (!selectedId) {
      setTimelineLoading(false);
      return;
    }

    let cancelled = false;
    setTimelineLoading(true);
    setError('');
    void client.listMessagesPage(selectedId)
      .then((page) => {
        if (cancelled || sequence !== timelineSequenceRef.current) return;
        setMessages(page.messages);
        setOlderCursor(page.olderCursor);
        if(page.contact) setTimelineContact({conversationId:selectedId,contact:page.contact});
      })
      .catch((e) => {
        if (!cancelled && sequence === timelineSequenceRef.current) {
          setTimelineError(e instanceof Error ? e.message : 'INBOX_MESSAGES_FAILED');
        }
      })
      .finally(() => {
        if (!cancelled && sequence === timelineSequenceRef.current) setTimelineLoading(false);
      });
    return () => { cancelled = true; timelineSequenceRef.current += 1; };
  }, [client, selectedId, timelineReload]);

  useEffect(() => {
    setInternalNotes([]);
    setNoteDraft('');
    setNoteError('');
    pendingNoteAttemptRef.current = null;
    if (!selectedId || !internalNotesEnabled) return;
    let cancelled = false;
    setNotesLoading(true);
    void client.listInternalNotes(selectedId)
      .then(items => { if (!cancelled) setInternalNotes(items); })
      .catch(() => { if (!cancelled) setNoteError('INBOX_NOTE_READ_UNAVAILABLE'); })
      .finally(() => { if (!cancelled) setNotesLoading(false); });
    return () => { cancelled = true; };
  }, [client, selectedId, internalNotesEnabled]);


  const canManage = canShowInboxManagement(session.context);
  useEffect(() => {
    setOperators([]);
    setOperatorChoice('');
    setDirectoryError(false);
    pendingHandoffRef.current = null;
    if (!canManage) return;
    let cancelled = false;
    setDirectoryLoading(true);
    void client.listOperators()
      .then(items => { if (!cancelled) setOperators(items); })
      .catch(() => { if (!cancelled) setDirectoryError(true); })
      .finally(() => { if (!cancelled) setDirectoryLoading(false); });
    return () => { cancelled = true; };
  }, [client, canManage]);

  const loadOlderMessages = async () => {
    if (!selectedId || !olderCursor || olderLoading || timelineLoading) return;
    const scope = selectedScopeRef.current;
    const sequence = timelineSequenceRef.current;
    setOlderLoading(true);
    setError('');
    try {
      const page = await client.listMessagesPage(selectedId, 100, olderCursor);
      if (sequence !== timelineSequenceRef.current || selectedScopeRef.current !== scope) return;
      setMessages((current) => [
        ...page.messages.filter(message => !current.some(existing => existing.messageId === message.messageId)),
        ...current,
      ]);
      setOlderCursor(page.olderCursor);
    } catch (e) {
      if (sequence === timelineSequenceRef.current && selectedScopeRef.current === scope) {
        setError(e instanceof Error ? e.message : 'INBOX_MESSAGE_PAGE_UNAVAILABLE');
      }
    } finally {
      if (sequence === timelineSequenceRef.current && selectedScopeRef.current === scope) setOlderLoading(false);
    }
  };

  const selectedThread = conversations.find((conversation) => conversation.conversationId === selectedId)
    ?? (openedRemote?.conversationId === selectedId ? openedRemote : null);
  const selected = selectedThread && timelineContact?.conversationId === selectedId ? {...selectedThread,contact:{...timelineContact.contact,displayName:timelineContact.contact.displayName || selectedThread.contact?.displayName || '',phone:timelineContact.contact.phone || selectedThread.contact?.phone}} : selectedThread;
  useEffect(() => {
    let active = true;
    setUnreadMarkers({});
    setReadStatusReady(false);
    const ids = [...new Set([...conversations, ...remoteConversations, ...(openedRemote ? [openedRemote] : [])].map(c => c.conversationId))];
    if (!ids.length) return;
    const batches = Array.from({length:Math.ceil(ids.length/100)},(_,index)=>ids.slice(index*100,index*100+100));
    void Promise.all(batches.map(batch=>pushClient.unread(batch))).then(results => { if (active) {setUnreadMarkers(Object.assign({},...results));setReadStatusReady(true);} }).catch(() => {});
    return () => { active = false; };
  }, [pushClient, conversations, remoteConversations, openedRemote]);
  const {containerRef:assignmentDialogRef}=useInboxDialogA11y(Boolean(assignmentDialog),()=>{if(!assignmentBusy)setAssignmentDialog(null);});
  const { containerRef: actionDialogRef } = useInboxDialogA11y(Boolean(messageMenu||threadMenu),closeActionMenu);
  const {containerRef:chatToolsDialogRef}=useInboxDialogA11y(Boolean(selected&&toolsScope===`${session.expectedOrganizationId}:${selectedId}`),()=>setToolsScope(''));
  const {containerRef:knowledgeDialogRef}=useInboxDialogA11y(Boolean(selected&&knowledgeOpen?.scope===`${session.expectedOrganizationId}:${selectedId}`),()=>setKnowledgeOpen(null));
  const { containerRef: contextDialogRef } = useInboxDialogA11y(
    showContext && Boolean(selected), () => setShowContext(false),
  );

  const selectedUnread = selectedId ? unreadMarkers[selectedId] : undefined;
  useEffect(() => {
    if (!selectedUnread || timelineLoading || !selectedId) return;
    // Do not mark messages as read until the matching inbound message was actually loaded.
    const loaded = messages.some(m => m.direction === 'inbound' &&
      `connect-message:${m.messageId.split(':')[0]}:${m.messageId.split(':').slice(1).join(':').slice(0, 32)}` === selectedUnread.evidenceRef);
    if (!loaded) return;
    let active = true;
    void pushClient.markRead(selectedId, selectedUnread.eventId).then(() => {
      if (active) setUnreadMarkers(current => { const next = { ...current }; delete next[selectedId]; return next; });
    }).catch(() => {});
    return () => { active = false; };
  }, [pushClient, selectedId, selectedUnread?.eventId, messages, timelineLoading]);
  const draftKey = selected ? `${session.expectedOrganizationId}:${selected.conversationId}` : '';
  const expectedTimelineScope = selected ? inboxTimelineScope(session.expectedOrganizationId,session.context.user.uid,selected.conversationId) : '';
  const timelineReady = Boolean(expectedTimelineScope) && timelineScope.current === expectedTimelineScope;
  const selectedAttachment = attachment?.scope === draftKey ? attachment : null;
  const activeQuote=!textOnlyChannel&&quote?.scope===draftKey?quote.message:null;
  const displayedMessages=messages.filter(message=>(!galleryOnly||Boolean(message.attachment))&&(!historyQuery.trim()||inboxMessageLabel(message,currentLang).toLocaleLowerCase(currentLang).includes(historyQuery.trim().toLocaleLowerCase(currentLang))));
  const msgText={reply:currentLang==='pt-BR'?'Responder':currentLang==='es-ES'?'Responder':'Reply',copy:currentLang==='pt-BR'?'Copiar':currentLang==='es-ES'?'Copiar':'Copy',react:currentLang==='pt-BR'?'Reagir':currentLang==='es-ES'?'Reaccionar':'React',search:currentLang==='pt-BR'?'Buscar nesta conversa':currentLang==='es-ES'?'Buscar en conversación':'Search conversation',gallery:currentLang==='pt-BR'?'Mídias e arquivos':currentLang==='es-ES'?'Medios y archivos':'Media and files',cancel:currentLang==='pt-BR'?'Cancelar resposta':currentLang==='es-ES'?'Cancelar respuesta':'Cancel reply'};
  const chooseAttachment = (file: File) => {
    if(textOnlyChannel)return;
    const format=whatsappAttachmentSource(file.type,file.name);
    if(!format||!file.size){setError(mediaCopy.invalid);return;}
    if(file.size>format.maxBytes){setError(currentLang==='pt-BR'?`Arquivo acima do limite de ${format.maxBytes/1024/1024} MB.`:currentLang==='es-ES'?`El archivo supera ${format.maxBytes/1024/1024} MB.`:`File exceeds ${format.maxBytes/1024/1024} MB.`);return;}
    const mime=format.mime;
    setError('');
    invalidateSuggestion();
    setQuote(current=>current?.scope===draftKey?null:current);
    setAttachment({ scope: draftKey, file, mime, requestId: crypto.randomUUID() });
  };

  const replyText = draftKey ? drafts[draftKey] || '' : '';
  const ownThread=selected?.assignedTo?.type==='user'&&selected.assignedTo.ref===session.context.user.uid;
  const activeSuggestion = suggestion?.scopeKey === draftKey ? suggestion.text : '';

  const searchPool = query.trim().length >= 2
    ? [...conversations, ...remoteConversations.filter(remote =>
        !conversations.some(local => local.conversationId === remote.conversationId))]
    : conversations;

  const loadedQueue=conversations.filter(item=>(!authorizedQueues||authorizedQueues.includes(item.supportContext?.product??'general'))&&(queueFocus==='all'||(item.supportContext?.product??'general')===queueFocus));
  const loadedOpen=loadedQueue.filter(isOpenConversation);
  const loadedPending=loadedOpen.filter(item=>item.assignedTo?.type!=='user').length;
  const loadedDue=loadedOpen.filter(item=>followUpDue(item,followUpClock)).length;
  const loadedMine=loadedOpen.filter(item=>item.assignedTo?.type==='user'&&item.assignedTo.ref===session.context.user.uid).length;
  const loadedUnread=loadedQueue.filter(item=>Boolean(unreadMarkers[item.conversationId])).length;
  const visibleConversations = searchPool
    .filter((conversation) => {
      if(authorizedQueues&&!authorizedQueues.includes(conversation.supportContext?.product??'general'))return false;
      if(queueFocus!=='all'&&(conversation.supportContext?.product??'general')!==queueFocus)return false;
      if(ownershipFilter==='mine'&&(conversation.assignedTo?.type!=='user'||conversation.assignedTo.ref!==session.context.user.uid))return false;
      if(ownershipFilter==='unassigned'&&conversation.assignedTo?.type==='user')return false;
      if(followUpOnly&&!followUpDue(conversation,followUpClock))return false;
      if(salesFilter&&conversation.salesStage!==salesFilter)return false;
      if (filter === 'unread' && (!readStatusReady || !unreadMarkers[conversation.conversationId])) return false;
      if (filter === 'read' && (!readStatusReady || unreadMarkers[conversation.conversationId])) return false;
      if (filter === 'waiting_team' && conversation.status !== 'waiting_team') return false;
      if (filter === 'open' && !isOpenConversation(conversation)) return false;
      if (filter === 'resolved' && !['resolved', 'archived'].includes(conversation.status)) return false;
      const normalized = query.trim().toLocaleLowerCase(currentLang);
      if (!normalized) return true;
      if (normalized.replace(/\D/g,'').length >= 4 && /^[+\d\s().-]+$/.test(normalized) && conversation.contact?.phone?.replace(/\D/g,'').includes(normalized.replace(/\D/g,''))) return true;
      return [
        conversation.conversationId,
        conversation.contact?.displayName || '',
        conversation.contact?.phone || '',
        conversation.status,
        conversation.mode,
        conversation.assignedTo?.ref || '',
        conversation.supportContext ? supportDescription(conversation.supportContext, currentLang) : '',
      ].some((value) => value.toLocaleLowerCase(currentLang).includes(normalized));
    })
    .sort((a, b) => new Date(b.updatedAt).getTime() - new Date(a.updatedAt).getTime());

  const latestInbound = [...messages].reverse().find(message => message.direction === 'inbound');
  const timelineRef = useRef<HTMLDivElement>(null);
  const replyInputRef = useRef<HTMLTextAreaElement>(null);
  const timelinePosition = useRef<{ thread: string; first: string; last: string; height: number } | null>(null);
  const followTimeline = useRef(true);
  const [awayFromLatest,setAwayFromLatest]=useState(false);
  useEffect(()=>setAwayFromLatest(false),[selectedId]);
  // Safari keyboard changes visual viewport without necessarily resizing the layout viewport.
  useLayoutEffect(()=>{
    if(!selectedId)return;
    const viewport=window.visualViewport;
    const update=()=>{if(viewport&&Math.abs(viewport.scale-1)<.02)document.documentElement.style.setProperty('--connect-chat-viewport',Math.round(viewport.height)+'px');else document.documentElement.style.removeProperty('--connect-chat-viewport');};
    update();viewport?.addEventListener('resize',update);window.addEventListener('resize',update);
    const element=timelineRef.current;
    const observer=element&&typeof ResizeObserver!=='undefined'?new ResizeObserver(()=>{if(followTimeline.current)element.scrollTop=element.scrollHeight;}):null;
    if(element)observer?.observe(element);
    return()=>{viewport?.removeEventListener('resize',update);window.removeEventListener('resize',update);document.documentElement.style.removeProperty('--connect-chat-viewport');observer?.disconnect();};
  },[selectedId]);
  useLayoutEffect(() => {
    const element = timelineRef.current;
    const first = messages[0]?.messageId;
    const last = messages.at(-1)?.messageId;
    if (!selectedId) timelinePosition.current = null;
    if (!element || !first || !last) return;
    const previous = timelinePosition.current;
    if (!previous || previous.thread !== selectedId) {
      followTimeline.current = true;
      element.scrollTop = element.scrollHeight;
    } else if (previous.last === last && previous.first !== first) {
      element.scrollTop += element.scrollHeight - previous.height;
    } else if (followTimeline.current) {
      element.scrollTop = element.scrollHeight;
    }
    timelinePosition.current = { thread: selectedId, first, last, height: element.scrollHeight };
  }, [messages, selectedId]);

  const selectReplyTarget=(message:LiveInboxMessage)=>{
    if(textOnlyChannel)return;
    invalidateSuggestion();
    setQuote({scope:draftKey,message});
    setMessageMenu('');
  };
  const transcribeMessage=async(message:LiveInboxMessage):Promise<string>=>{
    if(!selected||!canManage||message.channel!=='whatsapp'||message.messageType!=='audio'||!message.attachment||!messages.some(item=>item.messageId===message.messageId))throw new Error('INBOX_AUDIO_UNAVAILABLE');
    const scope=audioScopeRef.current,key=scope+':'+message.messageId;
    const existing=audioResults[message.messageId]?.text;if(existing)return existing;
    const pending=audioTasks.current.get(key);if(pending)return pending;
    setAudioResults(current=>({...current,[message.messageId]:{busy:true}}));
    const task=(async()=>{
      try{
        const {blob}=await client.downloadAttachment(selected.conversationId,message.messageId,AbortSignal.timeout(30000));
        if(audioScopeRef.current!==scope)throw new Error('INBOX_AUDIO_SCOPE_CHANGED');
        const payload=await inboxAudioPayload(blob);
        if(audioScopeRef.current!==scope)throw new Error('INBOX_AUDIO_SCOPE_CHANGED');
        const text=(await nestAi.transcribeAudio(payload)).slice(0,12000);
        if(audioScopeRef.current!==scope)throw new Error('INBOX_AUDIO_SCOPE_CHANGED');
        setAudioResults(current=>({...current,[message.messageId]:{text}}));
        return text;
      }catch(e){
        if(audioScopeRef.current===scope)setAudioResults(current=>({...current,[message.messageId]:{error:e instanceof Error&&/^INBOX_AUDIO_[A-Z_]+$/.test(e.message)?e.message:'INBOX_AUDIO_TRANSCRIPTION_FAILED'}}));
        throw e;
      }
    })();
    audioTasks.current.set(key,task);
    try{return await task;}finally{if(audioTasks.current.get(key)===task)audioTasks.current.delete(key);}
  };
  const suggestReply = async (target:LiveInboxMessage|null=activeQuote, fromMenu=false, style:InboxReplyStyle='standard', revisionDraft?:string) => {
    if (!selected || (!fromMenu&&aiSuggesting) || messages.length === 0 || !isOpenConversation(selected) || !humanReplyReady || !canManage || replySending || selectedAttachment || recordingScope===draftKey) return;
    if(!timelineReady||target&&!messages.some(message=>message.messageId===target.messageId)){
      setSuggestionError({scopeKey:draftKey,style,revisionDraft,code:'INBOX_SUGGESTION_CONTEXT_UNAVAILABLE'});
      return;
    }
    if(style==='followup'&&(!ownThread||!selected.followUpAt))return;
    if(fromMenu&&target)selectReplyTarget(target);
    const sequence=++suggestionSequence.current;
    const focus=target??latestInbound;
    if (focus && isIncompleteWhatsAppMessage(focus) && !revisionDraft && style!=='followup') {
      setAiSuggesting(false);
      setSuggestionError(null);
      setSuggestion({ scopeKey: draftKey, text: supportResendReply(selected.supportContext?.product, currentLang) });
      setNotice(t.suggested);
      return;
    }
    setAiSuggesting(true);
    if(!revisionDraft)setSuggestion(null);
    setSuggestionError(null);
    setError('');
    setNotice('');
    const requestedScope = draftKey;
    const isCurrentSuggestion=()=>currentClientRef.current===client&&selectedScopeRef.current===requestedScope&&timelineScope.current===expectedTimelineScope&&sequence===suggestionSequence.current;
    try {
      const transcripts:Record<string,string>={};
      for(const [id,value] of Object.entries(audioResults) as [string,{text?:string;error?:string;busy?:boolean}][])if(value.text&&messages.some(m=>m.messageId===id))transcripts[id]=value.text;
      if(focus?.messageType==='audio'&&focus.attachment&&!transcripts[focus.messageId]&&style!=='polish')transcripts[focus.messageId]=await transcribeMessage(focus);
      if(!isCurrentSuggestion())return;
      let approvedKnowledge:{question:string;answer:string}[]=[];
      try { const entries=await withInboxAiDeadline<Awaited<ReturnType<LiveInboxClient['listKnowledge']>>>(client.listKnowledge(selected.conversationId),2500,'INBOX_KNOWLEDGE_TIMEOUT'); approvedKnowledge=relevantInboxKnowledge(entries,focus?(transcripts[focus.messageId]||focus.body||''):'').map(({question,answer})=>({question,answer})); } catch { /* Knowledge is optional; do not block ordinary replies. */ }
      if(!isCurrentSuggestion())return;
      if(selected.supportContext?.product==='lumevia'&&currentLang==='pt-BR'){
        const catalog=await readLumeviaGuideCatalog();
        if(!isCurrentSuggestion())return;
        const refs=lumeviaGuideReferences(catalog,focus?(transcripts[focus.messageId]||focus.body||''):'');
        approvedKnowledge=[...refs,...approvedKnowledge].slice(0,4);
      }
      const text = await withInboxAiDeadline(nestAi.suggestReply({
        approvedKnowledge,
        transcripts,
        conversationId: selected.conversationId,
        messages,
        currentDraft: revisionDraft ?? replyText,
        style,
        ...(target?{replyToMessageId:target.messageId}:{}),
        teamName: supportTeamName(selected.supportContext?.product, currentLang),
        product:selected.supportContext?.product,
      }),95000,'NESTAI_REPLY_TIMEOUT');
      if (isCurrentSuggestion()) {
        setSuggestion({ scopeKey: requestedScope, text,knowledgeQuestions:approvedKnowledge.map(item=>item.question) });
        setNotice(t.suggested);
      }
    } catch (e) {
      if (isCurrentSuggestion()) {
        setSuggestionError({scopeKey:requestedScope,style,revisionDraft,code:e instanceof Error && /^[A-Z0-9_]{1,100}$/.test(e.message) ? e.message : 'NESTAI_REPLY_SUGGESTION_FAILED'});
      }
    } finally {
      if(sequence===suggestionSequence.current)setAiSuggesting(false);
    }
  };

  const openAssignment=(target:LiveInboxConversation,kind:'claim'|'classify_product'|'transfer_queue'='claim')=>{setProductChoice(target.supportContext?.product??'');setAssignmentError('');setAssignmentDialog({scope:session.expectedOrganizationId+':'+target.conversationId,target,kind});};
  const saveAssignment=async()=>{if(!assignmentDialog||assignmentBusy||!canManage)return;const {target,kind}=assignmentDialog;if(kind==='classify_product'&&!productChoice)return;setAssignmentBusy(true);setAssignmentError('');try{const result=await client.manageThread({conversationId:target.conversationId,action:kind,product:productChoice||undefined,expectedVersion:target.sourceEventCount,requestId:crypto.randomUUID(),evidenceRef:target.lastEvidenceRef});if(currentClientRef.current!==client)return;const update=(item:LiveInboxConversation)=>item.conversationId===result.thread.conversationId?{...item,...result.thread,assignedTo:result.thread.assignedTo,supportContext:result.thread.supportContext,detectedSupportContext:result.thread.detectedSupportContext,supportProductManuallySelected:result.thread.supportProductManuallySelected,salesStage:result.thread.salesStage,salesStageUpdatedAt:result.thread.salesStageUpdatedAt,contact:item.contact??result.thread.contact}:item;const remainsVisible=!authorizedQueues||authorizedQueues.includes(result.thread.supportContext?.product??'general');setConversations(items=>items.map(update).filter(item=>remainsVisible||item.conversationId!==target.conversationId));setRemoteConversations(items=>items.map(update).filter(item=>remainsVisible||item.conversationId!==target.conversationId));setOpenedRemote(item=>item&&(!remainsVisible&&item.conversationId===target.conversationId)?null:item?update(item):item);setAssignmentDialog(null);setKnowledgeOpen(null);if(kind==='transfer_queue'&&selectedScopeRef.current===assignmentDialog.scope)setSelectedId('');invalidateSuggestion();setNotice(currentLang==='pt-BR'?'Atendimento atualizado.':currentLang==='es-ES'?'Atención actualizada.':'Conversation updated.');}catch(e){if(currentClientRef.current===client){setAssignmentError(currentLang==='pt-BR'?'Não foi possível concluir. O atendimento pode ter mudado; feche e atualize a conversa antes de tentar novamente.':currentLang==='es-ES'?'No se pudo concluir. Actualiza la conversación antes de reintentar.':'Could not complete. Refresh the conversation before retrying.');}}finally{if(currentClientRef.current===client)setAssignmentBusy(false);}};
  const sendReply = async () => {
    if (!selected || !isOpenConversation(selected) || !humanReplyReady || (!selectedAttachment && !replyText.trim()) || replySending) return;
    if(!ownThread){openAssignment(selected);return;}
    const submittedConversationId = selected.conversationId;
    const submittedOrgId = session.expectedOrganizationId;
    const attempt = selectedAttachment ? null : prepareInboxReplyAttempt(
      pendingReplyRef.current,
      draftKey,
      replyText,
      () => globalThis.crypto?.randomUUID?.() || `reply-${Date.now()}-${Math.random().toString(36).slice(2)}`,
      activeQuote?.messageId,
    );
    pendingReplyRef.current = attempt;
    invalidateSuggestion();
    setReplySending(true);
    setError('');
    setNotice('');
    try {
      const result = selectedAttachment
        ? await client.sendAttachment(submittedConversationId, selectedAttachment.requestId, selectedAttachment.file, selectedAttachment.mime)
        : await client.sendReply({ conversationId: submittedConversationId, requestId: attempt!.requestId, text: attempt!.text,replyToMessageId:attempt!.replyToMessageId });
      if (selectedAttachment) setAttachment(current => current === selectedAttachment ? null : current);
      // A successful provider request is different from refreshing the timeline.
      pendingReplyRef.current = null;
      setQuote(current=>current?.scope===draftKey?null:current);
      setSuggestion((current) => current?.scopeKey === draftKey ? null : current);
      if (attempt) setDrafts((current) => current[draftKey]?.trim() === attempt.text ? { ...current, [draftKey]: '' } : current);
      if (selectedScopeRef.current === draftKey) {
        setNotice(result.kind === 'duplicate' ? t.alreadySent : t.sent);
      }
      try {
        const [timeline, nextConversations] = await Promise.all([
          client.listMessagesPage(submittedConversationId),
          client.listConversations(),
        ]);
        if (selectedScopeRef.current.startsWith(`${submittedOrgId}:`)) setConversations(nextConversations);
        if (selectedScopeRef.current === draftKey) {
          timelineSequenceRef.current += 1;
          setMessages(timeline.messages);
          setOlderCursor(timeline.olderCursor);
          setTimelineError('');
        }
      } catch {
        if (selectedScopeRef.current === draftKey) setTimelineError(t.refreshFailed);
      }
    } catch (e) {
      // Preserve requestId after uncertain network outcomes; backend idempotency
      // can reconcile a retry without sending the same text a second time.
      if (selectedScopeRef.current === draftKey) {
        const code=e instanceof Error?e.message:'HUMAN_REPLY_UNAVAILABLE';
        setError(currentLang==='pt-BR'&&/^(WHATSAPP_VIDEO_|WHATSAPP_MEDIA_)/.test(code)?({WHATSAPP_MEDIA_PROCESSING_BUSY:'Outro arquivo está sendo preparado. Tente novamente.',WHATSAPP_MEDIA_FORMAT_UNSUPPORTED:'Não foi possível ler este formato de arquivo.',WHATSAPP_MEDIA_TOO_LARGE:'O arquivo ultrapassa o limite permitido.',WHATSAPP_MEDIA_DURATION_LIMIT:'O áudio é longo demais para converter automaticamente.',WHATSAPP_MEDIA_COMPRESSION_LIMIT:'Não foi possível reduzir o arquivo sem comprometer seu conteúdo.',WHATSAPP_MEDIA_PROCESSING_FAILED:'Não foi possível preparar o arquivo. O anexo foi mantido.',WHATSAPP_VIDEO_PROCESSING_BUSY:'Outro vídeo está sendo preparado. Tente novamente.',WHATSAPP_VIDEO_INVALID:'Não foi possível ler este vídeo. Exporte uma cópia em MP4 ou MOV.',WHATSAPP_VIDEO_SOURCE_TOO_LARGE:'O vídeo excede 25 MB.',WHATSAPP_VIDEO_DURATION_LIMIT:'Este vídeo precisa de uma versão mais curta para conversão automática (até 3 minutos).',WHATSAPP_VIDEO_COMPRESSION_LIMIT:'Não foi possível reduzir o vídeo ao limite do WhatsApp sem truncar o conteúdo.',WHATSAPP_VIDEO_PROCESSING_FAILED:'Não foi possível preparar o vídeo. O anexo foi mantido; tente novamente.'} as Record<string,string>)[code]??code:code);
      }
    } finally {
      setReplySending(false);
    }
  };
  const reactToMessage=async(message:LiveInboxMessage,emoji:string)=>{
    if(!selected||!canManage||!humanReplyReady||!isOpenConversation(selected)||reactionBusy||replySending)return;
    if(!ownThread){closeActionMenu();openAssignment(selected);return;}
    const scope=draftKey,key=JSON.stringify([scope,message.messageId,emoji]);
    if(reactionAttempt.current?.key!==key)reactionAttempt.current={key,requestId:crypto.randomUUID()};
    setReactionBusy(true);setError('');
    try{
      await client.sendReply({conversationId:selected.conversationId,requestId:reactionAttempt.current.requestId,replyToMessageId:message.messageId,reaction:emoji});
      reactionAttempt.current=null;
      if(selectedScopeRef.current===scope){setMessageMenu('');setTimelineReload(x=>x+1);}
    }catch(e){if(selectedScopeRef.current===scope)setError(e instanceof Error?e.message:'WHATSAPP_REACTION_UNAVAILABLE');}
    finally{setReactionBusy(false);}
  };
  const currentClientRef=useRef(client);
  currentClientRef.current=client;
  const runThreadAction = async (action: InboxThreadAction, target:LiveInboxConversation|null=selected) => {
    if (!target || target.organizationId!==session.expectedOrganizationId || !canManage || threadActing || replySending || !availableInboxThreadActions(target.status).includes(action)) return;
    if(action==='assign'){openAssignment(target);return;}
    if(action==='archive'&&!window.confirm(currentLang==='pt-BR'?'Arquivar definitivamente este atendimento no Connect? O histórico permanece, mas este atendimento não poderá ser reaberto. Nada será apagado no WhatsApp do cliente.':currentLang==='es-ES'?'¿Archivar definitivamente esta atención en Connect? Se conserva el historial, pero no se puede reabrir. No se elimina nada del WhatsApp del cliente.':'Permanently archive this Connect thread? History remains, but this thread cannot be reopened. Nothing is deleted from the customer’s WhatsApp.'))return;
    const scopeKey = `${session.expectedOrganizationId}:${target.conversationId}`;
    const attempt = prepareInboxThreadActionAttempt(
      pendingThreadActionRef.current,
      scopeKey,
      action,
      '',
      () => globalThis.crypto?.randomUUID?.() || `thread-${Date.now()}-${Math.random().toString(36).slice(2)}`,
    );
    pendingThreadActionRef.current = attempt;
    setThreadActing(true);
    setNotice('');
    setError('');
    try {
      const result = await client.manageThread({
        conversationId: target.conversationId,
        action,
        requestId: attempt.requestId,
        evidenceRef: target.lastEvidenceRef,

      });
      if(currentClientRef.current!==client)return;
      pendingThreadActionRef.current = null;
      const update=(item:LiveInboxConversation)=>item.conversationId===result.thread.conversationId?{...item,...result.thread,followUpAt:result.thread.followUpAt,contact:item.contact??result.thread.contact}:item;
      setConversations(current=>current.map(update));
      setRemoteConversations(current=>current.map(update));
      setOpenedRemote(current=>current?update(current):current);
      setNotice(result.outcome === 'duplicate' ? t.threadDuplicate : t.threadUpdated);
      try {
        const updated = await client.listConversations();
        if (currentClientRef.current===client) setConversations(updated);
      } catch {
        if (currentClientRef.current===client) setError(t.threadRefreshFailed);
      }
    } catch (e) {
      // Retry the same requestId after a transient failure; the event store is idempotent.
      if (currentClientRef.current===client) {
        setError(e instanceof Error ? e.message : 'INBOX_COMMAND_FAILED');
      }
    } finally {
      if(currentClientRef.current===client)setThreadActing(false);
    }
  };

  const transferConversation = async () => {
    if (!selected || !canManage || !isOpenConversation(selected) ||
        threadActing || replySending || !operatorChoice ||
        !operators.some(operator => operator.uid === operatorChoice)) return;
    const scope = draftKey;
    let attempt = pendingHandoffRef.current;
    if (!attempt || attempt.scope !== scope || attempt.uid !== operatorChoice) {
      attempt = {
        scope, uid: operatorChoice,
        requestId: globalThis.crypto?.randomUUID?.() || `handoff-${Date.now()}-${Math.random().toString(36).slice(2)}`,
      };
      pendingHandoffRef.current = attempt;
    }
    setThreadActing(true);
    setError('');
    setNotice('');
    try {
      const result = await client.manageThread({
        conversationId: selected.conversationId,
        action: 'handoff',
        requestId: attempt.requestId,
        evidenceRef: selected.lastEvidenceRef,
        assigneeRef: attempt.uid,
      });
      pendingHandoffRef.current = null;
      if (selectedScopeRef.current !== scope) return;
      setConversations(current => current.map(item =>
        item.conversationId === result.thread.conversationId ? result.thread : item));
      setOpenedRemote(current => current?.conversationId === result.thread.conversationId ? result.thread : current);
      setNotice(result.outcome === 'duplicate' ? t.threadDuplicate : t.threadUpdated);
    } catch (e) {
      if (selectedScopeRef.current === scope) {
        setError(e instanceof Error ? e.message : 'INBOX_TRANSFER_UNAVAILABLE');
      }
    } finally {
      setThreadActing(false);
    }
  };

  const actionLabel: Record<InboxThreadAction, string> = {
    assign: t.claim,
    wait_for_person: t.waiting,
    resolve: t.resolve,
    reopen: t.reopen,
    archive: t.archive,
  };

  const saveInternalNote = async () => {
    if (!selected || !canManage || !internalNotesEnabled || noteSending || !noteDraft.trim()) return;
    const scope = draftKey, body = noteDraft.trim();
    let attempt = pendingNoteAttemptRef.current;
    if (!attempt || attempt.scope !== scope || attempt.text !== body) {
      attempt = {
        scope, text: body,
        id: globalThis.crypto?.randomUUID?.() || `note-${Date.now()}-${Math.random().toString(36).slice(2)}`,
      };
      pendingNoteAttemptRef.current = attempt;
    }
    setNoteSending(true);
    setNoteError('');
    try {
      const result = await client.addInternalNote({
        conversationId: selected.conversationId, requestId: attempt.id, body,
      });
      if (selectedScopeRef.current !== scope) return;
      pendingNoteAttemptRef.current = null;
      setNoteDraft('');
      setInternalNotes(current =>
        current.some(item => item.noteId === result.note.noteId) ? current : [result.note, ...current]);
      setNotice(result.outcome === 'duplicate' ? t.noteDuplicate : t.noteSaved);
    } catch (error) {
      if (selectedScopeRef.current === scope) {
        setNoteError(error instanceof Error ? error.message : 'INBOX_NOTE_WRITE_UNAVAILABLE');
      }
    } finally {
      setNoteSending(false);
    }
  };

  const secondaryFilter = filter === 'waiting_team' ? ui.pending : filter === 'open' ? t.open : filter === 'read' ? ui.read : filter === 'resolved' ? t.resolved : null;
  const headerAction = selected?.status === 'resolved' ? 'reopen' : selected?.assignedTo ? 'resolve' : 'assign';
  const HeaderActionIcon = headerAction === 'reopen' ? RotateCcw : headerAction === 'assign' ? UserPlus : CheckCircle2;
  const contextTabs = [
    { id: 'summary', label: ui.summary, icon: UserRound, enabled: true },
    { id: 'notes', label: ui.notes, icon: NotebookPen, enabled: internalNotesEnabled },
    { id: 'actions', label: ui.actions, icon: SlidersHorizontal, enabled: canManage && selected?.status !== 'archived' },
  ] as const;
  const activeContext = contextTabs.some(tab => tab.id === contextView && tab.enabled) ? contextView : 'summary';
  const contextPanel = selected ? (
    <div className="flex h-full min-h-0 flex-col">
      <div className="shrink-0 border-b connect-divider px-4 pt-4">
        <div className="flex items-center justify-between gap-3">
          <h2 className="text-sm font-semibold text-[#F4F3FA]">{t.context}</h2>
          <button
            type="button"
            onClick={() => setShowContext(false)}
            className="connect-focus grid h-9 w-9 place-items-center rounded-lg text-[#9895AA] hover:bg-white/[0.04] hover:text-white"
            aria-label={t.close}
          >
            <X size={16} />
          </button>
        </div>
        <div className="mt-3 flex gap-2" role="group" aria-label={t.context}>
          {contextTabs.filter(tab => tab.enabled).map(({ id, label, icon: Icon }) => (
            <button
              key={id}
              type="button"
              onClick={() => setContextView(id)}
              aria-pressed={activeContext === id}
              className={`connect-focus flex min-h-10 min-w-0 flex-1 items-center justify-center gap-1.5 border-b-2 px-1 text-xs font-medium ${activeContext === id ? 'border-[#B49AFF] text-[#D8CCFA]' : 'border-transparent text-[#A1B1C2] hover:text-white'}`}
            >
              <Icon size={13} aria-hidden="true" /> {label}
            </button>
          ))}
        </div>
      </div>

      <div className="min-h-0 flex-1 overflow-y-auto px-4 py-4">
        {activeContext === 'summary' && <>
          <div className="flex items-center gap-3">
            <span className="grid h-10 w-10 shrink-0 place-items-center rounded-xl border border-[#B49AFF]/18 bg-[#302447] text-[#B49AFF]">
              <UserRound size={17} />
            </span>
            <div className="min-w-0">
              <div className="truncate text-sm font-semibold text-[#EAF1F6]">{contactTitle(selected, t.unidentified)}</div>
              <div className="mt-1 text-[11px] text-[#8096AA]">{selected.contact?.displayName ? t.profileLabel : session.context.activeOrganization.name}</div>
            </div>
          </div>

          {selected.contact?.phone && <div className="mt-3 flex flex-wrap items-center gap-2 text-xs text-[#D8CCFA]">
            <span className="select-text font-medium">{selected.contact.phone}</span>
            <button type="button" className="connect-focus min-h-9 rounded border border-[#51456A] px-2" onClick={() => void navigator.clipboard.writeText(selected.contact!.phone!).then(()=>setNotice(currentLang==='pt-BR'?'Número copiado.':currentLang==='es-ES'?'Número copiado.':'Number copied.')).catch(()=>setError(currentLang==='pt-BR'?'Não foi possível copiar.':currentLang==='es-ES'?'No se pudo copiar.':'Could not copy.'))}>{currentLang==='pt-BR'?'Copiar número':currentLang==='es-ES'?'Copiar número':'Copy number'}</button>
          </div>}
          {messages[0]?.channel==='whatsapp'&&<div className="mt-3 rounded-lg border border-current/15 p-3 text-xs leading-relaxed"><p className="opacity-80">{currentLang==='pt-BR'?'A API oficial não disponibiliza a foto de perfil do cliente. Você pode consultá-la no WhatsApp, conforme a privacidade do contato.':currentLang==='es-ES'?'La API oficial no ofrece la foto de perfil del contacto. Puedes consultarla en WhatsApp según su privacidad.':'The official API does not provide the contact’s profile picture. You may view it in WhatsApp depending on their privacy settings.'}</p>{inboxWhatsAppContactLink(selected.contact?.phone)&&<a href={inboxWhatsAppContactLink(selected.contact?.phone)!} target="_blank" rel="noopener noreferrer" className="connect-focus mt-2 inline-flex min-h-10 items-center gap-2 rounded-lg border border-current/20 px-3 font-semibold"><MessageSquareText size={15}/>{currentLang==='pt-BR'?'Abrir no WhatsApp':currentLang==='es-ES'?'Abrir en WhatsApp':'Open in WhatsApp'}</a>}</div>}
          {selected.supportContext && <p className="mt-4 rounded-xl border border-[#B49AFF]/20 bg-[#302447] p-3 text-xs leading-relaxed text-[#A8DEEA]">{supportDescription(selected.supportContext, currentLang)}</p>}
          <dl className="mt-5 divide-y divide-[#302E40] border-y border-[#302E40] text-[11px]">
            <div className="flex items-center justify-between gap-3 py-2.5">
              <dt className="text-[#9895AA]">{t.organization}</dt>
              <dd className="max-w-[180px] truncate text-right font-medium text-[#C7D2DC]">{session.context.activeOrganization.name}</dd>
            </div>
            <div className="flex items-center justify-between gap-3 py-2.5">
              <dt className="text-[#9895AA]">{t.channel}</dt>
              <dd className="font-medium text-[#C7D2DC]">{messages[0]?.channel || '—'}</dd>
            </div>
            <div className="flex items-center justify-between gap-3 py-2.5">
              <dt className="text-[#9895AA]">{t.responsible}</dt>
              <dd className="max-w-[180px] truncate text-right font-medium text-[#C7D2DC]">{!selected.assignedTo ? t.unassigned : selected.assignedTo.ref === session.context.user.uid ? session.context.user.name : selected.assignedTo.type === 'team' ? t.teamAssigned : t.anotherAgent}</dd>
            </div>
            <div className="flex items-center justify-between gap-3 py-2.5">
              <dt className="text-[#9895AA]">{t.state}</dt>
              <dd className="font-medium text-[#C7D2DC]">{t.status[selected.status]}</dd>
            </div>
            <div className="flex items-center justify-between gap-3 py-2.5">
              <dt className="text-[#9895AA]">{t.mode}</dt>
              <dd className="font-medium text-[#C7D2DC]">{t.modes[selected.mode]}</dd>
            </div>
          </dl>

          <div className="mt-5">
            <div className="text-[9px] font-semibold uppercase tracking-[.13em] text-[#6A7E93]">{t.next}</div>
            <p className="mt-2 text-xs leading-5 text-[#A7B5C3]">{nextStep(selected.status, t)}</p>
          </div>

        </>}

        {activeContext === 'actions' && canManage && isOpenConversation(selected) && (
          <section aria-label={t.handoff}>
            <h3 className="text-xs font-semibold text-[#EAF1F6]">{t.handoff}</h3>
            {directoryLoading ? (
              <p className="mt-3 text-xs text-[#91A9BE]">{t.transferring}</p>
            ) : directoryError ? (
              <p role="status" className="mt-3 text-xs text-[#E7B891]">{t.directoryUnavailable}</p>
            ) : operators.length === 0 ? (
              <p className="mt-3 text-xs text-[#8CA0B5]">{t.noOperators}</p>
            ) : (
              <div className="mt-3 space-y-2">
                {supervisorAllowed&&<InboxRoutingRecommendationPanel key={selected.organizationId+':'+selected.conversationId+':'+selected.sourceEventCount} client={client} conversationId={selected.conversationId} lang={currentLang} operators={operators} disabled={threadActing||replySending} onChoose={uid=>{setOperatorChoice(uid);pendingHandoffRef.current=null;}}/>}
                <select
                  aria-label={t.chooseOperator}
                  value={operatorChoice}
                  onChange={event => {
                    setOperatorChoice(event.target.value);
                    pendingHandoffRef.current = null;
                  }}
                  className="connect-focus min-h-11 w-full rounded-lg border border-[#344A5E] bg-[#101C29] px-3 text-base text-[#E9F1F8] md:text-sm"
                >
                  <option value="">{t.chooseOperator}</option>
                  {operators.filter(operator => operator.uid !== session.context.user.uid)
                    .map(operator => <option key={operator.uid} value={operator.uid}>{operator.displayName}</option>)}
                </select>
                <button
                  type="button"
                  onClick={() => void transferConversation()}
                  disabled={!operatorChoice || threadActing || replySending ||
                    operatorChoice === selected.assignedTo?.ref}
                  className="connect-focus min-h-11 w-full rounded-lg border border-[#345365] bg-[#153440] px-3 text-xs font-semibold text-[#C9EDF4] disabled:opacity-40"
                >
                  {threadActing ? t.transferring : t.transfer}
                </button>
              </div>
            )}
          </section>
        )}

        {activeContext === 'notes' && internalNotesEnabled && (
          <section aria-label={t.noteTitle}>
            <h3 className="text-xs font-semibold text-[#EAF1F6]">{t.noteTitle}</h3>
            <p className="mt-1.5 text-[11px] leading-5 text-[#94A7BB]">{t.noteDesc}</p>
            {notesLoading && <Loader2 size={15} className="mt-3 animate-spin text-[#7EABC4]" aria-label={t.loadingMore} />}
            {noteError && <p className="mt-3 break-words text-xs text-[#FFB7C0]" role="alert">{noteError}</p>}
            <div className="mt-3 max-h-[210px] space-y-2 overflow-y-auto">
              {internalNotes.map(note => (
                <article key={note.noteId} className="rounded-lg border border-[#2C3D4F] bg-[#0D1825] p-3">
                  <p className="whitespace-pre-wrap break-words text-xs leading-5 text-[#D9E5EF]">{note.body}</p>
                  <time className="mt-2 block text-[11px] text-[#8095A9]" dateTime={note.recordedAt}>
                    {new Date(note.recordedAt).toLocaleString(currentLang, { dateStyle: 'short', timeStyle: 'short' })}
                  </time>
                </article>
              ))}
            </div>
            {canManage && (
              <div className="mt-3 space-y-2">
                <textarea
                  aria-label={t.notePlaceholder}
                  value={noteDraft}
                  onChange={(event) => {
                    const next = event.target.value.slice(0, 2000);
                    if (pendingNoteAttemptRef.current?.text !== next.trim()) pendingNoteAttemptRef.current = null;
                    setNoteDraft(next);
                  }}
                  rows={3}
                  placeholder={t.notePlaceholder}
                  className="connect-focus min-h-[86px] w-full resize-y rounded-lg border border-[#344A5E] bg-[#101C29] p-3 text-base leading-6 text-[#E9F1F8] outline-none placeholder:text-[#71879C] md:text-sm"
                />
                <button
                  type="button"
                  onClick={() => void saveInternalNote()}
                  disabled={!noteDraft.trim() || noteSending}
                  className="connect-focus min-h-11 w-full rounded-lg border border-[#51456A] bg-[#302447] px-3 text-xs font-semibold text-[#C8F2FA] disabled:opacity-40"
                >
                  {noteSending ? t.noteSaving : t.noteSave}
                </button>
              </div>
            )}
          </section>
        )}

        {activeContext === 'actions' && canManage && selected.status !== 'archived' && (
          <section className={isOpenConversation(selected) ? 'mt-5 border-t connect-divider pt-5' : ''} aria-label={t.actionsTitle}>
            <h3 className="text-xs font-semibold text-[#E8EFF5]">{t.actionsTitle}</h3>
            <p className="mt-1.5 text-[12px] leading-5 text-[#8DA1B5]">{t.actionsHint}</p>
            <div className="mt-3 grid grid-cols-2 gap-2">
              {availableInboxThreadActions(selected.status).map((action) => (
                <button
                  key={action}
                  type="button"
                  onClick={() => void runThreadAction(action)}
                  disabled={threadActing || replySending || (action === 'assign' && selected.assignedTo?.ref === session.context.user.uid)}
                  className={`connect-focus min-h-11 rounded-lg border px-3 text-xs font-semibold transition disabled:cursor-not-allowed disabled:opacity-40 ${action === 'resolve'
                    ? 'border-[#B49AFF]/25 bg-[#302447]/60 text-[#BBF2F9] hover:bg-[#302447]'
                    : 'border-[#373346] bg-[#191923] text-[#C4D2DF] hover:border-[#395369] hover:bg-[#222230]'}`}
                >
                  {threadActing ? t.actionProgress : actionLabel[action]}
                </button>
              ))}
            </div>
          </section>
        )}

        {activeContext === 'summary' && onNavigate && session.context.appAccess.some((item) => item.access) && (
          <button
            type="button"
            onClick={() => onNavigate('assist')}
            className="connect-focus mt-5 flex w-full items-center gap-3 rounded-[10px] border border-[#51456A] bg-[#302447]/40 p-3 text-left transition hover:bg-[#302447]/65"
          >
            <span className="grid h-8 w-8 shrink-0 place-items-center rounded-lg bg-[#B49AFF]/10 text-[#B49AFF]">
              <ShieldCheck size={15} />
            </span>
            <span className="min-w-0 flex-1">
              <span className="block text-[11px] font-semibold text-[#DDF8FC]">{t.assist}</span>
              <span className="mt-1 block text-[10px] leading-4 text-[#7F9AA5]">{t.assistDesc}</span>
            </span>
            <ChevronRight size={14} className="shrink-0 text-[#7DBECA]" />
          </button>
        )}


      </div>
    </div>
  ) : null;

  return (
    <div data-chat-open={Boolean(selected&&contentReady)} className="connect-live-inbox mx-auto flex min-h-0 w-full max-w-[1600px] flex-1 flex-col gap-2 overflow-hidden md:gap-4 lg:flex-1">
      <header className={`${selected ? 'hidden md:flex' : 'flex'} shrink-0 items-center justify-between gap-2 px-1 pt-1`}>
        <div>
          <h1 className="connect-page-title">{t.conversations}</h1>
          <p className="connect-inbox-subtitle">{currentLang==='pt-BR'?'Conversas que precisam da sua atenção.':currentLang==='es-ES'?'Conversaciones que necesitan tu atención.':'Conversations that need your attention.'}</p>
        </div>
        <div className="connect-inbox-header-actions flex shrink-0 items-center gap-2"><button type="button" aria-haspopup="dialog" aria-expanded={queueToolsOpen} onClick={()=>setQueueToolsOpen(true)} className="connect-inbox-manage connect-focus flex min-h-10 items-center gap-1.5 rounded-lg border border-[#51456A] bg-[#191923] px-2.5 text-xs font-semibold text-[#DCD0FF]"><SlidersHorizontal size={15}/>{currentLang==='pt-BR'?'Gestão':currentLang==='es-ES'?'Gestión':'Manage'}</button>
          <button
            type="button"
            onClick={() => void load()}
            disabled={loading}
            className="connect-inbox-refresh connect-focus grid h-9 w-9 place-items-center rounded-[9px] border border-[#373346] bg-[#191923] text-[#8194A8] hover:text-white disabled:opacity-40"
            aria-label={t.refresh}
          >
            {loading ? <Loader2 size={14} className="animate-spin" /> : <RefreshCw size={14} />}
          </button>
        </div>
      </header>


      {error && (
        <div role="alert" className="flex items-start gap-2 rounded-xl border border-[#FF9AA7]/20 bg-[#FF9AA7]/[0.06] px-4 py-3 text-xs text-[#FFD0D5]">
          <CircleAlert size={15} className="mt-0.5 shrink-0" />
          <span>{/^(IDENTITY_REQUIRED|AUTH_REQUIRED|SESSION_EXPIRED)$/.test(error) ? (currentLang==='pt-BR'?'Sua sessão precisa ser confirmada. Atualize a página se o problema persistir.':currentLang==='es-ES'?'Tu sesión debe confirmarse. Actualiza la página si el problema continúa.':'Your session needs confirmation. Refresh the page if the issue persists.') : error}</span>
        </div>
      )}
      {notice && (
        <div role="status" aria-live="polite" className="flex items-center gap-2 rounded-xl border border-[#7CDEB3]/20 bg-[#7CDEB3]/[0.06] px-4 py-3 text-xs text-[#B9F0D6]">
          <CheckCircle2 size={15} /> {notice}
        </div>
      )}

      {!loading && !contentReady ? (
        <section className="connect-surface grid min-h-[460px] place-items-center rounded-[14px] px-6 py-12 text-center">
          <div className="max-w-lg">
            <LockKeyhole size={27} className="mx-auto text-[#75899E]" />
            <h2 className="mt-4 text-base font-semibold text-[#E8EFF5]">{t.unavailableTitle}</h2>
            <p className="mt-2 text-xs leading-5 text-[#9895AA]">{t.unavailableDesc}</p>
            {onNavigate && (
              <button
                type="button"
                onClick={() => onNavigate('audit')}
                className="connect-focus mt-5 inline-flex min-h-10 items-center gap-2 rounded-[9px] border border-[#373346] bg-[#191923] px-4 text-xs font-semibold text-[#C6D4DF] hover:bg-[#162231]"
              >
                {t.governance} <ChevronRight size={13} />
              </button>
            )}
          </div>
        </section>
      ) : (
        <section className={`connect-inbox-workspace grid min-h-0 w-full min-w-0 flex-1 grid-cols-[minmax(0,1fr)] grid-rows-[minmax(0,1fr)] overflow-hidden rounded-2xl border border-[#293748] bg-[#191923] shadow-[0_16px_44px_#05090E55] md:grid-cols-[minmax(248px,30%)_minmax(0,1fr)]`}>
          <aside className={`${selected ? 'hidden md:flex' : 'flex'} min-h-0 min-w-0 w-full overflow-hidden flex-col md:border-r connect-divider`}>
            <div className="connect-inbox-controls shrink-0 border-b connect-divider px-3 py-2">
              <div className="flex min-w-0 items-center justify-between gap-2 text-xs">
                <button type="button" aria-haspopup="dialog" onClick={()=>setQueueToolsOpen(true)} className="connect-focus flex min-h-9 min-w-0 items-center gap-1 rounded-md px-1 font-semibold text-[#C4EAF0]"><span className="truncate">{queueFocus==='all'?(currentLang==='pt-BR'?'Todas as filas':currentLang==='es-ES'?'Todas las colas':'All queues'):queueFocus==='general'?(currentLang==='pt-BR'?'Fila geral':currentLang==='es-ES'?'Cola general':'General queue'):SUPPORT_PRODUCTS[queueFocus as keyof typeof SUPPORT_PRODUCTS]??queueFocus}</span><ChevronRight size={13} className="shrink-0"/></button>
                <button type="button" onClick={()=>{setFilter('open');setFollowUpOnly(false);setSalesFilter('');}} className="connect-focus min-h-9 shrink-0 rounded-md px-1 font-medium text-[#DCD0FF]">{loadedOpen.length} {currentLang==='pt-BR'?'abertas':currentLang==='es-ES'?'abiertas':'open'}</button>
                {loadedDue>0&&<button type="button" aria-pressed={followUpOnly} onClick={()=>{setFollowUpOnly(x=>!x);setFilter('all');setSalesFilter('');setOwnershipFilter('all');}} className="connect-focus min-h-9 shrink-0 rounded-md px-1 text-[#F3D799]">{loadedDue} {currentLang==='pt-BR'?'retornos':currentLang==='es-ES'?'retornos':'due'}</button>}
              </div>
              {(ownershipFilter!=='all'||salesFilter||followUpOnly)&&<button type="button" onClick={()=>{setOwnershipFilter('all');setSalesFilter('');setFollowUpOnly(false);setFilter('all');}} className="connect-focus min-h-8 text-[11px] text-[#DCD0FF]">{currentLang==='pt-BR'?'Limpar filtros ativos':currentLang==='es-ES'?'Limpiar filtros activos':'Clear active filters'}</button>}
              <div className="connect-inbox-search mt-1 flex h-10 items-center gap-2 rounded-xl border border-[#373346] bg-[#12121B] px-3 focus-within:border-[#B49AFF]/45">
                <Search size={15} className="shrink-0 text-[#9AAEBF]" aria-hidden="true" />
                <input
                  value={query}
                  aria-label={t.search}
                  onChange={(event) => setQuery(event.target.value)}
                  placeholder={t.search}
                  className="min-w-0 flex-1 bg-transparent text-base text-[#E9F0F6] outline-none placeholder:text-[#8396AA] md:text-sm"
                />
                {query && <button type="button" onClick={() => setQuery('')} aria-label={ui.clear} className="connect-focus grid size-8 shrink-0 place-items-center rounded-lg text-[#A9BACA] hover:bg-white/[.06]"><X size={14} /></button>}
              </div>

              <div className="connect-filter-row mt-1 flex min-w-0 items-center gap-1" role="group" aria-label={ui.filter}>
                {([
                  ['all', t.all],
                  ['unread', ui.unread],
                ] as const).map(([id, label]) => (
                  <button
                    key={id}
                    type="button"
                    onClick={() => {setFilter(id);setOwnershipFilter('all');}}
                    aria-pressed={filter === id && ownershipFilter !== 'mine'}
                    disabled={id === 'unread' && !readStatusReady}
                    className={`connect-inbox-filter connect-focus min-h-10 min-w-0 flex-1 whitespace-nowrap rounded-lg px-1 text-xs font-semibold transition disabled:opacity-40 ${filter === id && ownershipFilter !== 'mine'
                      ? 'bg-[#1D3846] text-[#C2F5FC]'
                      : 'text-[#A1B0C1] hover:bg-white/[0.06] hover:text-[#F4F3FA]'}`}
                  >
                    {label}{(id==='all'||id==='unread'&&readStatusReady)?<span className="connect-filter-count" title={currentLang==='pt-BR'?'Conversas carregadas':currentLang==='es-ES'?'Conversaciones cargadas':'Loaded conversations'}>{id==='all'?loadedQueue.length:loadedUnread}</span>:null}
                  </button>
                ))}
                <button type="button" aria-pressed={ownershipFilter==='mine'} onClick={()=>{setOwnershipFilter(x=>x==='mine'?'all':'mine');setFilter('all');setFollowUpOnly(false);setSalesFilter('');}} aria-label={currentLang==='pt-BR'?'Atribuídas a mim':currentLang==='es-ES'?'Asignadas a mí':'Assigned to me'} className="connect-focus connect-mine-filter connect-inbox-filter min-w-0 flex-1"><span>{currentLang==='pt-BR'?'Comigo':currentLang==='es-ES'?'Conmigo':'Mine'}</span><span className="connect-filter-count">{loadedQueue.filter(item=>item.assignedTo?.type==='user'&&item.assignedTo.ref===session.context.user.uid).length}</span></button>
                <label className={`relative grid h-10 min-w-9 shrink-0 place-items-center rounded-lg focus-within:ring-2 focus-within:ring-[#B49AFF] ${secondaryFilter ? 'bg-[#1D3846] text-[#C2F5FC]' : 'text-[#A1B0C1] hover:bg-white/[0.06]'}`} title={ui.filter}>
                  <ListFilter size={16} aria-hidden="true" />
                  <select
                    aria-label={ui.filter}
                    value={filter}
                    onChange={event => {setFilter(event.target.value as ConversationFilter);setOwnershipFilter('all');}}
                    className="absolute inset-0 size-full cursor-pointer opacity-0"
                  >
                    <option value="all">{t.all}</option>
                    <option value="waiting_team">{ui.pending}</option>
                    <option value="unread" disabled={!readStatusReady}>{ui.unread}</option>
                    <option value="open">{t.open}</option>
                    <option value="read" disabled={!readStatusReady}>{ui.read}</option>
                    <option value="resolved">{t.resolved}</option>
                  </select>
                </label>
              </div>
              {secondaryFilter && <p className="mt-2 text-xs font-medium text-[#B9E9F0]">{secondaryFilter}</p>}
              {!readStatusReady && conversations.length > 0 && <p className="mt-2 text-[11px] text-[#93A5B8]">{currentLang === 'pt-BR' ? 'Status de leitura indisponível.' : currentLang === 'es-ES' ? 'Estado de lectura no disponible.' : 'Read status unavailable.'}</p>}
              {query.trim().length >= 2 && (
                <div className="mt-2 flex items-center gap-2 text-[11px] text-[#8295AA]" role="status">
                  {searchBusy && <Loader2 size={12} className="animate-spin" aria-hidden="true" />}
                  {searchBusy ? t.searchIndex : searchEnabled === false ? t.searchLocal : ''}
                </div>
              )}
            </div>

            <div data-inbox-scroll="conversations" role="region" aria-label={t.conversations} tabIndex={0} className="connect-inbox-scroll min-h-0 flex-1 min-w-0 overflow-x-hidden overflow-y-auto overscroll-contain touch-pan-y">
              {loading ? (
                <div className="space-y-0 divide-y divide-[#302E40]/60">
                  {[0, 1, 2, 3].map((item) => (
                    <div key={item} className="animate-pulse px-4 py-4">
                      <div className="h-3 w-32 rounded bg-white/[0.05]" />
                      <div className="mt-2 h-2.5 w-44 rounded bg-white/[0.03]" />
                    </div>
                  ))}
                </div>
              ) : visibleConversations.length === 0 ? (
                <div className="px-5 py-12 text-center">
                  <Inbox size={23} className="mx-auto text-[#5C7085]" />
                  <div className="mt-3 text-xs font-semibold text-[#CBD6DF]">{t.noConversation}</div>
                  <p className="mt-2 text-[10px] leading-5 text-[#9692A8]">{t.noConversationDesc}</p>
                </div>
              ) : (
                <div className="connect-thread-list space-y-1 p-2">
                  {visibleConversations.map((conversation) => {
                    const active = selectedId === conversation.conversationId;
                    const unread = Boolean(unreadMarkers[conversation.conversationId]);
                    const updated = new Date(conversation.updatedAt);
                    const updatedLabel = timelineDayKey(conversation.updatedAt, currentLang) === timelineDayKey(new Date().toISOString(), currentLang)
                      ? updated.toLocaleTimeString(currentLang, { hour: '2-digit', minute: '2-digit' })
                      : updated.toLocaleDateString(currentLang, { day: 'numeric', month: 'short' });
                    return (
                      <div key={conversation.conversationId} className="connect-thread-card relative flex min-w-0 items-center gap-1 rounded-xl" data-selected={active} data-unread={unread}>
                      <button
                        {...pressActions('thread:'+conversation.conversationId,()=>openThreadActions(conversation),true)}
                        type="button"
                        aria-current={active || undefined}
                        onClick={() => {
                          setOpenedRemote(conversation);
                          setSelectedId(conversation.conversationId);
                          setShowContext(false);
                        }}
                        className={`connect-focus block flex-1 min-w-0 overflow-hidden rounded-xl border px-3 py-3 text-left transition touch-pan-y select-none [-webkit-touch-callout:none] ${active ? 'border-[#76609D] bg-[#32274A]' : 'border-transparent hover:border-[#314253] hover:bg-[#242330]'}`}
                      >
                        <div className="flex items-start gap-3">
                          <span className="connect-contact-avatar relative grid size-11 shrink-0 place-items-center rounded-full bg-[#362B4B] text-sm font-semibold text-[#D8CCFA]">
                            {contactInitials(conversation.contact?.displayName) || <MessageSquareText size={16} />}
                            {conversation.supportContext&&<span className="connect-source-avatar" aria-hidden="true" title={SUPPORT_COPY[currentLang].sources[conversation.supportContext.source]}>{conversation.supportContext.source==='ad'?<Megaphone size={11}/>:conversation.supportContext.source==='website'?<Globe2 size={11}/>:<MessageSquareText size={11}/>}</span>}
                            {unread && <span aria-label={ui.unread} role="img" className="absolute -right-0.5 -top-0.5 size-3 rounded-full border-2 border-[#191923] bg-[#B49AFF]" />}
                          </span>
                          <span className="min-w-0 flex-1">
                            <span className="flex items-baseline justify-between gap-2">
                              <span className="min-w-0 truncate text-sm font-semibold text-[#F0F5F8]">{contactTitle(conversation, t.unidentified)}</span>
                              <time dateTime={conversation.updatedAt} className="shrink-0 text-[11px] tabular-nums text-[#9DAFBF]">{updatedLabel}</time>
                            </span>
                            <span className={`connect-thread-preview mt-1 block text-xs ${unread ? 'font-medium text-[#E2F4F7]' : 'text-[#ABBCCD]'}`}>
                              <InboxPreview client={client} conversation={conversation} lang={currentLang} />
                            </span>
                            <span className="mt-2 flex min-w-0 flex-wrap items-center gap-x-2 gap-y-1">
                              <ConversationStatus status={conversation.status} label={t.status[conversation.status]} />{conversation.salesStage&&<span className="text-[10px] text-[#DCD0FF]">{inboxSalesLabel(conversation.salesStage,currentLang)}</span>}{conversation.followUpAt&&isOpenConversation(conversation)&&<span className={`text-[10px] ${followUpDue(conversation,followUpClock)?'font-semibold text-[#F3D799]':'text-[#C2BED0]'}`}>{followUpDue(conversation,followUpClock)?(currentLang==='pt-BR'?'Retorno vencido':currentLang==='es-ES'?'Seguimiento vencido':'Overdue follow-up'):(currentLang==='pt-BR'?'Retorno agendado':currentLang==='es-ES'?'Seguimiento programado':'Follow-up scheduled')}</span>}
                              <span className={`connect-source-pill min-w-0 truncate text-[11px] ${conversation.supportContext?'text-[#A9BECC]':'text-[#E7C884]'}`}>{conversation.supportContext?conversationSource(conversation.supportContext,currentLang):(currentLang==='pt-BR'?'Aplicativo a identificar':currentLang==='es-ES'?'Aplicación por identificar':'Product to identify')}</span>
                            </span>
                          </span>
                        </div>
                      </button>
                      <button type="button" aria-label={currentLang==='pt-BR'?'Ações da conversa':currentLang==='es-ES'?'Acciones de conversación':'Conversation actions'} aria-expanded={threadMenu?.conversationId===conversation.conversationId} onClick={()=>openThreadActions(conversation)} className="connect-thread-menu connect-focus grid h-10 w-9 shrink-0 place-items-center rounded-lg text-[#B5C5D4] hover:bg-white/10"><MoreHorizontal size={20}/></button>
                      </div>
                    );
                  })}
                </div>
              )}
              {!loading && !query.trim() && nextCursor && (
                <div className="border-t border-[#302E40] p-3">
                  <button
                    type="button"
                    onClick={() => void loadMore()}
                    disabled={loadingMore}
                    className="connect-focus flex min-h-11 w-full items-center justify-center gap-2 rounded-lg border border-[#31475A] bg-[#242136] px-3 text-xs font-semibold text-[#B8D8E8] hover:bg-[#182B3F] disabled:opacity-40"
                  >
                    {loadingMore && <Loader2 size={14} className="animate-spin" aria-hidden="true" />}
                    {loadingMore ? t.loadingMore : t.loadMore}
                  </button>
                </div>
              )}
            </div>
            <button type="button" onClick={()=>setQueueToolsOpen(true)} className="connect-inbox-intelligence connect-focus mx-2 mb-2 shrink-0 text-left"><span className="connect-intelligence-icon"><Sparkles size={19}/></span><span className="min-w-0 flex-1"><strong className="block text-sm">Connect Intelligence</strong><span className="block text-xs">{currentLang==='pt-BR'?'Filas, retornos e oportunidades':currentLang==='es-ES'?'Organiza colas y seguimientos.':'Manage queues and follow-ups.'}</span></span><ChevronRight size={16}/></button>
          </aside>

          <section className={`connect-active-chat ${selected ? 'flex' : 'hidden md:flex'} min-h-0 min-w-0 flex-col bg-[#12121B]`}>
            {!selected ? (
              <div className="grid flex-1 place-items-center px-6 py-12 text-center">
                <div className="max-w-sm">
                  <MessageSquareText size={28} className="mx-auto text-[#5B6F84]" />
                  <h2 className="mt-4 text-sm font-semibold text-[#DCE5ED]">{t.select}</h2>
                  <p className="mt-2 text-xs leading-5 text-[#9692A8]">{t.selectDesc}</p>
                </div>
              </div>
            ) : (
              <>
                <header className="connect-chat-header shrink-0 border-b connect-divider bg-[#191923]">
                  <div className="connect-chat-header-row flex min-w-0 items-center gap-2">
                    <button type="button" onClick={()=>setSelectedId('')} className="connect-focus connect-chat-icon md:hidden" aria-label={t.back}><ArrowLeft size={21}/></button>
                    <button type="button" onClick={()=>showCustomerContext('summary')} aria-label={t.openContext} className="connect-focus connect-contact-avatar connect-chat-avatar grid size-10 shrink-0 place-items-center rounded-full bg-[#362B4B] font-semibold text-[#DCD0FF]">{contactInitials(selected.contact?.displayName)||<MessageSquareText size={16}/>}</button>
                    <button type="button" className="connect-focus min-w-0 flex-1 rounded-lg text-left" onClick={()=>showCustomerContext('summary')} aria-label={t.openContext}>
                      <strong className="block truncate text-[15px] font-semibold text-[#F3F1FA]">{contactTitle(selected,t.unidentified)}</strong>
                      <span className="block truncate text-xs text-[#A8DEEA]">{selected.supportContext?conversationSource(selected.supportContext,currentLang):t.status[selected.status]}</span>
                    </button>
                    <button type="button" aria-label={msgText.search} aria-pressed={historySearch} title={msgText.search} onClick={()=>{setHistorySearch(x=>!x);setHistoryQuery('')}} className="connect-focus connect-chat-icon"><Search size={19}/></button>
                    <button type="button" onClick={()=>showCustomerContext('summary')} className="connect-focus connect-chat-context-trigger" aria-label={t.openContext}><UserRound size={17}/><span>{t.context}</span></button>
                    <button type="button" onClick={()=>setToolsScope(draftKey)} aria-haspopup="dialog" aria-expanded={toolsScope===draftKey} aria-label={currentLang==='pt-BR'?'Ferramentas do atendimento':currentLang==='es-ES'?'Herramientas de atención':'Conversation tools'} className="connect-focus connect-chat-tools-trigger"><SlidersHorizontal size={17}/><span>{currentLang==='pt-BR'?'Ferramentas':currentLang==='es-ES'?'Herramientas':'Tools'}</span></button>
                  </div>
                  {(historySearch||galleryOnly)&&<div className="connect-chat-search flex min-w-0 items-center gap-2 px-3 pb-2">{historySearch&&<input value={historyQuery} onChange={e=>setHistoryQuery(e.target.value)} placeholder={msgText.search} aria-label={msgText.search} className="min-w-0 flex-1 rounded-lg border border-[#51456A] bg-[#12121B] px-2 py-2 text-base"/>}{galleryOnly&&<span className="min-w-0 flex-1 truncate text-xs">{msgText.gallery}</span>}<button type="button" onClick={()=>{setHistorySearch(false);setHistoryQuery('');setGalleryOnly(false)}} className="connect-focus connect-chat-icon" aria-label={t.close}><X size={18}/></button></div>}
                </header>
                <div className="connect-chat-history-frame relative flex min-h-0 flex-1 flex-col overflow-hidden">
                <div
                  ref={timelineRef}
                  tabIndex={0}
                  role="region"
                  aria-label={t.conversations}
                  onScroll={(event) => {
                    const element = event.currentTarget;
                    followTimeline.current = element.scrollHeight - element.scrollTop - element.clientHeight < 64;
                    setAwayFromLatest(!followTimeline.current);
                  }}
                  data-inbox-scroll="timeline"
                  className="connect-chat-history connect-inbox-scroll connect-focus relative min-h-0 flex-1 overflow-y-auto overscroll-contain touch-pan-y [overflow-anchor:none] bg-[radial-gradient(ellipse_at_top_right,#16232F_0%,transparent_64%)] px-3 py-3 sm:px-6 sm:py-4"
                >
                  {timelineError && <div role="alert" className="mb-3 rounded-lg border border-[#FF9AA7]/30 bg-[#FF9AA7]/[0.06] p-3 text-xs text-[#FFD0D5]">
                    <p>{currentLang==='pt-BR'?'Não foi possível atualizar o histórico. As mensagens existentes foram preservadas.':currentLang==='es-ES'?'No se pudo actualizar el historial. Se conservaron los mensajes existentes.':'Could not refresh history. Existing messages were preserved.'}</p>
                    <button type="button" onClick={()=>setTimelineReload(x=>x+1)} disabled={timelineLoading} className="mt-2 min-h-10 rounded-lg border border-[#51456A] px-3">{currentLang==='pt-BR'?'Recarregar conversa':currentLang==='es-ES'?'Recargar conversación':'Reload conversation'}</button>
                  </div>}
                  {timelineLoading && messages.length===0 ? (
                    <div className="grid min-h-full place-items-center text-[#9895AA]"><Loader2 size={20} className="animate-spin" /></div>
                  ) : messages.length === 0 ? (
                    timelineError ? null : <div className="grid min-h-full place-items-center px-6 text-center text-xs text-[#9692A8]">{t.noMessages}</div>
                  ) : (
                    <div className="mx-auto max-w-[44rem] space-y-2.5 pb-1">
                      {olderCursor && (
                        <div className="flex justify-center pb-4">
                          <button
                            type="button"
                            onClick={() => void loadOlderMessages()}
                            disabled={olderLoading}
                            className="connect-focus inline-flex min-h-11 items-center justify-center gap-2 rounded-lg border border-[#31475A] bg-[#242136] px-4 text-xs font-semibold text-[#B8D8E8] hover:bg-[#182B3F] disabled:opacity-40"
                          >
                            {olderLoading && <Loader2 size={14} className="animate-spin" aria-hidden="true" />}
                            {olderLoading ? t.olderMessagesLoading : t.olderMessages}
                          </button>
                        </div>
                      )}
                      {(historyQuery.trim()||galleryOnly)&&<p className="text-center text-xs text-[#C2BED0]">{currentLang==='pt-BR'?'Resultados do histórico carregado':currentLang==='es-ES'?'Resultados del historial cargado':'Results in loaded history'} · {displayedMessages.length}</p>}
                      {displayedMessages.map((message, index) => {
                        const outbound = message.direction === 'outbound';
                        const incomplete = isIncompleteWhatsAppMessage(message);
                        const previous = displayedMessages[index - 1];
                        const quoted=messages.find(item=>item.messageId===message.replyToMessageId);
                        const showDay = !previous || timelineDayKey(previous.occurredAt, currentLang) !== timelineDayKey(message.occurredAt, currentLang);
                        return (
                          <React.Fragment key={message.messageId}>
                            {showDay && (
                              <div className="flex justify-center py-2">
                                <time className="rounded-full bg-[#262332] px-3 py-1 text-xs font-medium text-[#ACBBC9]" dateTime={message.occurredAt}>
                                  {timelineDayLabel(message.occurredAt, currentLang, t.today)}
                                </time>
                              </div>
                            )}
                            <div className={`flex ${outbound ? 'justify-end' : 'justify-start'}`}>
                              <article {...pressActions('message:'+message.messageId,()=>openMessageActions(message.messageId))} data-direction={message.direction} data-content-unavailable={incomplete} className={`connect-chat-bubble min-w-0 touch-pan-y select-none [-webkit-touch-callout:none] max-w-[94%] rounded-2xl px-3.5 py-2.5 sm:max-w-[82%] ${outbound
                                ? 'rounded-br-md bg-[#423063]'
                                : incomplete ? 'rounded-bl-md border border-[#F1C77A]/22 bg-[#25241F]'
                                  : 'rounded-bl-md bg-[#192635]'}`}>
                                {message.replyToMessageId&&<div className="mb-2 rounded-md border-l-2 border-[#B49AFF] bg-black/15 px-2 py-1.5 text-xs text-[#B8DCE5]"><span className="block font-semibold">{message.messageType==='reaction'?msgText.react:msgText.reply}</span><span className="block truncate">{quoted?inboxMessageLabel(quoted,currentLang):currentLang==='pt-BR'?'Mensagem anterior':currentLang==='es-ES'?'Mensaje anterior':'Earlier message'}</span></div>}
                                {message.attachment && <InboxMessageAttachment client={client} conversationId={selected.conversationId} message={message} lang={currentLang} />}
                                {canManage&&message.messageType==='audio'&&message.attachment&&<div className="mb-2 space-y-2 rounded-lg border border-[#51456A] bg-black/10 p-2 text-xs text-[#B8CFDC]">
                                  {audioResults[message.messageId]?.text?<><div className="flex items-center gap-1 font-semibold text-[#DCD0FF]"><Sparkles size={13}/>{currentLang==='pt-BR'?'Transcrição do NestAI':currentLang==='es-ES'?'Transcripción de NestAI':'NestAI transcript'}</div><p className="whitespace-pre-wrap break-words leading-5">{audioResults[message.messageId].text}</p><p className="opacity-75">{currentLang==='pt-BR'?'Pode conter imprecisões. Confira o áudio.':currentLang==='es-ES'?'Puede contener errores. Comprueba el audio.':'May contain inaccuracies. Check the audio.'}</p><button type="button" onClick={()=>{void navigator.clipboard.writeText(audioResults[message.messageId].text!).catch(()=>setError('CLIPBOARD_UNAVAILABLE'));}} className="connect-focus min-h-9 rounded border border-[#51456A] px-2">{msgText.copy}</button></>:<><button type="button" disabled={Boolean(audioResults[message.messageId]?.busy)} onClick={()=>void transcribeMessage(message).catch(()=>{})} className="connect-focus flex min-h-10 items-center gap-2 rounded-lg px-2 font-semibold text-[#DCD0FF] disabled:opacity-50">{audioResults[message.messageId]?.busy?<Loader2 size={15} className="animate-spin"/>:<Sparkles size={15}/>} {audioResults[message.messageId]?.busy?(currentLang==='pt-BR'?'Transcrevendo…':currentLang==='es-ES'?'Transcribiendo…':'Transcribing…'):(currentLang==='pt-BR'?'Transcrever áudio':currentLang==='es-ES'?'Transcribir audio':'Transcribe audio')}</button>{audioResults[message.messageId]?.error&&<p role="alert" className="text-[#FFD0D5]">{currentLang==='pt-BR'?'Não foi possível transcrever. Confira o formato (até 10 MB) ou tente novamente.':currentLang==='es-ES'?'No se pudo transcribir. Comprueba el formato (hasta 10 MB) o reintenta.':'Unable to transcribe. Check the format (up to 10 MB) or retry.'}</p>}</>}
                                </div>}
                                <p className={`flex items-start gap-2 whitespace-pre-wrap [overflow-wrap:anywhere] connect-chat-message-text text-[14px] leading-relaxed ${incomplete ? 'font-semibold text-[#F5DBA5]' : 'text-[#EAF0F6]'}`}>
                                  {incomplete && <CircleAlert size={16} className="mt-1 shrink-0" aria-hidden="true" />}
                                  <span className="min-w-0"><InboxFormattedText text={inboxMessageLabel(message,currentLang)}/></span>
                                </p>
                                {incomplete && (
                                  <div className="mt-1 space-y-1.5 text-xs leading-5 text-[#D3C9B4]">
                                    <p>{message.contentIssue?.code === 131051 ? incompleteMessageCopy[currentLang].unsupportedDetail : incompleteMessageCopy[currentLang].missing}</p>
                                    {message.contentIssue && (
                                      <p className="text-[10px]">
                                        {[message.contentIssue.originalType, message.contentIssue.code].filter(Boolean).join(' · ')}
                                      </p>
                                    )}
                                    {message.messageId === latestInbound?.messageId && humanReplyReady && isOpenConversation(selected) && (
                                      <button
                                        type="button"
                                        disabled={Boolean(replyText.trim() || selectedAttachment || recordingScope === draftKey)}
                                        className="connect-focus min-h-10 rounded-lg bg-[#51432A] px-3 font-semibold text-[#FFE4AF] hover:bg-[#655337] disabled:opacity-40"
                                        onClick={() => {
                                          setDrafts(current => ({
                                            ...current,
                                            [draftKey]: current[draftKey]?.trim() ? current[draftKey] : supportResendReply(selected.supportContext?.product, currentLang),
                                          }));
                                          replyInputRef.current?.focus();
                                        }}
                                      >
                                        {incompleteMessageCopy[currentLang].resend}
                                      </button>
                                    )}
                                  </div>
                                )}
                                <div className="mt-1.5 flex items-center justify-end gap-2 text-[11px] tabular-nums text-[#C2BED0]">
                                  <span>{new Date(message.occurredAt).toLocaleTimeString(currentLang, { hour: '2-digit', minute: '2-digit' })}</span>
                                  <span className={message.deliveryStatus === 'failed' ? 'text-[#FF9AA7]' : ''}>{t.delivery[message.deliveryStatus]}</span>
                                  <button type="button" aria-label={currentLang==='pt-BR'?'Ações da mensagem':currentLang==='es-ES'?'Acciones del mensaje':'Message actions'} aria-expanded={messageMenu===message.messageId} onClick={()=>openMessageActions(message.messageId)} className="connect-focus grid h-8 w-8 place-items-center rounded-md hover:bg-white/10"><MoreHorizontal size={17}/></button>
                                </div>

                              </article>
                            </div>
                          </React.Fragment>
                        );
                      })}
                    </div>
                  )}
                </div>
                  {awayFromLatest&&!historySearch&&!galleryOnly&&<button type="button" className="connect-focus connect-chat-latest" onClick={()=>{const el=timelineRef.current;if(el){followTimeline.current=true;el.scrollTop=el.scrollHeight;setAwayFromLatest(false)}}}><ArrowDown size={15}/>{currentLang==='pt-BR'?'Mais recentes':currentLang==='es-ES'?'Más recientes':'Latest messages'}</button>}
                </div>

                <div className="connect-composer-area max-h-[42%] shrink-0 overflow-y-auto overscroll-contain border-t connect-divider bg-[#191923] p-2 sm:p-3">
                  {humanReplyReady && isOpenConversation(selected) ? (
                    <div className="connect-composer-shell mx-auto w-full max-w-3xl">
                      {suggestionError?.scopeKey === draftKey && (
                        <div role="alert" className="mb-3 rounded-lg border border-[#FF9AA7]/30 p-3 text-xs text-[#FFD0D5]">
                          {currentLang === 'pt-BR' ? 'Não foi possível gerar uma sugestão agora. Seu rascunho foi preservado. Tente novamente.' : currentLang === 'es-ES' ? 'No se pudo generar una sugerencia. Tu borrador se conserva. Inténtalo de nuevo.' : 'Could not generate a suggestion. Your draft is preserved. Try again.'}
                          <span className="mt-1 block text-[10px] opacity-80">{suggestionError.code}</span>
                          <button type="button" onClick={() => void suggestReply(suggestionError.style==='followup'?null:activeQuote,false,suggestionError.style??'standard',suggestionError.revisionDraft)} disabled={aiSuggesting} className="mt-2 min-h-9 rounded border px-3">{currentLang === 'pt-BR' ? 'Tentar novamente' : currentLang === 'es-ES' ? 'Reintentar' : 'Try again'}</button>
                        </div>
                      )}
                      {aiSuggesting&&<div role="status" className="mb-2 flex items-center gap-2 rounded-lg border border-[#51456A] bg-[#242136] p-3 text-xs text-[#DCD0FF]"><Loader2 size={14} className="animate-spin"/>{currentLang==='pt-BR'?'Preparando sua resposta…':currentLang==='es-ES'?'Preparando tu respuesta…':'Preparing your reply…'}</div>}
                      {activeSuggestion && (
                        <div className="mb-3 rounded-[12px] border border-[#51456A] bg-[#242136] p-3" aria-live="polite">
                          <div className="flex items-center gap-2 text-xs font-semibold text-[#DCD0FF]">
                            <Sparkles size={14} aria-hidden="true" /> {t.suggested}
                          </div>
                          {activeQuote&&<div className="mt-2 rounded-md border-l-2 border-[#B49AFF] bg-[#12121B] px-2 py-1.5 text-xs text-[#B8DCE5]"><span className="font-semibold">{msgText.reply}: </span><span className="break-words">{inboxMessageLabel(activeQuote,currentLang)}</span></div>}
                          <p className="mt-3 whitespace-pre-wrap break-words text-[13px] leading-6 text-[#E8EFF5]">{activeSuggestion}</p>
                          {Boolean(suggestion?.knowledgeQuestions?.length)&&<details className="mt-2 rounded-lg border border-[#51456A] p-2 text-xs text-[#B8CFDC]"><summary className="cursor-pointer font-medium">{currentLang==='pt-BR'?'Referências aprovadas consultadas':currentLang==='es-ES'?'Referencias aprobadas consultadas':'Approved references consulted'} · {suggestion?.knowledgeQuestions?.length}</summary>{suggestion?.knowledgeQuestions?.map((q,i)=><p key={i} className="mt-1 break-words">{q}</p>)}</details>}
                          <div className="mt-3 flex flex-wrap gap-1.5">{([['concise',currentLang==='pt-BR'?'Mais curta':currentLang==='es-ES'?'Más breve':'Shorter'],['warm',currentLang==='pt-BR'?'Mais acolhedora':currentLang==='es-ES'?'Más cálida':'Warmer'],['professional',currentLang==='pt-BR'?'Mais profissional':currentLang==='es-ES'?'Más profesional':'More professional'],['standard',currentLang==='pt-BR'?'Outra sugestão':currentLang==='es-ES'?'Otra sugerencia':'Another suggestion']] as [InboxReplyStyle,string][]).map(([style,label])=><button key={style} type="button" disabled={aiSuggesting||replySending||Boolean(selectedAttachment)||recordingScope===draftKey} onClick={()=>void suggestReply(activeQuote,false,style,activeSuggestion)} className="connect-focus min-h-9 rounded-lg border border-[#51456A] px-2 text-xs text-[#DCD0FF] disabled:opacity-40">{label}</button>)}</div>
                          <div className="mt-3 flex flex-wrap justify-end gap-2">
                            <button
                              type="button"
                              onClick={() => invalidateSuggestion()}
                              className="connect-focus min-h-10 rounded-lg border border-[#365064] px-3 text-xs font-semibold text-[#B4B2C4] hover:text-white"
                            >
                              {t.discardSuggestion}
                            </button>
                            <button
                              type="button"
                              disabled={replySending||aiSuggesting}
                              onClick={() => {
                                setDrafts((current) => ({ ...current, [draftKey]: activeSuggestion }));
                                pendingReplyRef.current = null;
                                setSuggestion(null);
                                setNotice('');
                              }}
                              className="connect-accent-button connect-focus min-h-10 rounded-lg px-4 text-xs font-semibold disabled:opacity-40"
                            >
                              {t.applySuggestion}
                            </button>
                          </div>
                        </div>
                      )}
                      <div className="connect-chat-composer rounded-2xl border border-[#373346] bg-[#12121B] p-2 focus-within:border-[#B49AFF]/45">
                        {activeQuote&&!selectedAttachment&&<div className="mb-2 flex items-center gap-2 rounded-lg border-l-2 border-[#B49AFF] bg-[#302447] px-3 py-2"><div className="min-w-0 flex-1 text-xs"><div className="font-semibold text-[#DCD0FF]">{msgText.reply}</div><div className="truncate text-[#D4E1EA]">{inboxMessageLabel(activeQuote,currentLang)}</div></div><button type="button" disabled={replySending} onClick={()=>{invalidateSuggestion();setQuote(null);}} aria-label={msgText.cancel} className="connect-focus grid h-9 w-9 place-items-center rounded-lg"><X size={16}/></button></div>}
                        {selectedAttachment && <InboxAttachmentPreview key={selectedAttachment.requestId} file={selectedAttachment.file} mime={selectedAttachment.mime} client={client} conversationId={selected.conversationId} lang={currentLang} disabled={replySending} />}
                        {selectedAttachment && (
                          <div className="flex items-center gap-2 px-2 py-1 text-sm">
                            <Paperclip size={15} /><span className="min-w-0 flex-1"><span className="block truncate">{selectedAttachment.file.name}</span>{/^(video|audio|image)\//.test(selectedAttachment.mime)&&<span className="block text-xs opacity-75">{replySending?(currentLang==='pt-BR'?'Preparando e enviando arquivo…':currentLang==='es-ES'?'Preparando y enviando archivo…':'Preparing and sending file…'):(currentLang==='pt-BR'?'Conversão automática se necessária':currentLang==='es-ES'?'Conversión automática si es necesaria':'Automatic conversion if needed')}</span>}</span>
                            <button type="button" aria-label={mediaCopy.remove} disabled={replySending}
                              className="connect-focus grid h-9 w-9 shrink-0 place-items-center rounded-lg"
                              onClick={() => setAttachment(null)}><X size={16} /></button>
                          </div>
                        )}
                        <InboxSmartComposer key={session.context.user.uid+':'+draftKey+':'+(selected.supportContext?.product??'unknown')} client={client} conversation={selected} uid={session.context.user.uid} lang={currentLang} contextText={timelineReady&&latestInbound?.messageType==='text'?latestInbound.body??'':''} value={replyText} inputRef={replyInputRef} disabled={Boolean(selectedAttachment)||recordingScope===draftKey||replySending} placeholder={t.replyPlaceholder} title={selectedAttachment?mediaCopy.pending:undefined} onChange={next=>{
                          if(pendingReplyRef.current?.scopeKey===draftKey&&pendingReplyRef.current.text!==next.trim())pendingReplyRef.current=null;
                          invalidateSuggestion();
                          setDrafts(current=>({...current,[draftKey]:next}));
                        }}/>
                        <div className="connect-chat-send-row mt-1 flex flex-wrap items-center justify-between gap-2 border-t border-[#302E40] pt-2">
                          {!textOnlyChannel&&<><label className="connect-focus relative grid h-10 w-10 shrink-0 cursor-pointer place-items-center rounded-lg text-[#D8CCFA] hover:bg-white/[0.06] focus-within:ring-2 focus-within:ring-[#B49AFF]" title={mediaCopy.attach}>
                            <Paperclip size={17} aria-hidden="true" />
                            <input type="file" aria-label={mediaCopy.attach} disabled={replySending || recordingScope === draftKey}
                              accept={whatsappAttachmentAccept} className="absolute inset-0 cursor-pointer opacity-0"
                              onChange={event => {
                                const file = event.currentTarget.files?.[0];
                                if (file) chooseAttachment(file);
                                event.currentTarget.value = '';
                              }} />
                          </label>
                          <InboxAudioRecorder key={draftKey} lang={currentLang} disabled={replySending || Boolean(selectedAttachment)}
                            onRecording={active => setRecordingScope(current => active ? draftKey : current === draftKey ? '' : current)}
                            onFile={file => { if (selectedScopeRef.current === draftKey) chooseAttachment(file); }} /></>}
                          {textOnlyChannel&&<span className="text-xs opacity-75">{telegramSelected?'Telegram':'Instagram Direct'} · {currentLang==='pt-BR'?'resposta de texto':currentLang==='es-ES'?'respuesta de texto':'text reply'}</span>}
                          <div className="ml-auto flex items-center gap-2">
                            <button
                              type="button"
                              onClick={() => void suggestReply(activeQuote,false,replyText.trim()?'polish':'standard',replyText.trim()||undefined)}
                              disabled={aiSuggesting || messages.length === 0 || replySending || Boolean(selectedAttachment) || recordingScope===draftKey}
                              className="connect-focus inline-flex min-h-9 items-center justify-center gap-2 rounded-lg px-2 text-xs font-semibold text-[#DCD0FF] transition hover:bg-[#302447]/80 sm:px-3 disabled:cursor-not-allowed disabled:opacity-35"
                              aria-label={replyText.trim()?(currentLang==='pt-BR'?'Melhorar texto com IA':currentLang==='es-ES'?'Mejorar texto con IA':'Improve text with AI'):t.suggest}
                              title={replyText.trim()?(currentLang==='pt-BR'?'Melhorar texto com IA':currentLang==='es-ES'?'Mejorar texto con IA':'Improve text with AI'):t.suggest}
                            >
                              {aiSuggesting ? <Loader2 size={13} className="animate-spin" /> : <Sparkles size={13} />}
                              <span className="connect-chat-ai-short" aria-hidden="true">IA</span><span className="connect-chat-ai-label hidden min-[370px]:inline">{aiSuggesting ? t.suggesting : replyText.trim()?(currentLang==='pt-BR'?'Melhorar com IA':currentLang==='es-ES'?'Mejorar con IA':'Improve with AI'):t.suggest}</span>
                            </button>
                            <button
                              type="button"
                              onClick={() => void sendReply()}
                              aria-label={replySending?t.sending:ownThread?t.send:(currentLang==='pt-BR'?'Assumir para enviar':currentLang==='es-ES'?'Asumir para enviar':'Claim to send')}
                              disabled={(!selectedAttachment && !replyText.trim()) || replySending || recordingScope === draftKey}
                              className="connect-send-action connect-accent-button connect-focus inline-flex min-h-9 items-center justify-center gap-2 rounded-[9px] px-4 text-xs font-bold disabled:cursor-not-allowed disabled:opacity-35"
                            >
                              {replySending ? <Loader2 size={13} className="animate-spin" /> : <Send size={13} />}
                              <span className="connect-chat-send-label">{replySending ? t.sending : ownThread?t.send:(currentLang==='pt-BR'?'Assumir para enviar':currentLang==='es-ES'?'Asumir para enviar':'Claim to send')}</span>
                            </button>
                          </div>
                        </div>
                      </div>
                      
                    </div>
                  ) : (
                    <div className="mx-auto flex max-w-3xl items-start gap-2 rounded-[10px] border border-[#F1C77A]/15 bg-[#F1C77A]/[0.045] p-3 text-[10px] leading-4 text-[#B9A47B]">
                      <LockKeyhole size={13} className="mt-0.5 shrink-0 text-[#F1C77A]" />
                      <span><strong className="font-semibold text-[#E5D3AC]">{t.replyLocked}.</strong> {!isOpenConversation(selected) ? t.reopenForReply : t.replyLockedDesc}</span>
                    </div>
                  )}
                </div>
              </>
            )}
          </section>


        </section>
      )}

      {selected&&toolsScope===draftKey&&<div className="connect-chat-sheet-overlay" onClick={e=>{if(e.target===e.currentTarget)setToolsScope('')}}><div ref={chatToolsDialogRef} role="dialog" aria-modal="true" tabIndex={-1} aria-label={currentLang==='pt-BR'?'Ferramentas do atendimento':currentLang==='es-ES'?'Herramientas de atención':'Conversation tools'} className="connect-chat-sheet">
        <header><h2>{currentLang==='pt-BR'?'Ferramentas do atendimento':currentLang==='es-ES'?'Herramientas de atención':'Conversation tools'}</h2><button type="button" className="connect-focus connect-chat-icon" aria-label={t.close} onClick={()=>setToolsScope('')}><X size={21}/></button></header>
        <div className="connect-chat-sheet-scroll">
          <p className="connect-sheet-intro">{currentLang==='pt-BR'?'Gerencie o atendimento, consulte informações e prepare respostas sem perder a conversa.':currentLang==='es-ES'?'Gestiona la atención sin perder la conversación.':'Manage support without losing the conversation.'}</p>
          <div className="flex flex-wrap items-center gap-2 p-2"><ConversationStatus status={selected.status} label={t.status[selected.status]}/><span className="text-xs">{selected.supportContext?conversationSource(selected.supportContext,currentLang):t.modes[selected.mode]}</span></div>
          <div className="connect-sheet-actions">
            <button type="button" onClick={()=>{setToolsScope('');showCustomerContext('summary')}}><UserRound size={18}/>{t.context}</button>
            <button type="button" onClick={()=>{setGalleryOnly(x=>!x);setToolsScope('')}}><Images size={18}/>{msgText.gallery}</button>
            {canManage&&selected.supportContext&&<button type="button" onClick={()=>{setToolsScope('');setKnowledgeOpen({scope:draftKey})}}><NotebookPen size={18}/>{currentLang==='pt-BR'?'Conhecimento':currentLang==='es-ES'?'Conocimiento':'Knowledge'}</button>}
            {canManage&&selected.status!=='archived'&&<button type="button" disabled={threadActing||replySending} onClick={()=>{setToolsScope('');void runThreadAction(headerAction)}}><HeaderActionIcon size={18}/>{actionLabel[headerAction]}</button>}
          </div>
          {canManage&&isOpenConversation(selected)&&<details open key={draftKey+':quick'} className="connect-quick-actions">
                        <summary className="connect-focus"><Zap size={16}/><span>{currentLang==='pt-BR'?'Ações rápidas':currentLang==='es-ES'?'Acciones rápidas':'Quick actions'}</span><ChevronRight size={15}/></summary>
                        <div className="connect-quick-grid">
                          {ownThread&&selected.mode==='human'&&<button type="button" disabled={replySending||threadActing} onClick={()=>{if(toolsRef.current)toolsRef.current.open=true;setQuickRequest({scope:draftKey,tool:'followup',sequence:Date.now()});toolsRef.current?.scrollIntoView({block:'nearest'});}}><CalendarClock size={20}/><span>{currentLang==='pt-BR'?'Agendar retorno':currentLang==='es-ES'?'Programar seguimiento':'Schedule follow-up'}</span></button>}
                          {selected.supportContext?.product==='lumevia'&&currentLang==='pt-BR'&&<button type="button" disabled={replySending||Boolean(selectedAttachment)||recordingScope===draftKey} onClick={()=>setQuickRequest({scope:draftKey,tool:'proposal',sequence:Date.now()})}><FileText size={20}/><span>Preparar proposta</span></button>}
                          <button type="button" disabled={threadActing||replySending} onClick={()=>{setToolsScope('');showCustomerContext('actions');}}><UserPlus size={20}/><span>{currentLang==='pt-BR'?'Atribuir conversa':currentLang==='es-ES'?'Asignar conversación':'Assign conversation'}</span></button>
                          <button type="button" disabled={threadActing||replySending} onClick={()=>{setToolsScope('');void runThreadAction('resolve')}}><CheckCircle2 size={20}/><span>{currentLang==='pt-BR'?'Marcar resolvida':currentLang==='es-ES'?'Marcar resuelta':'Mark resolved'}</span></button>
                        </div>
                      </details>}
          <details ref={toolsRef} key={draftKey+':tools'} className="connect-chat-tool-details">
                  <summary className="connect-focus cursor-pointer px-3 py-2 text-xs font-semibold text-[#DCD0FF]">{currentLang==='pt-BR'?'Etapa, retorno e aplicativo':currentLang==='es-ES'?'Etapa, seguimiento y aplicación':'Stage, follow-up and product'}{selected.followUpAt&&followUpDue(selected,followUpClock)?' · '+(currentLang==='pt-BR'?'Retorno vencido':currentLang==='es-ES'?'Seguimiento vencido':'Overdue'):''}</summary>
                  <div className="min-w-0">
                {canManage&&isOpenConversation(selected)&&<div className={`flex shrink-0 flex-wrap items-center gap-2 border-b border-[#51456A] px-3 py-2 text-xs ${selected.supportContext?'bg-[#262235] text-[#B8CFDC]':'bg-[#302B1F] text-[#F3D799]'}`}><span className="min-w-0 flex-1 font-medium">{selected.supportContext?SUPPORT_PRODUCTS[selected.supportContext.product]:(currentLang==='pt-BR'?'Aplicativo a identificar':currentLang==='es-ES'?'Aplicación por identificar':'Product to identify')}{selected.detectedSupportContext&&selected.detectedSupportContext.product!==selected.supportContext?.product?' · '+(currentLang==='pt-BR'?'Origem detectada: ':currentLang==='es-ES'?'Origen detectado: ':'Detected origin: ')+conversationSource(selected.detectedSupportContext,currentLang):''}{selected.supportProductManuallySelected?' · '+(currentLang==='pt-BR'?'Definido pela equipe':currentLang==='es-ES'?'Definido por el equipo':'Set by team'):''}</span>{ownThread?<button type="button" onClick={()=>{setToolsScope('');openAssignment(selected,'classify_product')}} className="connect-focus min-h-9 rounded-lg border border-current/25 px-2 font-semibold">{selected.supportContext?(currentLang==='pt-BR'?'Alterar aplicativo':currentLang==='es-ES'?'Cambiar aplicación':'Change product'):(currentLang==='pt-BR'?'Definir aplicativo':currentLang==='es-ES'?'Definir aplicación':'Set product')}</button>:<button type="button" onClick={()=>{setToolsScope('');openAssignment(selected)}} className="connect-focus min-h-9 rounded-lg border border-current/25 px-2 font-semibold">{currentLang==='pt-BR'?'Assumir atendimento':currentLang==='es-ES'?'Asumir atención':'Claim conversation'}</button>}</div>}
                {isOpenConversation(selected)&&<InboxFollowUp key={draftKey} requestedOpen={quickRequest?.scope===draftKey&&quickRequest.tool==='followup'?quickRequest.sequence:undefined} thread={selected} lang={currentLang} canEdit={canManage&&ownThread&&!replySending&&selected.mode==='human'} suggestBusy={aiSuggesting||replySending||Boolean(selectedAttachment)||recordingScope===draftKey} onSuggest={humanReplyReady&&messages.length>0&&timelineReady?()=>{invalidateSuggestion();setQuote(null);setToolsScope('');void suggestReply(null,true,'followup');}:undefined} onSave={async date=>{const target=selected;const result=await client.manageThread({conversationId:target.conversationId,action:date?'set_followup':'clear_followup',followUpAt:date??undefined,expectedVersion:target.sourceEventCount,requestId:crypto.randomUUID(),evidenceRef:target.lastEvidenceRef});if(currentClientRef.current!==client)return;const update=(item:LiveInboxConversation)=>item.conversationId===result.thread.conversationId?{...item,...result.thread,followUpAt:result.thread.followUpAt,contact:item.contact??result.thread.contact}:item;setConversations(items=>items.map(update));setRemoteConversations(items=>items.map(update));setOpenedRemote(item=>item?update(item):item);}}/>}
                {canManage&&isOpenConversation(selected)&&timelineReady&&latestInbound?.messageType==='text'&&Boolean(latestInbound.body?.trim())&&<InboxIntentInsight key={draftKey+':'+latestInbound.messageId+':'+(selected.supportContext?.product??'general')} lang={currentLang} canAnalyze={!replySending} onAnalyze={()=>nestAi.classifyMessage(latestInbound.body??'')}/>}
                {selected.supportContext&&<InboxSalesStageControl key={draftKey+':'+selected.supportContext.product} thread={selected} lang={currentLang} canEdit={canManage&&ownThread&&isOpenConversation(selected)&&selected.mode==='human'&&!replySending} onSave={async stage=>{const target=selected;const result=await client.manageThread({conversationId:target.conversationId,action:stage?'set_sales_stage':'clear_sales_stage',salesStage:stage??undefined,expectedVersion:target.sourceEventCount,requestId:crypto.randomUUID(),evidenceRef:target.lastEvidenceRef});if(currentClientRef.current!==client)return;const update=(item:LiveInboxConversation)=>item.conversationId===result.thread.conversationId?{...item,...result.thread,salesStage:result.thread.salesStage,salesStageUpdatedAt:result.thread.salesStageUpdatedAt,contact:item.contact??result.thread.contact}:item;setConversations(items=>items.map(update));setRemoteConversations(items=>items.map(update));setOpenedRemote(item=>item?update(item):item);}}/>}
                  </div>
                </details>
                
          {humanReplyReady&&isOpenConversation(selected)&&canManage&&selected.supportContext?.product==='lumevia'&&currentLang==='pt-BR'&&<LumeviaOperatorHelp key={draftKey} proposalRequest={quickRequest?.scope===draftKey&&quickRequest.tool==='proposal'?quickRequest.sequence:undefined} contextText={timelineReady&&latestInbound?.messageType==='text'?latestInbound.body??'':''} disabled={replySending||Boolean(selectedAttachment)||recordingScope===draftKey} onAttach={file=>{
                        if(selectedScopeRef.current!==draftKey||!replyInputRef.current||replyInputRef.current.disabled)return false;
                        chooseAttachment(file);setToolsScope('');return true;
                      }} onInsert={answer=>{
                        if(selectedScopeRef.current!==draftKey||!replyInputRef.current||replyInputRef.current.disabled)return false;
                        const previous=replyInputRef.current.value;
                        const next=previous.trim()?previous+'\n\n'+answer:answer;
                        if(next.length>4096)return false;
                        invalidateSuggestion();pendingReplyRef.current=null;
                        setDrafts(current=>({...current,[draftKey]:next}));
                        setToolsScope('');
                        return true;
                      }}/>}
                      
        </div>
      </div></div>}
      {selected&&knowledgeOpen?.scope===draftKey&&<div className="connect-chat-sheet-overlay"><div ref={knowledgeDialogRef} role="dialog" aria-modal="true" tabIndex={-1} aria-label={currentLang==='pt-BR'?'Conhecimento':currentLang==='es-ES'?'Conocimiento':'Knowledge'} className="connect-chat-sheet connect-chat-knowledge"><InboxKnowledgePanel key={draftKey+':'+(knowledgeOpen.sourceId??'list')} client={client} conversationId={selected.conversationId} sourceId={knowledgeOpen.sourceId} product={selected.supportContext?.product} candidates={findInboxKnowledgeCandidates(messages)} initialQuestion={knowledgeOpen.sourceId ? (messages.find(m=>m.messageId===messages.find(x=>x.messageId===knowledgeOpen.sourceId)?.replyToMessageId&&m.direction==='inbound')??messages.slice(0,messages.findIndex(m=>m.messageId===knowledgeOpen.sourceId)).reverse().find(m=>m.direction==='inbound'&&m.messageType==='text'))?.body??undefined : undefined} initialAnswer={messages.find(m=>m.messageId===knowledgeOpen.sourceId)?.body??undefined} lang={currentLang} onClose={()=>setKnowledgeOpen(null)}/></div></div>}
      {queueToolsOpen&&<div className="fixed inset-0 z-[80] flex items-end justify-center bg-black/65 p-2 sm:items-center" onClick={e=>{if(e.target===e.currentTarget)setQueueToolsOpen(false);}}>
        <div ref={queueToolsRef} role="dialog" aria-modal="true" tabIndex={-1} aria-label={currentLang==='pt-BR'?'Gestão e filtros':currentLang==='es-ES'?'Gestión y filtros':'Management and filters'} className="flex max-h-[min(82dvh,44rem)] min-h-0 w-full max-w-md flex-col overflow-hidden rounded-2xl border border-[#486070] bg-[#1C1A28] shadow-2xl">
          <div className="flex shrink-0 items-center justify-between border-b connect-divider px-4 py-2"><h2 className="text-sm font-semibold text-[#EAF4F8]">{currentLang==='pt-BR'?'Gestão e filtros':currentLang==='es-ES'?'Gestión y filtros':'Management and filters'}</h2><button type="button" aria-label={currentLang==='pt-BR'?'Fechar':currentLang==='es-ES'?'Cerrar':'Close'} onClick={()=>setQueueToolsOpen(false)} className="connect-focus grid size-10 place-items-center rounded-lg text-[#DCD0FF]"><X size={20}/></button></div>
          <div className="connect-inbox-scroll min-h-0 flex-1 overflow-y-auto overscroll-contain p-3">
              <h2 className="text-sm font-semibold text-[#F4F3FA]">{ui.queue}</h2>{supervisorAllowed&&<InboxSupervisorOverview key={queuePreferenceKey} client={client} lang={currentLang} onQueue={queue=>{setQueueFocus(queue);setOwnershipFilter('all');setFilter('all');setSalesFilter('');setFollowUpOnly(false);setQuery('');setSelectedId('');setQueueToolsOpen(false);}}/>}<div className="mt-2 grid grid-cols-[minmax(0,1fr)_minmax(0,1fr)] gap-2"><select aria-label={currentLang==='pt-BR'?'Fila de atendimento':currentLang==='es-ES'?'Cola de atención':'Support queue'} value={queueFocus} onChange={e=>{const next=e.target.value;setQueueFocus(next);setSelectedId('');try{localStorage.setItem(queuePreferenceKey,next);}catch{}}} className="min-w-0 rounded-lg border border-[#51456A] bg-[#12121B] p-2 text-xs text-[#EAF4F8]"><option value="all">{currentLang==='pt-BR'?'Todas as filas':currentLang==='es-ES'?'Todas las colas':'All queues'}</option>{(!authorizedQueues||authorizedQueues.includes('general'))&&<option value="general">{currentLang==='pt-BR'?'Fila geral':currentLang==='es-ES'?'Cola general':'General queue'}</option>}{Object.entries(SUPPORT_PRODUCTS).filter(([id])=>!authorizedQueues||authorizedQueues.includes(id)).map(([id,name])=><option key={id} value={id}>{name}</option>)}</select><select aria-label={currentLang==='pt-BR'?'Responsável':currentLang==='es-ES'?'Responsable':'Assignee'} value={ownershipFilter} onChange={e=>{setOwnershipFilter(e.target.value as 'all'|'mine'|'unassigned');setSelectedId('');}} className="min-w-0 rounded-lg border border-[#51456A] bg-[#12121B] p-2 text-xs text-[#EAF4F8]"><option value="all">{currentLang==='pt-BR'?'Todos':currentLang==='es-ES'?'Todos':'Everyone'}</option><option value="mine">{currentLang==='pt-BR'?'Meus atendimentos':currentLang==='es-ES'?'Mis atenciones':'Assigned to me'}</option><option value="unassigned">{currentLang==='pt-BR'?'Sem responsável':currentLang==='es-ES'?'Sin responsable':'Unassigned'}</option></select></div><p className="mt-1 text-[10px] text-[#C2BED0]">{currentLang==='pt-BR'?'Preferência de visualização neste dispositivo':currentLang==='es-ES'?'Preferencia de vista en este dispositivo':'View preference on this device'}</p><div className="mt-2 grid grid-cols-3 gap-1 rounded-lg border border-[#51456A] bg-[#101D29] p-2" aria-label={currentLang==='pt-BR'?'Resumo das conversas carregadas':currentLang==='es-ES'?'Resumen de conversaciones cargadas':'Loaded conversations overview'}>{[[loadedOpen.length,currentLang==='pt-BR'?'Abertos':currentLang==='es-ES'?'Abiertos':'Open'],[loadedPending,currentLang==='pt-BR'?'Sem responsável':currentLang==='es-ES'?'Sin responsable':'Unassigned'],[loadedMine,currentLang==='pt-BR'?'Comigo':currentLang==='es-ES'?'Conmigo':'Mine']].map(([count,label])=><div key={String(label)} className="min-w-0 text-center"><p className="text-base font-semibold tabular-nums text-[#EAF4F8]">{count}</p><p className="text-[10px] leading-4 text-[#C2BED0]">{label}</p></div>)}</div><p className="mt-1 text-[10px] text-[#C2BED0]">{currentLang==='pt-BR'?'Resumo das conversas carregadas, não do total da organização.':currentLang==='es-ES'?'Resumen de las conversaciones cargadas, no del total de la organización.':'Loaded conversations only, not organization totals.'}</p><button type="button" aria-pressed={followUpOnly} onClick={()=>{setFollowUpOnly(x=>!x);setSelectedId('');setFilter('all');setOwnershipFilter('all');}} className={`mt-2 flex min-h-10 w-full items-center justify-between rounded-lg border px-3 text-xs ${followUpOnly?'border-[#A78B52] bg-[#302B1F]':'border-[#51456A] bg-[#101D29]'} text-[#F3D799]`}><span>{currentLang==='pt-BR'?'Retornos vencidos':currentLang==='es-ES'?'Seguimientos vencidos':'Overdue follow-ups'}</span><span className="font-semibold tabular-nums">{loadedDue}</span></button><details className="mt-2 rounded-lg border border-[#51456A] p-2 text-xs"><summary className="cursor-pointer text-[#B8CFDC]">{currentLang==='pt-BR'?'Etapas comerciais':currentLang==='es-ES'?'Etapas comerciales':'Sales stages'}</summary><div className="mt-2 grid grid-cols-2 gap-1">{INBOX_SALES_STAGES.map(stage=><button type="button" key={stage} aria-pressed={salesFilter===stage} onClick={()=>{setSalesFilter(x=>x===stage?'':stage);setSelectedId('');setFollowUpOnly(false);setOwnershipFilter('all');setFilter('all');}} className={`flex min-h-10 items-center justify-between gap-1 rounded-lg border px-2 text-left ${salesFilter===stage?'border-[#B49AFF] bg-[#32274A]':'border-[#51456A]'} text-[#B8CFDC]`}><span>{inboxSalesLabel(stage,currentLang)}</span><strong className="tabular-nums">{loadedQueue.filter(item=>item.salesStage===stage).length}</strong></button>)}</div><p className="mt-1 text-[10px] text-[#C2BED0]">{currentLang==='pt-BR'?'Conversas carregadas · registros manuais, não receita.':currentLang==='es-ES'?'Conversaciones cargadas · registros manuales, no ingresos.':'Loaded conversations · manual records, not revenue.'}</p></details>

            <div className="mt-3"><InboxPushControls session={session} language={currentLang}/></div>
          </div>
          <div className="shrink-0 border-t connect-divider p-3 pb-[max(12px,env(safe-area-inset-bottom))]"><button type="button" onClick={()=>setQueueToolsOpen(false)} className="connect-accent-button min-h-11 w-full rounded-lg text-sm font-semibold">{currentLang==='pt-BR'?'Ver conversas':currentLang==='es-ES'?'Ver conversaciones':'View conversations'}</button></div>
        </div>
      </div>}
      {assignmentDialog&&<div className="fixed inset-0 z-[80] flex items-end justify-center bg-black/60 p-3 sm:items-center" onClick={e=>{if(e.target===e.currentTarget&&!assignmentBusy)setAssignmentDialog(null);}}><div ref={assignmentDialogRef} role="dialog" aria-modal="true" tabIndex={-1} aria-label={currentLang==='pt-BR'?'Definir atendimento':currentLang==='es-ES'?'Definir atención':'Set conversation'} className="w-full max-w-md rounded-2xl border border-[#486070] bg-[#1C1A28] p-4 text-[#EAF4F8] shadow-2xl"><div className="flex items-center justify-between gap-2"><h3 className="font-semibold">{assignmentDialog.kind==='transfer_queue'?(currentLang==='pt-BR'?'Transferir para fila':currentLang==='es-ES'?'Transferir a cola':'Transfer to queue'):assignmentDialog.kind==='claim'?(currentLang==='pt-BR'?'Assumir atendimento':currentLang==='es-ES'?'Asumir atención':'Claim conversation'):(currentLang==='pt-BR'?'Definir aplicativo':currentLang==='es-ES'?'Definir aplicación':'Set product')}</h3><button type="button" disabled={assignmentBusy} onClick={()=>setAssignmentDialog(null)} aria-label={t.close} className="grid h-10 w-10 place-items-center"><X size={18}/></button></div><p className="my-2 text-xs leading-5 text-[#B8CFDC]">{assignmentDialog.kind==='transfer_queue'?(currentLang==='pt-BR'?'A conversa ficará na fila escolhida, sem responsável, com histórico preservado. Nenhuma mensagem será enviada ao cliente.':currentLang==='es-ES'?'La conversación queda en la cola elegida sin responsable, con historial conservado. No se envía ningún mensaje.':'The conversation moves to the selected queue unassigned, preserving history. No message is sent.'):currentLang==='pt-BR'?'Escolha o aplicativo para organizar os atalhos e o conhecimento. Seu rascunho será preservado; nenhuma mensagem será enviada nesta etapa.':currentLang==='es-ES'?'Elige la aplicación para organizar atajos y conocimiento. Tu borrador se conserva; no se envía ningún mensaje.':'Choose the product to organize shortcuts and knowledge. Your draft is preserved; no message is sent yet.'}</p><label className="block text-xs font-medium">{currentLang==='pt-BR'?'Aplicativo do atendimento':currentLang==='es-ES'?'Aplicación de atención':'Support product'}<select value={productChoice} disabled={assignmentBusy} onChange={e=>setProductChoice(e.target.value as SupportContext['product']|'')} className="mt-2 w-full rounded-xl border border-[#51456A] bg-[#12121B] p-3 text-base"><option value="" disabled={assignmentDialog.kind!=='transfer_queue'&&(Boolean(assignmentDialog.target.supportContext)||assignmentDialog.kind==='classify_product')}>{assignmentDialog.kind==='transfer_queue'?(currentLang==='pt-BR'?'Fila geral':currentLang==='es-ES'?'Cola general':'General queue'):currentLang==='pt-BR'?'A identificar':currentLang==='es-ES'?'Por identificar':'To identify'}</option>{Object.entries(SUPPORT_PRODUCTS).filter(([id])=>assignmentDialog.kind==='transfer_queue'||!authorizedQueues||authorizedQueues.includes(id)).map(([id,name])=><option key={id} value={id}>{name}</option>)}</select></label>{assignmentDialog.kind!=='transfer_queue'&&assignmentDialog.target.assignedTo?.type==='user'&&assignmentDialog.target.assignedTo.ref!==session.context.user.uid&&<p className="mt-2 text-xs text-[#F3D799]">{currentLang==='pt-BR'?'Este atendimento já possui responsável. Solicite uma transferência à equipe.':currentLang==='es-ES'?'Esta atención ya tiene responsable. Solicita una transferencia.':'This conversation already has an owner. Request a transfer.'}</p>}{assignmentError&&<p role="alert" className="mt-2 text-xs text-[#FFD0D5]">{assignmentError}</p>}<button type="button" disabled={assignmentBusy||assignmentDialog.kind==='classify_product'&&!productChoice||assignmentDialog.kind!=='transfer_queue'&&assignmentDialog.target.assignedTo?.type==='user'&&assignmentDialog.target.assignedTo.ref!==session.context.user.uid} onClick={()=>void saveAssignment()} className="connect-accent-button mt-4 min-h-11 w-full rounded-xl px-3 font-semibold disabled:opacity-40">{assignmentBusy?'…':assignmentDialog.kind==='transfer_queue'?(currentLang==='pt-BR'?'Confirmar transferência':currentLang==='es-ES'?'Confirmar transferencia':'Confirm transfer'):assignmentDialog.kind==='claim'?(currentLang==='pt-BR'?'Assumir e continuar':currentLang==='es-ES'?'Asumir y continuar':'Claim and continue'):(currentLang==='pt-BR'?'Salvar aplicativo':currentLang==='es-ES'?'Guardar aplicación':'Save product')}</button></div></div>}
      {(messageMenu||threadMenu)&&(
        <div className="fixed inset-0 z-[70] flex items-end justify-center bg-black/55 p-3 backdrop-blur-[2px] sm:items-center" onClick={e=>{if(e.target===e.currentTarget)closeActionMenu();}}>
          <button type="button" tabIndex={-1} aria-label={t.close} className="absolute inset-0 cursor-default" onPointerDown={()=>{backdropPressed.current=true;}} onClick={()=>{if(backdropPressed.current){backdropPressed.current=false;closeActionMenu();}}}/>
          <div ref={actionDialogRef} role="dialog" aria-modal="true" tabIndex={-1} aria-label={currentLang==='pt-BR'?'Ações':currentLang==='es-ES'?'Acciones':'Actions'} className="relative z-10 max-h-[min(80dvh,36rem)] w-full max-w-sm overflow-y-auto overscroll-contain rounded-2xl border border-[#486070] bg-[#1C1A28] p-3 pb-[max(12px,env(safe-area-inset-bottom))] shadow-2xl">
            <div className="flex items-center justify-between gap-2 border-b border-[#344B5D] pb-2">
              <h3 className="text-sm font-semibold text-[#EAF4F8]">{threadMenu?(currentLang==='pt-BR'?'Ações da conversa':currentLang==='es-ES'?'Acciones de conversación':'Conversation actions'):(currentLang==='pt-BR'?'Ações da mensagem':currentLang==='es-ES'?'Acciones del mensaje':'Message actions')}</h3>
              <button type="button" aria-label={t.close} onClick={closeActionMenu} className="connect-focus grid h-10 w-10 place-items-center rounded-lg text-[#DCD0FF] hover:bg-white/10"><X size={19}/></button>
            </div>
            {threadMenu? <div className="space-y-1 pt-2">
              <p className="truncate px-2 text-xs text-[#C2BED0]">{contactTitle(threadMenu,t.unidentified)}</p>
              <button type="button" className="connect-focus flex min-h-11 w-full items-center gap-2 rounded-lg px-2 text-sm text-[#EAF4F8] hover:bg-white/10" onClick={()=>{setOpenedRemote(threadMenu);setSelectedId(threadMenu.conversationId);setShowContext(false);closeActionMenu();}}><MessageSquareText size={16}/>{currentLang==='pt-BR'?'Abrir conversa':currentLang==='es-ES'?'Abrir conversación':'Open conversation'}</button>
              {threadMenu.contact?.phone&&<button type="button" className="connect-focus flex min-h-11 w-full items-center gap-2 rounded-lg px-2 text-sm text-[#EAF4F8] hover:bg-white/10" onClick={()=>{const phone=threadMenu.contact!.phone!;closeActionMenu();void navigator.clipboard.writeText(phone).then(()=>setNotice(currentLang==='pt-BR'?'Número copiado.':currentLang==='es-ES'?'Número copiado.':'Number copied.')).catch(()=>setError('CLIPBOARD_UNAVAILABLE'));}}><Copy size={16}/>{currentLang==='pt-BR'?'Copiar número':currentLang==='es-ES'?'Copiar número':'Copy number'}</button>}
              {canManage&&availableInboxThreadActions(threadMenu.status).map(action=><button key={action} type="button" disabled={threadActing||replySending} onClick={()=>{const target=threadMenu;closeActionMenu();void runThreadAction(action,target);}} className="connect-focus flex min-h-11 w-full items-center gap-2 rounded-lg px-2 text-sm text-[#EAF4F8] hover:bg-white/10 disabled:opacity-40"><CheckCircle2 size={16}/>{actionLabel[action]}</button>)}
              {canManage&&isOpenConversation(threadMenu)&&<button type="button" onClick={()=>{const target=threadMenu;closeActionMenu();openAssignment(target,'transfer_queue');}} className="connect-focus flex min-h-11 w-full items-center gap-2 rounded-lg px-2 text-sm text-[#DCD0FF] hover:bg-white/10"><MessageSquareText size={16}/>{currentLang==='pt-BR'?'Transferir para fila':currentLang==='es-ES'?'Transferir a cola':'Transfer to queue'}</button>}<p className="border-t border-[#344B5D] pt-3 text-xs leading-5 text-[#C2BED0]">{currentLang==='pt-BR'?'As ações de organização alteram o atendimento no Connect, não a conversa no aparelho do cliente.':currentLang==='es-ES'?'Las acciones de organización cambian la atención en Connect, no el chat del cliente.':'Organization actions change the Connect inbox, not the customer chat.'}</p>
            </div>:selected&&(()=>{const message=messages.find(item=>item.messageId===messageMenu);if(!message)return null;if(selectMessageText&&message.body){const body=message.body;const label=currentLang==='pt-BR'?'Selecionar trecho':currentLang==='es-ES'?'Seleccionar fragmento':'Select text';return <div className="space-y-3 pt-3"><p className="text-xs text-[#B8CFDC]">{currentLang==='pt-BR'?'Selecione o trecho desejado no texto abaixo. A mensagem original não será alterada.':currentLang==='es-ES'?'Selecciona el fragmento deseado. El mensaje original no se modifica.':'Select the desired passage. The original message is unchanged.'}</p><textarea ref={selectableTextRef} value={body} readOnly aria-label={label} onSelect={e=>{setCopyRange({start:e.currentTarget.selectionStart,end:e.currentTarget.selectionEnd});setCopyFeedback('');}} rows={Math.min(8,Math.max(3,Math.ceil(body.length/45)))} className="w-full select-text resize-y rounded-xl border border-[#51456A] bg-[#12121B] p-3 text-base leading-6 text-[#E8EFF5]"/><div className="flex flex-wrap gap-2"><button type="button" onClick={()=>{selectableTextRef.current?.focus();selectableTextRef.current?.select();setCopyRange({start:0,end:body.length});}} className="min-h-10 rounded-lg border border-[#51456A] px-3 text-xs">{currentLang==='pt-BR'?'Selecionar tudo':currentLang==='es-ES'?'Seleccionar todo':'Select all'}</button><button type="button" disabled={copyRange.start===copyRange.end} onClick={()=>void navigator.clipboard.writeText(body.slice(copyRange.start,copyRange.end)).then(()=>setCopyFeedback(currentLang==='pt-BR'?'Trecho copiado.':currentLang==='es-ES'?'Fragmento copiado.':'Selection copied.')).catch(()=>setCopyFeedback(currentLang==='pt-BR'?'Use a opção Copiar do seu dispositivo.':currentLang==='es-ES'?'Usa la opción Copiar del dispositivo.':'Use your device’s Copy option.'))} className="connect-accent-button min-h-10 rounded-lg px-3 text-xs font-semibold disabled:opacity-40">{currentLang==='pt-BR'?'Copiar trecho':currentLang==='es-ES'?'Copiar fragmento':'Copy selection'}</button><button type="button" onClick={()=>{setSelectMessageText(false);setCopyFeedback('');}} className="min-h-10 rounded-lg border border-[#51456A] px-3 text-xs">{currentLang==='pt-BR'?'Voltar às ações':currentLang==='es-ES'?'Volver a acciones':'Back to actions'}</button></div>{copyFeedback&&<p role="status" className="text-xs text-[#DCD0FF]">{copyFeedback}</p>}</div>;}return <div className="space-y-2 pt-2">
              <p className="max-h-20 overflow-hidden break-words rounded-lg bg-[#192635] px-3 py-2 text-xs text-[#B8CFDC]">{inboxMessageLabel(message,currentLang)}</p>
                                  {canManage&&humanReplyReady&&isOpenConversation(selected)&&message.channel==='whatsapp'&&message.messageType!=='reaction'&&message.deliveryStatus!=='failed'&&message.deliveryStatus!=='queued'&&<>
                                    <div className="flex flex-wrap gap-1" aria-label={msgText.react}>{['👍','❤️','😂','😮','😢','🙏'].map(emoji=><button key={emoji} type="button" disabled={reactionBusy||replySending} aria-label={msgText.react+' '+emoji} onClick={()=>{closeActionMenu();void reactToMessage(message,emoji);}} className="connect-focus min-h-10 min-w-10 rounded-lg text-xl hover:bg-white/10 disabled:opacity-40">{emoji}</button>)}</div>
                                    <button type="button" disabled={replySending||Boolean(selectedAttachment)} onClick={()=>{selectReplyTarget(message);replyInputRef.current?.focus();}} className="connect-focus flex min-h-10 w-full items-center gap-2 rounded-lg px-2 text-sm text-[#EAF4F8] hover:bg-white/10"><Reply size={16}/>{msgText.reply}</button>
                                    {message.direction==='inbound'&&<button type="button" disabled={replySending||aiSuggesting||Boolean(selectedAttachment)||recordingScope===draftKey} onClick={()=>{closeActionMenu();void suggestReply(message,true);}} className="connect-focus flex min-h-11 w-full items-center gap-2 rounded-lg border border-[#B49AFF]/20 bg-[#17313D] px-2 text-sm font-semibold text-[#DCD0FF] hover:bg-[#224555] disabled:opacity-40"><Sparkles size={16}/>{currentLang==='pt-BR'?'Responder com IA':currentLang==='es-ES'?'Responder con IA':'Reply with AI'}</button>}
                                  </>}
                                  {canManage&&message.direction==='outbound'&&message.messageType==='text'&&message.body&&['sent','delivered','read'].includes(message.deliveryStatus)&&selected.supportContext&&<button type="button" onClick={()=>{setKnowledgeOpen({scope:draftKey,sourceId:message.messageId});closeActionMenu();}} className="connect-focus flex min-h-10 w-full items-center gap-2 rounded-lg px-2 text-sm text-[#DCD0FF]"><Sparkles size={16}/>{currentLang==='pt-BR'?'Salvar como conhecimento':currentLang==='es-ES'?'Guardar como conocimiento':'Save as knowledge'}</button>}
                                  {message.body&&<button type="button" onClick={()=>{setCopyRange({start:0,end:0});setCopyFeedback('');setSelectMessageText(true);}} className="connect-focus flex min-h-10 w-full items-center gap-2 rounded-lg px-2 text-sm text-[#EAF4F8] hover:bg-white/10"><MessageSquareText size={16}/>{currentLang==='pt-BR'?'Selecionar trecho':currentLang==='es-ES'?'Seleccionar fragmento':'Select text'}</button>}
                                  {message.body&&<button type="button" onClick={()=>{closeActionMenu();void navigator.clipboard.writeText(message.body!).then(()=>{setNotice(currentLang==='pt-BR'?'Mensagem copiada.':currentLang==='es-ES'?'Mensaje copiado.':'Message copied.');}).catch(()=>setError('CLIPBOARD_UNAVAILABLE'));}} className="connect-focus flex min-h-10 w-full items-center gap-2 rounded-lg px-2 text-sm text-[#EAF4F8] hover:bg-white/10"><Copy size={16}/>{msgText.copy}</button>}
                                  {message.channel==='whatsapp'&&message.direction==='outbound'&&message.messageType==='text'&&canManage&&humanReplyReady&&isOpenConversation(selected)&&!['failed','queued'].includes(message.deliveryStatus)&&<button type="button" disabled={replySending||Boolean(selectedAttachment)} onClick={()=>{selectReplyTarget(message);replyInputRef.current?.focus();}} className="connect-focus flex min-h-11 w-full items-center gap-2 rounded-lg px-2 text-sm text-[#EAF4F8] hover:bg-white/10"><Reply size={16}/>{currentLang==='pt-BR'?'Enviar correção em nova mensagem':currentLang==='es-ES'?'Enviar corrección en otro mensaje':'Send correction as new message'}</button>}
                                
              {message.direction==='outbound'&&<p className="border-t border-[#344B5D] pt-3 text-xs leading-5 text-[#C2BED0]">{currentLang==='pt-BR'?'A API oficial do WhatsApp não permite editar ou excluir uma mensagem já enviada para todos.':currentLang==='es-ES'?'La API oficial de WhatsApp no permite editar ni eliminar mensajes enviados para todos.':'The official WhatsApp API cannot edit or delete sent messages for everyone.'}</p>}
            </div>;})()}
          </div>
        </div>
      )}

      {showContext && selected && (
        <div ref={contextDialogRef} tabIndex={-1} className="fixed inset-0 z-50 flex items-end justify-end bg-black/55 p-3 backdrop-blur-[2px] connect-context-overlay" role="dialog" aria-modal="true" aria-label={t.context}>
          <button type="button" tabIndex={-1} className="absolute inset-0 cursor-default" onClick={() => setShowContext(false)} aria-label={t.close} />
          <aside className="connect-context-drawer connect-surface-raised relative z-10 h-[min(75dvh,38rem)] w-full overflow-hidden rounded-[20px] sm:max-w-[380px]">
            {contextPanel}
          </aside>
        </div>
      )}
    </div>
  );
};
