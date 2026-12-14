import * as THREE from 'three';
import { WORLD_CONFIG } from '../domain/config';
import { worldToGrid } from '../domain/grid';
import { computeSpawnInterval, rollRandomTrashType } from '../domain/rules';
import type { WorldRegistry } from '../state/WorldRegistry';

const _spawnPos = new THREE.Vector3();
const _spawnVel = new THREE.Vector3();

/**
 * Система генерации сырого мусора вокруг крупных завалов свалки.
 */
export class SpawnSystem {
  private spawnTimer = 0.5;

  constructor(private readonly world: WorldRegistry) {}

  seedInitialTrash(): void {
    for (let i = 0; i < WORLD_CONFIG.initialTrashCount; i++) {
      this.spawnAroundMounds(true);
    }
  }

  update(dt: number): void {
    this.spawnTimer -= dt;
    if (this.spawnTimer <= 0) {
      this.spawnTimer = computeSpawnInterval(this.world.freeItems.length);
      this.spawnAroundMounds(false);
    }
  }

  private spawnAroundMounds(initial: boolean): void {
    if (
      this.world.freeItems.length >= WORLD_CONFIG.maxFreeTrash ||
      this.world.mounds.length === 0
    ) {
      return;
    }

    const mound = this.world.mounds[Math.floor(Math.random() * this.world.mounds.length)];
    const angle = Math.random() * Math.PI * 2;
    const dist = mound.config.radius + 0.6 + Math.random() * (initial ? 6.5 : 2.2);
    const x = THREE.MathUtils.clamp(mound.config.x + Math.cos(angle) * dist, -27, 27);
    const z = THREE.MathUtils.clamp(mound.config.z + Math.sin(angle) * dist, -27, 27);

    if (initial) {
      const coord = worldToGrid(x, z);
      if (this.world.getBuildingAt(coord.gx, coord.gz)) {
        return;
      }
    }

    const trashType = rollRandomTrashType(Math.random());

    if (initial) {
      _spawnPos.set(x, 0.25 + Math.random() * 0.4, z);
      _spawnVel.set(0, 0, 0);
    } else {
      _spawnPos.set(
        mound.config.x + Math.cos(angle) * (mound.config.radius * 0.7),
        1.5,
        mound.config.z + Math.sin(angle) * (mound.config.radius * 0.7),
      );
      const speed = 2.2 + Math.random() * 2.0;
      _spawnVel.set(Math.cos(angle) * speed, 3.4, Math.sin(angle) * speed);
      mound.squash = 0.26;
    }

    this.world.spawnFreeItem(trashType, _spawnPos, _spawnVel);
  }
}
