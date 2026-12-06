import { normalizeQuestion, understandConnectQuestion } from './connectQuestionUnderstanding';
import type { MusicDialogueLocale } from './whatsappMusicDialogue';

export type AttendanceStatus = 'accepted' | 'maybe' | 'declined';
export type AttendanceTarget = {
  id: string; date: string; time: string; actorUid: string; organizationId: string; scope?: string;
};
export type AttendanceAction =
  | { kind: 'attendance-preview'; scope?: string; status?: AttendanceStatus; locale: MusicDialogueLocale }
  | { kind: 'attendance-save'; target: AttendanceTarget; status: AttendanceStatus; locale: MusicDialogueLocale };
export type AttendancePending =
  | { kind: 'attendance-choice'; target: AttendanceTarget }
  | { kind: 'attendance-confirm'; target: AttendanceTarget; status: AttendanceStatus };

const copy = {
  'pt-BR': {
    choices: 'Como você quer responder à escala de {event}?\n1. Vou participar\n2. Talvez\n3. Não posso participar',
    confirm: 'Quer registrar “{status}” na escala de {event}? Responda Sim ou Não.',
    labels: { accepted: 'Vou participar', maybe: 'Talvez', declined: 'Não posso participar' },
    saved: 'Registrei “{status}” no MusicScale para a escala de {event}.',
    cancelled: 'Tudo bem. Se quiser responder à escala depois, escreva “responder à escala”.',
    missing: 'Não encontrei uma escala sua para esse pedido.',
    multiple: 'Você tem mais de uma escala nesse dia. Para responder à escala certa, abra o MusicScale.',
    changed: 'A escala disponível mudou. Escreva “responder à escala” para conferir a data atual.',
    deadline: 'O prazo para responder já encerrou. O MusicScale recebe respostas até cinco minutos antes da escala.',
    denied: 'Sua conta ou organização não tem acesso a essa resposta pelo WhatsApp. Confira a escala no MusicScale.',
    unavailable: 'Não consegui consultar a escala agora. Pode tentar de novo em instantes.',
    uncertain: 'Não consegui confirmar o registro. Confira a situação da presença no MusicScale antes de tentar de novo.',
  },
  'en-US': {
    choices: 'How would you like to respond to the schedule on {event}?\n1. I can attend\n2. Maybe\n3. I cannot attend',
    confirm: 'Save “{status}” for the schedule on {event}? Reply Yes or No.',
    labels: { accepted: 'I can attend', maybe: 'Maybe', declined: 'I cannot attend' },
    saved: 'I saved “{status}” in MusicScale for the schedule on {event}.',
    cancelled: 'Okay. To respond later, type “RSVP to my schedule”.',
    missing: 'I found no assigned schedule for that request.',
    multiple: 'You have more than one schedule that day. Open the right one in MusicScale to respond.',
    changed: 'The available schedule changed. Type “RSVP to my schedule” to check the new date.',
    deadline: 'The response window closed five minutes before the event.',
    denied: 'Your account or organization cannot respond here. Check your schedule in MusicScale.',
    unavailable: 'I couldn’t check your schedule just now. Try again shortly.',
    uncertain: 'I couldn’t confirm the save. Check your attendance in MusicScale before trying again.',
  },
  'es-ES': {
    choices: '¿Cómo quieres responder al turno del {event}?\n1. Voy a participar\n2. Tal vez\n3. No puedo participar',
    confirm: '¿Registrar “{status}” para el turno del {event}? Responde Sí o No.',
    labels: { accepted: 'Voy a participar', maybe: 'Tal vez', declined: 'No puedo participar' },
    saved: 'Registré “{status}” en MusicScale para el turno del {event}.',
    cancelled: 'De acuerdo. Para responder más tarde, escribe “responder al turno”.',
    missing: 'No encontré un turno asignado para esa solicitud.',
    multiple: 'Tienes más de un turno ese día. Abre el turno correcto en MusicScale para responder.',
    changed: 'El turno disponible cambió. Escribe “responder al turno” para revisar la fecha actual.',
    deadline: 'El plazo de respuesta terminó cinco minutos antes del evento.',
    denied: 'Tu cuenta u organización no puede responder por WhatsApp. Revisa el turno en MusicScale.',
    unavailable: 'No pude consultar tu turno ahora. Inténtalo de nuevo en unos momentos.',
    uncertain: 'No pude confirmar el registro. Revisa tu asistencia en MusicScale antes de intentarlo de nuevo.',
  },
} as const;

