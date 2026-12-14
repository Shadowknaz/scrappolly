import * as THREE from 'three';

/**
 * Детерминированный 3D-шум по квантованным координатам вершины.
 * Совпадающие вершины соседних граней получают одинаковое смещение — без разрывов сетки.
 */
export function clayNoise(x: number, y: number, z: number, seed = 1.0): number {
  const qx = Math.round(x * 500) * 0.002;
  const qy = Math.round(y * 500) * 0.002;
  const qz = Math.round(z * 500) * 0.002;
  const n1 = Math.sin(qx * 7.13 + qy * 3.71 + qz * 5.33 + seed * 2.1);
  const n2 = Math.cos(qx * 4.39 - qy * 8.17 + qz * 2.93 - seed * 1.7);
  const n3 = Math.sin((qx + qy + qz) * 5.11 + seed * 3.9);
  return (n1 + n2 + n3) * 0.3333;
}

/**
 * Превращает стандартный примитив Three.js в слепленную вручную пластилиновую форму
 * с выразительными low-poly гранями. Исходная геометрия освобождается.
 */
export function sculptClay(
  geometry: THREE.BufferGeometry,
  wobble = 0.05,
  seed = 1.0,
): THREE.BufferGeometry {
  const nonIndexed = geometry.index ? geometry.toNonIndexed() : geometry.clone();
  const pos = nonIndexed.attributes.position;

  for (let i = 0; i < pos.count; i++) {
    const x = pos.getX(i);
    const y = pos.getY(i);
    const z = pos.getZ(i);
    const dx = clayNoise(x, y, z, seed) * wobble;
    const dy = clayNoise(y, z, x, seed + 4.2) * wobble;
    const dz = clayNoise(z, x, y, seed + 9.7) * wobble;
    pos.setXYZ(i, x + dx, y + dy, z + dz);
  }

  nonIndexed.computeVertexNormals();
  geometry.dispose();
  return nonIndexed;
}
