# Ta-Te Privacy Policy — DRAFT

> **Working draft — not published and not yet approved for legal use.**
> Draft date: 16 December 2026. This document must be reviewed and completed before it is linked from the public website or Google OAuth branding.

## 1. Who operates Ta-Te

Ta-Te is an online rhythm and solfège learning game. It provides individual rhythm practice, a level-based campaign, optional accounts and progress tracking, and teacher/classroom features.

**Operator:** [INSERT THE LEGAL NAME OF THE PERSON OR ORGANIZATION OPERATING TA-TE]  
**Contact:** [INSERT A CONTACT EMAIL THAT IS MONITORED FOR PRIVACY REQUESTS]  
**Website:** [INSERT THE FINAL PUBLIC WEBSITE URL]

The Gmail account used by the service to send automated account emails is a delivery account. It is not necessarily the privacy contact address.

## 2. Information Ta-Te processes

The information processed depends on which features you use.

### Account and sign-in information

When you register, Ta-Te may process:
- Your username.
- An email address, if you provide one. Email is used for verification and password recovery.
- A password-derived hash and salt. Ta-Te does not intentionally store your password in readable form.
- Account creation and update timestamps.
- Session records. Session tokens are stored as cryptographic hashes rather than readable session tokens.

An email address must be verified before it can be used to sign in as an email identifier or to receive password-recovery messages.

### Learning progress and preferences

For signed-in accounts, Ta-Te stores learning and game information such as:
- Unlocked stages, stage attempts, best star results, and completion dates.
- Rhythm points, earned items, achievements, and progress history.
- Preferences and profile settings, which may include a display name and selected appearance options.

### Classes, teachers, and assignments

If you use the education features, Ta-Te may process:
- Class names and descriptions.
- Teacher applications and the message included in an application.
- Teacher and class membership roles, invitations, join requests, and their status.
- Assignment titles, instructions, rhythm patterns, settings, and due dates.
- Assignment attempts, results, successful repetitions, and completion dates.

Teachers can see information about students in classes they are authorized to manage. Owners have additional administration and oversight access. Access is intended to be limited by role and class membership.

### Microphone and rhythm-practice information

Individual voice practice uses your device's microphone to detect the timing of rhythm-syllable onsets. The application's current design processes microphone audio locally in your browser. Raw microphone recordings are not uploaded to Ta-Te's server or stored by Ta-Te. The practice feature evaluates timing; it does not identify or transcribe the words or syllables you speak.

Your browser may ask for microphone permission. You can refuse or revoke that permission in your browser settings, although microphone-based practice will then be unavailable.

### Live team-game information

When you join a live team game, Ta-Te processes the display name you enter, team assignment, submitted answers, and game scores so the game can operate. The current implementation is designed to delete team-game names and scores after six hours of inactivity.

Please avoid entering sensitive or identifying information as a team-game display name.

### Security and technical information

Ta-Te uses security information to operate accounts and protect the service. This includes hashed login-attempt identifiers derived from request/network information and the sign-in identifier, session metadata, and basic request information processed by the hosting platform. The hosting provider may independently process IP addresses, device/browser details, and request logs as part of delivering and securing the service.

## 3. How Ta-Te uses information

Ta-Te uses the information above to:
- Create and authenticate accounts.
- Verify email addresses and support password recovery.
- Save learning progress, settings, and achievements.
- Run live games and calculate results.
- Provide classes, teacher tools, assignments, and progress reporting.
- Protect accounts, limit abuse, troubleshoot errors, and maintain the service.
- Send essential service notifications.

Ta-Te does not use account information for targeted advertising, and it does not sell personal information.

## 4. Email delivery and Google Gmail API

If you provide an email address, Ta-Te may send you:
- An email-verification message.
- A password-recovery message when a recovery request is made.
- Other essential account or service messages, if introduced and described here.

Ta-Te uses the Google Gmail API to send these messages from a dedicated service mailbox. The OAuth permission currently configured for this integration is the Gmail send-only scope, `https://www.googleapis.com/auth/gmail.send`. The integration uses that permission to send messages generated by Ta-Te. Ta-Te does not use this permission to read the mailbox, read incoming messages, or access unrelated Gmail content.

The OAuth client credentials and refresh token are stored as server-side secrets in the hosting environment and are not intended to be exposed to website visitors. Google processes the email delivery request under Google's own terms and privacy documentation.

## 5. Owner notifications and other service providers

