import type {LumeviaCatalog} from '../routing/lumeviaPricing';
import {HubLumeviaPricingStore} from '../routing/hubLumeviaPricingStore';

export type LumeviaGuideEntry={id:string;category:string;question:string;answer:string;tip:string;keywords:string;live?:boolean};
const rows:readonly (readonly [string,string,string,string,string,string])[]=[
  [
    "welcome",
    "Acolhimento",
    "Primeiro contato",
    "Oi! Que bom ter você por aqui! Criamos convites personalizados em forma de filme e experiências interativas para celebrar histórias especiais. Você já tem algum tema em mente?",
    "Se a pessoa já contou a ocasião ou o tema, não pergunte novamente.",
    "oi olá apresentação bom dia boa tarde boa noite"
  ],
  [
    "theme",
    "Temas e criação",
    "Quais temas vocês fazem?",
    "Podemos criar a partir de vários universos, como safári, floresta encantada, jardim, dinossauros, trenzinho, espaço, castelos, estrelas, fundo do mar e muito mais. A ideia é adaptar a história à sua celebração. Qual tema você está imaginando?",
    "São ideias de temas, não uma lista de modelos já produzidos. Confirme a viabilidade antes de fechar.",
    "temas tema opções safari girafa dinossauro princesa festa"
  ],
  [
    "custom",
    "Temas e criação",
    "Meu tema é diferente. Vocês fazem?",
    "Adoramos ideias diferentes! Podemos avaliar o seu tema e criar uma proposta personalizada. Se tiver uma referência de estilo ou personagem, pode mandar por aqui.",
    "Não prometa reproduzir personagens protegidos exatamente; ofereça alternativa autoral e avalie direitos e viabilidade.",
    "personalizado personalização tema diferente exclusivo qualquer personagem referência"
  ],
  [
    "character",
    "Temas e criação",
    "Pode criar um personagem parecido com meu filho?",
    "Podemos avaliar a criação de um personagem inspirado nas características que você gostaria de destacar, de acordo com a proposta. Você prefere um estilo de animação mais delicado ou mais cinematográfico?",
    "Não garanta semelhança exata. Trate imagens de crianças com cuidado e solicite somente quando necessário.",
    "foto rosto criança filho filha personagem aparência"
  ],
  [
    "what",
    "Produtos e formatos",
    "Que tipo de vídeo vocês fazem?",
    "Criamos convites em vídeo com uma pequena história, cenários, personagens e edição cinematográfica. Também oferecemos experiências interativas: além do filme, os convidados podem revelar informações e acessar ações do convite pelo celular. Quer ver um exemplo?",
    "Não confunda vídeo animado simples com filme exclusivo; explique o escopo escolhido.",
    "tipo video vídeos fazem animação animado cinematográfico convite filme"
  ],
  [
    "film",
    "Produtos e formatos",
    "O que é um filme de convite?",
    "É um convite apresentado como um pequeno filme, com uma história visual, cenas, edição e as informações da celebração. Ele é entregue em vídeo MP4 para compartilhar, conforme o formato contratado.",
    "A duração e o nível de personalização dependem do catálogo e da proposta.",
    "filme cinema mp4 vídeo animado significado"
  ],
  [
    "interactive",
    "Produtos e formatos",
    "O que é convite interativo?",
    "É uma experiência que abre por um link no navegador do celular. Dependendo da proposta, a pessoa pode realizar um gesto para revelar o convite e acessar ações como mapa ou informações da festa. Não precisa instalar aplicativo.",
    "Os efeitos e ações dependem do formato contratado.",
    "interativo interação revelação toque dedo link magia efeito"
  ],
  [
    "difference",
    "Produtos e formatos",
    "Qual a diferença entre filme e filme + interativo?",
    "No filme, o convidado assiste ao vídeo. No filme + interativo, além da experiência cinematográfica, ele pode abrir um link e participar da revelação do convite. É uma forma de tornar a descoberta ainda mais especial.",
    "Não prometa todos os efeitos e botões em qualquer plano.",
    "diferença comparar cinema experience filme interativo"
  ],
  [
    "digital",
    "Produtos e formatos",
    "Convite digital é vídeo?",
    "O convite digital é uma arte personalizada com ações por botões. Não é um filme. Se você quer contar uma história em vídeo, podemos apresentar os formatos cinematográficos.",
    "Confirme a disponibilidade e o escopo atual no catálogo.",
    "digital arte estático botões convite sem vídeo"
  ],
  [
    "magic",
    "Produtos e formatos",
    "Tem revelação sem filme?",
    "Existe a possibilidade de uma experiência de revelação sem o filme, com arte e efeito interativo conforme o formato. Posso te mostrar as opções disponíveis.",
    "Verifique o catálogo antes de cotar; não confunda com Cinema Experience.",
    "magic revelação sem filme efeito avulso"
  ],
  [
    "exclusive",
    "Produtos e formatos",
    "O que é uma produção exclusiva?",
    "Uma produção exclusiva é pensada para a sua história, com roteiro, cenários e personagens desenvolvidos de acordo com a proposta. O valor depende da complexidade e do formato desejado.",
    "Não prometa quantidade de cenas, duração ou efeito novo sem avaliação.",
    "signature exclusiva exclusivo roteiro autoral sob medida"
  ],
  [
    "portfolio",
    "Exemplos e vídeos",
    "Vocês têm exemplos?",
    "Sim! Aqui estão algumas histórias e demonstrações interativas da Lumévia: https://lumevia.millionsnest.com/#trabalhos\n\nSe algum estilo chamar sua atenção, me conte. Podemos pensar em uma versão para sua festa.",
    "Os exemplos são demonstrações com eventos fictícios. Não diga que são encomendas reais.",
    "exemplo exemplos vídeo vídeos modelos portfólio ver assistir"
  ],
  [
    "train",
    "Exemplos e vídeos",
    "Exemplo: Trenzinho da Lia",
    "Este é o Trenzinho da Lia, uma prévia cinematográfica para aniversário infantil: https://lumevia.millionsnest.com/\n\nPodemos avaliar uma adaptação para o seu tema.",
    "O filme está na capa da vitrine; não diga que o modelo está pronto para qualquer tema.",
    "trem trenzinho lia infantil"
  ],
  [
    "sopro",
    "Exemplos e vídeos",
    "Exemplo: O Sopro da Lia",
    "Veja o Sopro da Lia: o elefantinho sopra a vela e a fumaça se transforma em uma experiência de revelação. https://lumevia.millionsnest.com/#sopro-na-vitrine",
    "Exemplo interativo; deixe o cliente experimentar o efeito.",
    "elefante elefantinho sopro fumaça vela lia"
  ],
  [
    "clara",
    "Exemplos e vídeos",
    "Exemplo: Noite das Constelações",
    "Neste convite, a pessoa conecta estrelas para descobrir os detalhes da celebração. Veja a Noite das Constelações: https://lumevia.millionsnest.com/#constelacoes-na-vitrine",
    "Exemplo de 15 anos; a adaptação a outra ocasião depende da proposta.",
    "clara estrelas constelação quinze 15 anos"
  ],
  [
    "wedding",
    "Exemplos e vídeos",
    "Exemplo: Helena e Tomás",
    "Aqui está um exemplo de filme para casamento, com uma proposta romântica e cinematográfica: https://lumevia.millionsnest.com/#filme-casal",
    "Para enviar o vídeo diretamente, use o arquivo oficial disponível no acervo; este atalho envia o link.",
    "casamento casal noivos helena tomás"
  ],
  [
    "passagem",
    "Exemplos e vídeos",
    "Exemplo: Passagem Secreta",
    "Veja uma aventura em que uma varinha abre uma passagem escondida e o convidado revela a celebração: https://lumevia.millionsnest.com/#passagem-secreta",
    "Exemplo autoral de fantasia; não prometa uso de marcas ou franquias.",
    "miguel passagem secreta castelo varinha aventura"
  ],
  [
    "video-example",
    "Exemplos e vídeos",
    "Quero ver só um vídeo",
    "Claro! Aqui você pode assistir ao filme de demonstração de Helena e Tomás: https://lumevia.millionsnest.com/assets/vitrine/helena-e-tomas.mp4\n\nSe preferir, temos também exemplos interativos na vitrine.",
    "É um link público para o MP4, não um envio de anexo pelo WhatsApp. Confira antes de enviar.",
    "mp4 arquivo vídeo exemplo assistir baixar"
  ],
  [
    "quote",
    "Orçamento e contratação",
    "Como faço para contratar?",
    "Vamos definir a ideia do seu convite e o formato que combina com sua festa. Depois, confirmamos a proposta, o valor e o prazo antes de iniciar a produção. Qual é o tema da sua comemoração?",
    "Se o tema já foi informado, avance para a próxima informação realmente necessária.",
    "contratar fechar encomendar pedido orçamento comprar"
  ],
  [
    "price",
    "Orçamento e contratação",
    "Quanto custa?",
    "Os valores iniciais e os formatos estão no nosso catálogo: https://lumevia.millionsnest.com/#formatos\n\nA proposta final depende do que você deseja personalizar. Posso te ajudar a encontrar a opção ideal.",
    "Use a consulta ao catálogo vigente para responder com números. Não copie preços de conversas antigas.",
    "preço preços quanto custa valor valores tabela orçamento"
  ],
  [
    "budget",
    "Orçamento e contratação",
    "Está caro / tem opção mais econômica?",
    "Entendo! Podemos comparar os formatos para encontrar uma opção que faça sentido para você, sem incluir recursos que não precisa. Você prefere um vídeo para compartilhar ou uma experiência pelo link?",
    "Não ofereça desconto, promoção ou brinde não autorizado.",
    "caro barato desconto economizar orçamento menor"
  ],
  [
    "duration",
    "Orçamento e contratação",
    "Qual a duração do vídeo?",
    "A duração depende do formato que você escolher. Posso conferir os detalhes de cada opção no catálogo e ver o que combina melhor com a história que você deseja contar.",
    "Consulte escopo vigente; não use duração histórica de outro pacote.",
    "duração segundos minutos tempo vídeo tamanho"
  ],
  [
    "payment",
    "Pagamento e condições",
    "Como funciona o pagamento?",
    "A equipe confirma as condições de pagamento na proposta, antes de você contratar. Podemos explicar tudo por aqui, com transparência, para você decidir com tranquilidade.",
    "Consulte a condição vigente no catálogo. Só informe meios, parcelamento ou dados de cobrança oficialmente confirmados.",
    "pagamento pagar entrada sinal saldo parcela"
  ],
  [
    "pix",
    "Pagamento e condições",
    "Aceita Pix, cartão ou parcelamento?",
    "Vou confirmar com nossa equipe quais formas de pagamento estão disponíveis para sua proposta. Assim te passamos as instruções corretas e seguras por aqui.",
    "Não invente chave Pix, link, taxa, número de parcelas ou forma de pagamento. Nunca solicite dados de cartão ou senha.",
    "pix cartão credito crédito débito boleto parcelas parcelamento"
  ],
  [
    "deadline",
    "Produção e entrega",
    "Qual é o prazo?",
    "O prazo depende do formato, da personalização e da disponibilidade da produção. Quando é a celebração? Assim podemos conferir o melhor prazo para você.",
    "Se já souber a data, não pergunte novamente; confirme com a produção.",
    "prazo demora entrega data pronto quando"
  ],
  [
    "urgent",
    "Produção e entrega",
    "Preciso para amanhã / urgente",
    "Entendo a urgência! Vamos conferir com a produção se conseguimos atender a sua data. Até quando você precisa receber o convite?",
    "Não garanta encaixe ou prazo. Consulte a condição de urgência e confirme disponibilidade antes de cotar.",
    "urgente amanhã hoje sábado entrega rápida"
  ],
  [
    "approval",
    "Produção e entrega",
    "Posso ver antes de receber?",
    "Vamos combinar o processo de aprovação na proposta para que você saiba como poderá conferir o convite antes da entrega final. Queremos que a história fique do jeito combinado.",
    "Confirme fluxo e etapas do projeto; não prometa prévia gratuita antes da contratação.",
    "aprovar aprovação prévia preview antes receber"
  ],
  [
    "revision",
    "Produção e entrega",
    "Posso pedir alterações?",
    "Podemos alinhar os ajustes de acordo com a proposta. A equipe explica o que está incluído e o que precisaria de um novo orçamento.",
    "Consulte a política atual de revisões e correção de erros. Não prometa alterações ilimitadas.",
    "alterar alterações ajuste ajustes revisão corrigir"
  ],
  [
    "delivery",
    "Produção e entrega",
    "Como recebo e compartilho?",
    "O filme é entregue em MP4 para compartilhar pelo WhatsApp, conforme o formato contratado. Nas experiências interativas, o convite também pode ser acessado por um link no navegador.",
    "Confirme formatos, validade do link e recursos na proposta.",
    "entrega receber mandar enviar whatsapp mp4 compartilhar link"
  ],
  [
    "install",
    "Produção e entrega",
    "Precisa baixar aplicativo?",
    "Não! O vídeo pode ser assistido como um MP4 e a experiência interativa abre pelo navegador. Os convidados não precisam instalar um aplicativo para acessá-la.",
    "Evite prometer compatibilidade absoluta sem teste.",
    "app aplicativo baixar instalar celular android iphone"
  ],
  [
    "validity",
    "Produção e entrega",
    "Quanto tempo o link fica ativo?",
    "A validade do link é definida na proposta. Posso conferir com a equipe as condições para a sua data.",
    "Não prometa hospedagem vitalícia nem duração sem verificar.",
    "validade link expira ativo hospedagem"
  ],
  [
    "features",
    "Recursos e adicionais",
    "Tem mapa, presentes e confirmação?",
    "Podemos avaliar recursos como mapa, informações da festa, lista de presentes e confirmação de presença, de acordo com o formato escolhido. Qual desses recursos você gostaria de incluir?",
    "Confirme a disponibilidade de RSVP e como as respostas serão recebidas; não prometa integração específica.",
    "mapa waze presentes confirmação presença rsvp botões localização"
  ],
  [
    "extras",
    "Recursos e adicionais",
    "Vocês fazem Save the Date e outros vídeos?",
    "Além dos convites, podemos consultar as opções de adicionais, como lembretes, Save the Date, agradecimento e outros serviços disponíveis no catálogo. O que você tem em mente?",
    "Use apenas adicionais ativos e valores vigentes no Hub.",
    "save the date lembrete agradecimento retrospectiva telão adicionais extras"
  ],
  [
    "followup",
    "Relacionamento",
    "Retomar orçamento sem pressionar",
    "Oi! Tudo bem? Passando para saber se ficou alguma dúvida sobre o convite que conversamos. Se quiser retomar a ideia, estamos por aqui.",
    "Envie somente quando houver autorização e janela de atendimento apropriada; respeite pedido de não contato.",
    "retorno follow up acompanhamento orçamento sem resposta"
  ],
  [
    "order",
    "Relacionamento",
    "Já contratei. Como acompanho?",
    "Você pode acessar sua conta vinculada ao pedido aqui: https://lumevia.millionsnest.com/conta/\n\nSe preferir, podemos conferir com a equipe por esta conversa.",
    "Não divulgue dados de pedido sem validar autorização; não solicite senha.",
    "pedido encomenda andamento status acompanhar já paguei"
  ],
  [
    "issue",
    "Relacionamento",
    "O convite não abre",
    "Sinto muito que esteja acontecendo isso. Vamos ajudar você! Pode me contar o que aparece quando tenta abrir o convite?",
    "Peça apenas as informações necessárias para diagnosticar e encaminhe à equipe.",
    "erro problema não abre travou link quebrado"
  ],
  [
    "cancel",
    "Relacionamento",
    "Quero cancelar ou pedir reembolso",
    "Entendo. Vou encaminhar sua solicitação à equipe para verificarmos as condições do seu pedido e orientarmos você corretamente.",
    "Não prometa reembolso, retenção ou penalidade; analise a proposta e regras aplicáveis.",
    "cancelamento cancelar reembolso devolução"
  ],
  [
    "thanks",
    "Relacionamento",
    "Agradecimento",
    "Muito obrigado por conversar com a gente! Foi um prazer conhecer um pouquinho da sua ideia. Se surgir alguma dúvida, estamos por aqui.",
    "Adapte à conversa; não pressione pela contratação.",
    "obrigado obrigada agradecimento despedida"
  ]
];
export const LUMEVIA_GUIDE:readonly LumeviaGuideEntry[]=rows.map(([id,category,question,answer,tip,keywords])=>({id,category,question,answer,tip,keywords}));
const money=(n:number)=>'R$ '+(n/100).toFixed(2).replace('.',',');
export async function readLumeviaGuideCatalog():Promise<LumeviaCatalog|null>{
 try{return await new HubLumeviaPricingStore().readVerified();}catch{return null;}
}
export function lumeviaGuide(catalog:LumeviaCatalog|null):LumeviaGuideEntry[]{
 if(!catalog)return [...LUMEVIA_GUIDE];
 const live=(id:string,category:string,question:string,answer:string,tip:string,keywords:string):LumeviaGuideEntry=>({id,category,question,answer,tip,keywords,live:true});
 const products=catalog.products.map(p=>live('live-product-'+p.id,'Catálogo vigente',p.name+' · preço e escopo',p.name+': a partir de '+money(p.launchCents)+'. '+p.scope+' O valor final e a disponibilidade são confirmados na proposta.','Use somente se este é o formato que a pessoa está perguntando.','preço valores formato duração '+p.name+' '+p.id));
 const list=live('live-prices','Catálogo vigente','Todos os formatos e valores',catalog.products.length?'Claro! Estes são os valores iniciais dos formatos disponíveis:\n\n'+catalog.products.map(p=>'• '+p.name+': a partir de '+money(p.launchCents)).join('\n')+'\n\nO valor final depende da proposta e da disponibilidade. Qual formato combina mais com sua ideia?':'Não há formatos publicados no catálogo neste momento. Vamos confirmar sua proposta com a equipe.','Não envie a lista completa se a pessoa perguntou apenas por um formato.','quanto custa preços valores tabela catálogo planos');
 const policy=catalog.policy;
 const payment=live('live-payment','Pagamento e condições','Condição vigente de pagamento','A condição de referência é '+policy.depositPercent+'% na encomenda e '+policy.approvalBalancePercent+'% após aprovação, antes da entrega. Confirmamos as formas disponíveis e as condições na proposta.','Não informe chave Pix ou parcelamento sem confirmação oficial.','pagar pagamento entrada sinal saldo porcentagem');
 const revision=live('live-revision','Produção e entrega','Ajustes e revisões vigentes','A condição de referência inclui '+policy.minorRevisionRounds+' rodada(s) de pequenos ajustes. '+(policy.ownErrorsFree?'Correções de erros nossos não têm cobrança. ':'')+'Mudanças de escopo precisam ser avaliadas na proposta.','Preserve as condições dos pedidos já aceitos.','ajustes alteração revisão correção');
 const urgent=live('live-urgent','Produção e entrega','Condição de urgência vigente','Quando disponível, a entrega urgente tem acréscimo de '+policy.urgentSurchargePercent+'%. Precisamos confirmar o prazo com a equipe antes de fechar.','Nunca confirme prazo só com base na taxa.','urgente urgência amanhã taxa prazo');
 const extras=catalog.extras.map((e,i)=>live('live-extra-'+(e.id??i),'Recursos e adicionais',e.name,e.name+': a partir de '+money(e.minCents)+(e.maxCents===undefined?'':' (até '+money(e.maxCents)+')')+'. Confirmamos o valor e a disponibilidade na proposta.','Não prometa inclusão sem verificar o escopo.','extra adicional '+e.name));
 return [list,payment,revision,urgent,...products,...extras,...LUMEVIA_GUIDE];
}
const normalized=(v:string)=>v.normalize('NFD').replace(/[\u0300-\u036f]/g,'').toLowerCase();
const words=(v:string)=>normalized(v).split(/[^a-z0-9]+/).filter(w=>w.length>=3&&!['que','com','para','uma','dos','das','tem','qual','quais','como','voces','pode','gostaria','quero'].includes(w));
export function lumeviaGuideMatches(entries:readonly LumeviaGuideEntry[],query:string,category=''){
 const pool=entries.filter(e=>!category||e.category===category);
 const tokens=words(query);
 if(!tokens.length)return pool;
 return pool.map(e=>({e,score:tokens.reduce((n,t)=>n+(normalized(e.question+' '+e.keywords).includes(t)?1:0),0)})).filter(x=>x.score>0).sort((a,b)=>b.score-a.score||Number(Boolean(b.e.live))-Number(Boolean(a.e.live))).map(x=>x.e);
}
export function lumeviaGuideReferences(catalog:LumeviaCatalog|null,question:string){
 return lumeviaGuideMatches(lumeviaGuide(catalog),question).slice(0,4).map(e=>({question:e.question,answer:e.answer+'\nOrientação interna (não enviar literalmente): '+e.tip}));
}
