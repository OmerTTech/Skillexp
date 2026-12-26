# Taxonomy engine

`src/domain/tree.ts`, `outline.ts`, `src/data`

- A map is a tree: each skill has exactly one parent. Prerequisites are separate links and may cross branches.
- Depth is unlimited. A skill marked `leaf` should not be divided further; this stops growth from producing filler.
- `graft` is the only way new skills enter a map (AI, document, library or by hand). It drops duplicates, unknown prerequisites and links that would create a circle, and reports how many were skipped.
- Duplicate check: names are compared without case, accents, punctuation and spacing. `<main>` and "main" stay different on purpose.
- `parseOutline` turns numbered headings, "Week 3" or "Mövzu 2" lines, bullets and indentation into a tree without AI. It ignores page numbers and similar noise. Text without such structure gives no result, and the app says so.
- Ready-made maps (frontend, Python and AI, English, guitar, drawing) are plain text files in three languages. The HTML branch lists individual elements.
