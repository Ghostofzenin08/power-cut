# Power Cut

A first-person browser survival horror game built with **Three.js**, **TypeScript**, and **Vite**.

> **Core Rule:** Threats freeze when lit and hunt in darkness. Balance your facility's shared power budget—room lights, powered doors, security terminal, and generator fuel—to restore the breakers and escape before dawn.

## Features
- **Deterministic 60 Hz Simulation**: Fixed-timestep physics, AI, lighting, and power math decoupled from interpolated rendering.
- **Lighting & Power Budget**: Per-room light switches, flashlight with battery drain and low-battery flicker, priority load-shedding (`terminal -> light -> door`), brownouts, surges, and total blackouts.
- **4 Distinct Entities**:
  - **Stalker**: Hunts through dark corridors; freezes in light and retreats if illuminated continuously.
  - **Lurker**: Ambushes from dark corners at high speed; revealed and frozen by light.
  - **Mimic**: Disguised as a facility crate; advances only when neither observed in FOV nor lit.
  - **Light-eater**: Feeds on active room lights to drain generator fuel; lure with your flashlight or block with closed doors.
- **4-Night Progression**: Escalating fuse/keycard objectives, seeded item and entity placement, and an interactive Night 1 tutorial.
- **Spatial Audio & Accessibility**: Procedural Web Audio HRTF 3D cues, dynamic tension drone, toggleable Vignette/Grain/Chromatic Aberration, subtitles, reduced-motion mode, and photosensitivity-safe flicker reduction.
- **PWA & Versioned Saves**: Nightly checkpoints stored in `localStorage` plus offline-ready Web App Manifest and Service Worker.

## Controls
- `WASD` / Arrow keys: Move
- `Shift`: Sprint | `C` / `Ctrl`: Crouch
- `Mouse`: Look (Pointer Lock)
- `E`: Interact (Doors, Light Switches, Terminal, Pickups, Breaker, Generator, Exit)
- `F`: Toggle Flashlight
- `M`: Mute/Unmute Audio | `Esc`: Pause Menu
- `F3`: Debug Overlay | `F4`: Lit/Unlit Zone Debug | `F6`: Test Power Event | `F7`: Toggle PostFX

## Development Scripts
```bash
npm install
npm run dev        # Start Vite dev server
npm run typecheck  # Strict TypeScript check
npm run lint       # ESLint check
npm test           # Run Vitest suite
npm run build      # Production build to dist/
```

## Documentation
- [Architecture](docs/ARCHITECTURE.md)
- [Entity Bestiary](docs/ENTITIES.md)
- [Assets & Licenses](docs/ASSETS.md)
- [Deployment Guide](docs/DEPLOYMENT.md)
- [Changelog](docs/CHANGELOG.md)
