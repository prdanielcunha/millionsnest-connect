import type { WhatsAppInteractive } from '../channels/metaWhatsAppProvider';
import { normalizeQuestion, musicScheduleShortcut, resolveConnectSongRequest, understandConnectQuestion, requestsWhatsAppLink } from './connectQuestionUnderstanding';

import { respondToScaleHistory, type ScaleHistoryAction, type ScaleHistoryPending } from './whatsappScaleHistory';

import { respondToAttendance, type AttendanceAction, type AttendancePending } from './whatsappAttendance';

export type MusicDialogueLocale = 'pt-BR' | 'en-US' | 'es-ES';
type SongField = 'tom' | 'cifra' | 'letra';
export type MusicDialogueAction =
  | { kind: 'prompt'; text: string; interactive?: WhatsAppInteractive }
  | { kind: 'query'; question: string; locale: MusicDialogueLocale }
  | { kind: 'link'; locale: MusicDialogueLocale }
  | ScaleHistoryAction
  | AttendanceAction;

type Pending =
  | { kind: 'confirmation'; question: string }
  | { kind: 'menu' | 'date' }
  | { kind: 'category'; category: 'schedules' | 'songs' | 'attendance' }
  | { kind: 'song'; field: SongField }
  | ScaleHistoryPending
  | AttendancePending;

export type MusicDialogueInput = {
  organizationId: string;
  conversationId: string;
  eventId: string;
  occurredAt: string;
  question: string;
  locale: MusicDialogueLocale;
  selectionId?: string;
};
export type MusicDialogueState = {
  organizationId: string;
  conversationId: string;
  occurredAt: string;
  expiresAt: number;
  locale: MusicDialogueLocale;
  pending: Pending | null;
  actions: Record<string, MusicDialogueAction>;
};
export interface WhatsAppMusicDialogueStore {
  completeMusicLookup?(input: Pick<MusicDialogueInput, 'organizationId' | 'conversationId' | 'eventId'>, result: Extract<ScaleHistoryPending, { kind: 'history-select' }> | AttendancePending | null, text: string, nowMs: number): Promise<string | null>;
  advanceMusicDialogue(input: MusicDialogueInput, nowMs: number): Promise<MusicDialogueAction | null>;
  reserveMusicVoice(input: { organizationId: string; phoneNumberId: string; eventId: string }, nowMs: number): Promise<'reserved' | 'duplicate' | 'limit'>;
  hasMusicScaleContext(input: Pick<MusicDialogueInput, 'organizationId' | 'conversationId'>): Promise<boolean>;
  readMusicAction(input: Pick<MusicDialogueInput, 'organizationId' | 'conversationId' | 'eventId'>, nowMs: number): Promise<MusicDialogueAction | null>;
}

const repl: Record<string, string> = {
  q: 'que', ql: 'qual', qal: 'qual', qnd: 'quando', hj: 'hoje', hje: 'hoje', agr: 'agora',
  amn: 'amanhã', amanhaa: 'amanhã', prox: 'próxima', prx: 'próxima', proximaa: 'próxima',
  proixma: 'próxima', pxma: 'próxima', esc: 'escala', ecsala: 'escala', escla: 'escala',
  eskala: 'escala', excala: 'escala', escal: 'escala', escaala: 'escala', eskalado: 'escalado',
  esclado: 'escalado', repert: 'repertório', repertoro: 'repertório', reppertorio: 'repertório',
  repertori: 'repertório', cifr: 'cifra', sifra: 'cifra', cifa: 'cifra', letr: 'letra',
  ltera: 'letra', presenca: 'presença', precensa: 'presença', prezença: 'presença',
  cm: 'como', vc: 'você', pfv: '', pf: '',
};

function grammar(word: string): string {
  return Object.hasOwn(repl, word) ? repl[word] : word;
}

