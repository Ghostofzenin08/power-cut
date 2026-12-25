export interface InputSnapshot {
  /** Normalized movement vector: x = strafe [-1..1], y = forward [-1..1] */
  moveX: number;
  moveY: number;
  /** Accumulated look delta in radians-ready pixels since last consume */
  lookDeltaX: number;
  lookDeltaY: number;
  sprint: boolean;
  crouch: boolean;
  interactHeld?: boolean;
  uvHeld?: boolean;
  interactPressed: boolean;
  altInteractPressed: boolean;
  flashlightPressed: boolean;
  flarePressed?: boolean;
  strobePressed?: boolean;
  tabletTogglePressed?: boolean;
  cctvPrevPressed?: boolean;
  cctvNextPressed?: boolean;
  cameraSelectIndex?: number | null;
  restartPressed: boolean;
  nextNightPressed: boolean;
  pausePressed: boolean;
  debugTogglePressed: boolean;
  lightDebugTogglePressed: boolean;
  powerEventTestPressed: boolean;
  postProcessTogglePressed: boolean;
  muteTogglePressed: boolean;
  pointerLocked: boolean;
  gamepadConnected: boolean;
  touchActive: boolean;
}

export interface KeyState {
  forward: boolean;
  backward: boolean;
  left: boolean;
  right: boolean;
  sprint: boolean;
  crouch: boolean;
}

/** Applies radial or axial deadzone to a gamepad axis in [-1, 1]. */
export function applyDeadzone(value: number, deadzone = 0.15): number {
  if (Math.abs(value) < deadzone) return 0;
  const sign = Math.sign(value);
  return (sign * (Math.abs(value) - deadzone)) / (1 - deadzone);
}

/** Computes clamped movement axes from digital key state. */
export function computeDigitalMoveAxes(keys: KeyState): { x: number; y: number } {
  const x = (keys.right ? 1 : 0) - (keys.left ? 1 : 0);
  const y = (keys.forward ? 1 : 0) - (keys.backward ? 1 : 0);
  const len = Math.hypot(x, y);
  if (len > 1) {
    return { x: x / len, y: y / len };
  }
  return { x, y };
}

/**
 * Unified input manager for Keyboard/Mouse (Pointer Lock + Drag Look), Gamepad, and Touch,
 * with latched one-shot tap queuing so quick key taps are never dropped between frames.
 */
export class InputManager {
  private readonly targetElement: HTMLElement;
  private readonly keys: KeyState = {
    forward: false,
    backward: false,
    left: false,
    right: false,
    sprint: false,
    crouch: false,
  };

  private lookDeltaX = 0;
  private lookDeltaY = 0;
  private interactHeldState = false;
  private uvHeldState = false;
  private interactQueued = false;
  private altInteractQueued = false;
  private flashlightQueued = false;
  private flareQueued = false;
  private strobeQueued = false;
  private tabletToggleQueued = false;
  private cctvPrevQueued = false;
  private cctvNextQueued = false;
  private cameraSelectQueued: number | null = null;
  private restartQueued = false;
  private nextNightQueued = false;
  private pauseQueued = false;
  private debugToggleQueued = false;
  private lightDebugToggleQueued = false;
  private powerEventTestQueued = false;
  private postProcessToggleQueued = false;
  private muteToggleQueued = false;
  private isDraggingLook = false;
  private dragLast = { x: 0, y: 0 };
  private pointerLocked = false;

  // Touch state
  private touchEnabled = false;
  private moveTouchId: number | null = null;
  private moveTouchOrigin = { x: 0, y: 0 };
  private touchMove = { x: 0, y: 0 };
  private lookTouchId: number | null = null;
  private lookTouchLast = { x: 0, y: 0 };
  private touchOverlayEl: HTMLElement | null = null;

  // Gamepad edge-trigger state
  private prevGamepadInteract = false;
  private prevGamepadFlashlight = false;
  private prevGamepadFlare = false;
  private prevGamepadStrobe = false;

