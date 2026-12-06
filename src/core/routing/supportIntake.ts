/** Public, self-reported routing metadata. Never identity, tenant or permission evidence. */
export const SUPPORT_PRODUCTS = { hub: 'MillionsNest', musicscale: 'MusicScale', nestfinance: 'NestFinance', nestjourney: 'NestJourney', nestlocal: 'NestLocal', nestaffiliate: 'NestAffiliate', lumevia: 'Lumévia Studio' } as const;
export const SUPPORT_SOURCES = ['website', 'app', 'hub', 'whatsapp'] as const;
export const SUPPORT_TOPICS = ['help', 'error', 'access', 'billing', 'sales', 'other'] as const;
export type SupportContext = {
  product: keyof typeof SUPPORT_PRODUCTS;
  source: typeof SUPPORT_SOURCES[number];
  topic: typeof SUPPORT_TOPICS[number];
};
export const SUPPORT_COPY = {
  'pt-BR': { title: 'Como podemos ajudar?', subtitle: 'Atendimento oficial MillionsNest', action: 'Continuar no WhatsApp', hint: 'A mensagem será preparada. Toque em Enviar no WhatsApp para iniciar o atendimento.', privacy: 'Não envie senhas, códigos de acesso ou dados de cartão.', unavailable: 'Não foi possível abrir o WhatsApp agora. Tente novamente em instantes.', topics: { help: 'Ajuda para usar', error: 'Algo não funcionou', access: 'Entrar na minha conta', billing: 'Assinatura e cobrança', sales: 'Conhecer os planos', other: 'Outro assunto' }, sources: { website: 'Site', app: 'Aplicativo', hub: 'Painel MillionsNest', whatsapp: 'WhatsApp' }, greeting: 'Olá! Preciso de atendimento sobre' },
  'en-US': { title: 'How can we help?', subtitle: 'Official MillionsNest support', action: 'Continue on WhatsApp', hint: 'Your message will be prepared. Tap Send in WhatsApp to start the conversation.', privacy: 'Do not send passwords, sign-in codes or card details.', unavailable: 'Could not open WhatsApp right now. Please try again shortly.', topics: { help: 'Help using the app', error: 'Something went wrong', access: 'Sign in to my account', billing: 'Subscription and billing', sales: 'Explore plans', other: 'Something else' }, sources: { website: 'Website', app: 'Application', hub: 'MillionsNest dashboard', whatsapp: 'WhatsApp' }, greeting: 'Hello! I need support with' },
  'es-ES': { title: '¿Cómo podemos ayudarte?', subtitle: 'Atención oficial MillionsNest', action: 'Continuar en WhatsApp', hint: 'El mensaje estará preparado. Pulsa Enviar en WhatsApp para iniciar la conversación.', privacy: 'No envíes contraseñas, códigos de acceso ni datos de tarjeta.', unavailable: 'No se pudo abrir WhatsApp ahora. Inténtalo de nuevo en unos instantes.', topics: { help: 'Ayuda para usar', error: 'Algo no funcionó', access: 'Entrar en mi cuenta', billing: 'Suscripción y cobros', sales: 'Conocer los planes', other: 'Otro asunto' }, sources: { website: 'Sitio web', app: 'Aplicación', hub: 'Panel MillionsNest', whatsapp: 'WhatsApp' }, greeting: '¡Hola! Necesito ayuda con' },
} as const;
export type SupportLocale = keyof typeof SUPPORT_COPY;
export function validSupportContext(value: unknown): value is SupportContext {
  if (!value || typeof value !== 'object') return false;
  const v = value as SupportContext;
  return typeof v.product === 'string' && typeof v.source === 'string' && typeof v.topic === 'string' && Object.hasOwn(SUPPORT_PRODUCTS, v.product) && SUPPORT_SOURCES.includes(v.source) && SUPPORT_TOPICS.includes(v.topic);
}
export function supportMarker(context: SupportContext): string {
  return `[mn-support:v1:${context.product}:${context.source}:${context.topic}]`;
}
export function parseSupportContext(text: string): SupportContext | null {
  const markers = text.match(/\[mn-support:[^\]\r\n]*\]/g) ?? [];
  if (markers.length !== 1) return null;
  const match = markers[0].match(/^\[mn-support:v1:([a-z]+):([a-z]+):([a-z]+)\]$/);
  if (!match) return null;
  const context = { product: match[1], source: match[2], topic: match[3] };
  return validSupportContext(context) ? context : null;
}
export function supportDescription(context: SupportContext, locale: SupportLocale): string {
  return `${SUPPORT_PRODUCTS[context.product]} · ${SUPPORT_COPY[locale].sources[context.source]} · ${SUPPORT_COPY[locale].topics[context.topic]}`;
}

