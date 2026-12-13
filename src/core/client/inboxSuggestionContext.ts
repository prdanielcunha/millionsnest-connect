import type { LiveInboxMessage } from './liveInboxClient';

/** Bound the context, but never drop the explicitly selected message when it is older. */
export function buildInboxSuggestionContext(messages:LiveInboxMessage[], targetId?:string,transcripts:Readonly<Record<string,string>>={}) {
  const target=targetId ? messages.find(message=>message.messageId===targetId) : undefined;
  if(targetId&&!target) throw new Error('INBOX_SUGGESTION_TARGET_UNAVAILABLE');
  const project=(message:LiveInboxMessage)=>({
    direction:message.direction,
    occurredAt:message.occurredAt,
    body:typeof message.body==='string'?message.body.slice(0,3000):'',
    ...(message.messageType==='audio'&&transcripts[message.messageId]?{audioTranscript:transcripts[message.messageId].slice(0,6000)}:{}),
  });
  const recent=messages.slice(-20);
  const context=target&&!recent.some(message=>message.messageId===target.messageId)
    ? [target,...recent.slice(-19)] : recent;
  return {
    messages:context.map(project).filter(message=>message.body||message.audioTranscript),
    ...(target?{selectedMessage:{...project(target),messageType:target.messageType},replyFocus:'Respond specifically to selectedMessage. Use other messages only as context. Use audioTranscript only as an imperfect transcription of the customer audio. Do not assume unseen attachment contents or invent facts.'}:{}),
  };
}