  private readonly onPointerLockChangeCallbacks = new Set<(locked: boolean) => void>();

  constructor(targetElement: HTMLElement) {
    this.targetElement = targetElement;
    this.touchEnabled = 'ontouchstart' in window || navigator.maxTouchPoints > 0;
    this.bindEvents();
    if (this.touchEnabled) {
      this.createTouchControls();
    }
  }

  requestPointerLock(): void {
    if (document.pointerLockElement !== this.targetElement) {
      void Promise.resolve(this.targetElement.requestPointerLock()).catch(() => undefined);
    }
  }

  onPointerLockChange(cb: (locked: boolean) => void): () => void {
    this.onPointerLockChangeCallbacks.add(cb);
    return () => {
      this.onPointerLockChangeCallbacks.delete(cb);
    };
  }

  isPointerLocked(): boolean {
    return this.pointerLocked;
  }

  /**
   * Samples current input state and consumes accumulated look deltas and latched one-shot presses.
   */
  consumeSnapshot(frameDt = 1 / 60): InputSnapshot {
    const digital = computeDigitalMoveAxes(this.keys);
    let moveX = digital.x;
    let moveY = digital.y;
    let sprint = this.keys.sprint;
    let crouch = this.keys.crouch;

    let lookX = this.lookDeltaX;
    let lookY = this.lookDeltaY;
    this.lookDeltaX = 0;
    this.lookDeltaY = 0;

    if (this.moveTouchId !== null) {
      moveX = Math.max(-1, Math.min(1, moveX + this.touchMove.x));
      moveY = Math.max(-1, Math.min(1, moveY + this.touchMove.y));
    }

    let gamepadConnected = false;
    const gamepads = navigator.getGamepads();
    for (const gp of gamepads) {
      if (!gp || !gp.connected) continue;
      gamepadConnected = true;

      const lx = applyDeadzone(gp.axes[0] ?? 0);
      const ly = applyDeadzone(-(gp.axes[1] ?? 0));
      if (lx !== 0 || ly !== 0) {
        moveX = Math.max(-1, Math.min(1, moveX + lx));
        moveY = Math.max(-1, Math.min(1, moveY + ly));
      }

      const rx = applyDeadzone(gp.axes[2] ?? 0);
      const ry = applyDeadzone(gp.axes[3] ?? 0);
      const gamepadLookSpeed = 900;
      lookX += rx * gamepadLookSpeed * frameDt;
      lookY += ry * gamepadLookSpeed * frameDt;

      const gpInteract = gp.buttons[0]?.pressed ?? false;
      const gpCrouch = gp.buttons[1]?.pressed ?? false;
      const gpFlashlight = gp.buttons[2]?.pressed ?? false;
      const gpFlare = gp.buttons[3]?.pressed ?? false;
      const gpSprint = (gp.buttons[4]?.pressed ?? false) || (gp.buttons[10]?.pressed ?? false);
      const gpStrobe = gp.buttons[5]?.pressed ?? false;

      if (gpInteract && !this.prevGamepadInteract) this.interactQueued = true;
      if (gpFlashlight && !this.prevGamepadFlashlight) this.flashlightQueued = true;
      if (gpFlare && !this.prevGamepadFlare) this.flareQueued = true;
      if (gpStrobe && !this.prevGamepadStrobe) this.strobeQueued = true;

      this.prevGamepadInteract = gpInteract;
      this.prevGamepadFlashlight = gpFlashlight;
      this.prevGamepadFlare = gpFlare;
      this.prevGamepadStrobe = gpStrobe;

      sprint = sprint || gpSprint;
      crouch = crouch || gpCrouch;
      break;
    }

    const snapshot: InputSnapshot = {
      moveX,
      moveY,
      lookDeltaX: lookX,
      lookDeltaY: lookY,
      sprint,
      crouch,
      interactHeld: this.interactHeldState,
      uvHeld: this.uvHeldState,
      interactPressed: this.interactQueued,
      altInteractPressed: this.altInteractQueued,
      flashlightPressed: this.flashlightQueued,
      flarePressed: this.flareQueued,
      strobePressed: this.strobeQueued,
      tabletTogglePressed: this.tabletToggleQueued,
      cctvPrevPressed: this.cctvPrevQueued,
      cctvNextPressed: this.cctvNextQueued,
      cameraSelectIndex: this.cameraSelectQueued,
      restartPressed: this.restartQueued,
      nextNightPressed: this.nextNightQueued,
      pausePressed: this.pauseQueued,
      debugTogglePressed: this.debugToggleQueued,
      lightDebugTogglePressed: this.lightDebugToggleQueued,
      powerEventTestPressed: this.powerEventTestQueued,
      postProcessTogglePressed: this.postProcessToggleQueued,
      muteTogglePressed: this.muteToggleQueued,
      pointerLocked: this.pointerLocked,
      gamepadConnected,
      touchActive: this.touchEnabled && (this.moveTouchId !== null || this.lookTouchId !== null),
    };

    this.interactQueued = false;
    this.altInteractQueued = false;
    this.flashlightQueued = false;
    this.flareQueued = false;
    this.strobeQueued = false;
    this.tabletToggleQueued = false;
    this.cctvPrevQueued = false;
    this.cctvNextQueued = false;
    this.cameraSelectQueued = null;
    this.restartQueued = false;
    this.nextNightQueued = false;
    this.pauseQueued = false;
    this.debugToggleQueued = false;
    this.lightDebugToggleQueued = false;
    this.powerEventTestQueued = false;
    this.postProcessToggleQueued = false;
    this.muteToggleQueued = false;

    return snapshot;
  }

