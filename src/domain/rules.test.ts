import assert from 'node:assert/strict';
import test from 'node:test';
import {
  BUILDINGS_CATALOG,
  HOTKEY_TO_TOOL,
  ITEM_TYPES,
  ITEMS_CATALOG,
  RAW_TRASH_TYPES,
  TOOLS_CATALOG,
  WORLD_CONFIG,
} from './config';
import {
  getMoundBlockedCells,
  gridToWorld,
  isInsideGrid,
  parseGridKey,
  rotateDirection,
  shortestAngleDelta,
  stepGrid,
  toGridKey,
  worldToGrid,
} from './grid';
import {
  addItemToInventory,
  createEmptyInventory,
  cycleInventorySelection,
  hexToCssColor,
  isInventoryFull,
  selectInventoryItem,
  takeItemFromInventory,
} from './inventory';
import {
  calculateBeltLateralOffset,
  canBuildingAcceptFromPort,
  canMachineAcceptItem,
  computeConveyorConnectionMask,
  computeConveyorEntrySlot,
  computeNextBeltProgress,
  computeSpawnInterval,
  doesBuildingOutputTowards,
  evaluatePlacement,
  evaluateVacuumTarget,
  isCubeItem,
  isIngotItem,
  isRawTrash,
  resolveFurnaceRecipe,
  resolvePortEntryRelation,
  resolveReclaimerRecipe,
  resolveRecyclerRecipe,
  rollRandomTrashType,
} from './rules';
import { clayNoise } from '../rendering/claySculptor';
import { HudStateStore } from '../state/HudStateStore';

