import { lumeviaPrice, LUMEVIA_CATALOG, type LumeviaCatalog } from './lumeviaPricing';
import { parseSupportContext, type SupportContext } from './supportIntake';

function normalize(text: string) {
  return text.normalize('NFD').replace(/\p{Mark}/gu, '').toLowerCase();
}

export const LUMEVIA_WEBSITE_QUOTE_GREETING = 'Oi, Lumévia! Vim pelo site e gostaria de pedir um orçamento.';

function topic(text: string): SupportContext['topic'] {
  const clean = normalize(text);
  if (/\b(pagamento|pix|parcel\w*|sinal|cartao|cobranca)\b/.test(clean)) return 'billing';
  if (/\b(preco|quanto custa|valor|orcamento|encomendar)\b/.test(clean)) return 'sales';
  if (/\b(nao abre|nao funciona|erro|trav\w*|problema)\b/.test(clean)) return 'error';
  if (/\b(meu pedido|minha encomenda|acompanhar|aprov\w*|revis\w*|ajustes?)\b/.test(clean)) return 'access';
  return 'help';
}

export function lumeviaSupportContext(text: string): SupportContext | null {
  const firstLine = text.trimStart().split(/\r?\n/, 1)[0].trim();
  if ([LUMEVIA_WEBSITE_QUOTE_GREETING, 'Oi, Lumévia! Vim pelo site e quero conhecer os convites de lançamento.'].some(greeting => normalize(firstLine) === normalize(greeting))) {
    return { product: 'lumevia', source: 'website', topic: 'sales' };
  }
  const marked = parseSupportContext(text);
  if (marked || text.includes('[mn-support:')) return marked?.product === 'lumevia' ? marked : null;
  const clean = normalize(text);
  const referencesOtherApp = /\b(?:music[ -]?scale|nest[ -]?(?:finance|journey|local|affiliate|balance|live)|millionsnest)\b/.test(clean);
  const invitation = /\b(?:convite (?:interativo|digital|em video|cinematografico)|filme de convite)\b/.test(clean) ||
    /\b(?:orcamento|quanto custa|quanto fica|preco|valor|quero|gostaria de)\b[\s\S]{0,90}\bconvite (?:de|para)(?: um| uma| meu| minha)? (?:aniversario|casamento|festa|cha de bebe|formatura)\b/.test(clean);
  if (referencesOtherApp || !invitation && !/\blumevia\b/.test(clean)) return null;
  return { product: 'lumevia', source: 'whatsapp', topic: topic(text) };
}

export const LUMEVIA_HUMAN_REVIEW_REASON = 'lumevia_human_requested';

const menu = [
  '*1* · Preços e formatos',
  '*2* · Ver exemplos',
  '*3* · Prazo e personalização',
  '*4* · Falar com a equipe',
  '*5* · Acompanhar minha encomenda'
].join('\n');

const formats = [
  { id: 'signature-experience', label: 'Experiência cinematográfica exclusiva', terms: /experiencia cinematografica exclusiva|signature experience/ },
  { id: 'signature', label: 'Filme cinematográfico exclusivo', terms: /filme cinematografico exclusivo|\bsignature\b/ },
  { id: 'magic', label: 'Revelação interativa sem filme', terms: /revelacao (?:interativa |avulsa )?sem filme|\brevelacao avulsa\b|\bmagic\b/ },
  { id: 'cinema-experience', label: 'Filme + Convite Interativo', terms: /convite interativo|filme (?:mais |\+ )?interativ[oa]|cinema experience/ },
  { id: 'cinema', label: 'Filme de Convite', terms: /filme de convite|convite em (?:video|mp4)|\bmp4\b|\bcinema\b/ },
  { id: 'digital', label: 'Convite digital com botões', terms: /digital com botoes|convite com botoes/ },
] as const;

export function matchingFormat(text: string) {
  const clean = normalize(text);
  return formats.find(format => format.terms.test(clean));
}

