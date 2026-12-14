import * as THREE from 'three';
import { HOTKEY_TO_TOOL } from '../domain/config';
import type { ToolId } from '../domain/types';
import type { CameraOrbitState } from '../state/entities';

export interface InputCallbacks {
  onSelectTool(tool: ToolId): void;
  onRotateBuild(): void;
  onCycleInventory(step: 1 | -1): void;
  onPrimaryCellClick(gx: number, gz: number): void;
  onRightClickAction(): void;
  onTouchActivated(): void;
  onPointerAimUpdated(): void;
}

/**
 * Изолированный контроллер пользовательского ввода (клавиатура, мышь, колесо, тач-джойстик).
 * Использует таблицу HOTKEY_TO_TOOL (SSOT) и реальные границы canvas (getBoundingClientRect).
 */
export class InputSystem {
  readonly keys: Record<string, boolean> = {};
  readonly mouseNDC = new THREE.Vector2(0, 0);
  readonly aimWorld = new THREE.Vector3(0, 0, 4);

  joyX = 0;
  joyY = 0;
  hoverGX = 0;
  hoverGZ = 0;
  inGrid = false;

  lmbDown = false;
  touchVacuuming = false;
  touchEjecting = false;

  private pendingEjectTap = false;
  private rmbDown = false;
  private rmbDragged = false;
  private rmbStartX = 0;
  private rmbStartY = 0;
  private mmbDown = false;
  private lastDragX = 0;
  private lastDragY = 0;

  private readonly cleanups: (() => void)[] = [];

  constructor(
    private readonly canvas: HTMLCanvasElement,
    private readonly cameraState: CameraOrbitState,
    private readonly callbacks: InputCallbacks,
  ) {
    this.bindEvents();
  }

  isVacuumHeld(): boolean {
    return this.lmbDown || this.touchVacuuming;
  }

  consumeEjectIntent(): boolean {
    if (this.pendingEjectTap) {
      this.pendingEjectTap = false;
      return true;
    }
    return Boolean(this.keys['Space'] || this.keys['KeyF'] || this.touchEjecting);
  }

  setJoystick(x: number, y: number): void {
    this.joyX = x;
    this.joyY = y;
  }

  setTouchEjecting(active: boolean): void {
    this.touchEjecting = active;
  }

  clearHeldInputs(): void {
    for (const k of Object.keys(this.keys)) {
      this.keys[k] = false;
    }
    this.lmbDown = false;
    this.rmbDown = false;
    this.mmbDown = false;
    this.touchVacuuming = false;
    this.touchEjecting = false;
    this.pendingEjectTap = false;
  }

  updateMouseNDC(clientX: number, clientY: number): void {
    const rect = this.canvas.getBoundingClientRect();
    const width = Math.max(1, rect.width);
    const height = Math.max(1, rect.height);
    this.mouseNDC.x = ((clientX - rect.left) / width) * 2 - 1;
    this.mouseNDC.y = -((clientY - rect.top) / height) * 2 + 1;
  }

