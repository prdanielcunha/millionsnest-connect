# Inbox evolution and WhatsApp Coexistence

Native quoted text replies and reactions resolve the target from the authorized tenant/thread message store, use provider-native message IDs only server-side, and retain dispatch idempotency. Reactions do not change the thread state. History search/media view applies to loaded pages; older pages can be loaded explicitly. Copy requires browser clipboard permission.

Coexistence is not activated by this release. Meta requires Embedded Signup v4, business app onboarding, Tech Provider/Solution Partner eligibility and customer confirmation. The Channels screen now offers an authenticated, read-only status check for the uniquely mapped organization number. Read-only verification: GET /{business-phone-number-id}?fields=is_on_biz_app,platform_type with the existing server credential. Do not deregister or migrate the live phone number without a validated path, rollback plan and account-owner action. Coexistence requires history, smb_app_state_sync and smb_message_echoes webhook handling, including separate edit/revoke event semantics. No claims of eligibility or activation until live Meta evidence exists.

Official reference: https://developers.facebook.com/documentation/business-messaging/whatsapp/embedded-signup/onboarding-business-app-users
