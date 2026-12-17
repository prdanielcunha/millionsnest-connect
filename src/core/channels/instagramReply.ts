import { readInstagramDirectConfig } from './instagramDirect';

export interface InstagramHumanReplyChannel {
  accountId: string;
  organizationId: string;
  sendText(input: { recipientId: string; text: string }): Promise<{ providerMessageId: string }>;
}

export function createInstagramHumanReplyChannel(
  env: NodeJS.ProcessEnv,
  fetchImpl: typeof fetch = fetch,
): InstagramHumanReplyChannel | undefined {
  const config = readInstagramDirectConfig(env);
  const token = env.CONNECT_INSTAGRAM_ACCESS_TOKEN?.trim();
  const version = env.CONNECT_INSTAGRAM_GRAPH_API_VERSION?.trim() ?? '';
  if (!config || env.CONNECT_INSTAGRAM_REPLY_ENABLED !== 'true' || !token || !/^v\d{1,2}\.0$/.test(version)) return undefined;

  const { accountId, organizationId } = config;
  return {
    accountId,
    organizationId,
    async sendText({ recipientId, text }) {
      if (!/^\d{1,32}$/.test(recipientId) || recipientId === accountId) {
        throw new Error('INSTAGRAM_RECIPIENT_CONTEXT_MISSING');
      }
      if (!text.trim() || text.length > 4096 || /\u0000/.test(text)) throw new Error('INSTAGRAM_REPLY_TEXT_INVALID');
      const response = await fetchImpl(`https://graph.instagram.com/${version}/${accountId}/messages`, {
        method: 'POST',
        headers: { Authorization: `Bearer ${token}`, 'Content-Type': 'application/json' },
        body: JSON.stringify({ recipient: { id: recipientId }, message: { text } }),
        redirect: 'error',
        signal: AbortSignal.timeout(8000),
      });
      if (!response.ok) throw new Error('INSTAGRAM_PROVIDER_REJECTED');
      const result = await response.json();
      const messageId = result?.message_id;
      if (typeof messageId !== 'string' || !/^[^/\\]{1,300}$/.test(messageId)) {
        throw new Error('INSTAGRAM_PROVIDER_RESPONSE_UNCONFIRMED');
      }
      return { providerMessageId: messageId };
    },
  };
}
