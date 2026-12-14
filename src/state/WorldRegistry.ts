import * as THREE from 'three';
import { rotateDirection, stepGrid, toGridKey } from '../domain/grid';
import { computeConveyorConnectionMask, type ExistingCellInfo } from '../domain/rules';
import type { GridCoord, GridKey, ItemType } from '../domain/types';
import type { ItemMeshFactory } from '../rendering/factories/itemMeshFactory';
import type { JunkMoundVisual } from '../rendering/factories/worldBuilder';
import type { GeometryPrototypes } from '../rendering/geometryPrototypes';
import type { MaterialLibrary } from '../rendering/materialLibrary';
import type {
  ArcProjectileEntity,
  FreeItemEntity,
  GridCellEntity,
  ParticleEntity,
  PlacedBuildingEntity,
} from './entities';

/**
 * Пространственный и сущностный реестр 3D-мира.
 * Отвечает за хранение, спавн, синхронизацию смежных бортиков конвейеров и чистое удаление сущностей.
 */
export class WorldRegistry {
  readonly grid = new Map<GridKey, GridCellEntity>();
  readonly freeItems: FreeItemEntity[] = [];
  readonly arcProjectiles: ArcProjectileEntity[] = [];
  readonly particles: ParticleEntity[] = [];
  readonly mounds: JunkMoundVisual[] = [];

  constructor(
    private readonly scene: THREE.Scene,
    private readonly itemFactory: ItemMeshFactory,
    private readonly protos: GeometryPrototypes,
    private readonly mats: MaterialLibrary,
  ) {}

  registerMoundsAndObstacles(
    mounds: readonly JunkMoundVisual[],
    blockedCells: readonly GridCoord[],
  ): void {
    this.mounds.push(...mounds);
    for (const cell of blockedCells) {
      const key = toGridKey(cell.gx, cell.gz);
      this.grid.set(key, { kind: 'obstacle', gx: cell.gx, gz: cell.gz });
    }
  }

  getBuildingAt(gx: number, gz: number): PlacedBuildingEntity | undefined {
    const cell = this.grid.get(toGridKey(gx, gz));
    return cell?.kind === 'building' ? cell : undefined;
  }

  getCellAt(gx: number, gz: number): GridCellEntity | undefined {
    return this.grid.get(toGridKey(gx, gz));
  }

  /**
   * Обновляет бортики и боковые приёмные мостики конвейеров в ячейке (gx, gz) и её 4 соседях
   * для автоматического формирования 90°-поворотов и T-образных слияний.
   */
  refreshConveyorTopologyAround(gx: number, gz: number): void {
    this.syncSingleConveyorVisual(gx, gz);
    this.syncSingleConveyorVisual(gx + 1, gz);
    this.syncSingleConveyorVisual(gx - 1, gz);
    this.syncSingleConveyorVisual(gx, gz + 1);
    this.syncSingleConveyorVisual(gx, gz - 1);
  }

  private toCellInfo(gx: number, gz: number): ExistingCellInfo | undefined {
    const cell = this.getCellAt(gx, gz);
    if (!cell) return undefined;
    if (cell.kind === 'obstacle') return { type: 'obstacle' };
    return { type: cell.type, dir: cell.dir };
  }

  private syncSingleConveyorVisual(gx: number, gz: number): void {
    const b = this.getBuildingAt(gx, gz);
    if (!b || b.type !== 'conveyor') return;

    const backCoord = stepGrid(gx, gz, rotateDirection(b.dir, 2));
    const leftMinusXCoord = stepGrid(gx, gz, rotateDirection(b.dir, 3));
    const rightPlusXCoord = stepGrid(gx, gz, rotateDirection(b.dir, 1));

    const mask = computeConveyorConnectionMask(b.dir, {
      back: this.toCellInfo(backCoord.gx, backCoord.gz),
      leftMinusX: this.toCellInfo(leftMinusXCoord.gx, leftMinusXCoord.gz),
      rightPlusX: this.toCellInfo(rightPlusXCoord.gx, rightPlusXCoord.gz),
    });

    const parts = b.animParts;
    if (parts.leftRail) parts.leftRail.visible = !mask.hasLeftInput;
    if (parts.leftApron) parts.leftApron.visible = mask.hasLeftInput;
    if (parts.rightRail) parts.rightRail.visible = !mask.hasRightInput;
    if (parts.rightApron) parts.rightApron.visible = mask.hasRightInput;

    // Если поток входит сбоку, а сзади входа нет — закрываем задний торец бортиком угла
    const isCornerTurn = (mask.hasLeftInput || mask.hasRightInput) && !mask.hasBackInput;
    if (parts.backRail) parts.backRail.visible = isCornerTurn;
    if (parts.backInputChevron) parts.backInputChevron.visible = !isCornerTurn;
  }

