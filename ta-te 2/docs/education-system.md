# Education system rollout

## Permission model
- Every account is a player by default.
- A player applies for teacher permission through Account. Only owner accounts can see the application queue or receive its pending count.
- Teacher permission is granted only by an owner. The application state is never exposed to teachers or other students.
- A teacher sees only classes where they have an active class-teacher membership. Student rosters and pending class join requests are scoped to that class.
- A student sees only their own active/pending class memberships and assignments for classes they have joined.
- Multiple teachers are supported by the class_teachers relation. The initial UI/API creates the class creator as its first teacher; adding co-teacher invitation acceptance is a follow-up before production.

## Owner bootstrap
After applying migration 0003, grant the owner's existing account using the exact username:
```sql
INSERT OR IGNORE INTO owner_roles (player_id)
SELECT id FROM players WHERE username = 'YOUR_OWNER_USERNAME';
```
Do this once in production and preview databases. Do not expose owner-role creation through public registration or a public API.

## Class join flow
1. Teacher creates a class and receives a one-time display of an 8-character join code.
2. Teacher shares the code privately with intended students.
3. Student enters the code in their Education page and submits a join request.
4. The request appears only in that class's teacher dashboard. The student sees only their own pending status; they do not see teacher notification counts.
5. Teacher approves or declines. A student can have only one pending/active membership per class. Requests are limited to five per rolling day; a declined class request has a 24-hour cooldown.

## Teacher application anti-spam
- One pending application per account (database partial unique index).
- At most three applications per account in 30 days.
- Seven-day cooldown after rejection.
- Only owner dashboard has pending application count and queue.

## Assignments
Assignments store an explicit rhythm pattern as CELLS IDs from the app's rhythm engine, plus meter, level, bars, BPM, and a success target. Server validates all pattern IDs and total ticks before saving.
Assignment completion analytics are not yet wired to the practice recorder. The database includes a progress table as a foundation; do not show completion claims until practice attempts are actually recorded.
