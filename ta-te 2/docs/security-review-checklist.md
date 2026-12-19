# Ta-Te Preview security and release checklist

This checklist is for a bounded security review before wider release. Use only Preview and synthetic data.

## Written scope and safety
- [ ] Agree on written scope, dates, Preview URL, test accounts and permitted techniques.
- [ ] Use only the Preview Worker, Preview D1 database and `student-recordings-preview` bucket.
- [ ] Use synthetic student, teacher and Owner accounts and fake recordings.
- [ ] Do not access, export, modify or delete Production data.
- [ ] Do not perform denial-of-service, load, phishing, social-engineering or destructive testing.
- [ ] Do not request or receive Cloudflare tokens, Supabase secret keys, Gmail credentials, refresh tokens, private VAPID keys or session cookies.

## Priority review areas
- [ ] Authentication, password hashing, session expiry, logout and session invalidation after password recovery.
- [ ] Email verification and recovery: optional email, verified-email requirement, single-use challenges, expiry and rate limiting.
- [ ] Student/teacher/Owner authorization boundaries for classes, rosters, assignments, submissions and Owner controls.
- [ ] Object-level authorization: students cannot access another student's progress or recordings; teachers access only assigned classes.
- [ ] Recording upload validation, size limits, private storage access, object-path authorization and expiry cleanup.
- [ ] Push subscription ownership, unsubscribe behavior and Owner-only test actions.
- [ ] CSRF/origin checks, bounded request bodies, rate limits, security headers and input validation.
- [ ] Browser storage, service-worker scope, cache behavior and private-data exposure in cached responses.
- [ ] Error responses and logs do not reveal secrets, email addresses, session tokens or unnecessary personal data.
- [ ] Build/deployment workflow integrity and least-privilege secrets/permissions.

## Account-deletion-specific review
- [ ] Verify Owner-only access, exact-username confirmation, 10-minute challenge expiry, single-use behavior and challenge binding to the initiating Owner.
- [ ] Verify self-deletion and last-Owner deletion are blocked.
- [ ] Verify storage cleanup targets only Preview objects and stops D1 cleanup on storage failure.
- [ ] Verify the impact summary includes class, assignment, recording and invitation relationships.
- [ ] Verify the effects on other students when a teacher-created class or assignment is deleted.
- [ ] Review deletion of Owner audit history and determine an appropriate retention policy with the responsible adult/operator.
- [ ] Verify all account-linked D1 rows and Storage objects are handled without affecting unrelated accounts.

## Reporting
For each finding, record a short title, severity rationale, affected Preview route, preconditions, minimal reproducible steps using synthetic data, demonstrated impact and retest status. Do not include secrets or real student information.

Stop immediately if testing appears to reach Production, exposes real student information, or changes/deletes data outside the agreed synthetic test set.

## Review sequence
1. The operator creates Preview test accounts and confirms the Preview URL and bucket.
2. The reviewer receives only the test-account credentials and written scope required.
3. The reviewer submits findings without secrets or real student data.
4. The operator fixes and retests findings in Preview.
5. A parent/guardian reviews the legal disclosures and the responsible service operator/controller identity.
6. Only after these checks should the OAuth publishing decision and wider release be reconsidered.