/** Correct conversational words while retaining the spelling and case of song titles. */
export function normalizeMusicQuestionForWhatsApp(text: string): string {
  const message = text.slice(0, 1000).trim().replace(/\bpor favor[,!.]?\s*$/i, '').trim();
  const song = /\b(tom|tono|key|tommm?|cifra|sifra|cifa|cifr|letra|ltera|letr|acordes|chart|chords|lyrics)\s+(?:(?:d[aeou]|for|of|pra)\s+(?:(?:m[uú]sica|can[cç][aã]o|louvor|song|canci[oó]n)\s+)?)?(.+)/iu.exec(message);
  if (song && song[2].trim() && !/^(?:da |do |de )?(?:proxima |hoje\b|amanh[aã]\b|escala\b|repert[oó]rio\b)/iu.test(song[2])) {
    const term = grammar(normalizeQuestion(song[1])).replace(/^tom+$/u, 'tom');
    return `${message.slice(0, song.index)}${term} de ${song[2].replace(/\s+(?:pfv|pf)$/i, '')}`.trim();
  }
  const q = normalizeQuestion(normalizeQuestion(message).replace(/^[.?!]+|[.?!]+$/g, '').trim().split(/\s+/).map(grammar).join(' '));
  if (/\b(passad[oa]|ontem|semana|outra|outro|cancelar|cancel|trocar)\b/.test(q)) return q;
  const makesRequest = /\b(vou|toco|canto|ministro|eu|to|ta|estou|sirvo|quando|qual|quais|bora|tem|tenho)\b/.test(q);
  const performs = /\b(toco|canto|tocar|cantar|ministrar|ministro|sirvo|servir|louvor|escalad[oa])\b/.test(q);
  const date = /\b(hoje|amanha|amanhã|domingo|segunda|terca|quarta|quinta|sexta|sabado)\b|\b\d{1,2}\/\d{1,2}(?:\/\d{4})?\b/.exec(q)?.[0];
  if (/\b(?:lista (?:de |dos |das )?(?:louvores|can[cç][oõ]es|musicas)|set list|quais louvores|o que (?:a gente |n[oó]s )?vai (?:tocar|cantar)|o que vamos (?:tocar|cantar))\b/.test(q)) {
    return date ? `repertório ${date}` : 'repertório';
  }
  if (date && !/\b(escala|repert[oó]rio|musicas|presen[cç]a|cifra|letra)\b/.test(q) && makesRequest && performs) {
    return `minha escala de ${date}`;
  }
  if (/\b(?:quando|que dia)\b.*\b(?:minha vez|vez do meu grupo)\b/.test(q)) return 'minha próxima escala';
  if (/\b(que dia|quando)\b.*\b(toco|canto|tocar|cantar|servir|sirvo|ministrar|ministro|escalad[oa])\b/.test(q) ||
      /\b(?:to|tou|estou|fui) (?:na escala|escalad[oa])\b/.test(q) && !date) return 'minha próxima escala';
  if (/\b(?:meu aceite|minha resposta|ja dei (?:meu )?ok|ja confirmei|ja respondi|ja aceitei)\b/.test(q)) {
    return date ? `minha presença ${date}` : 'minha presença';
  }
  return q.replace(/\b(?:que vem|vai vir|vem depois|seguinte)\b/, 'próxima');
}

