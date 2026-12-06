import { normalizeQuestion } from './connectQuestionUnderstanding';
import type { MusicDialogueAction, MusicDialogueLocale } from './whatsappMusicDialogue';

export type ScaleChoice = {
  id: string; revision: string; date: string; time: string; event: string;
  location: string; songCount: number; hasBand: boolean;
};
type Selection = { source: ScaleChoice; actorUid: string; targetOrganizationId: string };
type Scheduled = Selection & { date: string; time: string };
export type ScaleHistoryPending =
  | { kind: 'history-confirm'; date?: string }
  | { kind: 'history-date' }
  | { kind: 'history-select'; actorUid: string; targetOrganizationId: string; choices: ScaleChoice[] }
  | ({ kind: 'clone-date' } & Selection)
  | ({ kind: 'clone-time'; date: string } & Selection)
  | ({ kind: 'clone-band' } & Scheduled)
  | ({ kind: 'clone-confirm'; copyBand: boolean } & Scheduled);
export type ScaleHistoryAction =
  | { kind: 'history'; date?: string; locale: MusicDialogueLocale }
  | ({ kind: 'clone'; locale: MusicDialogueLocale; copyBand: boolean } & Scheduled);

const messages = {
  'pt-BR': {
    confirmHistory: 'Você quer ver as escalas passadas da sua organização? Responda Sim ou Não.',
    confirmHistoryDate: 'Você quer ver as escalas da sua organização em {date}? Responda Sim ou Não.',
    date: 'Qual é a nova data? Envie no formato DD/MM/AAAA.',
    badDate: 'Envie uma data válida no formato DD/MM/AAAA.',
    time: 'Qual é o novo horário? Envie no formato HH:MM.',
    defaultTime: 'Qual é o novo horário? Envie HH:MM ou digite “manter” para usar {time}.',
    band: 'Quer copiar a equipe original?\n1. Sim, copiar a equipe\n2. Só o repertório e os dados do culto',
    choose: 'Digite o número da escala que você quer clonar. Para encerrar, digite “voltar”.',
    badChoice: 'Digite um número da lista acima ou “voltar”.',
    cancelled: 'Tudo bem. Digite “escalas passadas” quando quiser consultar novamente.',
    title: 'Escalas passadas da sua organização',
    none: 'Não encontrei escalas passadas para essa consulta.',
    more: 'Para buscar outras escalas, envie uma data. Exemplo: “Escalas passadas de 15/11/2026”.',
    confirm: 'Criar um rascunho de {source} para {date} às {time}?\nEquipe: {band}\nResponda Sim ou Não.',
    withBand: 'copiar a equipe', withoutBand: 'criar sem equipe', songs: 'músicas',
    saved: 'Rascunho criado no MusicScale. Abra para revisar e publicar:',
    denied: 'O histórico e a clonagem exigem permissão de líder, ministro ou administrador no MusicScale desta organização.',
    changed: 'A escala original mudou ou ficou indisponível. Envie “escalas passadas” para escolher de novo.',
    incomplete: 'A escala original tem músicas, local ou dados do culto indisponíveis. Revise a escala no MusicScale.',
    invalidDate: 'A nova data precisa ser hoje ou uma data futura. Escolha a escala novamente e informe a nova data.',
    badBand: 'Algum integrante ou função da equipe original ficou indisponível. Escolha a escala novamente para clonar só o repertório.',
    unavailable: 'Não consegui concluir a consulta agora. Tente novamente em instantes.',
    unknownWrite: 'Não consegui confirmar o salvamento. Confira os rascunhos no MusicScale antes de repetir o pedido.',
  },
  'en-US': {
    confirmHistory: 'Would you like to see past schedules from your organization? Reply Yes or No.',
    confirmHistoryDate: 'Would you like to see your organization’s schedules for {date}? Reply Yes or No.',
    date: 'What is the new date? Use YYYY-MM-DD.',
    badDate: 'Enter a valid date in YYYY-MM-DD format.',
    time: 'What is the new time? Use HH:MM (24-hour time).',
    defaultTime: 'Enter a new time in HH:MM or type “keep” to use {time}.',
    band: 'Copy the original team?\n1. Yes, copy the team\n2. Only the songs and event details',
    choose: 'Reply with the schedule number to copy it, or type “back”.',
    badChoice: 'Reply with a number from the list or type “back”.',
    cancelled: 'Okay. Type “past schedules” to browse again.',
    title: 'Past schedules from your organization',
    none: 'I found no past schedules for this request.',
    more: 'To find other schedules, send a date, such as “Past schedules 2026-11-15”.',
    confirm: 'Create a draft from {source} for {date} at {time}?\nTeam: {band}\nReply Yes or No.',
    withBand: 'copy the team', withoutBand: 'create without a team', songs: 'songs',
    saved: 'Draft created in MusicScale. Open it to review and publish:',
    denied: 'History and cloning require leader, minister, or administrator access in this organization’s MusicScale.',
    changed: 'The original schedule changed or is unavailable. Type “past schedules” to select it again.',
    incomplete: 'Some songs or event details are unavailable. Review the original schedule in MusicScale.',
    invalidDate: 'The new date must be today or later. Select the schedule again and enter a new date.',
    badBand: 'A team member or role is unavailable. Select the schedule again to copy it without the team.',
    unavailable: 'I couldn’t finish this request right now. Please try again shortly.',
    unknownWrite: 'I couldn’t confirm the save. Check your MusicScale drafts before trying again.',
  },
  'es-ES': {
    confirmHistory: '¿Quieres ver los turnos pasados de tu organización? Responde Sí o No.',
    confirmHistoryDate: '¿Quieres ver los turnos de tu organización del {date}? Responde Sí o No.',
    date: '¿Cuál es la nueva fecha? Usa DD/MM/AAAA.',
    badDate: 'Escribe una fecha válida en formato DD/MM/AAAA.',
    time: '¿Cuál es la nueva hora? Usa HH:MM.',
    defaultTime: 'Escribe una hora nueva en formato HH:MM o escribe “mantener” para usar {time}.',
    band: '¿Quieres copiar el equipo original?\n1. Sí, copiar el equipo\n2. Solo el repertorio y los datos del evento',
    choose: 'Responde con el número del turno que quieres clonar o escribe “volver”.',
    badChoice: 'Responde con un número de la lista o escribe “volver”.',
    cancelled: 'De acuerdo. Escribe “turnos pasados” para consultar de nuevo.',
    title: 'Turnos pasados de tu organización',
    none: 'No encontré turnos pasados para esta consulta.',
    more: 'Para buscar otros turnos, envía una fecha, por ejemplo “Turnos pasados 15/11/2026”.',
    confirm: '¿Crear un borrador de {source} para el {date} a las {time}?\nEquipo: {band}\nResponde Sí o No.',
    withBand: 'copiar el equipo', withoutBand: 'crear sin equipo', songs: 'canciones',
    saved: 'Borrador creado en MusicScale. Ábrelo para revisar y publicar:',
    denied: 'El historial y la clonación requieren permisos de líder, ministro o administrador en el MusicScale de esta organización.',
    changed: 'El turno original cambió o ya no está disponible. Escribe “turnos pasados” para seleccionarlo otra vez.',
    incomplete: 'Faltan canciones o datos del evento. Revisa el turno original en MusicScale.',
    invalidDate: 'La nueva fecha debe ser hoy o posterior. Selecciona el turno otra vez y escribe una fecha nueva.',
    badBand: 'Un integrante o función ya no está disponible. Selecciona el turno otra vez para copiarlo sin el equipo.',
    unavailable: 'No pude finalizar la consulta. Inténtalo de nuevo en unos momentos.',
    unknownWrite: 'No pude confirmar el guardado. Revisa tus borradores en MusicScale antes de intentarlo otra vez.',
  },
} as const;

