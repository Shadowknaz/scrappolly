import { DIRECTIONS, WORLD_CONFIG } from './config';
import type { DirectionIndex, GridCoord, GridKey, MoundConfig, WorldPoint2D } from './types';

export function toGridKey(gx: number, gz: number): GridKey {
  return `${gx},${gz}`;
}

export function parseGridKey(key: GridKey): GridCoord {
  const [gxStr, gzStr] = key.split(',');
  return { gx: Number(gxStr), gz: Number(gzStr) };
}

export function worldToGrid(
  x: number,
  z: number,
  cellSize: number = WORLD_CONFIG.cellSize,
): GridCoord {
  return {
    gx: Math.round(x / cellSize),
    gz: Math.round(z / cellSize),
  };
}

export function gridToWorld(
  gx: number,
  gz: number,
  cellSize: number = WORLD_CONFIG.cellSize,
): WorldPoint2D {
  return {
    x: gx * cellSize,
    z: gz * cellSize,
  };
}

export function isInsideGrid(
  gx: number,
  gz: number,
  gridHalf: number = WORLD_CONFIG.gridHalf,
): boolean {
  return Math.abs(gx) <= gridHalf && Math.abs(gz) <= gridHalf;
}

export function stepGrid(gx: number, gz: number, dir: DirectionIndex): GridCoord {
  const spec = DIRECTIONS[dir];
  return {
    gx: gx + spec.dx,
    gz: gz + spec.dz,
  };
}

export function rotateDirection(dir: DirectionIndex, steps = 1): DirectionIndex {
  const next = (((dir + steps) % 4) + 4) % 4;
  return next as DirectionIndex;
}

/**
 * Вычисляет ячейки строительной сетки, занятые основанием крупного завала мусора.
 */
export function getMoundBlockedCells(
  mound: Pick<MoundConfig, 'x' | 'z' | 'radius'>,
  cellSize: number = WORLD_CONFIG.cellSize,
  gridHalf: number = WORLD_CONFIG.gridHalf,
): GridCoord[] {
  const extent = mound.radius * 0.72;
  const minGX = Math.ceil((mound.x - extent) / cellSize);
  const maxGX = Math.floor((mound.x + extent) / cellSize);
  const minGZ = Math.ceil((mound.z - extent) / cellSize);
  const maxGZ = Math.floor((mound.z + extent) / cellSize);

  const cells: GridCoord[] = [];
  for (let gx = minGX; gx <= maxGX; gx++) {
    for (let gz = minGZ; gz <= maxGZ; gz++) {
      if (isInsideGrid(gx, gz, gridHalf)) {
        cells.push({ gx, gz });
      }
    }
  }
  return cells;
}

/**
 * Кратчайшая разница углов в радианах в диапазоне [-PI, PI].
 */
export function shortestAngleDelta(fromRad: number, toRad: number): number {
  let diff = toRad - fromRad;
  while (diff > Math.PI) diff -= Math.PI * 2;
  while (diff < -Math.PI) diff += Math.PI * 2;
  return diff;
}
