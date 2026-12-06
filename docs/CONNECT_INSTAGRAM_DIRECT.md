# Instagram Direct

The server can receive Instagram messages for a single professional account
and surface them in the existing tenant-authorized Inbox. New unassigned
conversations enter the human queue. The operator can send text while the
standard 24-hour response window is open. Attachments are represented by a
placeholder. The integration does not import earlier messages or send automatic
replies.

## Activation

1. In the existing Connect Meta app, set up the Instagram API with Instagram
   Login. Authorize the intended professional account with
   `instagram_business_basic` and `instagram_business_manage_messages`. Verify
   the account identity against the authorized token before using its account
   ID. Use the required access level for that account and app.
2. Configure the Cloud Run runtime with the variable names in `.env.example`.
   Pin the verified Instagram account ID to the canonical Hub organization.
   Store the app secret, webhook verification token, and account access token
   in Secret Manager. The Inbox durable store and message content must already
   be active and private. Enable `CONNECT_INSTAGRAM_DIRECT_ENABLED` only for
   this explicit account binding.
3. Use `https://connect.millionsnest.com/api/channels/instagram/webhook` as the
   Instagram webhook callback. Register the same verification token, subscribe
   the app to the `messages` field, and enable the corresponding account
   subscription with the Instagram Login token. Keep Instagram credentials
   separate from WhatsApp configuration.
4. Send a DM from an authorized test account. Verify the Inbox receives it
   exactly once in the expected Hub organization. Reply from that Inbox and
   verify the recipient sees it in Instagram. Test a second tenant without
   access. Refresh or rotate the Instagram access token before expiration.
5. To stop this channel, unset `CONNECT_INSTAGRAM_DIRECT_ENABLED` or set it to
   `false`. Existing Inbox history follows existing storage rules.
