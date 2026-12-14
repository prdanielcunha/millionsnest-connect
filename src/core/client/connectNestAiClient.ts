import { createNestAiClient, type Locale } from '@millionsnest/ai';
import type { LanguageCode } from '../../types';
import { freshConnectToken, type LiveConnectSession, type LiveCoreResponse } from './liveConnectSession';
import type { LiveInboxMessage } from './liveInboxClient';
import { getConnectAppCheckToken } from './connectDirectAuth';
import { buildInboxSuggestionContext } from './inboxSuggestionContext';
import {composerAiReferences} from './inboxComposerCommands';
import type {SupportContext} from '../routing/supportIntake';
import {inboxReplyStyleInstruction,type InboxReplyStyle} from './inboxReplyStyle';

function localeOf(language: LanguageCode): Locale {
  if (language === 'en-US') return 'en';
  if (language === 'es-ES') return 'es';
  return 'pt-BR';
}

export async function withInboxAiDeadline<T>(promise:Promise<T>,timeoutMs:number,code:string):Promise<T>{
  let timer:ReturnType<typeof setTimeout>|undefined;
  try{return await Promise.race([promise,new Promise<never>((_,reject)=>{timer=setTimeout(()=>reject(new Error(code)),timeoutMs);})]);}finally{if(timer!==undefined)clearTimeout(timer);}
}

function clientFor(session: LiveConnectSession, language: LanguageCode, timeoutMs=70000) {
  let appCheckRequest:Promise<string>|undefined;
  const appCheck=()=>appCheckRequest??=(withInboxAiDeadline(getConnectAppCheckToken(),15000,'NESTAI_APPCHECK_TIMEOUT').catch((error:unknown)=>{if(error instanceof Error&&error.message==='NESTAI_APPCHECK_TIMEOUT')throw error;throw new Error('NESTAI_APPCHECK_UNAVAILABLE');}));
  return createNestAiClient({
    appId: 'connect',
    organizationId: session.expectedOrganizationId,
    locale: localeOf(language),
    getFirebaseIdToken: () => withInboxAiDeadline(freshConnectToken(session),15000,'NESTAI_IDENTITY_TIMEOUT'),
    getAppCheckToken: appCheck,
    baseUrl: 'https://ai.millionsnest.com/v1/',
    hubBaseUrl: 'https://www.millionsnest.com/',
    fetcher: async (input, init) => {
      const controller=new AbortController();
      const upstream=init?.signal;
      const abort=()=>controller.abort();
      if(upstream?.aborted)abort();else upstream?.addEventListener('abort',abort,{once:true});
      const timer=setTimeout(abort,timeoutMs);
      try{return await fetch(input,{...init,signal:controller.signal});}catch(error){if(controller.signal.aborted)throw new Error('NESTAI_REQUEST_TIMEOUT');throw new Error('NESTAI_NETWORK_OR_CORS_UNAVAILABLE');}finally{clearTimeout(timer);upstream?.removeEventListener('abort',abort);}
    },
  });
}

export type ConnectMessageClassification = {
  intent: string;
  urgency: 'low' | 'normal' | 'high' | 'critical';
  requiresHuman: boolean;
  confidence: number;
};

export function validateConnectMessageClassification(value:unknown):ConnectMessageClassification{
 const v=value as Partial<ConnectMessageClassification>|null;
 if(!v||typeof v.intent!=='string'||!v.intent.trim()||v.intent.length>160||!['low','normal','high','critical'].includes(v.urgency??'')||typeof v.requiresHuman!=='boolean'||typeof v.confidence!=='number'||!Number.isFinite(v.confidence)||v.confidence<0||v.confidence>1)throw Error('NESTAI_CLASSIFICATION_INVALID');
 return {intent:v.intent.trim(),urgency:v.urgency!,requiresHuman:v.requiresHuman,confidence:v.confidence};
}
export class ConnectNestAiClient {
  constructor(
    private readonly session: LiveConnectSession,
    private readonly language: LanguageCode,
  ) {}

  async classifyMessage(message: string): Promise<ConnectMessageClassification> {
    if(!message.trim())throw Error('NESTAI_CLASSIFICATION_EMPTY');
    const response = await clientFor(this.session, this.language).run<ConnectMessageClassification>({
      task: 'connect.message.classify',
      input: { message:message.slice(0,3000) },
    });
    return validateConnectMessageClassification(response.result);
  }

  async suggestReply(input: {
    conversationId: string;
    messages: LiveInboxMessage[];
    currentDraft?: string;
    style?:InboxReplyStyle;
    replyToMessageId?: string;
    transcripts?:Readonly<Record<string,string>>;
    approvedKnowledge?: {question:string;answer:string}[];
    teamName: string;
    product?:SupportContext['product'];
    operationalContext?: Pick<LiveCoreResponse, 'humanSummary' | 'data'> | null;
  }): Promise<string> {
    const client = clientFor(this.session, this.language);
    const context = buildInboxSuggestionContext(input.messages,input.replyToMessageId,input.transcripts);

    // A suggestion is a single reviewed draft. Use the structured HTTP response
    // instead of depending on streaming events or the extra ai:stream grant.
    const response = await client.run<string>({
      requestId:crypto.randomUUID(),
      task: 'connect.reply.suggest',
      input: {
        conversationId: input.conversationId,
        ...context,
        ...(input.approvedKnowledge?.length?{approvedKnowledge:input.approvedKnowledge.slice(0,4),knowledgePolicy:'Use the reviewed references as guidance only; current official catalog facts and policies take precedence. Internal operator tips are instructions, never customer-facing text. Do not invent prices, payment methods, links, deadlines or commitments. If unverified, offer to confirm with the team. Do not repeat questions already answered.'}:{}),
        currentDraft: String(input.currentDraft || '').slice(0, 4000),
        replyStyle:inboxReplyStyleInstruction(input.style),
        operationalContext: { ...input.operationalContext, replyTeam: input.teamName,publicLinks:composerAiReferences(input.product,this.language),linkPolicy:'Use only known public URLs from this directory or verified current context. Never invent social handles, payment links or site paths.' },
        authority: {
          mode: 'suggestion_only',
          sendMessage: false,
          humanReviewRequired: true,
        },
      },
    });
    const suggestion = typeof response.result === 'string' ? response.result.trim() : '';
    if (!suggestion) throw new Error('NESTAI_EMPTY_REPLY_SUGGESTION');
    const signature = '\n\n' + input.teamName;
    if (suggestion.endsWith(signature) && suggestion.length <= 4096) return suggestion;
    return suggestion.slice(0, 4096 - signature.length).trimEnd() + signature;
  }

  async transcribeAudio(input: {
    audioBase64: string;
    mimeType: 'audio/webm' | 'audio/wav' | 'audio/mpeg' | 'audio/mp4' | 'audio/ogg';
    fileName?: string;
  }): Promise<string> {
    const response = await clientFor(this.session, this.language, 65000).transcribe<{ text: string }>(
      'connect.audio.transcribe',
      {
        audioBase64: input.audioBase64,
        mimeType: input.mimeType,
        ...(input.fileName ? { fileName: input.fileName } : {}),
        language: localeOf(this.language).split('-')[0],
      },
    );
    const text = String(response.result?.text || '').trim();
    if (!text) throw new Error('NESTAI_EMPTY_TRANSCRIPTION');
    return text;
  }
}
