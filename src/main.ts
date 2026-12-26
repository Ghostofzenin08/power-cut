import * as THREE from 'three';
import './style.css';
import { AiDirector } from './ai/aiDirector';
import { NoiseSystem } from './ai/noiseSystem';
import { AudioEngine } from './audio/audioEngine';
import { LiveMicCapture } from './audio/micDetector';
import { computeAudioOcclusion, computeThreatTension } from './audio/spatialMath';
import { CameraDolly } from './core/cameraDolly';
import { CatchSequence } from './core/catchSequence';
import { RollingClipRecorder } from './core/clipRecorder';
import { GameLoop } from './core/gameLoop';
import { InputManager, type InputSnapshot } from './core/input';
import { MenuBackdropCamera } from './core/menuBackdropCamera';
import { PostProcessPipeline } from './core/postProcessing';
import { SeededRandom } from './core/prng';
import { SceneManager } from './core/sceneManager';
import { LightEaterVisual, LurkerVisual, MimicVisual } from './entities/entityVisuals';
import { FirstPersonRig } from './entities/firstPersonRig';
import { LightEater } from './entities/lightEater';
import { Lurker } from './entities/lurker';
import { Mimic } from './entities/mimic';
import { PlayerController } from './entities/playerController';
import { Stalker } from './entities/stalker';
import { StalkerVisual } from './entities/stalkerMesh';
import { WristTablet } from './entities/wristTablet';
import { FlareSystem } from './lighting/flareSystem';
import { Flashlight } from './lighting/flashlight';
import { createFlashlightGoboTexture } from './lighting/flashlightGobo';
import { LightDebugView } from './lighting/lightDebugView';
import type { FlashlightBeam } from './lighting/lightStateManager';
import { createVolumetricBeamMaterial } from './lighting/volumetricBeamMaterial';
import { REFLECTION_SKIP_LAYER } from './lighting/wetFloorReflector';
import { ShiftGraceTimer } from './power/shiftGrace';
import {
  clearSave,
  loadSave,
  recordNightCheckpoint,
  writeSave,
  type SaveDataV1,
} from './save/saveManager';
import { evaluateShift } from './save/shiftStats';
import { BodycamOverlay } from './ui/bodycamOverlay';
import { CctvOverlay } from './ui/cctvOverlay';
import { DebugOverlay } from './ui/debugOverlay';
import { parseShiftUrlParams, type IncidentReportData } from './ui/incidentCardExport';
import { InteractPrompt } from './ui/interactPrompt';
import { MenuSystem } from './ui/menuSystem';
import { ObjectivesHud } from './ui/objectivesHud';
import { PowerHud } from './ui/powerHud';
import { loadSettings, saveSettings, type GameSettings } from './ui/settings';
import { SubtitlesOverlay } from './ui/subtitles';
import { TutorialManager } from './ui/tutorialManager';
import { FACILITY_LOCKERS } from './world/architecturalKit';
import { CctvSystem, FACILITY_CCTV_CAMERAS } from './world/cctvSystem';
import type { Vec3Like } from './world/collision';
import { HidingSystem } from './world/hidingSystem';
import { buildLevelScene } from './world/levelBuilder';
import {
  createFacilityLevel,
  peekDoor,
  syncLightingFromPower,
  toggleDoor,
  type LevelState,
} from './world/levelData';
import { FacilityParticleSystem } from './world/particleSystem';
import { UvSecretsLayer } from './world/uvSecrets';

function lerp(a: number, b: number, t: number): number {
  return a + (b - a) * t;
}

const ROOM_CODES: Record<string, string> = {
  security_office: 'SEC',
  main_corridor: 'COR',
  storage_room: 'STO',
  generator_bay: 'GEN',
  research_lab: 'LAB',
};

function findCurrentRoom(level: LevelState, x: number, z: number): { id: string; name: string } {
  for (const room of level.rooms) {
    if (x >= room.minX && x <= room.maxX && z >= room.minZ && z <= room.maxZ) {
      return { id: room.id, name: room.name };
    }
  }
  return { id: 'corridor', name: 'Corridor / Threshold' };
}

