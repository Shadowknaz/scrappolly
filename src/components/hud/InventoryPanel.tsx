import { useEffect, useRef, useState } from 'react';
import { ITEMS_CATALOG } from '../../domain/config';
import type { InventorySnapshot, ItemType } from '../../domain/types';
import { ItemIcon } from './ItemIcon';

interface InventoryPanelProps {
  readonly inventory: InventorySnapshot;
  readonly onSelectItem: (type: ItemType) => void;
}

/**
 * Единый инвентарь игрока (SSOT, DRY): заменяет разрозненные счётчики ресурсов, слитков и слепой бак.
 * Автоматически рендерит все собранные предметы из ITEMS_CATALOG и позволяет выбирать активный слот подачи.
 */
export function InventoryPanel({ inventory, onSelectItem }: InventoryPanelProps) {
  const [pulsingItem, setPulsingItem] = useState<ItemType | null>(null);
  const barRef = useRef<HTMLDivElement | null>(null);

  useEffect(() => {
    if (inventory.gainSeq === 0 || !inventory.lastAddedItem) return;
    setPulsingItem(inventory.lastAddedItem);
    const timer = window.setTimeout(() => setPulsingItem(null), 220);
    return () => window.clearTimeout(timer);
  }, [inventory.gainSeq, inventory.lastAddedItem]);

  useEffect(() => {
    const fillScale = Math.min(
      1,
      Math.max(0, inventory.totalCount / Math.max(1, inventory.capacity)),
    );
    if (barRef.current) {
      barRef.current.style.transform = `scaleX(${fillScale})`;
    }
  }, [inventory.totalCount, inventory.capacity]);

  const isFull = inventory.totalCount >= inventory.capacity;

  return (
    <section
      aria-label="Единый инвентарь"
      data-testid="unified-inventory"
      className="clay-surface rounded-2xl p-1.5 sm:p-2 pointer-events-auto flex flex-col gap-1.5 max-w-[calc(100vw-4.5rem)] sm:max-w-[540px]"
    >
      {/* Шапка инвентаря и индикатор вместимости ранца */}
      <div className="flex items-center justify-between gap-2.5 px-1">
        <div className="flex items-center gap-1.5">
          <svg
            aria-hidden="true"
            className="w-4 h-4 text-teal-700 shrink-0"
            viewBox="0 0 24 24"
            fill="currentColor"
          >
            <path d="M9 4a3 3 0 0 1 6 0v1h2a3 3 0 0 1 3 3v10a3 3 0 0 1-3 3H7a3 3 0 0 1-3-3V8a3 3 0 0 1 3-3h2V4Zm2 0v1h2V4a1 1 0 1 0-2 0Z" />
          </svg>
          <span className="text-[10px] sm:text-[11px] font-black uppercase tracking-wider text-stone-600">
            Инвентарь
          </span>
        </div>

        <div className="flex items-center gap-2">
          <div className="w-14 sm:w-20 h-2 bg-stone-300/85 rounded-full overflow-hidden">
            <div
              ref={barRef}
              className={`h-full w-full rounded-full origin-left scale-x-0 transition-transform duration-150 ${
                isFull ? 'bg-amber-600' : 'bg-teal-600'
              }`}
            />
          </div>
          <span
            data-testid="inventory-total"
            className={`font-black text-xs sm:text-sm tabular-nums whitespace-nowrap ${
              isFull ? 'text-amber-800' : 'text-stone-700'
            }`}
          >
            {inventory.totalCount}/{inventory.capacity}
          </span>
        </div>
      </div>

      {/* Слоты собранных предметов (генерируются напрямую из SSOT ITEMS_CATALOG) */}
      {inventory.nonEmptyItems.length === 0 ? (
        <div
          data-testid="inventory-empty"
          className="px-2 py-1 rounded-xl bg-stone-800/5 text-[10px] sm:text-[11px] leading-snug font-bold text-stone-500"
        >
          Пусто — втягивайте предметы с земли, конвейеров и складов (ЛКМ)
        </div>
      ) : (
        <div
          role="listbox"
          aria-label="Предметы в инвентаре"
          className="flex items-center gap-1 sm:gap-1.5 flex-wrap"
        >
          {inventory.nonEmptyItems.map((itemType) => {
            const spec = ITEMS_CATALOG[itemType];
            const count = inventory.counts[itemType];
            const isSelected = inventory.selectedItem === itemType;
            const isPulsing = pulsingItem === itemType;

            return (
              <button
                key={itemType}
                type="button"
                role="option"
                aria-selected={isSelected}
                data-testid={`inv-slot-${itemType}`}
                aria-label={`${spec.label}: ${count} шт.${
                  isSelected ? ' (выбрано для подачи)' : ''
                }`}
                title={`${spec.label} (${count} шт.) — нажмите для выбора подачи`}
                onClick={(e) => {
                  e.stopPropagation();
                  e.currentTarget.blur();
                  onSelectItem(itemType);
                }}
                className={`clay-btn ${
                  isSelected ? 'inventory-slot-active' : ''
                } ${
                  isPulsing ? 'pop-anim' : ''
                } rounded-xl px-2 py-1 flex items-center gap-1.5 cursor-pointer`}
              >
                <ItemIcon itemType={itemType} className="w-4 h-4 sm:w-5 sm:h-5" />
                <span className="text-[10px] sm:text-[11px] font-extrabold whitespace-nowrap">
                  {spec.shortLabel}
                </span>
                <span className="inventory-count-badge font-black tabular-nums">
                  {count}
                </span>
              </button>
            );
          })}
        </div>
      )}
    </section>
  );
}