export function lumeviaMenuChoice(text: string) {
  const clean = normalize(text).trim().replace(/[!?]+$/, '').trim();
  if (clean.split(/\r?\n/,1)[0].trim() === normalize(LUMEVIA_WEBSITE_QUOTE_GREETING)) return null;
  if (/^(?:0[.)]?|4[.)]?|atendente|human[oa])$/.test(clean) ||
      /\b(?:falar com (?:a equipe|a lumevia|alguem|(?:um |uma )?atendente|uma pessoa)|(?:quero|gostaria de) (?:fechar|contratar|encomendar)|pare de responder)\b/.test(clean)) return 'human';
  if (/^(?:5[.)]?)$/.test(clean) || /\b(?:acompanhar (?:a |o |meu |minha )?(?:encomenda|pedido|projeto)|(?:status|andamento) (?:d[oa] )?(?:meu |minha )?(?:pedido|projeto|encomenda)|como (?:esta|ta|anda) (?:o |a |minha |meu )?(?:pedido|encomenda|projeto)|pagamento (?:do meu pedido|da minha encomenda))\b/.test(clean)) return 'tracking';
  if (/\b(?:minhas tarefas|fila de producao|projetos para produzir|painel (?:da equipe|de producao))\b/.test(clean)) return 'studio';
  if (/\b(meu pedido|minha encomenda|ja paguei|cancel\w*|reembolso|nao abre|nao funciona|link quebrado)\b/.test(clean)) return 'order';
  if (/\b(cena adicional|cenas extras?|mascote|save the date|lembrete|agradecimento|telao|retrospectiva|identidade visual|efeito exclusivo|adicionais|extras?)\b/.test(clean)) return 'extras';
  if (/\b(como (?:funciona o pagamento|pagar)|(?:forma|formas|condicoes) de pagamento|entrada|parcel\w*|pix|cartao|sinal)\b/.test(clean)) return 'payment';
  if (/\b(quantas revisoes|quantos ajustes|revisoes incluidas|ajustes incluidos|alteracao adicional|entrega urgente|taxa de urgencia)\b/.test(clean)) return 'policy';
  if (/^(?:1[.)]?|precos?|valores?|quanto custa|precos e formatos)$/.test(clean) ||
      /\b(quanto (?:custa|vai custar|fica|e|sai)|qual (?:e )?o (?:preco|valor)|(?:quero|gostaria de saber) (?:o |os )?(?:precos?|valores?)|tabela de precos|(?:preco|valor) (?:d[aeo]|para))\b/.test(clean)) return 'prices';
  if (/\b(como (?:recebo|compartilho|envio|entrega)|preciso instalar|precisa instalar|como abre|como funciona (?:o )?(?:link|convite interativo))\b/.test(clean)) return 'delivery';
  if (/\b(quanto tempo|fica pronto|disponibilidade|da tempo|consegue entregar|prazo de entrega)\b/.test(clean)) return 'deadline';
  if (/^(?:2[.)]?|(?:ver )?exemplos|portfolio)$/.test(clean) || /\b(?:ver|mostrar|mandar|enviar) (?:alguns |os |uns |mais )?(?:exemplos|modelos|videos|convites)\b/.test(clean)) return 'examples';
  if (/^(?:3[.)]?|prazos?|personalizacao|prazo e personalizacao)$/.test(clean)) return 'deadline';
  if (/\b(?:confirm\w* de presenca|rsvp|lista de presentes|mapa|localizacao|waze)\b/.test(clean)) return 'features';
  if (/\b(?:tema|personaliz\w*|personag\w*|sob medida|aniversario|casamento|festa|cha de bebe|formatura|[0-9]{1,2} anos|data do evento)\b/.test(clean)) return 'details';
  if (/^(?:menu|opcoes|oi+|ola+|opa|bom dia|boa tarde|boa noite|lumevia(?: studio)?)[.!]*$/.test(clean)) return 'menu';
  return null;
}

