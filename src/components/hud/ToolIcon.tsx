import type { ReactNode } from 'react';
import type { ToolId } from '../../domain/types';

interface ToolIconProps {
  readonly toolId: ToolId;
  readonly isActive: boolean;
}

const ICON_PATHS: Readonly<Record<ToolId, ReactNode>> = {
  vac: (
    <>
      <path d="M4 14l6-6 4 4-6 6H4v-4z" />
      <path d="M14 4l6 6" />
      <path d="M18 3c1.7 1.7 3 3.3 3 5" />
      <path d="M11 17l-3 3" />
    </>
  ),
  conveyor: (
    <>
      <rect x="2" y="13" width="20" height="6" rx="3" />
      <path d="M8 8l4-3 4 3" />
      <circle cx="6" cy="16" r="1" />
      <circle cx="12" cy="16" r="1" />
      <circle cx="18" cy="16" r="1" />
    </>
  ),
  recycler: (
    <>
      <path d="M5 6h14l-2 5H7L5 6z" />
      <rect x="6" y="11" width="12" height="9" rx="2" />
      <circle cx="10" cy="15.5" r="1.3" />
      <circle cx="14" cy="15.5" r="1.3" />
    </>
  ),
  furnace: (
    <>
      <path d="M5 19V10a6 6 0 0 1 12 0v9H5z" />
      <path d="M14 4V2" />
      <path d="M9 19v-3.5a2 2 0 0 1 4 0V19" />
      <path d="M17 16h4l-1 3h-3" />
    </>
  ),
  reclaimer: (
    <>
      <path d="M4 6h9l-1.5 4h-6L4 6z" />
      <rect x="4" y="10" width="9" height="9" rx="2" />
      <path d="M17.5 8L21 10v4l-3.5 2L14 14v-4l3.5-2z" />
    </>
  ),
  storage: (
    <>
      <path d="M3 18h18" />
      <rect x="5" y="11" width="6" height="7" rx="1" />
      <rect x="13" y="11" width="6" height="7" rx="1" />
      <rect x="9" y="5" width="6" height="6" rx="1" />
    </>
  ),
  autovac: (
    <>
      <circle cx="12" cy="10" r="4" />
      <path d="M16 10h5" />
      <path d="M8 20h8" />
      <path d="M10 14l-1 6" />
      <path d="M14 14l1 6" />
    </>
  ),
  demolish: (
    <>
      <path d="M18 6L6 18" />
      <path d="M6 6l12 12" />
    </>
  ),
};

export function ToolIcon({ toolId, isActive }: ToolIconProps) {
  const strokeClass =
    toolId === 'demolish' && !isActive ? 'text-rose-700' : 'text-current';

  return (
    <svg
      aria-hidden="true"
      className={`w-5 h-5 sm:w-6 sm:h-6 pointer-events-none ${strokeClass}`}
      viewBox="0 0 24 24"
      fill="none"
      stroke="currentColor"
      strokeWidth={toolId === 'demolish' ? 2.4 : 2.25}
      strokeLinecap="round"
      strokeLinejoin="round"
    >
      {ICON_PATHS[toolId]}
    </svg>
  );
}