const alternatives = {
  'pt-BR': {
    welcome: 'Oi! Sou o atendimento do MusicScale. Posso ajudar com sua escala, o repertório e as músicas. ',
    choices: 'Sobre o que você quer perguntar?\n1. Escala de hoje\n2. Próxima escala\n3. Escala de outra data\n4. Repertório\n5. Tom\n6. Cifra\n7. Letra\n8. Minha presença\n9. Outro assunto\n10. Ver escalas anteriores ou clonar (liderança)\n11. Registrar minha presença\n12. Falar com a equipe\n13. Encerrar conversa\nDigite o número ou escreva sua pergunta. Para voltar ao início, escreva “menu”.',
    rejected: 'Certo, vamos de novo. ', unknown: 'Ainda não consegui entender. ', other: 'Pode escrever sua pergunta do seu jeito. Se quiser falar com a equipe, digite “atendente”.',
    date: 'Que dia você quer consultar? Envie a data completa, por exemplo 06/12/2026.',
    song: 'Qual é o nome da música?', confirm: 'Você quer consultar {topic}? Responda Sim ou Não.',
    next: 'sua próxima escala', today: 'sua escala de hoje', tomorrow: 'sua escala de amanhã',
    repertoire: 'o repertório da escala', presence: 'o status da sua presença na escala',
    fields: { tom: 'o tom', letra: 'a letra', cifra: 'a cifra' }, in: 'na escala de', of: 'de',
  },
  'en-US': {
    welcome: 'Hi! I can help you with your MusicScale schedules and songs. ',
    choices: 'What would you like to ask about?\n1. Today’s schedule\n2. Next schedule\n3. Another date\n4. Setlist\n5. Key\n6. Chords\n7. Lyrics\n8. My attendance\n9. Something else\n10. Browse or copy past schedules (leaders)\n11. Respond to my schedule\n12. Talk to the team\n13. End conversation\nReply with the number or ask in your own words. Type “menu” to start over.',
    rejected: 'Okay, let’s try again. ', unknown: 'I haven’t understood yet. ', other: 'Tell me in your own words. To contact the team, write “human”.',
    date: 'What date should I look up? Use YYYY-MM-DD, for example 2026-12-06.',
    song: 'What is the song title?', confirm: 'Would you like me to check {topic}? Reply Yes or No.',
    next: 'your next schedule', today: 'your schedule today', tomorrow: 'your schedule tomorrow',
    repertoire: 'the setlist for your schedule', presence: 'your attendance status',
    fields: { tom: 'the key', letra: 'the lyrics', cifra: 'the chart' }, in: 'on the schedule for', of: 'of',
  },
  'es-ES': {
    welcome: '¡Hola! Puedo ayudarte con tus turnos y canciones de MusicScale. ',
    choices: '¿Sobre qué quieres preguntar?\n1. Turno de hoy\n2. Próximo turno\n3. Otro día\n4. Repertorio\n5. Tono\n6. Acordes\n7. Letra\n8. Mi asistencia\n9. Otro tema\n10. Ver o clonar turnos anteriores (líderes)\n11. Registrar mi asistencia\n12. Hablar con el equipo\n13. Cerrar conversación\nResponde con el número o escribe tu pregunta. Escribe “menu” para volver al inicio.',
    rejected: 'De acuerdo, intentémoslo otra vez. ', unknown: 'Todavía no te entendí. ', other: 'Escribe tu pregunta con tus propias palabras. Para hablar con el equipo, escribe “persona”.',
    date: '¿Qué fecha quieres consultar? Escribe la fecha completa, por ejemplo 06/12/2026.',
    song: '¿Cómo se llama la canción?', confirm: '¿Quieres consultar {topic}? Responde Sí o No.',
    next: 'tu próximo turno', today: 'tu turno de hoy', tomorrow: 'tu turno de mañana',
    repertoire: 'el repertorio del turno', presence: 'el estado de tu asistencia',
    fields: { tom: 'el tono', letra: 'la letra', cifra: 'los acordes' }, in: 'en el turno del', of: 'de',
  },
} as const;

const yes = /^(?:sim|s|ss|simm|sim pode|sim obrigado|positivo|isso|isso mesmo|exato|correto|pode|pode sim|pode consultar|e isso|uhum|yes|y|yeah|si|sip|claro)[ .!]*$/;
const no = /^(?:nao|n|nn|naoo|negativo|nao e isso|nao obrigado|outro|outra|outro assunto|no|nope|otra cosa)[ .!]*$/;

function topicFor(question: string, locale: MusicDialogueLocale, understanding: ReturnType<typeof understandConnectQuestion>): string {
  const copy = alternatives[locale];
  const song = resolveConnectSongRequest(question);
  const scope = understanding.scheduleScope;
  if (scope === 'upcoming') return { 'pt-BR': 'suas próximas escalas', 'en-US': 'your upcoming schedules', 'es-ES': 'tus próximos turnos' }[locale];
  let day = '';
  if (scope === 'today' || scope === 'tomorrow') {
    day = { 'pt-BR': ['hoje', 'amanhã'], 'en-US': ['today', 'tomorrow'], 'es-ES': ['hoy', 'mañana'] }[locale][scope === 'today' ? 0 : 1];
  } else if (scope?.startsWith('weekday:')) {
    const date = new Date(Date.UTC(2026, 10, 29 + Number(scope.slice(-1))));
    day = new Intl.DateTimeFormat(locale, { weekday: 'long', timeZone: 'UTC' }).format(date);
  } else if (scope) {
    day = new Intl.DateTimeFormat(locale, { dateStyle: 'short', timeZone: 'UTC' }).format(new Date(scope + 'T00:00:00Z'));
  }
  if (song) {
    const field = song.view === 'key' ? 'tom' : song.view === 'lyrics' ? 'letra' : 'cifra';
    return `${copy.fields[field]} ${copy.of} “${song.title.slice(0, 180)}”${day ? ` ${copy.in} ${day}` : ''}`;
  }
  if (understanding.intent === 'get_next_schedule_repertoire' || understanding.intent === 'get_next_schedule_presence') {
    const label = understanding.intent === 'get_next_schedule_presence' ? copy.presence : copy.repertoire;
    return day ? `${label} ${copy.of} ${day}` : label;
  }
  if (scope === 'today') return copy.today;
  if (scope === 'tomorrow') return copy.tomorrow;
  if (day) return { 'pt-BR': `sua escala de ${day}`, 'en-US': `your schedule for ${day}`, 'es-ES': `tu turno del ${day}` }[locale];
  return copy.next;
}

