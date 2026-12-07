import * as THREE from 'three';
import './style.css';
import { GameLoop } from './core/gameLoop';
import { InputManager, type InputSnapshot } from './core/input';
import { SceneManager } from './core/sceneManager';
import { PlayerController } from './entities/playerController';
import { DebugOverlay } from './ui/debugOverlay';
import { InteractPrompt } from './ui/interactPrompt';
import { buildLevelScene } from './world/levelBuilder';
import { createPhase1TestLevel, toggleDoor, type LevelState } from './world/levelData';

function lerp(a: number, b: number, t: number): number {
  return a + (b - a) * t;
}

function findCurrentRoomName(level: LevelState, x: number, z: number): string {
  for (const room of level.rooms) {
    if (x >= room.minX && x <= room.maxX && z >= room.minZ && z <= room.maxZ) {
      return room.name;
    }
  }
  return 'Corridor / Threshold';
}

function bootstrap(): void {
  const container = document.getElementById('app');
  if (!container) {
    throw new Error('Missing #app mount element');
  }

  const sceneManager = new SceneManager(container);
  const inputManager = new InputManager(sceneManager.domElement);
  const debugOverlay = new DebugOverlay();
  const interactPrompt = new InteractPrompt();

  const level = createPhase1TestLevel();
  const builtLevel = buildLevelScene(level);
  sceneManager.scene.add(builtLevel.group);

  const player = new PlayerController(level.spawn, { headBobEnabled: true });

  const lockBanner = document.createElement('button');
  lockBanner.type = 'button';
  lockBanner.className = 'lock-banner';
  lockBanner.textContent = 'Click to lock mouse (WASD move, C crouch, E interact, F3 debug)';
  lockBanner.addEventListener('click', () => {
    inputManager.requestPointerLock();
  });
  sceneManager.domElement.addEventListener('click', () => {
    inputManager.requestPointerLock();
  });
  document.body.appendChild(lockBanner);

  inputManager.onPointerLockChange((locked) => {
    lockBanner.style.display = locked ? 'none' : 'block';
  });

  const raycaster = new THREE.Raycaster();
  raycaster.far = 2.6;
  const rayOrigin = new THREE.Vector3();
  const rayDir = new THREE.Vector3();

  let latestInput: InputSnapshot = inputManager.consumeSnapshot(0);
  let smoothedFps = 60;
  let smoothedFrameMs = 16.67;

  const getTargetedDoorId = (): { doorId: string; label: string; isOpen: boolean } | null => {
    const eye = player.getEyePosition();
    const dir = player.getLookDirection();
    rayOrigin.set(eye.x, eye.y, eye.z);
    rayDir.set(dir.x, dir.y, dir.z).normalize();
    raycaster.set(rayOrigin, rayDir);

    const hits = raycaster.intersectObjects(builtLevel.interactableMeshes, false);
    const first = hits[0];
    if (!first) return null;

    const data = first.object.userData as {
      interactableType?: string;
      doorId?: string;
      label?: string;
    };
    if (data.interactableType !== 'door' || !data.doorId) return null;
    const door = level.doors.find((d) => d.id === data.doorId);
    if (!door) return null;
    return { doorId: door.id, label: door.label, isOpen: door.isOpen };
  };

  const gameLoop = new GameLoop({
    onFixedUpdate: (dt: number) => {
      latestInput = inputManager.consumeSnapshot(dt);
      if (latestInput.debugTogglePressed) {
        debugOverlay.toggle();
      }

      player.update(dt, latestInput, level.colliders);

      const targeted = getTargetedDoorId();
      if (targeted) {
        const action = targeted.isOpen ? 'Close' : 'Open';
        interactPrompt.setPrompt(`[E] ${action} ${targeted.label}`);
        if (latestInput.interactPressed) {
          toggleDoor(level, targeted.doorId);
        }
      } else {
        interactPrompt.setPrompt(null);
      }

      builtLevel.update(dt);
    },
    onRender: (alpha: number, frameDt: number) => {
      const pose = player.getInterpolatedPose(alpha);
      sceneManager.camera.position.set(pose.x, pose.y, pose.z);
      sceneManager.camera.rotation.y = pose.yaw;
      sceneManager.camera.rotation.x = pose.pitch;

      sceneManager.render();

      const instFrameMs = Math.max(0.1, frameDt * 1000);
      const instFps = 1000 / instFrameMs;
      smoothedFps = lerp(smoothedFps, instFps, 0.1);
      smoothedFrameMs = lerp(smoothedFrameMs, instFrameMs, 0.1);

      const feet = player.getFeetPosition();
      debugOverlay.update({
        fps: smoothedFps,
        frameMs: smoothedFrameMs,
        simTicks: gameLoop.ticks,
        renderStats: sceneManager.getRenderStats(),
        input: latestInput,
        playerPos: feet,
        crouching: player.crouching,
        roomName: findCurrentRoomName(level, feet.x, feet.z),
      });
    },
  });

  gameLoop.start();
}

bootstrap();
