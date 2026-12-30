# Changelog

## 0.7.0 — First public playable web release (2026-12-30)

### Packaging & polish
- Aligned all version numbers to **0.7.0**
- Complete public README with controls, stack, and roadmap
- Added MIT LICENSE
- Added CHANGELOG
- Updated metadata.json and package.json description / homepage
- Vite config: basic manual chunking for Three.js / React / physics to reduce main-bundle pressure

### Game systems (already present, now declared as the 0.7 baseline)
- Hell’s Kitchen open-world vertical slice
- Player locomotion + enter/exit 1930s sedan with vehicle physics
- Jobs, empire management panel, heat/wanted, cops & rivals
- Day/night, weather, wetness, volumetric sky, spatial audio
- Minimap, tachometer, weapon wheel, garage, character casting
- LocalStorage save/load (F5/F9)
- Touch control detection

### Known limitations (honest)
- Still largely procedural / composite geometry (mesh city & skinned characters are the next fidelity step)
- Main JS bundle is large; further code-splitting and asset streaming are ongoing
- Combat and some AI remain arcade-level
- Map is a focused Hell’s Kitchen slice, not a full city

## Earlier history

- **0.5.x – 0.6.0-alpha**: Web port of the Godot 4 / Zig prototypes, systems integration, vehicle physics, crowd, streaming scaffolding, PBR wetness, etc.
- Pre-web: Zig prototypes and Godot 4 experiments in `5mil/empire-and-kin`
