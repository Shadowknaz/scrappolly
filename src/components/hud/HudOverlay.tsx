import { useEffect, useState } from 'react';
import type { GameController } from '../../engine/SimulationCoordinator';
import { ContextActions } from './ContextActions';
import { HelpBanner } from './HelpBanner';
import { InventoryPanel } from './InventoryPanel';
import { ToolbarDock } from './ToolbarDock';
import { TouchControls } from './TouchControls';
import { useHudSnapshot } from './useHudSnapshot';

interface HudOverlayProps {
  readonly controller: GameController;
}

export function HudOverlay({ controller }: HudOverlayProps) {
  const snapshot = useHudSnapshot(controller.hudStore);
  const [dockCollapsed, setDockCollapsed] = useState(false);

  useEffect(() => {
    const onKeyDown = (e: KeyboardEvent) => {
      if (e.code === 'KeyH') {
        setDockCollapsed((prev) => !prev);
      }
    };
    window.addEventListener('keydown', onKeyDown);
    return () => window.removeEventListener('keydown', onKeyDown);
  }, []);

  const { inventory } = snapshot;

  return (
    <div className="fixed inset-0 pointer-events-none flex flex-col justify-between p-2.5 sm:p-4 z-10">
      {/* Верхняя панель: единый инвентарь (SSOT) и подсказка управления */}
      <div className="flex items-start justify-between gap-2">
        <InventoryPanel
          inventory={inventory}
          onSelectItem={controller.selectInventoryItem}
        />
        <HelpBanner />
      </div>

      {/* Сенсорное управление (активируется только на touch-экранах) */}
      <TouchControls
        visible={snapshot.touchEnabled}
        selectedItem={inventory.selectedItem}
        nonEmptySlotsCount={inventory.nonEmptyItems.length}
        onJoystickMove={controller.setJoystick}
        onTouchEjectChange={controller.setTouchEjecting}
        onEjectOnce={controller.ejectItem}
        onCycleItem={controller.cycleInventoryItem}
      />

      {/* Нижний сворачиваемый док инструментов */}
      <div className="flex flex-col items-center gap-2">
        <ContextActions
          activeTool={snapshot.activeTool}
          selectedItem={inventory.selectedItem}
          nonEmptySlotsCount={inventory.nonEmptyItems.length}
          dockCollapsed={dockCollapsed}
          onRotate={controller.rotateBuildDir}
          onEject={controller.ejectItem}
          onCycleItem={controller.cycleInventoryItem}
          onToggleDock={() => setDockCollapsed((prev) => !prev)}
        />
        <ToolbarDock
          activeTool={snapshot.activeTool}
          collapsed={dockCollapsed}
          onSelectTool={controller.selectTool}
        />
      </div>
    </div>
  );
}
