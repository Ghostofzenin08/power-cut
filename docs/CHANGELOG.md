# Changelog

## [1.4.0] - Replayability, Grading & Lore
- Added deterministic `S/A/B/C` shift evaluation (`src/save/shiftStats.ts`) tracking completion time, fuel remaining, freezes triggered, and blackouts, persisted as `bestGrades` in `src/save/saveManager.ts`.
- Added 4 environmental **Incident Memos** (`src/world/loreLogs.ts`) rendered as glowing clipboards in `src/world/levelBuilder.ts` and readable via `[E]`.
- Added **Custom Shift (Seed & Night)** menu (`src/ui/menuSystem.ts`) for replaying any Night 1–4 with shareable seeds.
- Added unit tests in `tests/v1_4.test.ts`.

## [1.3.0] - Core Hook & Deeper Game Mechanics
- Added live 4-camera **CCTV Surveillance & IR Floodlight** system (`src/world/cctvSystem.ts`, `src/ui/cctvOverlay.ts`) on the Security Terminal (`280 W`), letting players remotely freeze entities in monitored rooms while leaving their physical body unattended.
- Added **Wall Charging Dock** (`180 W`) in the Security Office and 2 seeded **Spare Battery Cells** (`+35%` charge) in `src/world/levelData.ts` & `src/world/levelBuilder.ts`.
- Added sprint **Stamina & Exhaustion** mechanics to `PlayerController` (`src/entities/playerController.ts`).
- Added `[Q]` secondary interact key (`altInteractPressed`) to toggle Security Terminal power directly (`src/core/input.ts`).
- Added unit tests in `tests/v1_3.test.ts`.

## [1.2.0] - Graphics, Lighting & Atmospheric Polish
- Added Sobel normal-map generation (`src/world/normalMapMath.ts`) and paired normal/roughness maps, diegetic CRT screen texture, and volumetric beam gradient (`src/world/proceduralTextures.ts`).
- Added volumetric fake-godray flashlight beam cone (`AdditiveBlending`) and anti-blowout spotlight tuning (`src/main.ts`).
- Added emergency doorway header strips (visible in blackouts), keycard reader pads with red/green status LEDs, and ceiling vent grates (`src/world/levelBuilder.ts`).
- Upgraded `StalkerVisual` (`src/entities/stalkerMesh.ts`) and `LurkerVisual` (`src/entities/entityVisuals.ts`) with articulated limb walk/skitter cycles and cold-blue freeze glow.
- Added unit tests in `tests/v1_2.test.ts`.

## [1.1.0] - PostFX Performance, HUD & Onboarding Polish
- Replaced `EffectComposer` with a custom `HalfFloatType` `WebGLRenderTarget` + fullscreen composite shader (`src/core/postProcessing.ts`) and cached light/scene render stats in `src/core/sceneManager.ts` so `F3` displays accurate draw calls/triangles and holds 60 FPS with PostFX enabled.
- Fixed `.tutorial-banner` / `.power-hud` overlap, widened `.objectives-hud` (`288px`) with clean line formatting (`formatObjectiveLines`), hid gameplay HUDs during menus, and styled Settings controls in dark-slate/amber (`src/style.css`, `src/ui/menuSystem.ts`).
- Added `[P]` / `Escape` pause toggle, mouse-drag look fallback when pointer lock is unavailable (`src/core/input.ts`), a 5-second shift-start fuel grace timer (`src/power/shiftGrace.ts`), and Security Desk Lamp + starting flashlight ON in `src/main.ts` and `src/world/levelBuilder.ts`.
- Added unit tests in `tests/v1_1.test.ts`.

## [1.0.0] - Phase 9: Save, Optimization, and Release
- Added versioned save/load checkpoints (`src/save/saveManager.ts`) with safe migration and `Continue Shift (Night X)` on the Main Menu.
- Configured Vite `manualChunks` (`three-vendor` split) and relative `base: './'` in `vite.config.ts`.
- Added PWA support (`public/manifest.webmanifest`, `public/sw.js`, `public/icon.svg`, `index.html`).
- Added `README.md`, `docs/DEPLOYMENT.md`, `.github/workflows/deploy.yml`, and unit tests in `tests/save.test.ts`.

