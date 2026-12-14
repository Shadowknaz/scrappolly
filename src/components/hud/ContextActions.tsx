import { ITEMS_CATALOG, TOOLS_BY_ID } from '../../domain/config';
import type { ItemType, ToolId } from '../../domain/types';
import { ItemIcon } from './ItemIcon';

interface ContextActionsProps {
  readonly activeTool: ToolId;
  readonly selectedItem: ItemType | null;
  readonly nonEmptySlotsCount: number;
  readonly dockCollapsed: boolean;
  readonly onRotate: () => void;
  readonly onEject: () => void;
  readonly onCycleItem: (step: 1 | -1) => void;
  readonly onToggleDock: () => void;
}

export function ContextActions({
  activeTool,
  selectedItem,
  nonEmptySlotsCount,
  dockCollapsed,
  onRotate,
  onEject,
  onCycleItem,
  onToggleDock,
}: ContextActionsProps) {
  const toolSpec = TOOLS_BY_ID[activeTool];
  const showRotate = !dockCollapsed && toolSpec.rotatable;
  const showPortLegend = !dockCollapsed && activeTool !== 'vac' && activeTool !== 'demolish';
  const showEject = !dockCollapsed && activeTool === 'vac' && selectedItem !== null;
  const showCycle = !dockCollapsed && activeTool === 'vac' && nonEmptySlotsCount > 1;

  const selectedSpec = selectedItem ? ITEMS_CATALOG[selectedItem] : null;

  return (
    <div className="flex items-center justify-center gap-1.5 sm:gap-2 pointer-events-auto flex-wrap">
      {showPortLegend && (
        <div
          className="clay-surface rounded-xl px-2.5 py-1 text-[10px] sm:text-xs font-extrabold flex items-center gap-2 whitespace-nowrap"
          aria-label="Обозначение портов: бирюзовый — вход, янтарный — выход"
        >
          <span className="flex items-center gap-1 text-teal-800">
            <span className="inline-block w-2.5 h-2.5 rounded-sm bg-teal-600" />
            Вход
          </span>
          <span className="opacity-40">·</span>
          <span className="flex items-center gap-1 text-amber-800">
            <span className="inline-block w-2.5 h-2.5 rounded-sm bg-amber-600" />
            Выход
          </span>
        </div>
      )}

      {showRotate && (
        <button
          type="button"
          onClick={(e) => {
            e.stopPropagation();
            e.currentTarget.blur();
            onRotate();
          }}
          aria-label="Повернуть вход и выход постройки (R)"
          className="clay-btn rounded-xl px-2.5 sm:px-3 py-1.5 text-xs font-extrabold flex items-center gap-1.5 whitespace-nowrap cursor-pointer"
        >
          <svg
            aria-hidden="true"
            className="w-3.5 h-3.5"
            viewBox="0 0 24 24"
            fill="none"
            stroke="currentColor"
            strokeWidth={2.6}
            strokeLinecap="round"
            strokeLinejoin="round"
          >
            <path d="M21 12a9 9 0 1 1-9-9c2.52 0 4.93 1 6.74 2.74L21 8" />
            <path d="M21 3v5h-5" />
          </svg>
          <span>Поворот (R)</span>
        </button>
      )}

      {showEject && selectedItem && selectedSpec && (
        <button
          type="button"
          onClick={(e) => {
            e.stopPropagation();
            e.currentTarget.blur();
            onEject();
          }}
          aria-label={`Подать ${selectedSpec.label} из инвентаря (Пробел)`}
          className="clay-btn rounded-xl px-2.5 sm:px-3 py-1.5 text-xs font-extrabold flex items-center gap-1.5 whitespace-nowrap cursor-pointer"
        >
          <ItemIcon itemType={selectedItem} className="w-4 h-4" />
          <span>Подать: {selectedSpec.shortLabel} (Пробел)</span>
        </button>
      )}

      {showCycle && (
        <button
          type="button"
          onClick={(e) => {
            e.stopPropagation();
            e.currentTarget.blur();
            onCycleItem(1);
          }}
          aria-label="Следующий слот инвентаря (])"
          className="clay-btn rounded-xl px-2.5 py-1.5 text-xs font-extrabold flex items-center gap-1 whitespace-nowrap cursor-pointer"
        >
          <span>Слот (])</span>
        </button>
      )}

      <button
        type="button"
        onClick={(e) => {
          e.stopPropagation();
          e.currentTarget.blur();
          onToggleDock();
        }}
        aria-label={dockCollapsed ? 'Показать панель инструментов' : 'Свернуть панель инструментов'}
        title={dockCollapsed ? 'Показать панель (H)' : 'Свернуть панель (H)'}
        className="clay-btn rounded-xl px-2.5 py-1.5 text-xs font-extrabold flex items-center gap-1 whitespace-nowrap cursor-pointer"
      >
        <span>{dockCollapsed ? '▴ Панель' : '▾'}</span>
      </button>
    </div>
  );
}
