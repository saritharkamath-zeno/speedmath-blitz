# SpeedMath Blitz — Digistudy Production

A fast-paced, 100% client-side **speed mathematics** browser arcade game by **Digistudy Production**, built for **Class 6–10** students. Lock on and vaporize incoming cyber-drones and multi-phase bosses by solving rapid mental arithmetic before they breach your mainframe.

## Features

- **10-Sector Progressive Campaign** with **Starting Tiers** (**Cadet:** Class 6–7, **Specialist:** Class 8, **Ace:** Class 9–10):
  - **Sectors 1–4:** Fast `+`, `−`, multiplication tables (`2–12`), exact whole-number division (no decimals), and mixed 4-operation waves.
  - **Sectors 5–6:** Negative integers across `+`, `−`, `×`, and `÷`.
  - **Sectors 7–10:** 2-step **BODMAS** expressions (`a × b ± c`, `a ÷ b + c`, `(a ± b) × c`) and full mastery gauntlet.
- **Speed Mathematics Telemetry:** Live **Problems/Min (PPM) Speedometer** in the HUD, **BLITZ +50** lightning bonuses for sub-2-second solves, and post-run **Speed Ranks (`S+`, `S`, `A`, `B`, `C`)**.
- **Hybrid Controls + Smart Auto-Fire:** Type directly on desktop keyboards or tap the responsive on-screen touch keypad (`0–9`, `±`, `⌫`, `CLR`, `FIRE`).
- **4 Enemy Archetypes & Sector Bosses:** Scouts, fast Interceptors, 2-hit Armored Carriers, Splitters (burst into 2 mini-drones), and multi-shield Bosses.
- **3 Chargeable Power-Ups:** `EMP Blast (Q)`, `Chrono Slow (W)`, and `Core Shield (E)`.
- **Upgrade Hangar & Endless Overdrive:** Earn Data Shards to upgrade your turret between sectors and chase high scores in Endless mode.
- **Math Mastery Profile:** Local progress saving (`localStorage`) with per-operation accuracy and speed stats across `+`, `−`, `×`, `÷`, Negatives, and BODMAS.
- **Zero External Assets:** Pure HTML5 Canvas + procedural Web Audio API sound effects — runs 100% offline.

## Controls

| Action | Desktop Keyboard | Mobile / Touch |
| :--- | :--- | :--- |
| Type answer | `0`–`9` (Auto-Fires on match) | On-screen Keypad |
| Negative sign | `-` | `±` key |
| Delete / Clear | `Backspace` / `Delete` | `⌫` / `CLR` |
| Force fire | `Enter` or `Space` | `FIRE ↵` |
| Power-Ups | `Q` (EMP) · `W` (Slow) · `E` (Shield) | HUD Power-Up buttons |
| Pause | `Esc` | `II` button |

## Project Structure

```text
speedmath-blitz/
├── index.html               # App shell, HUD, touch keypad, menus
├── src/
│   ├── main.ts              # Entrypoint
│   ├── types.ts             # Shared TypeScript interfaces
│   ├── math/
│   │   └── generator.ts     # Progressive 10-sector math & BODMAS generator
│   ├── game/
│   │   ├── engine.ts        # 60fps simulation, PPM/BLITZ speed engine, bosses
│   │   ├── renderer.ts      # High-DPI HTML5 Canvas renderer
│   │   ├── audio.ts         # Procedural Web Audio synthesizer
│   │   ├── sectors.ts       # 10-sector configs & starting tiers
│   │   ├── upgrades.ts      # Data Shard economy & turret upgrades
│   │   └── storage.ts       # localStorage persistence & mastery stats
│   ├── ui/
│   │   └── app.ts           # Screen controller & input bindings
│   └── styles/
│       └── main.css         # Responsive tactical CSS design system
└── tests/
    ├── math.test.ts         # 1,500-problem math accuracy & BODMAS tests
    └── engine.test.ts       # Combat, speed-math, power-up & upgrade tests
```

## Run Locally

```bash
npm install
npm run dev
```

## Run Tests & Build

```bash
# Run automated unit tests (Vitest)
npm test

# Standard production build (outputs to dist/)
npm run build

# Standalone single-file offline HTML build (outputs to dist-single/index.html)
npm run build:singlefile
```

## Hosting for Free on GitHub Pages

1. Push this repository (`speedmath-blitz`) to GitHub.
2. Run `npm run build:singlefile` (or configure a GitHub Actions workflow to run `npm run build`).
3. In your GitHub repo, go to **Settings → Pages** and publish from your built `dist/` folder (or upload `dist-single/index.html` as `index.html` on a `gh-pages` branch).

---
*Built by **Digistudy Production**.*
