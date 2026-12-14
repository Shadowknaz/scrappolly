import {
  BUILDINGS_CATALOG,
  DIRECTIONS,
  ITEMS_CATALOG,
  RAW_TRASH_TYPES,
  WORLD_CONFIG,
} from './config';
import { isInsideGrid, rotateDirection } from './grid';
import type {
  BuildableType,
  ConveyorConnectionMask,
  CubeItemType,
  DirectionIndex,
  GridCellType,
  ItemType,
  PortEntryRelation,
  RawTrashType,
  SmeltedItemType,
  WorldPoint2D,
} from './types';

export function isRawTrash(type: ItemType): type is RawTrashType {
  return ITEMS_CATALOG[type].category === 'raw';
}

export function isCubeItem(type: ItemType): type is CubeItemType {
  return ITEMS_CATALOG[type].category === 'cube';
}

export function isIngotItem(type: ItemType): boolean {
  return ITEMS_CATALOG[type].isIngot;
}

/**
 * Выбор случайного типа сырого мусора по весам из ITEMS_CATALOG (SSOT).
 */
export function rollRandomTrashType(randomValue: number): RawTrashType {
  let cumulative = 0;
  for (const rawType of RAW_TRASH_TYPES) {
    cumulative += ITEMS_CATALOG[rawType].spawnWeight;
    if (randomValue < cumulative) {
      return rawType;
    }
  }
  return 'tech';
}

export interface ExistingCellInfo {
  readonly type: GridCellType;
  readonly dir?: DirectionIndex;
}

export type PlacementDecision =
  | { readonly allowed: true; readonly mode: 'place' }
  | { readonly allowed: true; readonly mode: 'rotate-building' }
  | {
      readonly allowed: false;
      readonly reason: 'out-of-bounds' | 'occupied';
    };

/**
 * Чистое правило проверки возможности постройки и разворота модулей на сетке.
 */
export function evaluatePlacement(
  gx: number,
  gz: number,
  buildableType: BuildableType,
  buildDir: DirectionIndex,
  existing: ExistingCellInfo | undefined,
): PlacementDecision {
  if (!isInsideGrid(gx, gz)) {
    return { allowed: false, reason: 'out-of-bounds' };
  }

  const spec = BUILDINGS_CATALOG[buildableType];

  if (existing) {
    if (
      spec.rotatable &&
      existing.type === buildableType &&
      existing.dir !== undefined &&
      existing.dir !== buildDir
    ) {
      return { allowed: true, mode: 'rotate-building' };
    }
    return { allowed: false, reason: 'occupied' };
  }

  return { allowed: true, mode: 'place' };
}

/**
 * Рецепт Дробилки: сырой мусор -> прессованный брикет вторсырья.
 */
const RECYCLER_RECIPES: Readonly<Record<RawTrashType, CubeItemType>> = {
  metal: 'cube_metal',
  plastic: 'cube_plastic',
  tech: 'cube_tech',
};

export function resolveRecyclerRecipe(input: ItemType): CubeItemType | null {
  if (!isRawTrash(input)) return null;
  return RECYCLER_RECIPES[input];
}

/**
 * Рецепт Печи (выплавка слитков):
 * - Техно-куб -> Золотой слиток
 * - Брикет металла или сырой технолом -> Медный слиток
 * - Сырой металлолом -> Стальной слиток
 * - Пластик и брикет пластика -> Полимерный шлак (для Утилизатора/Склада, чтобы смешанная лента не клинила)
 */
export function resolveFurnaceRecipe(input: ItemType): SmeltedItemType | null {
  switch (input) {
    case 'cube_tech':
      return 'gold_ingot';
    case 'cube_metal':
    case 'tech':
      return 'ingot';
    case 'metal':
      return 'iron_ingot';
    case 'plastic':
    case 'cube_plastic':
      return 'slag';
    default:
      return null;
  }
}