Ta-Te may send generic notifications to authorized Owner accounts through the ntfy notification service. The current teacher-application alert says that an application is waiting for review and directs the Owner to the dashboard; it does not include the applicant's name or application message.

Ta-Te is hosted using Cloudflare Workers and related Cloudflare services. Account and learning records are stored in a Cloudflare D1 database; live team-game state uses Cloudflare Durable Objects. Google provides the Gmail API used for outbound account email, and ntfy may deliver Owner notifications.

These providers process information as needed to provide their services and are subject to their own terms and privacy practices. Their current data locations, retention practices, and contractual roles should be checked before this policy is finalized.

## 6. When information is shared

Ta-Te does not sell personal information. Information is shared only as reasonably needed to:
- Provide hosting, database, security, and application functionality through Cloudflare.
- Send requested account emails through Google.
- Deliver Owner notifications through ntfy.
- Provide class and progress features to the teachers and Owners authorized to access the relevant class or administration functions.
- Comply with applicable law or respond to valid legal requests.
- Protect the service, its users, and the operator from fraud, abuse, or security threats.

Ta-Te does not give teachers access to unrelated students' accounts or to classes they do not manage.

## 7. Retention

Ta-Te retains account and learning records while an account remains active and as reasonably necessary to operate the service, maintain security, resolve disputes, and meet legal obligations.

Some specific technical periods in the current implementation are:
- Sign-in sessions are created with an expiry of up to 30 days.
- Email-verification links are valid for 24 hours.
- Password-recovery links are valid for 30 minutes.
- Live team-game names and scores are designed to be deleted after six hours of inactivity.

Expired or used email challenges are invalid for authentication. The exact cleanup schedule for expired challenge records, security records, application logs, backups, and deleted account data must be confirmed before publication.

**Account deletion:** The current application does not appear to provide a self-service account-deletion control. Before publication, the operator must establish and test a process for receiving, verifying, and completing account-deletion requests. Until that process is implemented, use [INSERT PRIVACY CONTACT EMAIL] to ask about access, correction, or deletion of account information.

## 8. Security

Ta-Te uses safeguards intended to protect information, including salted password hashing, hashed session tokens, secure session cookies, request-origin checks, and rate limiting for repeated failed sign-in attempts. Access to education and Owner information is role-limited in the application.

No online service can guarantee absolute security. Users should choose a unique password, keep account credentials private, and tell the operator if they suspect unauthorized account access.

## 9. Children and student accounts

Ta-Te includes learning and classroom features that may be used by students. The operator must set and publish an age-appropriate account and parental/guardian consent approach before public launch. Where applicable law requires parent or guardian consent, the service must obtain it before collecting or using a child's personal information.

Students should not include sensitive personal information in usernames, class descriptions, application messages, or team-game display names.

## 10. Your choices and privacy requests

Depending on where you live, you may have rights to request access to, correction of, or deletion of personal information, or to object to or restrict certain processing.

To make a request, contact [INSERT PRIVACY CONTACT EMAIL]. The operator may need to verify that the request relates to your account before acting on it. Some information may need to be retained where the law permits or requires it.

You can decline microphone permission and can choose not to provide an optional email address. Some account, recovery, classroom, or practice features may not work without the information or permissions they require.

## 11. International processing

Cloudflare, Google, and ntfy may process information in countries other than the country where you live. The operator must confirm the relevant provider arrangements and any safeguards required by applicable law before publication.

## 12. Changes to this policy

This policy may be updated when Ta-Te's features, providers, or data practices change. The operator will update the revision date and provide notice of material changes where required by law.

## 13. Contact

For privacy questions or requests:

**Privacy contact:** [INSERT MONITORED CONTACT EMAIL]  
**Operator:** [INSERT LEGAL NAME OR ORGANIZATION]  
**Postal address, if legally required:** [INSERT REQUIRED ADDRESS]

---

## Publication blockers — do not remove until resolved

- [ ] Insert the operator's legal identity and a monitored privacy contact.
- [ ] Confirm the final canonical website, privacy-policy, and terms URLs.
- [ ] Decide the minimum age and parent/guardian consent approach with an appropriate adult/legal reviewer.
- [ ] Implement and test an account-deletion and data-request process.
- [ ] Confirm Cloudflare, Google, and ntfy provider terms, processing locations, and retention.
- [ ] Confirm the actual retention/cleanup schedule for expired email challenges, logs, backups, and account data.
- [ ] Re-audit microphone and team-game data flows against the deployed code.
- [ ] Have the completed policy reviewed for the jurisdictions where Ta-Te will be offered.
