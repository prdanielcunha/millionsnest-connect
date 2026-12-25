import {parseWhatsAppCreditQuestion,readWhatsAppCredits,type CreditReply} from './whatsappConnectCredits';
import type { MusicScaleAttendanceHttpTool } from './musicScaleAttendanceHttpTool';
import { attendanceCopy, attendancePrompt, type AttendanceAction } from './whatsappAttendance';
import { createHash } from 'node:crypto';
import type { MusicScaleHistoryHttpTool } from './musicScaleHistoryHttpTool';
import { renderScaleHistory, scaleHistoryReply, type ScaleHistoryAction } from './whatsappScaleHistory';
import type { WhatsAppMusicDialogueStore } from './whatsappMusicDialogue';
import { understandConnectQuestion, questionGuidance, musicScheduleShortcut, normalizeQuestion, resolveConnectSongRequest, requestsWhatsAppLink } from './connectQuestionUnderstanding';
import {
  buildWhatsAppChannelLinkUrl,
  createWhatsAppChannelLinkToken,
  deriveWhatsAppChannelIdentityRef,
  verifyWhatsAppChannelLinkToken,
} from '../channels/channelIdentityLink';
import type {
  WhatsAppChannelIdentityBindingStore,
} from '../channels/firestoreWhatsAppChannelIdentityBindingStore';
import type { WhatsAppConnectionRegistry } from '../channels/whatsappConnectionRegistry';
import type { WhatsAppNormalizedEvent } from '../channels/whatsappOfficial';
import {
  createConversationIdFromChannelIdentity,
  type ConnectMessageContentRecord,
  type ConnectMessageContentStore,
} from '../inbox/messageContentStore';
import type { WhatsAppAssistReplyService } from '../inbox/whatsappAssistReplyService';
import {
  type ConnectCoreResponse,
  type ConnectCoreIntent,
  type ConnectCoreService,
} from './connectCore';
import {
  FirebaseCustomTokenExchanger,
  HubChannelGrantError,
  type HubChannelGrantHttpClient,
} from './hubChannelGrantHttpClient';

type InboundMessage = Extract<WhatsAppNormalizedEvent, { kind: 'message' }>;

type SupportedLocale = 'pt-BR' | 'en-US' | 'es-ES';

function digest(value: string): string {
  return createHash('sha256').update(value).digest('hex').slice(0, 32);
}

function requestId(kind: 'link' | 'answer', providerMessageId: string): string {
  return `wa-assist-${kind}-${digest(providerMessageId)}`;
}

export function localeFromText(text: string): SupportedLocale {
  const normalized = text
    .normalize('NFD')
    .replace(/[\u0300-\u036f]/g, '')
    .trim()
    .toLowerCase();

  if (
    /\b(hello|hi|good morning|good afternoon|what|my|next|schedules?|songs|playing|confirmed|attendance|chords|chart)\b/.test(normalized)
  ) return 'en-US';
  if (
    /\b(hola|buenos dias|buenas tardes|buenas noches|cual|mi|canciones|asistencia|estoy|turnos?|necesito|puedes)\b/.test(normalized)
  ) return 'es-ES';
  return 'pt-BR';
}

function linkPrompt(locale: SupportedLocale, link: string): string {
  if (locale === 'en-US') {
    return [
      'To access your MusicScale information here, securely link this WhatsApp to your MillionsNest account:',
      link,
      '',
      'Sign in with the account you use for MusicScale and choose your organization. If you are new, ask your team leader for an invitation. This link expires in 15 minutes.',
    ].join('\n');
  }
  if (locale === 'es-ES') {
    return [
      'Para consultar tu información de MusicScale por aquí, vincula de forma segura este WhatsApp a tu cuenta MillionsNest:',
      link,
      '',
      'Inicia sesión con tu cuenta de MusicScale y elige tu organización. Si eres nuevo, pide una invitación a tu líder. Este enlace vence en 15 minutos.',
    ].join('\n');
  }
  return [
    'Para consultar informações do seu MusicScale por aqui, vincule com segurança este WhatsApp à sua conta MillionsNest:',
    link,
    '',
    'Entre com a conta que você usa no MusicScale e escolha sua organização. Se ainda não participa, peça o convite ao líder da sua equipe. O link expira em 15 minutos.',
  ].join('\n');
}

function object(value: unknown): Record<string, unknown> | null {
  return value && typeof value === 'object' && !Array.isArray(value)
    ? value as Record<string, unknown>
    : null;
}

function safeText(value: unknown, max = 240): string {
  return typeof value === 'string'
    ? value.replace(/[\r\n\t]+/g, ' ').trim().slice(0, max)
    : '';
}

function trustedMusicScaleDeepLink(value: string | undefined): string {
  if (!value) return '';
  try {
    const url = new URL(value, 'https://musicscale.millionsnest.com');
    if (url.origin !== 'https://musicscale.millionsnest.com' || url.username || url.password) return '';
    return url.toString();
  } catch {
    return '';
  }
}

