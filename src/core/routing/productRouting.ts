import { isEcosystemNavigation } from './connectProductMenu';
import { attendanceIntent } from '../runtime/whatsappAttendance';
import { createHash, createHmac, timingSafeEqual } from 'node:crypto';
import { resolveConnectCoreIntent } from '../runtime/connectCore';
import { understandConnectQuestion, requestsWhatsAppLink } from '../runtime/connectQuestionUnderstanding';
import { normalizeMusicQuestionForWhatsApp } from '../runtime/whatsappMusicDialogue';
import { parseSupportContext } from './supportIntake';
export type ConnectProduct = 'musicscale' | 'nestfinance' | 'nestjourney';
export const CONNECT_PRODUCTS = {
  musicscale: { label: 'MusicScale', tools: ['get_next_schedule', 'get_next_schedule_repertoire', 'get_next_schedule_presence', 'get_next_schedule_chart'] },
  nestfinance: { label: 'NestFinance', tools: [] },
  nestjourney: { label: 'NestJourney', tools: [] },
} as const;
/** Optional product owners are requested assignees, never an authorization grant. */
export function parseProductSupportOwners(raw: string | undefined): Partial<Record<ConnectProduct, string>> {
  if (raw === undefined) return {};
  try {
    const value = JSON.parse(raw);
    if (!value || typeof value !== 'object' || Array.isArray(value) || Object.entries(value).some(([product, uid]) =>
      !Object.hasOwn(CONNECT_PRODUCTS, product) || typeof uid !== 'string' || !uid.trim() || uid !== uid.trim() || uid.length > 180 || /[\\/\u0000-\u001f]/.test(uid))) throw new Error();
    return value;
  } catch { throw new Error('PRODUCT_SUPPORT_OWNERS_INVALID'); }
}
export type ProductRouteDecision = {
  product: ConnectProduct | null; kind: 'route' | 'clarify';
  source: 'explicit_product' | 'signed_origin' | 'conversation_context' | 'music_intent' | 'domain_intent' | 'support_entry' | 'menu_selection' | 'ambiguous';
};
export function routingId(...parts: string[]) { return createHash('sha256').update(JSON.stringify(parts)).digest('hex'); }
/** Origin proves product provenance only. It never grants identity, tenant access or tools. */
export function verifyProductOrigin(text: string, secret: string | undefined, nowMs: number): ConnectProduct | null {
  const match = text.match(/\[mn-origin:([A-Za-z0-9_-]+)\.([A-Za-z0-9_-]+)\]/);
  if (!match || !secret || secret.length < 32 || match[0].length > 2048) return null;
  try {
    const signature = Buffer.from(match[2], 'base64url');
    const expected = createHmac('sha256', secret).update('connect-product-origin:v1:' + match[1]).digest();
    if (signature.length !== expected.length || !timingSafeEqual(signature, expected)) return null;
    const payload = JSON.parse(Buffer.from(match[1], 'base64url').toString('utf8'));
    if (payload.version !== 1 || !Object.hasOwn(CONNECT_PRODUCTS, payload.product) ||
        !Number.isSafeInteger(payload.issuedAt) || !Number.isSafeInteger(payload.expiresAt) ||
        payload.issuedAt > nowMs + 30000 || payload.expiresAt <= nowMs ||
        payload.expiresAt <= payload.issuedAt || payload.expiresAt - payload.issuedAt > 600000) return null;
    return payload.product;
  } catch { return null; }
}
/** Only high-confidence, public product hints. This is routing, NOT authority to
 * read app data or execute a tool; ambiguous/cross-app hints need a person.
 * Product names and valid signed origins always take precedence.
 */