const weekdays = ['domingo', 'segunda', 'terça', 'quarta', 'quinta', 'sexta', 'sábado'];

function confirmedQuery(question: string, understanding: ReturnType<typeof understandConnectQuestion>): string {
  const scope = understanding.scheduleScope;
  if (scope === 'upcoming') return 'minhas próximas escalas';
  let day = '';
  if (scope === 'today') day = 'hoje';
  else if (scope === 'tomorrow') day = 'amanhã';
  else if (scope?.startsWith('weekday:')) day = weekdays[Number(scope.slice(-1))];
  else if (scope) day = scope;

  const song = resolveConnectSongRequest(question);
  if (song) {
    const field = song.view === 'key' ? 'tom' : song.view === 'lyrics' ? 'letra' : 'cifra';
    return `${field} de ${song.title.slice(0, 180)}${day ? ` na escala de ${day}` : ''}`;
  }
  if (understanding.intent === 'get_next_schedule_presence') return day ? `minha presença ${day}` : 'minha presença';
  if (understanding.intent === 'get_next_schedule_repertoire') return day ? `repertório ${day}` : 'repertório';
  return day ? `minha escala de ${day}` : 'minha próxima escala';
}


type Category = 'schedules' | 'songs' | 'attendance';
type MenuRow = readonly [key: string, title: string, command: string, description?: string];
const nativeMenus = {
  'pt-BR': {
    button: 'Ver opções', intro: 'Como posso ajudar no MusicScale?', category: 'O que você gostaria de fazer?',
    home: [['schedules','Escalas','category:schedules'],['songs','Músicas e repertório','category:songs'],['attendance','Minha presença','category:attendance'],['history','Histórico e clonagem','escalas passadas'],['other','Outro assunto','9'],['human','Falar com a equipe','atendente'],['close','Encerrar conversa','encerrar conversa']],
    schedules: [['today','Escala de hoje','minha escala de hoje'],['next','Próxima escala','minha próxima escala'],['date','Outra data','consultar escala por data'],['back','Voltar','menu']],
    songs: [['repertoire','Repertório','repertório'],['key','Tom','tom'],['chart','Cifra','cifra'],['lyrics','Letra','letra'],['back','Voltar','menu']],
    attendance: [['status','Consultar presença','minha presença'],['register','Registrar presença','responder à escala'],['back','Voltar','menu']],
    confirm: [['yes','Sim','sim'],['no','Não','não'],['back','Voltar ao menu','menu']],
    stale: 'Essa opção pertence a um menu anterior. Escolha novamente.',
  },
  'en-US': {
    button: 'View options', intro: 'How can I help with MusicScale?', category: 'What would you like to do?',
    home: [['schedules','Schedules','category:schedules'],['songs','Songs and setlist','category:songs'],['attendance','My attendance','category:attendance'],['history','History and copying','escalas passadas'],['other','Something else','9'],['human','Talk to the team','atendente'],['close','End conversation','encerrar conversa']],
    schedules: [['today','Today’s schedule','minha escala de hoje'],['next','Next schedule','minha próxima escala'],['date','Another date','consultar escala por data'],['back','Back','menu']],
    songs: [['repertoire','Setlist','repertório'],['key','Key','tom'],['chart','Chords','cifra'],['lyrics','Lyrics','letra'],['back','Back','menu']],
    attendance: [['status','Check attendance','minha presença'],['register','Respond to schedule','responder à escala'],['back','Back','menu']],
    confirm: [['yes','Yes','sim'],['no','No','não'],['back','Back to menu','menu']],
    stale: 'That option belongs to an earlier menu. Please choose again.',
  },
  'es-ES': {
    button: 'Ver opciones', intro: '¿Cómo puedo ayudarte con MusicScale?', category: '¿Qué te gustaría hacer?',
    home: [['schedules','Turnos','category:schedules'],['songs','Canciones y repertorio','category:songs'],['attendance','Mi asistencia','category:attendance'],['history','Historial y clonación','escalas passadas'],['other','Otro tema','9'],['human','Hablar con el equipo','atendente'],['close','Cerrar conversación','encerrar conversa']],
    schedules: [['today','Turno de hoy','minha escala de hoje'],['next','Próximo turno','minha próxima escala'],['date','Otra fecha','consultar escala por data'],['back','Volver','menu']],
    songs: [['repertoire','Repertorio','repertório'],['key','Tono','tom'],['chart','Acordes','cifra'],['lyrics','Letra','letra'],['back','Volver','menu']],
    attendance: [['status','Consultar asistencia','minha presença'],['register','Registrar asistencia','responder à escala'],['back','Volver','menu']],
    confirm: [['yes','Sí','sim'],['no','No','não'],['back','Volver al menú','menu']],
    stale: 'Esa opción pertenece a un menú anterior. Elige de nuevo.',
  },
} as const;

