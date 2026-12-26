# Deployment

**This computer.** `Skillexp.cmd`, or `npm run build` and `npm start`. After changing the code, run `npm run build` again.

**A phone in the same Wi-Fi.** Set `HOST=0.0.0.0` in `.env` and open `http://<computer's IP>:4870` on the phone. The computer must be on. The phone keeps its own data; use a backup file or an account to combine the two.

## The public site

`npm run build:hosted` writes plain static files into `dist-hosted/`. AI works there with the visitor's own key, which stays in their browser. Accounts and friends work once Supabase is set up ([HESAP-KURULUMU.md](HESAP-KURULUMU.md)). Until then those pages say so.

**GitHub Pages (now).** https://omerttech.github.io/skillexp/. `npm run publish:site` builds and uploads; it needs the GitHub CLI signed in to the account that owns the repository. The repository holds only the built app, not the source.

**Netlify (the new public address).** It builds from the private GitHub repository `OmerTTech/skillexp-app` with the settings in `netlify.toml`. Every push to `main` publishes, after the type check. Setup, once:

1. In Netlify: **Add new project > Import an existing project > GitHub**, allow only `skillexp-app`, name the project, deploy. The build settings are read from the file.
2. Add `VITE_SUPABASE_URL` and `VITE_SUPABASE_KEY` under **Project configuration > Environment variables** when accounts are set up, then deploy again. Add only these two, and leave **Contains secret values** off: both are public by design. Do not import the whole `.env`. The site has no server, so AI keys do nothing there, and Netlify's secret scan stops the build when an ordinary setting marked as secret (a model name, `PORT`) also appears in the code ("Secrets scanning found secrets in build").

Never add the AI keys there. The public site does not use them.

| | GitHub Pages | Netlify free | Vercel Hobby |
|---|---|---|---|
| Address | shared by all project pages of the account | own | own |
| Security headers | none, the policy is inside the page | `dist-hosted/_headers` is used | needs a `vercel.json` |
| Limit | generous for a static site | 300 credits a month: a production deploy costs 15, a GB of traffic 20. At the limit the site pauses, nothing is charged | personal, non-commercial use only |

The shared address matters because browsers keep data per address: another project page of the same GitHub account could read what Skillexp saved, the AI key included.

**Changing the address does not move saved maps.** Browsers keep them per address. Save a backup at the old address and load it at the new one, or use an account.

## A server with your own AI key

`createApi` in `server/api.ts` takes a standard `Request` and returns a `Response`, so it fits serverless functions (set `HOST` to the public host name). Add a limit per user first; otherwise strangers will use up your quota.
