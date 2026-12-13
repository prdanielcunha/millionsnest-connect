export type InboxReplyStyle='standard'|'concise'|'warm'|'professional'|'polish'|'followup';
const instructions:Record<InboxReplyStyle,string>={
 standard:'Answer the selected question clearly, naturally and directly. Ask at most one useful follow-up question if needed.',
 concise:'Use fewer words while preserving all essential facts and the intended meaning.',
 warm:'Use a welcoming, empathetic and natural tone without exaggerated praise, pressure or invented promises.',
 professional:'Use a polished, clear, respectful business tone without jargon or unnecessary formality.',
 followup:'Draft a brief, respectful follow-up based on the actual recent conversation, not a reply to an old question in isolation. Ask whether the customer still needs help or wishes to continue the specific request. Respect opt-outs and do not pressure, invent an offer, payment, agreement, deadline or action. If context does not establish a reason to contact, provide a neutral check-in. If the customer has declined or requested no further contact, return an explicit instruction not to send any follow-up instead of a sales message.',
 polish:'Correct spelling, grammar and clarity in the provided draft without adding or changing facts, prices or commitments.',
};
export function inboxReplyStyleInstruction(style:InboxReplyStyle='standard'):string{
 return instructions[style]??instructions.standard;
}
