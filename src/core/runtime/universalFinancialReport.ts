/**
 * Deterministic, isolated report rendering candidate (Connect #467).
 * Only accepts a minimized projection from a domain-authorized tool.
 * Scope comparison is defense in depth, NOT authentication or authorization.
 * No domain calculations, network, external assets, storage or dispatch.
 */
type Product = 'nestbalance' | 'nestfinance';
type Locale = 'pt-BR' | 'en' | 'es';
type Scope = Readonly<{ product: Product; scopeRef: string; actorRef: string }>;
type Row = Readonly<{ label: string; amountCents: number; date: string }>;
export type FinancialReportProjection = Readonly<{
  scope: Scope; locale: Locale; currency: 'BRL';
  title: string; scopeLabel: string;
  periodStart: string; periodEnd: string; generatedAt: string;
  basis: 'fact' | 'projection' | 'hypothesis';
  totalCents: number; rows: readonly Row[];
}>;
type RenderResult =
  | { kind: 'rendered'; svg: string; accessibleText: string; dispatchAllowed: false }
  | { kind: 'blocked'; reason: 'invalid_projection' | 'scope_mismatch'; dispatchAllowed: false };

const copy = {
  'pt-BR': { total: 'Total informado', period: 'Período', generated: 'Gerado em', scope: 'Escopo', fact: 'Dados registrados', projection: 'Projeção', hypothesis: 'Hipótese', empty: 'Nenhum item informado' },
  en: { total: 'Reported total', period: 'Period', generated: 'Generated at', scope: 'Scope', fact: 'Recorded data', projection: 'Projection', hypothesis: 'Hypothesis', empty: 'No items reported' },
  es: { total: 'Total informado', period: 'Período', generated: 'Generado el', scope: 'Ámbito', fact: 'Datos registrados', projection: 'Proyección', hypothesis: 'Hipótesis', empty: 'Ningún elemento informado' },
} as const;
const brands = { nestbalance: { name: 'NestBalance', accent: '#08786E' }, nestfinance: { name: 'NestFinance', accent: '#2458A5' } } as const;
function isLabel(x: unknown, max: number): x is string {
  // Reject controls, bidirectional formatting, unpaired surrogates and line breaks.
  return typeof x === 'string' && x.trim() === x && x.length > 0 &&
    [...x].length <= max && !/[\p{Cc}\p{Cf}\p{Cs}\p{Zl}\p{Zp}\uFFFE\uFFFF]/u.test(x);
}
function isDate(x: unknown): x is string {
  if (typeof x !== 'string' || !/^\d{4}-\d{2}-\d{2}$/.test(x)) return false;
  const ms = Date.parse(x + 'T00:00:00.000Z');
  return Number.isFinite(ms) && new Date(ms).toISOString().slice(0,10) === x;
}
function isTimestamp(x: unknown): x is string {
  if (typeof x !== 'string' || !/^\d{4}-\d{2}-\d{2}T\d{2}:\d{2}:\d{2}\.\d{3}Z$/.test(x)) return false;
  const ms = Date.parse(x);
  return Number.isFinite(ms) && new Date(ms).toISOString() === x;
}
function isScope(x: Scope | null | undefined): x is Scope {
  return !!x && (x.product === 'nestbalance' || x.product === 'nestfinance') &&
    isLabel(x.scopeRef,180) && isLabel(x.actorRef,180);
}
const integer = (x: unknown): x is number => typeof x === 'number' && Number.isSafeInteger(x);
const escape = (s: string) => s.replace(/[&<>"']/g, c => ({'&':'&amp;','<':'&lt;','>':'&gt;','"':'&quot;',"'":'&apos;'}[c]!));
function money(cents: number, locale: Locale): string {
  const raw = BigInt(cents);
  const abs = raw < 0n ? -raw : raw;
  const grouped = (abs / 100n).toString().replace(/\B(?=(\d{3})+(?!\d))/g, locale === 'en' ? ',' : '.');
  return (raw < 0n ? '−' : '') + 'R$ ' + grouped + (locale === 'en' ? '.' : ',') + (abs % 100n).toString().padStart(2,'0');
}
export function renderFinancialReport(p: FinancialReportProjection, expected: Scope): RenderResult {
  const invalid = {kind:'blocked',reason:'invalid_projection',dispatchAllowed:false} as const;
  if (!p || !isScope(p.scope) || !isScope(expected)) return invalid;
  if (p.scope.product !== expected.product || p.scope.scopeRef !== expected.scopeRef || p.scope.actorRef !== expected.actorRef)
    return {kind:'blocked',reason:'scope_mismatch',dispatchAllowed:false};
  if (!Object.hasOwn(copy,p.locale) || p.currency !== 'BRL' ||
      !['fact','projection','hypothesis'].includes(p.basis) ||
      !isLabel(p.title,36) || !isLabel(p.scopeLabel,36) ||
      !isDate(p.periodStart) || !isDate(p.periodEnd) || p.periodStart > p.periodEnd ||
      !isTimestamp(p.generatedAt) || !integer(p.totalCents) ||
      !Array.isArray(p.rows) || p.rows.length > 12 ||
      !p.rows.every(r => !!r && isLabel(r.label,36) && integer(r.amountCents) && isDate(r.date))) return invalid;
  const t = copy[p.locale], brand = brands[p.scope.product];
  const width = 1080, height = 552 + Math.max(1,p.rows.length) * 100;
  const amount = money(p.totalCents,p.locale);
  const text = (x:number,y:number,s:string,size:number,fill:string,anchor='start',weight=400) =>
    '<text x="'+x+'" y="'+y+'" font-size="'+size+'" font-weight="'+weight+'" fill="'+fill+'" text-anchor="'+anchor+'">'+escape(s)+'</text>';
  const summary = [brand.name, p.title, t[p.basis], t.scope+': '+p.scopeLabel,
    t.period+': '+p.periodStart+' — '+p.periodEnd, t.total+': '+amount,
    ...p.rows.map(r => r.date+' · '+r.label+' · '+money(r.amountCents,p.locale)),
    ...(p.rows.length ? [] : [t.empty]), t.generated+': '+p.generatedAt].join('\n');
  const rows = p.rows.map((r,i) => {
    const y=404+i*100;
    return '<path d="M64 '+(y+76)+' H1016" stroke="#D9E2EC"/>'+
      text(64,y,r.label,26,'#17243B','start',600)+
      text(64,y+36,r.date,22,'#52637A')+
      text(1016,y+36,money(r.amountCents,p.locale),28,'#17243B','end',600);
  }).join('');
  const svg = '<svg xmlns="http://www.w3.org/2000/svg" width="'+width+'" height="'+height+'" viewBox="0 0 '+width+' '+height+'" role="img" aria-labelledby="report-title report-description">'+
    '<title id="report-title">'+escape(p.title)+'</title><desc id="report-description">'+escape(summary)+'</desc>'+
    '<rect width="100%" height="100%" fill="#F8FAFC"/><g font-family="sans-serif">'+
    text(64,64,brand.name,28,brand.accent,'start',700)+text(1016,64,t[p.basis],24,brand.accent,'end',600)+
    text(64,124,p.title,36,'#17243B','start',700)+
    text(64,168,t.scope+': '+p.scopeLabel,24,'#52637A')+
    text(64,206,t.period+': '+p.periodStart+' — '+p.periodEnd,24,'#52637A')+
    '<rect x="64" y="238" width="952" height="116" rx="20" fill="#17243B"/>'+
    text(92,276,t.total,24,'#D6E0EC')+text(92,328,amount,40,'#FFFFFF','start',700)+
    (p.rows.length ? rows : text(64,422,t.empty,26,'#52637A'))+
    text(64,height-36,t.generated+': '+p.generatedAt,22,'#52637A')+'</g></svg>';
  return {kind:'rendered',svg,accessibleText:summary,dispatchAllowed:false};
}
