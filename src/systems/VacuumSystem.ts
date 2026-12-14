import * as THREE from 'three';
import { BUILDINGS_CATALOG, WORLD_CONFIG } from '../domain/config';
import { toGridKey } from '../domain/grid';
import { evaluateVacuumTarget, type VacuumFieldQuery } from '../domain/rules';
import type { PlayerVisualRig } from '../rendering/factories/playerMeshFactory';
import type { MaterialLibrary } from '../rendering/materialLibrary';
import type { HudStateStore } from '../state/HudStateStore';
import type { WorldRegistry } from '../state/WorldRegistry';
import type { PlacedBuildingEntity, PlayerRuntimeState } from '../state/entities';
import type { InputSystem } from './InputSystem';

const _nozzlePos = new THREE.Vector3();
const _aimDir = new THREE.Vector3();
const _pullDir = new THREE.Vector3();
const _swirl = new THREE.Vector3();
const _desiredVel = new THREE.Vector3();
const _targetCenter = new THREE.Vector3();
const _shootVel = new THREE.Vector3();
const _extractPos = new THREE.Vector3();
const _extractVel = new THREE.Vector3();

/**
 * Система грави-пылесоса игрока:
 * 1) вихревое всасывание предметов с земли, конвейерных лент и паллет складов в единый инвентарь (DRY через evaluateVacuumTarget);
 * 2) прицельная подача выбранного в инвентаре предмета по дуге в станки, конвейеры или склады.
 */
export class VacuumSystem {
  private ejectCooldown = 0;
  private extractCooldown = 0;

  constructor(
    private readonly scene: THREE.Scene,
    private readonly mats: MaterialLibrary,
    private readonly playerRig: PlayerVisualRig,
    private readonly playerState: PlayerRuntimeState,
    private readonly world: WorldRegistry,
    private readonly hudStore: HudStateStore,
    private readonly input: InputSystem,
  ) {}

  update(dt: number, elapsedSec: number): void {
    const isSucking =
      this.hudStore.getActiveTool() === 'vac' &&
      this.input.isVacuumHeld() &&
      !this.hudStore.isInventoryFull();

    this.playerRig.vortexGroup.visible = isSucking;

    if (isSucking) {
      this.animateVortexRings(dt, elapsedSec);
      this.extractFromConveyorsAndStorages(dt);
      this.pullAndCollectItems(dt);
    } else {
      this.extractCooldown = 0;
      this.releaseSuckedItems();
    }

    this.ejectCooldown = Math.max(0, this.ejectCooldown - dt);
    if (this.ejectCooldown <= 0 && this.input.consumeEjectIntent()) {
      this.ejectOne();
    }
  }

  ejectOne(): void {
    const itemType = this.hudStore.takeSelectedInventoryItem();
    if (!itemType) return;

    this.ejectCooldown = WORLD_CONFIG.ejectCooldownSec;
    this.syncBackpackBalls();

    this.playerRig.nozzleTip.getWorldPosition(_nozzlePos);
    this.playerRig.bodyGroup.scale.set(0.9, 1.1, 0.9);

    const targetKey = toGridKey(this.input.hoverGX, this.input.hoverGZ);
    const targetBuilding = this.world.getBuildingAt(this.input.hoverGX, this.input.hoverGZ);

    _targetCenter.set(
      this.input.hoverGX * WORLD_CONFIG.cellSize,
      0.75,
      this.input.hoverGZ * WORLD_CONFIG.cellSize,
    );

    const distToTarget = _nozzlePos.distanceTo(_targetCenter);
    if (
      targetBuilding &&
      BUILDINGS_CATALOG[targetBuilding.type].acceptsArcFeed &&
      distToTarget < WORLD_CONFIG.arcFeedMaxRange
    ) {
      const duration = Math.max(0.16, Math.min(0.36, distToTarget * 0.032));
      this.world.spawnArcProjectile(itemType, _nozzlePos, _targetCenter, targetKey, duration);
      return;
    }

    const dirX = Math.sin(this.playerState.yaw);
    const dirZ = Math.cos(this.playerState.yaw);
    _shootVel.set(dirX * 10.5, 3.6, dirZ * 10.5);
    const spawned = this.world.spawnFreeItem(itemType, _nozzlePos, _shootVel);
    spawned.suckCooldown = 0.45;
  }