/**
 * Рецепт Утилизатора (физическая переработка без абстрактного счётчика ресурсов):
 * - Полимерный шлак -> извлечение ценного Технолома ('tech')
 * - Прессованные брикеты -> распаковка обратно в исходное сырьё
 */
export function resolveReclaimerRecipe(input: ItemType): RawTrashType | null {
  switch (input) {
    case 'slag':
      return 'tech';
    case 'cube_metal':
      return 'metal';
    case 'cube_plastic':
      return 'plastic';
    case 'cube_tech':
      return 'tech';
    default:
      return null;
  }
}

/**
 * Определяет, с какой стороны относительно ориентации станка targetDir входит предмет,
 * движущийся в направлении entryDir (или null при подаче сверху).
 */
export function resolvePortEntryRelation(
  targetDir: DirectionIndex,
  entryDir: DirectionIndex | null,
): PortEntryRelation {
  if (entryDir === null) return 'overhead';
  if (entryDir === targetDir) return 'back';
  if (entryDir === rotateDirection(targetDir, 2)) return 'front';
  if (entryDir === rotateDirection(targetDir, 1)) return 'side-cw';
  return 'side-ccw';
}

/**
 * Проверяет, направлен ли выходной порт постройки в сторону stepDirFromSource.
 */
export function doesBuildingOutputTowards(
  sourceType: GridCellType,
  sourceDir: DirectionIndex,
  stepDirFromSource: DirectionIndex,
): boolean {
  if (sourceType === 'obstacle') return false;
  const spec = BUILDINGS_CATALOG[sourceType];
  return spec.hasDirectionalOutputPort && sourceDir === stepDirFromSource;
}

/**
 * Проверяет, открыт ли входной порт станка/конвейера для подачи с направления entryDir:
 * - Склад: принимает со всех 4 сторон и сверху.
 * - Конвейер: принимает сзади, слева, справа и сверху; блокирует встречную подачу в выходной торец ('front').
 * - Дробилка, Печь, Утилизатор: автоматическую подачу принимают строго через задний порт ВХОД ('back'),
 *   а также ручную подачу сверху ('overhead') в приёмную воронку; подача в выходной лоток или глухие борта запрещена.
 */
export function canBuildingAcceptFromPort(
  buildingType: GridCellType,
  buildingDir: DirectionIndex,
  entryDir: DirectionIndex | null,
): boolean {
  if (buildingType === 'obstacle' || buildingType === 'autovac') {
    return false;
  }

  if (buildingType === 'storage') {
    return true;
  }

  const relation = resolvePortEntryRelation(buildingDir, entryDir);

  if (buildingType === 'conveyor') {
    return relation !== 'front';
  }

  if (
    buildingType === 'recycler' ||
    buildingType === 'furnace' ||
    buildingType === 'reclaimer'
  ) {
    return relation === 'back' || relation === 'overhead';
  }

  return false;
}

export interface ConveyorEntrySlot {
  readonly progress: number;
  readonly sideOffset: number;
}

/**
 * Вычисляет геометрически точную точку входа предмета на ленту конвейера
 * (без телепортации на угол при боковом повороте 90°) и проверяет свободный интервал.
 */