function unambiguousDomainHint(clean: string): { product: ConnectProduct | null; ambiguous: boolean } {
  const exactWord = (word: string) => new RegExp(`(?:^|[^a-z])${word}(?=$|[^a-z])`, 'u').test(clean);
  const containsAny = (words: string[]) => words.some(exactWord);
  const finance = containsAny(['dizimo', 'dizimos', 'comprovante', 'comprovantes',
    'tesouraria', 'despesa', 'despesas', 'extrato', 'balancete', 'tithe',
    'tithes', 'receipt', 'receipts', 'treasury', 'diezmo', 'diezmos',
    'comprobante', 'comprobantes', 'tesoreria']) ||
    /(?:contagem|fechamento) (?:dos? )?(?:dizimos?|ofertas)\b/u.test(clean);
  const journey = containsAny(['discipulado', 'visitante', 'visitantes', 'acolhimento',
    'discipleship', 'visitor', 'visitors', 'acogida']) ||
    /\b(?:casa de paz|casas de paz|primeiro contato|integracao de visitantes|first contact)\b/u.test(clean);
  const musicQuestion = normalizeMusicQuestionForWhatsApp(clean);
  const understanding = understandConnectQuestion(musicQuestion, true);
  const music = attendanceIntent(clean) !== null || understanding.intent !== 'unknown' || understanding.clarification === 'schedule_choice' || requestsWhatsAppLink(clean) ||
    /\b(?:louvor|repertorio|cifra|cifras|escalas?|escalad[oa]s?|presenca|confirmacao|tom|letra|escala de louvor|escalas de louvor|worship|setlist|chords|repertoire|alabanza)\b/u.test(clean);
  const matches: ConnectProduct[] = [];
  if (music) matches.push('musicscale');
  if (finance) matches.push('nestfinance');
  if (journey) matches.push('nestjourney');
  return { product: matches.length === 1 ? matches[0] : null, ambiguous: matches.length > 1 };
}
export function routeProduct(text: string, current: ConnectProduct | null, nowMs: number, originSecret?: string): ProductRouteDecision {
  if (isEcosystemNavigation(text)) return { product: null, kind: 'clarify', source: 'ambiguous' };
  const clean = text.replace(/\[mn-(?:origin|support):[^\]]*\]/g, '').normalize('NFD').replace(/[\u0300-\u036f]/g, '').toLowerCase();
  const explicit = (Object.keys(CONNECT_PRODUCTS) as ConnectProduct[]).filter(p => new RegExp(`\\b${p.replace(/^(music|nest)/, '$1[ -]?')}\\b`, 'i').test(clean));
  const signed = verifyProductOrigin(text, originSecret, nowMs);
  if (explicit.length > 1 || text.includes('[mn-origin:') && !signed || signed && explicit.length && explicit[0] !== signed) {
    return { product: current, kind: 'clarify', source: 'ambiguous' };
  }
  const support = parseSupportContext(text);
  if (!signed && support && Object.hasOwn(CONNECT_PRODUCTS, support.product)) {
    const product = support.product as ConnectProduct;
    if (explicit.length && explicit[0] !== product) return { product: current, kind: 'clarify', source: 'ambiguous' };
    return { product, kind: 'route', source: 'support_entry' };
  }
  if (/^(?:trocar (?:de )?(?:app|aplicativo)|escolher (?:outro )?aplicativo|change app|cambiar de aplicacion)[.!?\s]*$/.test(clean.trim())) {
    return { product: current, kind: 'clarify', source: 'ambiguous' };
  }
  if (explicit.length === 1) return { product: explicit[0], kind: 'route', source: signed ? 'signed_origin' : 'explicit_product' };
  if (signed) return { product: signed, kind: 'route', source: 'signed_origin' };
  const hint = unambiguousDomainHint(clean);
  if (hint.ambiguous || (current && hint.product && hint.product !== current))
    return { product: current, kind: 'clarify', source: 'ambiguous' };
  if (current) return { product: current, kind: 'route', source: 'conversation_context' };
  if (hint.product)
    return { product: hint.product, kind: 'route',
      source: hint.product === 'musicscale' && resolveConnectCoreIntent(clean) !== 'unknown'
        ? 'music_intent' : 'domain_intent' };
  return { product: null, kind: 'clarify', source: 'ambiguous' };
}
export type ProductRoutingState = {
  organizationId: string; conversationId: string; product: ConnectProduct | null;
  lastOrder: string; decisions: Record<string, ProductRouteDecision>;
  history: Array<{ eventId: string; product: ConnectProduct; occurredAt: string }>;
};
export interface ProductRouteStore {
  resetMusicDialogue?(input:{organizationId:string;conversationId:string;eventId:string;occurredAt:string},nowMs:number):Promise<unknown>;
  decide(input: { organizationId: string; conversationId: string; eventId: string; occurredAt: string; text: string }, nowMs: number, originSecret?: string): Promise<ProductRouteDecision | null>;
}
export function applyProductRoute(state: ProductRoutingState | null, input: Parameters<ProductRouteStore['decide']>[0], nowMs: number, originSecret?: string) {
  if (state && (state.organizationId !== input.organizationId || state.conversationId !== input.conversationId)) throw new Error('PRODUCT_ROUTING_SCOPE_MISMATCH');
  if (state && Object.hasOwn(state.decisions, input.eventId)) return { state, decision: state.decisions[input.eventId], duplicate: true };
  const order = `${new Date(input.occurredAt).toISOString()}:${input.eventId}`;
  if (state && order.slice(0, 24) < state.lastOrder.slice(0, 24)) return { state, decision: null, duplicate: true };
  const previous = state && Object.values(state.decisions).at(-1);
  const choice = /^([1-3])[.)]?$/.exec(input.text.trim())?.[1];
  const selected = choice && previous && previous.kind === 'clarify' && nowMs - Date.parse(state.lastOrder.slice(0, 24)) < 15 * 60_000
    ? (['musicscale', 'nestfinance', 'nestjourney'] as const)[Number(choice) - 1] : null;
  const decision: ProductRouteDecision = selected ? { product: selected, kind: 'route', source: 'menu_selection' }
    : routeProduct(input.text, state?.product ?? null, nowMs, originSecret);
  const next: ProductRoutingState = state ? { ...state, decisions: { ...state.decisions }, history: [...state.history] } : {
    organizationId: input.organizationId, conversationId: input.conversationId, product: null, lastOrder: '', decisions: {}, history: [],
  };
  if (isEcosystemNavigation(input.text)) next.product = null;
  if (decision.kind === 'route' && decision.product !== next.product) {
    next.product = decision.product;
    next.history.push({ eventId: input.eventId, product: decision.product!, occurredAt: new Date(input.occurredAt).toISOString() });
    next.history = next.history.slice(-20);
  }
  next.lastOrder = order;
  Object.defineProperty(next.decisions, input.eventId, { value: decision, enumerable: true, writable: true, configurable: true });
  next.decisions = Object.fromEntries(Object.entries(next.decisions).slice(-100));
  return { state: next, decision, duplicate: false };
}