  private bindEvents(): void {
    const onContextMenu = (e: MouseEvent): void => {
      e.preventDefault();
    };

    const onKeyDown = (e: KeyboardEvent): void => {
      this.keys[e.code] = true;

      if (!e.repeat) {
        if (e.code === 'Space' || e.code === 'KeyF') {
          this.pendingEjectTap = true;
        } else if (e.code === 'BracketLeft') {
          this.callbacks.onCycleInventory(-1);
          return;
        } else if (e.code === 'BracketRight') {
          this.callbacks.onCycleInventory(1);
          return;
        }
      }

      const mappedTool = HOTKEY_TO_TOOL[e.code];
      if (mappedTool) {
        this.callbacks.onSelectTool(mappedTool);
        return;
      }

      if (e.code === 'Escape') {
        this.callbacks.onSelectTool('vac');
      } else if (e.code === 'KeyR') {
        this.callbacks.onRotateBuild();
      }
    };

    const onKeyUp = (e: KeyboardEvent): void => {
      this.keys[e.code] = false;
    };

    const onPointerDown = (e: PointerEvent): void => {
      if (e.pointerType === 'touch') {
        this.callbacks.onTouchActivated();
        this.updateMouseNDC(e.clientX, e.clientY);
        this.callbacks.onPointerAimUpdated();
        this.touchVacuuming = true;
        this.callbacks.onPrimaryCellClick(this.hoverGX, this.hoverGZ);
        return;
      }

      this.updateMouseNDC(e.clientX, e.clientY);
      this.callbacks.onPointerAimUpdated();

      if (e.button === 0) {
        this.lmbDown = true;
        this.callbacks.onPrimaryCellClick(this.hoverGX, this.hoverGZ);
      } else if (e.button === 2) {
        this.rmbDown = true;
        this.rmbDragged = false;
        this.rmbStartX = e.clientX;
        this.rmbStartY = e.clientY;
        this.lastDragX = e.clientX;
        this.lastDragY = e.clientY;
      } else if (e.button === 1) {
        this.mmbDown = true;
        this.lastDragX = e.clientX;
        this.lastDragY = e.clientY;
      }
    };

    const onPointerMove = (e: PointerEvent): void => {
      if (e.pointerType === 'touch') {
        if (this.touchVacuuming) {
          this.updateMouseNDC(e.clientX, e.clientY);
        }
        return;
      }

      this.updateMouseNDC(e.clientX, e.clientY);

      if (this.rmbDown) {
        const dist = Math.hypot(e.clientX - this.rmbStartX, e.clientY - this.rmbStartY);
        if (dist > 6) this.rmbDragged = true;
        if (this.rmbDragged) {
          this.orbitCameraByDelta(e.clientX - this.lastDragX, e.clientY - this.lastDragY);
        }
        this.lastDragX = e.clientX;
        this.lastDragY = e.clientY;
      } else if (this.mmbDown) {
        this.orbitCameraByDelta(e.clientX - this.lastDragX, e.clientY - this.lastDragY);
        this.lastDragX = e.clientX;
        this.lastDragY = e.clientY;
      }
    };

    const onPointerUp = (e: PointerEvent): void => {
      if (e.pointerType === 'touch') {
        this.touchVacuuming = false;
        return;
      }

      if (e.button === 0) {
        this.lmbDown = false;
      } else if (e.button === 2) {
        if (this.rmbDown && !this.rmbDragged) {
          this.callbacks.onRightClickAction();
        }
        this.rmbDown = false;
      } else if (e.button === 1) {
        this.mmbDown = false;
      }
    };

    const onWheel = (e: WheelEvent): void => {
      e.preventDefault();
      this.cameraState.dist = THREE.MathUtils.clamp(
        this.cameraState.dist + e.deltaY * 0.014,
        10.5,
        32.0,
      );
    };

    const onBlur = (): void => {
      this.clearHeldInputs();
    };

    const onVisibilityChange = (): void => {
      if (document.hidden) {
        this.clearHeldInputs();
      }
    };

    window.addEventListener('contextmenu', onContextMenu);
    window.addEventListener('keydown', onKeyDown);
    window.addEventListener('keyup', onKeyUp);
    this.canvas.addEventListener('pointerdown', onPointerDown);
    window.addEventListener('pointermove', onPointerMove);
    window.addEventListener('pointerup', onPointerUp);
    this.canvas.addEventListener('wheel', onWheel, { passive: false });
    window.addEventListener('blur', onBlur);
    document.addEventListener('visibilitychange', onVisibilityChange);

    this.cleanups.push(
      () => window.removeEventListener('contextmenu', onContextMenu),
      () => window.removeEventListener('keydown', onKeyDown),
      () => window.removeEventListener('keyup', onKeyUp),
      () => this.canvas.removeEventListener('pointerdown', onPointerDown),
      () => window.removeEventListener('pointermove', onPointerMove),
      () => window.removeEventListener('pointerup', onPointerUp),
      () => this.canvas.removeEventListener('wheel', onWheel),
      () => window.removeEventListener('blur', onBlur),
      () => document.removeEventListener('visibilitychange', onVisibilityChange),
    );
  }

  private orbitCameraByDelta(dx: number, dy: number): void {
    this.cameraState.yaw -= dx * 0.0065;
    this.cameraState.pitch = THREE.MathUtils.clamp(
      this.cameraState.pitch + dy * 0.005,
      0.42,
      1.18,
    );
  }

  dispose(): void {
    for (const fn of this.cleanups) fn();
    this.cleanups.length = 0;
  }
}
