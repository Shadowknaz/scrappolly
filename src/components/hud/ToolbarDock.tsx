import { TOOLS_CATALOG } from '../../domain/config';
import type { ToolId } from '../../domain/types';
import { ToolIcon } from './ToolIcon';

interface ToolbarDockProps {
  readonly activeTool: ToolId;
  readonly collapsed: boolean;
  readonly onSelectTool: (tool: ToolId) => void;
}

function formatPrimaryHotkey(code: string | undefined): string | null {
  if (!code) return null;
  if (code.startsWith('Digit')) return code.slice(5);
  if (code.startsWith('Key')) return code.slice(3);
  return code;
}

/**
 * Главная панель инструментов, полностью генерируемая из SSOT каталога TOOLS_CATALOG (DRY).
 */
export function ToolbarDock({
  activeTool,
  collapsed,
  onSelectTool,
}: ToolbarDockProps) {
  if (collapsed) return null;

  return (
    <div
      role="toolbar"
      aria-label="Инструменты и модули завода"
      className="clay-surface rounded-3xl p-1.5 grid grid-cols-4 sm:flex items-center gap-1 sm:gap-1.5 pointer-events-auto w-full max-w-[366px] sm:w-auto sm:max-w-full"
    >
      {TOOLS_CATALOG.map((tool) => {
        const isActive = activeTool === tool.id;
        const keyBadge = formatPrimaryHotkey(tool.hotkeys[0]);

        const stateClasses = isActive
          ? tool.variant === 'danger'
            ? 'clay-btn-danger'
            : 'clay-btn-active'
          : '';

        return (
          <button
            key={tool.id}
            type="button"
            data-tool={tool.id}
            aria-label={keyBadge ? `${tool.label} (${keyBadge})` : tool.label}
            aria-pressed={isActive}
            title={tool.tooltip}
            onClick={(e) => {
              e.stopPropagation();
              e.currentTarget.blur();
              onSelectTool(tool.id);
            }}
            className={`clay-btn ${stateClasses} relative rounded-2xl px-1.5 py-1.5 sm:px-2.5 sm:py-2 flex flex-col items-center justify-center sm:min-w-[64px] shrink-0 cursor-pointer`}
          >
            {keyBadge && (
              <span
                aria-hidden="true"
                className="hotkey-chip font-black"
              >
                {keyBadge}
              </span>
            )}
            <ToolIcon toolId={tool.id} isActive={isActive} />
            <span className="text-[9px] sm:text-[10px] font-extrabold mt-0.5 whitespace-nowrap">
              {tool.label}
            </span>
          </button>
        );
      })}
    </div>
  );
}
