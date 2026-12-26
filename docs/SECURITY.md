# Security and privacy

- AI keys are read from `.env` by the local server. The status endpoint returns provider names only, and logs contain status codes, not prompts or keys. `.env` is ignored by git.
- The server listens on `127.0.0.1`. The AI endpoint refuses other websites (Origin check) and foreign host names (DNS rebinding), limits body size and request rate.
- With `HOST=0.0.0.0` everyone in your network can open the app and use your AI quota. There is no sign-in. Do not expose this server to the internet with keys in it.
- The published site is static and contains no secret keys. Maps stay in the visitor's browser unless they sign in; then they are also saved in their own rows in Supabase.
- An AI key added on the published site is stored in that browser and sent only to its provider. It never goes into a backup or the account.
- Friends see a card: name, bio, links, streak, map names with percentages, skills, badges. Notes, evidence and goals are never part of it. Profile links must be `http(s)`.
- A map link holds the whole map in the part after `#`, which browsers do not send to the server.
- Content security policy: scripts only from the app itself, no inline scripts, no `eval`.
- Documents are read inside the browser. The file is never uploaded; its text is sent to the AI provider only after the consent box is ticked. The text is not stored after the map is made.
- What you type (subject, goal, known skills, a practice answer you choose to check) is sent to the provider when you use an AI button. Free plans may use inputs to improve their models; read the provider's terms before sending anything personal.
- Evidence links must start with `http://` or `https://`.
- Data in the browser is not encrypted. Anyone using the same Windows account and browser can read it.
