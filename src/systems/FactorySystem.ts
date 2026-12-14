import * as THREE from 'three';
import {
  BUILDINGS_CATALOG,
  DIRECTIONS,
  ITEMS_CATALOG,
  PALETTE,
  WORLD_CONFIG,
} from '../domain/config';
import { isInsideGrid, shortestAngleDelta, stepGrid } from '../domain/grid';
import {
  canMachineAcceptItem,
  computeConveyorEntrySlot,
  computeNextBeltProgress,
  isRawTrash,
  resolveFurnaceRecipe,
  resolveReclaimerRecipe,
  resolveRecyclerRecipe,
} from '../domain/rules';
import type { DirectionIndex, ItemType, WorldPoint2D } from '../domain/types';
import type { ItemMeshFactory } from '../rendering/factories/itemMeshFactory';
import type { MaterialLibrary } from '../rendering/materialLibrary';
import type { WorldRegistry } from '../state/WorldRegistry';
import type { BeltItemEntity, PlacedBuildingEntity } from '../state/entities';

const _chuteWorld = new THREE.Vector3();
const _ejectVel = new THREE.Vector3();
const _chimneyWorld = new THREE.Vector3();
const _yAxis = new THREE.Vector3(0, 1, 0);
const _nozzleWorld = new THREE.Vector3();
const _toNozzle = new THREE.Vector3();
const _sparklePos = new THREE.Vector3();
const _beltProgressScratch: number[] = [];

/**
 * Система автоматики завода: конвейеры с авто-поворотами и топологическим продвижением,
 * порты Входа/Выхода станков, выплавка слитков в Печи, прессование брикетов в Дробилке,
 * физическая утилизация шлака/брикетов в Утилизаторе, накопление продукции на Складе и Авто-сбор.
 * Не мутирует никаких абстрактных HUD-счётчиков: все предметы существуют физически в мире.
 */
export class FactorySystem {
  constructor(
    private readonly scene: THREE.Scene,
    private readonly itemFactory: ItemMeshFactory,
    private readonly mats: MaterialLibrary,
    private readonly world: WorldRegistry,
  ) {}

  feedItemToBuilding(
    building: PlacedBuildingEntity,
    itemType: ItemType,
    fromWorldPos: WorldPoint2D | null = null,
    entryDir: DirectionIndex | null = null,
  ): boolean {
    _beltProgressScratch.length = 0;
    if (building.type === 'conveyor') {
      for (let i = 0; i < building.beltItems.length; i++) {
        _beltProgressScratch.push(building.beltItems[i].progress);
      }
    }

    const currentOccupancy =
      building.type === 'conveyor'
        ? building.beltItems.length
        : building.type === 'storage'
          ? building.storedItems.length
          : building.queue.length;

    if (
      !canMachineAcceptItem(
        building.type,
        itemType,
        currentOccupancy,
        building.dir,
        entryDir,
        building.type === 'conveyor' ? _beltProgressScratch : undefined,
      )
    ) {
      return false;
    }

    if (building.type === 'conveyor') {
      const slot = computeConveyorEntrySlot(
        building.gx,
        building.gz,
        building.dir,
        entryDir,
        _beltProgressScratch,
        fromWorldPos,
      );
      if (!slot) return false;

      const mesh = this.itemFactory.create(itemType);
      this.scene.add(mesh);

      const beltItem: BeltItemEntity = {
        type: itemType,
        mesh,
        progress: slot.progress,
        sideOffset: slot.sideOffset,
        movedTick: false,
      };
      building.beltItems.push(beltItem);
      building.beltItems.sort((a, c) => c.progress - a.progress);
      this.positionBeltItemMesh(building, beltItem);
      return true;
    }

    if (
      building.type === 'recycler' ||
      building.type === 'furnace' ||
      building.type === 'reclaimer'
    ) {
      building.queue.push(itemType);
      building.squash = 0.22;
      return true;
    }

    if (building.type === 'storage') {
      building.storedItems.push(itemType);
      building.squash = 0.24;
      this.world.syncStorageVisuals(building);

      _sparklePos.set(
        building.gx * WORLD_CONFIG.cellSize,
        1.05,
        building.gz * WORLD_CONFIG.cellSize,
      );
      this.world.spawnSparkle(_sparklePos, ITEMS_CATALOG[itemType].colorHex);
      return true;
    }

    return false;
  }

