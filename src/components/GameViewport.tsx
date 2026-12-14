import { useEffect, useRef } from 'react';
import { SimulationCoordinator, type GameController } from '../engine/SimulationCoordinator';

interface GameViewportProps {
  readonly onControllerChange: (controller: GameController | null) => void;
}

/**
 * Изолированный контейнер 3D-холста.
 * Монтирует Three.js сцену ровно один раз и не перерисовывается при обновлениях React HUD.
 */
export function GameViewport({ onControllerChange }: GameViewportProps) {
  const mountRef = useRef<HTMLDivElement | null>(null);
  const callbackRef = useRef(onControllerChange);
  callbackRef.current = onControllerChange;

  useEffect(() => {
    const container = mountRef.current;
    if (!container) return;

    const simulation = new SimulationCoordinator(container);
    callbackRef.current(simulation);

    return () => {
      callbackRef.current(null);
      simulation.dispose();
    };
  }, []);

  return <div ref={mountRef} className="fixed inset-0 w-full h-full overflow-hidden" />;
}
