export type InboxReplyStyle='standard'|'concise'|'warm'|'professional'|'polish';
const instructions:Record<InboxReplyStyle,string>={
 standard:'Answer the selected question clearly, naturally and directly. Ask at most one useful follow-up question if needed.',
 concise:'Use fewer words while preserving all essential facts and the intended meaning.',
 warm:'Use a welcoming, empathetic and natural tone without exaggerated praise, pressure or invented promises.',
 professional:'Use a polished, clear, respectful business tone without jargon or unnecessary formality.',
 polish:'Correct spelling, grammar and clarity in the provided draft without adding or changing facts, prices or commitments.',
};
export function inboxReplyStyleInstruction(style:InboxReplyStyle='standard'):string{
 return instructions[style]??instructions.standard;
}