export function computeConveyorEntrySlot(
  buildingGX: number,
  buildingGZ: number,
  buildingDir: DirectionIndex,
  entryDir: DirectionIndex | null,
  existingProgresses: readonly number[],
  fromWorldPos: WorldPoint2D | null = null,
): ConveyorEntrySlot | null {
  if (existingProgresses.length >= WORLD_CONFIG.conveyorMaxItems) {
    return null;
  }

  const relation = resolvePortEntryRelation(buildingDir, entryDir);
  if (relation === 'front') {
    return null;
  }

  let progress = 0.06;
  let sideOffset = 0;

  if (relation === 'back') {
    progress = 0.06;
    sideOffset = 0;
  } else if (relation === 'side-cw') {
    progress = 0.46;
    sideOffset = 0.52;
  } else if (relation === 'side-ccw') {
    progress = 0.46;
    sideOffset = -0.52;
  } else {
    if (fromWorldPos) {
      const relX = fromWorldPos.x - buildingGX * WORLD_CONFIG.cellSize;
      const relZ = fromWorldPos.z - buildingGZ * WORLD_CONFIG.cellSize;
      const dirSpec = DIRECTIONS[buildingDir];
      const alongWorld = relX * dirSpec.dx + relZ * dirSpec.dz;
      progress = Math.max(0.08, Math.min(0.62, alongWorld / WORLD_CONFIG.cellSize + 0.5));
      sideOffset = calculateBeltLateralOffset(buildingGX, buildingGZ, buildingDir, fromWorldPos);
    } else {
      progress = 0.24;
      sideOffset = 0;
    }
  }

  const minGap = WORLD_CONFIG.conveyorMinSpacing * 0.92;
  for (let i = 0; i < existingProgresses.length; i++) {
    if (Math.abs(existingProgresses[i] - progress) < minGap) {
      return null;
    }
  }

  return { progress, sideOffset };
}

/**
 * Вычисляет маску подключённых входных потоков к ячейке конвейера для авто-поворотов бортиков.
 */
export function computeConveyorConnectionMask(
  conveyorDir: DirectionIndex,
  neighbors: {
    readonly back?: ExistingCellInfo;
    readonly leftMinusX?: ExistingCellInfo;
    readonly rightPlusX?: ExistingCellInfo;
  },
): ConveyorConnectionMask {
  const hasBackInput =
    neighbors.back !== undefined &&
    neighbors.back.dir !== undefined &&
    doesBuildingOutputTowards(neighbors.back.type, neighbors.back.dir, conveyorDir);

  const leftEntryDir = rotateDirection(conveyorDir, 1);
  const hasLeftInput =
    neighbors.leftMinusX !== undefined &&
    neighbors.leftMinusX.dir !== undefined &&
    doesBuildingOutputTowards(
      neighbors.leftMinusX.type,
      neighbors.leftMinusX.dir,
      leftEntryDir,
    );

  const rightEntryDir = rotateDirection(conveyorDir, 3);
  const hasRightInput =
    neighbors.rightPlusX !== undefined &&
    neighbors.rightPlusX.dir !== undefined &&
    doesBuildingOutputTowards(
      neighbors.rightPlusX.type,
      neighbors.rightPlusX.dir,
      rightEntryDir,
    );

  return { hasBackInput, hasLeftInput, hasRightInput };
}

/**
 * Проверяет, способен ли станок, конвейер или склад принять предмет данного типа
 * с учётом стороны входа (Вход/Выход), рецепта и заполненности очереди/ленты/паллеты.
 */
export function canMachineAcceptItem(
  buildingType: GridCellType,
  itemType: ItemType,
  currentQueueLength: number,
  buildingDir: DirectionIndex = 0,
  entryDir: DirectionIndex | null = null,
  beltProgresses?: readonly number[],
): boolean {
  if (!canBuildingAcceptFromPort(buildingType, buildingDir, entryDir)) {
    return false;
  }

  if (buildingType === 'conveyor') {
    const progresses =
      beltProgresses ??
      (currentQueueLength === 0
        ? []
        : Array.from({ length: currentQueueLength }, (_, idx) => 0.9 - idx * 0.45));
    return (
      computeConveyorEntrySlot(0, 0, buildingDir, entryDir, progresses, null) !== null
    );
  }

  if (buildingType === 'obstacle' || buildingType === 'autovac') {
    return false;
  }

  const spec = BUILDINGS_CATALOG[buildingType];
  if (currentQueueLength >= spec.maxQueueSize) {
    return false;
  }

  if (buildingType === 'storage') {
    return true;
  }

  if (buildingType === 'recycler') {
    return resolveRecyclerRecipe(itemType) !== null;
  }

  if (buildingType === 'furnace') {
    return resolveFurnaceRecipe(itemType) !== null;
  }

  if (buildingType === 'reclaimer') {
    return resolveReclaimerRecipe(itemType) !== null;
  }

  return false;
}

