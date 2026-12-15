import { planUniversalUsage } from './universalUsageShadow';

/** Candidate mapping to the Hub #524 quote meter names. Not a live DTO,
 * ledger, reservation, entitlement or permission to process/send. */
export function projectHubUsageCandidate(input: Parameters<typeof planUniversalUsage>[0]) {
  const plan = planUniversalUsage(input);
  if (plan.kind === 'blocked') return plan;
  const u = plan.units;
  return {
    kind: 'shadow_projection' as const,
    dispatchAllowed: false as const,
    // In-app processing is tracked technically, but cannot silently debit
    // a WhatsApp package. Any shared allowance requires an approved contract.
    packageDemand: {
      messages: u.whatsappMessages,
      voiceReplies: u.whatsappVoiceReplies,
      sttSeconds: input.channel === 'whatsapp' ? u.sttSeconds : 0,
      images: input.channel === 'whatsapp' ? u.images : 0,
      pdfPages: input.channel === 'whatsapp' ? u.pdfPages : 0,
    },
    technicalDemand: {
      sttSeconds: u.sttSeconds, images: u.images, pdfPages: u.pdfPages,
      ttsCharacters: u.ttsCharacters,
    },
  };
}