  /**
   * Отражает заполненность и реальный состав единого инвентаря в прозрачном ранце персонажа.
   */
  syncBackpackBalls(): void {
    const inv = this.hudStore.getInventory();
    const balls = this.playerRig.tankBalls;
    const ratio = inv.totalCount / Math.max(1, inv.capacity);
    const activeBalls = inv.totalCount === 0 ? 0 : Math.max(1, Math.ceil(ratio * balls.length));
    const types = inv.nonEmptyItems;

    for (let i = 0; i < balls.length; i++) {
      const visible = i < activeBalls && types.length > 0;
      balls[i].visible = visible;
      if (visible) {
        const reprType = types[i % types.length];
        balls[i].material = this.mats.getItemPreviewMaterial(reprType);
      }
    }
  }

  private animateVortexRings(dt: number, elapsedSec: number): void {
    const rings = this.playerRig.vortexRings;
    for (let r = 0; r < rings.length; r++) {
      const ring = rings[r];
      ring.rotation.z += dt * (7 + r * 2.5) * (r % 2 === 0 ? 1 : -1);
      const pulse = 1 + Math.sin(elapsedSec * 14 - r * 1.1) * 0.12;
      ring.scale.set(pulse, pulse, 1);
    }
  }

  /**
   * Снимает предметы с лент конвейеров и паллет складов в активном луче пылесоса,
   * передавая их в общий физический поток вихревого всасывания (DRY).
   */
  private extractFromConveyorsAndStorages(dt: number): void {
    this.extractCooldown = Math.max(0, this.extractCooldown - dt);
    if (this.extractCooldown > 0) return;

    let inFlightCount = 0;
    for (let i = 0; i < this.world.freeItems.length; i++) {
      if (this.world.freeItems[i].beingSucked) {
        inFlightCount += 1;
      }
    }
    if (this.hudStore.getInventoryTotal() + inFlightCount >= this.hudStore.getInventoryCapacity()) {
      return;
    }

    this.playerRig.nozzleTip.getWorldPosition(_nozzlePos);
    _aimDir.set(Math.sin(this.playerState.yaw), 0, Math.cos(this.playerState.yaw)).normalize();

    const field: VacuumFieldQuery = {
      nozzleX: _nozzlePos.x,
      nozzleY: _nozzlePos.y,
      nozzleZ: _nozzlePos.z,
      aimDirX: _aimDir.x,
      aimDirZ: _aimDir.z,
      cursorX: this.input.aimWorld.x,
      cursorZ: this.input.aimWorld.z,
      allowCloseBypass: false,
    };

    let bestBuilding: PlacedBuildingEntity | null = null;
    let bestBeltIdx = -1;
    let bestScore = Infinity;

    for (const cell of this.world.grid.values()) {
      if (cell.kind !== 'building') continue;

      if (cell.type === 'conveyor' && cell.beltItems.length > 0) {
        for (let idx = 0; idx < cell.beltItems.length; idx++) {
          const pos = cell.beltItems[idx].mesh.position;
          const check = evaluateVacuumTarget(pos.x, pos.y, pos.z, field);
          if (!check.inZone) continue;

          const score = check.distToCursor * 0.65 + check.distToNozzle * 0.35;
          if (score < bestScore) {
            bestScore = score;
            bestBuilding = cell;
            bestBeltIdx = idx;
          }
        }
      } else if (cell.type === 'storage' && cell.storedItems.length > 0) {
        const bx = cell.gx * WORLD_CONFIG.cellSize;
        const bz = cell.gz * WORLD_CONFIG.cellSize;
        const check = evaluateVacuumTarget(bx, 0.72, bz, field);
        if (!check.inZone) continue;

        const score = check.distToCursor * 0.65 + check.distToNozzle * 0.35;
        if (score < bestScore) {
          bestScore = score;
          bestBuilding = cell;
          bestBeltIdx = -1;
        }
      }
    }

    if (!bestBuilding) return;

    if (bestBuilding.type === 'conveyor' && bestBeltIdx >= 0) {
      const beltItem = bestBuilding.beltItems[bestBeltIdx];
      _extractPos.copy(beltItem.mesh.position);
      _extractPos.y = Math.max(0.56, _extractPos.y + 0.08);
      this.scene.remove(beltItem.mesh);
      bestBuilding.beltItems.splice(bestBeltIdx, 1);
      bestBuilding.squash = 0.14;

      _extractVel.set(0, 2.4, 0);
      const spawned = this.world.spawnFreeItem(beltItem.type, _extractPos, _extractVel);
      spawned.suckCooldown = 0;
      spawned.beingSucked = true;
      this.extractCooldown = WORLD_CONFIG.buildingVacuumExtractIntervalSec;
      return;
    }

    if (bestBuilding.type === 'storage' && bestBuilding.storedItems.length > 0) {
      const crates = bestBuilding.animParts.crates;
      const topSlotIdx =
        crates && crates.length > 0
          ? Math.min(crates.length - 1, bestBuilding.storedItems.length - 1)
          : -1;

      if (crates && topSlotIdx >= 0) {
        crates[topSlotIdx].getWorldPosition(_extractPos);
        _extractPos.y = Math.max(0.62, _extractPos.y + 0.08);
      } else {
        _extractPos.set(
          bestBuilding.gx * WORLD_CONFIG.cellSize,
          0.78,
          bestBuilding.gz * WORLD_CONFIG.cellSize,
        );
      }

      const itemType = bestBuilding.storedItems.pop();
      if (!itemType) return;

      this.world.syncStorageVisuals(bestBuilding);
      bestBuilding.squash = 0.18;

      _extractVel.set(0, 2.8, 0);
      const spawned = this.world.spawnFreeItem(itemType, _extractPos, _extractVel);
      spawned.suckCooldown = 0;
      spawned.beingSucked = true;
      this.extractCooldown = WORLD_CONFIG.buildingVacuumExtractIntervalSec;
    }
  }

