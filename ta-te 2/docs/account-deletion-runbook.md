# Account deletion runbook (draft)

Status: operational procedure drafted; **do not use for a real account deletion until requester verification and the full storage/database cleanup have been tested in Preview**.

Ta-Te currently has no self-service deletion control. Privacy requests arrive through the published contact email. This runbook is intended for the service operator; it is not an executable deletion script.

## Safety rules

- Never ask a user to send a password, session cookie, verification link, or reset link.
- For a minor's account, accept a parent or legal guardian's request only after reasonably confirming their authority to act for that account.
- An email from a familiar address is not, by itself, proof that the requester controls the account.
- Do not start deletion until a reliable confirmation method is in place. If the account has no verified email, pause and arrange a separate, safe way to confirm the request.
- Never test this process on a real student's account. Use synthetic Preview accounts and synthetic recordings.
- Preserve only information that must be retained for a documented security, dispute-resolution, or legal reason; record the reason and retention period without keeping unnecessary personal details.

## Data that must be considered

### D1 account and learning records

Deleting the `players` row cascades to several dependent records, including:

- `sessions` and `email_challenges`
- `player_progress`, `planet_progress`, `player_teas`, and `player_achievements`
- `owner_roles`, `owner_notification_preferences`, and `teacher_applications`
- `class_teachers`, `class_memberships`, and `class_teacher_invites` where the account is the teacher, student, or invite recipient
- `assignment_progress`, `assignment_attempts`, `stage_progress_events`, and `push_subscriptions)
- `student_recordings` metadata rows where the account is the student

Some relationships do **not** cascade and can block deletion or leave records behind:

- `classes.created_by`
- `class_assignments.created_by`
- `class_teacher_invites.invited_by`
- `owner_role_audit.actor_player_id` and `owner_role_audit.target_player_id`

Before deleting an account that owns classes or assignments, determine whether ownership should be transferred with the relevant class owner's approval or whether the affected class/assignment should be deleted. Do not silently orphan or transfer educational records. Review owner-audit records separately; do not delete or anonymize them without a documented retention decision.

### Supabase Storage recordings

A database cascade does not delete the underlying audio objects. For every `student_recordings` row belonging to the account:

1. Identify the exact object path and confirm it belongs to the Production bucket or Preview bucket being processed.
2. Delete the object from the correct private bucket using the server-side storage credential.
3. Treat a confirmed not-found response as already absent; stop if any other deletion fails.
4. Only after storage deletion is confirmed, remove the corresponding D1 metadata as part of the account cleanup.

Never point a Production deletion at the Preview bucket or vice versa. Do not expose the Supabase secret key to the browser or to the requester.

## Required workflow

1. **Receive and log the request.** Record the date, account username, requester relationship (account holder or parent/guardian), and requested scope. Do not copy unnecessary personal information into logs.
2. **Verify authority.** Use a tested confirmation process tied to the account. For a minor, verify the parent/guardian relationship using a proportionate process. If verification is uncertain, pause.
3. **Check scope and dependencies.** Find all D1 references, class ownership, assignments created by the account, owner/audit references, and recording object paths. Identify any records that require transfer, class-owner approval, or retention.
4. **Rehearse in Preview.** Create a synthetic account with progress, class memberships, teacher/invitation relationships, assignments, push subscriptions, and at least one synthetic recording. Run the complete deletion procedure and verify that no account-linked rows or storage objects remain except documented retained audit records.
5. **Confirm the exact account and consequences.** For a real request, provide a concise summary of what will be deleted and any information that must be retained. Obtain explicit confirmation before irreversible action.
6. **Revoke access first.** Invalidate active sessions and remove push subscriptions. Ensure no pending verification or recovery challenge remains usable.
7. **Delete external objects.** Delete the account's recording objects from the correct Supabase bucket. Stop on any storage error; do not delete metadata while an object may remain.
8. **Resolve non-cascading references.** Transfer or remove class/assignment ownership only with the required approval. Apply the approved handling to owner-role audit references.
9. **Delete D1 account data.** Run the tested, reviewed deletion transaction/procedure in the correct environment. Do not improvise SQL against Production.
10. **Verify completion.** Confirm the player row is absent; no sessions, challenges, progress, memberships, assignment records, push subscriptions, or recording metadata remain; and all associated storage objects are absent. Confirm any retained audit/security records match the approved retention note.
11. **Close the request.** Send a brief completion notice without disclosing internal credentials, database details, or another user's information.

## Current release blocker

This runbook is not yet an operationally approved deletion mechanism. Ta-Te still needs a reliable requester-confirmation process and a tested, repeatable deletion implementation that handles Supabase objects and the non-cascading D1 relationships above. Until those are in place, do not promise immediate or automated deletion.
