# Player One

A personal productivity RPG built as an installable PWA. Your daily objectives charge the sides of a polygon, and when every side is lit you level up. It also has a 5-wins / 5-mistakes journal, monthly reviews you can export, XP ranks, streaks, a skill tree, achievements and weekly quests.

Everything is stored locally in IndexedDB. There's no backend, no account and no tracking.

**Live:** https://kishor-kanna.github.io/level-up/

## Stack
React 19, TypeScript, Vite, Tailwind CSS v4, Framer Motion, Dexie (IndexedDB), Recharts, vite-plugin-pwa (Workbox). Sound effects are synthesised with the Web Audio API, so there are no audio files and they work offline.

## Architecture

```
src/
  lib/
    types.ts        data model
    db.ts           Dexie schema + every write (each in a transaction)
    engine.ts       pure progression engine: replays day records → levels, XP, streaks, stats
    review.ts       monthly review stats + .txt/.md export
    achievements.ts achievement definitions
    sound.ts        Web Audio SFX
    dates.ts        logical-date helpers (day rolls over at 4am by default)
  hooks/game.tsx    live-queries IndexedDB, runs the engine, exposes one GameState
  components/       Polygon, Heatmap, Charts, Effects (level-up/achievements), QuestCard, ui
  pages/            Dashboard, CheckIn, Journal, Progression, Review, Settings
```

### Data model (IndexedDB)
| Table | Key | Contents |
|---|---|---|
| `days` | `date` (YYYY-MM-DD) | completed objective ids, optional hours, 5 wins, 5 mistakes, mood, energy |
| `objectives` | `id` | name, attribute, daily/weekly target, hour tracking, `createdOn`, `archivedOn` |
| `settings` | `'main'` | player name, sound, day start hour, **versioned polygon config history**, celebrated level count |
| `achievements` | `id` | unlock time (permanent once unlocked) |
| `quests` | `weekStart` | the week's quest (stored so it doesn't change when objectives change) |
| `meta` | `key` | first-use date, review flag |

### Key decision: progression is derived, not stored
Levels, XP, streaks and stats are never saved incrementally. Every time data changes, `engine.ts` replays all day records in date order. That gives the guarantees the spec asked for:
- **Editing a past day** recalculates every level, XP point and stat.
- **A level can't be awarded twice.** It's a pure function of the records. The level-up animation fires only while `levels.length > celebratedLevels`.
- **History never disappears.** Day records are never deleted when a level starts, and removed objectives are archived rather than deleted.
- **Missed days** add nothing and take nothing away.

### Polygon mechanics ("charge bars")
- 5 or 6 sides, and each side is bound to one objective (configurable).
- Each side needs **N completions** (default 3, adjustable 1–7). Each segment of a side lights up as it charges.
- Completing an objective whose side is already full **banks carry-over** for the next level, capped at N−1 so a new level can never be completed instantly.
- When every side is lit at the end of a day, that level completes, **at most once per day**.
- Changing the polygon config creates a **new version effective from today**. Past levels are unaffected, sides that keep their objective keep their charge, and new sides start at 0.

### Other defaults chosen
- **Day rollover at 4am**, so a 1am check-in counts for the previous day (configurable).
- **Daily %** = done ÷ (daily objectives + weekly objectives done that day). Weekly-target objectives only count when completed. Days with no check-in count as 0% in weekly/monthly consistency.
- **Streak (strict)** = consecutive days with ≥1 objective done. Today stays "open" until it ends. Your best streak and history are kept.
- **XP** (separate from levels): +10 per objective, +25 perfect day, +5 per logged hour (max 8h per objective), +10 journal, +5 mood/energy rating, streak bonus +2 per day of streak (max +20) plus milestones at 7/30/100/365 days, +100 per level, +75 per weekly quest. Rank N→N+1 needs 100 + 50·(N−1) XP.
- **Skill tree**: each objective feeds one attribute (Fitness, Intellect, Career, Finance, Discipline). Nodes unlock at 1, 5, 10, 25, 50, 100, 200, 365 and 500 completions.
- **Weekly quest**: picked deterministically per week. You can swap it once.

## Party (multi-user)
Friends join a private party with a code (e.g. `WOLF-4821`) or an invite link, and see each other on a leaderboard sorted by level, streak or XP.

- **Backend:** Supabase on the free tier, with anonymous sign-in. The schema and access rules are in `supabase/setup.sql`.
- **Privacy:** the only data uploaded is a public summary: name, level, levels completed, per-side polygon charge (**no objective names**), current and best streak, last active date, and rank/XP. Check-ins, objectives, journal, mood and hours never leave the device.
- **Access rules:** you can read your own row and rows in your party, and write only your own row. Party codes are only readable by their members.
- Sync is automatic, about 1.5 s after your progress changes, with live updates through Supabase Realtime. The last-known party is cached for offline use.
- A friend's streak shows as 0 if their last activity was more than a day ago, even if they haven't opened the app to update it.
- To configure, set `VITE_SUPABASE_URL` and `VITE_SUPABASE_KEY` at build time.

## Soundtrack
An 8-bit loop in A minor is sequenced live with Web Audio: triangle bass, square arpeggio and lead, and noise drums. It starts on your first tap (browsers block autoplay) and pauses when the app is in the background. It has its own toggle and volume, separate from the sound effects.

## Develop
```bash
npm install
npm run dev        # http://localhost:5173/level-up/
npx vitest run     # engine + export tests
npm run build      # outputs dist/ (deployed to the gh-pages branch)
```

## Install on iPhone
Open the live link in **Safari**, tap Share, then **Add to Home Screen**. The installed app keeps its own storage, separate from Safari, so do your check-ins there. Use **Settings → Download backup** regularly.
