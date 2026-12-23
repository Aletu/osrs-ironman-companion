# OSRS Ironman Companion

A lightweight Old School RuneScape Ironman progression companion built with authentic [`osrs.design`](https://osrs.design/) stone/bevel tokens and zero runtime dependencies.

Instead of forcing a single hyper-efficient spreadsheet or a flat wall of 170+ quests, it pairs the live [OSRS Wiki Optimal Ironman Quest Guide](https://oldschool.runescape.wiki/w/Optimal_quest_guide/Ironman) with practical minigame stop points, boss combat readiness checks, and recurring Ironman upkeep habits.

## Features

- **Live OSRS Wiki sync**: Fetches and parses `Optimal_quest_guide/Ironman` directly from the OSRS Wiki MediaWiki API (`origin=*`), preserving structured paragraphs, bullet lists, and nested sub-bullets for Ironman routing notes alongside Quest Cape skill caps and skill-training breakpoints.
- **On-demand Wiki extracts**: Clicking any quest, minigame, or boss opens a detail drawer that fetches the latest live OSRS Wiki summary and last-edited date.
- **Live account sync (RuneProfile + Wise Old Man)**:
  - Pulls **skill levels**, **completed & in-progress quests**, and **achievement diaries** from the public **[RuneProfile API](https://api.runeprofile.com/v1/docs)** (`api.runeprofile.com`).
  - Pulls **Hiscores levels** and **boss kill counts** from **Wise Old Man**, with fallback to official Jagex Ironman Hiscores via the local proxy.
  - Keeps `Partially complete:` steps visible with an `In progress` badge while started (auto-completing when the full quest finishes or when checked off manually), and tags untracked unlocks/miniquests (such as Stronghold of Security and Natural history quiz) for one-tap manual completion.
  - Includes a one-click **Mark all up to #N complete** button in quest drawers for fast catch-up.
- **Readiness engine**: Computes what quests, minigames, and bosses are ready now, within reach, or blocked based on your current stats and completed quests.
- **Responsive & local-first**: Mobile-friendly layout with zero horizontal overflow, clean direct numeric skill inputs, and `localStorage` persistence with JSON backup export.

## Syncing quests and diaries

To automatically sync completed quests and achievement diaries with your RSN:

1. Install the free **[RuneProfile](https://runeprofile.com/)** plugin from the RuneLite Plugin Hub.
2. Log in to Old School RuneScape once so RuneProfile uploads your account data.
3. Open **Skills and sync**, enter your RSN, and click **Sync live stats**.

*(Note: A few non-quest unlocks and miniquests such as **Stronghold of Security**, **Natural history quiz**, and **Knight Waves Training Grounds** are not exposed by RuneProfile's quest list and are labeled `Manual check` so you can check them off once.)*

## Running locally

Requires Node.js 18+ (no `npm install` needed):

```bash
npm start
```

Then open `http://localhost:4173`.

## Project structure

```text
├── index.html                  # App shell
├── styles.css                  # osrs.design stone/bevel tokens & responsive mobile/desktop layout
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

Old School RuneScape is a registered trademark of Jagex Ltd. Wiki data is fetched live from the [Old School RuneScape Wiki](https://oldschool.runescape.wiki/) (CC BY-NC-SA 3.0) and [Optimal quest guide/Ironman](https://oldschool.runescape.wiki/w/Optimal_quest_guide/Ironman). Account quest/diary data uses the public [RuneProfile API](https://api.runeprofile.com/v1/docs) and [Wise Old Man API](https://docs.wiseoldman.net/). UI palette and bevel tokens are inspired by [osrs.design](https://osrs.design/).