export function requestsScaleHistory(text: string): boolean {
  const q = normalizeQuestion(text.slice(0, 300));
  return /\b(?:escalas?|ecsala|eskala|escla|turnos?|schedules?)\b/.test(q)
    && /\b(?:passad[oa]s?|anteriores?|antig[oa]s?|historico|historial|clon\w*|duplic\w*|copiar?|repetir|reaproveitar|reutilizar|past|previous|old|history|copy|pasad[oa]s?)\b/.test(q);
}

function parseDate(text: string): string | undefined {
  const iso = /^(\d{4}-\d{2}-\d{2})$/.exec(text)?.[1];
  const br = /^(\d{1,2})\/(\d{1,2})\/(\d{4})$/.exec(text);
  const date = iso || (br && `${br[3]}-${br[2].padStart(2, '0')}-${br[1].padStart(2, '0')}`);
  if (!date) return;
  const ms = Date.parse(date + 'T00:00:00Z');
  if (Number.isFinite(ms) && new Date(ms).toISOString().slice(0, 10) === date) return date;
}

function display(date: string, locale: MusicDialogueLocale): string {
  const [year, month, day] = date.split('-');
  return locale === 'en-US' ? `${month}/${day}/${year}` : `${day}/${month}/${year}`;
}

function summarize(choice: ScaleChoice, locale: MusicDialogueLocale): string {
  const label = [choice.event, choice.location].filter(Boolean).join(' · ').replace(/[\r\n\u0000-\u001f]/g, ' ');
  return [display(choice.date, locale), choice.time, label].filter(Boolean).join(' · ');
}

