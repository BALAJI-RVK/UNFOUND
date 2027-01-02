# Microsoft university authentication

Status: disabled. No Microsoft button is shown and no provider configuration
has been changed. University tenant details, consent and application credentials
have not been supplied. Manual invitations remain available.
The `universityMicrosoftAuth` feature flag is disabled in `src/config/features.ts`.
Enabling it also requires implementing and verifying the trusted identity-linking
flow described below. The flag alone does not enable sign-in.

## Owner and university setup

1. Obtain written approval from KL University's identity administrator and the
   actual Microsoft Entra tenant ID. Register a confidential, single-tenant
   application in that tenant.
2. Register the Supabase callback
   `https://zlscqmpfmkfrfjwqifsb.supabase.co/auth/v1/callback` as a web redirect.
   The application callback is `https://unfound-beta.pages.dev/auth/callback`;
   keep it on the exact Supabase redirect allowlist.
3. In the Supabase Azure provider configuration, use the application client ID,
   server-side client secret and the tenant-specific URL
   `https://login.microsoftonline.com/<tenant-id>`. Obtain required consent
   for the minimum scopes, including email. Store secrets only in trusted
   provider configuration.
4. Design and test an approved-account association flow before enabling the
   feature. Public signup remains disabled. Supabase can treat a first OAuth
   login as a signup, so verify the supported pre-provisioning and identity
   linking behavior in an isolated environment. Do not enable unrestricted
   signup to work around it.
5. Validate the provider token's signature, issuer, audience, expiry and tenant
   on a trusted server. Bind the immutable tenant and subject to the confirmed
   UNFOUND account and independently verified student ID. Reject personal and
   unrelated tenants, conflicting links and unverified claims. Email suffixes
   and editable frontend metadata are insufficient.
6. Only after authorized end-to-end tests and owner approval, enable a feature
   flag and render Continue with College Microsoft Account using the supported
   Supabase OAuth flow. Keep administrator approval mandatory for publishing.

Never collect Microsoft passwords in UNFOUND. Review account linking and
recovery with the university before enabling the provider.

Reference: [Supabase Azure authentication](https://supabase.com/docs/guides/auth/social-login/auth-azure).
