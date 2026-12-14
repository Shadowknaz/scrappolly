import * as THREE from 'three';
import {
  BUILDINGS_CATALOG,
  DIRECTIONS,
  WORLD_CONFIG,
} from '../domain/config';
import { isInsideGrid, shortestAngleDelta, worldToGrid } from '../domain/grid';
import type { PlayerVisualRig } from '../rendering/factories/playerMeshFactory';
import type { WorldRegistry } from '../state/WorldRegistry';
import type { CameraOrbitState, PlayerRuntimeState } from '../state/entities';
import type { InputSystem } from './InputSystem';

const _forwardVec = new THREE.Vector3();
const _rightVec = new THREE.Vector3();
const _wishDir = new THREE.Vector3();
const _unitScale = new THREE.Vector3(1, 1, 1);
const _camTargetGoal = new THREE.Vector3();
const _rayHit = new THREE.Vector3();
const _groundPlane = new THREE.Plane(new THREE.Vector3(0, 1, 0), 0);

/**
 * Система перемещения персонажа, разрешения коллизий, анимации пластилиновой походки,
 * орбитального следования камеры и проецирования курсора на плоскость земли.
 */
export class PlayerCameraSystem {
  private readonly raycaster = new THREE.Raycaster();

  constructor(
    private readonly camera: THREE.PerspectiveCamera,
    private readonly playerRig: PlayerVisualRig,
    private readonly playerState: PlayerRuntimeState,
    private readonly cameraState: CameraOrbitState,
    private readonly world: WorldRegistry,
    private readonly input: InputSystem,
  ) {}

  update(dt: number): void {
    // 1. Вращение камеры клавишами Q / E
    if (this.input.keys['KeyQ']) this.cameraState.yaw -= dt * 1.85;
    if (this.input.keys['KeyE']) this.cameraState.yaw += dt * 1.85;

    // 2. Вектор движения относительно ориентации камеры
    let moveRight = 0;
    let moveForward = 0;
    if (this.input.keys['KeyW'] || this.input.keys['ArrowUp']) moveForward += 1;
    if (this.input.keys['KeyS'] || this.input.keys['ArrowDown']) moveForward -= 1;
    if (this.input.keys['KeyD'] || this.input.keys['ArrowRight']) moveRight += 1;
    if (this.input.keys['KeyA'] || this.input.keys['ArrowLeft']) moveRight -= 1;

    moveRight += this.input.joyX;
    moveForward -= this.input.joyY;

    _forwardVec.set(-Math.sin(this.cameraState.yaw), 0, -Math.cos(this.cameraState.yaw));
    _rightVec.set(Math.cos(this.cameraState.yaw), 0, -Math.sin(this.cameraState.yaw));

    _wishDir
      .set(0, 0, 0)
      .addScaledVector(_forwardVec, moveForward)
      .addScaledVector(_rightVec, moveRight);

    if (_wishDir.lengthSq() > 1) _wishDir.normalize();

    const accelAlpha = Math.min(1, dt * 14);
    this.playerState.vel.x = THREE.MathUtils.lerp(
      this.playerState.vel.x,
      _wishDir.x * WORLD_CONFIG.playerSpeed,
      accelAlpha,
    );
    this.playerState.vel.z = THREE.MathUtils.lerp(
      this.playerState.vel.z,
      _wishDir.z * WORLD_CONFIG.playerSpeed,
      accelAlpha,
    );

    // 3. Лёгкий снос игрока при стоянии на ленте конвейера
    const underCoord = worldToGrid(this.playerState.pos.x, this.playerState.pos.z);
    const underBuilding = this.world.getBuildingAt(underCoord.gx, underCoord.gz);
    if (underBuilding && underBuilding.type === 'conveyor') {
      const dirSpec = DIRECTIONS[underBuilding.dir];
      this.playerState.pos.x += dirSpec.dx * WORLD_CONFIG.conveyorPlayerDriftSpeed * dt;
      this.playerState.pos.z += dirSpec.dz * WORLD_CONFIG.conveyorPlayerDriftSpeed * dt;
    }

    this.playerState.pos.x += this.playerState.vel.x * dt;
    this.playerState.pos.z += this.playerState.vel.z * dt;

    // 4. Коллизии с кучами мусора и анимация их пружинения
    this.resolveMoundCollisions(dt);

    // 5. Коллизии с высокими станками завода
    this.resolveBuildingCollisions();

    this.playerState.pos.x = THREE.MathUtils.clamp(
      this.playerState.pos.x,
      -WORLD_CONFIG.worldLimit,
      WORLD_CONFIG.worldLimit,
    );
    this.playerState.pos.z = THREE.MathUtils.clamp(
      this.playerState.pos.z,
      -WORLD_CONFIG.worldLimit,
      WORLD_CONFIG.worldLimit,
    );
    this.playerRig.root.position.copy(this.playerState.pos);

    // 6. Поворот персонажа к курсору (или по вектору джойстика)
    let desiredYaw = this.playerState.yaw;
    if (this.input.joyX !== 0 || this.input.joyY !== 0) {
      if (_wishDir.lengthSq() > 0.02) {
        desiredYaw = Math.atan2(_wishDir.x, _wishDir.z);
      }
    } else {
      const toAimX = this.input.aimWorld.x - this.playerState.pos.x;
      const toAimZ = this.input.aimWorld.z - this.playerState.pos.z;
      if (toAimX * toAimX + toAimZ * toAimZ > 0.04) {
        desiredYaw = Math.atan2(toAimX, toAimZ);
      }
    }

    const yawDiff = shortestAngleDelta(this.playerState.yaw, desiredYaw);
    this.playerState.yaw += yawDiff * Math.min(1, dt * 14);
    this.playerRig.root.rotation.y = this.playerState.yaw;

    // 7. Пластилиновая походка (переваливание и шаги)
    this.animateGait(dt);

    // 8. Плавное следование камеры и проекция луча курсора
    this.updateCameraTransform(dt);
    this.updateCursorWorldAim();
  }