/** Explicit public routing only: never evidence of identity or permission. */
export function additionalPublicSupportContext(text: string): SupportContext | null {
  if (text.length > 2048 || /\[mn-(?:origin|support):/i.test(text)) return null;
  const clean = text.normalize('NFD').replace(/\p{Mark}/gu, '').toLowerCase();
  const matches = [
    ['hub', /\b(?:millionsnest(?:\s+hub|\s+connect)?|hub millionsnest)\b/],
    ['nestlocal', /\bnest[ -]?local\b/],
    ['nestaffiliate', /\bnest[ -]?affiliate\b/],
    ['musicscale', /\bmusic[ -]?scale\b/],
    ['nestfinance', /\bnest[ -]?finance\b/],
    ['nestjourney', /\bnest[ -]?journey\b/],
    ['lumevia', /\blumevia\b/],
  ] as const;
  const found = matches.filter(([, pattern]) => pattern.test(clean));
  const product = found[0]?.[0];
  if (found.length !== 1 || (product !== 'hub' && product !== 'nestlocal' && product !== 'nestaffiliate')) return null;
  const topic = /\b(?:preco|planos?|orcamento|pricing|price|precio)\b/.test(clean) ? 'sales'
    : /\b(?:cobranca|assinatura|pagamento|billing|subscription|pago)\b/.test(clean) ? 'billing'
    : /\b(?:erro|falha|nao funciona|error|failed)\b/.test(clean) ? 'error'
    : /\b(?:acesso|login|entrar|access|sign in|acceso)\b/.test(clean) ? 'access' : 'help';
  return { product, source: 'whatsapp', topic };
}

export function supportQueueReply(context: SupportContext | null, text: string, displayName?: string): string {
  const clean = text.normalize('NFD').replace(/\p{Mark}/gu, '').toLowerCase();
  const locale: SupportLocale = /\b(?:hello|hi|i need|please|support with|help with|good morning|good afternoon)\b/.test(clean) ? 'en-US'
    : /\b(?:hola|necesito|ayuda|buenos dias|buenas tardes|buenas noches)\b/.test(clean) ? 'es-ES' : 'pt-BR';
  const name = displayName?.trim().match(/^[\p{L}][\p{L}\p{M}'’-]{0,39}(?=\s|$)/u)?.[0];
  const product = context ? SUPPORT_PRODUCTS[context.product] : null;
  const greetings = { 'pt-BR': 'Oi', 'en-US': 'Hi', 'es-ES': '¡Hola' };
  const greeting = greetings[locale] + (name ? ', ' + name : '') + '!';
  const copy = {
    'pt-BR': {
      intro: 'Sou o atendimento automático da MillionsNest.',
      received: product ? 'Recebi sua mensagem sobre ' + product + ' e deixei tudo registrado para nossa equipe.' : 'Recebi sua mensagem e deixei o atendimento registrado para nossa equipe.',
      question: !context ? 'Pode me dizer qual aplicativo e o que você precisa?' : context.topic === 'access' ? 'O que acontece quando você tenta entrar?' : context.topic === 'error' ? 'Em qual tela aconteceu o problema?' : context.topic === 'billing' ? 'Qual é sua dúvida sobre assinatura ou cobrança?' : context.topic === 'sales' ? 'O que você gostaria de conhecer sobre o produto?' : 'Pode me contar um pouco mais sobre o que você precisa?',
      privacy: 'Não envie senhas, códigos de acesso ou dados de cartão.',
    },
    'en-US': {
      intro: 'I’m the MillionsNest automated assistant.',
      received: product ? 'I’ve recorded your message about ' + product + ' for our team.' : 'I’ve recorded your request for our team.',
      question: !context ? 'Which app and what do you need help with?' : context.topic === 'access' ? 'What happens when you try to sign in?' : context.topic === 'error' ? 'Which screen had the problem?' : context.topic === 'billing' ? 'What is your subscription or billing question?' : context.topic === 'sales' ? 'What would you like to know about the product?' : 'Could you tell us a little more about what you need?',
      privacy: 'Please do not send passwords, sign-in codes or card details.',
    },
    'es-ES': {
      intro: 'Soy el asistente automático de MillionsNest.',
      received: product ? 'He registrado tu mensaje sobre ' + product + ' para nuestro equipo.' : 'He registrado tu solicitud para nuestro equipo.',
      question: !context ? '¿Con qué aplicación necesitas ayuda?' : context.topic === 'access' ? '¿Qué sucede cuando intentas entrar?' : context.topic === 'error' ? '¿En qué pantalla ocurrió el problema?' : context.topic === 'billing' ? '¿Cuál es tu duda sobre la suscripción o el cobro?' : context.topic === 'sales' ? '¿Qué te gustaría saber sobre el producto?' : '¿Puedes contarnos un poco más sobre lo que necesitas?',
      privacy: 'No envíes contraseñas, códigos de acceso ni datos de tarjetas.',
    },
  }[locale];
  return [greeting + ' ' + copy.intro, copy.received, copy.question, copy.privacy].join('\n\n');
}