function menuRows(pending: Pending | null, locale: MusicDialogueLocale): readonly MenuRow[] | null {
  const copy = nativeMenus[locale];
  if (pending?.kind === 'menu') return copy.home;
  if (pending?.kind === 'category') return copy[pending.category];
  const labels = {
    'pt-BR': { yes: 'Vou participar', maybe: 'Talvez', no: 'Não posso ir', team: 'Copiar equipe', songs: 'Só repertório', keep: 'Manter horário', date: 'Buscar por data', back: 'Voltar ao menu', service: 'Escala', unknown: 'Horário não definido' },
    'en-US': { yes: 'I can attend', maybe: 'Maybe', no: 'I cannot attend', team: 'Copy team', songs: 'Songs only', keep: 'Keep time', date: 'Search by date', back: 'Back to menu', service: 'Schedule', unknown: 'Time not set' },
    'es-ES': { yes: 'Voy a participar', maybe: 'Tal vez', no: 'No puedo ir', team: 'Copiar equipo', songs: 'Solo repertorio', keep: 'Mantener horario', date: 'Buscar por fecha', back: 'Volver al menú', service: 'Turno', unknown: 'Hora sin definir' },
  }[locale];
  if (pending?.kind === 'attendance-choice') return [['accepted',labels.yes,'1'],['maybe',labels.maybe,'2'],['declined',labels.no,'3']];
  if (pending?.kind === 'clone-band') return [['yes',labels.team,'1'],['no',labels.songs,'2'],['back',labels.back,'menu']];
  if (pending?.kind === 'clone-time' && pending.source.time) return [['keep',labels.keep,'manter'],['back',labels.back,'menu']];
  if (pending?.kind === 'history-select') {
    const rows: MenuRow[] = pending.choices.slice(0,6).map((choice, index) => {
      const [year,month,day] = choice.date.split('-');
      const date = locale === 'en-US' ? month + '/' + day + '/' + year : day + '/' + month + '/' + year;
      const safe = (text: string) => text.replace(/[\u0000-\u001f]/g, ' ').trim();
      const title = (date + (choice.time ? ' · ' + choice.time : '')).slice(0,24);
      const detail = [safe(choice.event),safe(choice.location)].filter(Boolean).join(' · ') || labels.service;
      return ['scale' + (index+1), title, String(index+1), detail.slice(0,72)];
    });
    return [...rows,['date',labels.date,'buscar por data'],['back',labels.back,'menu']];
  }
  if (pending && ['confirmation','history-confirm','clone-confirm','attendance-confirm'].includes(pending.kind)) return copy.confirm;
  return null;
}

function categoryPrompt(category: Category, locale: MusicDialogueLocale) {
  const copy = nativeMenus[locale];
  return [copy.category, '', ...copy[category].map((row, index) => (index + 1) + '. ' + row[1])].join('\n');
}

