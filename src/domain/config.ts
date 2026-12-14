import type {
  BuildableType,
  BuildingSpec,
  DirectionIndex,
  DirectionSpec,
  ItemSpec,
  ItemType,
  MoundConfig,
  RawTrashType,
  ToolId,
  ToolSpec,
} from './types';

/**
 * Единый источник истины (SSOT) параметров мира, физики и экономики.
 */
export const WORLD_CONFIG = {
  cellSize: 2.0,
  gridHalf: 11,
  worldLimit: 29.0,
  itemBoundsLimit: 28.5,
  maxFreeTrash: 95,
  initialTrashCount: 82,
  lowTrashThreshold: 45,
  fastSpawnIntervalSec: 0.55,
  normalSpawnIntervalSec: 1.45,
  inventoryCapacity: 60,
  ejectCooldownSec: 0.14,
  buildingVacuumExtractIntervalSec: 0.075,
  playerSpeed: 7.4,
  playerSpawn: { x: 0, z: 5 },
  buildingCollisionRadius: 1.28,
  moundCollisionPadding: 0.35,
  conveyorBeltSpeed: 0.96,
  conveyorMaxItems: 3,
  conveyorMinSpacing: 0.36,
  conveyorPlayerDriftSpeed: 1.5,
  machineFloorPileLimit: 8,
  autovacSearchRadius: 8.8,
  autovacCaptureDistance: 0.78,
  autovacDischargeDelaySec: 0.25,
  vacuumMaxRange: 10.2,
  vacuumCaptureDistance: 1.05,
  vacuumCloseConeBypassDist: 1.9,
  vacuumConeDotThreshold: 0.52,
  vacuumCursorAssistRadius: 2.9,
  arcFeedMaxRange: 14.5,
  gravityAccel: 17.5,
  groundItemRestY: 0.23,
} as const;

/**
 * Таблица четырёх ортогональных направлений (0: +Z, 1: +X, 2: -Z, 3: -X).
 */
export const DIRECTIONS: readonly [DirectionSpec, DirectionSpec, DirectionSpec, DirectionSpec] = [
  { index: 0, dx: 0, dz: 1, rotY: 0, perpX: -1, perpZ: 0 },
  { index: 1, dx: 1, dz: 0, rotY: Math.PI * 0.5, perpX: 0, perpZ: 1 },
  { index: 2, dx: 0, dz: -1, rotY: Math.PI, perpX: 1, perpZ: 0 },
  { index: 3, dx: -1, dz: 0, rotY: Math.PI * 1.5, perpX: 0, perpZ: -1 },
] as const;

export function getDirectionSpec(dir: DirectionIndex): DirectionSpec {
  return DIRECTIONS[dir];
}

/**
 * Палитра матового пластилина (единый реестр цветов для 3D-материалов, эффектов и UI-иконок).
 */
export const PALETTE = {
  bg: 0xdfd4c5,
  ground: 0xcabaa4,
  groundYard: 0xd5c7b4,
  gridDot: 0x9e8c78,
  rust: 0xb55939,
  iron: 0x6c737a,
  silver: 0xaab5bf,
  darkClay: 0x3e3d40,
  slate: 0x58626b,
  teal: 0x4b9396,
  portInput: 0x2f9ca0,
  portInputGlow: 0x1c787c,
  portOutput: 0xe28732,
  portOutputGlow: 0xc46514,
  ochre: 0xd9993f,
  amberCrystal: 0xf2ab27,
  coral: 0xcf6353,
  sage: 0x5f8265,
  sand: 0xb88c5e,
  woodDark: 0x735943,
  cream: 0xf2eadf,
  copper: 0xdf7b3e,
  gold: 0xebb142,
  ember: 0xff7b29,
  emberGlow: 0xff5e14,
  playerSuit: 0x49748a,
  playerSkin: 0xe6b897,
  smoke: 0xeae3d9,
  glassClay: 0xd9ecee,
  vortex: 0x7be0d6,
  vortexGlow: 0x34b3a8,
  ghostValid: 0x67b878,
  ghostInvalid: 0xd65b4f,
  ghostDemolishValid: 0xd9534f,
  ghostDemolishIdle: 0x8c8279,
} as const;

/**
 * Канонический порядок всех типов предметов для единого инвентаря и перебора слотов (SSOT).
 */
export const ITEM_TYPES: readonly ItemType[] = [
  'metal',
  'plastic',
  'tech',
  'cube_metal',
  'cube_plastic',
  'cube_tech',
  'slag',
  'iron_ingot',
  'ingot',
  'gold_ingot',
] as const;

/**
 * SSOT каталог всех типов предметов: названия, визуальная форма, палитра (3D и UI) и веса спавна.
 */