## [0.0.9] - Phase 8: UI, Tutorial, and Accessibility
- Added `GameSettings` (`src/ui/settings.ts`) with Graphics Quality, Mouse Sensitivity, Master Volume, Subtitles, Reduced Motion, and Flicker Reduction (photosensitivity-safe smooth dimming in `src/lighting/flashlight.ts`).
- Added `MenuSystem` (`src/ui/menuSystem.ts`) with Main Menu, Pause Menu (auto-opens on pointer-lock release), Settings & Accessibility screen, Death/Retry screen with entity-specific survival hints, and Night Victory screen.
- Added Night 1 onboarding `TutorialManager` (`src/ui/tutorialManager.ts`) and `SubtitlesOverlay` (`src/ui/subtitles.ts`).
- Added unit tests in `tests/uiSettings.test.ts`.

## [0.0.8] - Phase 7: Audio and Atmosphere
- Added procedural Web Audio API spatial sound engine (`src/audio/audioEngine.ts`) with HRTF `PannerNode` 3D positioning for Stalker/Lurker/Mimic/Light-eater movement, freeze static-cut tells, generator hum, footsteps, breathing, and interaction SFX.
- Added dynamic tension drone music and pure spatial math helpers (`src/audio/spatialMath.ts`).
- Added toggleable single-pass post-processing pipeline (`src/core/postProcessing.ts`: vignette, film grain, chromatic aberration; toggle with `F7`, mute audio with `M`).
- Added unit tests in `tests/audio.test.ts`.

## [0.0.7] - Phase 6: Objectives and Level Design
- Added Night 1–4 progression (`src/world/objectives.ts`) with escalating fuse counts, keycards, power budgets, and entity rosters.
- Expanded facility layout (`src/world/levelData.ts`) with the **Research Lab** wing, **Exit Airlock**, loopable lab tables, keycard-locked doors, and `SeededRandom` item/entity placement with soft-lock prevention.
- Added visual meshes for **Power Fuses**, **Keycards**, **Main Breaker Panel**, and **Exit Airlock** (`src/world/levelBuilder.ts`).
- Added `ObjectivesHud` (`src/ui/objectivesHud.ts`) and Night Victory / Next Night (`[Enter]`) progression in `src/main.ts`.
- Added unit tests in `tests/objectives.test.ts`.

## [0.0.6] - Phase 5: Additional Entities & Asset Polish
- Implemented **Lurker** (`src/entities/lurker.ts`), **Mimic** (`src/entities/mimic.ts`), and **Light-eater** (`src/entities/lightEater.ts`) with distinct counterplay and `isEntityObserved` FOV+LOS detection (`src/ai/freezeDetection.ts`).
- Added `drainFuel` to `PowerGrid` (`src/power/powerGrid.ts`) for Light-eater power siphoning.
- Added procedural Canvas2D textures (`src/world/proceduralTextures.ts`) for industrial floors, paneled walls, and riveted crates.
- Upgraded facility props (door handles, generator exhaust/beacon, terminal keyboard) and created procedural visuals for Lurker, Mimic, and Light-eater (`src/entities/entityVisuals.ts`).
- Added `docs/ENTITIES.md`, updated `docs/ASSETS.md`, and added unit tests in `tests/entities.test.ts`.

