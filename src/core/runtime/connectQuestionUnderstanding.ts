import type { ConnectCoreIntent } from './connectCore';

export type QuestionUnderstanding = {
  intent: ConnectCoreIntent;
  clarification?: 'scope' | 'schedule_choice' | 'date_prompt' | 'multiple' | 'change' | 'unknown';
  scheduleScope?: string;
};

export function normalizeQuestion(text: string): string {
  return text.slice(0, 4000).normalize('NFD').replace(/[\u0300-\u036f]/g, '')
    .toLowerCase().replace(/[^\p{L}\p{N}\s/:.-]/gu, ' ').replace(/\s+/g, ' ').trim();
}

const WEEKDAYS = [
  /\b(domingo|sunday)\b/, /\b(segunda|monday|lunes)\b/, /\b(terca|tuesday|martes)\b/,
  /\b(quarta|wednesday|miercoles)\b/, /\b(quinta|thursday|jueves)\b/,
  /\b(sexta|friday|viernes)\b/, /\b(sabado|saturday)\b/,
];

function scheduleDate(text: string): string | undefined {
  const iso = text.match(/\b(\d{4}-\d{2}-\d{2})\b/)?.[1];
  const parts = text.match(/\b(\d{1,2})\/(\d{1,2})\/(\d{4})\b/);
  const date = iso ?? (parts && `${parts[3]}-${parts[2].padStart(2, '0')}-${parts[1].padStart(2, '0')}`);
  if (!date) return undefined;
  const parsed = new Date(date + 'T00:00:00Z');
  return Number.isFinite(parsed.getTime()) && parsed.toISOString().slice(0, 10) === date ? date : undefined;
}

export function musicScheduleShortcut(text: string): string {
  const clean = text.trim();
  if (clean === '1') return 'escala de hoje';
  if (clean === '2') return 'minha próxima escala';
  if (clean === '3') return 'consultar escala por data';
  return /^(?:\d{4}-\d{2}-\d{2}|\d{1,2}\/\d{1,2}\/\d{4})$/.test(clean) ? `escala de ${clean}` : text;
}

export function requestsWhatsAppLink(text: string): boolean {
  return /^(?:musicscale )?(?:vincular (?:conta|whatsapp)|trocar (?:igreja|organizacao)|link account|switch organization|vincular cuenta|cambiar organizacion)[?.!]*$/.test(normalizeQuestion(text));
}

