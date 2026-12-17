# Instagram Direct — technical delivery and activation

This independent channel is disabled by default. It accepts signed Meta Instagram Login messaging webhooks for exactly one professional account explicitly bound to a canonical Hub organization, stores scoped messages in the existing durable Inbox, and puts new conversations in the human queue. Text responses require the current operator claim, tenant and queue authorization, a valid account binding, an open 24-hour reply window and the existing durable idempotent dispatch. No automatic replies or provider activation are included.

## Capability boundaries

- Inbound text and attachment presence; actual Instagram media retrieval, delivery/read status and media/quoted/reaction sends are not implemented in this slice. Do not show a download link for an unretained attachment.
- WhatsApp retains its existing media, reply, reaction and dispatch paths.
- Separate read and text reply readiness; no token, secret, account ID or other tenant metadata in the Inbox readiness response.

## Safe activation

1. Authorize the intended professional account using the existing Meta app and Instagram Login permissions. Verify the account identity and canonical organization binding.
2. Set the empty Instagram configuration fields in .env.example via the protected runtime configuration; keep tokens and secrets in Secret Manager. Require durable Inbox/message storage, retention and scope controls. Set CONNECT_INSTAGRAM_DIRECT_ENABLED=true only for that verified account.
3. Configure the Meta callback https://connect.millionsnest.com/api/channels/instagram/webhook with the correct verification token and authorized messaging subscription. Do not change existing WhatsApp configuration.
4. Enable CONNECT_INSTAGRAM_REPLY_ENABLED only when the token and permitted use are confirmed. The adapter sends only text; no live test messages are sent by CI.
5. Validate operation with the authorized account and actual operator use after technical deployment. Disable either flag to stop the corresponding channel action.

Synthetic tests prove webhook signature, account isolation, deduplication, transport behavior and human reply dispatch controls. They do not prove an external Meta account is authorized or a physical recipient received a message. No new charges or changes to Meta, IAM, billing or shared rules.