function formatSongReply(data: Record<string, unknown>, song: NonNullable<ReturnType<typeof resolveConnectSongRequest>>, locale: SupportedLocale): string | null {
  if (!data.schedule) return null;
  const songs = Array.isArray(data.repertoire) ? data.repertoire.flatMap(entry => {
    const row = object(entry);
    return row && safeText(row.title, 180) ? [row] : [];
  }) : [];
  const query = normalizeQuestion(song.title);
  const exact = songs.filter(row => normalizeQuestion(safeText(row.title, 180)) === query);
  const matches = exact.length || !query ? exact : songs.filter(row =>
    normalizeQuestion(safeText(row.title, 180)).includes(query));
  const copy = {
    'pt-BR': { absent: 'Não encontrei essa música no repertório da escala consultada.', several: 'Encontrei mais de uma música. Qual título você quer?', key: 'Tom marcado', noKey: 'Ainda não há um tom cadastrado para essa música.', lyrics: 'Letra', chart: 'Cifra', available: 'disponível na escala do MusicScale', missing: 'ainda não cadastrada' },
    'en-US': { absent: 'I could not find that song in this schedule.', several: 'I found more than one song. Which title do you want?', key: 'Scheduled key', noKey: 'No key is saved for this song yet.', lyrics: 'Lyrics', chart: 'Chart', available: 'available in your MusicScale schedule', missing: 'unavailable' },
    'es-ES': { absent: 'No encontré esa canción en el repertorio del turno.', several: 'Encontré más de una canción. ¿Qué título buscas?', key: 'Tono programado', noKey: 'Todavía no hay un tono guardado para esa canción.', lyrics: 'Letra', chart: 'Cifra', available: 'disponible en el turno de MusicScale', missing: 'aún sin registrar' },
  }[locale];
  if (!matches.length) return copy.absent;
  if (matches.length > 1) {
    return [copy.several, ...matches.slice(0, 5).map(row =>
      [safeText(row.title, 180), safeText(row.artist, 100)].filter(Boolean).join(' · '))].join('\n');
  }
  const row = matches[0];
  const title = safeText(row.title, 180);
  const key = safeText(row.scheduledKey, 24);
  if (song.view === 'key') return key ? `${title} — ${copy.key}: ${key}` : `${title} — ${copy.noKey}`;
  const available = song.view === 'lyrics' ? row.hasLyrics === true : row.hasChords === true;
  return `${title} — ${copy[song.view]} ${available ? copy.available : copy.missing}.`;
}

function formatCoreResponse(response: ConnectCoreResponse, locale: SupportedLocale, question: string): string {
  const summary = safeText(response.humanSummary, 700) ||
    (locale === 'en-US'
      ? 'I finished the request.'
      : locale === 'es-ES'
        ? 'Terminé la solicitud.'
        : 'Concluí a consulta.');

  if (response.status !== 'success') return summary;

  const lines = [summary];
  const data = object(response.data);

  if (response.intent === 'get_next_schedule' && data && Array.isArray(data.schedules)) {
    for (const entry of data.schedules.slice(0, 10)) {
      const schedule = object(entry);
      if (!schedule) continue;
      const date = safeText(schedule.date, 32);
      const time = safeText(schedule.time, 32);
      const roles = Array.isArray(schedule.functionNames)
        ? schedule.functionNames.map(value => safeText(value, 60)).filter(Boolean).slice(0, 4)
        : [];
      const link = trustedMusicScaleDeepLink(safeText(schedule.deepLink, 500));
      lines.push('', [date.split('-').reverse().join('/'), time, ...roles].filter(Boolean).join(' · '));
      if (link) lines.push(link);
    }
    if (data.moreSchedules === true) lines.push('', 'https://musicscale.millionsnest.com/scales');
  } else if (response.intent === 'get_next_schedule' && data) {
    const date = safeText(data.date, 32);
    const time = safeText(data.time, 32);
    const functionNames = Array.isArray(data.functionNames)
      ? data.functionNames.map((value) => safeText(value, 80)).filter(Boolean).slice(0, 8)
      : [];
    if (date || time) {
      lines.push('', [date, time].filter(Boolean).join(' · '));
    }
    if (functionNames.length > 0) {
      lines.push(functionNames.join(' · '));
    }
  }

  const songRequest = resolveConnectSongRequest(question);
  if (response.intent === 'get_next_schedule_repertoire' && data && songRequest) {
    const songReply = formatSongReply(data, songRequest, locale);
    if (songReply) lines[0] = songReply;
  } else if (response.intent === 'get_next_schedule_repertoire' && data) {
    const repertoire = Array.isArray(data.repertoire) ? data.repertoire : [];
    const songs = repertoire
      .slice(0, 20)
      .flatMap((entry, index) => {
        const song = object(entry);
        if (!song) return [];
        const title = safeText(song.title, 160);
        if (!title) return [];
        const key = safeText(song.scheduledKey, 24);
        return [`${index + 1}. ${title}${key ? ` — ${key}` : ''}`];
      });
    if (songs.length > 0) lines.push('', ...songs);
  }

  if (response.intent === 'get_next_schedule_presence' && data) {
    const presence = object(data.presence);
    const status = safeText(presence?.status, 32);
    const labels: Record<SupportedLocale, Record<string, string>> = {
      'pt-BR': {
        pending: 'Presença: pendente',
        accepted: 'Presença: confirmada',
        maybe: 'Presença: talvez',
        declined: 'Presença: não vou',
        mixed: 'Presença: respostas divergentes',
      },
      'en-US': {
        pending: 'Attendance: pending',
        accepted: 'Attendance: confirmed',
        maybe: 'Attendance: maybe',
        declined: 'Attendance: cannot attend',
        mixed: 'Attendance: mixed responses',
      },
      'es-ES': {
        pending: 'Asistencia: pendiente',
        accepted: 'Asistencia: confirmada',
        maybe: 'Asistencia: tal vez',
        declined: 'Asistencia: no asistiré',
        mixed: 'Asistencia: respuestas diferentes',
      },
    };
    if (status && labels[locale][status]) lines.push('', labels[locale][status]);
  }

  if (response.actorFirstName) lines[0] = `${response.actorFirstName}, ${lines[0]}`;

  const deepLink = trustedMusicScaleDeepLink(response.deepLink);
  if (deepLink) {
    const label = locale === 'en-US'
      ? 'Open in MusicScale'
      : locale === 'es-ES'
        ? 'Abrir en MusicScale'
        : 'Abrir no MusicScale';
    lines.push('', `${label}: ${deepLink}`);
  }

  return lines.join('\n').slice(0, 4096);
}

