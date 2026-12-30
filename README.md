# Empire & Kin

**Street-level 3D Prohibition NYC mob open-world crime slice.**

Build your empire in Hell’s Kitchen. Walk the streets, drive a 1930s sedan, run jobs, manage rackets, dodge cops and rivals, and expand your crew — all in the browser.

**Version:** `0.7.0` — first clean public playable web release.

## Native path (PC + Android)

The **production native track** is Godot 4 in the sibling repo:

**https://github.com/5mil/empire-and-kin** → folder `godot/` (version `0.3.0-godot`)

- Windows / Linux / Android export presets
- Same balance numbers, districts, interact catalog, and camera contract
- Open `godot/` in Godot 4.3+ and press F5

This Emp repository remains the **browser-first playable slice**. Systems that stabilize here get ported into the Godot project for native builds.

See `empire-and-kin/godot/docs/NATIVE_ROADMAP.md` for the native milestones.

---

Play locally:

```bash
git clone https://github.com/5mil/Emp.git
cd Emp
npm install
npm run dev
```

Then open http://localhost:3000

```bash
npm run build   # production build → dist/
npm run preview # serve the production build
```

## Controls

| Input | Action |
|-------|--------|
| **WASD** / Arrow keys | Move / Drive |
| Mouse drag | Look around |
| **Shift** | Sprint (on foot) / Handbrake drift (in car) |
| **E** | Interact / Enter-exit vehicle / Start job / Travel gate |
| **Esc** | Toggle Empire management panel |
| **1–5** (while panel open) | Collect · Bribe · Upgrade · Loan/Repay · Payday |
| **F5** / **F9** | Save / Load (localStorage) |
| **F3** | Debug overlay |
| Mouse buttons + weapon wheel | Shooting / weapon select (when armed) |

Touch devices get virtual controls automatically.

## What’s in 0.7.0

- Hell’s Kitchen street grid (10th / 9th / 8th Ave, W 45th–48th St)
- Procedural PBR materials, wet asphalt, day/night cycle, volumetric sky, weather
- Third-person player + drivable 1930s sedan with arcade + fixed-step vehicle physics
- 40+ street interact points, 3 timed jobs (Bootlegging, Protection, Smuggling)
- Avenue traffic, sidewalk pedestrians, cop pursuit units, rival enforcers
- Empire management: rackets, crew, loans, bribes, payday, heat & wanted system
- Live minimap, tachometer, weapon wheel, garage, character casting
- Destructible props, spatial audio, sector streaming scaffolding
- Local save/load

## Tech stack

- **React 18 + Vite 6 + TypeScript**
- **Three.js** (rendering, post-processing, bloom)
- **cannon-es** (physics)
- Tailwind CSS 4
- Procedural + CC0 asset pipeline (TRELLIS-ready)

## Roadmap (high level)

See `docs/REAL_GAME_ROADMAP.md` for the visual + driving fidelity plan.

1. **0.7.x** — polish, mobile controls, performance, code-splitting
2. **0.8** — mesh city pieces, skinned characters, real car kits (CC0 + TRELLIS)
3. **0.9** — raycast vehicle weight/feel, denser traffic, more districts
4. **1.0** — full vertical slice + packaging for PC (Godot native path) and Android

The original Godot 4 / Zig prototypes live in the related repo `5mil/empire-and-kin`. This repository is the active browser-first playable build.

## Development notes

```bash
npm run lint          # TypeScript check
npm run ingest:all    # fetch / process CC0 vehicle & character assets (when available)
```

Asset policy: **CC0 / public-domain only**. No scraped or copyrighted game assets. See `docs/ART_SOURCES.md` and `assets/CREDITS.md`.

## License

MIT — see [LICENSE](LICENSE).

---

*NYC mob life. Build the empire. Stay alive.*
