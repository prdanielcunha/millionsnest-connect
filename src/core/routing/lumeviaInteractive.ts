import type { WhatsAppInteractive } from '../channels/metaWhatsAppProvider';
import { lumeviaPrice, type LumeviaCatalog } from './lumeviaPricing';
import { lumeviaMenuChoice, lumeviaQuoteDetails, lumeviaQuoteGreeting, lumeviaSalesReply, matchingFormat } from './lumeviaSales';
import type { SupportContext } from './supportIntake';

type FormatId = LumeviaCatalog['products'][number]['id'];
type Choice = NonNullable<ReturnType<typeof lumeviaMenuChoice>>;
type Action = Choice | 'close' | `format-${FormatId}` | 'more' | 'conditions';
type Option = readonly [Action, string];
export type LumeviaMenu = 'home' | 'formats' | 'conditions' | 'next' | `format-${FormatId}`;

const menuOptions = [
  ['prices', 'Preços e formatos'], ['examples', 'Ver exemplos'], ['deadline', 'Prazo e personalização'],
  ['delivery', 'Entrega e recursos'], ['conditions', 'Pagamento e ajustes'],
  ['tracking', 'Minha encomenda'], ['human', 'Falar com a equipe'], ['close','Encerrar conversa'],
] as const satisfies readonly Option[];

const formatOptions = [
  ['format-cinema', 'Filme de Convite'], ['format-cinema-experience', 'Filme + Interativo'],
  ['format-magic', 'Revelação sem filme'], ['format-digital', 'Digital com botões'],
  ['format-signature', 'Filme exclusivo'], ['format-signature-experience', 'Filme + efeito exclusivo'],
] as const satisfies readonly Option[];
const back = ['menu', 'Voltar ao menu'] as const;
const human = ['human', 'Falar com a equipe'] as const;

function options(menu: LumeviaMenu): readonly Option[] {
  if (menu === 'home') return menuOptions;
  if (menu === 'formats') return [...formatOptions, back];
  if (menu === 'conditions') return [['payment', 'Pagamento'], ['policy', 'Ajustes e revisões'], ['extras', 'Adicionais'], back];
  if (menu.startsWith('format-')) return [['examples', 'Ver exemplos'], ['human', 'Pedir proposta'], ['more', 'Mais opções']];
  return [human, back];
}

export function storedLumeviaMenu(messageType: string): LumeviaMenu | undefined {
  const value = messageType.startsWith('lum-menu:') ? messageType.slice(9) : '';
  if (value === 'home' || value === 'formats' || value === 'conditions' || value === 'next') return value;
  return formatOptions.find(([id]) => id === value)?.[0];
}

export function lumeviaInteractiveAction(menu: LumeviaMenu, value: string, viaButton: boolean): Action | undefined {
  const choices = options(menu);
  if (viaButton) return choices.find(([id]) => value === `lum:${menu}:${id}`)?.[0];
  const index = value.trim().match(/^([1-9])[.)]?$/)?.[1];
  return index ? choices[Number(index) - 1]?.[0] : undefined;
}

export function lumeviaActionLabel(action: Action, menu: LumeviaMenu): string {
  const label = options(menu).find(([id]) => id === action)?.[1] ?? '';
  const format = formatOptions.find(([id]) => id === menu)?.[1];
  return label && format ? `${label} · ${format}` : label;
}

export function lumeviaActionChoice(action: Action | undefined): Choice | null {
  if (!action || action==='close') return null;
  if (action.startsWith('format-')) return 'prices';
  if (action === 'conditions') return 'payment';
  if (action === 'more') return 'menu';
  return action as Choice;
}

export function lumeviaInteractiveReply(input: {
  text: string;
  context: SupportContext;
  choice: Choice | null;
  action?: Action;
  active?: LumeviaMenu;
  stale: boolean;
  newQuote: boolean;
  catalog: LumeviaCatalog | null;
  recentQuote?: string;
}) {
  const { text, context, choice, action, active, stale, newQuote, catalog } = input;
  let menu: LumeviaMenu = 'home';
  let body = 'Olá! Aqui é a Lumévia Studio. Como podemos ajudar com seu convite? Escolha uma opção ou escreva sua pergunta por aqui.';
  const format = action?.startsWith('format-') ? action.slice(7) as FormatId
    : newQuote ? lumeviaQuoteDetails(text).selected?.id : matchingFormat(text)?.id;
  const greeting = newQuote ? lumeviaQuoteGreeting(text) : '';
  if (stale) {
    menu = active ?? 'home';
    body = 'Essa opção ficou em um menu anterior. Pode escolher novamente aqui embaixo ou escrever o que precisa.';
  } else if ((choice === 'prices' || newQuote) && format && catalog) {
    const product = catalog.products.find(item => item.id === format);
    if (product) {
      menu = `format-${format}`;
      body = [greeting, newQuote ? '' : `*${formatOptions.find(([id]) => id === menu)?.[1]}*`,
        `A partir de *${lumeviaPrice(format, catalog)}* no lançamento. ${product.scope}`,
        'A equipe confirma valor e disponibilidade na proposta.'].filter(Boolean).join('\n\n');
    }
  } else if (newQuote) {
    body = greeting + ' Escolha o próximo passo ou conte mais sobre sua ideia.';
  } else if (choice === 'prices' && catalog) {
    menu = 'formats';
    body = 'Qual formato você quer conhecer? Os valores abaixo são referências de lançamento.';
  } else if (action === 'conditions') {
    menu = 'conditions';
    body = 'O que você gostaria de saber sobre as condições da encomenda?';
  } else if (choice && choice !== 'menu') {
    if (choice === 'examples') {
      body = 'Veja os convites em ação na vitrine da Lumévia: https://lumevia.millionsnest.com/#trabalhos';
    } else if (choice === 'deadline') {
      const date = input.recentQuote && lumeviaQuoteDetails(input.recentQuote).eventDate;
      body = date
        ? `Já recebi a data do evento, ${date}. Até quando você gostaria de enviar o convite? A equipe confirma a disponibilidade conforme o formato e a personalização.`
        : 'O prazo depende do formato e da personalização. Se já souber, me conte a data do evento e até quando quer enviar o convite. A equipe confirma a disponibilidade.';
    } else if (choice === 'tracking') {
      body = 'Entre com a conta vinculada para conferir sua prévia e seu pedido. Se precisar de ajuda, chame a equipe.\n\nhttps://lumevia.millionsnest.com/conta/';
    } else {
      body = lumeviaSalesReply(text, context, choice, catalog)
        .replace(/\s+(?:Responda \*4\*|Pode escrever sua dúvida ou digitar \*4\*)[^\n]*$/i, '');
    }
    if (choice === 'human' || choice === 'order' || choice === 'studio') return { text: body };
    menu = 'next';
  }

  const items = options(menu).filter(([id]) => menu !== 'formats' || !id.startsWith('format-') || catalog?.products.some(p=>p.id===id.slice(7)));
  const useList = items.length > 3;
  const interactive: WhatsAppInteractive = {
    menuId: menu,
    body,
    ...(useList ? { listButton: 'Ver opções' } : {}),
    rows: items.map(([id, title]) => ({
      id: `lum:${menu}:${id}`,
      title,
      ...(menu === 'formats' && id.startsWith('format-') && catalog
        ? { description: `Lançamento a partir de ${lumeviaPrice(id.slice(7) as FormatId, catalog)}` } : {}),
    })),
  };
  const fallback = items.map(([, label], index) => `*${index + 1}* · ${label}`).join('\n');
  return { text: `${body}\n\n${fallback}`, interactive };
}
