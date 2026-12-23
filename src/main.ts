import * as THREE from 'three';
import './style.css';
import { AudioEngine } from './audio/audioEngine';
import { computeThreatTension } from './audio/spatialMath';
import { GameLoop } from './core/gameLoop';
import { InputManager, type InputSnapshot } from './core/input';
import { PostProcessPipeline } from './core/postProcessing';
import { SeededRandom } from './core/prng';
import { SceneManager } from './core/sceneManager';
import { LightEaterVisual, LurkerVisual, MimicVisual } from './entities/entityVisuals';
import { LightEater } from './entities/lightEater';
import { Lurker } from './entities/lurker';
import { Mimic } from './entities/mimic';
import { PlayerController } from './entities/playerController';
import { Stalker } from './entities/stalker';
import { StalkerVisual } from './entities/stalkerMesh';
import { Flashlight } from './lighting/flashlight';
import { LightDebugView } from './lighting/lightDebugView';
import type { FlashlightBeam } from './lighting/lightStateManager';
import { ShiftGraceTimer } from './power/shiftGrace';
import {
  clearSave,
  loadSave,
  recordNightCheckpoint,
  writeSave,
  type SaveDataV1,
} from './save/saveManager';
import { evaluateShift } from './save/shiftStats';
import { CctvOverlay } from './ui/cctvOverlay';
import { DebugOverlay } from './ui/debugOverlay';
import { InteractPrompt } from './ui/interactPrompt';
import { MenuSystem } from './ui/menuSystem';
import { ObjectivesHud } from './ui/objectivesHud';
import { PowerHud } from './ui/powerHud';
import { loadSettings, saveSettings, type GameSettings } from './ui/settings';
import { SubtitlesOverlay } from './ui/subtitles';
import { TutorialManager } from './ui/tutorialManager';
import { CctvSystem } from './world/cctvSystem';
import type { Vec3Like } from './world/collision';
import { buildLevelScene } from './world/levelBuilder';
import {
  createFacilityLevel,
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
  | {
      kind: 'door';
      doorId: string;
      label: string;
      isOpen: boolean;
      locked?: boolean;
      requiredKeycardId?: string;
    }
  | { kind: 'switch'; roomId: string; label: string; isOn: boolean }
  | { kind: 'terminal'; terminalId: string; label: string; isOn: boolean }
  | { kind: 'charger'; chargerId: string; label: string; isOn: boolean }
  | { kind: 'memo'; memoId: string; label: string }
  | { kind: 'generator'; label: string }
  | { kind: 'pickup'; itemId: string; label: string }
  | { kind: 'breaker'; label: string }
  | { kind: 'exit'; label: string };

function bootstrap(): void {
  const container = document.getElementById('app');
  if (!container) {
    throw new Error('Missing #app mount element');
  }

  let settings: GameSettings = loadSettings();
  let currentSave: SaveDataV1 | null = loadSave();

  const sceneManager = new SceneManager(container);
  const postProcess = new PostProcessPipeline(
    sceneManager.renderer,
    sceneManager.scene,
    sceneManager.camera,
  );
  sceneManager.onResize((w, h) => {
    postProcess.setSize(w, h);
  });

  const audio = new AudioEngine();
  const inputManager = new InputManager(sceneManager.domElement);
  const debugOverlay = new DebugOverlay();
  const interactPrompt = new InteractPrompt();
  const powerHud = new PowerHud();
  const objectivesHud = new ObjectivesHud();
  const subtitles = new SubtitlesOverlay();
  const cctvOverlay = new CctvOverlay();
  const cctv = new CctvSystem();
  const tutorial = new TutorialManager(true);
  const graceTimer = new ShiftGraceTimer(5.0);

  const controlHintPill = document.createElement('div');
  controlHintPill.className = 'control-hint-pill';
  controlHintPill.textContent =
    'Click canvas for mouse-look • Drag to turn • [P] Pause & Field Guide';
  controlHintPill.style.display = 'none';
  document.body.appendChild(controlHintPill);

  let currentNight = 1;
  let activeSeed = 'power-cut-shift';
  let level = createFacilityLevel(currentNight, activeSeed);
  let builtLevel = buildLevelScene(level);
  sceneManager.scene.add(builtLevel.group);

  let lightDebugView = new LightDebugView(level.navGrid);
  sceneManager.scene.add(lightDebugView.mesh);

  let player = new PlayerController(level.spawn, {
    headBobEnabled: !settings.reducedMotion,
    sensitivity: 0.0022 * settings.sensitivity,
  });
  let flashlight = new Flashlight();
  flashlight.flickerReduction = settings.flickerReduction;
  flashlight.setEnabled(true);

  let stalker: Stalker | null = level.entitySpawns.stalker
    ? new Stalker(level.entitySpawns.stalker)
    : null;
  let lurker: Lurker | null = level.entitySpawns.lurker
    ? new Lurker(level.entitySpawns.lurker)
    : null;
  let mimic: Mimic | null = level.entitySpawns.mimic ? new Mimic(level.entitySpawns.mimic) : null;
  let lightEater: LightEater | null = level.entitySpawns.lightEater
    ? new LightEater(level.entitySpawns.lightEater)
    : null;

  const stalkerVisual = new StalkerVisual();
  const lurkerVisual = new LurkerVisual();
  const mimicVisual = new MimicVisual();
  const lightEaterVisual = new LightEaterVisual();
  sceneManager.scene.add(
    stalkerVisual.group,
    lurkerVisual.group,
    mimicVisual.group,
    lightEaterVisual.group,
  );

  const eventRng = new SeededRandom('power-cut-events');

  const spotLight = new THREE.SpotLight(
    0xfff4dc,
    0,
    flashlight.range,
    flashlight.halfAngleRad,
    0.72,
    1.6,
  );
  spotLight.castShadow = true;
  spotLight.shadow.mapSize.set(512, 512);
  spotLight.shadow.camera.near = 0.2;
  spotLight.shadow.camera.far = flashlight.range;
  spotLight.shadow.bias = -0.0015;
  sceneManager.scene.add(spotLight);
  sceneManager.scene.add(spotLight.target);

  // Volumetric fake-godray flashlight cone (1 draw call, zero shadow overhead)
  const beamLength = 7.5;
  const beamRadius = Math.tan(flashlight.halfAngleRad) * beamLength * 0.72;
  const beamGeo = new THREE.ConeGeometry(beamRadius, beamLength, 20, 1, true);
  beamGeo.translate(0, -beamLength / 2, 0);
  beamGeo.rotateX(Math.PI / 2);
  const beamMat = new THREE.MeshBasicMaterial({
    map: builtLevel.beamGradientTexture,
    color: 0xfff2cc,
    transparent: true,
    opacity: 0.16,
    blending: THREE.AdditiveBlending,
    depthWrite: false,
    side: THREE.DoubleSide,
  });
  const volumetricBeam = new THREE.Mesh(beamGeo, beamMat);
  sceneManager.scene.add(volumetricBeam);

  // Non-shadow IR Floodlight for active CCTV camera view
  const cctvIrLight = new THREE.SpotLight(0x86efac, 0, 16, (36 * Math.PI) / 180, 0.55, 1.4);
  cctvIrLight.castShadow = false;
  sceneManager.scene.add(cctvIrLight);
  sceneManager.scene.add(cctvIrLight.target);
  sceneManager.refreshLightCounts();

  const applySettings = (next: GameSettings): void => {
    settings = next;
    saveSettings(next);
    sceneManager.setQuality(next.quality);
    player.sensitivity = 0.0022 * next.sensitivity;
    player.headBobEnabled = !next.reducedMotion;
    flashlight.flickerReduction = next.flickerReduction;
    audio.setVolume(next.volume / 100);
    subtitles.setEnabled(next.subtitles);
    postProcess.setOptions({
      grain: next.quality !== 'low',
      chromaticAberration: !next.reducedMotion,
      qualityScale: next.quality === 'high' ? 1.0 : next.quality === 'medium' ? 0.85 : 0.7,
    });
  };

  let latestInput: InputSnapshot = inputManager.consumeSnapshot(0);
  let smoothedFps = 60;
  let smoothedFrameMs = 16.67;
  let nextEventTimer = level.night.eventMaxSeconds;
  let testEventCycle = 0;
  let simTime = 0;
  let muted = false;
  let currentTension = 0;
  let footstepTimer = 0;
  let breathTimer = 0;
  let entityStepTimer = 0;
  let prevStalkerState = '';
  let prevLurkerState = '';
  let prevMimicState = '';
  let prevEvent = 'none';
  let prevBlackout = false;
  let tutMoved = false;
  let tutFlashlight = false;
  let tutInteracted = false;
  let tutFroze = false;
  let wasPointerLocked = false;
  let prevCctvMoveX = 0;
  let shiftElapsedSeconds = 0;
  let shiftBlackouts = 0;
  let shiftFreezes = 0;

  const syncHudVisibility = (playing: boolean): void => {
    powerHud.setVisible(playing);
    objectivesHud.setVisible(playing);
    interactPrompt.setHudVisible(playing);
    controlHintPill.style.display = playing && !inputManager.isPointerLocked() ? 'block' : 'none';
  };

  const loadNight = (nightNumber: number, seed = activeSeed): void => {
    currentNight = nightNumber;
    activeSeed = seed;
    sceneManager.scene.remove(builtLevel.group);
    builtLevel.dispose();
    sceneManager.scene.remove(lightDebugView.mesh);
    lightDebugView.dispose();

    level = createFacilityLevel(currentNight, activeSeed);
    builtLevel = buildLevelScene(level);
    sceneManager.scene.add(builtLevel.group);
    beamMat.map = builtLevel.beamGradientTexture;
    beamMat.needsUpdate = true;

    lightDebugView = new LightDebugView(level.navGrid);
    sceneManager.scene.add(lightDebugView.mesh);

    player = new PlayerController(level.spawn, {
      headBobEnabled: !settings.reducedMotion,
      sensitivity: 0.0022 * settings.sensitivity,
    });
    flashlight = new Flashlight();
    flashlight.flickerReduction = settings.flickerReduction;
    flashlight.setEnabled(true);

    stalker = level.entitySpawns.stalker ? new Stalker(level.entitySpawns.stalker) : null;
    lurker = level.entitySpawns.lurker ? new Lurker(level.entitySpawns.lurker) : null;
    mimic = level.entitySpawns.mimic ? new Mimic(level.entitySpawns.mimic) : null;
    lightEater = level.entitySpawns.lightEater
      ? new LightEater(level.entitySpawns.lightEater)
      : null;

    stalkerVisual.group.visible = stalker !== null;
    lurkerVisual.group.visible = lurker !== null;
    mimicVisual.group.visible = mimic !== null;
    lightEaterVisual.group.visible = lightEater !== null;

    sceneManager.refreshLightCounts();

    nextEventTimer = eventRng.range(level.night.eventMinSeconds, level.night.eventMaxSeconds);
    prevStalkerState = '';
    prevLurkerState = '';
    prevMimicState = '';
    prevEvent = 'none';
    prevBlackout = false;
    shiftElapsedSeconds = 0;
    shiftBlackouts = 0;
    shiftFreezes = 0;
    cctv.close();
    cctvOverlay.setVisible(false);
    graceTimer.reset(5.0);
    tutMoved = false;
    tutFlashlight = false;
    tutInteracted = false;
    tutFroze = false;
    tutorial.reset(currentNight === 1);
  };

  const menu = new MenuSystem(
    settings,
    {
      onStartNewGame: () => {
        audio.resume();
        clearSave();
        currentSave = null;
        menu.setContinueNight(null);
        loadNight(1);
        menu.showNone();
        syncHudVisibility(true);
        inputManager.requestPointerLock();
      },
      onContinueGame: () => {
        audio.resume();
        loadNight(currentSave?.currentNight ?? 1, currentSave?.seed ?? 'power-cut-shift');
        menu.showNone();
        syncHudVisibility(true);
        inputManager.requestPointerLock();
      },
      onStartCustomShift: (nightNumber: number, seed: string) => {
        audio.resume();
        loadNight(nightNumber, seed);
        menu.showNone();
        syncHudVisibility(true);
        inputManager.requestPointerLock();
      },
      onResume: () => {
        audio.resume();
        menu.showNone();
        syncHudVisibility(true);
        inputManager.requestPointerLock();
      },
      onRestartNight: () => {
        audio.resume();
        loadNight(currentNight);
        menu.showNone();
        syncHudVisibility(true);
        inputManager.requestPointerLock();
      },
      onNextNight: () => {
        audio.resume();
        loadNight(Math.min(4, currentNight + 1));
        menu.showNone();
        syncHudVisibility(true);
        inputManager.requestPointerLock();
      },
      onQuitToMain: () => {
        if (document.pointerLockElement) {
          document.exitPointerLock();
        }
        menu.showMain();
        syncHudVisibility(false);
      },
      onSettingsChange: applySettings,
    },
    currentSave?.currentNight ?? null,
  );

  applySettings(settings);
  syncHudVisibility(false);
  stalkerVisual.group.visible = stalker !== null;
  lurkerVisual.group.visible = lurker !== null;
  mimicVisual.group.visible = mimic !== null;
  lightEaterVisual.group.visible = lightEater !== null;

  sceneManager.domElement.addEventListener('click', () => {
    if (menu.screen === 'none') {
      audio.resume();
      inputManager.requestPointerLock();
    }
  });

  inputManager.onPointerLockChange((locked) => {
    if (locked) {
      wasPointerLocked = true;
      controlHintPill.style.display = 'none';
    } else {
      if (wasPointerLocked && menu.screen === 'none') {
        menu.showPause();
        syncHudVisibility(false);
      } else if (menu.screen === 'none') {
        controlHintPill.style.display = 'block';
      }
      wasPointerLocked = false;
    }
  });

  const raycaster = new THREE.Raycaster();
  raycaster.far = 2.6;
  const rayOrigin = new THREE.Vector3();
  const rayDir = new THREE.Vector3();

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
      chargerId?: string;
      memoId?: string;
      itemId?: string;
      label?: string;
    };

    if (data.interactableType === 'door' && data.doorId) {
      const door = level.doors.find((d) => d.id === data.doorId);
      if (!door) return null;
      return {
        kind: 'door',
        doorId: door.id,
        label: door.label,
        isOpen: door.isOpen,
        locked: door.locked,
        requiredKeycardId: door.requiredKeycardId,
      };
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
    if (data.interactableType === 'charger' && data.chargerId) {
      const consumer = level.powerGrid.getConsumer(data.chargerId);
      if (!consumer) return null;
      return {
        kind: 'charger',
        chargerId: data.chargerId,
        label: data.label ?? 'Charging Dock',
        isOn: consumer.requestedOn,
      };
    }
    if (data.interactableType === 'memo' && data.memoId) {
      return { kind: 'memo', memoId: data.memoId, label: data.label ?? 'Incident Memo' };
    }
    if (data.interactableType === 'generator') {
      return { kind: 'generator', label: data.label ?? 'Emergency Generator' };
    }
    if (data.interactableType === 'pickup' && data.itemId) {
      return { kind: 'pickup', itemId: data.itemId, label: data.label ?? 'Item' };
    }
    if (data.interactableType === 'breaker') {
      return { kind: 'breaker', label: data.label ?? 'Main Breaker' };
    }
    if (data.interactableType === 'exit') {
      return { kind: 'exit', label: data.label ?? 'Exit Airlock' };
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
      if (latestInput.debugTogglePressed) debugOverlay.toggle();
      if (latestInput.lightDebugTogglePressed) lightDebugView.toggle();
      if (latestInput.postProcessTogglePressed) postProcess.toggleEnabled();
      if (latestInput.muteTogglePressed) {
        muted = !muted;
        audio.setMuted(muted);
      }

      if (latestInput.pausePressed) {
        if (cctv.isActive()) {
          cctv.close();
          cctvOverlay.setVisible(false);
          return;
        }
        if (menu.screen === 'none') {
          if (document.pointerLockElement) document.exitPointerLock();
          menu.showPause();
          syncHudVisibility(false);
          return;
        } else if (menu.screen === 'pause') {
          audio.resume();
          menu.showNone();
          syncHudVisibility(true);
          inputManager.requestPointerLock();
          return;
        }
      }

      if (menu.screen === 'death') {
        if (latestInput.restartPressed) {
          loadNight(currentNight);
          menu.showNone();
          syncHudVisibility(true);
          inputManager.requestPointerLock();
        }
        return;
      }

      if (menu.screen === 'victory') {
        if (latestInput.nextNightPressed && currentNight < 4) {
          loadNight(currentNight + 1);
          menu.showNone();
          syncHudVisibility(true);
          inputManager.requestPointerLock();
        } else if (latestInput.restartPressed) {
          loadNight(currentNight);
          menu.showNone();
          syncHudVisibility(true);
          inputManager.requestPointerLock();
        }
        return;
      }

      if (menu.isBlockingGameplay()) {
        return;
      }

      if (cctv.isActive()) {
        if (latestInput.interactPressed) {
          cctv.close();
          cctvOverlay.setVisible(false);
          audio.playSwitchClick();
        } else {
          if (latestInput.flashlightPressed) {
            cctv.toggleIrFloodlight();
            audio.playSwitchClick();
          }
          if (latestInput.moveX > 0.5 && prevCctvMoveX <= 0.5) {
            cctv.nextCamera();
            audio.playSwitchClick();
          } else if (latestInput.moveX < -0.5 && prevCctvMoveX >= -0.5) {
            cctv.prevCamera();
            audio.playSwitchClick();
          }
        }
        prevCctvMoveX = latestInput.moveX;
        interactPrompt.setPrompt(null);
      } else {
        prevCctvMoveX = 0;
        if (latestInput.flashlightPressed) {
          flashlight.toggle();
          audio.playSwitchClick();
          tutFlashlight = true;
        }
      }
      if (latestInput.powerEventTestPressed) {
        if (testEventCycle === 0) level.powerGrid.triggerEvent('brownout', 8);
        else if (testEventCycle === 1) level.powerGrid.triggerEvent('surge', 8);
        else level.powerGrid.update(999);
        testEventCycle = (testEventCycle + 1) % 3;
      }

      graceTimer.update(dt);

      if (!graceTimer.isActive()) {
        nextEventTimer -= dt;
        if (nextEventTimer <= 0) {
          nextEventTimer = eventRng.range(level.night.eventMinSeconds, level.night.eventMaxSeconds);
          level.powerGrid.triggerEvent(eventRng.chance(0.5) ? 'brownout' : 'surge', 8);
        }
      }

      simTime += dt;
      shiftElapsedSeconds += dt;
      const prevFeet = player.getFeetPosition();
      if (!cctv.isActive()) {
        player.update(dt, latestInput, level.colliders);
      }
      const postFeet = player.getFeetPosition();
      const movedDist = Math.hypot(postFeet.x - prevFeet.x, postFeet.z - prevFeet.z);

      if (movedDist > 0.005) {
        tutMoved = true;
        footstepTimer -= dt;
        if (footstepTimer <= 0) {
          audio.playFootstep(latestInput.sprint, player.crouching);
          footstepTimer = player.crouching ? 0.56 : latestInput.sprint ? 0.3 : 0.44;
        }
      } else {
        footstepTimer = 0.05;
      }

      if (!graceTimer.isActive()) {
        flashlight.update(dt);
      }
      if (level.powerGrid.getConsumer(level.chargingDock.id)?.active) {
        flashlight.recharge(18 * dt);
      }

      const objSnap = level.objectives.getSnapshot();
      const targeted = cctv.isActive() ? null : getTargetedInteractable();
      if (targeted) {
        if (targeted.kind === 'door') {
          if (
            targeted.locked &&
            targeted.requiredKeycardId &&
            !level.objectives.hasKeycard(targeted.requiredKeycardId)
          ) {
            interactPrompt.setPrompt(
              `LOCKED — Requires ${targeted.requiredKeycardId === 'key_lab' ? 'Lab Keycard' : 'Generator Keycard'}`,
            );
          } else {
            interactPrompt.setPrompt(`[E] ${targeted.isOpen ? 'Close' : 'Open'} ${targeted.label}`);
            if (latestInput.interactPressed) {
              graceTimer.cancel();
              const res = toggleDoor(level, targeted.doorId);
              if (res.door) {
                audio.playDoorClunk(res.door.isOpen);
                subtitles.push(`[Door ${res.door.isOpen ? 'opened' : 'closed'}]`, 1.4);
                tutInteracted = true;
              }
            }
          }
        } else if (targeted.kind === 'switch') {
          const disabledHint = latestPower.isBlackout ? ' (NO POWER)' : '';
          interactPrompt.setPrompt(
            `[E] Turn ${targeted.isOn ? 'OFF' : 'ON'} ${targeted.label}${disabledHint}`,
          );
          if (latestInput.interactPressed) {
            level.powerGrid.setConsumerRequested(`light_${targeted.roomId}`, !targeted.isOn);
            audio.playSwitchClick();
            tutInteracted = true;
          }
        } else if (targeted.kind === 'terminal') {
          if (latestPower.isBlackout) {
            interactPrompt.setPrompt(`${targeted.label} (NO POWER)`);
          } else if (targeted.isOn) {
            interactPrompt.setPrompt(`[E] Open CCTV Monitor  |  [Q] Power OFF (280W)`);
            if (latestInput.interactPressed) {
              cctv.open(true);
              cctvOverlay.setVisible(true);
              audio.playSwitchClick();
              tutInteracted = true;
            } else if (latestInput.altInteractPressed) {
              level.powerGrid.setConsumerRequested(targeted.terminalId, false);
              audio.playSwitchClick();
              tutInteracted = true;
            }
          } else {
            interactPrompt.setPrompt(`[E] Power ON ${targeted.label} (280W)`);
            if (latestInput.interactPressed) {
              level.powerGrid.setConsumerRequested(targeted.terminalId, true);
              audio.playSwitchClick();
              tutInteracted = true;
            }
          }
        } else if (targeted.kind === 'charger') {
          const disabledHint = latestPower.isBlackout ? ' (NO POWER)' : '';
          interactPrompt.setPrompt(
            `[E] ${targeted.isOn ? 'Stop Charging' : 'Dock Flashlight (180W)'}${disabledHint}`,
          );
          if (latestInput.interactPressed) {
            level.powerGrid.setConsumerRequested(targeted.chargerId, !targeted.isOn);
            audio.playSwitchClick();
            tutInteracted = true;
          }
        } else if (targeted.kind === 'memo') {
          interactPrompt.setPrompt(`[E] Read ${targeted.label}`);
          if (latestInput.interactPressed) {
            const memo = level.memos.find((m) => m.id === targeted.memoId);
            if (memo) {
              memo.read = true;
              audio.playPickupChime();
              subtitles.push(`${memo.title}: ${memo.body}`, 6.5);
              tutInteracted = true;
            }
          }
        } else if (targeted.kind === 'generator') {
          interactPrompt.setPrompt(`[E] Refuel ${targeted.label} (+30%)`);
          if (latestInput.interactPressed) {
            level.powerGrid.refuel(30);
            audio.playPickupChime();
            subtitles.push('[Generator refueled]', 1.6);
            tutInteracted = true;
          }
        } else if (targeted.kind === 'pickup') {
          interactPrompt.setPrompt(`[E] Pick up ${targeted.label}`);
          if (latestInput.interactPressed) {
            const picked = level.objectives.collectItem(targeted.itemId);
            if (picked?.kind === 'battery') {
              flashlight.recharge(35);
            }
            audio.playPickupChime();
            subtitles.push(`[Collected ${targeted.label}]`, 1.8);
            tutInteracted = true;
          }
        } else if (targeted.kind === 'breaker') {
          const bSnap = level.objectives.getSnapshot();
          if (bSnap.breakerRestored) {
            interactPrompt.setPrompt(`Main Breaker Restored — Head to Exit Airlock!`);
          } else if (bSnap.carriedFuses > 0) {
            interactPrompt.setPrompt(
              `[E] Install Fuse(s) (${bSnap.installedFuses}/${bSnap.requiredFuses})`,
            );
            if (latestInput.interactPressed) {
              level.objectives.insertFusesIntoBreaker();
              audio.playPickupChime();
              subtitles.push('[Fuse installed in Main Breaker]', 1.8);
              tutInteracted = true;
            }
          } else {
            interactPrompt.setPrompt(
              `Breaker (${bSnap.installedFuses}/${bSnap.requiredFuses} Fuses) — Find Fuses`,
            );
          }
        } else {
          if (objSnap.exitUnlocked) {
            interactPrompt.setPrompt(`[E] Escape via ${targeted.label}`);
            if (latestInput.interactPressed) {
              level.objectives.tryExit();
              audio.playDoorClunk(true);
            }
          } else {
            interactPrompt.setPrompt(`Exit Unpowered — Restore Main Breaker in Generator Bay`);
          }
        }
      } else {
        interactPrompt.setPrompt(null);
      }

      latestPower = level.powerGrid.update(graceTimer.isActive() ? 0 : dt);
      syncLightingFromPower(level);

      if (cctv.isActive() && !(level.powerGrid.getConsumer(level.terminal.id)?.active ?? false)) {
        cctv.close();
        cctvOverlay.setVisible(false);
        subtitles.push('[CCTV Signal Lost — Terminal Unpowered]', 2.2);
      }
      if (cctv.isActive()) {
        cctvOverlay.update(cctv.getCurrentCamera(), cctv.isIrFloodlightOn());
      }

      if (latestPower.isBlackout && !prevBlackout) {
        shiftBlackouts += 1;
        subtitles.push('[Power Grid Blackout — Generator Empty]', 3.0);
      } else if (latestPower.activeEvent !== prevEvent && latestPower.activeEvent !== 'none') {
        subtitles.push(
          latestPower.activeEvent === 'brownout'
            ? '[Electrical Brownout — Capacity Reduced]'
            : '[Power Surge — High Load]',
          2.6,
        );
      }
      prevBlackout = latestPower.isBlackout;
      prevEvent = latestPower.activeEvent;

      const beam = getCurrentFlashlightBeam();
      const cctvIrBeam = cctv.getActiveIrBeam();
      const eye = player.getEyePosition();
      const lookDir = player.getLookDirection();

      stalker?.update(dt, postFeet, level.navGrid, level.lightState, beam, cctvIrBeam);
      lurker?.update(dt, postFeet, level.navGrid, level.lightState, beam, cctvIrBeam);
      mimic?.update(
        dt,
        postFeet,
        eye,
        lookDir,
        level.colliders,
        level.navGrid,
        level.lightState,
        beam,
        cctvIrBeam,
      );
      lightEater?.update(dt, level.navGrid, level.lightState, level.powerGrid, beam);

      const threats: Vec3Like[] = [];
      const sSnap = stalker?.getSnapshot();
      const lSnap = lurker?.getSnapshot();
      const mSnap = mimic?.getSnapshot();
      const eSnap = lightEater?.getSnapshot();

      if (sSnap) {
        threats.push({ x: sSnap.x, y: sSnap.y, z: sSnap.z });
        if (sSnap.state === 'frozen' && prevStalkerState !== 'frozen') {
          shiftFreezes += 1;
          audio.playFreezeCut(sSnap);
          subtitles.push('[Stalker frozen in light]', 1.6);
          tutFroze = true;
        }
        prevStalkerState = sSnap.state;
      }
      if (lSnap) {
        threats.push({ x: lSnap.x, y: lSnap.y, z: lSnap.z });
        if (lSnap.state === 'frozen' && prevLurkerState !== 'frozen') {
          shiftFreezes += 1;
          audio.playFreezeCut(lSnap);
          subtitles.push('[Lurker frozen in light]', 1.6);
          tutFroze = true;
        }
        prevLurkerState = lSnap.state;
      }
      if (mSnap) {
        threats.push({ x: mSnap.x, y: mSnap.y, z: mSnap.z });
        if (mSnap.state === 'frozen' && prevMimicState !== 'frozen') {
          shiftFreezes += 1;
          audio.playFreezeCut(mSnap);
          tutFroze = true;
        }
        prevMimicState = mSnap.state;
      }
      if (eSnap) {
        threats.push({ x: eSnap.x, y: eSnap.y, z: eSnap.z });
      }

      if (sSnap?.caughtPlayer) {
        if (document.pointerLockElement) document.exitPointerLock();
        cctv.close();
        cctvOverlay.setVisible(false);
        syncHudVisibility(false);
        menu.showDeath('stalker');
        return;
      }
      if (lSnap?.caughtPlayer) {
        if (document.pointerLockElement) document.exitPointerLock();
        cctv.close();
        cctvOverlay.setVisible(false);
        syncHudVisibility(false);
        menu.showDeath('lurker');
        return;
      }
      if (mSnap?.caughtPlayer) {
        if (document.pointerLockElement) document.exitPointerLock();
        cctv.close();
        cctvOverlay.setVisible(false);
        syncHudVisibility(false);
        menu.showDeath('mimic');
        return;
      }
      if (level.objectives.getSnapshot().shiftComplete) {
        if (document.pointerLockElement) document.exitPointerLock();
        syncHudVisibility(false);
        const evaluation = evaluateShift({
          elapsedSeconds: shiftElapsedSeconds,
          fuelRemainingPercent: latestPower.fuelPercent,
          blackoutsCount: shiftBlackouts,
          freezesTriggered: shiftFreezes,
        });
        currentSave = recordNightCheckpoint(
          currentSave,
          currentNight,
          activeSeed,
          evaluation.grade,
        );
        writeSave(currentSave);
        menu.setContinueNight(currentSave.currentNight);
        menu.showVictory(currentNight, currentNight >= 4, evaluation.summary);
        return;
      }

      currentTension = computeThreatTension(postFeet, threats);
      audio.updateListener(eye, lookDir);
      audio.updateAtmosphere(currentTension, !latestPower.isBlackout, { x: 12.2, y: 0.9, z: -6.0 });

      if (currentTension > 0.35) {
        breathTimer -= dt;
        if (breathTimer <= 0) {
          audio.playBreathing(currentTension);
          breathTimer = lerp(2.2, 1.05, currentTension);
        }
      }

      entityStepTimer -= dt;
      if (entityStepTimer <= 0) {
        entityStepTimer = 0.48;
        if (sSnap && (sSnap.state === 'hunt' || sSnap.state === 'retreat')) {
          audio.playEntityStep('stalker', sSnap);
          if (currentTension > 0.45) subtitles.push('[Heavy footsteps in the dark]', 1.1);
        }
        if (lSnap && (lSnap.state === 'hunt' || lSnap.state === 'retreat')) {
          audio.playEntityStep('lurker', lSnap);
          if (currentTension > 0.45) subtitles.push('[Rapid skittering nearby]', 1.1);
        }
        if (mSnap && mSnap.state === 'stalk') {
          audio.playEntityStep('mimic', mSnap);
        }
        if (
          eSnap &&
          (eSnap.state === 'seek_light' || eSnap.state === 'lured' || eSnap.state === 'draining')
        ) {
          audio.playEntityStep('lightEater', eSnap);
        }
      }

      tutorial.update(dt, {
        moved: tutMoved,
        usedFlashlight: tutFlashlight,
        interacted: tutInteracted,
        frozeEntity: tutFroze,
      });
      menu.setTutorialPrompt(tutorial.getCurrentPrompt());
      subtitles.update(dt);

      const effectiveDim = settings.flickerReduction
        ? latestPower.isBlackout
          ? 0
          : Math.max(0.65, latestPower.lightDimFactor)
        : latestPower.lightDimFactor;

      builtLevel.update(dt, effectiveDim, simTime);
      lightDebugView.update(level.lightState, level.navGrid, beam);
      powerHud.update(latestPower, flashlight.batteryPercent, flashlight.isOn);
      objectivesHud.update(level.objectives.getSnapshot(), level.night);
    },
    onRender: (alpha: number, frameDt: number) => {
      const pose = player.getInterpolatedPose(alpha);

      if (cctv.isActive()) {
        const cam = cctv.getCurrentCamera();
        sceneManager.camera.position.set(cam.position.x, cam.position.y, cam.position.z);
        sceneManager.camera.lookAt(cam.lookAt.x, cam.lookAt.y, cam.lookAt.z);
        volumetricBeam.visible = false;
        spotLight.intensity = 0;

        cctvIrLight.position.set(cam.position.x, cam.position.y, cam.position.z);
        cctvIrLight.target.position.set(cam.lookAt.x, cam.lookAt.y, cam.lookAt.z);
        cctvIrLight.intensity = cctv.isIrFloodlightOn() ? 16 : 0;
      } else {
        sceneManager.camera.position.set(pose.x, pose.y, pose.z);
        sceneManager.camera.rotation.set(pose.pitch, pose.yaw, 0, 'YXZ');

        const cosPitch = Math.cos(pose.pitch);
        const lookX = -Math.sin(pose.yaw) * cosPitch;
        const lookY = Math.sin(pose.pitch);
        const lookZ = -Math.cos(pose.yaw) * cosPitch;
        spotLight.position.set(pose.x, pose.y - 0.08, pose.z);
        spotLight.target.position.set(pose.x + lookX * 4, pose.y + lookY * 4, pose.z + lookZ * 4);
        spotLight.intensity = flashlight.isOn ? 10.5 * flashlight.intensity : 0;
        cctvIrLight.intensity = 0;

        volumetricBeam.visible = flashlight.isOn && flashlight.intensity > 0.1;
        if (volumetricBeam.visible) {
          volumetricBeam.position.set(pose.x, pose.y - 0.08, pose.z);
          volumetricBeam.lookAt(pose.x + lookX * 4, pose.y + lookY * 4, pose.z + lookZ * 4);
          beamMat.opacity = 0.14 * flashlight.intensity;
        }
      }

      const stalkerSnap = stalker?.getSnapshot(alpha);
      if (stalkerSnap) stalkerVisual.sync(stalkerSnap, simTime);
      if (lurker) lurkerVisual.sync(lurker.getSnapshot(alpha), simTime);
      if (mimic) mimicVisual.sync(mimic.getSnapshot(alpha), simTime);
      if (lightEater) lightEaterVisual.sync(lightEater.getSnapshot(alpha), simTime);

      postProcess.render(
        simTime,
        currentTension,
        () => {
          sceneManager.recordSceneRenderStats();
        },
        () => {
          sceneManager.render();
        },
      );

      const instFrameMs = Math.max(0.1, frameDt * 1000);
      const instFps = 1000 / instFrameMs;
      smoothedFps = lerp(smoothedFps, instFps, 0.1);
      smoothedFrameMs = lerp(smoothedFrameMs, instFrameMs, 0.1);

      const feet = player.getFeetPosition();
      const stalkerDist = stalkerSnap
        ? Math.hypot(stalkerSnap.x - feet.x, stalkerSnap.z - feet.z)
        : undefined;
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
        stalkerState: stalkerSnap?.state ?? 'OFF',
        stalkerDist,
        entitiesSummary: `Night:${currentNight} | L:${lurker ? lurker.getSnapshot().state : 'off'} | M:${mimic ? mimic.getSnapshot().state : 'off'} | E:${lightEater ? lightEater.getSnapshot().state : 'off'}`,
        tension: currentTension,
        postFxOn: postProcess.isEnabled(),
      });
    },
  });

  gameLoop.start();

  if ('serviceWorker' in navigator && import.meta.env.PROD) {
    void navigator.serviceWorker.register('./sw.js').catch(() => undefined);
  }
}

bootstrap();