export function attachNative(action: MusicDialogueAction, pending: Pending | null, locale: MusicDialogueLocale, eventId: string): MusicDialogueAction {
  // Only production's hashed event identifiers can become native selections.
  if (action.kind !== 'prompt' || !/^[a-f0-9]{32}$/.test(eventId)) return action;
  const rows = menuRows(pending, locale);
  if (!rows) return action;
  const copy = nativeMenus[locale];
  const prefix = eventId.slice(0,32);
  const body = pending?.kind === 'history-select' ? { 'pt-BR': 'Encontrei estas escalas. Selecione a que você quer clonar ou busque por outra data.', 'en-US': 'I found these schedules. Select one to copy or search by date.', 'es-ES': 'Encontré estos turnos. Selecciona uno para clonar o busca otra fecha.' }[locale] : pending?.kind === 'menu' ? (action.text.startsWith(copy.stale) ? copy.stale + '\n' : '') + copy.intro + '\n' + copy.category
    : pending?.kind === 'category' ? copy.category : action.text;
  if (body.length > 1024) return action;
  return { ...action, interactive: {
    menuId: 'ms-' + prefix, body,
    ...(rows.length > 3 || pending?.kind === 'history-select' ? { listButton: copy.button } : {}),
    rows: rows.map(row => ({ id: 'ms:' + prefix + ':' + row[0], title: row[1], ...(row[3] ? { description: row[3] } : {}) })),
  } };
}

function respond(question: string, pending: Pending | null, locale: MusicDialogueLocale): { action: MusicDialogueAction; pending: Pending | null } {
  const copy = alternatives[locale];
  let clean = normalizeQuestion(question);
  const prompt = (text: string, next: Pending | null) => ({ action: { kind: 'prompt' as const, text }, pending: next });
  const menu = (intro = '') => prompt(intro + copy.choices, { kind: 'menu' });
  if (pending?.kind === 'category') {
    const rows = nativeMenus[locale][pending.category];
    const index = /^([1-5])[.)]?$/.exec(clean)?.[1];
    if (index && !rows[Number(index)-1]) return prompt(categoryPrompt(pending.category, locale), pending);
    if (index) { question = rows[Number(index)-1][2]; clean = normalizeQuestion(question); pending = null; }
  }
  if (requestsWhatsAppLink(question)) return { action: { kind: 'link', locale }, pending: null };
  // A menu reset abandons pending confirmations without executing writes.
  if (/^(?:menu|opcoes|options|opciones|inicio|start over|volver al inicio)[ .!?]*$/.test(clean)) return menu();
  const menuNumber = pending?.kind === 'menu' ? /^(10|11|[1-9])[.)]?$/.exec(clean)?.[1] : undefined;
  const intentQuestion = menuNumber === '10' ? 'escalas passadas' : menuNumber === '11' ? 'responder à escala' : question;
  const attendance = respondToAttendance(intentQuestion, pending?.kind === 'attendance-choice' || pending?.kind === 'attendance-confirm' ? pending : null, locale);
  if (attendance) return attendance;
  const scalePending = pending && (pending.kind.startsWith('history-') || pending.kind.startsWith('clone-')) ? pending as ScaleHistoryPending : null;
  const scaleHistory = respondToScaleHistory(intentQuestion, scalePending, locale);
  if (scaleHistory) return scaleHistory;
  if (pending?.kind === 'confirmation' && yes.test(clean)) {
    return { action: { kind: 'query', question: pending.question, locale }, pending: null };
  }
  if (no.test(clean)) return menu(copy.rejected);
  if (yes.test(clean)) return pending ? menu() : menu(copy.unknown);

  if (!pending && /^(?:oi+|ola+|opa|bom dia|boa tarde|boa noite|hello|hi|hola|menu|opcoes|como voce pode me ajudar|how can you help|como puedes ayudar|(?:oi |ola )?music[ -]?scale)[ .!?]*$/.test(clean)) {
    return menu(copy.welcome);
  }
  const number = menuNumber;
  if (!number && /^(?:10|11|[1-9])[.)]?$/.test(clean)) {
    if (pending?.kind === 'confirmation') return prompt(copy.confirm.replace('{topic}', topicFor(pending.question, locale, understandConnectQuestion(pending.question, true))), pending);
    if (pending?.kind === 'date') return prompt(copy.date, pending);
    if (pending?.kind === 'song') return prompt(copy.song, pending);
    return menu();
  }
  if (number === '9') return prompt(copy.other, null);
  if (number === '3') return prompt(copy.date, { kind: 'date' });
  if (number === '5' || number === '6' || number === '7') {
    return prompt(copy.song, { kind: 'song', field: number === '5' ? 'tom' : number === '6' ? 'cifra' : 'letra' });
  }
  const direct = normalizeMusicQuestionForWhatsApp(question);
  let query = number === '4' ? 'repertório' : number === '8' ? 'minha presença' : musicScheduleShortcut(number ?? direct);
  const field = /^(?:(?:qual|me (?:manda|envia)|manda|envia|quero|ver) (?:e )?(?:o |a )?)?(tom|cifra|letra)[ .!?]*$/u.exec(direct)?.[1] as SongField | undefined;
  if (field) return prompt(copy.song, { kind: 'song', field });
  let understanding = understandConnectQuestion(query, true);
  if (pending?.kind === 'song' && understanding.intent === 'unknown' && !understanding.clarification && direct) {
    query = `${pending.field} de ${question.trim().slice(0, 180)}`;
    understanding = understandConnectQuestion(query, true);
  }
  if (understanding.clarification === 'date_prompt' || pending?.kind === 'date' && understanding.intent === 'unknown') {
    return prompt(copy.date, { kind: 'date' });
  }
  if (understanding.intent === 'unknown') {
    return menu(understanding.clarification === 'schedule_choice' ? '' : copy.unknown);
  }
  if (understanding.intent === 'get_next_schedule_chart' && !resolveConnectSongRequest(query)) {
    return prompt(copy.song, { kind: 'song', field: 'cifra' });
  }
  return prompt(copy.confirm.replace('{topic}', topicFor(query, locale, understanding)), { kind: 'confirmation', question: confirmedQuery(query, understanding) });
}

