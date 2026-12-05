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
  const marked = parseSupportContext(text);
  if (marked || text.includes('[mn-support:')) return marked?.product === 'lumevia' ? marked : null;
  const firstLine = text.trimStart().split(/\r?\n/, 1)[0].trim();
  if (normalize(firstLine) === normalize(LUMEVIA_WEBSITE_QUOTE_GREETING)) {
    return { product: 'lumevia', source: 'website', topic: 'sales' };
  }
  if (!/\blumevia\b/.test(normalize(text))) return null;
  return { product: 'lumevia', source: 'whatsapp', topic: topic(text) };
}

export function lumeviaSalesReply(text: string, context: SupportContext) {
  if (context.source === 'website' && context.topic === 'sales') {
    return 'Oi! Que bom receber seu pedido. A equipe da Lumévia Studio vai ler o que você enviou e te chamar por aqui para conversar sobre as opções e o orçamento.';
  }
  const clean = normalize(text.split('[mn-support:')[0]);
  if (/\b(human[oa]|atendente|falar com (a equipe|alguem|uma pessoa)|cancel\w*|pare|parar)\b/.test(clean)) {
    return 'Claro. A equipe da Lumévia Studio pode continuar com você por aqui. Se quiser, deixe o assunto em uma frase para já sabermos como ajudar.';
  }
  const intro = 'Oi! Aqui é o atendimento automático da Lumévia Studio. ';
  const handoff = 'A equipe pode continuar a conversa por aqui.';
  if (context.topic === 'error') return intro + 'Vamos olhar isso com você. Pode dizer o que acontece ao abrir o convite e em qual celular ou navegador? ' + handoff;
  if (context.topic === 'access') return intro + 'Posso encaminhar seu pedido para a equipe. Se tiver a referência da encomenda, mande por aqui e diga se é sobre a prévia, um ajuste ou a entrega. ' + handoff;
  if (context.topic === 'billing') return intro + 'A equipe confirma as condições de pagamento na proposta. Você está pedindo um orçamento ou já tem uma encomenda com a gente? ' + handoff;
  if (/\b(prazo|urgente|demora|fica pronto)\b/.test(clean)) return intro + 'O prazo depende do formato e da personalização. Qual é a data do evento e até quando você gostaria de enviar o convite? ' + handoff;
  if (/\b(confirm\w*|rsvp|mapa|presentes|localizacao)\b/.test(clean)) return intro + 'O convite interativo pode ter ações como mapa e lista de presentes. Se você precisa de confirmação de presença, conta como gostaria de receber as respostas. A equipe confirma os recursos na proposta.';
  if (/\b(tema|personaliz\w*|personag\w*|sob medida)\b/.test(clean) && context.topic !== 'sales') return intro + 'Podemos conversar sobre o tema e o que você imagina para a história. Você tem uma ideia em mente ou prefere ver exemplos primeiro? ' + handoff;
  if (/\b(demo\w*|exempl\w*|modelos?|portfolio|aplicativo|baixar|mp4|interativ\w*|link|video)\b/.test(clean) && context.topic !== 'sales') return intro + 'O filme é entregue em MP4. No formato interativo, o convite abre por um link no navegador e os convidados podem revelar os detalhes sem instalar aplicativo. Você pode ver exemplos em https://lumevia.millionsnest.com/#trabalhos. ' + handoff;
  return intro + 'Quer me contar a ocasião, o tema e a data da celebração? Se já tiver escolhido entre filme e convite interativo, pode mandar junto. A equipe confirma o formato, a disponibilidade e o valor por aqui.';
}
