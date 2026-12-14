import { ITEM_TYPES, WORLD_CONFIG } from './config';
import type { InventoryCounts, InventorySnapshot, ItemType } from './types';

function createZeroCounts(): Record<ItemType, number> {
  const counts = {} as Record<ItemType, number>;
  for (const type of ITEM_TYPES) {
    counts[type] = 0;
  }
  return counts;
}

function deriveNonEmptyItems(counts: InventoryCounts): readonly ItemType[] {
  const result: ItemType[] = [];
  for (const type of ITEM_TYPES) {
    if (counts[type] > 0) {
      result.push(type);
    }
  }
  return result;
}

function resolveValidSelectedItem(
  counts: InventoryCounts,
  nonEmptyItems: readonly ItemType[],
  preferred: ItemType | null,
): ItemType | null {
  if (preferred !== null && counts[preferred] > 0) {
    return preferred;
  }
  return nonEmptyItems[0] ?? null;
}

/**
 * Создаёт начальное неизменяемое состояние единого инвентаря игрока (SSOT).
 */
export function createEmptyInventory(
  capacity: number = WORLD_CONFIG.inventoryCapacity,
): InventorySnapshot {
  return {
    counts: createZeroCounts(),
    nonEmptyItems: [],
    totalCount: 0,
    capacity,
    selectedItem: null,
    lastAddedItem: null,
    gainSeq: 0,
  };
}

export function isInventoryFull(inv: InventorySnapshot): boolean {
  return inv.totalCount >= inv.capacity;
}

export function getInventoryRemainingSpace(inv: InventorySnapshot): number {
  return Math.max(0, inv.capacity - inv.totalCount);
}

/**
 * Добавляет предмет(ы) в единый инвентарь с соблюдением общей вместимости.
 * Возвращает тот же объект снимка, если добавление невозможно (Zero-re-render).
 */
export function addItemToInventory(
  inv: InventorySnapshot,
  itemType: ItemType,
  amount = 1,
): { readonly next: InventorySnapshot; readonly added: number } {
  if (amount <= 0) {
    return { next: inv, added: 0 };
  }
  const space = getInventoryRemainingSpace(inv);
  const added = Math.min(space, Math.floor(amount));
  if (added <= 0) {
    return { next: inv, added: 0 };
  }

  const nextCounts: Record<ItemType, number> = {
    ...inv.counts,
    [itemType]: inv.counts[itemType] + added,
  };
  const nonEmptyItems = deriveNonEmptyItems(nextCounts);
  const selectedItem = resolveValidSelectedItem(
    nextCounts,
    nonEmptyItems,
    inv.selectedItem ?? itemType,
  );

  return {
    added,
    next: {
      counts: nextCounts,
      nonEmptyItems,
      totalCount: inv.totalCount + added,
      capacity: inv.capacity,
      selectedItem,
      lastAddedItem: itemType,
      gainSeq: inv.gainSeq + 1,
    },
  };
}

/**
 * Извлекает 1 предмет из выбранного (или явно указанного) слота единого инвентаря.
 * Если выбранный стек опустел, автоматически переключает выбор на следующий доступный слот.
 */
export function takeItemFromInventory(
  inv: InventorySnapshot,
  explicitType?: ItemType,
): { readonly next: InventorySnapshot; readonly taken: ItemType | null } {
  const targetType = explicitType ?? inv.selectedItem;
  if (!targetType || inv.counts[targetType] <= 0) {
    return { next: inv, taken: null };
  }

  const nextCountForType = inv.counts[targetType] - 1;
  const nextCounts: Record<ItemType, number> = {
    ...inv.counts,
    [targetType]: nextCountForType,
  };
  const nonEmptyItems = deriveNonEmptyItems(nextCounts);

  let nextSelected: ItemType | null = inv.selectedItem;
  if (nextSelected === targetType && nextCountForType === 0) {
    // Выбираем ближайший соседний непустой слот по каноническому порядку ITEM_TYPES
    const prevIdx = inv.nonEmptyItems.indexOf(targetType);
    nextSelected =
      nonEmptyItems[Math.min(Math.max(0, prevIdx), nonEmptyItems.length - 1)] ?? null;
  } else {
    nextSelected = resolveValidSelectedItem(nextCounts, nonEmptyItems, nextSelected);
  }

  return {
    taken: targetType,
    next: {
      counts: nextCounts,
      nonEmptyItems,
      totalCount: inv.totalCount - 1,
      capacity: inv.capacity,
      selectedItem: nextSelected,
      lastAddedItem: inv.lastAddedItem,
      gainSeq: inv.gainSeq,
    },
  };
}

/**
 * Выбирает активный тип предмета в едином инвентаре для подачи/выброса из грави-пылесоса.
 */
export function selectInventoryItem(
  inv: InventorySnapshot,
  itemType: ItemType,
): InventorySnapshot {
  if (inv.selectedItem === itemType || inv.counts[itemType] <= 0) {
    return inv;
  }
  return {
    ...inv,
    selectedItem: itemType,
  };
}

/**
 * Циклически переключает выбранный слот среди непустых стеков инвентаря (+1 / -1).
 */
export function cycleInventorySelection(
  inv: InventorySnapshot,
  step: 1 | -1,
): InventorySnapshot {
  const items = inv.nonEmptyItems;
  if (items.length <= 1) {
    return inv;
  }
  const currentIdx = inv.selectedItem ? items.indexOf(inv.selectedItem) : 0;
  const baseIdx = currentIdx >= 0 ? currentIdx : 0;
  const nextIdx = (baseIdx + step + items.length) % items.length;
  const nextSelected = items[nextIdx];
  if (nextSelected === inv.selectedItem) {
    return inv;
  }
  return {
    ...inv,
    selectedItem: nextSelected,
  };
}

/**
 * Форматирует числовой цвет 0xRRGGBB из PALETTE в CSS hex-строку '#rrggbb' (DRY между 3D и UI).
 */
export function hexToCssColor(hex: number): string {
  return `#${hex.toString(16).padStart(6, '0')}`;
}