export function applyMusicDialogue(previous: MusicDialogueState | null, input: MusicDialogueInput, nowMs: number) {
  if (previous && (previous.organizationId !== input.organizationId || previous.conversationId !== input.conversationId)) {
    throw new Error('MUSIC_DIALOGUE_SCOPE_MISMATCH');
  }
  const current = previous && previous.expiresAt > nowMs ? previous : null;
  if (current && Object.hasOwn(current.actions, input.eventId)) {
    const action = current.actions[input.eventId];
    const superseded = (action.kind === 'attendance-save' || action.kind === 'clone') && Object.keys(current.actions).at(-1) !== input.eventId;
    return { state: current, decision: superseded ? null : action, duplicate: true };
  }
  if (current && input.occurredAt < current.occurredAt) return { state: current, decision: null, duplicate: true };
  const locale = current?.pending ? current.locale : input.locale;
  let result: ReturnType<typeof respond>;
  if (input.selectionId) {
    const lastEventId = current && Object.keys(current.actions).at(-1);
    const last = lastEventId && current?.actions[lastEventId];
    const rows = menuRows(current?.pending ?? null, locale);
    const selected = lastEventId && last && last.kind === 'prompt' && last.interactive?.rows.some(row => row.id === input.selectionId)
      ? rows?.find(row => input.selectionId === 'ms:' + lastEventId.slice(0,32) + ':' + row[0]) : undefined;
    if (!selected) {
      const reset = respond('menu', null, locale);
      result = { ...reset, action: { kind: 'prompt', text: nativeMenus[locale].stale + '\n\n' + alternatives[locale].choices } };
    } else if (selected[2].startsWith('category:')) {
      const category = selected[2].slice(9) as Category;
      result = { action: { kind: 'prompt', text: categoryPrompt(category, locale) }, pending: { kind: 'category', category } };
    } else {
      result = respond(selected[2], current?.pending ?? null, locale);
    }
  } else {
    result = respond(input.question, current?.pending ?? null, locale);
  }
  const { pending } = result;
  const action = attachNative(result.action, pending, locale, input.eventId);
  const actions = Object.fromEntries([...Object.entries(current?.actions ?? {}).slice(-19), [input.eventId, action]]);
  return { state: {
    organizationId: input.organizationId, conversationId: input.conversationId,
    occurredAt: input.occurredAt, expiresAt: nowMs + 15 * 60_000,
    locale, pending, actions,
  }, decision: action, duplicate: false };
}
