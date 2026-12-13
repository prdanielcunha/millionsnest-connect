/** Operator-confirmed sales workflow; never evidence of payment or revenue. */
export const INBOX_SALES_STAGES=['interest','qualification','proposal','negotiation','won','lost'] as const;
export type InboxSalesStage=typeof INBOX_SALES_STAGES[number];
export function validInboxSalesStage(value:unknown):value is InboxSalesStage{return typeof value==='string'&&(INBOX_SALES_STAGES as readonly string[]).includes(value);}
const labels={
 'pt-BR':{interest:'Interesse',qualification:'Qualificação',proposal:'Proposta',negotiation:'Negociação',won:'Venda registrada',lost:'Não avançou'},
 'en-US':{interest:'Interest',qualification:'Qualification',proposal:'Proposal',negotiation:'Negotiation',won:'Sale recorded',lost:'Did not proceed'},
 'es-ES':{interest:'Interés',qualification:'Calificación',proposal:'Propuesta',negotiation:'Negociación',won:'Venta registrada',lost:'No avanzó'}
};
export function inboxSalesLabel(stage:InboxSalesStage,locale:keyof typeof labels){return labels[locale][stage];}
