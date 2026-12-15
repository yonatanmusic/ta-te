# Teacher account permissions

Ta-Te accounts remain ordinary player accounts. Teacher access is an additional permission stored in `teacher_roles`; it is not a separate account type and is never granted during public registration.

Only the site owner should grant or revoke this permission. Until an owner-only administration screen exists, use the D1 database console after verifying the intended account.

Grant teacher access to an existing username:

```sql
INSERT OR IGNORE INTO teacher_roles (player_id)
SELECT id FROM players WHERE username = 'the_exact_username';
```

Revoke teacher access:

```sql
DELETE FROM teacher_roles
WHERE player_id = (SELECT id FROM players WHERE username = 'the_exact_username');
```

Teacher access does not prevent the account from participating in the game. Multiplayer hosting is independent of teacher permissions, so ordinary students and teachers can both host or join games.

Teacher-student links are stored by immutable player IDs, not usernames. A username change therefore does not break an approved link. A teacher's username request or invitation code only creates a pending request; the student must approve it before any progress is visible. Students can revoke approved links themselves.