  dispose(): void {
    window.removeEventListener('keydown', this.handleKeyDown);
    window.removeEventListener('keyup', this.handleKeyUp);
    this.targetElement.removeEventListener('mousedown', this.handleMouseDown);
    this.targetElement.removeEventListener('contextmenu', this.handleContextMenu);
    window.removeEventListener('mouseup', this.handleMouseUp);
    window.removeEventListener('mousemove', this.handleMouseMove);
    document.removeEventListener('pointerlockchange', this.handlePointerLockChange);
    this.targetElement.removeEventListener('touchstart', this.handleTouchStart);
    window.removeEventListener('touchmove', this.handleTouchMove);
    window.removeEventListener('touchend', this.handleTouchEnd);
    window.removeEventListener('touchcancel', this.handleTouchEnd);
    this.touchOverlayEl?.remove();
    this.onPointerLockChangeCallbacks.clear();
  }

  private bindEvents(): void {
    window.addEventListener('keydown', this.handleKeyDown);
    window.addEventListener('keyup', this.handleKeyUp);
    this.targetElement.addEventListener('mousedown', this.handleMouseDown);
    this.targetElement.addEventListener('contextmenu', this.handleContextMenu);
    window.addEventListener('mouseup', this.handleMouseUp);
    window.addEventListener('mousemove', this.handleMouseMove);
    document.addEventListener('pointerlockchange', this.handlePointerLockChange);

    if (this.touchEnabled) {
      this.targetElement.addEventListener('touchstart', this.handleTouchStart, { passive: false });
      window.addEventListener('touchmove', this.handleTouchMove, { passive: false });
      window.addEventListener('touchend', this.handleTouchEnd);
      window.addEventListener('touchcancel', this.handleTouchEnd);
    }
  }

