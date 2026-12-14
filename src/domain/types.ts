export type RawTrashType = 'metal' | 'plastic' | 'tech';
export type CubeItemType = 'cube_metal' | 'cube_plastic' | 'cube_tech';
export type SmeltedItemType = 'slag' | 'iron_ingot' | 'ingot' | 'gold_ingot';

export type ItemType = RawTrashType | CubeItemType | SmeltedItemType;
export type ItemCategory = 'raw' | 'cube' | 'smelted';

export type BuildableType =
  | 'conveyor'
  | 'recycler'
  | 'furnace'
  | 'reclaimer'
  | 'storage'
  | 'autovac';
export type GridCellType = BuildableType | 'obstacle';
export type ToolId = 'vac' | BuildableType | 'demolish';

export type DirectionIndex = 0 | 1 | 2 | 3;
export type GridKey = `${number},${number}`;

/**
 * Отношение направления входа предмета к ориентации принимающего модуля:
 * - 'back'     — со стороны входного порта (-Z в локальных координатах станка)
 * - 'front'    — навстречу выходному порту (+Z)
 * - 'side-cw'  — сбоку (+90° по часовой)
 * - 'side-ccw' — сбоку (-90° против часовой)
 * - 'overhead' — подача сверху (дуговой бросок из грави-пылесоса или падение в воронку)
 */
export type PortEntryRelation = 'back' | 'front' | 'side-cw' | 'side-ccw' | 'overhead';

export interface ConveyorConnectionMask {
  readonly hasBackInput: boolean;
  readonly hasLeftInput: boolean;
  readonly hasRightInput: boolean;
}

export interface GridCoord {
  readonly gx: number;
  readonly gz: number;
}

export interface WorldPoint2D {
  readonly x: number;
  readonly z: number;
}

export interface DirectionSpec {
  readonly index: DirectionIndex;
  readonly dx: number;
  readonly dz: number;
  readonly rotY: number;
  readonly perpX: number;
  readonly perpZ: number;
}

export type ItemVisualShape =
  | 'scrap_metal'
  | 'scrap_plastic'
  | 'scrap_tech'
  | 'cube'
  | 'slag'
  | 'ingot';

export interface ItemSpec {
  readonly id: ItemType;
  readonly label: string;
  readonly shortLabel: string;
  readonly category: ItemCategory;
  readonly shape: ItemVisualShape;
  readonly colorHex: number;
  readonly accentHex: number;
  /** Является ли предмет выплавленным металлическим слитком */
  readonly isIngot: boolean;
  /** Вероятностный вес при генерации на свалке (0 для переработанных предметов) */
  readonly spawnWeight: number;
}

export interface BuildingSpec {
  readonly id: BuildableType;
  readonly label: string;
  readonly rotatable: boolean;
  readonly blocksPlayerMovement: boolean;
  readonly acceptsArcFeed: boolean;
  readonly hasDirectionalInputPort: boolean;
  readonly hasDirectionalOutputPort: boolean;
  readonly maxQueueSize: number;
  readonly maxOutputBuffer: number;
  readonly processDurationSec: number;
}

export interface ToolSpec {
  readonly id: ToolId;
  readonly label: string;
  readonly tooltip: string;
  readonly hotkeys: readonly string[];
  readonly buildableType: BuildableType | null;
  readonly rotatable: boolean;
  readonly supportsDragPaint: boolean;
  readonly variant: 'default' | 'danger';
}

export type MoundKind = 'car' | 'pipes' | 'tires' | 'tank' | 'mini';

export interface MoundConfig {
  readonly id: string;
  readonly x: number;
  readonly z: number;
  readonly radius: number;
  readonly kind: MoundKind;
  readonly rotY: number;
}

export type InventoryCounts = Readonly<Record<ItemType, number>>;

export interface InventorySnapshot {
  readonly counts: InventoryCounts;
  readonly nonEmptyItems: readonly ItemType[];
  readonly totalCount: number;
  readonly capacity: number;
  readonly selectedItem: ItemType | null;
  readonly lastAddedItem: ItemType | null;
  readonly gainSeq: number;
}

export interface HudSnapshot {
  readonly inventory: InventorySnapshot;
  readonly activeTool: ToolId;
  readonly buildDir: DirectionIndex;
  readonly touchEnabled: boolean;
}