  /**
   * Единая синхронизация 3D-паллеты Склада с массивом реально хранящихся предметов storedItems (DRY):
   * отображает точную форму и пластилиновый цвет каждого накопленного предмета.
   */
  syncStorageVisuals(building: PlacedBuildingEntity): void {
    const crates = building.animParts.crates;
    if (!crates) return;

    const total = building.storedItems.length;
    // При превышении числа визуальных слотов показываем верхние предметы стека (те, что всасываются первыми)
    const startOffset = Math.max(0, total - crates.length);

    for (let i = 0; i < crates.length; i++) {
      const itemIdx = startOffset + i;
      const slotMesh = crates[i];
      if (itemIdx < total) {
        const itemType = building.storedItems[itemIdx];
        slotMesh.visible = true;
        slotMesh.geometry = this.protos.getItemPreviewGeometry(itemType);
        slotMesh.material = this.mats.getItemPreviewMaterial(itemType);
      } else {
        slotMesh.visible = false;
      }
    }
  }

  spawnFreeItem(
    type: ItemType,
    pos: THREE.Vector3,
    vel: THREE.Vector3 = new THREE.Vector3(),
  ): FreeItemEntity {
    const mesh = this.itemFactory.create(type);
    mesh.position.copy(pos);
    mesh.rotation.set(
      Math.random() * Math.PI * 0.25,
      Math.random() * Math.PI * 2,
      Math.random() * Math.PI * 0.25,
    );
    this.scene.add(mesh);

    const entity: FreeItemEntity = {
      type,
      mesh,
      pos: pos.clone(),
      vel: vel.clone(),
      rotVel: new THREE.Vector3(
        (Math.random() - 0.5) * 3,
        (Math.random() - 0.5) * 3,
        (Math.random() - 0.5) * 3,
      ),
      beingSucked: false,
      suckCooldown: 0.25,
    };
    this.freeItems.push(entity);
    return entity;
  }

  removeFreeItemAt(index: number): void {
    const item = this.freeItems[index];
    if (!item) return;
    this.scene.remove(item.mesh);
    this.freeItems.splice(index, 1);
  }

  spawnArcProjectile(
    type: ItemType,
    start: THREE.Vector3,
    end: THREE.Vector3,
    targetKey: GridKey,
    duration: number,
  ): void {
    const mesh = this.itemFactory.create(type);
    mesh.position.copy(start);
    this.scene.add(mesh);

    this.arcProjectiles.push({
      type,
      mesh,
      start: start.clone(),
      end: end.clone(),
      targetKey,
      t: 0,
      duration,
    });
  }

  removeArcProjectileAt(index: number): void {
    const proj = this.arcProjectiles[index];
    if (!proj) return;
    this.scene.remove(proj.mesh);
    this.arcProjectiles.splice(index, 1);
  }

  spawnSmokePuff(pos: THREE.Vector3): void {
    const mesh = new THREE.Mesh(this.protos.smokeBall, this.mats.smoke);
    mesh.position.copy(pos);
    mesh.scale.setScalar(0.5);
    this.scene.add(mesh);

    this.particles.push({
      kind: 'smoke',
      mesh,
      vel: new THREE.Vector3(
        (Math.random() - 0.5) * 0.5,
        1.4 + Math.random() * 0.5,
        (Math.random() - 0.5) * 0.5,
      ),
      age: 0,
      life: 1.5,
    });
  }

  spawnSparkle(pos: THREE.Vector3, colorHex: number): void {
    const sharedSparkleMat = this.mats.getSparkleMaterial(colorHex);
    for (let s = 0; s < 5; s++) {
      const mesh = new THREE.Mesh(this.protos.smokeBall, sharedSparkleMat);
      mesh.position.copy(pos);
      mesh.scale.setScalar(0.32);
      this.scene.add(mesh);

      const ang = (s / 5) * Math.PI * 2 + Math.random() * 0.45;
      this.particles.push({
        kind: 'spark',
        mesh,
        vel: new THREE.Vector3(Math.cos(ang) * 1.85, 2.5, Math.sin(ang) * 1.85),
        age: 0,
        life: 0.58,
      });
    }
  }

  removeParticleAt(index: number): void {
    const p = this.particles[index];
    if (!p) return;
    this.scene.remove(p.mesh);
    this.particles.splice(index, 1);
  }

  disposeAll(): void {
    for (const cell of this.grid.values()) {
      if (cell.kind === 'building') {
        for (const bi of cell.beltItems) {
          this.scene.remove(bi.mesh);
        }
        this.scene.remove(cell.root);
        for (const mat of cell.ownedMaterials) {
          mat.dispose();
        }
      }
    }
    this.grid.clear();

    for (const fi of this.freeItems) this.scene.remove(fi.mesh);
    this.freeItems.length = 0;

    for (const ap of this.arcProjectiles) this.scene.remove(ap.mesh);
    this.arcProjectiles.length = 0;

    for (const p of this.particles) this.scene.remove(p.mesh);
    this.particles.length = 0;
  }
}