  private pullAndCollectItems(dt: number): void {
    this.playerRig.nozzleTip.getWorldPosition(_nozzlePos);
    _aimDir.set(Math.sin(this.playerState.yaw), 0, Math.cos(this.playerState.yaw)).normalize();

    const field: VacuumFieldQuery = {
      nozzleX: _nozzlePos.x,
      nozzleY: _nozzlePos.y,
      nozzleZ: _nozzlePos.z,
      aimDirX: _aimDir.x,
      aimDirZ: _aimDir.z,
      cursorX: this.input.aimWorld.x,
      cursorZ: this.input.aimWorld.z,
      allowCloseBypass: true,
    };

    for (let i = this.world.freeItems.length - 1; i >= 0; i--) {
      const item = this.world.freeItems[i];
      if (item.suckCooldown > 0) continue;

      const check = evaluateVacuumTarget(item.pos.x, item.pos.y, item.pos.z, field);
      if (!check.inZone && !item.beingSucked) continue;
      if (check.distToNozzle > WORLD_CONFIG.vacuumMaxRange + 2.5) {
        item.beingSucked = false;
        continue;
      }

      item.beingSucked = true;

      if (check.distToNozzle < WORLD_CONFIG.vacuumCaptureDistance && !this.hudStore.isInventoryFull()) {
        if (this.hudStore.addInventoryItem(item.type, 1) > 0) {
          this.syncBackpackBalls();
          this.world.removeFreeItemAt(i);
          this.playerRig.bodyGroup.scale.set(1.12, 0.9, 1.12);
          if (this.hudStore.isInventoryFull()) {
            this.releaseSuckedItems();
            return;
          }
          continue;
        }
      }

      // Спиральное гравитационное втягивание к соплу
      _pullDir.subVectors(_nozzlePos, item.pos).normalize();
      _swirl.set(-_pullDir.z, 0.32, _pullDir.x).normalize();

      const pullSpeed = THREE.MathUtils.lerp(16.5, 8.6, Math.min(1, check.distToNozzle / 10));
      _desiredVel
        .copy(_pullDir)
        .multiplyScalar(pullSpeed)
        .addScaledVector(_swirl, Math.min(3.0, Math.max(0, check.distToNozzle - 0.8) * 0.65));

      item.vel.lerp(_desiredVel, Math.min(1, dt * 12));
      item.mesh.rotation.x += dt * 9;
      item.mesh.rotation.y += dt * 11;
    }
  }

  private releaseSuckedItems(): void {
    for (let i = 0; i < this.world.freeItems.length; i++) {
      this.world.freeItems[i].beingSucked = false;
    }
  }
}
