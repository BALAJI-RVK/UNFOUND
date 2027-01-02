# Brevo transactional email

Status: evaluation only. No Brevo account, domain, SMTP configuration or
credentials were created. Manual invitations and recovery remain the beta
default.

Brevo supports Supabase custom SMTP. Its published free plan lists 300 emails
per day, with no daily rollover. Check current limits and transactional queue
behavior before enabling delivery. Delivery acceptance does not prove receipt.

## Owner setup after approval

1. Choose an authorized sender on a domain you control. Verify the sender and
   complete the DNS authentication records requested by Brevo, including
   DKIM and the applicable SPF/DMARC configuration. Avoid duplicate SPF records.
2. Create a restricted SMTP credential in Brevo. In Supabase Auth custom SMTP,
   set host `smtp-relay.brevo.com`, port `587`, the Brevo SMTP login, SMTP key
   and verified sender name/address. Use TLS. An API key is not an SMTP key.
3. Store the credential only in Supabase's trusted SMTP configuration. Never
   place it in Vite variables, source control, logs or screenshots.
4. Confirm Site URL and exact callback allowlist. Test invitation and recovery
   with an authorized recipient and confirm actual receipt. Check spam and
   delivery logs without copying personal data into the repository.
5. Handle temporary failures with bounded backoff and respect provider limits.
   Keep manual links available during outages. Recheck signup restrictions
   before any future email-enabled flow.

References: [Brevo Supabase SMTP](https://developers.brevo.com/docs/supabase-smtp-integration),
[Brevo plan limits](https://help.brevo.com/hc/en-us/articles/208580669-FAQs-What-are-the-limits-of-the-Free-plan),
[Supabase custom SMTP](https://supabase.com/docs/guides/auth/auth-smtp).