  update(dt: number, elapsedSec: number): void {
    // 1. Сброс флагов тика конвейеров и анимация пружинного отклика построек
    for (const cell of this.world.grid.values()) {
      if (cell.kind !== 'building') continue;
      this.updateBuildingSquash(cell, dt);

      if (cell.type === 'conveyor') {
        cell.visitedTick = false;
        for (let i = 0; i < cell.beltItems.length; i++) {
          cell.beltItems[i].movedTick = false;
        }
      }
    }

    // 2. Топологическое продвижение лент конвейеров (сначала освобождаются низовые секции)
    for (const cell of this.world.grid.values()) {
      if (cell.kind === 'building' && cell.type === 'conveyor' && !cell.visitedTick) {
        this.updateConveyorChain(cell, dt, elapsedSec);
      }
    }

    // 3. Обновление станков переработки, выплавки слитков, утилизации и авто-сбора
    for (const cell of this.world.grid.values()) {
      if (cell.kind !== 'building') continue;

      switch (cell.type) {
        case 'conveyor':
          break;
        case 'recycler':
          this.updateRecycler(cell, dt, elapsedSec);
          break;
        case 'furnace':
          this.updateFurnace(cell, dt, elapsedSec);
          break;
        case 'reclaimer':
          this.updateReclaimer(cell, dt, elapsedSec);
          break;
        case 'autovac':
          this.updateAutovac(cell, dt, elapsedSec);
          break;
        case 'storage':
          break;
      }
    }
  }

  private updateConveyorChain(
    b: PlacedBuildingEntity,
    dt: number,
    elapsedSec: number,
  ): void {
    b.visitedTick = true;

    if (b.beltItems.length > 0) {
      const lead = b.beltItems[0];
      if (lead.progress + WORLD_CONFIG.conveyorBeltSpeed * dt >= 0.98) {
        const nextCoord = stepGrid(b.gx, b.gz, b.dir);
        const downstream = this.world.getBuildingAt(nextCoord.gx, nextCoord.gz);
        if (downstream && downstream.type === 'conveyor' && !downstream.visitedTick) {
          this.updateConveyorChain(downstream, dt, elapsedSec);
        }
      }
    }

    const slats = b.animParts.slats;
    if (slats) {
      for (let s = 0; s < slats.length; s++) {
        const phase = (elapsedSec * WORLD_CONFIG.conveyorBeltSpeed + s / slats.length) % 1;
        slats[s].position.z = -0.84 + phase * 1.68;
      }
    }

    const dirSpec = DIRECTIONS[b.dir];
    for (let i = 0; i < b.beltItems.length; i++) {
      const bi = b.beltItems[i];
      if (bi.movedTick) continue;

      const aheadProgress = i === 0 ? null : b.beltItems[i - 1].progress;
      bi.progress = computeNextBeltProgress(bi.progress, aheadProgress, dt);

      if (Math.abs(bi.sideOffset) > 0.002) {
        bi.sideOffset *= Math.max(0, 1 - dt * 4.2);
      } else {
        bi.sideOffset = 0;
      }

      bi.movedTick = true;

      if (bi.progress >= 1.0) {
        const nextCoord = stepGrid(b.gx, b.gz, b.dir);
        const neighborCell = this.world.getCellAt(nextCoord.gx, nextCoord.gz);

        if (neighborCell) {
          if (
            neighborCell.kind === 'building' &&
            this.feedItemToBuilding(neighborCell, bi.type, bi.mesh.position, b.dir)
          ) {
            this.scene.remove(bi.mesh);
            b.beltItems.splice(i, 1);
            i--;
            continue;
          }
          // Выход упёрся в занятый порт, полный склад, глухой борт станка или завал — удерживаем на краю
          bi.progress = 0.95;
        } else {
          _chuteWorld.set(
            b.gx * WORLD_CONFIG.cellSize + dirSpec.dx * 1.04,
            0.48,
            b.gz * WORLD_CONFIG.cellSize + dirSpec.dz * 1.04,
          );
          this.scene.remove(bi.mesh);
          b.beltItems.splice(i, 1);
          i--;
          _ejectVel.set(dirSpec.dx * 1.65, 0.75, dirSpec.dz * 1.65);
          this.world.spawnFreeItem(bi.type, _chuteWorld, _ejectVel);
          continue;
        }
      }

      this.positionBeltItemMesh(b, bi);
    }
  }

