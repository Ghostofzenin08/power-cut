import * as THREE from 'three';
import './style.css';
import { GameLoop } from './core/gameLoop';
import { InputManager, type InputSnapshot } from './core/input';
import { SeededRandom } from './core/prng';
import { SceneManager } from './core/sceneManager';
import { PlayerController } from './entities/playerController';
import { LightEater } from './entities/lightEater';
import { Lurker } from './entities/lurker';
import { Mimic } from './entities/mimic';
import { LightEaterVisual, LurkerVisual, MimicVisual } from './entities/entityVisuals';
import { Stalker } from './entities/stalker';
import { StalkerVisual } from './entities/stalkerMesh';
import { Flashlight } from './lighting/flashlight';
import { LightDebugView } from './lighting/lightDebugView';
import type { FlashlightBeam } from './lighting/lightStateManager';
import { DebugOverlay } from './ui/debugOverlay';
import { InteractPrompt } from './ui/interactPrompt';
import { PowerHud } from './ui/powerHud';
import { buildLevelScene } from './world/levelBuilder';
import {
  createPhase1TestLevel,
  syncLightingFromPower,
  toggleDoor,
  type LevelState,
} from './world/levelData';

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

type TargetedInteractable =
  | { kind: 'door'; doorId: string; label: string; isOpen: boolean }
  | { kind: 'switch'; roomId: string; label: string; isOn: boolean }
  | { kind: 'terminal'; terminalId: string; label: string; isOn: boolean }
  | { kind: 'generator'; label: string };