  private createTouchControls(): void {
    const overlay = document.createElement('div');
    overlay.className = 'touch-controls';

    const makeBtn = (label: string, onPress: () => void): HTMLButtonElement => {
      const btn = document.createElement('button');
      btn.type = 'button';
      btn.textContent = label;
      btn.className = 'touch-btn';
      btn.addEventListener('touchstart', (e) => {
        e.stopPropagation();
        e.preventDefault();
        onPress();
      });
      return btn;
    };

    overlay.appendChild(
      makeBtn('Flare', () => {
        this.flareQueued = true;
      }),
    );
    overlay.appendChild(
      makeBtn('Light', () => {
        this.flashlightQueued = true;
      }),
    );
    overlay.appendChild(
      makeBtn('Interact', () => {
        this.interactQueued = true;
      }),
    );

    document.body.appendChild(overlay);
    this.touchOverlayEl = overlay;
  }

  private readonly handleContextMenu = (e: MouseEvent): void => {
    e.preventDefault();
  };

  private readonly handleKeyDown = (e: KeyboardEvent): void => {
    switch (e.code) {
      case 'KeyW':
      case 'ArrowUp':
        this.keys.forward = true;
        break;
      case 'KeyS':
      case 'ArrowDown':
        this.keys.backward = true;
        break;
      case 'KeyA':
      case 'ArrowLeft':
        this.keys.left = true;
        if (!e.repeat) this.cctvPrevQueued = true;
        break;
      case 'KeyD':
      case 'ArrowRight':
        this.keys.right = true;
        if (!e.repeat) this.cctvNextQueued = true;
        break;
      case 'Digit1':
        if (!e.repeat) this.cameraSelectQueued = 0;
        break;
      case 'Digit2':
        if (!e.repeat) this.cameraSelectQueued = 1;
        break;
      case 'Digit3':
        if (!e.repeat) this.cameraSelectQueued = 2;
        break;
      case 'Digit4':
        if (!e.repeat) this.cameraSelectQueued = 3;
        break;
      case 'ShiftLeft':
      case 'ShiftRight':
        this.keys.sprint = true;
        break;
      case 'KeyC':
      case 'ControlLeft':
        this.keys.crouch = true;
        break;
      case 'KeyE':
        this.interactHeldState = true;
        if (!e.repeat) this.interactQueued = true;
        break;
      case 'KeyU':
        this.uvHeldState = true;
        break;
      case 'Tab':
        e.preventDefault();
        if (!e.repeat) this.tabletToggleQueued = true;
        break;
      case 'KeyQ':
        if (!e.repeat) this.altInteractQueued = true;
        break;
      case 'KeyF':
        if (!e.repeat) this.flashlightQueued = true;
        break;
      case 'KeyG':
        if (!e.repeat) this.flareQueued = true;
        break;
      case 'KeyV':
        if (!e.repeat) this.strobeQueued = true;
        break;
      case 'KeyR':
        if (!e.repeat) this.restartQueued = true;
        break;
      case 'Enter':
        if (!e.repeat) this.nextNightQueued = true;
        break;
      case 'KeyP':
      case 'Escape':
        if (!e.repeat) this.pauseQueued = true;
        break;
      case 'F3':
        e.preventDefault();
        if (!e.repeat) this.debugToggleQueued = true;
        break;
      case 'F4':
        e.preventDefault();
        if (!e.repeat) this.lightDebugToggleQueued = true;
        break;
      case 'F6':
        e.preventDefault();
        if (!e.repeat) this.powerEventTestQueued = true;
        break;
      case 'F7':
        e.preventDefault();
        if (!e.repeat) this.postProcessToggleQueued = true;
        break;
      case 'KeyM':
        if (!e.repeat) this.muteToggleQueued = true;
        break;
      default:
        break;
    }
  };

