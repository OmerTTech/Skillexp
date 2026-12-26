# Progress and learning path

`src/domain/progress.ts`, `path.ts`, `game.ts`

## Progress

- Without branches: 0, 25, 50 or 75 percent by your own choice; 100 only when completed.
- With branches: the weighted average of the branches. Essential counts 3, recommended 1, optional 0.
- Completing a parent never completes its branches, and the reverse is also true.
- A level opens when the essential and recommended skills of the level before reach 70 percent. You can also open it by hand.
- A prerequisite counts as met at 100 percent, or at 80 percent if it has branches.
- Review is suggested 7, 21, 60 and 180 days after completion or the last review. Progress never drops because of it.

Progress, self-assessment and strength of evidence are three separate values. The app never merges them into one score.

## Path

`buildPath` orders skills by prerequisites, then level, then position. A section is one branch: its skills, optional practice stops, and a chest at the end. Any skill can be the start of its own path.

## XP

| Action | XP |
|---|---|
| Complete a skill | 10 + 4 per average hour, at most 60 |
| Complete a skill that has branches | 20 |
| Practice / review / evidence / chest | 15 / 8 / 10 / 25 |
| "I already know this" | 2 |

Player level n starts at 30 · n · (n − 1) XP. Undoing or reopening takes the XP back, so repeating the same skill earns nothing extra. There are no streaks.

## Target date

A map can have an exam or target date. `towards` divides the remaining estimate by the weeks left and shows the hours needed per week. Missing the date has no effect on progress or XP.

## Not built

Roadmap versions with comparison, calendar export, plans that span several maps.