function supportedForWhatsApp(intent: ConnectCoreIntent): boolean {
  return intent === 'get_next_schedule' ||
    intent === 'get_next_schedule_repertoire' ||
    intent === 'get_next_schedule_presence' ||
    intent === 'get_next_schedule_chart';
}

import {previewWhatsAppOwnCount,isOwnCountTextCandidate} from './whatsappFinanceCountAdvisory';
import type {CanonicalContextProvider} from './connectCore';

export class WhatsAppAssistOrchestrator {
  private readonly now: () => Date;

  constructor(private readonly options: {
    registry: WhatsAppConnectionRegistry;
    bindingStore: WhatsAppChannelIdentityBindingStore;
    messageStore: ConnectMessageContentStore;
    hubClient: HubChannelGrantHttpClient;
    tokenExchanger: FirebaseCustomTokenExchanger;
    core: ConnectCoreService;
    replyService: WhatsAppAssistReplyService;
    linkRootSecret: string;
    publicOrigin: string;
    now?: () => Date;
    musicDialogue?: WhatsAppMusicDialogueStore;
    scaleHistory?: MusicScaleHistoryHttpTool;
    attendance?: MusicScaleAttendanceHttpTool;
    financeCountAdvisory?: { contextProvider:CanonicalContextProvider; fetchImpl?:typeof fetch };
    creditRead?:{hubOrigin:string;contextProvider:CanonicalContextProvider;fetchImpl?:typeof fetch};
    voice?: { download: (phoneNumberId: string, mediaId: string) => Promise<Buffer>; transcribe: (audio: Buffer) => Promise<string> };
    responseGuard?: (event: Extract<WhatsAppNormalizedEvent, { kind: 'message' }>) => Promise<boolean>;
    resumeGuard?: (event: Extract<WhatsAppNormalizedEvent, { kind: 'message' }>) => Promise<boolean>;
    logger?: {
      info(message: string, meta?: Record<string, unknown>): void;
      warn?(message: string, meta?: Record<string, unknown>): void;
      error?(message: string, meta?: Record<string, unknown>): void;
    };
  }) {
    this.now = options.now ?? (() => new Date());
  }

  /** Advisory only. The router must have identified this as a current
   * finance count request; linked Hub identity is revalidated on every call.
   * Do not expose other counters, or authorize a submission here. */
  async previewConnectCredits(event:InboundMessage):Promise<CreditReply|null>{
    if(!this.options.creditRead||event.messageType!=='text'||event.interactiveReply||event.lumeviaAd)return null;
    const evidence=await this.verifyMessage(event);
    if(!evidence||evidence.original.messageType!=='text')return null;
    const text=evidence.original.body??'';
    const question=parseWhatsAppCreditQuestion(text);
    if(!question)return null;
    try{
      const linked=await this.resolveLinkedSession(evidence.connection.organizationId,this.channelIdentity(event));
      if(!linked||linked.session.expiresAt<=+this.now())return null;
      const result=await readWhatsAppCredits({...this.options.creditRead,now:()=>+this.now()},{question,actorUid:linked.session.userId,organizationId:linked.session.organizationId,idToken:linked.idToken,locale:localeFromText(text)});
      if(!result||this.options.responseGuard&&!await this.options.responseGuard(event))return null;
      return {...result,validUntilMs:Math.min(result.validUntilMs,linked.session.expiresAt)};
    }catch{return null;}
  }

