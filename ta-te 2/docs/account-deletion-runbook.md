# Owner account-deletion workflow: operator runbook

Status: the Owner-facing deletion workflow and D1 challenge migration are deployed to Production. This document describes the implementation; it is **not approval to delete a real account**. Complete the Preview rehearsal and adult policy review first.

## What the deployed workflow does

An authenticated Owner can select an account in the Owner dashboard and request a deletion preview. The server:
- Requires a valid signed-in session and Owner role.
- Blocks deleting the currently signed-in Owner and blocks deleting the last remaining Owner.
- Creates a one-use, Owner-bound challenge that expires after 10 minutes.
- Returns counts for classes created by the account, assignments created by it (including assignments in its created classes), associated recordings, and invitations it sent.
- Requires the Owner to enter the exact target username and explicitly acknowledge permanent deletion before final submission.
- Rechecks Owner authorization, challenge validity, username, self-deletion and last-Owner safeguards on the final request.
- Deletes associated recording objects from the relevant environment's Supabase Storage before D1 cleanup. If storage deletion fails, it stops before D1 account cleanup.
- Removes invitations sent by the target, Owner audit rows where the target is actor or subject, classes created by the target, assignments created by the target, the deletion challenge, and the player row. Other account-linked records are removed through database foreign-key cascades.

## Important impact and limitations

**Deleting an account that created classes or assignments can delete other learners' data.** Deleting a class can cascade to its memberships and assignments; deleting assignments can remove submissions/progress and recordings. The confirmation UI reports counts and warns about these effects, but it does not transfer ownership or preserve the class for other students.

**Owner audit history is deleted where the target appears as actor or subject.** This is the current implementation, not a general retention recommendation. Decide with the responsible adult/operator whether this is appropriate before wider use.

The workflow is Owner-operated, not student self-service. It does not establish that a requester is the account holder or a parent/guardian. Privacy requests arriving by email still require a separate identity/authority check before an operator acts. Never treat possession of a familiar email address alone as sufficient proof.

## Preview rehearsal (required before relying on this)

Use only the Preview Worker, Preview D1, and `student-recordings-preview` bucket. Use synthetic accounts and synthetic recordings; never use Production student accounts or files.

1. Create a synthetic student account with progress and a synthetic recording.
2. Create a synthetic teacher account, a class, at least two synthetic student memberships, an assignment, and a synthetic assignment recording.
3. Exercise deletion preview and confirm the counts match the synthetic data.
4. Verify the challenge expires after 10 minutes, cannot be replayed, is bound to the initiating Owner, and rejects a wrong username.
5. Verify self-deletion and last-Owner deletion are blocked.
6. Test storage failure using a test-only injected deleter or isolated test fixture; verify D1 account rows are not deleted when object cleanup fails.
7. Delete the synthetic student and verify its sessions, progress, memberships, assignment records, push subscriptions, challenges and recording metadata are gone, and its storage object is absent.
8. Separately test deletion of the synthetic teacher who created the class. Confirm the UI impact summary is accurate and document that the other synthetic students' class memberships/assignment data are affected. Do not proceed to real teacher-account deletion until the product owner has explicitly accepted or changed this behavior.
9. Verify a successful deletion challenge cannot be reused and that no unrelated Preview account or storage object was changed.
10. Record results and any defects; fix and retest before wider release.

## Safe handling rules

- Never request or share passwords, session cookies, verification links, reset links, API tokens, Gmail credentials, refresh tokens or storage secrets.
- Never test deletion against Production.
- Do not copy Preview data or files into Production.
- Stop if any operation appears to target Production or an unrelated account/object.
- If storage cleanup fails, do not manually delete D1 rows as a workaround.
- For a minor's privacy request, involve the responsible parent/guardian and verify authority using a proportionate process. Do not request unnecessary identity documents or personal data.
- Preserve only records required for a documented security, dispute-resolution or legal reason; decide retention with the responsible adult/operator.

## Current release decision

The feature is deployed, but its end-to-end behavior has not yet been independently rehearsed in Preview in this release. The Owner confirmation steps reduce accidental deletion; they do not replace the Preview rehearsal, a review of class/assignment side effects, or an appropriate adult's approval of the service's deletion and retention policy.