  private updateRecycler(b: PlacedBuildingEntity, dt: number, elapsedSec: number): void {
    const spec = BUILDINGS_CATALOG.recycler;
    this.flushOutputBuffer(b);

    if (!b.processing && b.outputBuffer.length < spec.maxOutputBuffer && b.queue.length > 0) {
      b.processing = b.queue.shift() ?? null;
      b.timer = spec.processDurationSec;
    }

    if (b.processing) {
      b.timer -= dt;
      const rollers = b.animParts.rollers;
      if (rollers) {
        rollers[0].rotation.x += dt * 9.5;
        rollers[1].rotation.x -= dt * 9.5;
      }
      const wob = Math.sin(elapsedSec * 22) * 0.032;
      b.root.scale.set(1 + wob, 1 - wob, 1 + wob);

      if (b.timer <= 0) {
        const outCube = resolveRecyclerRecipe(b.processing) ?? 'cube_metal';
        b.processing = null;
        b.outputBuffer.push(outCube);
        this.flushOutputBuffer(b);
      }
    }

    this.syncRecyclerChutePreview(b);
  }

  private updateFurnace(b: PlacedBuildingEntity, dt: number, elapsedSec: number): void {
    const spec = BUILDINGS_CATALOG.furnace;
    this.flushOutputBuffer(b);

    if (!b.processing && b.outputBuffer.length < spec.maxOutputBuffer && b.queue.length > 0) {
      b.processing = b.queue.shift() ?? null;
      b.timer = spec.processDurationSec;
    }

    const emerging = b.animParts.emergingIngot;

    if (b.processing) {
      b.timer -= dt;

      if (b.animParts.hearthMat) {
        b.animParts.hearthMat.emissiveIntensity = 0.82 + Math.sin(elapsedSec * 14) * 0.2;
      }
      const breath = Math.sin(elapsedSec * 10) * 0.025;
      b.root.scale.set(1 + breath, 1 - breath * 0.8, 1 + breath);

      const progressRatio = 1 - Math.max(0, b.timer) / spec.processDurationSec;
      if (emerging) {
        if (progressRatio >= 0.58) {
          const slideT = (progressRatio - 0.58) / 0.42;
          emerging.visible = true;
          emerging.position.z = 0.45 + slideT * 0.28;
        } else {
          emerging.visible = false;
        }
      }

      b.smokeTimer -= dt;
      if (b.smokeTimer <= 0) {
        b.smokeTimer = 0.34;
        _chimneyWorld
          .set(-0.28, 2.25, -0.26)
          .applyAxisAngle(_yAxis, DIRECTIONS[b.dir].rotY);
        _chimneyWorld.x += b.gx * WORLD_CONFIG.cellSize;
        _chimneyWorld.z += b.gz * WORLD_CONFIG.cellSize;
        this.world.spawnSmokePuff(_chimneyWorld);
      }

      if (b.timer <= 0) {
        const smeltedOut = resolveFurnaceRecipe(b.processing) ?? 'iron_ingot';
        b.processing = null;
        if (emerging) emerging.visible = false;

        const dirSpec = DIRECTIONS[b.dir];
        _sparklePos.set(
          b.gx * WORLD_CONFIG.cellSize + dirSpec.dx * 0.72,
          0.62,
          b.gz * WORLD_CONFIG.cellSize + dirSpec.dz * 0.72,
        );
        this.world.spawnSparkle(
          _sparklePos,
          smeltedOut === 'gold_ingot' ? PALETTE.gold : PALETTE.ember,
        );

        b.outputBuffer.push(smeltedOut);
        this.flushOutputBuffer(b);
      }
    } else {
      if (b.animParts.hearthMat) {
        b.animParts.hearthMat.emissiveIntensity = 0.2;
      }
      if (emerging) {
        emerging.visible = false;
      }
    }

    this.syncFurnaceIngotTray(b);
  }

