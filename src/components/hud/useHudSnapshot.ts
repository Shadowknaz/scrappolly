import { useSyncExternalStore } from 'react';
import type { HudSnapshot } from '../../domain/types';
import type { HudStateStore } from '../../state/HudStateStore';

export function useHudSnapshot(store: HudStateStore): HudSnapshot {
  return useSyncExternalStore(store.subscribe, store.getSnapshot, store.getSnapshot);
}
