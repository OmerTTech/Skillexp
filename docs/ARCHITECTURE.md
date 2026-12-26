# Architecture

```
src/domain   rules only: tree, progress, path, XP, layout, outline parser. No React, no browser.
src/data     the five ready-made maps, in three languages
src/store    state (zustand), IndexedDB, backup file
src/i18n     tr, az, en. tr.ts defines the keys; a missing key in another language fails the type check
src/lib      address handling, sounds, document reading, calls to the local AI endpoint
src/ui       screens
server       the AI endpoint, and a small file server for the built app
supabase     database for accounts, sync and friends; src/sync talks to it
```

The domain layer never imports from the layers above it, which is why it can be tested without a browser and reused by a server later.

## Data flow

An action in `store.ts` changes state at once, then writes to IndexedDB after a short pause and when the tab is hidden. Other open tabs are told through a BroadcastChannel. XP is a list of events that only grows; undo adds the opposite event.

Status, percentages, unlocked levels and next steps are never stored. `evaluate(map, progress)` derives them, so they cannot disagree with the data.

## The map canvas

`MapCanvas.tsx` draws SVG. `layout.ts` gives every skill a position and a scale; anything deeper than two rings looks for free space around its parent and shrinks until it fits, measured with the size that is drawn (`REACH`). When the second ring would hold more than 64 skills, each branch gathers its own around it instead. A branch is only drawn when it is large enough on screen to read, which is what makes branches multiply while zooming. Measured on a 6,111-skill map: opens in about 0.2 s, 60 frames per second while zooming and dragging, at most about 110 skills drawn at once.

## Decisions that differ from the original plan

| Plan | Built | Why |
|---|---|---|
| React Flow | own SVG canvas | It has one zoom scale for all nodes; branches inside branches need a scale per depth |
| Framer Motion | CSS and Web Animations | Few animations, smaller download |
| React Router | small hash router | Seven pages; also works on static hosting without rewrite rules |
| TanStack Query | not used | No server data except AI answers, which are saved in the map |
| Supabase from the start | local first | Decided by the project owner; opens instantly and works offline |
