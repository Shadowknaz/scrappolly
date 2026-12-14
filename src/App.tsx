/**
 * @license
 * SPDX-License-Identifier: Apache-2.0
 */

import { useState } from 'react';
import { GameViewport } from './components/GameViewport';
import { HudOverlay } from './components/hud/HudOverlay';
import type { GameController } from './engine/SimulationCoordinator';

export default function App() {
  const [controller, setController] = useState<GameController | null>(null);

  return (
    <main className="relative w-full h-full overflow-hidden">
      <GameViewport onControllerChange={setController} />
      {controller && <HudOverlay controller={controller} />}
    </main>
  );
}