/**
 * Единое доменное правило попадания точки в зону всасывания грави-пылесоса (DRY):
 * используется одновременно для свободных предметов на земле, предметов на лентах конвейеров
 * и накопленных предметов на паллетах складов.
 */
export interface VacuumFieldQuery {
  readonly nozzleX: number;
  readonly nozzleY: number;
  readonly nozzleZ: number;
  readonly aimDirX: number;
  readonly aimDirZ: number;
  readonly cursorX: number;
  readonly cursorZ: number;
  readonly allowCloseBypass: boolean;
}

export interface VacuumTargetCheck {
  readonly inZone: boolean;
  readonly distToNozzle: number;
  readonly distToCursor: number;
}

export function evaluateVacuumTarget(
  targetX: number,
  targetY: number,
  targetZ: number,
  field: VacuumFieldQuery,
): VacuumTargetCheck {
  const dx = targetX - field.nozzleX;
  const dy = targetY - field.nozzleY;
  const dz = targetZ - field.nozzleZ;
  const distToNozzle = Math.hypot(dx, dy, dz);
  const distToCursor = Math.hypot(targetX - field.cursorX, targetZ - field.cursorZ);

  if (distToNozzle > WORLD_CONFIG.vacuumMaxRange) {
    return { inZone: false, distToNozzle, distToCursor };
  }

  const horizLen = Math.hypot(dx, dz);
  const dot =
    horizLen > 1e-5
      ? (dx / horizLen) * field.aimDirX + (dz / horizLen) * field.aimDirZ
      : 1;

  const nearCursor = distToCursor < WORLD_CONFIG.vacuumCursorAssistRadius;
  const inCone = dot > WORLD_CONFIG.vacuumConeDotThreshold;
  const closeBypass =
    field.allowCloseBypass && distToNozzle < WORLD_CONFIG.vacuumCloseConeBypassDist;

  return {
    inZone: closeBypass || inCone || nearCursor,
    distToNozzle,
    distToCursor,
  };
}

/**
 * Вычисляет боковое смещение предмета при подаче сверху на ленту конвейера.
 */
export function calculateBeltLateralOffset(
  buildingGX: number,
  buildingGZ: number,
  buildingDir: DirectionIndex,
  fromWorldPos: WorldPoint2D | null,
): number {
  if (!fromWorldPos) return 0;
  const relX = fromWorldPos.x - buildingGX * WORLD_CONFIG.cellSize;
  const relZ = fromWorldPos.z - buildingGZ * WORLD_CONFIG.cellSize;
  const dirSpec = DIRECTIONS[buildingDir];
  const rawOffset = relX * dirSpec.perpX + relZ * dirSpec.perpZ;
  return Math.max(-0.54, Math.min(0.54, rawOffset));
}

/**
 * Вычисляет новый прогресс предмета на ленте конвейера с учётом идущего впереди предмета.
 */
export function computeNextBeltProgress(
  currentProgress: number,
  aheadItemProgress: number | null,
  dt: number,
  beltSpeed: number = WORLD_CONFIG.conveyorBeltSpeed,
): number {
  const maxProgress =
    aheadItemProgress === null
      ? 1.02
      : Math.max(currentProgress, aheadItemProgress - WORLD_CONFIG.conveyorMinSpacing);
  return Math.min(maxProgress, currentProgress + beltSpeed * dt);
}

export function computeSpawnInterval(activeFreeItemsCount: number): number {
  return activeFreeItemsCount < WORLD_CONFIG.lowTrashThreshold
    ? WORLD_CONFIG.fastSpawnIntervalSec
    : WORLD_CONFIG.normalSpawnIntervalSec;
}
