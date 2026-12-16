import type { WhatsAppInteractive } from '../channels/metaWhatsAppProvider';
import { lumeviaPrice, type LumeviaCatalog } from './lumeviaPricing';
import { lumeviaMenuChoice, lumeviaQuoteDetails, lumeviaQuoteGreeting, lumeviaSalesReply, matchingFormat } from './lumeviaSales';
import type { SupportContext } from './supportIntake';

type FormatId = LumeviaCatalog['products'][number]['id'];
type Choice = NonNullable<ReturnType<typeof lumeviaMenuChoice>>;
type Action = Choice | 'close' | `format-${FormatId}` | 'more' | 'conditions' | 'formats-next' | 'formats-prev';
type Option = readonly [Action, string];
export type LumeviaMenu = 'welcome' | 'home' | 'formats' | 'conditions' | 'next' | `format-${FormatId}` | `formats-r${number}-p${number}`;

const menuOptions = [
  ['prices', 'Preços e formatos'], ['examples', 'Ver exemplos'], ['deadline', 'Prazo e personalização'],
  ['delivery', 'Entrega e recursos'], ['conditions', 'Pagamento e ajustes'],
  ['tracking', 'Minha encomenda'], ['human', 'Falar com a equipe'], ['close','Encerrar conversa'],
] as const satisfies readonly Option[];

const welcomeOptions = [['prices','Ver valores'],['examples','Ver exemplos'],['human','Falar com a equipe']] as const satisfies readonly Option[];

const formatOptions = [
  ['format-cinema', 'Filme de Convite'], ['format-cinema-experience', 'Filme + Interativo'],
  ['format-magic', 'Revelação sem filme'], ['format-digital', 'Digital com botões'],
  ['format-signature', 'Filme exclusivo'], ['format-signature-experience', 'Filme + efeito exclusivo'],
] as const satisfies readonly Option[];
const back = ['menu', 'Voltar ao menu'] as const;
const human = ['human', 'Falar com a equipe'] as const;

const menuPage=(menu:string)=>{const m=/^formats-r(\d+)-p(\d+)$/.exec(menu);return m?{revision:Number(m[1]),page:Number(m[2])}:null};
const formatMenu=(c:LumeviaCatalog,page=0):LumeviaMenu=>c.revision===undefined?'formats':`formats-r${c.revision}-p${page}`;
const legacyNames:Record<string,string>={digital:'Digital',magic:'Magic',cinema:'Cinema','cinema-experience':'Cinema Experience',signature:'Signature','signature-experience':'Signature Experience'};
const menuTitle=(p:{id:string;name:string})=>(legacyNames[p.id]===p.name?formatOptions.find(([id])=>id==='format-'+p.id)?.[1]??p.name:p.name).slice(0,24);
function options(menu:LumeviaMenu,catalog?:LumeviaCatalog|null):readonly Option[]{
 if(menu==='welcome')return welcomeOptions;
 if(menu==='home')return menuOptions;
 if(menu==='formats')return [...formatOptions,back];
 const page=menuPage(menu);
 if(page){
  if(!catalog||catalog.revision!==page.revision)return [];
  const all=[...catalog.products].sort((a,b)=>{const i=(id:string)=>{const n=formatOptions.findIndex(([key])=>key==='format-'+id);return n<0?100:n};return i(a.id)-i(b.id)});
  const rows:Option[]=all.slice(page.page*7,page.page*7+7).map(p=>[`format-${p.id}`,menuTitle(p)]);
  if(page.page>0)rows.push(['formats-prev','Página anterior']);
  if((page.page+1)*7<all.length)rows.push(['formats-next','Mais formatos']);
  return [...rows,back];
 }
 if(menu==='conditions')return [['payment','Pagamento'],['policy','Ajustes e revisões'],['extras','Adicionais'],back];
 if(menu.startsWith('format-'))return [['examples','Ver exemplos'],['human','Pedir proposta'],['more','Mais opções']];
 return [human,back];
}
export function storedLumeviaMenu(messageType:string):LumeviaMenu|undefined{
 const value=messageType.startsWith('lum-menu:')?messageType.slice(9):'';
 if(value==='welcome'||value==='home'||value==='formats'||value==='conditions'||value==='next'||/^format-[a-z0-9][a-z0-9-]{0,63}$/.test(value)||/^formats-r\d{1,9}-p\d{1,2}$/.test(value))return value as LumeviaMenu;
}
export function lumeviaInteractiveAction(menu:LumeviaMenu,value:string,viaButton:boolean,catalog?:LumeviaCatalog|null):Action|undefined{
 const choices=options(menu,catalog);
 if(viaButton)return choices.find(([id])=>value===`lum:${menu}:${id}`)?.[0];
 const index=value.trim().match(/^([1-9]|10)[.)]?$/)?.[1];
 return index?choices[Number(index)-1]?.[0]:undefined;
}
export function lumeviaActionLabel(action:Action,menu:LumeviaMenu,catalog?:LumeviaCatalog|null):string{
 const label=options(menu,catalog).find(([id])=>id===action)?.[1]??'';
 const format=catalog?.products.find(p=>'format-'+p.id===menu)?.name??formatOptions.find(([id])=>id===menu)?.[1];
 return label&&format?`${label} · ${format}`:label;
}
export function lumeviaActionChoice(action: Action | undefined): Choice | null {
  if (!action || action==='close') return null;
  if (action.startsWith('format-') || action==='formats-next' || action==='formats-prev') return 'prices';
  if (action === 'conditions') return 'payment';
  if (action === 'more') return 'menu';
  return action as Choice;
}

