import type { WhatsAppInteractive } from '../channels/metaWhatsAppProvider';
import { SUPPORT_PRODUCTS, type SupportLocale } from './supportIntake';
export type ProductMenuChoice = keyof typeof SUPPORT_PRODUCTS | 'human';
const choices = ['musicscale','nestfinance','nestjourney','lumevia','nestlocal','nestaffiliate','hub','human'] as const;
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
    title: choice === 'human' ? c.human : SUPPORT_PRODUCTS[choice], description: c.descriptions[index] }));
  return {text: c.body + '\n\n' + rows.map((row,index) => (index+1)+'. '+row.title+' · '+row.description).join('\n'),
    interactive:{menuId:'cn-'+token+'-'+locales[locale],body:c.body,listButton:c.button,rows}};
}
export function parseConnectMenu(messageType: string) {
  const match = /^cn-menu:cn-([a-f0-9]{32})-(pt|en|es)$/.exec(messageType);
  if (!match) return null;
  const locale:SupportLocale = match[2] === 'en' ? 'en-US' : match[2] === 'es' ? 'es-ES' : 'pt-BR';
  return {token:match[1],locale};
}
export function connectMenuChoice(menu: NonNullable<ReturnType<typeof parseConnectMenu>>, value: string, native: boolean): ProductMenuChoice | undefined {
  if (native) return choices.find(choice => value === 'cn:'+menu.token+':'+choice);
  const number = /^([1-8])[.)]?$/.exec(value.trim())?.[1];
  return number ? choices[Number(number)-1] : undefined;
}