export function attendanceIntent(text: string): { status?: AttendanceStatus } | null {
  const q = normalizeQuestion(text);
  if (/\b(?:atendente|humano|humana|human|persona|nestfinance|nestjourney)\b/.test(q)) return null;
  if (/^(?:qual|como (?:esta|ta)|ja|what|did|que estado)\b/.test(q)) return null;
  if (/\b(?:confirm(?:ar|a|e) (?:a |minha )?(?:presenca|asistencia)|confirmo (?:a |minha )?presenca|confirm (?:my )?attendance)\b/.test(q)) return { status: 'accepted' };
  if (/\b(?:recusar|nao (?:vou|posso|poderei)|decline|no puedo|cannot attend)\b.*\b(?:escala|turno|schedule)\b/.test(q)) return { status: 'declined' };
  if (/\b(?:responder (?:a |na |minha )?escala|responder al turno|registrar (?:a |minha )?(?:presenca|resposta)|rsvp (?:to )?(?:my )?schedule)\b/.test(q)) return {};
  return null;
}

export function attendanceCopy(locale: MusicDialogueLocale, key: Exclude<keyof typeof copy['pt-BR'], 'labels'>,
  target?: AttendanceTarget, status?: AttendanceStatus) {
  const event = target ? [new Intl.DateTimeFormat(locale, { dateStyle: 'short', timeZone: 'UTC' })
    .format(new Date(target.date + 'T00:00:00Z')), target.time].filter(Boolean).join(' · ') : '';
  return copy[locale][key].replace('{event}', event).replace('{status}', status ? copy[locale].labels[status] : '');
}

export function attendancePrompt(target: AttendanceTarget, status: AttendanceStatus | undefined, locale: MusicDialogueLocale) {
  const pending: AttendancePending = status ? { kind: 'attendance-confirm', target, status } : { kind: 'attendance-choice', target };
  return { pending, text: attendanceCopy(locale, status ? 'confirm' : 'choices', target, status) };
}

export function respondToAttendance(text: string, pending: AttendancePending | null, locale: MusicDialogueLocale) {
  const q = normalizeQuestion(text).replace(/[.!?]+$/, '').trim();
  const intent = attendanceIntent(text);
  if (intent) {
    const { scheduleScope, clarification } = understandConnectQuestion('minha presença ' + q.replace(
      /\b(?:confirma\w*|registrar|recusar|decline|cannot|cant|nao (?:vou|posso|poderei)|no puedo)\b/g, ''), true);
    if ((q.match(/\b(?:\d{4}-\d{2}-\d{2}|\d{1,2}\/\d{1,2}(?:\/\d{4})?)\b/g)?.length ?? 0) > 1 || clarification === 'multiple' || clarification === 'date_prompt' || clarification === 'scope') {
      return { pending: null, action: { kind: 'prompt' as const, text: {
        'pt-BR': 'Informe uma data por vez. Exemplo: “confirmar presença 12/12/2026”.',
        'en-US': 'Enter one date. Example: “confirm attendance 2026-12-12”.',
        'es-ES': 'Indica una fecha. Ejemplo: “confirmar asistencia 12/12/2026”.',
      }[locale] } };
    }
    return { pending: null, action: { kind: 'attendance-preview' as const, ...intent, scope: scheduleScope, locale } };
  }
  if (!pending) return null;
  const prompt = (key: 'cancelled' | 'choices' | 'confirm', next: AttendancePending | null, status?: AttendanceStatus) =>
    ({ pending: next, action: { kind: 'prompt' as const, text: attendanceCopy(locale, key, pending.target, status) } });
  if (/^(?:menu|opcoes)$/.test(q)) return null;
  if (/^(?:cancelar|cancel|voltar|back|volver)$/.test(q)) return prompt('cancelled', null);
  if (pending.kind === 'attendance-choice') {
    const status: AttendanceStatus | undefined = /^(?:1|vou|vou participar|si|yes)$/.test(q) ? 'accepted'
      : /^(?:2|talvez|maybe|tal vez)$/.test(q) ? 'maybe'
        : /^(?:3|nao posso|nao posso participar|no puedo|cannot attend)$/.test(q) ? 'declined' : undefined;
    return status ? prompt('confirm', { ...pending, kind: 'attendance-confirm', status }, status) : prompt('choices', pending);
  }
  if (/^(?:sim|sim confirmo|confirmo|yes|si)$/.test(q)) {
    return { pending: null, action: { kind: 'attendance-save' as const, target: pending.target, status: pending.status, locale } };
  }
  if (/^(?:nao|no)$/.test(q)) return prompt('cancelled', null);
  return prompt('confirm', pending, pending.status);
}
