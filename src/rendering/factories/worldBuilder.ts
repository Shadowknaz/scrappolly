import * as THREE from 'three';
import { MOUND_CONFIGS, WORLD_CONFIG } from '../../domain/config';
import { getMoundBlockedCells, toGridKey } from '../../domain/grid';
import type { GridCoord, GridKey, MoundConfig } from '../../domain/types';
import { clayNoise, sculptClay } from '../claySculptor';
import type { GeometryPrototypes } from '../geometryPrototypes';
import type { MaterialLibrary } from '../materialLibrary';

export interface JunkMoundVisual {
  readonly config: MoundConfig;
  readonly group: THREE.Group;
  squash: number;
}

export interface StaticWorldBuildResult {
  readonly mounds: JunkMoundVisual[];
  readonly blockedCells: GridCoord[];
  readonly gridDotsGroup: THREE.Group;
  dispose(): void;
}

/**
 * Сборка статического окружения пластилиновой свалки:
 * рельефа, центральной глиняной площадки, 7 крупных завалов, столбиков ограды и маркеров сетки.
 */
export function buildStaticWorld(
  scene: THREE.Scene,
  mats: MaterialLibrary,
  protos: GeometryPrototypes,
): StaticWorldBuildResult {
  const ownedGeometries: THREE.BufferGeometry[] = [];

  // 1. Террейн с мягкими холмами по периметру
  const groundGeo = new THREE.PlaneGeometry(110, 110, 52, 52);
  groundGeo.rotateX(-Math.PI * 0.5);
  const nonIdx = groundGeo.toNonIndexed();
  groundGeo.dispose();

  const pos = nonIdx.attributes.position;
  for (let i = 0; i < pos.count; i++) {
    const x = pos.getX(i);
    const z = pos.getZ(i);
    const dist = Math.max(Math.abs(x), Math.abs(z));
    let y = 0;

    if (dist > 23.5) {
      const t = Math.min(1, (dist - 23.5) / 18);
      y = (clayNoise(x * 0.08, 0, z * 0.08, 2.2) + 0.65) * 4.8 * t * t;
    } else {
      y = -0.09 + clayNoise(x * 0.25, 0, z * 0.25, 1.1) * 0.02;
    }
    pos.setY(i, y);
  }
  nonIdx.computeVertexNormals();
  ownedGeometries.push(nonIdx);

  const groundMesh = new THREE.Mesh(nonIdx, mats.ground);
  groundMesh.receiveShadow = true;
  scene.add(groundMesh);

  // 2. Утоптанная центральная площадка под завод (гарантированный зазор по Y >= 0.05 от подложки)
  const yardSize = (WORLD_CONFIG.gridHalf * 2 + 1) * WORLD_CONFIG.cellSize;
  const yardGeo = sculptClay(new THREE.BoxGeometry(yardSize, 0.12, yardSize, 8, 1, 8), 0.012, 4.0);
  ownedGeometries.push(yardGeo);

  const yardMesh = new THREE.Mesh(yardGeo, mats.groundYard);
  yardMesh.position.y = -0.06;
  yardMesh.receiveShadow = true;
  scene.add(yardMesh);

  // 3. Крупные ориентиры-завалы свалки
  const mounds: JunkMoundVisual[] = [];
  const blockedCells: GridCoord[] = [];
  const blockedSet = new Set<GridKey>();

  MOUND_CONFIGS.forEach((cfg, idx) => {
    const group = new THREE.Group();
    group.position.set(cfg.x, 0, cfg.z);
    group.rotation.y = cfg.rotY;

    const baseGeo = sculptClay(
      new THREE.CylinderGeometry(cfg.radius * 0.7, cfg.radius * 1.1, 0.85, 9, 2),
      0.16,
      idx * 3.1,
    );
    ownedGeometries.push(baseGeo);

    const baseMesh = new THREE.Mesh(baseGeo, mats.woodDark);
    baseMesh.position.y = 0.35;
    baseMesh.castShadow = true;
    baseMesh.receiveShadow = true;
    group.add(baseMesh);

    if (cfg.kind === 'car') {
      const hullGeo = sculptClay(new THREE.BoxGeometry(3.2, 1.3, 1.8, 3, 2, 2), 0.12, 14);
      const cabinGeo = sculptClay(new THREE.BoxGeometry(1.6, 0.9, 1.6, 2, 2, 2), 0.09, 15);
      ownedGeometries.push(hullGeo, cabinGeo);

      const hull = new THREE.Mesh(hullGeo, mats.teal);
      hull.position.set(0, 1.0, 0);
      hull.rotation.z = 0.18;
      hull.castShadow = true;
      hull.receiveShadow = true;

      const cabin = new THREE.Mesh(cabinGeo, mats.cream);
      cabin.position.set(-0.3, 1.8, 0);
      cabin.rotation.z = 0.18;
      cabin.castShadow = true;

      group.add(hull, cabin);
    } else if (cfg.kind === 'pipes') {
      for (let p = 0; p < 3; p++) {
        const pipeGeo = sculptClay(
          new THREE.CylinderGeometry(0.45, 0.48, 3.4, 9, 3),
          0.08,
          20 + p,
        );
        ownedGeometries.push(pipeGeo);

        const pipe = new THREE.Mesh(pipeGeo, p === 1 ? mats.iron : mats.rust);
        pipe.position.set((p - 1) * 0.65, 0.9 + (p % 2) * 0.45, 0);
        pipe.rotation.z = Math.PI * 0.42 + p * 0.12;
        pipe.rotation.y = p * 0.35;
        pipe.castShadow = true;
        group.add(pipe);
      }
    } else if (cfg.kind === 'tires' || cfg.kind === 'mini') {
      const count = cfg.kind === 'mini' ? 3 : 5;
      for (let t = 0; t < count; t++) {
        const tireGeo = sculptClay(new THREE.TorusGeometry(0.58, 0.24, 7, 10), 0.05, 30 + t);
        ownedGeometries.push(tireGeo);

        const tire = new THREE.Mesh(tireGeo, t % 2 === 0 ? mats.darkClay : mats.rust);
        tire.position.set(Math.sin(t * 2.1) * 0.45, 0.65 + t * 0.28, Math.cos(t * 2.1) * 0.4);
        tire.rotation.x = Math.PI * 0.5 + (t - 1) * 0.18;
        tire.castShadow = true;
        group.add(tire);
      }
    } else if (cfg.kind === 'tank') {
      const boilerGeo = sculptClay(new THREE.CylinderGeometry(1.05, 1.0, 2.9, 10, 3), 0.11, 41);
      ownedGeometries.push(boilerGeo);

      const boiler = new THREE.Mesh(boilerGeo, mats.ochre);
      boiler.position.set(0, 1.15, 0);
      boiler.rotation.z = 1.15;
      boiler.castShadow = true;
      group.add(boiler);
    }

    scene.add(group);
    mounds.push({ config: cfg, group, squash: 0 });

    for (const cell of getMoundBlockedCells(cfg)) {
      const key = toGridKey(cell.gx, cell.gz);
      if (!blockedSet.has(key)) {
        blockedSet.add(key);
        blockedCells.push(cell);
      }
    }
  });

  // 4. Декоративные столбики забора вокруг рабочей зоны
  const fenceBound = (WORLD_CONFIG.gridHalf + 1) * WORLD_CONFIG.cellSize;
  const postGeo = sculptClay(new THREE.CylinderGeometry(0.16, 0.22, 1.5, 6, 2), 0.04, 55);
  ownedGeometries.push(postGeo);

  for (let i = -WORLD_CONFIG.gridHalf; i <= WORLD_CONFIG.gridHalf; i += 4) {
    const coord = i * WORLD_CONFIG.cellSize;
    const candidates: readonly [number, number][] = [
      [coord, -fenceBound],
      [coord, fenceBound],
      [-fenceBound, coord],
      [fenceBound, coord],
    ];
    for (const [px, pz] of candidates) {
      if (Math.hypot(px, pz) < 6) continue;
      const post = new THREE.Mesh(postGeo, mats.woodDark);
      post.position.set(px, 0.65, pz);
      post.rotation.z = Math.sin(px * 0.7 + pz) * 0.08;
      post.rotation.x = Math.cos(pz * 0.7 - px) * 0.08;
      post.castShadow = true;
      scene.add(post);
    }
  }

  // 5. Инстансированные маркеры строительной сетки
  const gridDotsGroup = new THREE.Group();
  const freePositions: [number, number][] = [];
  for (let gx = -WORLD_CONFIG.gridHalf; gx <= WORLD_CONFIG.gridHalf; gx++) {
    for (let gz = -WORLD_CONFIG.gridHalf; gz <= WORLD_CONFIG.gridHalf; gz++) {
      if (blockedSet.has(toGridKey(gx, gz))) continue;
      freePositions.push([gx * WORLD_CONFIG.cellSize, gz * WORLD_CONFIG.cellSize]);
    }
  }

  const instancedDots = new THREE.InstancedMesh(protos.gridDot, mats.gridDot, freePositions.length);
  const dummy = new THREE.Object3D();
  freePositions.forEach(([x, z], idx) => {
    dummy.position.set(x, 0.03, z);
    dummy.updateMatrix();
    instancedDots.setMatrixAt(idx, dummy.matrix);
  });
  instancedDots.instanceMatrix.needsUpdate = true;
  instancedDots.computeBoundingSphere();

  gridDotsGroup.add(instancedDots);
  gridDotsGroup.visible = false;
  scene.add(gridDotsGroup);

  return {
    mounds,
    blockedCells,
    gridDotsGroup,
    dispose: () => {
      for (const geo of ownedGeometries) {
        geo.dispose();
      }
    },
  };
}
