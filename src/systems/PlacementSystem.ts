import * as THREE from 'three';
import {
  BUILDINGS_CATALOG,
  DIRECTIONS,
  PALETTE,
  TOOLS_BY_ID,
  WORLD_CONFIG,
} from '../domain/config';
import { isInsideGrid, toGridKey } from '../domain/grid';
import { evaluatePlacement } from '../domain/rules';
import type { DirectionIndex, GridKey, ItemType, ToolId } from '../domain/types';
import type {
  BuildingMeshFactory,
  GhostPreviewRig,
} from '../rendering/factories/buildingMeshFactory';
import type { HudStateStore } from '../state/HudStateStore';
import type { WorldRegistry } from '../state/WorldRegistry';
import type { PlacedBuildingEntity, PlayerRuntimeState } from '../state/entities';

const _dropPos = new THREE.Vector3();
const _dropVel = new THREE.Vector3();

/**
 * Система строительства, поворота станков/конвейеров, сноса и 3D-предпросмотра (Ghost).
 * Делегирует проверку правил чистому доменному модулю evaluatePlacement (SSOT).
 */
export class PlacementSystem {
  private ghostRig: GhostPreviewRig | null = null;
  private lastPaintedKey: GridKey | null = null;

  constructor(
    private readonly scene: THREE.Scene,
    private readonly gridDotsGroup: THREE.Group,
    private readonly buildingFactory: BuildingMeshFactory,
    private readonly world: WorldRegistry,
    private readonly hudStore: HudStateStore,
    private readonly playerState: PlayerRuntimeState,
  ) {}

  syncToolAndDirection(tool: ToolId, buildDir: DirectionIndex): void {
    this.clearGhost();
    this.lastPaintedKey = null;

    if (tool === 'vac') {
      this.gridDotsGroup.visible = false;
      return;
    }

    this.gridDotsGroup.visible = true;
    this.ghostRig = this.buildingFactory.createGhostPreview(tool);
    if (this.ghostRig) {
      this.ghostRig.group.rotation.y = this.resolveGhostRotation(tool, buildDir);
      this.scene.add(this.ghostRig.group);
    }
  }

  rotateGhost(tool: ToolId, buildDir: DirectionIndex): void {
    if (this.ghostRig) {
      this.ghostRig.group.rotation.y = this.resolveGhostRotation(tool, buildDir);
    }
  }

  resetDragPaint(): void {
    this.lastPaintedKey = null;
  }

  applyCellAction(gx: number, gz: number): void {
    const tool = this.hudStore.getActiveTool();
    if (tool === 'vac' || !isInsideGrid(gx, gz)) return;

    const key = toGridKey(gx, gz);
    if (tool === 'demolish') {
      this.demolishAt(key, gx, gz);
      this.lastPaintedKey = key;
      return;
    }

    const toolSpec = TOOLS_BY_ID[tool];
    if (!toolSpec.buildableType) return;

    const buildableType = toolSpec.buildableType;
    const buildDir = this.hudStore.getBuildDir();
    const existingCell = this.world.getCellAt(gx, gz);

    const existingInfo = existingCell
      ? existingCell.kind === 'obstacle'
        ? { type: 'obstacle' as const }
        : { type: existingCell.type, dir: existingCell.dir }
      : undefined;

    const decision = evaluatePlacement(
      gx,
      gz,
      buildableType,
      buildDir,
      existingInfo,
    );

    if (!decision.allowed) return;

    if (decision.mode === 'rotate-building' && existingCell?.kind === 'building') {
      existingCell.dir = buildDir;
      existingCell.root.rotation.y = DIRECTIONS[buildDir].rotY;
      existingCell.squash = 0.24;
      this.world.refreshConveyorTopologyAround(gx, gz);
      this.lastPaintedKey = key;
      return;
    }

    const visual = this.buildingFactory.createBuilding(buildableType);
    const cellX = gx * WORLD_CONFIG.cellSize;
    const cellZ = gz * WORLD_CONFIG.cellSize;
    const buildingSpec = BUILDINGS_CATALOG[buildableType];

    visual.root.position.set(cellX, 0, cellZ);
    visual.root.rotation.y = buildingSpec.rotatable ? DIRECTIONS[buildDir].rotY : 0;
    this.scene.add(visual.root);

    const entity: PlacedBuildingEntity = {
      kind: 'building',
      type: buildableType,
      gx,
      gz,
      dir: buildDir,
      root: visual.root,
      animParts: visual.animParts,
      ownedMaterials: visual.ownedMaterials,
      squash: 0.32,
      beltItems: [],
      queue: [],
      processing: null,
      timer: 0,
      outputBuffer: [],
      storedItems: [],
      smokeTimer: 0,
      visitedTick: false,
    };

    this.world.grid.set(key, entity);
    this.world.refreshConveyorTopologyAround(gx, gz);
    this.lastPaintedKey = key;

    // Мягкое выталкивание игрока, если высокий станок возведён прямо под ним
    if (buildingSpec.blocksPlayerMovement) {
      const dx = this.playerState.pos.x - cellX;
      const dz = this.playerState.pos.z - cellZ;
      const dist = Math.hypot(dx, dz);
      if (dist < 1.35) {
        const nx = dist > 0.01 ? dx / dist : 0;
        const nz = dist > 0.01 ? dz / dist : 1;
        this.playerState.pos.x = cellX + nx * 1.45;
        this.playerState.pos.z = cellZ + nz * 1.45;
      }
    }
  }