type TargetedInteractable =
  | {
      kind: 'door';
      doorId: string;
      label: string;
      isOpen: boolean;
      openFraction: number;
      locked?: boolean;
      requiredKeycardId?: string;
    }
  | { kind: 'switch'; roomId: string; label: string; isOn: boolean }
  | { kind: 'terminal'; terminalId: string; label: string; isOn: boolean }
  | { kind: 'charger'; chargerId: string; label: string; isOn: boolean }
  | { kind: 'locker'; lockerId: string; label: string }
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

  const urlShift = parseShiftUrlParams(window.location.search);

  const sceneManager = new SceneManager(container);
  const maxAniso = sceneManager.renderer.capabilities.getMaxAnisotropy();
  const postProcess = new PostProcessPipeline(
    sceneManager.renderer,
    sceneManager.scene,
    sceneManager.camera,
  );

  const audio = new AudioEngine();
  const micCapture = new LiveMicCapture();
  const clipRecorder = new RollingClipRecorder();
  const inputManager = new InputManager(sceneManager.domElement);
  const bodycamOverlay = new BodycamOverlay();
  const debugOverlay = new DebugOverlay();
  const interactPrompt = new InteractPrompt();
  const powerHud = new PowerHud();
  const objectivesHud = new ObjectivesHud();
  const subtitles = new SubtitlesOverlay();
  const cctv = new CctvSystem();
  const cctvOverlay = new CctvOverlay(FACILITY_CCTV_CAMERAS, (idx) => {
    if (cctv.isActive()) {
      cctv.selectCamera(idx);
      audio.playSwitchClick();
    }
  });
  const tutorial = new TutorialManager(true);
  const graceTimer = new ShiftGraceTimer(5.0);
  const noiseSystem = new NoiseSystem();
  const flareSystem = new FlareSystem(3);
  const hidingSystem = new HidingSystem();
  const catchSequence = new CatchSequence();
  const cameraDolly = new CameraDolly();
  const menuBackdropCamera = new MenuBackdropCamera();

  const controlHintPill = document.createElement('div');
  controlHintPill.className = 'control-hint-pill';
  controlHintPill.textContent = 'CLICK VIEWPORT TO LOCK MOUSE';
  controlHintPill.style.display = 'none';
  document.body.appendChild(controlHintPill);

  const lockerOverlay = document.createElement('div');
  lockerOverlay.className = 'locker-overlay';
  const lockerHint = document.createElement('div');
  lockerHint.className = 'locker-hint';
  lockerHint.textContent = 'HIDING IN LOCKER  •  [SHIFT] Hold Breath  •  [E] Exit Locker';
  lockerOverlay.appendChild(lockerHint);
  document.body.appendChild(lockerOverlay);

  let currentNight = urlShift.night ?? 1;
  let activeSeed = urlShift.seed ?? 'power-cut-shift';
  let level = createFacilityLevel(currentNight, activeSeed);
  let builtLevel = buildLevelScene(level, maxAniso);
  sceneManager.scene.add(builtLevel.group);

  let aiDirector = new AiDirector(`${activeSeed}-night-${currentNight}`);

  sceneManager.onResize((w, h) => {
    postProcess.setSize(w, h);
    builtLevel.wetReflector.setSize(w, h);
  });

  let lightDebugView = new LightDebugView(level.navGrid);
  sceneManager.scene.add(lightDebugView.mesh);

  const particles = new FacilityParticleSystem(340, 220);
  sceneManager.scene.add(particles.group);

  const uvSecrets = new UvSecretsLayer();
  sceneManager.scene.add(uvSecrets.group);

  const firstPersonRig = new FirstPersonRig();
  sceneManager.scene.add(firstPersonRig.root);

  const wristTablet = new WristTablet();
  sceneManager.scene.add(wristTablet.root);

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
  const mimicVisual = new MimicVisual(builtLevel.crateMaterial);
  const lightEaterVisual = new LightEaterVisual();
  sceneManager.scene.add(
    stalkerVisual.group,
    lurkerVisual.group,
    mimicVisual.group,
    lightEaterVisual.group,
  );

  // Pooled 3D Emergency Chemical Flare visuals
  const flarePoolVisuals: {
    group: THREE.Group;
    light: THREE.PointLight;
    emissiveMat: THREE.MeshStandardMaterial;
  }[] = [];
  const flareGeo = new THREE.CylinderGeometry(0.025, 0.025, 0.22, 10);
  flareGeo.rotateZ(Math.PI / 2);
  for (let i = 0; i < 3; i++) {
    const fGroup = new THREE.Group();
    const emissiveMat = new THREE.MeshStandardMaterial({
      color: 0xff3b30,
      emissive: 0xef4444,
      emissiveIntensity: 4.5,
    });
    const fMesh = new THREE.Mesh(flareGeo, emissiveMat);
    const fLight = new THREE.PointLight(0xff3838, 0, 7.5, 1.8);
    fLight.castShadow = false;
    fLight.position.y = 0.16;
    fGroup.add(fMesh, fLight);
    fGroup.visible = false;
    sceneManager.scene.add(fGroup);
    flarePoolVisuals.push({ group: fGroup, light: fLight, emissiveMat });
  }

  const eventRng = new SeededRandom('power-cut-events');

  // Optical Tactical Flashlight SpotLight with procedural Gobo Cookie
  const goboTexture = createFlashlightGoboTexture(256);
  const spotLight = new THREE.SpotLight(
    0xfff5e0,
    0,
    flashlight.range + 4,
    flashlight.halfAngleRad * 1.18,
    0.55,
    1.35,
  );
  spotLight.map = goboTexture;
  spotLight.castShadow = true;
  spotLight.shadow.mapSize.set(1024, 1024);
  spotLight.shadow.camera.near = 0.22;
  spotLight.shadow.camera.far = flashlight.range + 2;
  spotLight.shadow.bias = -0.0012;
  sceneManager.scene.add(spotLight);
  sceneManager.scene.add(spotLight.target);

  // Fresnel-feathered, turbulence-animated Volumetric Scattering Cone (layer 1 -> clean reflections)
  const beamLength = 7.4;
  const beamRadius = Math.tan(flashlight.halfAngleRad) * beamLength * 0.74;
  const beamGeo = new THREE.ConeGeometry(beamRadius, beamLength, 24, 1, true);
  beamGeo.translate(0, -beamLength / 2, 0);
  beamGeo.rotateX(Math.PI / 2);
  const beamMat = createVolumetricBeamMaterial();
  const volumetricBeam = new THREE.Mesh(beamGeo, beamMat);
  volumetricBeam.layers.set(REFLECTION_SKIP_LAYER);
  sceneManager.scene.add(volumetricBeam);

  // Non-shadow IR Floodlight for active CCTV camera view
  const cctvIrLight = new THREE.SpotLight(0x86efac, 0, 16, (38 * Math.PI) / 180, 0.55, 1.35);
  cctvIrLight.castShadow = false;
  sceneManager.scene.add(cctvIrLight);
  sceneManager.scene.add(cctvIrLight.target);

  // Dramatic close-up fill light for Catch Sequence
  const catchRimLight = new THREE.PointLight(0xff2e2e, 0, 4.5, 1.5);
  catchRimLight.castShadow = false;
  sceneManager.scene.add(catchRimLight);

  sceneManager.refreshLightCounts();

  const syncHudVisibility = (playing: boolean): void => {
    const inCctv = playing && cctv.isActive();
    const inLocker = playing && hidingSystem.isHiding();
    const inDolly = playing && cameraDolly.isActive();
    const zeroHud = Boolean(settings.immersiveHud);
    const bodycamOn = settings.bodycamMode !== false;

    bodycamOverlay.setVisible(playing && bodycamOn && !inCctv && !inLocker && !inDolly);
    powerHud.setVisible(playing && !zeroHud && !inDolly);
    objectivesHud.setVisible(playing && !zeroHud && !inCctv && !inDolly);
    interactPrompt.setHudVisible(playing && !inCctv && !inLocker && !inDolly);
    controlHintPill.style.display =
      playing && !zeroHud && !inCctv && !inLocker && !inDolly && !inputManager.isPointerLocked()
        ? 'block'
        : 'none';
    lockerOverlay.style.display = inLocker ? 'flex' : 'none';
    if (inCctv || inLocker || inDolly || zeroHud) {
      menu.setTutorialPrompt(null);
    }
  };

  const applySettings = (next: GameSettings): void => {
    settings = next;
    saveSettings(next);
    sceneManager.setQuality(next.quality);
    builtLevel.wetReflector.setQuality(next.quality);
    player.sensitivity = 0.0022 * next.sensitivity;
    player.headBobEnabled = !next.reducedMotion;
    flashlight.flickerReduction = next.flickerReduction;
    audio.setVolume(next.volume / 100);
    subtitles.setEnabled(next.subtitles);

    const shadowRes = next.quality === 'high' ? 1024 : 512;
    if (spotLight.shadow.mapSize.x !== shadowRes) {
      spotLight.shadow.mapSize.set(shadowRes, shadowRes);
      spotLight.shadow.map?.dispose();
      spotLight.shadow.map = null;
    }

    postProcess.setOptions({
      grain: next.quality !== 'low',
      bloom: next.quality !== 'low',
      bloomStrength: next.quality === 'high' ? 0.52 : 0.36,
      ssao: next.quality !== 'low',
      ssaoStrength: next.quality === 'high' ? 0.72 : 0.45,
      chromaticAberration: !next.reducedMotion,
      qualityScale: next.quality === 'high' ? 1.0 : next.quality === 'medium' ? 0.85 : 0.72,
    });
    if (menu.screen === 'none') {
      syncHudVisibility(true);
    }
  };

  let latestInput: InputSnapshot = inputManager.consumeSnapshot(0);
  let smoothedFps = 60;
  let smoothedFrameMs = 16.67;
  let nextEventTimer = level.night.eventMaxSeconds;
  let testEventCycle = 0;
  let simTime = 0;
  let visualTime = 0;
  let muted = false;
  let currentTension = 0;
  let playerMoveSpeed = 0;
  let footstepTimer = 0;
  let breathTimer = 0;
  let heartbeatTimer = 0;
  let entityStepTimer = 0;
  let prevStalkerState = '';
  let prevStalkerFlickerBurst = false;
  let prevLurkerState = '';
  let prevMimicState = '';
  let prevEvent = 'none';
  let prevBlackout = false;
  let micLevel = 0;
  let micDecibels = 34;
  let micAlertTimer = 0;
  let capturedSnapshotUrl: string | null = null;
  let catchElapsedForSnap = 0;
  let captureSnapshotNextFrame = false;
  let tutMoved = false;
  let tutFlashlight = false;
  let tutInteracted = false;
  let tutFroze = false;
  let wasPointerLocked = false;
  let shiftElapsedSeconds = 0;
  let shiftBlackouts = 0;
  let shiftFreezes = 0;
  let cctvMotionDetected = false;
  let sputteringRoomId: string | null = null;
  let latestThreats: Vec3Like[] = [];

  // Hold-to-Interact state (Generator Refuel 1.6s, Breaker Install 1.6s, Door Slow Peek 0.32s)
  let holdTargetKind: 'generator' | 'breaker' | 'door' | null = null;
  let holdTargetId = '';
  let holdTimer = 0;
  let doorPeekHandled = false;
  let doorPressDoorId: string | null = null;

  // Door-pounding visual rattle decay map
  const doorPoundShake = new Map<string, number>();

  const loadNight = (nightNumber: number, seed = activeSeed): void => {
    currentNight = nightNumber;
    activeSeed = seed;
    sceneManager.scene.remove(builtLevel.group);
    builtLevel.dispose();
    sceneManager.scene.remove(lightDebugView.mesh);
    lightDebugView.dispose();

    level = createFacilityLevel(currentNight, activeSeed);
    builtLevel = buildLevelScene(level, maxAniso);
    builtLevel.wetReflector.setQuality(settings.quality);
    sceneManager.scene.add(builtLevel.group);
    mimicVisual.setSharedCrateMaterial(builtLevel.crateMaterial);

    aiDirector = new AiDirector(`${activeSeed}-night-${currentNight}`);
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

    noiseSystem.clear();
    flareSystem.reset(3);
    hidingSystem.reset();
    catchSequence.reset();
    cameraDolly.cancel();
    wristTablet.setOpen(false);
    doorPoundShake.clear();
    holdTargetKind = null;
    holdTimer = 0;
    doorPressDoorId = null;
    doorPeekHandled = false;
    sputteringRoomId = null;
    sceneManager.camera.fov = 72;
    sceneManager.camera.updateProjectionMatrix();
    sceneManager.refreshLightCounts();

    nextEventTimer = eventRng.range(level.night.eventMinSeconds, level.night.eventMaxSeconds);
    prevStalkerState = '';
    prevStalkerFlickerBurst = false;
    prevLurkerState = '';
    prevMimicState = '';
    prevEvent = 'none';
    prevBlackout = false;
    micCapture.meter.reset();
    micLevel = 0;
    micDecibels = 34;
    micAlertTimer = 0;
    capturedSnapshotUrl = null;
    catchElapsedForSnap = 0;
    captureSnapshotNextFrame = false;
    clipRecorder.clearClip();
    shiftElapsedSeconds = 0;
    shiftBlackouts = 0;
    shiftFreezes = 0;
    cctv.close();
    cctvOverlay.setVisible(false);
    lockerOverlay.style.display = 'none';
    graceTimer.reset(5.0);
    tutMoved = false;
    tutFlashlight = false;
    tutInteracted = false;
    tutFroze = false;
    tutorial.reset(currentNight === 1);
  };

  const beginShiftRecording = (): void => {
    clipRecorder.start(sceneManager.domElement, audio.getCaptureStream());
  };

  const toggleRealMicMode = (enable: boolean): void => {
    if (enable) {
      menu.setMicStatus('requesting', true);
      void micCapture.enable().then((status) => {
        const enabledNow = status === 'active';
        settings = { ...settings, micEnabled: enabledNow };
        saveSettings(settings);
        menu.setMicStatus(status, enabledNow);
      });
    } else {
      micCapture.disable();
      settings = { ...settings, micEnabled: false };
      saveSettings(settings);
      menu.setMicStatus('off', false);
    }
  };

  const menu = new MenuSystem(
    settings,
    {
      onStartNewGame: () => {
        audio.resume();
        clearSave();
        currentSave = null;
        menu.setContinueNight(null, {});
        loadNight(urlShift.night ?? 1, urlShift.seed ?? 'power-cut-shift');
        beginShiftRecording();
        menu.showNone();
        syncHudVisibility(true);
        inputManager.requestPointerLock();
      },
      onContinueGame: () => {
        audio.resume();
        loadNight(currentSave?.currentNight ?? 1, currentSave?.seed ?? 'power-cut-shift');
        beginShiftRecording();
        menu.showNone();
        syncHudVisibility(true);
        inputManager.requestPointerLock();
      },
      onStartCustomShift: (nightNumber: number, seed: string) => {
        audio.resume();
        loadNight(nightNumber, seed);
        beginShiftRecording();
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
        beginShiftRecording();
        menu.showNone();
        syncHudVisibility(true);
        inputManager.requestPointerLock();
      },
      onNextNight: () => {
        audio.resume();
        loadNight(Math.min(4, currentNight + 1));
        beginShiftRecording();
        menu.showNone();
        syncHudVisibility(true);
        inputManager.requestPointerLock();
      },
      onQuitToMain: () => {
        if (document.pointerLockElement) {
          document.exitPointerLock();
        }
        clipRecorder.stop();
        cctv.close();
        cctvOverlay.setVisible(false);
        cameraDolly.cancel();
        wristTablet.setOpen(false);
        hidingSystem.reset();
        catchSequence.reset();
        menu.showMain();
        syncHudVisibility(false);
      },
      onSettingsChange: applySettings,
      onToggleMicMode: toggleRealMicMode,
      onDownloadDeathClip: () => {
        const cleanSeed = activeSeed.replace(/[^a-z0-9_-]/gi, '_');
        clipRecorder.downloadLatestClip(`power-cut-n${currentNight}-${cleanSeed}.webm`);
      },
      onCloseMemo: () => {
        menu.showNone();
        syncHudVisibility(true);
        inputManager.requestPointerLock();
      },
      onUiHover: () => {
        audio.playUiHover();
      },
      onUiConfirm: () => {
        audio.resume();
        audio.playUiConfirm();
      },
    },
    currentSave?.currentNight ?? null,
    currentSave?.bestGrades ?? {},
  );

  applySettings(settings);
  syncHudVisibility(false);
  stalkerVisual.group.visible = stalker !== null;
  lurkerVisual.group.visible = lurker !== null;
  mimicVisual.group.visible = mimic !== null;
  lightEaterVisual.group.visible = lightEater !== null;

  sceneManager.domElement.addEventListener('click', () => {
    if (
      menu.screen === 'none' &&
      !cctv.isActive() &&
      !catchSequence.isActive() &&
      !cameraDolly.isActive()
    ) {
      audio.resume();
      inputManager.requestPointerLock();
    }
  });

  inputManager.onPointerLockChange((locked) => {
    if (locked) {
      wasPointerLocked = true;
      controlHintPill.style.display = 'none';
    } else {
      if (
        wasPointerLocked &&
        menu.screen === 'none' &&
        !cctv.isActive() &&
        !catchSequence.isActive() &&
        !cameraDolly.isActive()
      ) {
        menu.showPause();
        syncHudVisibility(false);
      } else if (menu.screen === 'none') {
        syncHudVisibility(true);
      }
      wasPointerLocked = false;
    }
  });

  const raycaster = new THREE.Raycaster();
  raycaster.far = 2.65;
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
      lockerId?: string;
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
        openFraction: door.openFraction ?? (door.isOpen ? 1 : 0),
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
    if (data.interactableType === 'locker' && data.lockerId) {
      return {
        kind: 'locker',
        lockerId: data.lockerId,
        label: data.label ?? 'Maintenance Locker',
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
    active: flashlight.isOn && !hidingSystem.isHiding(),
    origin: player.getEyePosition(),
    direction: player.getLookDirection(),
    range: flashlight.range,
    cosHalfAngle: flashlight.cosHalfAngle,
    intensity: flashlight.intensity,
    strobeBurst: flashlight.isStrobeActive,
  });

  let latestPower = level.powerGrid.getSnapshot();
  let catchGlitch = 0;
  let catchDamageFlash = 0;

  const openCctvWithDolly = (): void => {
    wristTablet.setOpen(false);
    audio.playSwitchClick();
    if (settings.reducedMotion) {
      cctv.open(true);
      cctvOverlay.setVisible(true);
      syncHudVisibility(true);
      return;
    }
    const eye = player.getEyePosition();
    const dir = player.getLookDirection();
    const fromLook = { x: eye.x + dir.x * 3, y: eye.y + dir.y * 3, z: eye.z + dir.z * 3 };
    const screenLook = {
      x: level.terminal.x,
      y: level.terminal.y + 0.05,
      z: level.terminal.z + 0.08,
    };
    const closePos = {
      x: level.terminal.x,
      y: level.terminal.y + 0.08,
      z: level.terminal.z + 0.44,
    };
    cameraDolly.start(eye, fromLook, closePos, screenLook, 0.36, () => {
      cctv.open(true);
      cctvOverlay.setVisible(true);
      syncHudVisibility(true);
    });
    syncHudVisibility(true);
  };

  const closeCctvWithDolly = (): void => {
    cctv.close();
    cctvOverlay.setVisible(false);
    audio.playSwitchClick();
    if (settings.reducedMotion) {
      syncHudVisibility(true);
      return;
    }
    const eye = player.getEyePosition();
    const dir = player.getLookDirection();
    const toLook = { x: eye.x + dir.x * 3, y: eye.y + dir.y * 3, z: eye.z + dir.z * 3 };
    const screenLook = {
      x: level.terminal.x,
      y: level.terminal.y + 0.05,
      z: level.terminal.z + 0.08,
    };
    const closePos = {
      x: level.terminal.x,
      y: level.terminal.y + 0.08,
      z: level.terminal.z + 0.44,
    };
    cameraDolly.start(closePos, screenLook, eye, toLook, 0.32, () => {
      syncHudVisibility(true);
    });
    syncHudVisibility(true);
  };

  const buildReport = (
    outcome: 'SURVIVED' | 'TERMINATED',
    grade: string,
    causeOfDeath?: string,
  ): IncidentReportData => ({
    outcome,
    nightNumber: currentNight,
    seed: activeSeed,
    grade,
    elapsedSeconds: shiftElapsedSeconds,
    fuelRemainingPercent: latestPower.fuelPercent,
    freezesTriggered: shiftFreezes,
    blackoutsCount: shiftBlackouts,
    causeOfDeath,
    snapshotDataUrl: capturedSnapshotUrl,
    peakMicDb: micCapture.isActive() ? micCapture.meter.getPeakDecibels() : null,
  });

  const startCatch = (killer: 'stalker' | 'lurker' | 'mimic', entityPos: Vec3Like): void => {
    if (catchSequence.isActive()) return;
    cctv.close();
    cctvOverlay.setVisible(false);
    cameraDolly.cancel();
    wristTablet.setOpen(false);
    hidingSystem.reset();
    syncHudVisibility(false);
    capturedSnapshotUrl = null;
    catchElapsedForSnap = 0;
    captureSnapshotNextFrame = false;
    audio.playCatchStinger();
    catchSequence.start(killer, entityPos);
  };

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

      if (menu.screen === 'memo') {
        if (latestInput.interactPressed || latestInput.pausePressed) {
          menu.showNone();
          syncHudVisibility(true);
          inputManager.requestPointerLock();
        }
        return;
      }

      if (latestInput.pausePressed) {
        if (cctv.isActive()) {
          closeCctvWithDolly();
          return;
        }
        if (menu.screen === 'none' && !catchSequence.isActive()) {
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
          beginShiftRecording();
          menu.showNone();
          syncHudVisibility(true);
          inputManager.requestPointerLock();
        }
        return;
      }

      if (menu.screen === 'victory') {
        if (latestInput.nextNightPressed && currentNight < 4) {
          loadNight(currentNight + 1);
          beginShiftRecording();
          menu.showNone();
          syncHudVisibility(true);
          inputManager.requestPointerLock();
        } else if (latestInput.restartPressed) {
          loadNight(currentNight);
          beginShiftRecording();
          menu.showNone();
          syncHudVisibility(true);
          inputManager.requestPointerLock();
        }
        return;
      }

      if (menu.isBlockingGameplay()) {
        return;
      }

      if (catchSequence.isActive()) {
        catchElapsedForSnap += dt;
        if (!capturedSnapshotUrl && catchElapsedForSnap >= 0.14) {
          captureSnapshotNextFrame = true;
        }
        const cRes = catchSequence.update(dt, settings.reducedMotion, settings.flickerReduction);
        catchGlitch = cRes.glitch;
        catchDamageFlash = cRes.damageFlash;
        if (cRes.finished) {
          catchGlitch = 0;
          catchDamageFlash = 0;
          sceneManager.camera.fov = 72;
          sceneManager.camera.updateProjectionMatrix();
          if (document.pointerLockElement) document.exitPointerLock();
          menu.showDeath(cRes.killer, buildReport('TERMINATED', 'KIA', cRes.killer), false);
          void clipRecorder.finalizeClip().then((blob) => {
            if (blob && menu.screen === 'death') {
              menu.setDeathClipReady(true);
            }
          });
        }
        return;
      }
      catchGlitch = 0;
      catchDamageFlash = 0;

      // Decay door pound rattle shake
      for (const [dId, val] of doorPoundShake.entries()) {
        const nextVal = Math.max(0, val - dt * 2.2);
        if (nextVal <= 0.01) doorPoundShake.delete(dId);
        else doorPoundShake.set(dId, nextVal);
      }

      // Active CCTV Controls
      if (cctv.isActive()) {
        if (latestInput.interactPressed) {
          closeCctvWithDolly();
        } else {
          if (latestInput.flashlightPressed) {
            cctv.toggleIrFloodlight();
            audio.playSwitchClick();
          }
          if (latestInput.cameraSelectIndex !== null && latestInput.cameraSelectIndex !== undefined) {
            cctv.selectCamera(latestInput.cameraSelectIndex);
            audio.playSwitchClick();
          } else if (latestInput.cctvNextPressed) {
            cctv.nextCamera();
            audio.playSwitchClick();
          } else if (latestInput.cctvPrevPressed) {
            cctv.prevCamera();
            audio.playSwitchClick();
          }
        }
        interactPrompt.setPrompt(null);
        interactPrompt.setHoldProgress(null);
      } else if (hidingSystem.isHiding()) {
        const canHold = latestInput.sprint && !player.isExhausted;
        hidingSystem.setHoldingBreath(canHold);
        if (canHold) {
          player.drainStamina(22 * dt);
        }
        if (latestInput.interactPressed) {
          const exitPos = hidingSystem.exit();
          player.setFeetPosition(exitPos);
          audio.playLockerDoor(false);
          subtitles.push('[Exited Maintenance Locker]', 1.4);
          syncHudVisibility(true);
        }
        interactPrompt.setHoldProgress(null);
      } else if (!cameraDolly.isActive()) {
        if (latestInput.tabletTogglePressed) {
          wristTablet.toggle();
          audio.playSwitchClick();
        }
        if (latestInput.flashlightPressed) {
          flashlight.toggle();
          audio.playSwitchClick();
          tutFlashlight = true;
        }
        if (latestInput.strobePressed) {
          if (flashlight.triggerStrobeBurst()) {
            audio.playStrobeDischarge();
            particles.emitSparks(player.getEyePosition(), 10);
            subtitles.push('[FLASHLIGHT STROBE OVERLOAD (-15%)]', 1.8);
          } else if (flashlight.batteryPercent < 15) {
            subtitles.push('[Strobe requires 15% flashlight battery]', 1.5);
          }
        }
        if (latestInput.flarePressed) {
          const thrown = flareSystem.throwFlare(player.getEyePosition(), player.getLookDirection());
          if (thrown) {
            firstPersonRig.triggerFlareThrow();
            audio.playFlareIgnite({ x: thrown.x, y: thrown.y, z: thrown.z });
            noiseSystem.emit({ x: thrown.x, y: thrown.y, z: thrown.z }, 9.5, 'flare', 0.85, 3.2);
            subtitles.push(`[Emergency Flare lit (${flareSystem.flaresRemaining} left)]`, 1.8);
          } else {
            subtitles.push('[No Emergency Flares remaining]', 1.5);
          }
        }
      }

      if (latestInput.powerEventTestPressed) {
        if (testEventCycle === 0) level.powerGrid.triggerEvent('brownout', 8);
        else if (testEventCycle === 1) level.powerGrid.triggerEvent('surge', 8);
        else level.powerGrid.update(999);
        testEventCycle = (testEventCycle + 1) % 3;
      }

      graceTimer.update(dt);
      noiseSystem.update(dt);
      flareSystem.update(dt, level.colliders);

      if (micAlertTimer > 0) {
        micAlertTimer = Math.max(0, micAlertTimer - dt);
      }
      if (micCapture.isActive()) {
        const micSample = micCapture.sample(dt);
        micLevel = micSample.level;
        micDecibels = micSample.decibels;
        if (micSample.triggered) {
          micAlertTimer = 0.85;
          const voiceOrigin = player.getFeetPosition();
          noiseSystem.emit(
            voiceOrigin,
            micSample.noiseRadius,
            'voice',
            micSample.noiseIntensity,
            5.2,
          );
          subtitles.push(
            `[VOICE HEARD (${micSample.decibels} dB) — SOMETHING TURNED TOWARD YOU]`,
            1.9,
          );
        }
      } else {
        micLevel = 0;
        micDecibels = 34;
      }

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
      if (!cctv.isActive() && !hidingSystem.isHiding() && !cameraDolly.isActive()) {
        player.update(dt, latestInput, level.colliders);
      }
      const postFeet = player.getFeetPosition();
      const movedDist = Math.hypot(postFeet.x - prevFeet.x, postFeet.z - prevFeet.z);
      playerMoveSpeed = dt > 0 ? movedDist / dt : 0;

      if (movedDist > 0.005) {
        tutMoved = true;
        footstepTimer -= dt;
        if (footstepTimer <= 0) {
          const isSprinting = latestInput.sprint && !player.crouching && !player.isExhausted;
          audio.playFootstep(isSprinting, player.crouching);
          if (isSprinting) {
            noiseSystem.emit(postFeet, 9.5, 'sprint', 0.9, 3.2);
          }
          footstepTimer = player.crouching ? 0.56 : isSprinting ? 0.3 : 0.44;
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

      // Contextual Interactions + Hold-to-Refuel / Hold-to-Install / Amnesia Slow Door Peek
      const objSnap = level.objectives.getSnapshot();
      const targeted =
        cctv.isActive() || hidingSystem.isHiding() || cameraDolly.isActive()
          ? null
          : getTargetedInteractable();
      const interactHeld = Boolean(latestInput.interactHeld);

      if (!interactHeld && doorPressDoorId) {
        // Released E quickly -> execute standard full door open/close toggle!
        if (!doorPeekHandled) {
          graceTimer.cancel();
          const res = toggleDoor(level, doorPressDoorId);
          if (res.door) {
            if (res.unlockedNow) firstPersonRig.triggerKeycardSwipe();
            audio.playDoorClunk(res.door.isOpen);
            noiseSystem.emit({ x: res.door.x, y: 1, z: res.door.z }, 11.0, 'door', 1.0, 4.0);
            subtitles.push(`[Door ${res.door.isOpen ? 'opened' : 'closed'}]`, 1.4);
            tutInteracted = true;
          }
        }
        doorPressDoorId = null;
        doorPeekHandled = false;
      }

      let activeHoldProgress: number | null = null;
      let activeHoldKindForRig: 'refuel' | 'breaker' | null = null;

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
          } else if (targeted.isOpen) {
            interactPrompt.setPrompt(`[E] Close ${targeted.label}`);
            if (latestInput.interactPressed) {
              graceTimer.cancel();
              const res = toggleDoor(level, targeted.doorId);
              if (res.door) {
                audio.playDoorClunk(false);
                noiseSystem.emit({ x: res.door.x, y: 1, z: res.door.z }, 11.0, 'door', 1.0, 4.0);
                subtitles.push('[Door closed]', 1.4);
                tutInteracted = true;
              }
            }
          } else {
            const isPeeked = targeted.openFraction > 0.1;
            interactPrompt.setPrompt(
              isPeeked
                ? `[Tap E] Open ${targeted.label}  |  [Hold E] Close Peek`
                : `[Tap E] Open ${targeted.label}  |  [Hold E] Peek Silently`,
            );
            if (latestInput.interactPressed) {
              doorPressDoorId = targeted.doorId;
              doorPeekHandled = false;
              holdTargetKind = 'door';
              holdTargetId = targeted.doorId;
              holdTimer = 0;
            } else if (
              interactHeld &&
              doorPressDoorId === targeted.doorId &&
              !doorPeekHandled
            ) {
              holdTimer += dt;
              activeHoldProgress = Math.min(1, holdTimer / 0.34);
              if (holdTimer >= 0.34) {
                graceTimer.cancel();
                const res = peekDoor(level, targeted.doorId);
                if (res.door) {
                  audio.playLockerDoor(res.peeked);
                  noiseSystem.emit({ x: res.door.x, y: 1, z: res.door.z }, 2.2, 'door', 0.25, 1.5);
                  subtitles.push(
                    res.peeked ? '[Door cracked open silently]' : '[Door eased shut]',
                    1.5,
                  );
                  tutInteracted = true;
                }
                doorPeekHandled = true;
                holdTimer = 0;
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
              openCctvWithDolly();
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
        } else if (targeted.kind === 'locker') {
          interactPrompt.setPrompt(`[E] Hide in ${targeted.label}`);
          if (latestInput.interactPressed) {
            const lk = FACILITY_LOCKERS.find((l) => l.id === targeted.lockerId);
            if (lk) {
              wristTablet.setOpen(false);
              hidingSystem.enter(lk, postFeet);
              audio.playLockerDoor(true);
              subtitles.push('[Hidden in Maintenance Locker]', 1.6);
              syncHudVisibility(true);
              tutInteracted = true;
            }
          }
        } else if (targeted.kind === 'memo') {
          interactPrompt.setPrompt(`[E] Inspect ${targeted.label}`);
          if (latestInput.interactPressed) {
            const memo = level.memos.find((m) => m.id === targeted.memoId);
            if (memo) {
              memo.read = true;
              audio.playPickupChime();
              if (document.pointerLockElement) document.exitPointerLock();
              menu.showMemo(memo.title, memo.body);
              syncHudVisibility(false);
              tutInteracted = true;
            }
          }
        } else if (targeted.kind === 'generator') {
          interactPrompt.setPrompt(`[Hold E] Refuel ${targeted.label} (+30%)`);
          if (interactHeld) {
            if (holdTargetKind !== 'generator') {
              holdTargetKind = 'generator';
              holdTargetId = 'gen';
              holdTimer = 0;
            }
            holdTimer += dt;
            activeHoldProgress = Math.min(1, holdTimer / 1.6);
            activeHoldKindForRig = 'refuel';
            if (holdTimer >= 1.6) {
              holdTimer = 0;
              level.powerGrid.refuel(30);
              audio.playPickupChime();
              particles.emitSparks({ x: 11.4, y: 1.4, z: -6.0 }, 16);
              noiseSystem.emit({ x: 12.2, y: 1, z: -6.0 }, 13.0, 'generator', 1.1, 4.5);
              subtitles.push('[Generator refueled (+30%)]', 1.6);
              tutInteracted = true;
            }
          } else {
            holdTimer = 0;
          }
        } else if (targeted.kind === 'pickup') {
          interactPrompt.setPrompt(`[E] Pick up ${targeted.label}`);
          if (latestInput.interactPressed) {
            const picked = level.objectives.collectItem(targeted.itemId);
            if (picked?.kind === 'battery') {
              flashlight.recharge(35);
            } else if (picked?.kind === 'keycard') {
              firstPersonRig.triggerKeycardSwipe();
            } else if (picked?.kind === 'fuse') {
              firstPersonRig.triggerFuseAction();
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
              `[Hold E] Install Fuse (${bSnap.installedFuses}/${bSnap.requiredFuses})`,
            );
            if (interactHeld) {
              if (holdTargetKind !== 'breaker') {
                holdTargetKind = 'breaker';
                holdTargetId = 'breaker';
                holdTimer = 0;
              }
              holdTimer += dt;
              activeHoldProgress = Math.min(1, holdTimer / 1.6);
              activeHoldKindForRig = 'breaker';
              if (holdTimer >= 1.6) {
                holdTimer = 0;
                level.objectives.insertFusesIntoBreaker();
                firstPersonRig.triggerFuseAction();
                audio.playPickupChime();
                particles.emitSparks(
                  {
                    x: level.objectives.breaker.x,
                    y: level.objectives.breaker.y + 0.1,
                    z: level.objectives.breaker.z - 0.15,
                  },
                  24,
                );
                noiseSystem.emit(level.objectives.breaker, 13.5, 'breaker', 1.2, 5.0);
                subtitles.push('[Fuse installed in Main Breaker]', 1.8);
                tutInteracted = true;
              }
            } else {
              holdTimer = 0;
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
        holdTargetKind = null;
        holdTargetId = '';
        holdTimer = 0;
      }

      if (holdTargetId === '' && holdTargetKind !== null) {
        holdTargetKind = null;
      }
      interactPrompt.setHoldProgress(activeHoldProgress);

      latestPower = level.powerGrid.update(graceTimer.isActive() ? 0 : dt);
      syncLightingFromPower(level);

      if (cctv.isActive() && !(level.powerGrid.getConsumer(level.terminal.id)?.active ?? false)) {
        cctv.close();
        cctvOverlay.setVisible(false);
        syncHudVisibility(true);
        subtitles.push('[CCTV Signal Lost — Terminal Unpowered]', 2.2);
      }

      if (latestPower.isBlackout && !prevBlackout) {
        shiftBlackouts += 1;
        audio.playBlackoutDrop();
        particles.emitSparks({ x: 0, y: 3.1, z: -6.0 }, 24);
        subtitles.push('[Power Grid Blackout — Generator Empty]', 3.0);
      } else if (latestPower.activeEvent !== prevEvent && latestPower.activeEvent !== 'none') {
        particles.emitSparks({ x: 0, y: 3.1, z: -6.0 }, 20);
        subtitles.push(
          latestPower.activeEvent === 'brownout'
            ? '[Electrical Brownout — Capacity Reduced]'
            : '[Power Surge — High Load]',
          2.6,
        );
      }
      prevBlackout = latestPower.isBlackout;
      prevEvent = latestPower.activeEvent;

      // 2-Brain AI Director pacing & eerie micro-scares
      const directorTick = aiDirector.update(dt, currentTension, latestPower.isBlackout);
      sputteringRoomId = settings.flickerReduction ? null : directorTick.sputteringRoomId;
      if (directorTick.microScare && directorTick.microScare.kind !== 'light_sputter') {
        audio.playMicroScare(directorTick.microScare.kind, directorTick.microScare.position);
      }

      const beam = getCurrentFlashlightBeam();
      const cctvIrBeam = cctv.getActiveIrBeam();
      const flareZones = flareSystem.getLightZones();
      const eye = player.getEyePosition();
      const lookDir = player.getLookDirection();
      const isHidden = hidingSystem.isHiding();

      const sNoise = stalker ? noiseSystem.queryLoudestHeard(stalker.getSnapshot()) : null;
      const lNoise = lurker ? noiseSystem.queryLoudestHeard(lurker.getSnapshot()) : null;

      stalker?.update(dt, postFeet, level.navGrid, level.lightState, beam, cctvIrBeam, {
        pointLights: flareZones,
        noiseTarget: sNoise,
        playerHidden: isHidden,
        doors: level.doors,
        speedMultiplier: directorTick.stalkerSpeedMultiplier,
      });
      lurker?.update(dt, postFeet, level.navGrid, level.lightState, beam, cctvIrBeam, {
        pointLights: flareZones,
        noiseTarget: lNoise,
        playerHidden: isHidden,
      });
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
        flareZones,
        isHidden,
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
          const occ = computeAudioOcclusion(eye, sSnap, level.colliders);
          audio.playFreezeCut(sSnap, occ);
          particles.emitFrostBurst(sSnap, 16);
          subtitles.push('[Stalker frozen in light]', 1.6);
          tutFroze = true;
        }
        if (sSnap.flickerBurstActive && !prevStalkerFlickerBurst) {
          const occ = computeAudioOcclusion(eye, sSnap, level.colliders);
          audio.playFlickerSnap(sSnap, occ);
        }
        prevStalkerFlickerBurst = sSnap.flickerBurstActive;
        // Door-Pounding impact feedback (shake + lock sparks + fuel drain + occluded steel bang!)
        if (sSnap.justPoundedDoorId) {
          const poundedDoor = level.doors.find((d) => d.id === sSnap.justPoundedDoorId);
          if (poundedDoor) {
            doorPoundShake.set(poundedDoor.id, 1.0);
            const doorPos = { x: poundedDoor.x, y: 1.4, z: poundedDoor.z };
            const occ = computeAudioOcclusion(eye, doorPos, level.colliders);
            audio.playDoorPound(doorPos, occ);
            particles.emitSparks(doorPos, 18);
            level.powerGrid.drainFuel(0.8);
            subtitles.push(`[BANG! Something is pounding ${poundedDoor.label}!]`, 2.0);
          }
        }
        prevStalkerState = sSnap.state;
      }
      if (lSnap) {
        threats.push({ x: lSnap.x, y: lSnap.y, z: lSnap.z });
        if (lSnap.state === 'frozen' && prevLurkerState !== 'frozen') {
          shiftFreezes += 1;
          const occ = computeAudioOcclusion(eye, lSnap, level.colliders);
          audio.playFreezeCut(lSnap, occ);
          particles.emitFrostBurst(lSnap, 14);
          subtitles.push('[Lurker frozen in light]', 1.6);
          tutFroze = true;
        }
        prevLurkerState = lSnap.state;
      }
      if (mSnap) {
        threats.push({ x: mSnap.x, y: mSnap.y, z: mSnap.z });
        if (mSnap.state === 'frozen' && prevMimicState !== 'frozen') {
          shiftFreezes += 1;
          const occ = computeAudioOcclusion(eye, mSnap, level.colliders);
          audio.playFreezeCut(mSnap, occ);
          particles.emitFrostBurst(mSnap, 12);
          tutFroze = true;
        }
        prevMimicState = mSnap.state;
      }
      if (eSnap) {
        threats.push({ x: eSnap.x, y: eSnap.y, z: eSnap.z });
        if (eSnap.isDraining && Math.random() < 0.15) {
          particles.emitSparks({ x: eSnap.x, y: 2.8, z: eSnap.z }, 5);
        }
      }
      latestThreats = threats;

      cctvMotionDetected = false;
      if (cctv.isActive()) {
        const activeCam = cctv.getCurrentCamera();
        const camRoom = level.rooms.find((r) => r.id === activeCam.roomId);
        if (camRoom) {
          cctvMotionDetected = threats.some(
            (t) =>
              t.x >= camRoom.minX &&
              t.x <= camRoom.maxX &&
              t.z >= camRoom.minZ &&
              t.z <= camRoom.maxZ,
          );
        }
        cctvOverlay.update(
          activeCam,
          cctv.isIrFloodlightOn(),
          shiftElapsedSeconds,
          cctvMotionDetected,
        );
      }

      if (sSnap?.caughtPlayer) {
        startCatch('stalker', sSnap);
        return;
      }
      if (lSnap?.caughtPlayer) {
        startCatch('lurker', lSnap);
        return;
      }
      if (mSnap?.caughtPlayer) {
        startCatch('mimic', mSnap);
        return;
      }
      if (level.objectives.getSnapshot().shiftComplete) {
        if (document.pointerLockElement) document.exitPointerLock();
        clipRecorder.stop();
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
        menu.setContinueNight(currentSave.currentNight, currentSave.bestGrades);
        menu.showVictory(
          currentNight,
          currentNight >= 4,
          evaluation.summary,
          buildReport('SURVIVED', evaluation.grade),
        );
        return;
      }

      currentTension = computeThreatTension(postFeet, threats);
      const curRoom = findCurrentRoom(level, postFeet.x, postFeet.z);
      const curRoomLit =
        level.lightState.getRoomLights().find((r) => r.roomId === curRoom.id)?.enabled ?? false;

      audio.updateListener(eye, lookDir);
      audio.updateAtmosphere(
        currentTension,
        !latestPower.isBlackout,
        { x: 12.2, y: 0.9, z: -6.0 },
        curRoomLit,
      );

      if (currentTension > 0.35 && !hidingSystem.getState().holdingBreath) {
        breathTimer -= dt;
        if (breathTimer <= 0) {
          audio.playBreathing(currentTension);
          breathTimer = lerp(2.2, 1.05, currentTension);
        }
      }
      if (currentTension > 0.42) {
        heartbeatTimer -= dt;
        if (heartbeatTimer <= 0) {
          audio.playHeartbeat(currentTension);
          heartbeatTimer = lerp(1.05, 0.42, currentTension);
        }
      }

      entityStepTimer -= dt;
      if (entityStepTimer <= 0) {
        entityStepTimer = 0.48;
        if (sSnap && (sSnap.state === 'hunt' || sSnap.state === 'retreat')) {
          const occ = computeAudioOcclusion(eye, sSnap, level.colliders);
          audio.playEntityStep('stalker', sSnap, occ);
          if (currentTension > 0.45) subtitles.push('[Heavy footsteps in the dark]', 1.1);
        }
        if (lSnap && (lSnap.state === 'hunt' || lSnap.state === 'retreat')) {
          const occ = computeAudioOcclusion(eye, lSnap, level.colliders);
          audio.playEntityStep('lurker', lSnap, occ);
          if (currentTension > 0.45) subtitles.push('[Rapid skittering nearby]', 1.1);
        }
        if (mSnap && mSnap.state === 'stalk') {
          const occ = computeAudioOcclusion(eye, mSnap, level.colliders);
          audio.playEntityStep('mimic', mSnap, occ);
        }
        if (
          eSnap &&
          (eSnap.state === 'seek_light' || eSnap.state === 'lured' || eSnap.state === 'draining')
        ) {
          const occ = computeAudioOcclusion(eye, eSnap, level.colliders);
          audio.playEntityStep('lightEater', eSnap, occ);
        }
      }

      tutorial.update(dt, {
        moved: tutMoved,
        usedFlashlight: tutFlashlight,
        interacted: tutInteracted,
        frozeEntity: tutFroze,
      });
      menu.setTutorialPrompt(
        cctv.isActive() || hidingSystem.isHiding() || settings.immersiveHud
          ? null
          : tutorial.getCurrentPrompt(),
      );
      subtitles.update(dt);

      const effectiveDim = settings.flickerReduction
        ? latestPower.isBlackout
          ? 0
          : Math.max(0.65, latestPower.lightDimFactor)
        : latestPower.lightDimFactor;

      const viewerPos = cctv.isActive() ? cctv.getCurrentCamera().position : postFeet;
      builtLevel.update(dt, effectiveDim, simTime, {
        viewerPos,
        maxRoomShadowLights: sceneManager.maxRoomShadowLights,
        powerSnapshot: latestPower,
        isBlackout: latestPower.isBlackout,
        doorPoundShake,
        roomLightFlickerRoomId: sputteringRoomId,
        onShadowConfigChanged: () => {
          sceneManager.refreshLightCounts();
        },
      });
      sceneManager.syncAtmospherePower(effectiveDim, latestPower.isBlackout, cctv.isActive());
      lightDebugView.update(level.lightState, level.navGrid, beam);

      const roomStates = level.lightState.getRoomLights().map((l) => ({
        code: ROOM_CODES[l.roomId] ?? 'SEC',
        lit: l.enabled && !latestPower.isBlackout,
      }));
      powerHud.update(latestPower, flashlight.batteryPercent, flashlight.isOn, {
        staminaPercent: player.staminaPercent,
        isExhausted: player.isExhausted,
        tension: currentTension,
        elapsedTime: simTime,
        flaresRemaining: flareSystem.flaresRemaining,
        strobeReady: flashlight.strobeReady,
        strobeCooldown: flashlight.strobeCooldownRemaining,
        roomStates,
        hiding: isHidden,
      });
      bodycamOverlay.update({
        elapsedSeconds: shiftElapsedSeconds,
        nightNumber: currentNight,
        roomCode: ROOM_CODES[curRoom.id] ?? 'COR',
        micStatus: micCapture.getStatus(),
        micLevel,
        micDecibels,
        micAlertActive: micAlertTimer > 0,
        recordingClip: clipRecorder.isRunning(),
      });
      objectivesHud.update(level.objectives.getSnapshot(), level.night);

      // Update UV fluorescent wall messages (revealed by UV hold [U] or Strobe Burst!)
      const uvBeamActive =
        flashlight.isOn && (Boolean(latestInput.uvHeld) || flashlight.isStrobeActive);
      uvSecrets.update(dt, eye, lookDir, uvBeamActive);

      // Keep rig informed of continuous hold-action animation
      if (activeHoldKindForRig) {
        firstPersonRig.update(0, visualTime, sceneManager.camera, {
          visible: true,
          flashlightOn: flashlight.isOn,
          intensity: flashlight.intensity,
          batteryPercent: flashlight.batteryPercent,
          strobeActive: flashlight.isStrobeActive,
          uvActive: Boolean(latestInput.uvHeld),
          moveSpeed: playerMoveSpeed,
          crouching: player.crouching,
          reducedMotion: settings.reducedMotion,
          holdActionKind: activeHoldKindForRig,
          holdActionProgress: activeHoldProgress ?? 0,
        });
      }
    },
    onRender: (alpha: number, frameDt: number) => {
      const clampedDt = Math.min(0.05, frameDt);
      visualTime += clampedDt;

      const effectiveDim = settings.flickerReduction
        ? latestPower.isBlackout
          ? 0
          : Math.max(0.65, latestPower.lightDimFactor)
        : latestPower.lightDimFactor;

      // Live 3D Cinematic Main Menu Showcase Mode
      if (menu.screen === 'main') {
        const backdrop = menuBackdropCamera.update(
          sceneManager.camera,
          visualTime,
          settings.reducedMotion,
          settings.flickerReduction,
        );
        builtLevel.update(clampedDt, backdrop.corridorDimFactor, visualTime, {
          viewerPos: { x: 0, y: 1.5, z: -1 },
          maxRoomShadowLights: sceneManager.maxRoomShadowLights,
          powerSnapshot: latestPower,
          isBlackout: false,
        });
        sceneManager.syncAtmospherePower(backdrop.corridorDimFactor, false, false);

        spotLight.intensity = 0;
        volumetricBeam.visible = false;
        cctvIrLight.intensity = 0;
        catchRimLight.intensity = 0;
        firstPersonRig.root.visible = false;
        wristTablet.root.visible = false;

        if (backdrop.stalkerCameo) {
          stalkerVisual.group.visible = true;
          stalkerVisual.sync(backdrop.stalkerCameo, visualTime, sceneManager.camera.position);
        } else {
          stalkerVisual.group.visible = false;
        }
        lurkerVisual.group.visible = false;
        mimicVisual.group.visible = false;
        lightEaterVisual.group.visible = false;

        particles.update(
          clampedDt,
          visualTime,
          sceneManager.camera.position,
          { x: -0.3, y: -0.1, z: -0.95 },
          0,
          true,
          backdrop.corridorDimFactor,
        );

        builtLevel.wetReflector.updateReflection(
          sceneManager.renderer,
          sceneManager.scene,
          sceneManager.camera,
          visualTime,
          backdrop.corridorDimFactor,
        );

        postProcess.render(
          visualTime,
          0.18,
          () => {
            sceneManager.recordSceneRenderStats();
          },
          () => {
            sceneManager.render();
          },
          { flickerSafe: settings.flickerReduction },
        );
        return;
      }

      // Restore normal entity visibility
      stalkerVisual.group.visible = stalker !== null;
      lurkerVisual.group.visible = lurker !== null;
      mimicVisual.group.visible = mimic !== null;
      lightEaterVisual.group.visible = lightEater !== null;

      const pose = player.getInterpolatedPose(alpha);
      const uvHeld = Boolean(latestInput.uvHeld);

      if (catchSequence.isActive()) {
        const cState = catchSequence.update(0, settings.reducedMotion, settings.flickerReduction);
        sceneManager.camera.position.set(
          pose.x + cState.shakeX,
          pose.y + cState.shakeY,
          pose.z,
        );
        sceneManager.camera.lookAt(
          cState.targetLookAt.x,
          cState.targetLookAt.y,
          cState.targetLookAt.z,
        );
        sceneManager.camera.fov = 72 + cState.fovDelta;
        sceneManager.camera.updateProjectionMatrix();

        catchRimLight.position.set(
          (pose.x + cState.targetLookAt.x) * 0.5,
          cState.targetLookAt.y,
          (pose.z + cState.targetLookAt.z) * 0.5,
        );
        catchRimLight.intensity = settings.flickerReduction ? 6 : 14;
        volumetricBeam.visible = false;
        firstPersonRig.root.visible = false;
        wristTablet.root.visible = false;
      } else if (cameraDolly.isActive()) {
        const dPose = cameraDolly.update(clampedDt);
        sceneManager.camera.position.set(dPose.position.x, dPose.position.y, dPose.position.z);
        sceneManager.camera.lookAt(dPose.lookAt.x, dPose.lookAt.y, dPose.lookAt.z);
        volumetricBeam.visible = false;
        firstPersonRig.root.visible = false;
        wristTablet.root.visible = false;
        spotLight.intensity = 0;
        catchRimLight.intensity = 0;
      } else if (cctv.isActive()) {
        const cam = cctv.getCurrentCamera();
        sceneManager.camera.position.set(cam.position.x, cam.position.y, cam.position.z);
        sceneManager.camera.lookAt(cam.lookAt.x, cam.lookAt.y, cam.lookAt.z);
        volumetricBeam.visible = false;
        firstPersonRig.root.visible = false;
        wristTablet.root.visible = false;
        spotLight.intensity = 0;
        catchRimLight.intensity = 0;

        cctvIrLight.position.set(cam.position.x, cam.position.y, cam.position.z);
        cctvIrLight.target.position.set(cam.lookAt.x, cam.lookAt.y, cam.lookAt.z);
        cctvIrLight.intensity = cctv.isIrFloodlightOn() ? 20 : 0;
      } else if (hidingSystem.isHiding()) {
        const hState = hidingSystem.getState();
        sceneManager.camera.position.set(
          hState.cameraPos.x,
          hState.cameraPos.y,
          hState.cameraPos.z,
        );
        sceneManager.camera.rotation.set(0, hState.cameraYaw, 0, 'YXZ');
        spotLight.intensity = 0;
        volumetricBeam.visible = false;
        firstPersonRig.root.visible = false;
        wristTablet.root.visible = false;
        cctvIrLight.intensity = 0;
        catchRimLight.intensity = 0;
      } else {
        const bodycamOn = settings.bodycamMode !== false;
        const handheldRoll =
          bodycamOn && !settings.reducedMotion
            ? Math.sin(visualTime * 1.9) * 0.008 +
              Math.sin(visualTime * 7.2) * Math.min(1, playerMoveSpeed / 4.2) * 0.015 +
              (currentTension > 0.45 ? Math.sin(visualTime * 13.0) * currentTension * 0.012 : 0)
            : 0;
        sceneManager.camera.position.set(pose.x, pose.y, pose.z);
        sceneManager.camera.rotation.set(pose.pitch, pose.yaw, handheldRoll, 'YXZ');
        catchRimLight.intensity = 0;
        cctvIrLight.intensity = 0;

        firstPersonRig.update(clampedDt, visualTime, sceneManager.camera, {
          visible: menu.screen === 'none',
          flashlightOn: flashlight.isOn,
          intensity: flashlight.intensity,
          batteryPercent: flashlight.batteryPercent,
          strobeActive: flashlight.isStrobeActive,
          uvActive: uvHeld,
          moveSpeed: playerMoveSpeed,
          crouching: player.crouching,
          reducedMotion: settings.reducedMotion,
          bodycamMode: bodycamOn,
          holdActionKind:
            holdTargetKind === 'generator'
              ? 'refuel'
              : holdTargetKind === 'breaker'
                ? 'breaker'
                : null,
          holdActionProgress: holdTimer > 0 ? Math.min(1, holdTimer / 1.6) : 0,
        });

        // Update 3D Wrist Blueprint Tablet ([Tab])
        const motionBlips: Vec3Like[] = [
          ...noiseSystem.getActiveEvents().map((e) => ({ x: e.x, y: e.y, z: e.z })),
          ...latestThreats.filter((t) => Math.hypot(t.x - pose.x, t.z - pose.z) < 11),
        ];
        wristTablet.update(
          clampedDt,
          sceneManager.camera,
          {
            level,
            playerPos: player.getFeetPosition(),
            playerYaw: pose.yaw,
            power: latestPower,
            flaresRemaining: flareSystem.flaresRemaining,
            batteryPercent: flashlight.batteryPercent,
            motionBlips,
            elapsedTime: visualTime,
          },
          menu.screen === 'none',
        );

        const anchor = firstPersonRig.getBeamAnchor();
        const cosPitch = Math.cos(pose.pitch);
        const lookX = -Math.sin(pose.yaw) * cosPitch;
        const lookY = Math.sin(pose.pitch);
        const lookZ = -Math.cos(pose.yaw) * cosPitch;

        spotLight.position.set(anchor.position.x, anchor.position.y, anchor.position.z);
        spotLight.target.position.set(
          pose.x + lookX * 5.0,
          pose.y + lookY * 5.0,
          pose.z + lookZ * 5.0,
        );
        spotLight.target.updateMatrixWorld();

        const lightHex = uvHeld ? 0xa855f7 : flashlight.isStrobeActive ? 0xdff8ff : 0xfff5df;
        spotLight.color.setHex(lightHex);
        spotLight.intensity = flashlight.isOn
          ? (uvHeld ? 26 : 44) * flashlight.intensity
          : 0;

        volumetricBeam.visible = flashlight.isOn && flashlight.intensity > 0.1;
        if (volumetricBeam.visible) {
          volumetricBeam.position.copy(anchor.position);
          volumetricBeam.lookAt(spotLight.target.position);
          const uColor = beamMat.uniforms['uColor'];
          const uOp = beamMat.uniforms['uOpacity'];
          const uTime = beamMat.uniforms['uTime'];
          if (uColor) (uColor.value as THREE.Color).setHex(lightHex);
          if (uOp) {
            uOp.value =
              (flashlight.isStrobeActive ? 0.3 : uvHeld ? 0.22 : 0.16) *
              Math.min(1.5, flashlight.intensity);
          }
          if (uTime) uTime.value = visualTime;
        }
      }

      // Sync active Emergency Chemical Flare 3D meshes & crimson lights
      const activeFlares = flareSystem.getActiveFlares();
      for (let i = 0; i < flarePoolVisuals.length; i++) {
        const fv = flarePoolVisuals[i];
        if (!fv) continue;
        const fl = activeFlares[i];
        if (fl) {
          fv.group.visible = true;
          fv.group.position.set(fl.x, fl.y, fl.z);
          if (!fl.resting) {
            fv.group.rotation.y += frameDt * 8;
          }
          const fade = fl.life < 2.0 ? Math.max(0.2, fl.life / 2.0) : 1.0;
          const flicker = settings.flickerReduction
            ? 1.0
            : 0.88 + Math.sin(visualTime * 34 + fl.id) * 0.12;
          fv.light.intensity = 15 * fade * flicker;
          fv.emissiveMat.emissiveIntensity = 4.5 * fade * flicker;
          if (Math.random() < 0.45) {
            particles.emitFlareSmoke({ x: fl.x, y: fl.y, z: fl.z });
          }
        } else {
          fv.group.visible = false;
          fv.light.intensity = 0;
        }
      }

      const beam = getCurrentFlashlightBeam();
      particles.update(
        clampedDt,
        visualTime,
        beam.origin,
        beam.direction,
        beam.active ? beam.intensity : 0,
        !latestPower.isBlackout,
        effectiveDim,
      );

      const stalkerSnap = stalker?.getSnapshot(alpha);
      if (stalkerSnap) {
        stalkerVisual.sync(stalkerSnap, simTime, sceneManager.camera.position);
      }
      if (lurker) lurkerVisual.sync(lurker.getSnapshot(alpha), simTime);
      if (mimic) mimicVisual.sync(mimic.getSnapshot(alpha), simTime);
      if (lightEater) lightEaterVisual.sync(lightEater.getSnapshot(alpha), simTime);

      // Update Live Half-Res Wet Floor Planar Reflections before HDR main pass
      if (!cctv.isActive()) {
        builtLevel.wetReflector.updateReflection(
          sceneManager.renderer,
          sceneManager.scene,
          sceneManager.camera,
          visualTime,
          effectiveDim,
        );
      }

      postProcess.render(
        visualTime,
        currentTension,
        () => {
          sceneManager.recordSceneRenderStats();
        },
        () => {
          sceneManager.render();
        },
        {
          cctvMode: cctv.isActive(),
          cctvInterference: cctvMotionDetected ? 0.65 : 0.08,
          glitch: catchGlitch,
          damageFlash: catchDamageFlash,
          flickerSafe: settings.flickerReduction,
          bodycamMode: settings.bodycamMode !== false && !cctv.isActive(),
          micSpike: micAlertTimer,
        },
      );

      if (captureSnapshotNextFrame) {
        captureSnapshotNextFrame = false;
        try {
          capturedSnapshotUrl = sceneManager.domElement.toDataURL('image/jpeg', 0.88);
        } catch {
          capturedSnapshotUrl = null;
        }
      }

      if (menu.screen === 'none') {
        clipRecorder.tick(clampedDt);
      }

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
        roomName: findCurrentRoom(level, feet.x, feet.z).name,
        flashlightOn: flashlight.isOn,
        flashlightBattery: flashlight.batteryPercent,
        lightDebugOn: lightDebugView.isVisible(),
        stalkerState: stalkerSnap?.state,
        stalkerDist,
        entitiesSummary: `N${currentNight} | Dir:${aiDirector.getPhase()} | L:${lurker?.getSnapshot().state ?? 'off'} | M:${mimic?.getSnapshot().state ?? 'off'}`,
        tension: currentTension,
        postFxOn: postProcess.isEnabled(),
      });
    },
  });

  gameLoop.start();

  window.addEventListener('beforeunload', () => {
    gameLoop.stop();
    clipRecorder.stop();
    micCapture.disable();
    inputManager.dispose();
    bodycamOverlay.dispose();
    debugOverlay.dispose();
    interactPrompt.dispose();
    powerHud.dispose();
    objectivesHud.dispose();
    subtitles.dispose();
    cctvOverlay.dispose();
    menu.dispose();
    audio.dispose();
    postProcess.dispose();
    goboTexture.dispose();
    beamMat.dispose();
    beamGeo.dispose();
    particles.dispose();
    uvSecrets.dispose();
    firstPersonRig.dispose();
    wristTablet.dispose();
    lightDebugView.dispose();
    stalkerVisual.dispose();
    lurkerVisual.dispose();
    mimicVisual.dispose();
    lightEaterVisual.dispose();
    builtLevel.dispose();
    sceneManager.dispose();
    controlHintPill.remove();
    lockerOverlay.remove();
  });

  if ('serviceWorker' in navigator && import.meta.env.PROD) {
    void navigator.serviceWorker
      .register('./sw.js', { updateViaCache: 'none' })
      .then((reg) => reg.update())
      .catch(() => undefined);
  }
}

bootstrap();
