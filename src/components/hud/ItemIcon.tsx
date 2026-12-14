import { ITEMS_CATALOG } from '../../domain/config';
import { hexToCssColor } from '../../domain/inventory';
import type { ItemType } from '../../domain/types';

interface ItemIconProps {
  readonly itemType: ItemType;
  readonly className?: string;
}

/**
 * Векторные пластилиновые иконки предметов, генерируемые напрямую из SSOT ITEMS_CATALOG
 * (форма shape + основные/акцентные цвета из PALETTE, 1-в-1 с 3D-моделями).
 */
export function ItemIcon({ itemType, className = 'w-5 h-5' }: ItemIconProps) {
  const spec = ITEMS_CATALOG[itemType];
  const fill = hexToCssColor(spec.colorHex);
  const accent = hexToCssColor(spec.accentHex);
  const outline = '#3e3d40';

  return (
    <svg
      aria-hidden="true"
      viewBox="0 0 24 24"
      className={`${className} shrink-0 pointer-events-none`}
    >
      {spec.shape === 'scrap_metal' && (
        <>
          <circle
            cx="12"
            cy="12"
            r="7.5"
            fill={fill}
            stroke={outline}
            strokeWidth="1.8"
          />
          <path
            d="M12 2.5v3M12 18.5v3M2.5 12h3M18.5 12h3M5.3 5.3l2.1 2.1M16.6 16.6l2.1 2.1M18.7 5.3l-2.1 2.1M7.4 16.6l-2.1 2.1"
            stroke={outline}
            strokeWidth="2.1"
            strokeLinecap="round"
          />
          <circle
            cx="12"
            cy="12"
            r="3.2"
            fill={accent}
            stroke={outline}
            strokeWidth="1.5"
          />
          <path
            d="M8.5 8.2a5 5 0 0 1 5.5-1"
            fill="none"
            stroke="#fffaf2"
            strokeWidth="1.3"
            strokeLinecap="round"
            opacity="0.7"
          />
        </>
      )}

      {spec.shape === 'scrap_plastic' && (
        <>
          <rect
            x="9.2"
            y="3"
            width="5.6"
            height="3"
            rx="1.2"
            fill={accent}
            stroke={outline}
            strokeWidth="1.6"
          />
          <path
            d="M8 6.5h8l1.6 4.2-1 4.1 1 4.2a2 2 0 0 1-2 2H8.4a2 2 0 0 1-2-2l1-4.2-1-4.1L8 6.5Z"
            fill={fill}
            stroke={outline}
            strokeWidth="1.8"
            strokeLinejoin="round"
          />
          <path
            d="M9.5 10.5h5M9.5 16.5h5"
            stroke="#fffaf2"
            strokeWidth="1.4"
            strokeLinecap="round"
            opacity="0.65"
          />
        </>
      )}

      {spec.shape === 'scrap_tech' && (
        <>
          <rect
            x="3.5"
            y="5.5"
            width="17"
            height="13"
            rx="2.6"
            fill={fill}
            stroke={outline}
            strokeWidth="1.8"
          />
          <path
            d="M6.5 9h3M14.5 9h3M6.5 15h3M14.5 15h3"
            stroke="#fffaf2"
            strokeWidth="1.4"
            strokeLinecap="round"
            opacity="0.75"
          />
          <rect
            x="8.8"
            y="8.8"
            width="6.4"
            height="6.4"
            rx="1.3"
            fill={accent}
            stroke={outline}
            strokeWidth="1.5"
          />
        </>
      )}

      {spec.shape === 'cube' && (
        <>
          <rect
            x="4"
            y="4"
            width="16"
            height="16"
            rx="3.4"
            fill={fill}
            stroke={outline}
            strokeWidth="1.8"
          />
          <rect
            x="4"
            y="9.8"
            width="16"
            height="4.4"
            fill={accent}
            stroke={outline}
            strokeWidth="1.4"
          />
          <path
            d="M7 7h6"
            stroke="#fffaf2"
            strokeWidth="1.5"
            strokeLinecap="round"
            opacity="0.7"
          />
        </>
      )}

      {spec.shape === 'slag' && (
        <>
          <path
            d="M5 17.5L3.8 12l3.4-5.2L13 5.2l5.6 2.6 1.6 5.5-2.8 4.7H5Z"
            fill={fill}
            stroke={outline}
            strokeWidth="1.8"
            strokeLinejoin="round"
          />
          <circle cx="10" cy="11.5" r="1.7" fill={accent} />
          <circle cx="14.8" cy="13.5" r="1.4" fill={accent} />
        </>
      )}

      {spec.shape === 'ingot' && (
        <>
          <path
            d="M3.5 17.5L6.8 7.5h10.4l3.3 10H3.5Z"
            fill={fill}
            stroke={outline}
            strokeWidth="1.8"
            strokeLinejoin="round"
          />
          <rect
            x="8.2"
            y="9.8"
            width="7.6"
            height="2.8"
            rx="1.1"
            fill={accent}
            stroke={outline}
            strokeWidth="1.2"
          />
          <path
            d="M7.8 8.8h8.4"
            stroke="#fffaf2"
            strokeWidth="1.3"
            strokeLinecap="round"
            opacity="0.75"
          />
        </>
      )}
    </svg>
  );
}