export const ITEMS_CATALOG: Readonly<Record<ItemType, ItemSpec>> = {
  metal: {
    id: 'metal',
    label: 'Металлолом',
    shortLabel: 'Металл',
    category: 'raw',
    shape: 'scrap_metal',
    colorHex: PALETTE.rust,
    accentHex: PALETTE.iron,
    isIngot: false,
    spawnWeight: 0.45,
  },
  plastic: {
    id: 'plastic',
    label: 'Пластик',
    shortLabel: 'Пластик',
    category: 'raw',
    shape: 'scrap_plastic',
    colorHex: PALETTE.teal,
    accentHex: PALETTE.coral,
    isIngot: false,
    spawnWeight: 0.39,
  },
  tech: {
    id: 'tech',
    label: 'Технолом',
    shortLabel: 'Техно',
    category: 'raw',
    shape: 'scrap_tech',
    colorHex: PALETTE.sage,
    accentHex: PALETTE.ochre,
    isIngot: false,
    spawnWeight: 0.16,
  },
  cube_metal: {
    id: 'cube_metal',
    label: 'Брикет металла',
    shortLabel: 'Бр. металла',
    category: 'cube',
    shape: 'cube',
    colorHex: PALETTE.iron,
    accentHex: PALETTE.darkClay,
    isIngot: false,
    spawnWeight: 0,
  },
  cube_plastic: {
    id: 'cube_plastic',
    label: 'Брикет пластика',
    shortLabel: 'Бр. пластика',
    category: 'cube',
    shape: 'cube',
    colorHex: PALETTE.teal,
    accentHex: PALETTE.cream,
    isIngot: false,
    spawnWeight: 0,
  },
  cube_tech: {
    id: 'cube_tech',
    label: 'Техно-куб',
    shortLabel: 'Техно-куб',
    category: 'cube',
    shape: 'cube',
    colorHex: PALETTE.sage,
    accentHex: PALETTE.gold,
    isIngot: false,
    spawnWeight: 0,
  },
  slag: {
    id: 'slag',
    label: 'Полимерный шлак',
    shortLabel: 'Шлак',
    category: 'smelted',
    shape: 'slag',
    colorHex: PALETTE.darkClay,
    accentHex: PALETTE.rust,
    isIngot: false,
    spawnWeight: 0,
  },
  iron_ingot: {
    id: 'iron_ingot',
    label: 'Стальной слиток',
    shortLabel: 'Сталь',
    category: 'smelted',
    shape: 'ingot',
    colorHex: PALETTE.silver,
    accentHex: PALETTE.iron,
    isIngot: true,
    spawnWeight: 0,
  },
  ingot: {
    id: 'ingot',
    label: 'Медный слиток',
    shortLabel: 'Медь',
    category: 'smelted',
    shape: 'ingot',
    colorHex: PALETTE.copper,
    accentHex: PALETTE.gold,
    isIngot: true,
    spawnWeight: 0,
  },
  gold_ingot: {
    id: 'gold_ingot',
    label: 'Золотой слиток',
    shortLabel: 'Золото',
    category: 'smelted',
    shape: 'ingot',
    colorHex: PALETTE.gold,
    accentHex: PALETTE.cream,
    isIngot: true,
    spawnWeight: 0,
  },
};

export const RAW_TRASH_TYPES: readonly RawTrashType[] = ['metal', 'plastic', 'tech'] as const;

/**
 * SSOT каталог всех возводимых модулей завода с описанием портов входа/выхода и буферов хранения.
 */
export const BUILDINGS_CATALOG: Readonly<Record<BuildableType, BuildingSpec>> = {
  conveyor: {
    id: 'conveyor',
    label: 'Конвейер',
    rotatable: true,
    blocksPlayerMovement: false,
    acceptsArcFeed: true,
    hasDirectionalInputPort: true,
    hasDirectionalOutputPort: true,
    maxQueueSize: 3,
    maxOutputBuffer: 0,
    processDurationSec: 0,
  },
  recycler: {
    id: 'recycler',
    label: 'Дробилка',
    rotatable: true,
    blocksPlayerMovement: true,
    acceptsArcFeed: true,
    hasDirectionalInputPort: true,
    hasDirectionalOutputPort: true,
    maxQueueSize: 5,
    maxOutputBuffer: 3,
    processDurationSec: 1.15,
  },
  furnace: {
    id: 'furnace',
    label: 'Печь',
    rotatable: true,
    blocksPlayerMovement: true,
    acceptsArcFeed: true,
    hasDirectionalInputPort: true,
    hasDirectionalOutputPort: true,
    maxQueueSize: 5,
    maxOutputBuffer: 3,
    processDurationSec: 1.45,
  },
  reclaimer: {
    id: 'reclaimer',
    label: 'Утилизатор',
    rotatable: true,
    blocksPlayerMovement: true,
    acceptsArcFeed: true,
    hasDirectionalInputPort: true,
    hasDirectionalOutputPort: true,
    maxQueueSize: 6,
    maxOutputBuffer: 3,
    processDurationSec: 0.9,
  },
  storage: {
    id: 'storage',
    label: 'Склад',
    rotatable: false,
    blocksPlayerMovement: true,
    acceptsArcFeed: true,
    hasDirectionalInputPort: false,
    hasDirectionalOutputPort: false,
    maxQueueSize: 36,
    maxOutputBuffer: 0,
    processDurationSec: 0,
  },
  autovac: {
    id: 'autovac',
    label: 'Авто-сбор',
    rotatable: true,
    blocksPlayerMovement: true,
    acceptsArcFeed: false,
    hasDirectionalInputPort: false,
    hasDirectionalOutputPort: true,
    maxQueueSize: 4,
    maxOutputBuffer: 2,
    processDurationSec: 0.25,
  },
};