function bootstrap(): void {
  const container = document.getElementById('app');
  if (!container) {
    throw new Error('Missing #app mount element');
  }

  const sceneManager = new SceneManager(container);
  const inputManager = new InputManager(sceneManager.domElement);
  const debugOverlay = new DebugOverlay();
  const interactPrompt = new InteractPrompt();
  const powerHud = new PowerHud();

  let level = createPhase1TestLevel();
  let builtLevel = buildLevelScene(level);
  sceneManager.scene.add(builtLevel.group);

  let lightDebugView = new LightDebugView(level.navGrid);
  sceneManager.scene.add(lightDebugView.mesh);

  let player = new PlayerController(level.spawn, { headBobEnabled: true });
  let flashlight = new Flashlight();
  const stalkerSpawn = { x: 10.5, z: -8.2 };
  const stalker = new Stalker(stalkerSpawn);
  const stalkerVisual = new StalkerVisual();
  sceneManager.scene.add(stalkerVisual.group);

  const lurkerSpawn = { x: -12.8, z: -3.2 };
  const lurker = new Lurker(lurkerSpawn);
  const lurkerVisual = new LurkerVisual();
  sceneManager.scene.add(lurkerVisual.group);

  const mimicSpawn = { x: -6.2, z: -7.0 };
  const mimic = new Mimic(mimicSpawn);
  const mimicVisual = new MimicVisual();
  sceneManager.scene.add(mimicVisual.group);

  const lightEaterSpawn = { x: 6.2, z: -7.0 };
  const lightEater = new LightEater(lightEaterSpawn);
  const lightEaterVisual = new LightEaterVisual();
  sceneManager.scene.add(lightEaterVisual.group);

  const eventRng = new SeededRandom('power-cut-events');

  // Caught overlay
  const caughtOverlay = document.createElement('div');
  caughtOverlay.className = 'caught-overlay';
  const caughtTitle = document.createElement('h2');
  caughtTitle.textContent = 'CAUGHT IN THE DARK';
  const caughtSub = document.createElement('p');
  caughtSub.textContent = 'Press [R] to restart';
  caughtOverlay.append(caughtTitle, caughtSub);
  document.body.appendChild(caughtOverlay);

  // Three.js SpotLight for player flashlight (2nd and final shadow-casting light)
  const spotLight = new THREE.SpotLight(
    0xfff4dc,
    0,
    flashlight.range,
    flashlight.halfAngleRad,
    0.45,
    1.6,
  );
  spotLight.castShadow = true;
  spotLight.shadow.mapSize.set(512, 512);
  spotLight.shadow.camera.near = 0.2;
  spotLight.shadow.camera.far = flashlight.range;
  spotLight.shadow.bias = -0.0015;
  sceneManager.scene.add(spotLight);
  sceneManager.scene.add(spotLight.target);

  const lockBanner = document.createElement('button');
  lockBanner.type = 'button';
  lockBanner.className = 'lock-banner';
  lockBanner.textContent =
    'Click to lock mouse (E interact, F flashlight, F4 light debug, F6 power event)';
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
  let nextEventTimer = 35;
  let testEventCycle = 0;
  let simTime = 0;

  const resetRun = (): void => {
    sceneManager.scene.remove(builtLevel.group);
    builtLevel.dispose();
    sceneManager.scene.remove(lightDebugView.mesh);
    lightDebugView.dispose();

    level = createPhase1TestLevel();
    builtLevel = buildLevelScene(level);
    sceneManager.scene.add(builtLevel.group);

    lightDebugView = new LightDebugView(level.navGrid);
    sceneManager.scene.add(lightDebugView.mesh);

    player = new PlayerController(level.spawn, { headBobEnabled: true });
    flashlight = new Flashlight();
    stalker.reset(stalkerSpawn);
    lurker.reset(lurkerSpawn);
    mimic.reset(mimicSpawn);
    lightEater.reset(lightEaterSpawn);
    caughtOverlay.classList.remove('visible');
    nextEventTimer = 35;
  };

  const getTargetedInteractable = (): TargetedInteractable | null => {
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
      roomId?: string;
      terminalId?: string;
      label?: string;
    };

    if (data.interactableType === 'door' && data.doorId) {
      const door = level.doors.find((d) => d.id === data.doorId);
      if (!door) return null;
      return { kind: 'door', doorId: door.id, label: door.label, isOpen: door.isOpen };
    }

    if (data.interactableType === 'switch' && data.roomId) {
      const consumer = level.powerGrid.getConsumer(`light_${data.roomId}`);
      if (!consumer) return null;
      return {
        kind: 'switch',
        roomId: data.roomId,
        label: data.label ?? 'Room Lights',
        isOn: consumer.requestedOn,
      };
    }

    if (data.interactableType === 'terminal' && data.terminalId) {
      const consumer = level.powerGrid.getConsumer(data.terminalId);
      if (!consumer) return null;
      return {
        kind: 'terminal',
        terminalId: data.terminalId,
        label: data.label ?? 'Security Terminal',
        isOn: consumer.requestedOn,
      };
    }

    if (data.interactableType === 'generator') {
      return { kind: 'generator', label: data.label ?? 'Emergency Generator' };
    }

    return null;
  };

  const getCurrentFlashlightBeam = (): FlashlightBeam => ({
    active: flashlight.isOn,
    origin: player.getEyePosition(),
    direction: player.getLookDirection(),
    range: flashlight.range,
    cosHalfAngle: flashlight.cosHalfAngle,
    intensity: flashlight.intensity,
  });

  let latestPower = level.powerGrid.getSnapshot();

  const gameLoop = new GameLoop({
    onFixedUpdate: (dt: number) => {
      latestInput = inputManager.consumeSnapshot(dt);
      if (latestInput.debugTogglePressed) {
        debugOverlay.toggle();
      }
      if (latestInput.lightDebugTogglePressed) {
        lightDebugView.toggle();
      }
      const anyCaught = (): boolean =>
        stalker.getSnapshot().caughtPlayer ||
        lurker.getSnapshot().caughtPlayer ||
        mimic.getSnapshot().caughtPlayer;

      if (latestInput.restartPressed && anyCaught()) {
        resetRun();
        return;
      }

      if (anyCaught()) {
        caughtOverlay.classList.add('visible');
        return;
      }

      if (latestInput.flashlightPressed) {
        flashlight.toggle();
      }
      if (latestInput.powerEventTestPressed) {
        if (testEventCycle === 0) {
          level.powerGrid.triggerEvent('brownout', 8);
        } else if (testEventCycle === 1) {
          level.powerGrid.triggerEvent('surge', 8);
        } else {
          level.powerGrid.update(999);
        }
        testEventCycle = (testEventCycle + 1) % 3;
      }

      nextEventTimer -= dt;
      if (nextEventTimer <= 0) {
        nextEventTimer = eventRng.range(28, 45);
        level.powerGrid.triggerEvent(eventRng.chance(0.5) ? 'brownout' : 'surge', 8);
      }

      simTime += dt;
      player.update(dt, latestInput, level.colliders);
      flashlight.update(dt);

      const targeted = getTargetedInteractable();
      if (targeted) {
        if (targeted.kind === 'door') {
          interactPrompt.setPrompt(`[E] ${targeted.isOpen ? 'Close' : 'Open'} ${targeted.label}`);
          if (latestInput.interactPressed) {
            toggleDoor(level, targeted.doorId);
          }
        } else if (targeted.kind === 'switch') {
          const disabledHint = latestPower.isBlackout ? ' (NO POWER)' : '';
          interactPrompt.setPrompt(
            `[E] Turn ${targeted.isOn ? 'OFF' : 'ON'} ${targeted.label}${disabledHint}`,
          );
          if (latestInput.interactPressed) {
            level.powerGrid.setConsumerRequested(`light_${targeted.roomId}`, !targeted.isOn);
          }
        } else if (targeted.kind === 'terminal') {
          const disabledHint = latestPower.isBlackout ? ' (NO POWER)' : '';
          interactPrompt.setPrompt(
            `[E] Turn ${targeted.isOn ? 'OFF' : 'ON'} ${targeted.label}${disabledHint}`,
          );
          if (latestInput.interactPressed) {
            level.powerGrid.setConsumerRequested(targeted.terminalId, !targeted.isOn);
          }
        } else {
          interactPrompt.setPrompt(`[E] Refuel ${targeted.label} (+30%)`);
          if (latestInput.interactPressed) {
            level.powerGrid.refuel(30);
          }
        }
      } else {
        interactPrompt.setPrompt(null);
      }

      latestPower = level.powerGrid.update(dt);
      syncLightingFromPower(level);

      const beam = getCurrentFlashlightBeam();
      const feet = player.getFeetPosition();
      const eye = player.getEyePosition();
      const lookDir = player.getLookDirection();

      stalker.update(dt, feet, level.navGrid, level.lightState, beam);
      lurker.update(dt, feet, level.navGrid, level.lightState, beam);
      mimic.update(dt, feet, eye, lookDir, level.colliders, level.navGrid, level.lightState, beam);
      lightEater.update(dt, level.navGrid, level.lightState, level.powerGrid, beam);

      builtLevel.update(dt, latestPower.lightDimFactor);
      lightDebugView.update(level.lightState, level.navGrid, beam);
      powerHud.update(latestPower, flashlight.batteryPercent, flashlight.isOn);
    },
    onRender: (alpha: number, frameDt: number) => {
      const pose = player.getInterpolatedPose(alpha);
      sceneManager.camera.position.set(pose.x, pose.y, pose.z);
      sceneManager.camera.rotation.y = pose.yaw;
      sceneManager.camera.rotation.x = pose.pitch;

      const cosPitch = Math.cos(pose.pitch);
      const lookX = -Math.sin(pose.yaw) * cosPitch;
      const lookY = Math.sin(pose.pitch);
      const lookZ = -Math.cos(pose.yaw) * cosPitch;
      spotLight.position.set(pose.x, pose.y - 0.08, pose.z);
      spotLight.target.position.set(pose.x + lookX * 4, pose.y + lookY * 4, pose.z + lookZ * 4);
      spotLight.intensity = flashlight.isOn ? 18 * flashlight.intensity : 0;

      const stalkerSnap = stalker.getSnapshot(alpha);
      stalkerVisual.sync(stalkerSnap, simTime);
      const lurkerSnap = lurker.getSnapshot(alpha);
      lurkerVisual.sync(lurkerSnap, simTime);
      const mimicSnap = mimic.getSnapshot(alpha);
      mimicVisual.sync(mimicSnap, simTime);
      const lightEaterSnap = lightEater.getSnapshot(alpha);
      lightEaterVisual.sync(lightEaterSnap, simTime);

      sceneManager.render();

      const instFrameMs = Math.max(0.1, frameDt * 1000);
      const instFps = 1000 / instFrameMs;
      smoothedFps = lerp(smoothedFps, instFps, 0.1);
      smoothedFrameMs = lerp(smoothedFrameMs, instFrameMs, 0.1);

      const feet = player.getFeetPosition();
      const stalkerDist = Math.hypot(stalkerSnap.x - feet.x, stalkerSnap.z - feet.z);
      debugOverlay.update({
        fps: smoothedFps,
        frameMs: smoothedFrameMs,
        simTicks: gameLoop.ticks,
        renderStats: sceneManager.getRenderStats(),
        input: latestInput,
        playerPos: feet,
        crouching: player.crouching,
        roomName: findCurrentRoomName(level, feet.x, feet.z),
        flashlightOn: flashlight.isOn,
        flashlightBattery: flashlight.batteryPercent,
        lightDebugOn: lightDebugView.isVisible(),
        stalkerState: stalkerSnap.state,
        stalkerDist,
        entitiesSummary: `Lurker:${lurkerSnap.state} | Mimic:${mimicSnap.state} | Eater:${lightEaterSnap.state}`,
      });
    },
  });

  gameLoop.start();
}

bootstrap();
