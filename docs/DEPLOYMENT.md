# Deployment

**This computer.** `Skillexp.cmd`, or `npm run build` and `npm start`. After changing the code, run `npm run build` again.

**A phone in the same Wi-Fi.** Set `HOST=0.0.0.0` in `.env` and open `http://<computer's IP>:4870` on the phone. The computer must be on. The phone keeps its own data; use a backup file or an account to combine the two.

## The public site

`npm run build:hosted` writes plain static files into `dist-hosted/`. On Netlify the site's own AI keys answer everyone who has an account (`netlify/functions/ai.mts`, counted by `ai_take` in the database). On a host without functions, such as GitHub Pages, AI works with the visitor's own key, which stays in their browser. Accounts and friends work once Supabase is set up ([HESAP-KURULUMU.md](HESAP-KURULUMU.md)). Until then those pages say so.

**GitHub Pages (old address, no AI of its own).** https://omerttech.github.io/skillexp/. `npm run publish:site` builds and uploads; it needs the GitHub CLI signed in to the account that owns the repository. The repository holds only the built app, not the source.

**Netlify (the public address).** https://skillexp.netlify.app/. Every deploy costs 15 of the 300 free credits a month, so put `[skip netlify]` in the message of a commit that changes only documents. It builds from the private GitHub repository `OmerTTech/skillexp-app` with the settings in `netlify.toml`. Every push to `main` publishes, after the type check. Setup, once:

1. In Netlify: **Add new project > Import an existing project > GitHub**, allow only `skillexp-app`, name the project, deploy. The build settings are read from the file.
2. Under **Project configuration > Environment variables** add `VITE_SUPABASE_URL`, `VITE_SUPABASE_KEY` and `VITE_TURNSTILE_KEY` with **Contains secret values** off (they are public by design), and `GEMINI_API_KEY_1`… and `GROQ_API_KEY` with it on. Add nothing else from `.env`: values such as model names also stand in the code, and as secrets they make Netlify stop the build. Then deploy again.

Never add the AI keys there. The public site does not use them.

| | GitHub Pages | Netlify free | Vercel Hobby |
|---|---|---|---|
| Address | shared by all project pages of the account | own | own |
| Security headers | none, the policy is inside the page | `dist-hosted/_headers` is used | needs a `vercel.json` |
| Limit | generous for a static site | 300 credits a month: a production deploy costs 15, a GB of traffic 20. At the limit the site pauses, nothing is charged | personal, non-commercial use only |

The shared address matters because browsers keep data per address: another project page of the same GitHub account could read what Skillexp saved, the AI key included.

**Changing the address does not move saved maps.** Browsers keep them per address. Save a backup at the old address and load it at the new one, or use an account.

## A server with your own AI key

`createApi` in `server/api.ts` takes a standard `Request` and returns a `Response`, so it fits other serverless hosts too. Always pass `dailyGate` there; without it strangers would use up the keys.
