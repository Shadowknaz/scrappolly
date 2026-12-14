import * as THREE from 'three';
import { ITEMS_CATALOG } from '../domain/config';
import type { ItemType } from '../domain/types';
import { sculptClay } from './claySculptor';

/**
 * Реестр переиспользуемых пластилиновых геометрий для предметов, слитков, кристаллов материала,
 * частиц и портовых указателей Входа/Выхода.
 */
export class GeometryPrototypes {
  readonly can: THREE.BufferGeometry;
  readonly cog: THREE.BufferGeometry;
  readonly bottle: THREE.BufferGeometry;
  readonly blob: THREE.BufferGeometry;
  readonly tech: THREE.BufferGeometry;
  readonly cube: THREE.BufferGeometry;
  readonly ingot: THREE.BufferGeometry;
  readonly ingotStamp: THREE.BufferGeometry;
  readonly materialCrystal: THREE.BufferGeometry;
  readonly smokeBall: THREE.BufferGeometry;
  readonly gridDot: THREE.BufferGeometry;
  readonly directionArrow: THREE.BufferGeometry;
  readonly portChevron: THREE.BufferGeometry;
  readonly demolishFrame: THREE.BufferGeometry;
  readonly contactShadowDisc: THREE.BufferGeometry;

  private readonly allGeometries: THREE.BufferGeometry[];

  constructor() {
    this.can = sculptClay(new THREE.CylinderGeometry(0.18, 0.21, 0.42, 7, 2), 0.045, 1.2);
    this.cog = sculptClay(new THREE.TorusGeometry(0.19, 0.08, 6, 7), 0.03, 2.5);
    this.bottle = sculptClay(new THREE.CylinderGeometry(0.11, 0.2, 0.46, 7, 2), 0.04, 3.7);
    this.blob = sculptClay(new THREE.DodecahedronGeometry(0.23, 0), 0.045, 5.1);
    this.tech = sculptClay(new THREE.BoxGeometry(0.38, 0.14, 0.3, 2, 1, 2), 0.03, 6.4);
    this.cube = sculptClay(new THREE.BoxGeometry(0.42, 0.38, 0.42, 2, 2, 2), 0.022, 8.1);

    this.ingot = sculptClay(new THREE.CylinderGeometry(0.19, 0.28, 0.52, 4, 1), 0.018, 9.3);
    this.ingot.rotateZ(Math.PI * 0.5);
    this.ingot.rotateY(Math.PI * 0.25);

    this.ingotStamp = sculptClay(new THREE.BoxGeometry(0.24, 0.06, 0.14, 1, 1, 1), 0.008, 9.7);

    this.materialCrystal = sculptClay(
      new THREE.CylinderGeometry(0.2, 0.24, 0.48, 6, 1),
      0.022,
      10.4,
    );

    this.smokeBall = sculptClay(new THREE.IcosahedronGeometry(0.22, 0), 0.035, 11.0);
    this.gridDot = new THREE.CylinderGeometry(0.08, 0.08, 0.04, 6);

    this.directionArrow = new THREE.ConeGeometry(0.24, 0.42, 4);
    this.directionArrow.rotateX(Math.PI * 0.5);

    this.portChevron = new THREE.ConeGeometry(0.21, 0.32, 3);
    this.portChevron.rotateX(Math.PI * 0.5);
    this.portChevron.scale(1.15, 0.35, 1.0);

    this.demolishFrame = new THREE.BoxGeometry(1.94, 0.25, 1.94);

    this.contactShadowDisc = new THREE.CircleGeometry(0.56, 14);
    this.contactShadowDisc.rotateX(-Math.PI * 0.5);

    this.allGeometries = [
      this.can,
      this.cog,
      this.bottle,
      this.blob,
      this.tech,
      this.cube,
      this.ingot,
      this.ingotStamp,
      this.materialCrystal,
      this.smokeBall,
      this.gridDot,
      this.directionArrow,
      this.portChevron,
      this.demolishFrame,
      this.contactShadowDisc,
    ];
  }

  getItemPreviewGeometry(type: ItemType): THREE.BufferGeometry {
    switch (ITEMS_CATALOG[type].shape) {
      case 'scrap_metal':
        return this.can;
      case 'scrap_plastic':
        return this.bottle;
      case 'scrap_tech':
        return this.tech;
      case 'cube':
        return this.cube;
      case 'slag':
      case 'ingot':
        return this.ingot;
    }
  }

  dispose(): void {
    for (const geo of this.allGeometries) {
      geo.dispose();
    }
  }
}