  private readonly handleKeyUp = (e: KeyboardEvent): void => {
    switch (e.code) {
      case 'KeyW':
      case 'ArrowUp':
        this.keys.forward = false;
        break;
      case 'KeyS':
      case 'ArrowDown':
        this.keys.backward = false;
        break;
      case 'KeyA':
      case 'ArrowLeft':
        this.keys.left = false;
        break;
      case 'KeyD':
      case 'ArrowRight':
        this.keys.right = false;
        break;
      case 'ShiftLeft':
      case 'ShiftRight':
        this.keys.sprint = false;
        break;
      case 'KeyC':
      case 'ControlLeft':
        this.keys.crouch = false;
        break;
      case 'KeyE':
        this.interactHeldState = false;
        break;
      case 'KeyU':
        this.uvHeldState = false;
        break;
      default:
        break;
    }
  };

  private readonly handleMouseDown = (e: MouseEvent): void => {
    if (e.button === 2) {
      this.strobeQueued = true;
      return;
    }
    if (!this.pointerLocked && e.button === 0) {
      this.isDraggingLook = true;
      this.dragLast = { x: e.clientX, y: e.clientY };
    }
  };

  private readonly handleMouseUp = (): void => {
    this.isDraggingLook = false;
  };

  private readonly handleMouseMove = (e: MouseEvent): void => {
    if (this.pointerLocked) {
      this.lookDeltaX += e.movementX;
      this.lookDeltaY += e.movementY;
    } else if (this.isDraggingLook && (e.buttons & 1) !== 0) {
      this.lookDeltaX += (e.clientX - this.dragLast.x) * 1.4;
      this.lookDeltaY += (e.clientY - this.dragLast.y) * 1.4;
      this.dragLast = { x: e.clientX, y: e.clientY };
    }
  };

  private readonly handlePointerLockChange = (): void => {
    this.pointerLocked = document.pointerLockElement === this.targetElement;
    for (const cb of this.onPointerLockChangeCallbacks) {
      cb(this.pointerLocked);
    }
  };

  private readonly handleTouchStart = (e: TouchEvent): void => {
    const halfWidth = window.innerWidth / 2;
    for (let i = 0; i < e.changedTouches.length; i++) {
      const touch = e.changedTouches[i];
      if (!touch) continue;
      if (touch.clientX < halfWidth && this.moveTouchId === null) {
        this.moveTouchId = touch.identifier;
        this.moveTouchOrigin = { x: touch.clientX, y: touch.clientY };
        this.touchMove = { x: 0, y: 0 };
      } else if (touch.clientX >= halfWidth && this.lookTouchId === null) {
        this.lookTouchId = touch.identifier;
        this.lookTouchLast = { x: touch.clientX, y: touch.clientY };
      }
    }
  };

  private readonly handleTouchMove = (e: TouchEvent): void => {
    if (this.moveTouchId !== null || this.lookTouchId !== null) {
      e.preventDefault();
    }
    const maxRadius = 48;
    for (let i = 0; i < e.changedTouches.length; i++) {
      const touch = e.changedTouches[i];
      if (!touch) continue;
      if (touch.identifier === this.moveTouchId) {
        const dx = touch.clientX - this.moveTouchOrigin.x;
        const dy = this.moveTouchOrigin.y - touch.clientY;
        this.touchMove = {
          x: Math.max(-1, Math.min(1, dx / maxRadius)),
          y: Math.max(-1, Math.min(1, dy / maxRadius)),
        };
      } else if (touch.identifier === this.lookTouchId) {
        this.lookDeltaX += (touch.clientX - this.lookTouchLast.x) * 1.5;
        this.lookDeltaY += (touch.clientY - this.lookTouchLast.y) * 1.5;
        this.lookTouchLast = { x: touch.clientX, y: touch.clientY };
      }
    }
  };

  private readonly handleTouchEnd = (e: TouchEvent): void => {
    for (let i = 0; i < e.changedTouches.length; i++) {
      const touch = e.changedTouches[i];
      if (!touch) continue;
      if (touch.identifier === this.moveTouchId) {
        this.moveTouchId = null;
        this.touchMove = { x: 0, y: 0 };
      } else if (touch.identifier === this.lookTouchId) {
        this.lookTouchId = null;
      }
    }
  };
}
