import * as THREE from 'three';
import { WORLD_CONFIG } from '../domain/config';
import { worldToGrid } from '../domain/grid';
import type { WorldRegistry } from '../state/WorldRegistry';
import type { FactorySystem } from './FactorySystem';

const _fallbackDropPos = new THREE.Vector3();
const _fallbackDropVel = new THREE.Vector3();

/**
 * Система физики свободных предметов, дуговых снарядов подачи и пластилиновых частиц.
 */
export class PhysicsSystem {
  constructor(
    private readonly world: WorldRegistry,
    private readonly factory: FactorySystem,
  ) {}

  update(dt: number): void {
    this.updateArcProjectiles(dt);
    this.updateFreeItems(dt);
    this.updateParticles(dt);
  }

  private updateArcProjectiles(dt: number): void {
    for (let i = this.world.arcProjectiles.length - 1; i >= 0; i--) {
      const proj = this.world.arcProjectiles[i];
      proj.t += dt / proj.duration;
      const clamped = Math.min(1, proj.t);

      proj.mesh.position.lerpVectors(proj.start, proj.end, clamped);
      proj.mesh.position.y += Math.sin(clamped * Math.PI) * 1.4;
      proj.mesh.rotation.x += dt * 10;
      proj.mesh.rotation.y += dt * 8;

      if (proj.t >= 1) {
        const targetCell = this.world.grid.get(proj.targetKey);
        const targetBuilding = targetCell?.kind === 'building' ? targetCell : undefined;

        const accepted =
          targetBuilding !== undefined &&
          this.factory.feedItemToBuilding(targetBuilding, proj.type, proj.start, null);

        if (!accepted) {
          _fallbackDropPos.copy(proj.end).setY(1.1);
          _fallbackDropVel.set((Math.random() - 0.5) * 2, 1.5, (Math.random() - 0.5) * 2);
          this.world.spawnFreeItem(proj.type, _fallbackDropPos, _fallbackDropVel);
        }

        this.world.removeArcProjectileAt(i);
      }
    }
  }

  private updateFreeItems(dt: number): void {
    const dampXZ = 1 - Math.min(1, dt * 1.6);

    for (let i = this.world.freeItems.length - 1; i >= 0; i--) {
      const it = this.world.freeItems[i];
      if (it.suckCooldown > 0) it.suckCooldown -= dt;

      if (!it.beingSucked) {
        it.vel.y -= WORLD_CONFIG.gravityAccel * dt;
        it.vel.x *= dampXZ;
        it.vel.z *= dampXZ;
      }

      it.pos.addScaledVector(it.vel, dt);

      if (it.pos.y <= WORLD_CONFIG.groundItemRestY) {
        it.pos.y = WORLD_CONFIG.groundItemRestY;
        it.vel.y = Math.abs(it.vel.y) > 1.2 ? -it.vel.y * 0.28 : 0;
        it.vel.x *= 0.84;
        it.vel.z *= 0.84;
        it.rotVel.multiplyScalar(0.85);

        if (!it.beingSucked) {
          const coord = worldToGrid(it.pos.x, it.pos.z);
          const b = this.world.getBuildingAt(coord.gx, coord.gz);
          if (b && (b.type === 'conveyor' || b.type === 'storage')) {
            if (this.factory.feedItemToBuilding(b, it.type, it.pos, null)) {
              this.world.removeFreeItemAt(i);
              continue;
            }
          }
        }
      } else if (it.pos.y > 0.82 && it.pos.y < 1.6 && it.vel.y <= 0 && !it.beingSucked) {
        // Попадание падающего сверху предмета точно в верхнюю приёмную воронку станка
        const coord = worldToGrid(it.pos.x, it.pos.z);
        const b = this.world.getBuildingAt(coord.gx, coord.gz);
        if (
          b &&
          (b.type === 'recycler' ||
            b.type === 'furnace' ||
            b.type === 'reclaimer' ||
            b.type === 'storage')
        ) {
          const distFromCenter = Math.hypot(
            it.pos.x - coord.gx * WORLD_CONFIG.cellSize,
            it.pos.z - coord.gz * WORLD_CONFIG.cellSize,
          );
          if (
            distFromCenter < 0.75 &&
            this.factory.feedItemToBuilding(b, it.type, it.pos, null)
          ) {
            this.world.removeFreeItemAt(i);
            continue;
          }
        }
      }

      it.pos.x = THREE.MathUtils.clamp(
        it.pos.x,
        -WORLD_CONFIG.itemBoundsLimit,
        WORLD_CONFIG.itemBoundsLimit,
      );
      it.pos.z = THREE.MathUtils.clamp(
        it.pos.z,
        -WORLD_CONFIG.itemBoundsLimit,
        WORLD_CONFIG.itemBoundsLimit,
      );

      it.mesh.position.copy(it.pos);
      if (!it.beingSucked && it.vel.lengthSq() > 0.05) {
        it.mesh.rotation.x += it.rotVel.x * dt;
        it.mesh.rotation.y += it.rotVel.y * dt;
        it.mesh.rotation.z += it.rotVel.z * dt;
      }
    }
  }

  private updateParticles(dt: number): void {
    for (let i = this.world.particles.length - 1; i >= 0; i--) {
      const p = this.world.particles[i];
      p.age += dt;
      if (p.age >= p.life) {
        this.world.removeParticleAt(i);
        continue;
      }

      const t = p.age / p.life;
      if (p.kind === 'smoke') {
        p.mesh.position.addScaledVector(p.vel, dt);
        const sc = Math.sin(t * Math.PI) * 1.25 + 0.25 * (1 - t);
        p.mesh.scale.setScalar(Math.max(0.05, sc));
        p.mesh.rotation.y += dt * 1.5;
      } else {
        p.vel.y -= 7.5 * dt;
        p.mesh.position.addScaledVector(p.vel, dt);
        p.mesh.scale.setScalar(Math.max(0.02, 0.35 * (1 - t)));
      }
    }
  }
}