## [0.0.5] - Phase 4: Entity AI Core
- Added deterministic A* pathfinding over `NavGrid` (`src/ai/pathfinding.ts`) with lit-cell cost penalties so entities route through darkness when possible.
- Added multi-point illumination detection (`src/ai/freezeDetection.ts`) checking feet, chest, and head against `LightStateManager`.
- Implemented the **Stalker** entity (`src/entities/stalker.ts`) with `idle`, `hunt`, `frozen`, and `retreat` states, freeze-in-light behavior, and player catch detection.
- Added procedural Stalker visual (`src/entities/stalkerMesh.ts`) with a visible frozen stutter tell and eye-color/intensity shift.
- Wired Stalker into `src/main.ts` with a `CAUGHT IN THE DARK` overlay and `[R]` retry reset.
- Added unit tests in `tests/ai.test.ts`.

## [0.0.4] - Phase 3: Power System
- Added pure `PowerGrid` simulation (`src/power/powerGrid.ts`) with generator fuel burn, consumer registration, deterministic priority load-shedding (`terminal -> light -> door`), brownout/surge events, and total blackout behavior.
- Integrated `PowerGrid` into `LevelState` and `levelBuilder.ts` with powered room lights, powered doors, an interactive Security Terminal, and an interactive Emergency Generator (`[E]` to refuel).
- Added top-right `PowerHud` (`src/ui/powerHud.ts`) showing Generator Fuel, Power Load (W), Flashlight Battery, and Brownout/Surge/Blackout alerts.
- Added `F6` test hotkey to cycle Brownout, Surge, and Blackout states alongside natural seeded events.
- Added unit tests in `tests/power.test.ts`.

## [0.0.3] - Phase 2: Lighting System
- Added deterministic `Flashlight` simulation (`src/lighting/flashlight.ts`) with battery drain, low-battery flicker, and 0% shutoff.
- Added `LightStateManager` (`src/lighting/lightStateManager.ts`) evaluating room light zones and flashlight cones with AABB line-of-sight occlusion.
- Added per-room wall light switches (`LightSwitchDef`) and synced `PointLight` + emissive fixture/LED visuals in `src/world/levelBuilder.ts`.
- Added player `SpotLight` flashlight (`[F]` toggle) and darker horror fog ambience (`FogExp2` + low `HemisphereLight`), keeping shadow-casting lights capped at 2.
- Added single-draw-call `InstancedMesh` lit/unlit debug visualizer (`src/lighting/lightDebugView.ts`, toggled with `F4`).
- Added unit tests in `tests/lighting.test.ts`.

## [0.0.2] - Phase 1: Player and Environment
- Added pure AABB collision resolution (`resolveHorizontalCollision`, `canOccupyHeight`, `raycastColliders`) in `src/world/collision.ts`.
- Added 2D `NavGrid` (`src/world/navGrid.ts`) baked from level colliders and dynamically updated on door toggles.
- Implemented `PlayerController` (`src/entities/playerController.ts`) with sliding collision, crouch clearance checking, optional head bob, and interpolated poses.
- Built modular multi-room test facility (`src/world/levelData.ts`, `src/world/levelBuilder.ts`) with Security Office, Main Corridor, Storage Room (with crouch-under duct), Generator Bay, and 3 hinged interactive doors.
- Added center crosshair and `[E]` interaction prompt (`src/ui/interactPrompt.ts`).
- Added unit tests in `tests/collision.test.ts`, `tests/navGrid.test.ts`, and `tests/playerController.test.ts`.

## [0.0.1] - Phase 0: Foundation
- Initialized TypeScript (strict), Vite, Three.js, ESLint, Prettier, and Vitest.
- Implemented `FixedTimestepStepper` (60 Hz) and `GameLoop` with `alpha` interpolation.
- Implemented `SeededRandom` (Mulberry32 + FNV-1a string hashing and stream forking).
- Implemented `InputManager` supporting Keyboard/Mouse (Pointer Lock), Gamepad, and basic Touch controls.
- Implemented `SceneManager` with `WebGLRenderer`, shadow map support, resize handling, and render/light stats.
- Added procedural Phase 0 test room (`src/world/testRoom.ts`) and `F3` debug overlay (`src/ui/debugOverlay.ts`).
- Added unit tests for PRNG, fixed-timestep loop, and input math.