export function respondToScaleHistory(
  text: string, pending: ScaleHistoryPending | null, locale: MusicDialogueLocale,
): { action: MusicDialogueAction; pending: ScaleHistoryPending | null } | null {
  const copy = messages[locale];
  const clean = normalizeQuestion(text).trim().replace(/[.!?]+$/, '');
  const yes = /^(?:1|sim(?: confirmo| pode)?|s|ss|isso|isso mesmo|pode|pode sim|confirmo|yes|y|si|claro)$/;
  const no = /^(?:2|nao|n|nn|no|nope)$/;
  const prompt = (text: string, pending: ScaleHistoryPending | null) => ({ action: { kind: 'prompt' as const, text }, pending });
  if (requestsScaleHistory(text)) {
    const askedDate = /\b(?:\d{4}-\d{2}-\d{2}|\d{1,2}\/\d{1,2}\/\d{4})\b/.exec(clean)?.[0];
    const date = askedDate && parseDate(askedDate);
    if (askedDate && !date) return prompt(copy.badDate, null);
    return prompt(date ? copy.confirmHistoryDate.replace('{date}', display(date, locale)) : copy.confirmHistory,
      { kind: 'history-confirm', ...(date ? { date } : {}) });
  }
  if (!pending) return null;
  if (/^(?:voltar|sair|cancelar|back|cancel|volver)$/.test(clean)) return prompt(copy.cancelled, null);
  switch (pending.kind) {
    case 'history-date': {
      const date = parseDate(clean);
      if (!date) return prompt(copy.badDate, pending);
      return prompt(copy.confirmHistoryDate.replace('{date}', display(date, locale)), { kind: 'history-confirm', date });
    }
    case 'history-confirm':
      if (yes.test(clean)) return { pending: null, action: { kind: 'history', ...(pending.date ? { date: pending.date } : {}), locale } };
      if (no.test(clean)) return prompt(copy.cancelled, null);
      return prompt(copy.confirmHistory, pending);
    case 'history-select': {
      if (/^(?:buscar por data|search by date|buscar por fecha)$/.test(clean)) return prompt({
        'pt-BR': 'Qual a data da escala que você quer encontrar? Envie DD/MM/AAAA.',
        'en-US': 'Which date should I search? Enter YYYY-MM-DD.',
        'es-ES': '¿Qué fecha quieres buscar? Escribe DD/MM/AAAA.',
      }[locale], { kind: 'history-date' });
      const source = /^[1-6]$/.test(clean) ? pending.choices[Number(clean) - 1] : undefined;
      if (!source) return prompt(copy.badChoice, pending);
      return prompt(`${summarize(source, locale)}\nhttps://musicscale.millionsnest.com/scales/${source.id}\n\n${copy.date}`, { kind: 'clone-date', source, actorUid: pending.actorUid, targetOrganizationId: pending.targetOrganizationId });
    }
    case 'clone-date': {
      const date = parseDate(clean);
      if (!date) return prompt(copy.badDate, pending);
      return prompt(pending.source.time ? copy.defaultTime.replace('{time}', pending.source.time) : copy.time,
        { ...pending, kind: 'clone-time', date });
    }
    case 'clone-time': {
      const explicitTime = /^(\d{1,2})[:h]([0-5]\d)$/.exec(clean);
      const time = /^(?:manter|keep|mantener)$/.test(clean) ? pending.source.time
        : explicitTime && Number(explicitTime[1]) < 24 ? `${explicitTime[1].padStart(2, '0')}:${explicitTime[2]}` : '';
      if (!time) return prompt(copy.time, pending);
      if (pending.source.hasBand) return prompt(copy.band, { ...pending, kind: 'clone-band', time });
      return confirm({ ...pending, time }, false);
    }
    case 'clone-band':
      if (yes.test(clean) || no.test(clean)) return confirm(pending, yes.test(clean));
      return prompt(copy.band, pending);
    case 'clone-confirm':
      if (yes.test(clean)) return { pending: null, action: { ...pending, kind: 'clone', locale } };
      if (no.test(clean)) return prompt(copy.cancelled, null);
      return confirm(pending, pending.copyBand);
  }
  function confirm(details: Scheduled, copyBand: boolean) {
    const summary = copy.confirm.replace('{date}', display(details.date, locale))
      .replace('{time}', details.time).replace('{band}', copyBand ? copy.withBand : copy.withoutBand)
      .replace('{source}', () => summarize(details.source, locale));
    return prompt(summary, { ...details, kind: 'clone-confirm', copyBand });
  }
}

export function renderScaleHistory(choices: ScaleChoice[], more: boolean, locale: MusicDialogueLocale): string {
  const copy = messages[locale];
  if (!choices.length) return copy.none;
  const rows = choices.map((item, index) => `${index + 1}. ${summarize(item, locale)} · ${item.songCount} ${copy.songs}`);
  return [copy.title, ...rows, '', copy.choose, { 'pt-BR': 'Para pesquisar outra data, escreva “buscar por data”.', 'en-US': 'To find another date, type “search by date”.', 'es-ES': 'Para buscar otra fecha, escribe “buscar por fecha”.' }[locale], ...(more ? [copy.more] : [])].join('\n');
}

export function scaleHistoryReply(locale: MusicDialogueLocale, code: string, url?: string): string {
  const copy = messages[locale];
  switch (code) {
    case 'SAVED': return `${copy.saved}\n${url}`;
    case 'ACCESS_DENIED': return copy.denied;
    case 'SOURCE_UNAVAILABLE':
    case 'SOURCE_CHANGED': return copy.changed;
    case 'INCOMPLETE_SOURCE': return copy.incomplete;
    case 'INVALID_DATE': return copy.invalidDate;
    case 'BAND_UNAVAILABLE': return copy.badBand;
    case 'UNKNOWN_WRITE': return copy.unknownWrite;
    default: return copy.unavailable;
  }
}
