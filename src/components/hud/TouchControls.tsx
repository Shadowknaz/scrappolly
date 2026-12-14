import { useEffect, useRef } from 'react';
import { ITEMS_CATALOG } from '../../domain/config';
import type { ItemType } from '../../domain/types';
import { ItemIcon } from './ItemIcon';

interface TouchControlsProps {
  readonly visible: boolean;
  readonly selectedItem: ItemType | null;
  readonly nonEmptySlotsCount: number;
  readonly onJoystickMove: (x: number, y: number) => void;
  readonly onTouchEjectChange: (active: boolean) => void;
  readonly onEjectOnce: () => void;
  readonly onCycleItem: (step: 1 | -1) => void;
}

export function TouchControls({
  visible,
  selectedItem,
  nonEmptySlotsCount,
  onJoystickMove,
  onTouchEjectChange,
  onEjectOnce,
  onCycleItem,
}: TouchControlsProps) {
  const zoneRef = useRef<HTMLDivElement | null>(null);
  const knobRef = useRef<HTMLDivElement | null>(null);
  const pointerIdRef = useRef<number | null>(null);

  useEffect(() => {
    const onGlobalPointerUp = () => {
      onTouchEjectChange(false);
    };
    window.addEventListener('pointerup', onGlobalPointerUp);
    return () => window.removeEventListener('pointerup', onGlobalPointerUp);
  }, [onTouchEjectChange]);

  if (!visible) return null;

  const updateJoystickFromEvent = (clientX: number, clientY: number) => {
    const zone = zoneRef.current;
    const knob = knobRef.current;
    if (!zone || !knob) return;

    const rect = zone.getBoundingClientRect();
    const cx = rect.left + rect.width * 0.5;
    const cy = rect.top + rect.height * 0.5;
    const maxR = Math.max(1, rect.width * 0.36);

    let dx = clientX - cx;
    let dy = clientY - cy;
    const dist = Math.hypot(dx, dy);
    if (dist > maxR) {
      dx = (dx / dist) * maxR;
      dy = (dy / dist) * maxR;
    }

    onJoystickMove(dx / maxR, dy / maxR);
    knob.style.transform = `translate(${dx}px, ${dy}px)`;
  };

  const handleZoneDown = (e: React.PointerEvent<HTMLDivElement>) => {
    e.stopPropagation();
    pointerIdRef.current = e.pointerId;
    e.currentTarget.setPointerCapture(e.pointerId);
    updateJoystickFromEvent(e.clientX, e.clientY);
  };

  const handleZoneMove = (e: React.PointerEvent<HTMLDivElement>) => {
    if (e.pointerId !== pointerIdRef.current) return;
    e.stopPropagation();
    updateJoystickFromEvent(e.clientX, e.clientY);
  };

  const handleZoneReset = (e: React.PointerEvent<HTMLDivElement>) => {
    if (e.pointerId !== pointerIdRef.current) return;
    pointerIdRef.current = null;
    onJoystickMove(0, 0);
    if (knobRef.current) {
      knobRef.current.style.transform = 'translate(0px, 0px)';
    }
  };

  return (
    <div className="flex pointer-events-none fixed inset-x-0 bottom-24 px-4 justify-between items-end">
      <div
        ref={zoneRef}
        onPointerDown={handleZoneDown}
        onPointerMove={handleZoneMove}
        onPointerUp={handleZoneReset}
        onPointerCancel={handleZoneReset}
        role="group"
        aria-label="Виртуальный джойстик движения"
        className="pointer-events-auto w-28 h-28 rounded-full bg-stone-800/10 border-2 border-white/50 relative flex items-center justify-center"
      >
        <div
          ref={knobRef}
          className="w-11 h-11 rounded-full clay-surface shadow-md transition-transform duration-75"
        />
      </div>

      <div className="pointer-events-auto flex flex-col gap-2 items-end">
        {nonEmptySlotsCount > 1 && (
          <button
            type="button"
            onPointerDown={(e) => {
              e.stopPropagation();
              onCycleItem(1);
            }}
            className="clay-btn px-3.5 py-2 rounded-2xl font-extrabold text-xs flex items-center gap-1.5 whitespace-nowrap"
          >
            Сменить слот
          </button>
        )}
        {selectedItem && (
          <button
            type="button"
            onPointerDown={(e) => {
              e.stopPropagation();
              onTouchEjectChange(true);
              onEjectOnce();
            }}
            className="clay-btn px-4 py-2.5 rounded-2xl font-extrabold text-xs flex items-center gap-1.5 whitespace-nowrap"
          >
            <ItemIcon itemType={selectedItem} className="w-4 h-4" />
            <span>Подать {ITEMS_CATALOG[selectedItem].shortLabel}</span>
          </button>
        )}
      </div>
    </div>
  );
}
