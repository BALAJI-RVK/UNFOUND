---
name: backend-security
description: Review Supabase security, discovery verification and privacy for UNFOUND backend changes.
---

# Backend security

- Follow the approved Supabase architecture. Enable and review row-level security on exposed tables.
- Enforce authentication, authorization and input validation on the server for every protected operation.
- Verify discovery codes server-side using securely stored verifiers. Limit attempts and avoid logging codes.
- Prevent duplicate claims with database constraints and atomic transactions.
- Minimize personal and location data exposure. Apply rate limits to sensitive endpoints and keep privileged keys server-side.