export function lumeviaNeedsPricing(text: string, context: SupportContext, choice = lumeviaMenuChoice(text)) {
  return context.topic === 'billing' || ['prices','extras','payment','policy'].includes(choice ?? '') || ['prices','extras','payment','policy'].includes(lumeviaMenuChoice(text) ?? '');
}
export function lumeviaSalesReply(text: string, context: SupportContext, choice = lumeviaMenuChoice(text), catalog: LumeviaCatalog | null = LUMEVIA_CATALOG) {
  const natural = context.source !== 'website' && !['error','access'].includes(context.topic) ? lumeviaMenuChoice(text) : null;
  const commercial = choice ?? natural;
  const fallback = 'Claro! Aqui é o assistente da Equipe Lumévia Studio. A equipe vai conferir os valores e condições atualizados e preparar sua proposta por aqui. Responda *4* para falar com a equipe.';
  const money = (cents:number) => 'R$ ' + (cents/100).toFixed(2).replace('.', ',');
  if (commercial === 'extras') {
    if (!catalog) return fallback;
    const clean=normalize(text);
    const aliases: Record<string,RegExp> = {
      'Cena adicional': /cena adicional|cenas extras?/,
      'Mascote personalizado': /mascote/,
      'Save the date animado': /save the date/,
      'Lembrete animado': /lembrete(?: animado)?/,
      'Lembrete digital': /lembrete(?: digital)?/,
      'Vídeo de agradecimento': /agradecimento/,
      'Abertura para telão': /telao/,
      'Retrospectiva': /retrospectiva/,
      'Identidade visual': /identidade visual/,
      'Novo efeito exclusivo': /efeito exclusivo/
    };
    const selected=catalog.extras.filter(e=>aliases[e.name]?.test(clean)||clean.includes(normalize(e.name)));
    const extras=selected.length?selected:catalog.extras;
    return 'Claro! Aqui é o atendimento automático da Lumévia. Temos estes adicionais como referência de lançamento:\n\n'+extras.map(e=>'• *'+e.name+'*: '+money(e.minCents)+(e.maxCents!==undefined?' a '+money(e.maxCents):'')).join('\n')+'\n\nA equipe confirma o valor conforme seu projeto e a disponibilidade. Responda *4* para conversar com a gente.';
  }
  if (commercial === 'payment') {
    if (!catalog) return fallback;
    return 'Aqui é o atendimento automático da Lumévia. Nossa condição de referência é '+catalog.policy.depositPercent+'% na encomenda e '+catalog.policy.approvalBalancePercent+'% após aprovação, antes da entrega. A equipe confirma a forma de pagamento e as condições na proposta. Responda *4* para falar com a gente.';
  }
  if (commercial === 'policy') {
    if (!catalog) return fallback;
    return 'Aqui é o atendimento automático da Lumévia. Nossa referência inclui '+catalog.policy.minorRevisionRounds+' rodada(s) de pequenos ajustes; '+(catalog.policy.ownErrorsFree?'corrigimos erros nossos sem cobrança. ':'')+'Mudanças de escopo são orçadas à parte. Entrega urgente tem acréscimo de '+catalog.policy.urgentSurchargePercent+'%, quando disponível. Prazo, validade e recursos ficam definidos na proposta. Responda *4* para falar com a equipe.';
  }
  if (commercial === 'prices') {
    if (!catalog) return 'Claro! Aqui é o assistente da Equipe Lumévia Studio. A equipe vai conferir os valores atualizados e preparar sua proposta por aqui. Responda *4* para falar com a equipe.';
    const format = matchingFormat(text);
    const product = (format && catalog.products.find(item => item.id === format.id)) || [...catalog.products].sort((a,b)=>b.name.length-a.name.length).find(item=>normalize(text).includes(normalize(item.name)));
    if (product) {
      return `*${format?.id===product.id?format.label:product.name}* começa em ${lumeviaPrice(product.id, catalog)} no lançamento. ${product.scope} A equipe confirma o valor e a disponibilidade na proposta. Responda *4* para conversar com a gente ou *menu* para voltar.`;
    }
    const labels: Record<string,string> = Object.fromEntries(formats.map(f=>[f.id,f.label]));
    const rows = [...catalog.products].sort((a,b)=>Number(!catalog.policy.publicFormats.includes(a.id as typeof catalog.policy.publicFormats[number]))-Number(!catalog.policy.publicFormats.includes(b.id as typeof catalog.policy.publicFormats[number]))).map(p=>`• *${(LUMEVIA_CATALOG.products.find(x=>x.id===p.id)?.name===p.name?labels[p.id]:undefined) ?? p.name}:* a partir de ${money(p.launchCents)} — ${p.scope}`);
    return 'Claro! Aqui é o assistente da Equipe Lumévia Studio. Estes são nossos valores iniciais de lançamento:\n\n'+rows.join('\n')+'\n\nO valor final e a disponibilidade dependem da personalização. Responda *4* para a equipe preparar a proposta, ou *menu* para voltar.';
  }
  if (commercial === 'examples') return 'Com prazer! Temos filmes em MP4 e experiências interativas que abrem por um link. Veja os exemplos aqui: https://lumevia.millionsnest.com/#trabalhos\n\nGostou de algum estilo? Pode nos contar ou responder *4* para conversar com a equipe.';
  if (commercial === 'deadline') return 'O prazo depende da data do evento e da personalização. Podemos conversar sobre tema, história e o jeito de revelar o convite. Responda *4* para a equipe conferir a disponibilidade, ou *menu* para voltar.';
  if (commercial === 'delivery') return 'O filme chega em MP4 para compartilhar pelo WhatsApp. Se você escolher o convite interativo, também recebe um link que abre no navegador do celular. Responda *4* se quiser conversar com a equipe.';
  if (commercial === 'tracking') return 'Você pode ver o andamento da sua encomenda na sua conta Lumévia. Entre com a conta vinculada ao pedido. Se sua encomenda ainda não aparecer ou se quiser falar sobre um pagamento, responda *4* para conversar com a equipe.\n\nhttps://lumevia.millionsnest.com/conta/';
  if (commercial === 'studio') return 'A equipe pode conferir a fila de produção, as próximas entregas e as pendências no painel do Studio. Entre com sua conta de trabalho.\n\nhttps://lumevia.millionsnest.com/studio/operations.html';
  if (commercial === 'order') return 'Vou deixar sua mensagem para a equipe acompanhar por aqui. Se tiver a referência da encomenda à mão, pode mandar na mesma conversa.';
  if (commercial === 'human') return 'Combinado! A equipe da Lumévia Studio vai continuar com você por aqui. Sua mensagem já ficou registrada. Se quiser, pode contar mais sobre sua ideia; não precisa repetir o que já enviou.';
  if (commercial === 'features') return 'O convite interativo pode incluir mapa, lista de presentes e outros botões. Se você quer confirmação de presença, conte como gostaria de receber as respostas. A equipe confirma os recursos disponíveis na proposta. Pode escrever sua dúvida ou digitar *4* para falar com a equipe.';
  if (commercial === 'details') return 'Que especial! Podemos conversar sobre a história do seu convite e adaptar a proposta à sua festa. Se já souber, qual é a data da celebração? A equipe confirma as possibilidades com você.';
  if (commercial === 'menu') return 'Oi! Aqui é o assistente da Equipe Lumévia Studio. Como podemos ajudar? Escolha uma opção ou escreva sua pergunta do seu jeito.\n\n' + menu;
  if (context.source === 'website' && context.topic === 'sales') {
    return lumeviaQuoteGreeting(text) + ` Enquanto a equipe confere os detalhes, responda com o número da opção que quiser.\n\n${menu}`;
  }
  const clean = normalize(text.split('[mn-support:')[0]);
  if (/\b(human[oa]|atendente|falar com (a equipe|alguem|uma pessoa)|cancel\w*|pare|parar)\b/.test(clean)) {
    return 'Claro. A equipe da Lumévia Studio pode continuar com você por aqui. Se quiser, deixe o assunto em uma frase para já sabermos como ajudar.';
  }
  const intro = 'Oi! Aqui é o assistente da Equipe Lumévia Studio. ';
  const handoff = 'A equipe pode continuar a conversa por aqui.';
  if (context.topic === 'error') return intro + 'Vamos olhar isso com você. Pode dizer o que acontece ao abrir o convite e em qual celular ou navegador? ' + handoff;
  if (context.topic === 'access') return intro + 'Posso encaminhar seu pedido para a equipe. Se tiver a referência da encomenda, mande por aqui e diga se é sobre a prévia, um ajuste ou a entrega. ' + handoff;
  if (context.topic === 'billing') return catalog ? intro + 'Nossa referência é '+catalog.policy.depositPercent+'% na encomenda e '+catalog.policy.approvalBalancePercent+'% após aprovação, antes da entrega. A equipe confirma as condições na proposta. Você está pedindo um orçamento ou já tem uma encomenda com a gente? ' + handoff : fallback;
  if (/\b(prazo|urgente|demora|fica pronto)\b/.test(clean)) return intro + 'O prazo depende do formato e da personalização. Qual é a data do evento e até quando você gostaria de enviar o convite? ' + handoff;
  if (/\b(confirm\w*|rsvp|mapa|presentes|localizacao)\b/.test(clean)) return intro + 'O convite interativo pode ter ações como mapa e lista de presentes. Se você precisa de confirmação de presença, conta como gostaria de receber as respostas. A equipe confirma os recursos na proposta.';
  if (/\b(tema|personaliz\w*|personag\w*|sob medida)\b/.test(clean) && context.topic !== 'sales') return intro + 'Podemos conversar sobre o tema e o que você imagina para a história. Você tem uma ideia em mente ou prefere ver exemplos primeiro? ' + handoff;
  if (/\b(demo\w*|exempl\w*|modelos?|portfolio|aplicativo|baixar|mp4|interativ\w*|link|video)\b/.test(clean) && context.topic !== 'sales') return intro + 'O filme é entregue em MP4. No formato interativo, o convite abre por um link no navegador e os convidados podem revelar os detalhes sem instalar aplicativo. Você pode ver exemplos em https://lumevia.millionsnest.com/#trabalhos. ' + handoff;
  return intro + 'Que bom ter você por aqui! Pode escrever sua dúvida do seu jeito ou escolher um atalho abaixo.\n\n' + menu;
}