function createBuildToolSpec(
  buildableType: BuildableType,
  hotkeys: readonly string[],
  tooltip: string,
  supportsDragPaint = false,
): ToolSpec {
  const bSpec = BUILDINGS_CATALOG[buildableType];
  return {
    id: buildableType,
    label: bSpec.label,
    tooltip,
    hotkeys,
    buildableType,
    rotatable: bSpec.rotatable,
    supportsDragPaint,
    variant: 'default',
  };
}

/**
 * SSOT реестр всех инструментов игрока (используется одновременно в UI-доке, хоткеях и системах).
 * Флаги поворачиваемости наследуются напрямую из BUILDINGS_CATALOG (DRY).
 */
export const TOOLS_CATALOG: readonly ToolSpec[] = [
  {
    id: 'vac',
    label: 'Пылесос',
    tooltip: 'Грави-пылесос: сбор предметов с земли, конвейеров и складов + подача из инвентаря (1)',
    hotkeys: ['Digit1'],
    buildableType: null,
    rotatable: false,
    supportsDragPaint: false,
    variant: 'default',
  },
  createBuildToolSpec(
    'conveyor',
    ['Digit2'],
    'Конвейер: авто-повороты и слияние потоков сзади/сбоку -> выход вперёд; можно пылесосить с ленты (2)',
    true,
  ),
  createBuildToolSpec(
    'recycler',
    ['Digit3'],
    'Дробилка: бирюзовый ВХОД сзади -> прессует мусор в брикеты на ВЫХОД спереди (3)',
  ),
  createBuildToolSpec(
    'furnace',
    ['Digit4'],
    'Печь: бирюзовый ВХОД сзади -> плавит металл и брикеты, ВЫХОД СЛИТКОВ на литейный лоток спереди (4)',
  ),
  createBuildToolSpec(
    'reclaimer',
    ['Digit5'],
    'Утилизатор: извлекает технолом из полимерного шлака и разбирает брикеты обратно в сырьё (5)',
  ),
  createBuildToolSpec(
    'storage',
    ['Digit6'],
    'Склад: хранит предметы и слитки со всех 4 сторон; забирайте накопленное пылесосом (6)',
  ),
  createBuildToolSpec(
    'autovac',
    ['Digit7'],
    'Авто-сбор: сам всасывает мусор вокруг и выгружает через передний ВЫХОД на конвейер или в станок (7)',
  ),
  {
    id: 'demolish',
    label: 'Снос',
    tooltip: 'Разобрать постройку со 100% возвратом всех предметов внутри (X / 8)',
    hotkeys: ['KeyX', 'Digit8'],
    buildableType: null,
    rotatable: false,
    supportsDragPaint: true,
    variant: 'danger',
  },
] as const;

export const TOOLS_BY_ID: Readonly<Record<ToolId, ToolSpec>> = TOOLS_CATALOG.reduce(
  (acc, spec) => {
    acc[spec.id] = spec;
    return acc;
  },
  {} as Record<ToolId, ToolSpec>,
);

/**
 * Автоматически сгенерированная таблица клавиатурных кодов -> ToolId из TOOLS_CATALOG.
 */
export const HOTKEY_TO_TOOL: Readonly<Record<string, ToolId>> = TOOLS_CATALOG.reduce(
  (acc, spec) => {
    for (const code of spec.hotkeys) {
      acc[code] = spec.id;
    }
    return acc;
  },
  {} as Record<string, ToolId>,
);

export const CONTROL_HINTS: readonly string[] = [
  'WASD — ход',
  'ЛКМ — пылесос (земля/лента/склад) / строить',
  'ПКМ / Пробел — подать из инвентаря',
  '[ / ] — выбор слота',
  'R — поворот',
] as const;

/**
 * Декларативная конфигурация крупных пластилиновых завалов свалки.
 */
export const MOUND_CONFIGS: readonly MoundConfig[] = [
  { id: 'car-nw', x: -15.5, z: -13.5, radius: 2.8, kind: 'car', rotY: 0.5 },
  { id: 'pipes-ne', x: 16.0, z: -14.0, radius: 2.7, kind: 'pipes', rotY: -0.7 },
  { id: 'tires-sw', x: -16.5, z: 14.5, radius: 2.6, kind: 'tires', rotY: 1.1 },
  { id: 'tank-se', x: 15.5, z: 15.0, radius: 2.8, kind: 'tank', rotY: 2.2 },
  { id: 'pipes-n', x: 0.0, z: -17.5, radius: 2.5, kind: 'pipes', rotY: 0.2 },
  { id: 'mini-nw', x: -9.5, z: -7.5, radius: 1.85, kind: 'mini', rotY: 0.8 },
  { id: 'mini-se', x: 9.5, z: 5.5, radius: 1.85, kind: 'mini', rotY: -1.2 },
] as const;
