import * as THREE from 'three';
import type { ItemType } from '../../domain/types';
import type { GeometryPrototypes } from '../geometryPrototypes';
import type { MaterialLibrary } from '../materialLibrary';

type ItemVisualBuilder = (
  protos: GeometryPrototypes,
  mats: MaterialLibrary,
  group: THREE.Group,
) => THREE.Mesh;

function addIngotCrest(
  protos: GeometryPrototypes,
  crestMat: THREE.Material,
  group: THREE.Group,
): void {
  const stamp = new THREE.Mesh(protos.ingotStamp, crestMat);
  stamp.position.y = 0.14;
  stamp.castShadow = true;
  group.add(stamp);
}

const ITEM_BUILDERS: Readonly<Record<ItemType, ItemVisualBuilder>> = {
  metal: (protos, mats) => {
    const isCog = Math.random() < 0.45;
    const mesh = new THREE.Mesh(
      isCog ? protos.cog : protos.can,
      Math.random() < 0.6 ? mats.rust : mats.iron,
    );
    if (isCog) mesh.rotation.x = Math.PI * 0.5;
    return mesh;
  },
  plastic: (protos, mats) => {
    const mat = mats.plasticVariants[Math.floor(Math.random() * mats.plasticVariants.length)];
    return new THREE.Mesh(Math.random() < 0.6 ? protos.bottle : protos.blob, mat);
  },
  tech: (protos, mats, group) => {
    const chip = new THREE.Mesh(protos.cube, mats.ochre);
    chip.scale.set(0.38, 0.35, 0.38);
    chip.position.y = 0.08;
    group.add(chip);
    return new THREE.Mesh(protos.tech, mats.sage);
  },
  cube_metal: (protos, mats, group) => {
    const strap = new THREE.Mesh(protos.ingotStamp, mats.darkClay);
    strap.scale.set(1.8, 0.8, 3.1);
    strap.position.y = 0.17;
    group.add(strap);
    return new THREE.Mesh(protos.cube, mats.iron);
  },
  cube_plastic: (protos, mats, group) => {
    const strap = new THREE.Mesh(protos.ingotStamp, mats.cream);
    strap.scale.set(1.8, 0.8, 3.1);
    strap.position.y = 0.17;
    group.add(strap);
    return new THREE.Mesh(protos.cube, mats.teal);
  },
  cube_tech: (protos, mats, group) => {
    const strap = new THREE.Mesh(protos.ingotStamp, mats.gold);
    strap.scale.set(1.8, 0.8, 3.1);
    strap.position.y = 0.17;
    group.add(strap);
    return new THREE.Mesh(protos.cube, mats.sage);
  },
  slag: (protos, mats) => new THREE.Mesh(protos.ingot, mats.darkClay),
  iron_ingot: (protos, mats, group) => {
    addIngotCrest(protos, mats.iron, group);
    return new THREE.Mesh(protos.ingot, mats.silver);
  },
  ingot: (protos, mats, group) => {
    addIngotCrest(protos, mats.gold, group);
    return new THREE.Mesh(protos.ingot, mats.copper);
  },
  gold_ingot: (protos, mats, group) => {
    addIngotCrest(protos, mats.cream, group);
    return new THREE.Mesh(protos.ingot, mats.gold);
  },
};

/**
 * Табличная фабрика 3D-мешей предметов (без разветвлённых if/else-цепочек).
 */
export class ItemMeshFactory {
  constructor(
    private readonly protos: GeometryPrototypes,
    private readonly mats: MaterialLibrary,
  ) {}

  create(type: ItemType): THREE.Group {
    const group = new THREE.Group();
    const builder = ITEM_BUILDERS[type];
    const primaryMesh = builder(this.protos, this.mats, group);
    primaryMesh.castShadow = true;
    primaryMesh.receiveShadow = true;
    group.add(primaryMesh);
    return group;
  }
}
