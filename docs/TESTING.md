# Testing

```
npm test             # rules, server, storage, languages, database
npm run typecheck
npm run build && npm run e2e
```

The browser tests need Chromium once: `npx playwright install chromium`. They use the built app and a stand-in AI service, so no key or internet is needed.

| Area | Checked |
|---|---|
| Rules | progress, levels, prerequisites, paths, XP, outline parser; no overlap at any depth with any skill as the centre, in all patterns and all ready-made maps |
| Server | switching provider, invalid answers, limits, foreign origins, no key in answers |
| Storage | restart, undo, repeated completion, broken backups, combining two devices |
| Languages | same keys and placeholders in all three |
| Database | isolation between users, in real Postgres |
| Friends | in real Postgres: nobody reads a profile before accepting, only the receiver opens a sent map; in the browser with two people: request, streak, profile, sending a map |
| Browser | double-click, completion, undo, reload, PDF and DOCX, consent, path, practice, chest, keyboard, starting without the server, every page on a phone in three languages |

The browser tests run in Chromium (desktop and Android size), Firefox, and WebKit at iPhone size. The two extra engines need `npx playwright install firefox webkit` once.

Not covered: real Gemini or Groq answers, a physical phone, screen readers used by a person.
