# Student verification and membership

Guests remain registration-free and use the existing proximity-scoped session.
Creators need a permanent account, independent student identity review and
administrator approval. Only the existing server-side membership and creator
attestation model grants publishing eligibility. Campus placement approval is
still a separate requirement.

The configured KL email suggestion is `student_id@kluniversity.in`. A different
format can be submitted for manual review. Neither the suggestion, the domain,
nor a student ID establishes identity. No public lookup exposes directory or
request records. An administrator must independently verify the name and ID
using an institution-authorized source before issuing a private invitation.
Confirmed existing accounts can be approved explicitly. The invitation flow
remains manually delivered and expires as before.

The review queue distinguishes pending, additional verification required,
approved and rejected requests. Suspensions are checked against the live
membership on protected operations, including existing sessions. Review
attestations and directory records live in the private schema with RLS and
no browser grants. Verification never grants an administrator role.

## Institutional data

Historical R21–R23 and Y23 documents cannot establish current enrollment.
Missing R24–R26 records must not cause automatic rejection. Do not scrape or
import the supplied documents without institutional authorization and an
agreed purpose, retention period and access policy. Do not collect registration
tokens or other unrelated fields.

An authorized operator can validate a minimal CSV locally with
`node scripts/import-student-directory.mjs --file <private.csv> --campus <uuid> --source <source> --batch <batch> --observed <ISO-date> --valid-until <ISO-date>`.
The accepted header is `student_id,full_name` with optional `department`.
The default is a dry run. Add `--execute-authorized` only after confirming
institutional permission, the target campus and the retention agreement.
The importer checks the linked development project, rejects duplicate IDs and
conflicting names, records source, batch and freshness, and does not print rows.
Keep CSV files outside the repository. Existing newer records are preserved.
An institution-approved API can later populate the same private staging model
through a trusted server integration.

Directory matches require an unexpired dataset and an exact normalized ID and
name match. An administrator still attests to the student's identity.
Incomplete, stale and conflicting records go to manual review. Review retention
with the institution before importing. Remove obsolete batches and entries
through a trusted operator procedure after checking references. Retain only
necessary audit evidence. Rejected or abandoned requests should be reviewed
for deletion after 90 days; active account and authorization records require
separate retention review.
