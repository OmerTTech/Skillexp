# Database

## Today: IndexedDB

One key-value store named `atlarea` (the project's first name, kept so that saved maps stay readable): a record per map, a record per map's progress, one for events and one for chests. Settings are in localStorage. The backup file contains maps, progress, events and chests, and is validated before anything changes. Loading it combines both sides (`src/store/merge.ts`): the further progress wins, differing notes are both kept, skills missing on one side are added, and a skill done on both devices pays XP once. As a result, a map deleted or a skill reopened on one device comes back if the other device still has it.

## With an account: Supabase

Off until `VITE_SUPABASE_URL` and `VITE_SUPABASE_KEY` are set. Setup: [HESAP-KURULUMU.md](HESAP-KURULUMU.md).

| Table | Content | Who can reach it |
|---|---|---|
| saves | one row per map, progress, event list and so on, encoded as in IndexedDB | only its owner (row level security) |
| profiles | user name and the card friends see | only through functions |
| friendships | requests and accepted friends | only through functions |
| gifts | maps sent to a friend, until answered | only through functions |
| together | maps a person learns together with friends: finished skills and the map itself | only through functions, only between friends who both share the map |
| bests | the best practice answer of a person to a task of such a map | same |
| verdicts | which of two answers with the same score is better, and why | same |

`src/sync/sync.ts` compares three states per record (this device, the cloud, the last common one). What changed on one side is taken over; what changed on both is combined by `src/store/merge.ts`.

The friends tables grant nothing directly. Functions such as `friends_page`, `ask_friend` and `open_gift` check who is asking. Only `see_profile` answers visitors without an account, and only for profiles their owner has opened to everyone.

`tests/database.test.ts` and `tests/friends-database.test.ts` run the real migrations in Postgres (PGlite) and try to read, change and take over other people's data.

`docs/schema-normalized.sql` is an older design with one table per concept. It is not used.
