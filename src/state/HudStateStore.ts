import { rotateDirection } from '../domain/grid';
import {
  addItemToInventory,
  createEmptyInventory,
  cycleInventorySelection,
  isInventoryFull,
  selectInventoryItem,
  takeItemFromInventory,
} from '../domain/inventory';
import type {
  DirectionIndex,
  HudSnapshot,
  InventorySnapshot,
  ItemType,
  ToolId,
} from '../domain/types';

type Listener = () => void;

/**
 * Реактивное хранилище дискретного состояния HUD (совместимо с React useSyncExternalStore).
 * Единый инвентарь игрока (InventorySnapshot) выступает единственным источником истины (SSOT)
 * без отдельных счётчиков ресурсов, слитков или дублирующего массива бака.
 */
export class HudStateStore {
  private inventory: InventorySnapshot = createEmptyInventory();
  private activeTool: ToolId = 'vac';
  private buildDir: DirectionIndex = 0;
  private touchEnabled = false;

  private snapshot: HudSnapshot;
  private readonly listeners = new Set<Listener>();

  constructor() {
    this.snapshot = this.buildSnapshot();
  }

  subscribe = (listener: Listener): (() => void) => {
    this.listeners.add(listener);
    return () => {
      this.listeners.delete(listener);
    };
  };

  getSnapshot = (): HudSnapshot => {
    return this.snapshot;
  };

  getInventory(): InventorySnapshot {
    return this.inventory;
  }

  getInventoryTotal(): number {
    return this.inventory.totalCount;
  }

  getInventoryCapacity(): number {
    return this.inventory.capacity;
  }

  getItemCount(type: ItemType): number {
    return this.inventory.counts[type];
  }

  getSelectedItem(): ItemType | null {
    return this.inventory.selectedItem;
  }

  isInventoryFull(): boolean {
    return isInventoryFull(this.inventory);
  }

  getActiveTool(): ToolId {
    return this.activeTool;
  }

  getBuildDir(): DirectionIndex {
    return this.buildDir;
  }

  addInventoryItem(type: ItemType, amount = 1): number {
    const { next, added } = addItemToInventory(this.inventory, type, amount);
    if (added > 0 && next !== this.inventory) {
      this.inventory = next;
      this.emit();
    }
    return added;
  }

  takeSelectedInventoryItem(explicitType?: ItemType): ItemType | null {
    const { next, taken } = takeItemFromInventory(this.inventory, explicitType);
    if (taken !== null && next !== this.inventory) {
      this.inventory = next;
      this.emit();
    }
    return taken;
  }

  selectItem(type: ItemType): void {
    const next = selectInventoryItem(this.inventory, type);
    if (next !== this.inventory) {
      this.inventory = next;
      this.emit();
    }
  }

  cycleSelectedItem(step: 1 | -1): void {
    const next = cycleInventorySelection(this.inventory, step);
    if (next !== this.inventory) {
      this.inventory = next;
      this.emit();
    }
  }

  setActiveTool(tool: ToolId): void {
    if (this.activeTool === tool) return;
    this.activeTool = tool;
    this.emit();
  }

  rotateBuildDirection(): DirectionIndex {
    this.buildDir = rotateDirection(this.buildDir, 1);
    this.emit();
    return this.buildDir;
  }

  enableTouchControls(): void {
    if (this.touchEnabled) return;
    this.touchEnabled = true;
    this.emit();
  }

  private buildSnapshot(): HudSnapshot {
    return {
      inventory: this.inventory,
      activeTool: this.activeTool,
      buildDir: this.buildDir,
      touchEnabled: this.touchEnabled,
    };
  }

  private emit(): void {
    this.snapshot = this.buildSnapshot();
    for (const listener of this.listeners) {
      listener();
    }
  }
}
