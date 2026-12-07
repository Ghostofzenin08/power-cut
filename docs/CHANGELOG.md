# Changelog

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
