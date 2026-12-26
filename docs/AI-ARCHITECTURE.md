# AI

`server/`, `src/domain/ai-schema.ts`

The browser calls `/api/ai/{map,expand,study,review}` on the local server. The server builds the prompt, asks the models in the order set for that task (`AI_MAP`, `AI_EXPAND`, `AI_STUDY`, `AI_REVIEW`), then every other configured model, and returns the first answer that fits.

| Task | When | Saved |
|---|---|---|
| map | new map from a subject, goal, known skills, levels, documents | in the map |
| expand | a skill without branches is brought to the centre | in the map |
| study | "Get goals and tasks" | in the map |
| translate | a map lacks the language of the site | in the map |
| review | "Check with AI" in practice | no |

- `server/schemas.ts` holds the JSON Schemas sent to Gemini and to the gpt-oss models on Groq. A model that refuses one is asked once more without it.
- A 429 puts that model to rest for as long as the provider says, doubling with each refusal up to an hour. A wrong key rests the provider for five minutes, a missing model for a day. A 5xx is repeated once.
- One model gets 60 seconds, a whole request 110.
- When a model stays silent (32 seconds for a map, 12 to 15 for the rest) the next one is asked beside it, then another every ten seconds. The first good answer is used and the others are stopped.
- Broken or surplus entries are dropped and the good ones kept.
- `npm run ai:check` asks every configured model three real questions and prints time, number of skills and repetitions.
- Answers are checked with Zod, then pass through `graft` like any other input. Text from the model is shown as text and never run as code.
- Document text is marked as material in the prompt, with the instruction not to follow directions inside it. This lowers the risk of prompt injection but cannot rule it out; the worst case is an odd skill name.
- The same question is answered from memory while the server runs. Limit: 15 new questions per minute.
- An expand answer with no skills marks the skill as a leaf.

Model names change often. They are set in `.env` (`GEMINI_MODEL`, `GROQ_MODEL`) as comma-separated lists, so a retired model needs no code change. Free limits depend on the account; check the provider's page.

## Without a key

`src/domain/chat-prompt.ts` writes a prompt for any chat assistant. Its answer is a list whose lines end with `{level; hours}`; `parseOutline` reads it and ignores the text around it. Such a map has levels and hours, but no prerequisites or descriptions.

An AI score for practice is shown as an estimate and does not change progress.
