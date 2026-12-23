# OSRS Ironman Companion

A lightweight Old School RuneScape Ironman progression companion built with authentic [`osrs.design`](https://osrs.design/) stone/bevel tokens and zero runtime dependencies.

Instead of forcing a single hyper-efficient spreadsheet or a flat wall of 170+ quests, it pairs the live [OSRS Wiki Optimal Ironman Quest Guide](https://oldschool.runescape.wiki/w/Optimal_quest_guide/Ironman) with practical minigame stop points, boss combat readiness checks, and recurring Ironman upkeep habits.

## Features

- **Live OSRS Wiki sync**: Fetches and parses `Optimal_quest_guide/Ironman` directly from the OSRS Wiki MediaWiki API (`origin=*`), including quest order, skill-training breakpoints, Quest Cape skill caps, and Ironman routing notes.
- **On-demand Wiki extracts**: Clicking any quest, minigame, or boss opens a detail drawer that fetches the latest live OSRS Wiki summary and last-edited date.
- **Live account sync**: Pulls skill levels, completed/in-progress quests, and achievement diaries from the public **RuneProfile API** (`api.runeprofile.com`), skill levels and boss KCs from **Wise Old Man**, and falls back to official Jagex Ironman Hiscores via the local proxy.
- **Readiness engine**: Computes what quests, minigames, and bosses are ready now, within reach, or blocked based on your current stats and completed quests.
- **Local-first**: Saves progress in `localStorage` with one-click JSON backup export.

## Running locally

Requires Node.js 18+ (no `npm install` needed):

```bash
npm start
```

Then open `http://localhost:4173`.

## Project structure

```text
├── index.html                  # App shell
├── styles.css                  # osrs.design stone/bevel tokens & responsive layout
├── server.mjs                  # Static server + /api/hiscores CORS proxy
└── src/
    ├── app.js                  # Views, OSRS combat formula, readiness engine, state
    ├── services/
    │   └── osrsApi.js          # Live OSRS Wiki, RuneProfile, Wise Old Man & Hiscores fetchers
    └── data/
        ├── progression.js      # Phases 1-5, minigames, bosses, and upkeep loops
        └── fallback-wiki.js    # Offline snapshot parsed from OSRS Wiki rev. 15438830
```

## License and attribution

Old School RuneScape is a registered trademark of Jagex Ltd. Wiki data is fetched live from the [Old School RuneScape Wiki](https://oldschool.runescape.wiki/) (CC BY-NC-SA 3.0). UI palette and bevel tokens are inspired by [osrs.design](https://osrs.design/).