test('SSOT catalog invariants: ITEM_TYPES covers ITEMS_CATALOG and tools inherit rotatability', () => {
  assert.equal(ITEM_TYPES.length, Object.keys(ITEMS_CATALOG).length);
  for (const itemType of ITEM_TYPES) {
    const spec = ITEMS_CATALOG[itemType];
    assert.equal(spec.id, itemType);
    assert.ok(spec.label.length > 0);
    assert.ok(spec.shortLabel.length > 0);
    assert.match(hexToCssColor(spec.colorHex), /^#[0-9a-f]{6}$/);
    assert.match(hexToCssColor(spec.accentHex), /^#[0-9a-f]{6}$/);
  }

  for (const tool of TOOLS_CATALOG) {
    if (tool.buildableType) {
      const building = BUILDINGS_CATALOG[tool.buildableType];
      assert.equal(tool.rotatable, building.rotatable, `Rotatable mismatch for ${tool.id}`);
    }
  }

  assert.equal(HOTKEY_TO_TOOL['Digit1'], 'vac');
  assert.equal(HOTKEY_TO_TOOL['Digit2'], 'conveyor');
  assert.equal(HOTKEY_TO_TOOL['Digit3'], 'recycler');
  assert.equal(HOTKEY_TO_TOOL['Digit4'], 'furnace');
  assert.equal(HOTKEY_TO_TOOL['Digit5'], 'reclaimer');
  assert.equal(HOTKEY_TO_TOOL['Digit6'], 'storage');
  assert.equal(HOTKEY_TO_TOOL['Digit7'], 'autovac');
  assert.equal(HOTKEY_TO_TOOL['KeyX'], 'demolish');
  assert.equal(HOTKEY_TO_TOOL['Digit8'], 'demolish');

  const weightSum = RAW_TRASH_TYPES.reduce(
    (sum, t) => sum + ITEMS_CATALOG[t].spawnWeight,
    0,
  );
  assert.ok(Math.abs(weightSum - 1.0) < 1e-6, 'Raw trash spawn weights must sum to 1.0');
});

test('Grid math: coordinate conversions, rotation, and mound blocked cells', () => {
  const key = toGridKey(-3, 7);
  assert.equal(key, '-3,7');
  assert.deepEqual(parseGridKey(key), { gx: -3, gz: 7 });

  assert.deepEqual(worldToGrid(4.1, -5.9, 2.0), { gx: 2, gz: -3 });
  assert.deepEqual(gridToWorld(2, -3, 2.0), { x: 4, z: -6 });

  assert.equal(isInsideGrid(11, -11), true);
  assert.equal(isInsideGrid(12, 0), false);

  assert.deepEqual(stepGrid(0, 0, 0), { gx: 0, gz: 1 });
  assert.deepEqual(stepGrid(0, 0, 1), { gx: 1, gz: 0 });
  assert.deepEqual(stepGrid(0, 0, 2), { gx: 0, gz: -1 });
  assert.deepEqual(stepGrid(0, 0, 3), { gx: -1, gz: 0 });

  assert.equal(rotateDirection(0), 1);
  assert.equal(rotateDirection(3), 0);

  const blocked = getMoundBlockedCells({ x: -9.5, z: -7.5, radius: 1.85 });
  assert.ok(blocked.length > 0);
  for (const c of blocked) {
    assert.ok(isInsideGrid(c.gx, c.gz));
  }

  const delta = shortestAngleDelta(Math.PI * 0.9, -Math.PI * 0.9);
  assert.ok(Math.abs(delta - Math.PI * 0.2) < 1e-6);
});

test('Placement rules: bounds, obstacle rejection, placement without resource counter, and building rotation', () => {
  assert.deepEqual(evaluatePlacement(15, 0, 'conveyor', 0, undefined), {
    allowed: false,
    reason: 'out-of-bounds',
  });

  assert.deepEqual(evaluatePlacement(0, 0, 'furnace', 1, undefined), {
    allowed: true,
    mode: 'place',
  });

  assert.deepEqual(
    evaluatePlacement(2, 2, 'conveyor', 2, { type: 'conveyor', dir: 0 }),
    {
      allowed: true,
      mode: 'rotate-building',
    },
  );

  assert.deepEqual(
    evaluatePlacement(1, 3, 'furnace', 3, { type: 'furnace', dir: 1 }),
    {
      allowed: true,
      mode: 'rotate-building',
    },
  );

  assert.deepEqual(
    evaluatePlacement(0, 0, 'storage', 1, { type: 'storage', dir: 0 }),
    {
      allowed: false,
      reason: 'occupied',
    },
  );

  assert.deepEqual(
    evaluatePlacement(2, 2, 'conveyor', 0, { type: 'conveyor', dir: 0 }),
    {
      allowed: false,
      reason: 'occupied',
    },
  );

  assert.deepEqual(
    evaluatePlacement(1, 1, 'conveyor', 0, { type: 'obstacle' }),
    {
      allowed: false,
      reason: 'occupied',
    },
  );
});

test('Smelting ingot recipes, physical Reclaimer recipes, and item classifications', () => {
  assert.equal(isRawTrash('metal'), true);
  assert.equal(isRawTrash('cube_metal'), false);
  assert.equal(isCubeItem('cube_tech'), true);

  assert.equal(resolveRecyclerRecipe('metal'), 'cube_metal');
  assert.equal(resolveRecyclerRecipe('plastic'), 'cube_plastic');
  assert.equal(resolveRecyclerRecipe('tech'), 'cube_tech');
  assert.equal(resolveRecyclerRecipe('cube_metal'), null);

  assert.equal(resolveFurnaceRecipe('metal'), 'iron_ingot');
  assert.equal(resolveFurnaceRecipe('tech'), 'ingot');
  assert.equal(resolveFurnaceRecipe('cube_metal'), 'ingot');
  assert.equal(resolveFurnaceRecipe('cube_tech'), 'gold_ingot');
  assert.equal(resolveFurnaceRecipe('plastic'), 'slag');
  assert.equal(resolveFurnaceRecipe('cube_plastic'), 'slag');
  assert.equal(resolveFurnaceRecipe('gold_ingot'), null);

  assert.equal(resolveReclaimerRecipe('slag'), 'tech');
  assert.equal(resolveReclaimerRecipe('cube_metal'), 'metal');
  assert.equal(resolveReclaimerRecipe('cube_plastic'), 'plastic');
  assert.equal(resolveReclaimerRecipe('cube_tech'), 'tech');
  assert.equal(resolveReclaimerRecipe('gold_ingot'), null);

  assert.equal(isIngotItem('iron_ingot'), true);
  assert.equal(isIngotItem('ingot'), true);
  assert.equal(isIngotItem('gold_ingot'), true);
  assert.equal(isIngotItem('slag'), false);
  assert.equal(isIngotItem('cube_metal'), false);
});

test('Directional Input/Output port validation and physical storage/machine acceptance rules', () => {
  assert.equal(resolvePortEntryRelation(0, null), 'overhead');
  assert.equal(resolvePortEntryRelation(0, 0), 'back');
  assert.equal(resolvePortEntryRelation(0, 2), 'front');
  assert.equal(resolvePortEntryRelation(0, 1), 'side-cw');
  assert.equal(resolvePortEntryRelation(0, 3), 'side-ccw');

  assert.equal(canBuildingAcceptFromPort('conveyor', 0, 0), true);
  assert.equal(canBuildingAcceptFromPort('conveyor', 0, 1), true);
  assert.equal(canBuildingAcceptFromPort('conveyor', 0, 3), true);
  assert.equal(canBuildingAcceptFromPort('conveyor', 0, null), true);
  assert.equal(canBuildingAcceptFromPort('conveyor', 0, 2), false);

  for (const machine of ['recycler', 'furnace', 'reclaimer'] as const) {
    assert.equal(canBuildingAcceptFromPort(machine, 1, 1), true, `${machine} back input`);
    assert.equal(canBuildingAcceptFromPort(machine, 1, null), true, `${machine} overhead`);
    assert.equal(canBuildingAcceptFromPort(machine, 1, 3), false, `${machine} reject output side`);
    assert.equal(canBuildingAcceptFromPort(machine, 1, 0), false, `${machine} reject side wall`);
    assert.equal(canBuildingAcceptFromPort(machine, 1, 2), false, `${machine} reject side wall`);
  }

  for (const dir of [0, 1, 2, 3] as const) {
    assert.equal(canBuildingAcceptFromPort('storage', 0, dir), true);
  }

  assert.equal(doesBuildingOutputTowards('furnace', 2, 2), true);
  assert.equal(doesBuildingOutputTowards('furnace', 2, 0), false);
  assert.equal(doesBuildingOutputTowards('reclaimer', 2, 2), true);
  assert.equal(doesBuildingOutputTowards('storage', 0, 0), false);

  // Склад принимает любые предметы до предела вместимости паллеты (maxQueueSize)
  assert.equal(canMachineAcceptItem('storage', 'gold_ingot', 0, 0, 0), true);
  assert.equal(
    canMachineAcceptItem('storage', 'gold_ingot', BUILDINGS_CATALOG.storage.maxQueueSize, 0, 0),
    false,
  );

  assert.equal(canMachineAcceptItem('recycler', 'metal', 0, 0, 0), true);
  assert.equal(canMachineAcceptItem('recycler', 'metal', 0, 0, 2), false);
  assert.equal(canMachineAcceptItem('recycler', 'metal', 5, 0, 0), false);
  assert.equal(canMachineAcceptItem('recycler', 'cube_metal', 0, 0, 0), false);

  assert.equal(canMachineAcceptItem('furnace', 'metal', 0, 3, 3), true);
  assert.equal(canMachineAcceptItem('furnace', 'iron_ingot', 0, 3, 3), false);
  assert.equal(canMachineAcceptItem('reclaimer', 'slag', 0, 2, 2), true);
  assert.equal(canMachineAcceptItem('reclaimer', 'iron_ingot', 0, 2, 2), false);
});

test('Conveyor side-entry slot geometry and auto-corner rail masks', () => {
  const backSlot = computeConveyorEntrySlot(0, 0, 0, 0, []);
  assert.deepEqual(backSlot, { progress: 0.06, sideOffset: 0 });

  const leftTurnSlot = computeConveyorEntrySlot(0, 0, 0, 1, []);
  assert.deepEqual(leftTurnSlot, { progress: 0.46, sideOffset: 0.52 });

  const rightTurnSlot = computeConveyorEntrySlot(0, 0, 0, 3, []);
  assert.deepEqual(rightTurnSlot, { progress: 0.46, sideOffset: -0.52 });

  assert.equal(computeConveyorEntrySlot(0, 0, 0, 2, []), null);
  assert.equal(computeConveyorEntrySlot(0, 0, 0, 1, [0.5]), null);
  assert.ok(computeConveyorEntrySlot(0, 0, 0, 1, [0.88]) !== null);

  const cornerMask = computeConveyorConnectionMask(0, {
    back: undefined,
    leftMinusX: { type: 'furnace', dir: 1 },
    rightPlusX: { type: 'storage', dir: 3 },
  });
  assert.deepEqual(cornerMask, {
    hasBackInput: false,
    hasLeftInput: true,
    hasRightInput: false,
  });
});

test('Unified vacuum suction zone rule (DRY for ground, conveyor belts, and storage pallets)', () => {
  // Игрок в (0, 1, 0), смотрит вдоль +Z, курсор наведен на склад/конвейер в (0, 6)
  const buildingField = {
    nozzleX: 0,
    nozzleY: 1,
    nozzleZ: 0,
    aimDirX: 0,
    aimDirZ: 1,
    cursorX: 0,
    cursorZ: 6,
    allowCloseBypass: false,
  };

  // Предмет на конвейере/складе перед игроком попадает в луч пылесоса
  const frontConveyor = evaluateVacuumTarget(0, 0.5, 5.5, buildingField);
  assert.equal(frontConveyor.inZone, true);

  // Склад позади игрока (z = -1.2) НЕ опустошается случайно при отключённом closeBypass
  const behindStorage = evaluateVacuumTarget(0, 0.7, -1.2, buildingField);
  assert.equal(behindStorage.inZone, false);

  // А свободный мусор прямо у ног (z = -1.2) при allowCloseBypass: true подхватывается
  const closeGroundTrash = evaluateVacuumTarget(0, 0.25, -1.2, {
    ...buildingField,
    allowCloseBypass: true,
  });
  assert.equal(closeGroundTrash.inZone, true);

  // Предмет за пределами дальности луча отклоняется даже под курсором
  const outOfRange = evaluateVacuumTarget(0, 0.5, 25, {
    ...buildingField,
    cursorZ: 25,
  });
  assert.equal(outOfRange.inZone, false);
});

test('Unified SSOT Inventory reducer: stacking, capacity, selection fallback, and slot cycling', () => {
  let inv = createEmptyInventory(5);
  assert.equal(inv.totalCount, 0);
  assert.equal(inv.selectedItem, null);
  assert.deepEqual(inv.nonEmptyItems, []);

  // Первое добавление автоматически выбирает добавленный тип предмета
  const step1 = addItemToInventory(inv, 'gold_ingot', 2);
  assert.equal(step1.added, 2);
  inv = step1.next;
  assert.equal(inv.totalCount, 2);
  assert.equal(inv.counts.gold_ingot, 2);
  assert.equal(inv.selectedItem, 'gold_ingot');

  // Добавление другого типа сохраняет текущий выбор игрока и сортирует слоты по ITEM_TYPES
  const step2 = addItemToInventory(inv, 'metal', 2);
  assert.equal(step2.added, 2);
  inv = step2.next;
  assert.deepEqual(inv.nonEmptyItems, ['metal', 'gold_ingot']);
  assert.equal(inv.selectedItem, 'gold_ingot');

  // Ограничение вместимости (осталось 1 место из 5)
  const step3 = addItemToInventory(inv, 'plastic', 4);
  assert.equal(step3.added, 1);
  inv = step3.next;
  assert.equal(isInventoryFull(inv), true);
  assert.equal(inv.totalCount, 5);

  // Переключение слотов по кругу
  inv = cycleInventorySelection(inv, 1);
  assert.equal(inv.selectedItem, 'metal');
  inv = selectInventoryItem(inv, 'plastic');
  assert.equal(inv.selectedItem, 'plastic');

  // Извлечение единственного 'plastic' автоматически переключает выбор на оставшийся стек
  const takenPlastic = takeItemFromInventory(inv);
  assert.equal(takenPlastic.taken, 'plastic');
  inv = takenPlastic.next;
  assert.equal(inv.counts.plastic, 0);
  assert.equal(inv.selectedItem, 'gold_ingot');
  assert.equal(inv.totalCount, 4);
});

test('HudStateStore: unified inventory SSOT notifications without legacy resource counters', () => {
  const store = new HudStateStore();
  let notifications = 0;
  const unsub = store.subscribe(() => {
    notifications += 1;
  });

  assert.equal(store.getInventoryTotal(), 0);
  assert.equal(store.getSelectedItem(), null);

  assert.equal(store.addInventoryItem('metal', 2), 2);
  assert.equal(store.getItemCount('metal'), 2);
  assert.equal(store.getSelectedItem(), 'metal');
  assert.equal(notifications, 1);

  assert.equal(store.addInventoryItem('iron_ingot', 1), 1);
  assert.equal(notifications, 2);

  store.selectItem('iron_ingot');
  assert.equal(store.getSelectedItem(), 'iron_ingot');
  assert.equal(notifications, 3);

  // Повторный выбор того же слота не вызывает лишний ререндер React
  store.selectItem('iron_ingot');
  assert.equal(notifications, 3);

  assert.equal(store.takeSelectedInventoryItem(), 'iron_ingot');
  assert.equal(store.getSelectedItem(), 'metal');
  assert.equal(notifications, 4);

  unsub();
});

test('Conveyor lateral offset, progress spacing, trash spawn rolls, and deterministic clayNoise', () => {
  const offset = calculateBeltLateralOffset(0, 0, 0, { x: -0.4, z: 0 });
  assert.ok(Math.abs(offset - 0.4) < 1e-6);

  const clampedOffset = calculateBeltLateralOffset(0, 0, 0, { x: -3.0, z: 0 });
  assert.equal(clampedOffset, 0.54);

  const heldInPlace = computeNextBeltProgress(0.2, 0.5, 1.0);
  assert.ok(Math.abs(heldInPlace - 0.2) < 1e-6);

  const clampedBehindAhead = computeNextBeltProgress(0.2, 0.7, 1.0);
  assert.ok(Math.abs(clampedBehindAhead - (0.7 - WORLD_CONFIG.conveyorMinSpacing)) < 1e-6);

  const freeAdvance = computeNextBeltProgress(0.5, null, 0.2, 1.0);
  assert.ok(Math.abs(freeAdvance - 0.7) < 1e-6);

  assert.equal(rollRandomTrashType(0.1), 'metal');
  assert.equal(rollRandomTrashType(0.6), 'plastic');
  assert.equal(rollRandomTrashType(0.95), 'tech');

  assert.equal(computeSpawnInterval(10), WORLD_CONFIG.fastSpawnIntervalSec);
  assert.equal(computeSpawnInterval(60), WORLD_CONFIG.normalSpawnIntervalSec);

  const a = clayNoise(0.5000001, -0.25, 1.0, 4.0);
  const b = clayNoise(0.5, -0.25, 1.0, 4.0);
  assert.equal(a, b);
});
