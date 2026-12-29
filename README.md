# Empire & Kin

**NYC mob life** — street-level 3D open-world crime slice, migrated from the imported Godot 4 / Zig repository (`5mil/empire-and-kin`) into a playable browser app (React + Vite + TypeScript + Three.js).

## Controls

| Key | Action |
|-----|--------|
| WASD / Arrows | Move / Drive |
| Drag mouse | Look around |
| Shift | Sprint / Handbrake drift (in car) |
| E | Interact / Enter or exit sedan / Start job / Travel gate |
| Esc | Toggle Empire panel (`1` Collect · `2` Bribe · `3` Upgrade · `4` Loan/Repay · `5` Payday) |
| F5 / F9 | Save / Load (`localStorage`) |

## What Was Ported

- Hell's Kitchen street grid (10th / 9th / 8th Ave, W 45th–48th St) with footprint buildings, procedural brick/window textures, streetlamps, crosswalks, parked cars, props, safehouse, and district travel gates
- Street-level third-person player & drivable 1930s sedan with arcade drift physics
- All 40 street interact spots, 3 timed jobs (Bootlegging, Protection, Smuggling), and day/night cycle
- Avenue traffic cars, sidewalk pedestrians, cop pursuit units with red/blue light bars, and rival enforcers
- Empire management panel (rackets, crew, loans, bribes, payday), live minimap, and local save/load

## What Was Left Out

- Native Godot 4 scene/editor pipeline, archived Zig prototype sources, and native Android NDK wrapper (cannot run inside the browser runtime)
- External CC0 / `.glb` asset generation scripts (replaced with procedural PBR textures and composite 3D models)