export function lumeviaQuoteDetails(text: string) {
  const firstName = text.match(/^[ \t]*(?:\*Nome:\*|Nome:)[ \t]+([\p{L}][\p{L}\p{M}’'-]{0,39})(?=[ \t]|$)/imu)?.[1];
  const formatLine = text.match(/^[ \t]*(?:\*Formato:\*|Formato:)[ \t]+([^\r\n]+)$/imu)?.[1];
  const selected = formats.find(format => normalize(format.label) === normalize(formatLine?.trim() ?? ''));
  const eventDate = text.match(/^[ \t]*(?:\*Data (?:do evento|aproximada):\*|Data (?:do evento|aproximada):)[ \t]+(\d{2}\/\d{2}\/\d{4})[ \t]*$/imu)?.[1];
  const themeLine = text.match(/^[ \t]*(?:\*Tema:\*|Tema:)[ \t]+([^\r\n]+)$/imu)?.[1]?.trim();
  // Echo only the finite labels from the public storefront, never arbitrary user text.
  const theme = ['Safári','Jardim encantado','Dinossauros','Estrelas e fantasia'].find(label=>normalize(label)===normalize(themeLine??''));
  return { firstName, selected, eventDate, theme, hasTheme: !!themeLine };
}

export function lumeviaQuoteGreeting(text: string) {
  const { firstName, selected, eventDate, theme } = lumeviaQuoteDetails(text);
  const greeting = firstName ? `Oi, ${firstName}!` : 'Oi!';
  const model = text.match(/^[ \t]*(?:\*Modelo:\*|Modelo:)[ \t]+([^\r\n]+)$/imu)?.[1]?.trim();
  const occasion = text.match(/^[ \t]*(?:\*Ocasião:\*|Ocasião:)[ \t]+([^\r\n]+)$/imu)?.[1]?.trim();
  const knownModels = ['Helena & Tomás','O Sopro da Lia','Noite das Constelações','Passagem Secreta'];
  const knownOccasions = ['Aniversário infantil','Casamento','15 anos','Outra celebração'];
  const details = [selected?.label, knownModels.find(v=>v===model), knownOccasions.find(v=>v===occasion), theme && `tema ${theme}`, eventDate && `evento em ${eventDate}`].filter(Boolean).join(' · ');
  const receipt = details ? `Recebemos seu pedido (${details}). Que alegria fazer parte dessa ideia!` : 'Que bom ter você por aqui! Vamos descobrir juntos o convite ideal para sua celebração.';
  return `${greeting} Sou o assistente da Equipe Lumévia Studio. ${receipt}`;
}

/** Never interpret an explicit other app or origin as a Lumévia menu choice. */
export function lumeviaContinuationAllowed(text: string): boolean {
  const clean = normalize(text).trim();
  return !/\[mn-(?:origin|support):/i.test(text) &&
    !/\b(?:music[ -]?scale|nest[ -]?(?:finance|journey|local|affiliate|balance|live)|millionsnest)\b/.test(clean) &&
    !/^(?:trocar (?:de )?(?:app|aplicativo)|escolher (?:outro )?aplicativo|change app|cambiar de aplicacion)\b/.test(clean);
}
