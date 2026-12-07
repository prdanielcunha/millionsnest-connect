import { closeLabels } from './whatsappSessionLifecycle';
import type { WhatsAppInteractive } from '../channels/metaWhatsAppProvider';
import { SUPPORT_PRODUCTS, type SupportLocale } from './supportIntake';
export type ProductMenuChoice = keyof typeof SUPPORT_PRODUCTS;
const choices = ['musicscale','nestfinance','nestjourney','lumevia','nestlocal','nestaffiliate','hub'] as const;
const copy = {
  'pt-BR': { body: 'Olá! Sou o assistente da MillionsNest. Sobre qual aplicativo você quer conversar? Escolha uma opção ou escreva sua pergunta.', button: 'Escolher aplicativo', human: 'Falar com a equipe', descriptions: ['Escalas, repertórios e presença','Organização financeira','Acolhimento e discipulado','Convites e filmes personalizados','Pedidos, serviços e orçamentos','Campanhas e oportunidades','Conta, aplicativos e assinaturas','Atendimento humano'] },
  'en-US': { body: 'Hello! I am the MillionsNest assistant. Which app can I help with? Select an option or type your question.', button: 'Choose an app', human: 'Talk to the team', descriptions: ['Schedules, setlists and attendance','Financial workflows','Welcoming and discipleship','Personalized invitations and films','Requests, services and quotes','Campaigns and opportunities','Account, apps and subscriptions','Human support'] },
  'es-ES': { body: '¡Hola! Soy el asistente de MillionsNest. ¿Con qué aplicación te ayudo? Elige una opción o escribe tu pregunta.', button: 'Elegir aplicación', human: 'Hablar con el equipo', descriptions: ['Turnos, repertorios y asistencia','Gestión financiera','Acogida y discipulado','Invitaciones y películas','Pedidos, servicios y presupuestos','Campañas y oportunidades','Cuenta, apps y suscripciones','Atención humana'] },
} as const;
const locales = {'pt-BR':'pt','en-US':'en','es-ES':'es'} as const;
export function connectProductMenu(eventId: string, locale: SupportLocale): {text:string;interactive:WhatsAppInteractive} {
  if (!/^[a-f0-9]{64}$/.test(eventId)) throw new Error('CONNECT_MENU_EVENT_INVALID');
  const c = copy[locale], token = eventId.slice(0,32);
  const rows = choices.map((choice,index) => ({ id: 'cn:' + token + ':' + choice,
    title: SUPPORT_PRODUCTS[choice], description: c.descriptions[index] }));
  const allRows=[...rows,{id:'cn:'+token+':close',title:closeLabels[locale],description:''}];
  return {text: c.body + '\n\n' + allRows.map((row,index) => (index+1)+'. '+row.title+(row.description?' · '+row.description:'')).join('\n'),
    interactive:{menuId:'cn-'+token+'-'+locales[locale],body:c.body,listButton:c.button,rows:allRows}};
}
export function parseConnectMenu(messageType: string) {
  const match = /^cn-menu:cn-([a-f0-9]{32})-(pt|en|es)$/.exec(messageType);
  if (!match) return null;
  const locale:SupportLocale = match[2] === 'en' ? 'en-US' : match[2] === 'es' ? 'es-ES' : 'pt-BR';
  return {token:match[1],locale};
}
export function connectMenuChoice(menu: NonNullable<ReturnType<typeof parseConnectMenu>>, value: string, native: boolean): ProductMenuChoice | undefined {
  if (native) return choices.find(choice => value === 'cn:'+menu.token+':'+choice);
  const number = /^([1-7])[.)]?$/.exec(value.trim())?.[1];
  return number ? choices[Number(number)-1] : undefined;
}


const supportActions = ['overview','access','error','billing','human','back'] as const;
export type ProductSupportAction = typeof supportActions[number];
const supportCopy = {
  'pt-BR': {intro:'Como posso ajudar com',button:'Ver opções', labels:['Conhecer recursos','Acessar minha conta','Algo não funcionou','Assinatura e cobrança','Falar com a equipe','Trocar de aplicativo'],back:'Escolha o aplicativo que você quer consultar.'},
  'en-US': {intro:'How can I help with',button:'View options', labels:['Explore features','Access my account','Something went wrong','Subscription and billing','Talk to the team','Change app'],back:'Choose the app you want to discuss.'},
  'es-ES': {intro:'¿Cómo puedo ayudarte con',button:'Ver opciones', labels:['Conocer funciones','Acceder a mi cuenta','Algo no funcionó','Suscripción y cobros','Hablar con el equipo','Cambiar aplicación'],back:'Elige la aplicación que quieres consultar.'},
} as const;
export function productSupportMenu(eventId: string, product:ProductMenuChoice, locale:SupportLocale, answer?:string) {
  const c = supportCopy[locale], token=eventId.slice(0,32);
  const heading=c.intro+' '+SUPPORT_PRODUCTS[product]+(locale==='es-ES'?'?':'?');
  const body=answer ? answer+'\n\n'+heading : heading;
  const rows=[...supportActions.map((action,index)=>({id:'cn:'+token+':'+action,title:c.labels[index]})),{id:'cn:'+token+':close',title:closeLabels[locale]}];
  return {text:body+'\n\n'+rows.map((row,index)=>(index+1)+'. '+row.title).join('\n'),
    interactive:{menuId:'cn-'+token+'-'+locales[locale]+'-'+product,body,listButton:c.button,rows} satisfies WhatsAppInteractive};
}
export function parseProductSupportMenu(messageType:string) {
  const match=/^cn-menu:cn-([a-f0-9]{32})-(pt|en|es)-([a-z]+)$/.exec(messageType);
  if(!match || !Object.hasOwn(SUPPORT_PRODUCTS,match[3]))return null;
  return {token:match[1],locale:(match[2]==='en'?'en-US':match[2]==='es'?'es-ES':'pt-BR') as SupportLocale,product:match[3] as ProductMenuChoice};
}
export function productSupportChoice(menu:NonNullable<ReturnType<typeof parseProductSupportMenu>>,value:string,native:boolean):ProductSupportAction|undefined {
  if(native)return supportActions.find(action=>value==='cn:'+menu.token+':'+action);
  const number=/^([1-6])[.)]?$/.exec(value.trim())?.[1];
  return number?supportActions[Number(number)-1]:undefined;
}


/** A bare greeting or explicit app switch is navigation, not product intent. */
export function isEcosystemNavigation(text: string): boolean {
  const clean=text.normalize('NFD').replace(/\p{Mark}/gu,'').trim().toLowerCase().replace(/[.!?,¡¿\s]+$/g,'').replace(/^[¡¿]+/g,'');
  return /^(?:oi+|ola+|opa|bom dia|boa tarde|boa noite|hello|hi+|hey|good morning|good afternoon|good evening|hola|buenos dias|buenas tardes|buenas noches|trocar (?:de )?(?:app|aplicativo)|escolher (?:outro )?aplicativo|outro aplicativo|menu (?:geral|principal)|change app|switch app|main menu|cambiar (?:de )?aplicacion|menu principal)$/.test(clean);
}
