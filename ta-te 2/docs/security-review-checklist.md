# Ta-Te security review checklist

Use this checklist for a bounded review of the Preview environment before publishing the Gmail OAuth app or inviting a wider group.

## Authorization and scope

- [ ] Agree on written scope, dates, test accounts, and permitted techniques with the service operator.
- [ ] Test only the Preview site, Preview D1 database, and Preview recording bucket.
- [ ] Use synthetic student, teacher, and owner accounts and fake recordings only.
- [ ] Do not access, export, modify, or delete Production data.
- [ ] Do not perform load tests, denial-of-service tests, phishing, social engineering, or destructive testing.
- [ ] Do not request or receive Cloudflare API tokens, Supabase secret keys, Gmail credentials, refresh tokens, private VAPID keys, or session cookies.

## Highest-priority areas

- [ ] Authentication, password hashing, session expiry, logout, and session invalidation after password recovery.
- [ ] Account recovery: email optionality, verified-email requirement, single-use challenge tokens, expiry, and rate limiting.
- [ ] Student/teacher/owner authorization boundaries for classes, rosters, assignments, submissions, and owner controls.
- [ ] Object-level authorization: a student cannot read another student's progress or recordings; a teacher can access only assigned classes.
- [ ] Recording upload validation, size limits, private storage access, object-path authorization, and expiry cleanup.
- [ ] Push subscription ownership, unsubscribe behavior, and owner-only or account-only test actions.
- [ ] CSRF/origin checks, bounded request bodies, rate limits, security headers, and input validation.
- [ ] Browser storage, service-worker scope, cache behavior, and exposure of private data in cached responses.
- [ ] Error responses and logs do not reveal secrets, email addresses, session tokens, or unnecessary personal data.
- [ ] Dependency and build workflow integrity, including secrets handling and deployment permissions.

## Reporting

For each finding, record:

- A short title and severity rationale.
- The affected Preview route or feature.
- Preconditions and a minimal, reproducible description.
- The impact demonstrated using synthetic data.
- A suggested mitigation.
- Whether the issue was retested after a fix.

Stop and notify the operator immediately if testing appears to reach Production, exposes real student information, or changes/deletes data outside the agreed synthetic test set.

## Review sequence

1. The operator creates and verifies the Preview test accounts and confirms the Preview URL.
2. The reviewer receives only the test-account credentials and written scope needed for the agreed tests.
3. The reviewer submits findings without including secrets or real student data.
4. The operator fixes and retests findings in Preview.
5. A parent/guardian reviews the legal and privacy disclosures separately.
6. Only after those checks should the Gmail OAuth publishing decision and wider release be reconsidered.
