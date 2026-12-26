# Contributing

1. Rules go in `src/domain`, with a test. They must not import React or the browser.
2. No visible text in components: add the key to `src/i18n/tr.ts`; the type check then asks for `az` and `en`.
3. Colours come from the variables in `src/styles.css`, and must work in both themes. Never show a state by colour alone.
4. Any animation must respect `motionOff()` or the reduced-motion rules in the stylesheet.
5. Run `npm test`, `npm run typecheck`, and `npm run build && npm run e2e` before opening a pull request.

A new ready-made map: copy the format of `src/data/library.ts`. The tests check it for circles, unknown prerequisites and overlap.
