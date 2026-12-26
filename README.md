# Skillexp

Turn any subject into a skill map you can explore, and learn it at your own pace.

Name a subject or upload your course file. Skillexp draws a map whose branches unfold as you zoom in, shows what to do next, and records what you have learned. It sends you out to study by yourself; it does not teach lessons inside the app.

> **Türkçe:** Windows'ta `Skillexp.cmd` dosyasına çift tıkla. İlk açılışta kurulum yapar, sonra uygulama `http://localhost:4870` adresinde açılır. Ayrıntılı anlatım: [docs/LEARNING-GUIDE.md](docs/LEARNING-GUIDE.md)

**Try it:** https://omerttech.github.io/skillexp/ (works on a phone, can be added to the home screen; AI with your own free key)

## Start

Needs Node.js 24 or newer.

```
npm install
npm run build
npm start          # http://localhost:4870
```

For development: `npm run dev` (http://localhost:5173).

Always use the same address. The browser keeps separate data for `localhost:4870`, `127.0.0.1:4870` and `localhost:5173`.

## AI is optional

Without a key you can use the five ready-made maps, PDF/DOCX/TXT topic lists, pasted topics and skills you add by hand. You can also copy a ready prompt into any chat assistant and paste its answer back. To have Skillexp do that itself, copy `.env.example` to `.env`, fill in one free key, restart, and check it with `npm run ai:check`:

| Provider | Where to get a key |
|---|---|
| Google Gemini | https://aistudio.google.com/apikey |
| Groq | https://console.groq.com/keys |
| Anything that speaks the OpenAI format (Ollama, FreeLLMAPI, ...) | set `OPENAI_COMPAT_URL`, `OPENAI_COMPAT_MODEL`, and a key if needed |

Fill in more than one and Skillexp moves to the next when one reaches its limit. Keys stay in the local server and never reach the browser.

## What works

- Skill maps of any depth, five patterns, double-click (or Enter) to bring a skill to the centre, branches that multiply as you zoom
- Levels that open one after another: Basics to Expert, A1 to C2, or your own names
- Learning path with optional practice and chests
- XP, crowns, badges, player levels. No streaks, no lives, no penalties
- Progress charts, recent activity, a weekly-hours plan with an optional exam date, and evidence counted separately from progress
- Azerbaijani, Turkish and English; dark and light; keyboard and phone
- Undo, offline start after the first visit, and a backup file that combines the progress of two devices

## What is not built yet

- **Accounts and cloud sync.** The database schema is written and tested ([docs/DATABASE.md](docs/DATABASE.md)), but the app does not talk to it. Data lives in one browser; carry it to another device with a backup file.
- CV and LinkedIn import, job-market data, journal, roadmap version history, public profile pages
- Reading scanned PDFs (no text recognition)
- The AI connection was tested with a stand-in service, not yet with real Gemini or Groq keys

## Documentation

[Architecture](docs/ARCHITECTURE.md) · [Taxonomy engine](docs/TAXONOMY-ENGINE.md) · [Roadmap engine](docs/ROADMAP-ENGINE.md) · [AI](docs/AI-ARCHITECTURE.md) · [Database](docs/DATABASE.md) · [Security](docs/SECURITY.md) · [Testing](docs/TESTING.md) · [Deployment](docs/DEPLOYMENT.md) · [Contributing](CONTRIBUTING.md)

This project was built with AI assistance (Claude). Product decisions are the author's.
