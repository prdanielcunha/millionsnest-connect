/**
 * Connect universal usage planning — shadow only, pending Hub #521.
 * No IO, identity, price, wallet, quota decision, reservation or dispatch.
 * Counts planned upper bounds; not confirmed consumption. Never authorize
 * a provider call from this output. Inputs must be derived from trusted
 * server-side media inspection / outbound planning, not a model or client.
 */
export type UsageChannel = 'whatsapp' | 'inapp';
export type PlannedInput =
  | { kind: 'text' }
  | { kind: 'audio'; seconds: number }
  | { kind: 'image' }
  | { kind: 'pdf'; pages: number };
export type PlannedOutput =
  | { kind: 'text' | 'image_with_caption' | 'document' | 'interactive' }
  | { kind: 'audio'; ttsCharacters: number };
export type UsageUnits = Readonly<{
  whatsappMessages: number;
  whatsappVoiceReplies: number;
  sttSeconds: number;
  images: number;
  pdfPages: number;
  ttsCharacters: number;
}>;
export type UsageShadowResult =
  | { kind: 'shadow_estimate'; dispatchAllowed: false; units: UsageUnits }
  | { kind: 'blocked'; dispatchAllowed: false; reason: 'invalid_plan' };

const positiveInteger = (value: unknown): value is number =>
  typeof value === 'number' && Number.isSafeInteger(value) && value > 0;

export function planUniversalUsage(input: {
  channel: UsageChannel;
  inbound: readonly PlannedInput[];
  outbound: readonly PlannedOutput[];
}): UsageShadowResult {
  const blocked = { kind: 'blocked', dispatchAllowed: false, reason: 'invalid_plan' } as const;
  if (!input || (input.channel !== 'whatsapp' && input.channel !== 'inapp') ||
      !Array.isArray(input.inbound) || !Array.isArray(input.outbound)) return blocked;
  const units = { whatsappMessages: 0, whatsappVoiceReplies: 0, sttSeconds: 0,
    images: 0, pdfPages: 0, ttsCharacters: 0 };
  for (const item of input.inbound) {
    if (!item || typeof item !== 'object') return blocked;
    switch (item.kind) {
      case 'text': break;
      case 'audio':
        if (!positiveInteger(item.seconds)) return blocked;
        units.sttSeconds += item.seconds;
        break;
      case 'image': units.images++; break;
      case 'pdf':
        if (!positiveInteger(item.pages)) return blocked;
        units.pdfPages += item.pages;
        break;
      default: return blocked;
    }
  }
  for (const item of input.outbound) {
    if (!item || typeof item !== 'object') return blocked;
    switch (item.kind) {
      case 'text': case 'image_with_caption': case 'document': case 'interactive': break;
      case 'audio':
        if (!positiveInteger(item.ttsCharacters)) return blocked;
        units.ttsCharacters += item.ttsCharacters;
        if (input.channel === 'whatsapp') units.whatsappVoiceReplies++;
        break;
      default: return blocked;
    }
    if (input.channel === 'whatsapp') units.whatsappMessages++;
  }
  if (!Object.values(units).every(Number.isSafeInteger)) return blocked;
  return { kind: 'shadow_estimate', dispatchAllowed: false, units };
}