  async previewOwnFinanceCount(event:InboundMessage):Promise<string|null>{
    if(!this.options.financeCountAdvisory||!isOwnCountTextCandidate(event.text))return null;
    const evidence=await this.verifyMessage(event);
    if(!evidence)return null;
    try{
      const authorized=await this.resolveLinkedSession(evidence.connection.organizationId,this.channelIdentity(event));
      if(!authorized)return null;
      const locale=localeFromText(event.text);
      const result=await previewWhatsAppOwnCount(this.options.financeCountAdvisory,{idToken:authorized.idToken,actorUid:authorized.session.userId,organizationId:authorized.session.organizationId,text:event.text,locale:locale==='en-US'?'en':locale==='es-ES'?'es':'pt-BR'});
      if(result.kind!=='preview'||result.preview.status==='restate')return null;
      // Fresh thread guard after network calls, before returning any amounts.
      if(this.options.responseGuard&&!await this.options.responseGuard(event))return null;
      const label=[result.entityLabel,result.serviceLabel,result.serviceDate].filter(Boolean).join(' · ');
      const end=locale==='en-US'?'Review only. Nothing has been submitted. Confirm in your authorized NestFinance session:':locale==='es-ES'?'Solo revisión. No se ha registrado nada. Confirma en tu sesión autorizada de NestFinance:':'Somente uma prévia da sua contagem. Nada foi registrado. Confirme na sua sessão autorizada do NestFinance:';
      return label+'\n\n'+result.preview.prompt+'\n\n'+end+' https://nestfinance.millionsnest.com';
    }catch{return null;}
  }

  async prepareVoiceEvents(events: WhatsAppNormalizedEvent[]): Promise<WhatsAppNormalizedEvent[]> {
    const { voice, musicDialogue } = this.options;
    if (!voice || !musicDialogue) return events;
    const prepared: WhatsAppNormalizedEvent[] = [];
    for (const event of events) {
      if (event.kind !== 'message' || event.messageType !== 'audio' || !event.audioMediaId) {
        prepared.push(event);
        continue;
      }
      const evidence = await this.verifyMessage(event);
      if (!evidence) continue;
      const { connection, conversationId } = evidence;
      const scoped = { organizationId: connection.organizationId, conversationId, eventId: digest(event.providerMessageId) };
      const channelIdentityRef = this.channelIdentity(event);
      if (await musicDialogue.readMusicAction(scoped, this.now().getTime())) continue;
      const binding = await this.options.bindingStore.get({ channelOrganizationId: connection.organizationId, channelIdentityRef });
      if (!binding || binding.expiresAtMs <= this.now().getTime()) {
        if (!await musicDialogue.hasMusicScaleContext(scoped)) {
          prepared.push(event);
          continue;
        }
        await this.sendLinkPrompt({
          event, channelOrganizationId: connection.organizationId, conversationId, channelIdentityRef,
          locale: 'pt-BR', voiceSetup: true,
        });
        continue;
      }

      const admitted = await musicDialogue.reserveMusicVoice({
        organizationId: scoped.organizationId, phoneNumberId: event.phoneNumberId, eventId: scoped.eventId,
      }, this.now().getTime());
      if (admitted === 'duplicate') continue;
      if (admitted === 'limit') {
        await this.options.replyService.send({
          ...scoped, requestId: requestId('answer', event.providerMessageId), phoneNumberId: event.phoneNumberId,
          recipientPhone: event.from, text: 'A cota de áudios deste número foi atingida. Envie sua pergunta por texto para continuar.',
        });
        continue;
      }
      let text: string;
      try {
        text = await voice.transcribe(await voice.download(event.phoneNumberId, event.audioMediaId));
      } catch {
        await this.options.replyService.send({
          ...scoped, requestId: requestId('answer', event.providerMessageId), phoneNumberId: event.phoneNumberId,
          recipientPhone: event.from, text: 'Não consegui entender o áudio. Pode escrever sua pergunta ou enviar um áudio de até 30 segundos?',
        });
        continue;
      }
      // Keep the original media envelope as evidence. Only trusted server-side
      // transcription supplies text, which is never added to Inbox history.
      prepared.push({ ...event, text });
    }
    return prepared;
  }

