# Ta-Te legal and Google OAuth preparation — working checklist

This is an internal checklist for the `docs/legal-policy-drafts` branch. It is not a public policy page.

## Domain candidate research

- Preferred free candidate to investigate: Public Free Suffix (PFS), using a hostname such as `tate.bg5.net` if available.
- PFS states that it provides DNS management including TXT, CNAME, and other record types, and that registration requires a GitHub-verified account. It also states that unused names may be reclaimed after 30 days.
- The Public Suffix List currently contains `bg5.net`, `fs.kg`, and `is-a.si` as public suffixes. That means a name registered one label below one of those suffixes (for example, `tate.bg5.net`) is the relevant top-private-domain candidate for Google's domain-verification check.
- This is a promising technical candidate, **not a guarantee** that Google will accept the delegated hostname for OAuth verification. Google says the app owner must own and verify every relevant domain. Before using it, register the name, confirm that the user can add a Google Search Console TXT record, and verify the exact hostname as a Domain property.
- Avoid relying on FreeDNS shared hostnames: FreeDNS's own FAQ says shared-domain subdomains are not generally visible to Google by default.
- A free `.pp.ua` registration is another possible route, but NIC.UA says registrant details are public in WHOIS and phone activation is required. Its free-order process may also require a payment card linked for identification. Do not use this option without carefully considering privacy and adult guidance.

## Google OAuth requirements to verify

- [ ] Decide whether the current External app should remain in Testing or be published as an unverified personal-use app.
- [ ] Keep the app's use genuinely limited to the developer and a few personally known users if relying on Google's personal-use exception.
- [ ] Confirm whether the exception is sufficient for this project's Gmail send-only use case; do not assume it guarantees indefinite refresh tokens.
- [ ] If seeking standard verification, verify every top-private domain associated with the home page, privacy policy, terms, redirect URI, and JavaScript origins.
- [ ] Ensure the public home page explains Ta-Te and links to the privacy policy and terms.
- [ ] Ensure the privacy policy accurately describes Gmail API use and the send-only scope.
- [ ] Prepare a scope justification and demonstration only if Google requires sensitive-scope review.

## Code facts checked for this draft

- The app is a rhythm/solfège game with individual practice, campaign progress, live team games, and classroom/teacher tools.
- Passwords are processed with PBKDF2-SHA-256 and a per-account salt; the database stores a hash and salt, not a readable password.
- Session tokens are stored as hashes. Session cookies are Secure, HttpOnly, and SameSite=Lax.
- Account email can be used for verification and password recovery. Verification challenges are valid for 24 hours; password-recovery challenges for 30 minutes.
- Gmail integration calls the Gmail API send endpoint and uses the `gmail.send` scope; it does not read incoming mail.
- The Owner email alert is generic and does not include the applicant's name or application message.
- Individual microphone practice is documented as local browser processing; raw recordings are not uploaded.
- Live team-game names and scores are documented as deleted after six hours of inactivity.
- Learning progress, settings, achievements, class memberships, teacher applications, assignments, and attempt analytics are stored.
- There is no apparent self-service account-deletion endpoint in the currently reviewed account API. A deletion process needs to be implemented or explicitly supported by an operator-managed process before the policy is published.

## Required decisions before publication

- [ ] Operator legal name and contact details.
- [ ] Whether the service has a separate privacy/support mailbox; do not assume the automated sender mailbox is the support contact.
- [ ] Minimum age and parent/guardian/school authorization model.
- [ ] Applicable governing law and consumer-rights wording.
- [ ] Data retention and cleanup for expired challenges, login-attempt records, provider logs, backups, and account deletion.
- [ ] A tested account-deletion and data-access/correction request workflow.
- [ ] Confirm current provider contracts, locations, and retention for Cloudflare, Google, and ntfy.
- [ ] Confirm the live production implementation still matches the facts above.
- [ ] Obtain appropriate adult/legal review before publishing.

## Important deployment note

These documents are intentionally stored under `docs/legal-drafts/` on a separate branch. They are not added to `main`, are not linked from the live website, and should not be presented to Google as final legal policies until all placeholders and review items are resolved.