export function resolveConnectSongRequest(text: string): { view: 'key' | 'lyrics' | 'chart'; title: string } | null {
  const match = /\b(tom|tons|tono|key|letra|lyrics|cifras?|acordes|chords|chart)\s+(?:d[eaou](?:\s+(?:m[uú]sica|louvor))?|for|of)\s+(.+)/iu.exec(text);
  if (!match) return null;
  const word = match[1].toLowerCase();
  const view = /^(?:tom|tons|tono|key)$/.test(word) ? 'key' : /^(?:letra|lyrics)$/.test(word) ? 'lyrics' : 'chart';
  const title = match[2].trim().replace(/\s+(?:na|no|en el|on the)\s+(?:escala|turno|schedule)\b.*$/iu, '').replace(/[?!.]+$/u, '').replace(/^["“”']+|["“”']+$/gu, '').trim();
  return title ? { view, title } : null;
}

/** Local, zero-model-cost understanding of the actual read tools. This is a
 * routing suggestion, never identity, authorization, data or a tool argument.
 * Scope the tools cannot express is clarified rather than silently discarded.
 */
export function understandConnectQuestion(text: string, conversational = false): QuestionUnderstanding {
  const q = normalizeQuestion(text);
  const has = (pattern: RegExp) => pattern.test(q);
  const song = conversational ? resolveConnectSongRequest(text) : null;
  const schedule = has(/\b(escalas?|escalad[oa]s?|schedules?|scheduled|turnos?)\b/);
  // Explicit personal plural only; never interpret a request for another member or a whole team as personal.
  const upcomingPersonal = conversational && (
    /^(?:(?:quais (?:sao )?|(?:me )?(?:mostra|mostre|manda|mande|lista|liste) |lista das )?(?:as )?minhas proximas escalas|(?:what are |show me |list )?my (?:next|upcoming) schedules|(?:cuales son |muestra(?:me)? |lista )?mis proximos turnos)[ .!?]*$/.test(q)
  );
  const personalPerformance = has(/\b(quando|when|cuando)\b.*\b(tocar|cantar|servir|ministrar|playing|play|sing|serve|toco|canto)\b/);
  const repertoire = has(/\b(repertorio|repertoire|setlist|musicas|songs|canciones)\b/);
  const chart = has(/\b(cifras?|acordes|chords|chart)\b/);
  const presence = has(/\b(presenca|confirmacao|confirmad[oa]|confirmei|attendance|confirmed|asistencia|confirme|resposta|respuesta|response)\b/);
  const music = schedule || personalPerformance || repertoire || chart || presence || song ||
    has(/\b(nao|not|cannot|cant|no)\b.*\b(tocar|cantar|servir|play|attend)\b/);
  if (!music) return { intent: 'unknown' };
  // Product conflicts and explicit human requests must remain with the router.
  if (has(/\b(nestfinance|nestjourney|atendente|humano|humana|human|persona)\b/)) return { intent: 'unknown' };
  // A query of attendance is different from recording attendance or changing a scale.
  if (has(/\bconfirme (?:a |minha |sua )?presenca\b/) || has(/\b(cancelar|cancele|apagar|apague|excluir|exclua|remover|remova|trocar|troque|alterar|altere|criar|crie|confirmar|confirma|confirmo|desmarcar|delete|remove|change|create|confirm|cancel|cambiar|crear)\b/) ||
      has(/\b(nao|no|not|cannot|cant)\b.*\b(vou|posso|consigo|poderei|tocar|cantar|servir|play|attend|podre|puedo)\b/)) {
    return { intent: 'unknown', clarification: 'change' };
  }
  const explicitDate = conversational ? scheduleDate(q) : undefined;
  const days = conversational ? WEEKDAYS.flatMap((pattern, index) => has(pattern) ? [`weekday:${index}`] : []) : [];
  if (conversational && has(/\b(hoje|hoy|today)\b/)) days.push('today');
  if (conversational && has(/\b(amanha|manana|tomorrow)\b/)) days.push('tomorrow');
  const scheduleScope = explicitDate ?? days[0];

  if (conversational && q === 'consultar escala por data') return { intent: 'unknown', clarification: 'date_prompt' };
  // Titles often contain words like “Hoje”. Only explicit schedule context can scope a song query.
  if (song && (!schedule || !scheduleScope)) {
    return { intent: 'get_next_schedule_repertoire' };
  }
  if (days.length > 1 || has(/\b(ontem|semana|mes|passad[oa]|anterior|todas|todos|equipe|outro|outra|quem|who|quien|yesterday|week|month|previous|last|all|team|ayer|equipo)\b/) ||
      (!scheduleScope && (has(/\b(domingo|segunda|terca|quarta|quinta|sexta|sabado|hoje|amanha|sunday|monday|tuesday|wednesday|thursday|friday|saturday|today|tomorrow|lunes|martes|miercoles|jueves|viernes|hoy|manana)\b/) ||
      has(/\b\d{1,4}[\/.-]\d{1,2}(?:[\/.-]\d{1,4})?\b/))) ||
      has(/\b(?:escala|schedule|turno|repertorio|presenca)\s+(?:d[oa]|de|for)\s+(?!minha\b|meu\b|my\b|mi\b|louvor\b|alabanza\b|worship\b|proxima\b|next\b|musicscale\b|hoje\b|amanha\b|hoy\b|manana\b|today\b|tomorrow\b|domingo\b|segunda\b|terca\b|quarta\b|quinta\b|sexta\b|sabado\b|sunday\b|monday\b|tuesday\b|wednesday\b|thursday\b|friday\b|saturday\b)\p{L}/u)) {
    return { intent: 'unknown', clarification: 'scope' };
  }
  if (song) return { intent: 'get_next_schedule_repertoire', scheduleScope };
  if (upcomingPersonal && !scheduleScope) return { intent: 'get_next_schedule', scheduleScope: 'upcoming' };
  if (conversational && schedule && !scheduleScope &&
      !has(/\b(proxim[oa]|next|quando|when|estou|tenho|scheduled|playing|estoy|vem|que vem|coming)\b/) &&
      !repertoire && !presence && !chart) {
    return { intent: 'unknown', clarification: 'schedule_choice' };
  }
  if ((repertoire && presence) || (chart && presence)) return { intent: 'unknown', clarification: 'multiple' };
  if (chart) return { intent: 'get_next_schedule_chart' };
  if (presence) return { intent: 'get_next_schedule_presence', ...(scheduleScope ? { scheduleScope } : {}) };
  if (repertoire) return { intent: 'get_next_schedule_repertoire', ...(scheduleScope ? { scheduleScope } : {}) };
  if (personalPerformance || schedule && (scheduleScope || has(/\b(proxim[oa]|next|quando|when|cual|qual|estou|tenho|tem|minha|meu|my|mi|am|estoy|estare|manda|mande|mostra|mostre|ver|consultar|consulta|vem|coming)\b/))) {
    return { intent: 'get_next_schedule', ...(scheduleScope ? { scheduleScope } : {}) };
  }
  return { intent: 'unknown', clarification: 'unknown' };
}

export function questionGuidance(kind: QuestionUnderstanding['clarification'], locale: string, conversational = false): string {
  const language = locale.startsWith('en') ? 'en' : locale.startsWith('es') ? 'es' : 'pt';
  if (conversational && kind === 'scope') {
    return {
      pt: 'Posso consultar suas próprias escalas de um dia por vez. Escreva “minha próxima escala”, “escala de hoje”, o dia da semana ou a data completa.',
      en: 'I can check your own schedules for one day at a time. Ask for your next schedule, today’s schedule, a weekday or a full date.',
      es: 'Puedo consultar tus propios turnos de un día a la vez. Pide el próximo turno, el de hoy, un día de la semana o una fecha completa.',
    }[language];
  }
  const messages = {
    schedule_choice: {
      pt: 'Qual escala você quer ver?\n1 — Hoje\n2 — Próxima\n3 — Outra data\nResponda com 1, 2 ou 3.',
      en: 'Which schedule do you want?\n1 — Today\n2 — Next\n3 — Another date\nReply with 1, 2 or 3.',
      es: '¿Qué turno quieres ver?\n1 — Hoy\n2 — Próximo\n3 — Otra fecha\nResponde con 1, 2 o 3.',
    },
    date_prompt: {
      pt: 'Qual dia você quer consultar? Envie a data com o ano, por exemplo 06/12/2026.',
      en: 'Which date? Send it as YYYY-MM-DD, for example 2026-12-06.',
      es: '¿Qué fecha quieres consultar? Envíala con el año, por ejemplo 06/12/2026.',
    },
    scope: {
      pt: 'Por aqui consigo consultar sua próxima escala no MusicScale, o repertório, as cifras e sua confirmação. Ainda não filtro por uma data específica, outra pessoa ou todas as escalas. Para consultar a próxima, escreva “minha próxima escala”.',
      en: 'I can check your next MusicScale schedule, its songs, chords and your attendance status. I cannot filter by a specific date, another person or all schedules here yet. To check the next one, write “my next schedule”.',
      es: 'Puedo consultar tu próximo turno de MusicScale, su repertorio, acordes y tu confirmación. Todavía no filtro por una fecha específica, otra persona o todos los turnos. Para consultar el próximo, escribe “mi próxima escala”.',
    },
    change: {
      pt: 'Entendi que você quer fazer uma alteração. Por aqui ainda faço consultas; não registrei nenhuma mudança. Para alterar a escala ou confirmar/recusar presença, use o MusicScale: https://musicscale.millionsnest.com',
      en: 'I understand you want to make a change. I can only read information here so far; no change was recorded. To change a schedule or accept/decline attendance, open MusicScale: https://musicscale.millionsnest.com',
      es: 'Entiendo que quieres hacer un cambio. Por aquí todavía solo consulto información; no registré ningún cambio. Para cambiar un turno o aceptar/rechazar asistencia, abre MusicScale: https://musicscale.millionsnest.com',
    },
    multiple: {
      pt: 'Vamos consultar uma informação por vez: sua próxima escala, o repertório, uma cifra ou sua confirmação de presença. Qual delas você quer primeiro?',
      en: 'Let us check one item at a time: your next schedule, its songs, a song chart or your attendance status. Which one would you like first?',
      es: 'Consultemos una información a la vez: tu próximo turno, repertorio, acordes o confirmación de asistencia. ¿Cuál quieres primero?',
    },
    unknown: {
      pt: 'Não consegui identificar a consulta com segurança. Escreva uma das opções:\n• Próxima escala\n• Repertório\n• Presença\n• Cifra de [nome da música]\n\nVocê também pode escrever “atendente” ou informar outro aplicativo.',
      en: 'I could not identify the request safely. I can check your next MusicScale schedule, its songs, a song chart or your attendance status. You can also tell me which app you need help with.',
      es: 'No pude identificar la consulta con seguridad. Puedo buscar tu próximo turno de MusicScale, repertorio, acordes o confirmación de asistencia. También puedes decir sobre qué aplicación necesitas ayuda.',
    },
  };
  return messages[kind ?? 'unknown'][language];
}
