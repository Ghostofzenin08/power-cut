# Power Cut — Architecture

## Overview
**Power Cut** is a first-person browser survival horror game built with Three.js, TypeScript (strict), and Vite.
The simulation is strictly decoupled from rendering:
- **Fixed-timestep simulation** (`FixedTimestepStepper` at 60 Hz) updates player movement, power math, light states, and entity AI deterministically.
- **Interpolated rendering** (`SceneManager` + `GameLoop`) interpolates between previous and current simulation states using `alpha` for smooth 60+ FPS visuals.

## Directory Structure
- `/src/core`: Game loop (`gameLoop.ts`), seeded PRNG (`prng.ts`), unified input (`input.ts`), Three.js scene/renderer lifecycle (`sceneManager.ts`).
- `/src/world`: Modular level geometry, procedural test room (`testRoom.ts`), collision, and navigation grid (Phase 1+).
- `/src/lighting`: Per-room switches, flashlight cone, and deterministic light-state queries (Phase 2+).
- `/src/power`: Shared power budget, generator fuel, priority shedding, and blackouts (Phase 3+).
- `/src/entities`: Stalker, Lurker, Mimic, and Light-eater entity definitions (Phase 4–5+).
- `/src/ai`: Freeze-in-light detection, state machines, and dark-pathfinding (Phase 4+).
- `/src/ui`: Debug overlay (`debugOverlay.ts`), HUD, menus, and accessibility settings.
- `/src/audio`: Spatial Web Audio and dynamic tension music (Phase 7+).
- `/src/save`: Versioned save/load and per-night checkpoints (Phase 9+).
- `/tests`: Pure logic unit tests run via Vitest.
- `/docs`: Architecture, changelog, and asset license manifest.

## Performance & Lighting Budget
- Target: 60 FPS on mid-range laptops.
- Shadow-casting dynamic lights are strictly capped.
- Pixel ratio is capped at `2` (`Math.min(window.devicePixelRatio, 2)`).
- Simulation logic is pure TypeScript with zero DOM/WebGL coupling so all core rules can be unit-tested in Node.