  updateCursorWorldAim(): void {
    this.raycaster.setFromCamera(this.input.mouseNDC, this.camera);
    if (this.raycaster.ray.intersectPlane(_groundPlane, _rayHit)) {
      this.input.aimWorld.copy(_rayHit);
      const coord = worldToGrid(_rayHit.x, _rayHit.z);
      this.input.hoverGX = coord.gx;
      this.input.hoverGZ = coord.gz;
      this.input.inGrid = isInsideGrid(coord.gx, coord.gz);
    }
  }

  private resolveMoundCollisions(dt: number): void {
    for (let m = 0; m < this.world.mounds.length; m++) {
      const md = this.world.mounds[m];
      if (md.squash > 0.001) {
        md.squash = Math.max(0, md.squash - dt * 1.5);
        const s = Math.sin(md.squash * 10) * md.squash * 0.4;
        md.group.scale.set(1 + s, 1 - s, 1 + s);
      } else {
        md.group.scale.set(1, 1, 1);
      }

      const dx = this.playerState.pos.x - md.config.x;
      const dz = this.playerState.pos.z - md.config.z;
      const minD = md.config.radius + WORLD_CONFIG.moundCollisionPadding;
      const d = Math.hypot(dx, dz);
      if (d < minD && d > 0.001) {
        this.playerState.pos.x = md.config.x + (dx / d) * minD;
        this.playerState.pos.z = md.config.z + (dz / d) * minD;
      }
    }
  }

  private resolveBuildingCollisions(): void {
    const near = worldToGrid(this.playerState.pos.x, this.playerState.pos.z);
    for (let ox = -1; ox <= 1; ox++) {
      for (let oz = -1; oz <= 1; oz++) {
        const b = this.world.getBuildingAt(near.gx + ox, near.gz + oz);
        if (!b || !BUILDINGS_CATALOG[b.type].blocksPlayerMovement) continue;

        const bx = b.gx * WORLD_CONFIG.cellSize;
        const bz = b.gz * WORLD_CONFIG.cellSize;
        const dx = this.playerState.pos.x - bx;
        const dz = this.playerState.pos.z - bz;
        const minR = WORLD_CONFIG.buildingCollisionRadius;
        const d = Math.hypot(dx, dz);
        if (d < minR && d > 0.001) {
          this.playerState.pos.x = bx + (dx / d) * minR;
          this.playerState.pos.z = bz + (dz / d) * minR;
        }
      }
    }
  }

  private animateGait(dt: number): void {
    const moveMag = Math.hypot(this.playerState.vel.x, this.playerState.vel.z);
    if (moveMag > 0.35) {
      this.playerState.walkPhase += dt * moveMag * 2.1;
      const phase = this.playerState.walkPhase;
      this.playerRig.leftFoot.position.z = Math.sin(phase) * 0.18;
      this.playerRig.rightFoot.position.z = -Math.sin(phase) * 0.18;
      this.playerRig.leftFoot.position.y = 0.12 + Math.max(0, Math.cos(phase)) * 0.08;
      this.playerRig.rightFoot.position.y = 0.12 + Math.max(0, -Math.cos(phase)) * 0.08;
      this.playerRig.bodyGroup.position.y = Math.abs(Math.sin(phase)) * 0.07;
      this.playerRig.bodyGroup.rotation.z = Math.sin(phase) * 0.05;
    } else {
      this.playerRig.leftFoot.position.set(-0.18, 0.12, 0);
      this.playerRig.rightFoot.position.set(0.18, 0.12, 0);
      this.playerRig.bodyGroup.position.y = THREE.MathUtils.lerp(
        this.playerRig.bodyGroup.position.y,
        0,
        Math.min(1, dt * 10),
      );
      this.playerRig.bodyGroup.rotation.z = THREE.MathUtils.lerp(
        this.playerRig.bodyGroup.rotation.z,
        0,
        Math.min(1, dt * 10),
      );
    }

    this.playerRig.bodyGroup.scale.lerp(_unitScale, Math.min(1, dt * 12));
  }

  private updateCameraTransform(dt: number): void {
    _camTargetGoal.set(this.playerState.pos.x, 0.7, this.playerState.pos.z);
    this.cameraState.target.lerp(_camTargetGoal, Math.min(1, dt * 9));

    const horizDist = Math.cos(this.cameraState.pitch) * this.cameraState.dist;
    const camY = Math.sin(this.cameraState.pitch) * this.cameraState.dist;

    this.camera.position.set(
      this.cameraState.target.x + Math.sin(this.cameraState.yaw) * horizDist,
      this.cameraState.target.y + camY,
      this.cameraState.target.z + Math.cos(this.cameraState.yaw) * horizDist,
    );
    this.camera.lookAt(this.cameraState.target);
  }
}