  /**
   * Утилизатор: физически извлекает ценный технолом из полимерного шлака и разбирает брикеты,
   * выгружая готовый предмет через передний порт ВЫХОД.
   */
  private updateReclaimer(b: PlacedBuildingEntity, dt: number, elapsedSec: number): void {
    const spec = BUILDINGS_CATALOG.reclaimer;
    this.flushOutputBuffer(b);

    if (!b.processing && b.outputBuffer.length < spec.maxOutputBuffer && b.queue.length > 0) {
      b.processing = b.queue.shift() ?? null;
      b.timer = spec.processDurationSec;
    }

    const rotor = b.animParts.reclaimerRotor;
    const crystal = b.animParts.synthCrystal;

    if (b.processing) {
      b.timer -= dt;
      if (rotor) {
        rotor.rotation.y += dt * 13.5;
      }
      if (crystal) {
        crystal.rotation.y += dt * 5.2;
        const pulse = 1.08 + Math.sin(elapsedSec * 18) * 0.14;
        crystal.scale.setScalar(pulse);
        crystal.position.y = 0.74 + Math.sin(elapsedSec * 12) * 0.05;
      }

      const hum = Math.sin(elapsedSec * 20) * 0.025;
      b.root.scale.set(1 + hum, 1 - hum, 1 + hum);

      if (b.timer <= 0) {
        const reclaimedItem = resolveReclaimerRecipe(b.processing) ?? 'tech';
        b.processing = null;
        b.squash = 0.24;

        const dirSpec = DIRECTIONS[b.dir];
        _sparklePos.set(
          b.gx * WORLD_CONFIG.cellSize + dirSpec.dx * 0.55,
          0.95,
          b.gz * WORLD_CONFIG.cellSize + dirSpec.dz * 0.55,
        );
        this.world.spawnSparkle(_sparklePos, PALETTE.amberCrystal);

        b.outputBuffer.push(reclaimedItem);
        this.flushOutputBuffer(b);
      }
    } else {
      if (rotor) {
        rotor.rotation.y += dt * 1.4;
      }
      if (crystal) {
        crystal.rotation.y += dt * 1.2;
        crystal.scale.setScalar(0.92);
        crystal.position.y = 0.72 + Math.sin(elapsedSec * 3.2) * 0.03;
      }
    }
  }

  private updateAutovac(b: PlacedBuildingEntity, dt: number, elapsedSec: number): void {
    const spec = BUILDINGS_CATALOG.autovac;
    this.flushOutputBuffer(b);

    if (b.outputBuffer.length < spec.maxOutputBuffer && b.queue.length > 0) {
      b.timer -= dt;
      if (b.timer <= 0) {
        const nextItem = b.queue.shift();
        if (nextItem) {
          b.outputBuffer.push(nextItem);
          b.timer = WORLD_CONFIG.autovacDischargeDelaySec;
          this.flushOutputBuffer(b);
        }
      }
    }

    const bx = b.gx * WORLD_CONFIG.cellSize;
    const bz = b.gz * WORLD_CONFIG.cellSize;
    let nearestIdx = -1;
    let bestDist: number = WORLD_CONFIG.autovacSearchRadius;

    if (b.queue.length < spec.maxQueueSize) {
      for (let i = 0; i < this.world.freeItems.length; i++) {
        const fi = this.world.freeItems[i];
        if (!isRawTrash(fi.type) || fi.beingSucked) continue;
        const d = Math.hypot(fi.pos.x - bx, fi.pos.z - bz);
        if (d < bestDist) {
          bestDist = d;
          nearestIdx = i;
        }
      }
    }

    const turret = b.animParts.turret;
    const miniRing = b.animParts.miniRing;

    if (nearestIdx !== -1 && turret && miniRing) {
      const targetItem = this.world.freeItems[nearestIdx];
      const targetAngleWorld = Math.atan2(targetItem.pos.x - bx, targetItem.pos.z - bz);
      const localDesired = targetAngleWorld - DIRECTIONS[b.dir].rotY;
      const diff = shortestAngleDelta(turret.rotation.y, localDesired);
      turret.rotation.y += diff * Math.min(1, dt * 8);

      miniRing.visible = true;
      miniRing.rotation.z += dt * 9;

      _nozzleWorld.set(
        bx + Math.sin(targetAngleWorld) * 0.75,
        1.0,
        bz + Math.cos(targetAngleWorld) * 0.75,
      );
      _toNozzle.subVectors(_nozzleWorld, targetItem.pos);
      const distToNozzle = _toNozzle.length();

      if (distToNozzle < WORLD_CONFIG.autovacCaptureDistance) {
        b.queue.push(targetItem.type);
        if (b.timer <= 0) {
          b.timer = WORLD_CONFIG.autovacDischargeDelaySec;
        }
        b.squash = 0.2;
        this.world.removeFreeItemAt(nearestIdx);
      } else {
        _toNozzle.normalize().multiplyScalar(8.5);
        targetItem.beingSucked = true;
        targetItem.vel.lerp(_toNozzle, Math.min(1, dt * 8));
        targetItem.vel.y += Math.sin(elapsedSec * 16) * 0.15;
      }
    } else if (miniRing) {
      miniRing.visible = false;
    }
  }