const normalizeName=(s:string)=>s.normalize('NFD').replace(/[\u0300-\u036f]/g,'').toLowerCase().trim();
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
  welcome?: boolean;
}) {
  const { text, context, choice, action, active, stale, newQuote, catalog } = input;
  let menu: LumeviaMenu = 'home';
  let body = 'Oi! Que alegria ter você aqui. Sou o assistente da Equipe Lumévia Studio. Criamos convites em forma de filme para celebrar histórias especiais. Pode escrever sua dúvida do seu jeito ou usar uma das opções.';
  const dynamicName=normalizeName(text.match(/^[ \t]*(?:\*Formato:\*|Formato:)[ \t]+([^\r\n]+)$/imu)?.[1]??text);
  const dynamic=catalog&&[...catalog.products].sort((a,b)=>b.name.length-a.name.length).find(p=>dynamicName===normalizeName(p.name)||dynamicName.includes(normalizeName(p.name)));
  const format = action?.startsWith('format-') ? action.slice(7) : newQuote ? lumeviaQuoteDetails(text).selected?.id??dynamic?.id : matchingFormat(text)?.id??dynamic?.id;
  const greeting = newQuote ? lumeviaQuoteGreeting(text) : '';
  const quoteDetails = newQuote ? lumeviaQuoteDetails(text) : undefined;
  const nextQuoteQuestion = quoteDetails?.hasTheme
    ? (quoteDetails.eventDate ? 'Pode contar mais sobre sua ideia ou falar com nossa equipe.' : 'Se já souber, qual é a data da festa? A equipe confirma as possibilidades com você.')
    : 'Você já tem um tema em mente? Pode me contar por aqui ou escolher um atalho abaixo. Sem compromisso.';
  if (stale) {
    menu = active && (active==='formats'||menuPage(active)) ? (catalog?formatMenu(catalog):'home') : active ?? 'home';
    body = 'Essa opção ficou em um menu anterior. Pode escolher novamente aqui embaixo ou escrever o que precisa.';
  } else if ((action==='formats-next'||action==='formats-prev')&&catalog){
    const page=menuPage(active??'')?.page??0;menu=formatMenu(catalog,Math.max(0,page+(action==='formats-next'?1:-1)));body='Escolha o formato que deseja conhecer.';
  } else if ((choice === 'prices' || newQuote) && format && catalog) {
    const product = catalog.products.find(item => item.id === format);
    if (product) {
      menu = `format-${format}`;
      body = [greeting, newQuote ? '' : `*${menuTitle(product)}*`,
        `A partir de *${lumeviaPrice(format, catalog)}* no lançamento. ${product.scope}`,
        'A equipe confirma valor e disponibilidade na proposta.', newQuote ? nextQuoteQuestion : 'Pode contar mais sobre sua ideia ou falar com nossa equipe.'].filter(Boolean).join('\n\n');
    } else {menu=formatMenu(catalog);body='Este formato não está disponível no catálogo atual. Escolha outro ou fale com nossa equipe.';}
  } else if (input.welcome || newQuote || (context.source==='ad' && !active && (!choice || choice==='menu'))) {
    menu = 'welcome';
    body = input.welcome&&!newQuote
      ? 'Oi! Estou por aqui para ajudar com seu convite. Pode escrever sua dúvida ou escolher uma opção abaixo.'
      : (greeting || 'Oi! Que bom ter você aqui. Sou o assistente da Equipe Lumévia Studio. Criamos convites personalizados em forma de filme.') + '\n\n' + nextQuoteQuestion;
  } else if (choice === 'prices' && catalog) {
    menu = formatMenu(catalog);
    const featured = catalog.products.filter(p=>p.id==='cinema'||p.id==='cinema-experience').map(p=>`• ${menuTitle(p)}: a partir de *${lumeviaPrice(p.id,catalog)}*`);
    body = ['Claro! Vou te mostrar os valores iniciais.',...featured,'Você pode conhecer todos os formatos abaixo. O valor final depende da personalização.'].join('\n');
  } else if (action === 'conditions') {
    menu = 'conditions';
    body = 'O que você gostaria de saber sobre as condições da encomenda?';
  } else if (choice && choice !== 'menu') {
    if (choice === 'examples') {
      body = 'Com prazer! Aqui você pode assistir às nossas histórias e experimentar os convites interativos: https://lumevia.millionsnest.com/#trabalhos\n\nGostou de algum estilo? Conte qual chamou sua atenção ou fale com nossa equipe.';
    } else if (choice === 'deadline') {
      const date = input.recentQuote && lumeviaQuoteDetails(input.recentQuote).eventDate;
      body = date
        ? `Já recebi a data do evento, ${date}. Até quando você gostaria de enviar o convite? A equipe confirma a disponibilidade conforme o formato e a personalização.`
        : 'O prazo depende do formato e da personalização. Se já souber, me conte a data do evento e até quando quer enviar o convite. A equipe confirma a disponibilidade.';
    } else if (choice === 'details') {
      const date = lumeviaQuoteDetails(text).eventDate || (input.recentQuote && lumeviaQuoteDetails(input.recentQuote).eventDate);
      body = date ? `Que especial! Já temos a data, ${date}. Vamos conversar sobre como adaptar a história ao seu tema. A equipe pode seguir com você por aqui.` : lumeviaSalesReply(text,context,choice,catalog);
    } else if (choice === 'tracking') {
      body = 'Entre com a conta vinculada para conferir sua prévia e seu pedido. Se precisar de ajuda, chame a equipe.\n\nhttps://lumevia.millionsnest.com/conta/';
    } else {
      body = lumeviaSalesReply(text, context, choice, catalog)
        .replace(/\s+(?:Responda \*4\*|Pode escrever sua dúvida ou digitar \*4\*)[^\n]*$/i, '');
    }
    if (choice === 'human' || choice === 'order' || choice === 'studio') return { text: body };
    menu = 'next';
  }

  let items=options(menu,catalog).filter(([id])=>!(menu==='formats'||menuPage(menu))||!id.startsWith('format-')||catalog?.products.some(p=>p.id===id.slice(7)));if(!items.length){menu='home';items=[...options(menu,catalog)];}body=body.slice(0,1000);
  const useList = items.length > 3;
  const interactive: WhatsAppInteractive = {
    menuId: menu,
    body,
    ...(useList ? { listButton: 'Ver opções' } : {}),
    rows: items.map(([id, title]) => ({
      id: `lum:${menu}:${id}`,
      title: title.slice(0,useList?24:20),
      ...((menu === 'formats'||menuPage(menu)) && id.startsWith('format-') && catalog
        ? { description: `Lançamento a partir de ${lumeviaPrice(id.slice(7) as FormatId, catalog)}` } : {}),
    })),
  };
  const fallback = items.map(([, label], index) => `*${index + 1}* · ${label}`).join('\n');
  return { text: `${body}\n\n${fallback}`, interactive };
}
