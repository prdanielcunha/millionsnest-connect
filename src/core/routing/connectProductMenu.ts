import { closeLabels } from './whatsappSessionLifecycle';
import type { WhatsAppInteractive } from '../channels/metaWhatsAppProvider';
import { SUPPORT_PRODUCTS, supportTeamName, type SupportLocale } from './supportIntake';
export type ProductMenuChoice = keyof typeof SUPPORT_PRODUCTS;
const choices = ['lumevia','musicscale','hub'] as const;
export type PublicMenuChoice = typeof choices[number] | 'human';
const copy = {
  'pt-BR': { body: `Olá! Sou o assistente da ${supportTeamName(undefined, 'pt-BR')}. Sobre qual aplicativo ou serviço você precisa de ajuda? Escolha uma opção ou escreva sua dúvida.`, button: 'Como podemos ajudar?', human: 'Falar com atendente', descriptions: ['Convites digitais interativos, filmes personalizados, temas e orçamentos','Escalas de louvor, repertórios, cifras, tons e confirmação de presença','Portal Hub: acesso à conta, aplicativos, organizações e assinaturas','Não sabe qual opção escolher ou precisa de ajuda? Fale com nossa equipe.'] },
  'en-US': { body: `Hello! I’m the assistant for the ${supportTeamName(undefined, 'en-US')}. Which app or service can I help you with? Select an option or type your question.`, button: 'How can we help?', human: 'Talk to an agent', descriptions: ['Interactive digital invitations, custom films, themes and quotes','Worship schedules, setlists, chords, keys and attendance','Hub portal: account access, apps, organizations and subscriptions','Not sure which option to choose? Our team can help.'] },
  'es-ES': { body: `¡Hola! Soy el asistente del ${supportTeamName(undefined, 'es-ES')}. ¿Con qué aplicación o servicio necesitas ayuda? Elige una opción o escribe tu pregunta.`, button: '¿Cómo te ayudamos?', human: 'Hablar con un agente', descriptions: ['Invitaciones digitales interactivas, películas, temas y presupuestos','Turnos de alabanza, repertorios, acordes, tonos y asistencia','Portal Hub: cuenta, aplicaciones, organizaciones y suscripciones','¿No sabes qué opción elegir? Nuestro equipo puede ayudarte.'] },
} as const;
const locales = {'pt-BR':'pt','en-US':'en','es-ES':'es'} as const;
export function connectProductMenu(eventId: string, locale: SupportLocale): {text:string;interactive:WhatsAppInteractive} {
  if (!/^[a-f0-9]{64}$/.test(eventId)) throw new Error('CONNECT_MENU_EVENT_INVALID');
  const c = copy[locale], token = eventId.slice(0,32);
  const rows = choices.map((choice,index) => ({ id: 'cn:' + token + ':' + choice,
    title: SUPPORT_PRODUCTS[choice], description: c.descriptions[index] }));
  const allRows=[...rows,{id:'cn:'+token+':human',title:c.human,description:c.descriptions[3]}];
  return {text: c.body + '\n\n' + allRows.map((row,index) => (index+1)+'. '+row.title+(row.description?' · '+row.description:'')).join('\n'),
    interactive:{menuId:'cn-'+token+'-'+locales[locale]+'-v2',body:c.body,listButton:c.button,rows:allRows}};
}
export function parseConnectMenu(messageType: string) {
  const match = /^cn-menu:cn-([a-f0-9]{32})-(pt|en|es)(-v2)?$/.exec(messageType);
  if (!match) return null;
  const locale:SupportLocale = match[2] === 'en' ? 'en-US' : match[2] === 'es' ? 'es-ES' : 'pt-BR';
  return {token:match[1],locale,version:match[3] ? 2 : 1};
}
export function connectMenuChoice(menu: NonNullable<ReturnType<typeof parseConnectMenu>>, value: string, native: boolean): PublicMenuChoice | undefined {
  if (menu.version !== 2) return undefined;
  const options = [...choices, 'human'] as const;
  if (native) return options.find(choice => value === 'cn:'+menu.token+':'+choice);
  const number = /^([1-4])[.)]?$/.exec(value.trim())?.[1];
  return number ? options[Number(number)-1] : undefined;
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

/** A greeting in an active branded sales conversation is not an app switch. */
export function isBareGreeting(text:string):boolean {
 const clean=text.normalize('NFD').replace(/\p{Mark}/gu,'').trim().toLowerCase().replace(/[.!?,¡¿\s]+$/g,'').replace(/^[¡¿]+/g,'');
 return /^(?:oi+|ola+|opa|bom dia|boa tarde|boa noite|hello|hi+|hey|good morning|good afternoon|good evening|hola|buenos dias|buenas tardes|buenas noches)$/.test(clean);
}