  updateGhostAndDragPaint(hoverGX: number, hoverGZ: number, inGrid: boolean, lmbDown: boolean): void {
    if (!lmbDown) {
      this.lastPaintedKey = null;
    }

    const tool = this.hudStore.getActiveTool();
    if (!this.ghostRig) return;

    const visible = inGrid && tool !== 'vac';
    this.ghostRig.group.visible = visible;
    if (!visible) return;

    const buildDir = this.hudStore.getBuildDir();
    this.ghostRig.group.position.set(
      hoverGX * WORLD_CONFIG.cellSize,
      0.02,
      hoverGZ * WORLD_CONFIG.cellSize,
    );
    this.ghostRig.group.rotation.y = this.resolveGhostRotation(tool, buildDir);

    const valid = this.isHoverActionValid(hoverGX, hoverGZ, tool, buildDir);
    const tintHex =
      tool === 'demolish'
        ? valid
          ? PALETTE.ghostDemolishValid
          : PALETTE.ghostDemolishIdle
        : valid
          ? PALETTE.ghostValid
          : PALETTE.ghostInvalid;

    for (const mat of this.ghostRig.tintMaterials) {
      mat.emissive.setHex(tintHex);
      mat.emissiveIntensity = 0.35;
    }

    // Протяжка линии конвейеров или массовый снос зажатой ЛКМ
    const toolSpec = TOOLS_BY_ID[tool];
    if (lmbDown && toolSpec.supportsDragPaint) {
      const key = toGridKey(hoverGX, hoverGZ);
      if (key !== this.lastPaintedKey) {
        this.applyCellAction(hoverGX, hoverGZ);
      }
    }
  }

  private demolishAt(key: GridKey, gx: number, gz: number): void {
    const building = this.world.getBuildingAt(gx, gz);
    if (!building) return;

    const recoveredItems: ItemType[] = [];
    for (const bi of building.beltItems) {
      this.scene.remove(bi.mesh);
      recoveredItems.push(bi.type);
    }
    if (building.processing) {
      recoveredItems.push(building.processing);
    }
    recoveredItems.push(
      ...building.queue,
      ...building.outputBuffer,
      ...building.storedItems,
    );

    for (let idx = 0; idx < recoveredItems.length; idx++) {
      const angle = (idx / Math.max(1, recoveredItems.length)) * Math.PI * 2;
      _dropPos.set(gx * WORLD_CONFIG.cellSize, 0.55, gz * WORLD_CONFIG.cellSize);
      _dropVel.set(Math.cos(angle) * 1.4, 1.4, Math.sin(angle) * 1.4);
      this.world.spawnFreeItem(recoveredItems[idx], _dropPos, _dropVel);
    }

    this.scene.remove(building.root);
    for (const mat of building.ownedMaterials) {
      mat.dispose();
    }
    this.world.grid.delete(key);
    this.world.refreshConveyorTopologyAround(gx, gz);
  }

  private isHoverActionValid(
    gx: number,
    gz: number,
    tool: ToolId,
    buildDir: DirectionIndex,
  ): boolean {
    if (tool === 'demolish') {
      return this.world.getBuildingAt(gx, gz) !== undefined;
    }

    const buildableType = TOOLS_BY_ID[tool].buildableType;
    if (!buildableType) return false;

    const cell = this.world.getCellAt(gx, gz);
    const existingInfo = cell
      ? cell.kind === 'obstacle'
        ? { type: 'obstacle' as const }
        : { type: cell.type, dir: cell.dir }
      : undefined;

    return evaluatePlacement(gx, gz, buildableType, buildDir, existingInfo).allowed;
  }

  private resolveGhostRotation(tool: ToolId, buildDir: DirectionIndex): number {
    return TOOLS_BY_ID[tool].rotatable ? DIRECTIONS[buildDir].rotY : 0;
  }

  private clearGhost(): void {
    if (this.ghostRig) {
      this.scene.remove(this.ghostRig.group);
      this.ghostRig.dispose();
      this.ghostRig = null;
    }
  }

  dispose(): void {
    this.clearGhost();
  }
}