  private flushOutputBuffer(b: PlacedBuildingEntity): void {
    while (b.outputBuffer.length > 0) {
      const frontItem = b.outputBuffer[0];
      if (!this.tryOutputFromMachine(b, frontItem)) {
        break;
      }
      b.outputBuffer.shift();
    }
  }

  private tryOutputFromMachine(b: PlacedBuildingEntity, outType: ItemType): boolean {
    const nextCoord = stepGrid(b.gx, b.gz, b.dir);
    const dirSpec = DIRECTIONS[b.dir];
    const neighborCell = this.world.getCellAt(nextCoord.gx, nextCoord.gz);

    _chuteWorld.set(
      b.gx * WORLD_CONFIG.cellSize + dirSpec.dx * 1.06,
      0.52,
      b.gz * WORLD_CONFIG.cellSize + dirSpec.dz * 1.06,
    );

    if (neighborCell) {
      if (
        neighborCell.kind === 'building' &&
        this.feedItemToBuilding(neighborCell, outType, _chuteWorld, b.dir)
      ) {
        b.squash = 0.18;
        return true;
      }
      return false;
    }

    if (!isInsideGrid(nextCoord.gx, nextCoord.gz)) {
      return false;
    }

    const tileCenterX = nextCoord.gx * WORLD_CONFIG.cellSize;
    const tileCenterZ = nextCoord.gz * WORLD_CONFIG.cellSize;
    let nearbyOnTile = 0;
    for (let i = 0; i < this.world.freeItems.length; i++) {
      const fi = this.world.freeItems[i];
      if (Math.hypot(fi.pos.x - tileCenterX, fi.pos.z - tileCenterZ) < 1.15) {
        nearbyOnTile += 1;
      }
    }
    if (nearbyOnTile >= WORLD_CONFIG.machineFloorPileLimit) return false;

    const lateralSpread = ((nearbyOnTile % 3) - 1) * 0.24;
    _ejectVel.set(
      dirSpec.dx * 1.85 + dirSpec.perpX * lateralSpread,
      1.35,
      dirSpec.dz * 1.85 + dirSpec.perpZ * lateralSpread,
    );
    this.world.spawnFreeItem(outType, _chuteWorld, _ejectVel);
    b.squash = 0.18;
    return true;
  }

  private syncFurnaceIngotTray(b: PlacedBuildingEntity): void {
    const trayIngots = b.animParts.trayIngots;
    if (!trayIngots) return;
    for (let i = 0; i < trayIngots.length; i++) {
      const bufferedType = b.outputBuffer[i];
      if (bufferedType) {
        trayIngots[i].visible = true;
        trayIngots[i].material = this.mats.getItemPreviewMaterial(bufferedType);
      } else {
        trayIngots[i].visible = false;
      }
    }
  }

  private syncRecyclerChutePreview(b: PlacedBuildingEntity): void {
    const chuteCube = b.animParts.chuteCube;
    if (!chuteCube) return;
    const bufferedType = b.outputBuffer[0];
    if (bufferedType) {
      chuteCube.visible = true;
      chuteCube.material = this.mats.getItemPreviewMaterial(bufferedType);
    } else {
      chuteCube.visible = false;
    }
  }

  private positionBeltItemMesh(b: PlacedBuildingEntity, bi: BeltItemEntity): void {
    const cx = b.gx * WORLD_CONFIG.cellSize;
    const cz = b.gz * WORLD_CONFIG.cellSize;
    const dirSpec = DIRECTIONS[b.dir];

    const along = (bi.progress - 0.5) * WORLD_CONFIG.cellSize;
    bi.mesh.position.set(
      cx + dirSpec.dx * along + dirSpec.perpX * bi.sideOffset,
      0.48,
      cz + dirSpec.dz * along + dirSpec.perpZ * bi.sideOffset,
    );
    bi.mesh.rotation.y = dirSpec.rotY;
  }

  private updateBuildingSquash(b: PlacedBuildingEntity, dt: number): void {
    if (b.squash > 0.001) {
      b.squash = Math.max(0, b.squash - dt * 1.7);
      const s = Math.sin(b.squash * Math.PI * 3.2) * b.squash * 0.55;
      b.root.scale.set(1 + s, 1 - s * 1.15, 1 + s);
    } else {
      b.root.scale.set(1, 1, 1);
    }
  }
}