  async afterIngest(events: WhatsAppNormalizedEvent[]): Promise<void> {
    for (const event of events) {
      if (event.kind !== 'message' || (event.messageType !== 'text' && !(this.options.voice && event.messageType === 'audio') && !event.interactiveReply?.id.startsWith('ms:')) || !event.text?.trim()) continue;
      await this.processMessage(event);
    }
  }

  async confirmLink(input: {
    token: string;
    authToken: string;
    targetOrganizationId: string;
  }): Promise<{
    success: true;
    targetOrganizationId: string;
    answerTriggered: boolean;
  }> {
    const payload = verifyWhatsAppChannelLinkToken({
      token: input.token,
      rootSecret: this.options.linkRootSecret,
      nowMs: this.now().getTime(),
    });

    const original = await this.options.messageStore.getByProviderMessageId({
      channel: 'whatsapp',
      providerMessageId: payload.providerMessageId,
    });
    if (!original || !this.originalMatchesLink(original, payload)) {
      throw new Error('WHATSAPP_LINK_EVIDENCE_MISMATCH');
    }

    const grant = await this.options.hubClient.createGrant({
      authToken: input.authToken,
      channelIdentityRef: payload.channelIdentityRef,
      organizationId: input.targetOrganizationId,
    });

    await this.options.bindingStore.put({
      schemaVersion: 1,
      channelOrganizationId: payload.channelOrganizationId,
      channelIdentityRef: payload.channelIdentityRef,
      grantRef: grant.grantRef,
      grantSecret: grant.grantSecret,
      targetOrganizationId: grant.organizationId,
      linkedAtMs: this.now().getTime(),
      expiresAtMs: grant.expiresAt,
    });

    let answerTriggered = false;
    const dialogue = this.options.musicDialogue;
    if (dialogue && original.senderRef && original.recipientRef) {
      const action = await dialogue.readMusicAction({
        organizationId: original.organizationId, conversationId: original.conversationId,
        eventId: digest(original.providerMessageId),
      }, this.now().getTime());
      if (action?.kind === 'query' || action?.kind === 'attendance-preview') {
        const event = {
          kind: 'message' as const, providerMessageId: original.providerMessageId,
          from: original.senderRef, phoneNumberId: original.recipientRef,
          timestamp: String(Math.floor(Date.parse(original.occurredAt) / 1000)),
          messageType: original.messageType, text: original.body ?? (action.kind === 'query' ? action.question : 'responder à escala'),
        };
        if (!this.options.resumeGuard || await this.options.resumeGuard(event)) {
          await this.processMessage(event, action.kind === 'query' ? action : undefined);
          answerTriggered = true;
        }
      }
    } else if (
      original.senderRef &&
      original.recipientRef &&
      original.messageType === 'text' &&
      original.body && !requestsWhatsAppLink(original.body.replace(/\[mn-origin:[^\]]*\]/g, '').trim())
    ) {
      const event = {
        kind: 'message' as const,
        providerMessageId: original.providerMessageId,
        from: original.senderRef,
        phoneNumberId: original.recipientRef,
        timestamp: String(Math.floor(new Date(original.occurredAt).getTime() / 1000)),
        messageType: 'text',
        text: this.options.resumeGuard ? original.body.replace(/\[mn-origin:[^\]]*\]/g, '').trim() : original.body,
      };
      if (!this.options.resumeGuard || await this.options.resumeGuard(event)) {
        await this.processMessage(event);
        answerTriggered = true;
      }
    }

    return {
      success: true,
      targetOrganizationId: grant.organizationId,
      answerTriggered,
    };
  }

  private originalMatchesLink(
    original: ConnectMessageContentRecord,
    payload: ReturnType<typeof verifyWhatsAppChannelLinkToken>,
  ): boolean {
    if (
      original.organizationId !== payload.channelOrganizationId ||
      original.conversationId !== payload.conversationId ||
      original.direction !== 'inbound' ||
      original.channel !== 'whatsapp' ||
      !original.senderRef ||
      !original.recipientRef
    ) return false;

    const identityRef = deriveWhatsAppChannelIdentityRef({
      providerUserId: original.senderRef,
      phoneNumberId: original.recipientRef,
      rootSecret: this.options.linkRootSecret,
    });
    return identityRef === payload.channelIdentityRef;
  }

  private channelIdentity(event: InboundMessage): string {
    return deriveWhatsAppChannelIdentityRef({
      providerUserId: event.from, phoneNumberId: event.phoneNumberId, rootSecret: this.options.linkRootSecret,
    });
  }

  private async verifyMessage(event: InboundMessage) {
    const connection = this.options.registry.resolve(event.phoneNumberId);
    if (!connection) return null;
    const conversationId = createConversationIdFromChannelIdentity({
      organizationId: connection.organizationId, channel: 'whatsapp',
      connectionRef: connection.connectionRef, channelUserId: event.from,
    });
    const original = await this.options.messageStore.getByProviderMessageId({
      channel: 'whatsapp', providerMessageId: event.providerMessageId,
    });
    const age = original ? this.now().getTime() - Date.parse(original.occurredAt) : NaN;
    if (!original || original.organizationId !== connection.organizationId ||
        original.conversationId !== conversationId || original.direction !== 'inbound' ||
        original.senderRef !== event.from || original.recipientRef !== event.phoneNumberId ||
        !Number.isFinite(age) || age < -30_000 || age >= 24 * 3600_000) return null;
    if (this.options.responseGuard && !await this.options.responseGuard(event)) return null;
    return { connection, conversationId, original };
  }

  private async processMessage(event: InboundMessage, confirmed?: { question: string; locale: SupportedLocale }): Promise<void> {
    if (!event.text) return;
    const evidence = await this.verifyMessage(event);
    if (!evidence) return;
    const { connection, conversationId, original } = evidence;
    let locale = confirmed?.locale ?? localeFromText(event.text);
    let question = confirmed?.question ?? musicScheduleShortcut(event.text);
    const channelIdentityRef = this.channelIdentity(event);
    if (!this.options.musicDialogue && requestsWhatsAppLink(question)) {
      await this.sendLinkPrompt({ event, channelOrganizationId: connection.organizationId, conversationId, channelIdentityRef, locale });
      return;
    }
    if (this.options.musicDialogue && !confirmed) {
      let selectionId: string | undefined;
      if (event.interactiveReply) {
        const match = /^ms:([a-f0-9]{32}):[a-z][a-z0-9]*$/.exec(event.interactiveReply.id);
        if (!match) return;
        const parent = await this.options.messageStore.getByProviderMessageId({ channel: 'whatsapp', providerMessageId: event.interactiveReply.parentMessageId });
        const age = parent ? this.now().getTime() - Date.parse(parent.occurredAt) : NaN;
        if (!parent || parent.organizationId !== connection.organizationId || parent.conversationId !== conversationId || parent.direction !== 'outbound' || parent.senderRef !== event.phoneNumberId || parent.recipientRef !== event.from || parent.messageType !== 'ms-menu:ms-' + match[1] || !Number.isFinite(age) || age < -30000 || age >= 15 * 60000) return;
        const history = await this.options.messageStore.listConversation({ organizationId: connection.organizationId, conversationId, limit: 20 });
        const latestOutbound = [...history].reverse().find(message => message.channel === 'whatsapp' && message.direction === 'outbound' && message.senderRef === event.phoneNumberId && message.recipientRef === event.from);
        // Clicking a historical menu after another reply or a product switch cannot authorize a write.
        if (latestOutbound?.providerMessageId !== parent.providerMessageId) return;
        selectionId = event.interactiveReply.id;
      }
      const action = await this.options.musicDialogue.advanceMusicDialogue({
        organizationId: connection.organizationId, conversationId, eventId: digest(event.providerMessageId),
        occurredAt: original.occurredAt, question: event.text, locale, ...(selectionId ? { selectionId } : {}),
      }, this.now().getTime());
      if (!action) return;
      if (action.kind === 'link') {
        await this.sendLinkPrompt({ event, channelOrganizationId: connection.organizationId, conversationId, channelIdentityRef, locale: action.locale });
        return;
      }
      if (action.kind === 'attendance-preview' || action.kind === 'attendance-save') {
        await this.processAttendance(event, action, connection.organizationId, conversationId, channelIdentityRef);
        return;
      }
      if (action.kind === 'history' || action.kind === 'clone') {
        await this.processScaleHistory(event, action, connection.organizationId, conversationId, channelIdentityRef);
        return;
      }
      if (action.kind === 'prompt') {
        await this.options.replyService.send({
          organizationId: connection.organizationId, conversationId,
          requestId: requestId('answer', event.providerMessageId), phoneNumberId: event.phoneNumberId,
          recipientPhone: event.from, text: action.text, ...(action.interactive ? { interactive: action.interactive } : {}),
        });
        return;
      }
      question = action.question;
      locale = action.locale;
    }
    const understanding = understandConnectQuestion(question, true);
    if (!supportedForWhatsApp(understanding.intent)) {
      await this.options.replyService.send({
        organizationId: connection.organizationId, conversationId,
        requestId: requestId('answer', event.providerMessageId),
        phoneNumberId: event.phoneNumberId, recipientPhone: event.from,
        text: questionGuidance(understanding.clarification, locale, true),
      });
      return;
    }
    let resolution: { kind: 'link' } | { kind: 'answer'; response: ConnectCoreResponse };
    try {
      resolution = await this.resolveAnswer({ ...event, text: question }, connection.organizationId, conversationId, channelIdentityRef, locale);
    } catch {
      // No provider send happened in resolveAnswer. An upstream failure must
      // not look like an empty schedule or leave the person without guidance.
      this.options.logger?.warn?.('CONNECT_WHATSAPP_ASSIST_QUERY_UNAVAILABLE');
      resolution = { kind: 'answer', response: {
        status: 'failed', intent: understanding.intent, code: 'CORE_UNAVAILABLE', retryable: true,
        humanSummary: locale === 'en-US' ? 'I could not check your information right now. Please try again shortly. This does not mean you have no schedule.'
          : locale === 'es-ES' ? 'No pude consultar tu información ahora. Inténtalo de nuevo en unos momentos. Esto no significa que no tengas turno.'
          : 'Não consegui consultar suas informações agora. Tente novamente em instantes. Isso não significa que você esteja sem escala.',
      } };
    }
    if (resolution.kind === 'link') {
      await this.sendLinkPrompt({ event, channelOrganizationId: connection.organizationId, conversationId, channelIdentityRef, locale });
      return;
    }
    // Keep provider I/O OUTSIDE the query catch: never send a second response
    // after ambiguous Meta acceptance or persistence failure.
    await this.options.replyService.send({
      organizationId: connection.organizationId, conversationId,
      requestId: requestId('answer', event.providerMessageId),
      phoneNumberId: event.phoneNumberId, recipientPhone: event.from,
      text: formatCoreResponse(resolution.response, locale, question),
    });
    this.options.logger?.info('CONNECT_WHATSAPP_ASSIST_COMPLETED', {
      intent: resolution.response.intent, result: resolution.response.status,
      channelOrganizationId: connection.organizationId,
    });
  }

  private async processAttendance(event: InboundMessage, action: AttendanceAction, channelOrganizationId: string,
    conversationId: string, channelIdentityRef: string): Promise<void> {
    const eventId = digest(event.providerMessageId);
    const scope = { organizationId: channelOrganizationId, conversationId, eventId };
    const tool = this.options.attendance;
    let reply: string | null = attendanceCopy(action.locale, 'unavailable');
    let interactive: import('../channels/metaWhatsAppProvider').WhatsAppInteractive | undefined;
    try {
      const authorized = tool && await this.resolveLinkedSession(channelOrganizationId, channelIdentityRef);
      if (authorized && tool) {
        const { session, idToken } = authorized;
        const result = await tool.run({ action, authToken: idToken, actorUid: session.userId,
          organizationId: session.organizationId, confirmationId: eventId });
        if (result.kind === 'preview' && action.kind === 'attendance-preview') {
          const prompt = attendancePrompt(result.target, action.status, action.locale);
          const completed = await this.options.musicDialogue?.completeMusicLookup?.(scope, prompt.pending, prompt.text, this.now().getTime());
          if (!completed) return;
          reply = completed;
          const promptAction = await this.options.musicDialogue?.readMusicAction(scope, this.now().getTime());
          if (promptAction?.kind === 'prompt') interactive = promptAction.interactive;
        } else if (result.kind === 'saved' && action.kind === 'attendance-save') {
          reply = attendanceCopy(action.locale, 'saved', action.target, action.status);
        } else if (result.kind === 'error') {
          reply = attendanceCopy(action.locale, result.reason);
        }
      } else if (tool) {
        reply = action.kind === 'attendance-preview' ? null : attendanceCopy(action.locale, 'denied');
      }
    } catch {
      this.options.logger?.warn?.('CONNECT_WHATSAPP_ATTENDANCE_UNAVAILABLE', { action: action.kind });
    }
    if (reply === null) {
      await this.sendLinkPrompt({ event, channelOrganizationId, conversationId, channelIdentityRef, locale: action.locale });
      return;
    }
    await this.options.replyService.send({ organizationId: channelOrganizationId, conversationId,
      requestId: requestId('answer', event.providerMessageId), phoneNumberId: event.phoneNumberId, recipientPhone: event.from, text: reply, ...(interactive ? { interactive } : {}) });
  }

  private async processScaleHistory(event: InboundMessage, action: ScaleHistoryAction,
    channelOrganizationId: string, conversationId: string, channelIdentityRef: string): Promise<void> {
    const tool = this.options.scaleHistory;
    const store = this.options.musicDialogue;
    const eventId = digest(event.providerMessageId);
    let reply: string | null;
    let interactive: import('../channels/metaWhatsAppProvider').WhatsAppInteractive | undefined;
    try {
      const authorized = tool && await this.resolveLinkedSession(channelOrganizationId, channelIdentityRef);
      if (authorized && tool) {
        const { session, idToken } = authorized;
        const result = await tool.run({ action, authToken: idToken, actorUid: session.userId,
          organizationId: session.organizationId, confirmationId: createHash('sha256').update(event.providerMessageId).digest('hex') });
        if (result.kind === 'history') {
          const text = renderScaleHistory(result.choices, result.more, action.locale);
          if (!store?.completeMusicLookup) return;
          const completed = await store.completeMusicLookup({ organizationId: channelOrganizationId, conversationId, eventId },
            result.choices.length ? { kind: 'history-select', choices: result.choices,
              actorUid: session.userId, targetOrganizationId: session.organizationId } : null, text, this.now().getTime());
          if (!completed) return;
          reply = completed;
          const promptAction = await store.readMusicAction({ organizationId: channelOrganizationId, conversationId, eventId }, this.now().getTime());
          if (promptAction?.kind === 'prompt') interactive = promptAction.interactive;
        } else {
          reply = result.kind === 'saved' ? scaleHistoryReply(action.locale, 'SAVED', result.url)
            : scaleHistoryReply(action.locale, result.code);
        }
      } else if (tool && action.kind === 'history') {
        reply = null;
      } else {
        reply = scaleHistoryReply(action.locale, tool ? 'ACCESS_DENIED' : 'UNAVAILABLE');
      }
    } catch {
      this.options.logger?.warn?.('CONNECT_WHATSAPP_SCALE_HISTORY_UNAVAILABLE', { action: action.kind });
      reply = scaleHistoryReply(action.locale, action.kind === 'clone' ? 'UNKNOWN_WRITE' : 'UNAVAILABLE');
    }
    if (reply === null) {
      await this.sendLinkPrompt({ event, channelOrganizationId, conversationId, channelIdentityRef, locale: action.locale });
      return;
    }
    await this.options.replyService.send({
      organizationId: channelOrganizationId, conversationId, requestId: requestId('answer', event.providerMessageId),
      phoneNumberId: event.phoneNumberId, recipientPhone: event.from, text: reply, ...(interactive ? { interactive } : {}),
    });
  }

  private async resolveLinkedSession(channelOrganizationId: string, channelIdentityRef: string) {
    const binding = await this.options.bindingStore.get({ channelOrganizationId, channelIdentityRef });
    if (!binding || binding.expiresAtMs <= this.now().getTime()) return null;
    let session;
    try {
      session = await this.options.hubClient.exchangeGrant({ grantRef: binding.grantRef, grantSecret: binding.grantSecret });
    } catch (error) {
      if (error instanceof HubChannelGrantError && (error.status === 401 || error.status === 403)) return null;
      throw error;
    }
    if (session.organizationId !== binding.targetOrganizationId) throw new Error('CHANNEL_SESSION_ORGANIZATION_MISMATCH');
    const idToken = await this.options.tokenExchanger.exchange({ customToken: session.customToken, expectedUid: session.userId });
    return { session, idToken };
  }

  private async resolveAnswer(
    event: Extract<WhatsAppNormalizedEvent, { kind: 'message' }>,
    channelOrganizationId: string, conversationId: string, channelIdentityRef: string, locale: SupportedLocale,
  ): Promise<{ kind: 'link' } | { kind: 'answer'; response: ConnectCoreResponse }> {
    const authorized = await this.resolveLinkedSession(channelOrganizationId, channelIdentityRef);
    if (!authorized) return { kind: 'link' };
    const { session, idToken } = authorized;
    const coreRequestId = `wa-core-${digest(event.providerMessageId)}`;
    const response = await this.options.core.handleMessage({
      requestId: coreRequestId, correlationId: coreRequestId, authToken: idToken,
      requestedOrganizationId: session.organizationId,
      channel: { type: 'whatsapp', conversationId }, locale, text: event.text!,
    });
    return { kind: 'answer', response };
  }

  private async sendLinkPrompt(input: {
    event: Extract<WhatsAppNormalizedEvent, { kind: 'message' }>;
    channelOrganizationId: string;
    conversationId: string;
    channelIdentityRef: string;
    locale: SupportedLocale;
    voiceSetup?: boolean;
  }) {
    const token = createWhatsAppChannelLinkToken({
      channelIdentityRef: input.channelIdentityRef,
      channelOrganizationId: input.channelOrganizationId,
      conversationId: input.conversationId,
      providerMessageId: input.event.providerMessageId,
      rootSecret: this.options.linkRootSecret,
      nowMs: this.now().getTime(),
    });
    const link = buildWhatsAppChannelLinkUrl(this.options.publicOrigin, token);

    await this.options.replyService.send({
      organizationId: input.channelOrganizationId,
      conversationId: input.conversationId,
      requestId: requestId('link', input.event.providerMessageId),
      phoneNumberId: input.event.phoneNumberId,
      recipientPhone: input.event.from,
      text: input.voiceSetup
        ? 'Para consultar o MusicScale por áudio, primeiro vincule sua conta. Entre no link, escolha a organização e depois envie seu áudio de novo.\n\n' + link
        : linkPrompt(input.locale, link),
    });

    this.options.logger?.info('CONNECT_WHATSAPP_ASSIST_LINK_REQUIRED', {
      channelOrganizationId: input.channelOrganizationId,
    });
  }
}
