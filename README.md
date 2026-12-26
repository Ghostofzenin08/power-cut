# POWER CUT

**A first-person browser survival horror game built with Three.js, TypeScript, and Vite — engineered with zero external asset downloads.**

![Three.js](https://img.shields.io/badge/Three.js-r170-000000?logo=threedotjs)
![TypeScript](https://img.shields.io/badge/TypeScript-Strict-3178C6?logo=typescript&logoColor=white)
![Vite](https://img.shields.io/badge/Vite-6-646CFF?logo=vite&logoColor=white)
![PWA](https://img.shields.io/badge/PWA-Offline%20Ready-4ade80)
![Tests](https://img.shields.io/badge/Vitest-76%20Passing-6E9F18?logo=vitest&logoColor=white)

> **Core Rule:** Threats freeze in light, hunt in darkness, and track loud noises. Manage Sub-Level 04's shared power grid—room lights, armored bulkhead doors, CCTV terminal, and generator fuel—to restore the breakers and escape before dawn.

---

## Visual & Technical Highlights

Power Cut runs entirely on **self-contained procedural shaders, 512×512 PBR textures, instanced geometry, and Web Audio synthesis** (~76 kB gzipped app bundle, instant cold load, offline PWA support):

- **Real-Time Wet Floor Planar Reflections**: Half-resolution roughness-masked floor reflections mirror crimson flares, overhead fixtures, bulkhead emergency strips, glowing Stalker eyes, and fluorescent UV wall graffiti upside-down inside wet corridor concrete and oiled generator bay puddles.
- **Zero-Dependency HDR Rendering Pipeline**:
  - Procedural dark-industrial **PMREM Image-Based Lighting (IBL)** dynamically scaled to facility power state.
  - Native `DepthTexture` **Half-Res Depth-Spiral SSAO** with depth-aware bilateral blur for grounded contact shadows.
  - **Dual-Kawase Selective HDR Bloom** + ACES Filmic tone mapping + luminance-weighted Kodak film grain.
  - Optical **tactical flashlight gobo cookie** (`SpotLight.map`), dynamic nearest-room shadow pooling, and a **Fresnel-feathered volumetric scattering cone**.
  - Native GPU **CRT barrel distortion, scanlines, and VHS interference** when viewing security cameras.
- **5-Biome Procedural PBR Facility**: Seamlessly tileable 2D FBM noise generates distinct albedo, Sobel normal, and roughness maps across all five wings (*Security Office*, *Main Corridor*, *Storage Room*, *Generator Bay*, and *Research Lab*), framed by instanced structural pilasters, overhead conduits, armored bulkhead doorframes, a wired-glass **Security Observation Window**, server racks with blinking telemetry LEDs, spinning generator flywheel, and bio-containment pods.
- **Live 3D Cinematic Main Menu**: Opens with a real-time tracking shot inside the dusty Security Office looking out through the observation glass into the flickering Main Corridor—complete with a live 10 Hz CRT desk monitor and a periodic Stalker cameo.
- **Spatial Web Audio v2**: Procedural stereo metallic-corridor `ConvolverNode` reverb, **raycast acoustic occlusion** (muffling entity footsteps and steel door bangs through closed bulkheads), HRTF 3D panning, 120 Hz fluorescent ballast hum, tension-synced heartbeat, and layered horror stingers.

---

## Survival Horror Mechanics & Diegetic Immersion

- **Shared Power Grid & Load Shedding**: Every room light (`220W`), closed bulkhead door (`60W`), Security Terminal (`280W`), and Flashlight Charging Dock (`180W`) draws from a finite wattage cap and burns generator fuel. Overloads shed lowest-priority devices first (`terminal → light → door`); hitting `0%` fuel triggers a **Total Blackout**.
- **Gloved First-Person Rig & Tool Actions**: Tactile gloved forearms grip a spring-damped 3D tactical flashlight featuring a **diegetic glowing battery LED ring** (`emerald → amber → red`, `cyan` on strobe, `violet` on UV), plus animated left-hand Flare throws, Keycard swipes, and hold-to-interact actions.
- **3D Wrist Blueprint Tablet (`Tab`)**: Raise a backlit tactical schematic in real time (gameplay never pauses!) displaying live lit/unlit rooms, open/peeked/locked doors, your directional FOV cone, objective markers, pulsing acoustic motion blips, and core telemetry.
- **Seamless 3D CRT Dolly & 4-Camera CCTV**: Smoothly leans into the desk monitor to remotely watch 4 sectors and fire an **IR Floodlight (`F`)** that freezes entities across the facility while warning `[MOTION DETECTED]` when a threat enters view.
- **Silent Door Peeking & Door-Pounding Pressure**: Quick-tap `E` to open/close doors fast (loud acoustic radius), or **hold `E`** to silently crack a bulkhead open to `32%` and shine your beam through the gap. Sealing a Stalker behind a closed door triggers violent steel pounding, hydraulic sparks, fuel drain, and occluded metallic booms.
- **Hold-to-Refuel & Breaker Installation**: Real-time `1.6s` radial hold actions keep you glancing over your shoulder while noisy machinery attracts threats.
- **Tactical Counterplay Tools**:
  - **Emergency Chemical Flares (`G`)**: 3 physics-bouncing red flares per shift casting 12-second crimson safe-light freeze zones—even during total blackouts.
  - **Overclocked Strobe Burst (`Right-Click` / `V`)**: Spends `15%` flashlight battery for an instant blinding surge that forces Stalkers and Lurkers into immediate retreat.
  - **Maintenance Hiding Lockers (`E`)**: Duck inside slatted steel lockers to break line-of-sight and hold `Shift` to silence breathing.
  - **UV Secret Wall Graffiti (`U`)**: Hold UV Inspect (or flash a Strobe Burst) to uncover hidden fluorescent survivor warnings painted across facility walls.
- **2-Brain AI Director**: Cycles deterministically through `buildup → peak → sustain → relief`, modulating pursuit pressure and triggering eerie atmospheric micro-scares (distant pipe groans, puddle drips, vent rattles, fluorescent starter sputters).
- **Found-Footage Bodycam Optics & Real Microphone Mode**: Default wide-angle bodycam lens curvature, low-light CMOS grain, handheld micro-roll, live `AX-04` REC timestamp, and an optional **Real Microphone Mode** (`getUserMedia` RMS/dB VU meter) where gasping or screaming draws Stalkers directly to your room.
- **Contorted Freeze Poses & Darkness Flicker-Snap**: Mottled organic-textured Stalkers lock into 6 distinct contorted statue poses under light and trigger a rapid darkness snap-lunge whenever lights flicker off; Mimics crack their crate lids to expose pale knotted fingers gripping the rim.
- **Rolling 4–8s WebM Death Clips & Evidence Polaroids**: Dual staggered in-browser `MediaRecorder` windows capture video + full horror audio so dying offers a 1-click **Save Last 8s Death Clip (.webm)**, a weathered **Evidence Polaroid PNG** embedding the actual live last frame + peak mic dB, and a 1-click **Copy Challenge Link** button.
- **Physical Horror Foley & Hand-Scrawled UV Graffiti**: Multi-modal steel-plate door pounds, bone-dry freeze snaps, tape-overdriven catch stingers, raw human shift transcripts, and jagged hand-scrawled vector chalk wall warnings (zero keybind text).
- **Zero-HUD Immersion Mode, Shareable Seeds & Report Cards**: Toggle **Zero-HUD Mode** in Settings for pure diegetic survival and share challenge links via URL params (`?night=3&seed=BLACKOUT99`).

---

## Entity Bestiary

| Entity | Introduced | Behavior | Freeze & Counterplay |
| --- | --- | --- | --- |
| **Stalker** | Night 1+ | Hunts through darkness, tracks loud noises, dynamically locks eyes onto you, and violently pounds closed bulkhead doors. | Freezes with frost-blue veins under any light or flare. Hold light `~5.5s` or fire a **Strobe Burst** to force retreat. |
| **Lurker** | Night 2+ | 6-legged biomechanical arachnid clinging inverted to dark ceiling pipes before dropping down to ambush. | Sweep dark ceilings and corners before entering; `3.0s` of light or a **Strobe Burst** forces retreat. |
| **Mimic** | Night 3+ | Indistinguishable from reinforced `SUPPLY-04` crates; hinges open with shadow tendrils only when unlit **and** unobserved. | Keep suspicious crates inside your FOV while backing out, or leave room lights on. |
| **Light-eater** | Night 4 | Floating gyroscopic Tesla siphon arcing jagged lightning into lit ceiling fixtures to rapidly drain generator fuel (`2.4/s`). | Lure away using your narrow flashlight beam or isolate behind closed bulkhead doors. |

---

## Night Progression

| Night | Title | Fuses | Keycards | Grid Cap | Active Threats |
| --- | --- | --- | --- | --- | --- |
| **Night 1** | Grid Failure | 2 | Lab Keycard | 1000 W | Stalker |
| **Night 2** | Dark Corners | 3 | Lab Keycard | 950 W | Stalker, Lurker |
| **Night 3** | False Crates | 3 | Lab + Generator | 900 W | Stalker, Lurker, Mimic |
| **Night 4** | Total Blackout | 4 | Lab + Generator | 850 W | Stalker, Lurker, Mimic, Light-eater |

---

## Controls

| Input | Action |
| --- | --- |
| `WASD` / `Arrows` | Move |
| `Mouse` | Look (Pointer Lock, or click-drag fallback) |
| `Shift` | Sprint *(drains stamina, loud footsteps)* / Hold breath inside Locker |
| `C` / `Ctrl` | Crouch *(silent movement & crawl under Storage duct)* |
| `E` *(Tap)* | Open/Close Doors, Light Switches, Lockers, Pickups, CCTV, Charging Dock, Memos, Exit |
| `E` *(Hold)* | Silent slow door peek (`0.34s`) • Refuel Generator / Install Breaker Fuse (`1.6s`) |
| `Q` | Power OFF Security Terminal (`-280W`) while targeting it |
| `F` | Toggle Flashlight • Toggle CCTV IR Floodlight |
| `Right-Click` / `V` | Overclocked Strobe Burst (`-15%` battery, forces immediate retreat) |
| `G` | Throw Emergency Chemical Flare (12s crimson freeze zone) |
| `Tab` | Raise / Lower 3D Wrist Blueprint Tablet |
| `U` *(Hold)* | UV Inspect Mode (reveals hidden fluorescent wall messages) |
| `1–4` / `A` `D` *(CCTV)* | Switch live security cameras directly |
| `M` / `P` / `Esc` | Mute Audio / Pause Menu, Settings & Field Guide |
| `F3` / `F4` / `F6` / `F7` | Debug Telemetry / Lit-Zone Grid / Test Grid Event / Toggle PostFX |

*Full Gamepad (Xbox/PS standard mapping) and Touch dual-zone controls are also supported out of the box.*

---

## Quick Start & Scripts

```bash
npm install
npm run dev          # Launch local Vite dev server (http://localhost:5173)
npm run typecheck    # Strict TypeScript check
npm run lint         # ESLint across src/ and tests/
npm test             # Run all 23 Vitest suites (70 unit tests)
npm run build        # Typecheck + production bundle to dist/
npm run preview      # Preview production dist/ bundle locally
```

---

## Architecture Overview

Power Cut strictly separates its **deterministic 60 Hz simulation** (zero DOM/WebGL imports — 100% unit-testable in Node) from interpolated Three.js rendering:

```text
src/
├── core/       # 60 Hz FixedTimestepStepper, InputManager, SceneManager, HDR PostFX/SSAO, CameraDolly, CatchSequence, MenuBackdropCamera
├── lighting/   # Flashlight (+Strobe), FlashlightGobo, LightStateManager, FlareSystem, EnvironmentIBL, ShadowPool, WetFloorReflector, VolumetricBeam
├── power/      # PowerGrid (priority load shedding, brownouts, surges, blackouts), ShiftGraceTimer
├── ai/         # A* Dark-Pathfinding, Multi-Point Freeze/FOV Detection, NoiseSystem, 2-Brain AiDirector
├── entities/   # PlayerController, Stalker, Lurker, Mimic, LightEater, Sculpted Visuals, FirstPersonRig, WristTablet
├── world/      # Facility Layout & Doors, Procedural 5-Biome PBR Textures, Noise2D, ArchitecturalKit, LiveCrt, TabletTexture, Particles, UvSecrets, HidingSystem, CCTV
├── audio/      # Spatial Web Audio v2, Convolver Corridor Reverb IR, Raycast Acoustic Occlusion
├── ui/         # MenuSystem, PowerHud (Biometric ECG), ObjectivesHud, CctvOverlay, InteractPrompt (Hold Ring), IncidentCardExport, Settings
└── save/       # Versioned Save/Load Checkpoints & Deterministic S/A/B/C Shift Grading
```

---

## Accessibility & Performance

- **Quality Presets (`LOW` / `MEDIUM` / `HIGH`)**: Automatically scales DPR, shadow map resolution (`1024²` / `512²`), dynamic shadow room cap, wet floor reflection throttle, half-res Depth-SSAO, and HDR bloom.
- **Accessibility Options**: Full **Audio Subtitles**, **Reduced Motion** (disables head-bob, viewmodel sway, camera dolly, catch shake, chromatic aberration), **Flicker Reduction** (photosensitivity-safe smooth dimming replacing strobes/flickers), and **Zero-HUD Immersion Mode**.

---

## Documentation

- [How to Play & Field Guide](docs/HOW_TO_PLAY.md)
- [Architecture](docs/ARCHITECTURE.md)
- [Entity Bestiary](docs/ENTITIES.md)
- [Assets & Licenses](docs/ASSETS.md)
- [Deployment Guide](docs/DEPLOYMENT.md)
- [Changelog](docs/CHANGELOG.md)
