import * as THREE from 'three';
import { BUILDINGS_CATALOG } from '../../domain/config';
import type { BuildableType, ToolId } from '../../domain/types';
import { sculptClay } from '../claySculptor';
import type { GeometryPrototypes } from '../geometryPrototypes';
import { createClayMaterial, type MaterialLibrary } from '../materialLibrary';

export interface BuildingAnimParts {
  slats?: THREE.Mesh[];
  leftRail?: THREE.Mesh;
  rightRail?: THREE.Mesh;
  backRail?: THREE.Mesh;
  leftApron?: THREE.Mesh;
  rightApron?: THREE.Mesh;
  backInputChevron?: THREE.Mesh;
  rollers?: [THREE.Mesh, THREE.Mesh];
  chuteCube?: THREE.Mesh;
  hearthMat?: THREE.MeshStandardMaterial;
  trayIngots?: THREE.Mesh[];
  emergingIngot?: THREE.Mesh;
  reclaimerRotor?: THREE.Group;
  synthCrystal?: THREE.Mesh;
  crates?: THREE.Mesh[];
  turret?: THREE.Group;
  miniRing?: THREE.Mesh;
  arrow?: THREE.Mesh;
}

export interface BuildingVisualRig {
  readonly root: THREE.Group;
  readonly animParts: BuildingAnimParts;
  readonly ownedMaterials: THREE.Material[];
}

export interface GhostPreviewRig {
  readonly group: THREE.Group;
  readonly tintMaterials: THREE.MeshStandardMaterial[];
  dispose(): void;
}

/**
 * Кэш скульптурных геометрий модулей завода и портов Входа/Выхода:
 * лепятся один раз при старте, поэтому строительство и снос не аллоцируют BufferGeometry.
 */
class BuildingGeometryCache {
  readonly conveyorRail = sculptClay(new THREE.BoxGeometry(0.18, 0.28, 1.88, 2, 1, 3), 0.015, 101);
  readonly conveyorBackRail = sculptClay(
    new THREE.BoxGeometry(1.18, 0.28, 0.18, 2, 1, 1),
    0.014,
    104,
  );
  readonly conveyorCornerPost = sculptClay(
    new THREE.CylinderGeometry(0.11, 0.12, 0.32, 6, 1),
    0.01,
    105,
  );
  readonly conveyorSideApron = sculptClay(
    new THREE.BoxGeometry(0.42, 0.17, 1.06, 1, 1, 2),
    0.012,
    106,
  );
  readonly conveyorBed = sculptClay(new THREE.BoxGeometry(1.18, 0.18, 1.98, 2, 1, 3), 0.012, 102);
  readonly conveyorSlat = sculptClay(new THREE.BoxGeometry(0.92, 0.06, 0.18, 2, 1, 1), 0.01, 103);
  readonly conveyorExitLip = sculptClay(
    new THREE.BoxGeometry(1.14, 0.12, 0.14, 2, 1, 1),
    0.008,
    107,
  );

  // Общие порты ВХОД (бирюзовый приёмник) и ВЫХОД (янтарный жёлоб)
  readonly inputPortHood = sculptClay(
    new THREE.BoxGeometry(1.12, 0.52, 0.36, 2, 1, 1),
    0.018,
    150,
  );
  readonly inputPortRamp = sculptClay(new THREE.BoxGeometry(0.84, 0.14, 0.42, 2, 1, 1), 0.012, 151);
  readonly outputPortFrame = sculptClay(
    new THREE.BoxGeometry(0.92, 0.36, 0.34, 2, 1, 1),
    0.018,
    152,
  );

  readonly recyclerPad = sculptClay(new THREE.BoxGeometry(1.86, 0.22, 1.86, 2, 1, 2), 0.02, 110);
  readonly recyclerBody = sculptClay(new THREE.BoxGeometry(1.48, 1.05, 1.24, 2, 2, 2), 0.032, 111);
  readonly recyclerHopper = sculptClay(
    new THREE.CylinderGeometry(0.74, 0.44, 0.46, 8, 1),
    0.028,
    112,
  );
  readonly recyclerRoller: THREE.BufferGeometry;
  readonly recyclerChute = sculptClay(new THREE.BoxGeometry(0.78, 0.24, 0.48, 2, 1, 1), 0.018, 114);

  readonly furnacePad = sculptClay(new THREE.BoxGeometry(1.88, 0.24, 1.88, 2, 1, 2), 0.024, 120);
  readonly furnaceDome = sculptClay(
    new THREE.CylinderGeometry(0.6, 0.82, 1.35, 9, 2),
    0.042,
    121,
  );
  readonly furnaceBelt = sculptClay(new THREE.TorusGeometry(0.72, 0.08, 6, 10), 0.015, 122);
  readonly furnaceHearth = sculptClay(new THREE.SphereGeometry(0.34, 7, 5), 0.02, 123);
  readonly furnaceChimney = sculptClay(
    new THREE.CylinderGeometry(0.24, 0.2, 0.85, 8, 2),
    0.025,
    124,
  );
  readonly furnaceMoldTray = sculptClay(
    new THREE.BoxGeometry(0.98, 0.2, 0.62, 2, 1, 2),
    0.016,
    125,
  );
  readonly furnaceCoolingRail = sculptClay(
    new THREE.BoxGeometry(0.1, 0.08, 0.56, 1, 1, 2),
    0.008,
    126,
  );
  readonly furnaceTapArch = sculptClay(
    new THREE.BoxGeometry(0.48, 0.34, 0.22, 2, 1, 1),
    0.014,
    127,
  );

  // Утилизатор (переработка мусора в материал)
  readonly reclaimerPad = sculptClay(new THREE.BoxGeometry(1.86, 0.22, 1.86, 2, 1, 2), 0.022, 160);
  readonly reclaimerChamber = sculptClay(
    new THREE.BoxGeometry(1.44, 0.88, 1.06, 2, 2, 2),
    0.028,
    161,
  );
  readonly reclaimerFunnel = sculptClay(
    new THREE.CylinderGeometry(0.64, 0.42, 0.38, 8, 1),
    0.024,
    162,
  );
  readonly reclaimerBlade = sculptClay(
    new THREE.BoxGeometry(0.82, 0.1, 0.14, 2, 1, 1),
    0.01,
    163,
  );
  readonly reclaimerDomeGlass = sculptClay(
    new THREE.CylinderGeometry(0.42, 0.48, 0.62, 8, 1),
    0.016,
    164,
  );
  readonly reclaimerCollar = sculptClay(
    new THREE.TorusGeometry(0.46, 0.07, 6, 10),
    0.012,
    165,
  );

  readonly storagePallet = sculptClay(new THREE.BoxGeometry(1.88, 0.26, 1.88, 3, 1, 3), 0.025, 130);
  readonly storagePost = sculptClay(new THREE.CylinderGeometry(0.11, 0.13, 1.05, 6, 1), 0.018, 131);
  readonly storageIntakeLip = sculptClay(
    new THREE.BoxGeometry(0.84, 0.12, 0.22, 2, 1, 1),
    0.01,
    132,
  );

  readonly autovacBase = sculptClay(
    new THREE.CylinderGeometry(0.68, 0.86, 0.46, 9, 1),
    0.025,
    140,
  );
  readonly autovacChute = sculptClay(new THREE.BoxGeometry(0.72, 0.32, 0.56, 2, 1, 1), 0.02, 141);
  readonly autovacDome = sculptClay(new THREE.IcosahedronGeometry(0.48, 1), 0.025, 142);
  readonly autovacBarrel = sculptClay(
    new THREE.CylinderGeometry(0.28, 0.15, 0.56, 8, 1),
    0.02,
    143,
  );
  readonly autovacRing = sculptClay(new THREE.TorusGeometry(0.32, 0.04, 5, 9), 0.012, 144);

  private readonly all: THREE.BufferGeometry[];

  constructor() {
    this.recyclerRoller = sculptClay(
      new THREE.CylinderGeometry(0.2, 0.2, 0.85, 7, 2),
      0.03,
      113,
    );
    this.recyclerRoller.rotateZ(Math.PI * 0.5);

    this.all = [
      this.conveyorRail,
      this.conveyorBackRail,
      this.conveyorCornerPost,
      this.conveyorSideApron,
      this.conveyorBed,
      this.conveyorSlat,
      this.conveyorExitLip,
      this.inputPortHood,
      this.inputPortRamp,
      this.outputPortFrame,
      this.recyclerPad,
      this.recyclerBody,
      this.recyclerHopper,
      this.recyclerRoller,
      this.recyclerChute,
      this.furnacePad,
      this.furnaceDome,
      this.furnaceBelt,
      this.furnaceHearth,
      this.furnaceChimney,
      this.furnaceMoldTray,
      this.furnaceCoolingRail,
      this.furnaceTapArch,
      this.reclaimerPad,
      this.reclaimerChamber,
      this.reclaimerFunnel,
      this.reclaimerBlade,
      this.reclaimerDomeGlass,
      this.reclaimerCollar,
      this.storagePallet,
      this.storagePost,
      this.storageIntakeLip,
      this.autovacBase,
      this.autovacChute,
      this.autovacDome,
      this.autovacBarrel,
      this.autovacRing,
    ];
  }

  dispose(): void {
    for (const geo of this.all) {
      geo.dispose();
    }
  }
}

/**
 * Добавляет унифицированный бирюзовый узел ВХОД на заднюю грань станка (-Z, приём с конвейера).
 */
function attachBackInputPort(
  cache: BuildingGeometryCache,
  protos: GeometryPrototypes,
  mats: MaterialLibrary,
  root: THREE.Group,
): THREE.Mesh {
  const hood = new THREE.Mesh(cache.inputPortHood, mats.portInput);
  hood.position.set(0, 0.36, -0.78);
  hood.castShadow = true;
  hood.receiveShadow = true;
  root.add(hood);

  const ramp = new THREE.Mesh(cache.inputPortRamp, mats.darkClay);
  ramp.position.set(0, 0.24, -0.86);
  ramp.receiveShadow = true;
  root.add(ramp);

  const inChevron = new THREE.Mesh(protos.portChevron, mats.portInput);
  inChevron.position.set(0, 0.08, -1.03);
  root.add(inChevron);
  return inChevron;
}

/**
 * Добавляет янтарный маркер ВЫХОД на переднюю грань станка (+Z, выгрузка на конвейер).
 */
function attachFrontOutputChevron(
  protos: GeometryPrototypes,
  mats: MaterialLibrary,
  root: THREE.Group,
): THREE.Mesh {
  const outChevron = new THREE.Mesh(protos.portChevron, mats.portOutput);
  outChevron.position.set(0, 0.08, 1.05);
  root.add(outChevron);
  return outChevron;
}

type BuildingPartAssembler = (
  cache: BuildingGeometryCache,
  protos: GeometryPrototypes,
  mats: MaterialLibrary,
  root: THREE.Group,
  ownedMaterials: THREE.Material[],
) => BuildingAnimParts;

const BUILDING_ASSEMBLERS: Readonly<Record<BuildableType, BuildingPartAssembler>> = {
  conveyor: (cache, protos, mats, root) => {
    // Левый (-X) и правый (+X) бортики: динамически скрываются при боковом слиянии/повороте
    const leftRail = new THREE.Mesh(cache.conveyorRail, mats.slate);
    leftRail.position.set(-0.66, 0.2, 0);
    leftRail.castShadow = true;
    leftRail.receiveShadow = true;
    root.add(leftRail);

    const rightRail = new THREE.Mesh(cache.conveyorRail, mats.slate);
    rightRail.position.set(0.66, 0.2, 0);
    rightRail.castShadow = true;
    rightRail.receiveShadow = true;
    root.add(rightRail);

    // Задний упорный бортик для чистого 90°-поворота (по умолчанию скрыт)
    const backRail = new THREE.Mesh(cache.conveyorBackRail, mats.slate);
    backRail.position.set(0, 0.2, -0.88);
    backRail.castShadow = true;
    backRail.visible = false;
    root.add(backRail);

    // Угловые столбики на выходном торце
    for (const px of [-0.66, 0.66]) {
      const post = new THREE.Mesh(cache.conveyorCornerPost, mats.iron);
      post.position.set(px, 0.21, 0.88);
      post.castShadow = true;
      root.add(post);
    }

    // Боковые приёмные мостики (-X и +X), включаемые автоматически при входе сбоку
    const leftApron = new THREE.Mesh(cache.conveyorSideApron, mats.portInput);
    leftApron.position.set(-0.75, 0.16, 0);
    leftApron.receiveShadow = true;
    leftApron.visible = false;
    root.add(leftApron);

    const rightApron = new THREE.Mesh(cache.conveyorSideApron, mats.portInput);
    rightApron.position.set(0.75, 0.16, 0);
    rightApron.receiveShadow = true;
    rightApron.visible = false;
    root.add(rightApron);

    const bed = new THREE.Mesh(cache.conveyorBed, mats.darkClay);
    bed.position.y = 0.16;
    bed.receiveShadow = true;
    root.add(bed);

    const exitLip = new THREE.Mesh(cache.conveyorExitLip, mats.portOutput);
    exitLip.position.set(0, 0.21, 0.93);
    root.add(exitLip);

    const backInputChevron = new THREE.Mesh(protos.portChevron, mats.portInput);
    backInputChevron.scale.set(0.65, 0.7, 0.65);
    backInputChevron.position.set(0, 0.27, -0.84);
    root.add(backInputChevron);

    const slats: THREE.Mesh[] = [];
    for (let s = 0; s < 4; s++) {
      const slat = new THREE.Mesh(cache.conveyorSlat, mats.ochre);
      slat.position.set(0, 0.27, -0.78 + s * 0.52);

      const miniArrow = new THREE.Mesh(protos.portChevron, mats.cream);
      miniArrow.scale.set(0.46, 0.65, 0.46);
      miniArrow.position.set(0, 0.035, 0.02);
      slat.add(miniArrow);

      root.add(slat);
      slats.push(slat);
    }

    return {
      slats,
      leftRail,
      rightRail,
      backRail,
      leftApron,
      rightApron,
      backInputChevron,
    };
  },

  recycler: (cache, protos, mats, root) => {
    const pad = new THREE.Mesh(cache.recyclerPad, mats.slate);
    pad.position.y = 0.11;
    pad.receiveShadow = true;
    root.add(pad);

    attachBackInputPort(cache, protos, mats, root);

    const body = new THREE.Mesh(cache.recyclerBody, mats.sage);
    body.position.set(0, 0.72, -0.06);
    body.castShadow = true;
    body.receiveShadow = true;
    root.add(body);

    const hopper = new THREE.Mesh(cache.recyclerHopper, mats.rust);
    hopper.position.set(0, 1.42, -0.06);
    hopper.castShadow = true;
    root.add(hopper);

    const r1 = new THREE.Mesh(cache.recyclerRoller, mats.iron);
    const r2 = new THREE.Mesh(cache.recyclerRoller, mats.iron);
    r1.position.set(0, 1.28, -0.22);
    r2.position.set(0, 1.28, 0.1);
    root.add(r1, r2);

    const outFrame = new THREE.Mesh(cache.outputPortFrame, mats.portOutput);
    outFrame.position.set(0, 0.4, 0.62);
    outFrame.castShadow = true;
    root.add(outFrame);

    const chute = new THREE.Mesh(cache.recyclerChute, mats.ochre);
    chute.position.set(0, 0.31, 0.78);
    chute.castShadow = true;
    root.add(chute);

    const chuteCube = new THREE.Mesh(protos.cube, mats.iron);
    chuteCube.scale.setScalar(0.76);
    chuteCube.position.set(0, 0.54, 0.78);
    chuteCube.visible = false;
    chuteCube.castShadow = true;
    root.add(chuteCube);

    const arrow = attachFrontOutputChevron(protos, mats, root);

    return { rollers: [r1, r2], chuteCube, arrow };
  },

  furnace: (cache, protos, mats, root, ownedMaterials) => {
    const pad = new THREE.Mesh(cache.furnacePad, mats.darkClay);
    pad.position.y = 0.12;
    pad.receiveShadow = true;
    root.add(pad);

    attachBackInputPort(cache, protos, mats, root);

    const dome = new THREE.Mesh(cache.furnaceDome, mats.rust);
    dome.position.set(0, 0.86, -0.14);
    dome.castShadow = true;
    dome.receiveShadow = true;
    root.add(dome);

    const belt = new THREE.Mesh(cache.furnaceBelt, mats.iron);
    belt.rotation.x = Math.PI * 0.5;
    belt.position.set(0, 0.78, -0.14);
    root.add(belt);

    const hearthMat = mats.ember.clone();
    hearthMat.emissiveIntensity = 0.25;
    ownedMaterials.push(hearthMat);

    const hearth = new THREE.Mesh(cache.furnaceHearth, hearthMat);
    hearth.position.set(0, 0.58, 0.38);
    root.add(hearth);

    const tapArch = new THREE.Mesh(cache.furnaceTapArch, mats.portOutput);
    tapArch.position.set(0, 0.46, 0.5);
    tapArch.castShadow = true;
    root.add(tapArch);

    const chimney = new THREE.Mesh(cache.furnaceChimney, mats.iron);
    chimney.position.set(-0.28, 1.78, -0.26);
    chimney.castShadow = true;
    root.add(chimney);

    // Литейный лоток ВЫХОДА СЛИТКОВ с направляющими рельсами и 3 слотами охлаждения
    const moldTray = new THREE.Mesh(cache.furnaceMoldTray, mats.copper);
    moldTray.position.set(0, 0.28, 0.72);
    moldTray.castShadow = true;
    moldTray.receiveShadow = true;
    root.add(moldTray);

    for (const rx of [-0.34, 0.34]) {
      const rail = new THREE.Mesh(cache.furnaceCoolingRail, mats.iron);
      rail.position.set(rx, 0.4, 0.72);
      root.add(rail);
    }

    const emergingIngot = new THREE.Mesh(protos.ingot, hearthMat);
    emergingIngot.scale.setScalar(0.72);
    emergingIngot.position.set(0, 0.46, 0.54);
    emergingIngot.visible = false;
    root.add(emergingIngot);

    const trayIngots: THREE.Mesh[] = [];
    const slotOffsetsX = [0, -0.28, 0.28];
    const slotOffsetsZ = [0.84, 0.68, 0.68];
    for (let i = 0; i < 3; i++) {
      const ing = new THREE.Mesh(protos.ingot, mats.gold);
      ing.scale.setScalar(0.74);
      ing.position.set(slotOffsetsX[i], 0.47, slotOffsetsZ[i]);
      ing.visible = false;
      ing.castShadow = true;
      root.add(ing);
      trayIngots.push(ing);
    }

    const arrow = attachFrontOutputChevron(protos, mats, root);

    return { hearthMat, trayIngots, emergingIngot, arrow };
  },

  reclaimer: (cache, protos, mats, root) => {
    const pad = new THREE.Mesh(cache.reclaimerPad, mats.slate);
    pad.position.y = 0.11;
    pad.receiveShadow = true;
    root.add(pad);

    attachBackInputPort(cache, protos, mats, root);

    const chamber = new THREE.Mesh(cache.reclaimerChamber, mats.teal);
    chamber.position.set(0, 0.62, -0.18);
    chamber.castShadow = true;
    chamber.receiveShadow = true;
    root.add(chamber);

    const funnel = new THREE.Mesh(cache.reclaimerFunnel, mats.iron);
    funnel.position.set(0, 1.2, -0.24);
    funnel.castShadow = true;
    root.add(funnel);

    const reclaimerRotor = new THREE.Group();
    reclaimerRotor.position.set(0, 1.15, -0.24);
    const bladeA = new THREE.Mesh(cache.reclaimerBlade, mats.ochre);
    const bladeB = new THREE.Mesh(cache.reclaimerBlade, mats.ochre);
    bladeB.rotation.y = Math.PI * 0.5;
    reclaimerRotor.add(bladeA, bladeB);
    root.add(reclaimerRotor);

    // Камера каталитического разбора с парящим кристаллом и передним жёлобом ВЫХОД
    const collar = new THREE.Mesh(cache.reclaimerCollar, mats.copper);
    collar.rotation.x = Math.PI * 0.5;
    collar.position.set(0, 0.42, 0.34);
    root.add(collar);

    const synthCrystal = new THREE.Mesh(protos.materialCrystal, mats.amberCrystal);
    synthCrystal.position.set(0, 0.74, 0.34);
    synthCrystal.castShadow = true;
    root.add(synthCrystal);

    const domeGlass = new THREE.Mesh(cache.reclaimerDomeGlass, mats.glassClay);
    domeGlass.position.set(0, 0.74, 0.34);
    domeGlass.renderOrder = 2;
    root.add(domeGlass);

    const topCap = new THREE.Mesh(cache.reclaimerCollar, mats.iron);
    topCap.rotation.x = Math.PI * 0.5;
    topCap.scale.setScalar(0.88);
    topCap.position.set(0, 1.06, 0.34);
    root.add(topCap);

    const outFrame = new THREE.Mesh(cache.outputPortFrame, mats.portOutput);
    outFrame.position.set(0, 0.34, 0.76);
    outFrame.castShadow = true;
    root.add(outFrame);

    const arrow = attachFrontOutputChevron(protos, mats, root);

    return { reclaimerRotor, synthCrystal, arrow };
  },

  storage: (cache, protos, mats, root) => {
    const pallet = new THREE.Mesh(cache.storagePallet, mats.sand);
    pallet.position.y = 0.13;
    pallet.castShadow = true;
    pallet.receiveShadow = true;
    root.add(pallet);

    // 4 всенаправленных приёмных порога ВХОД со всех сторон склада
    for (let dir = 0; dir < 4; dir++) {
      const angle = dir * Math.PI * 0.5;
      const lipGroup = new THREE.Group();
      lipGroup.rotation.y = angle;

      const lip = new THREE.Mesh(cache.storageIntakeLip, mats.portInput);
      lip.position.set(0, 0.22, -0.88);
      lipGroup.add(lip);

      const chev = new THREE.Mesh(protos.portChevron, mats.portInput);
      chev.scale.setScalar(0.75);
      chev.position.set(0, 0.07, -1.03);
      lipGroup.add(chev);

      root.add(lipGroup);
    }

    const corners: readonly [number, number][] = [
      [-0.76, -0.76],
      [0.76, -0.76],
      [-0.76, 0.76],
      [0.76, 0.76],
    ];
    for (const [px, pz] of corners) {
      const post = new THREE.Mesh(cache.storagePost, mats.woodDark);
      post.position.set(px, 0.62, pz);
      post.castShadow = true;
      root.add(post);
    }

    const crates: THREE.Mesh[] = [];
    for (let c = 0; c < 16; c++) {
      const layer = Math.floor(c / 4);
      const slot = c % 4;
      const sx = slot % 2 === 0 ? -0.34 : 0.34;
      const sz = slot < 2 ? -0.34 : 0.34;
      const itemMesh = new THREE.Mesh(protos.cube, mats.iron);
      itemMesh.scale.setScalar(0.84);
      itemMesh.position.set(sx, 0.42 + layer * 0.31, sz);
      itemMesh.visible = false;
      itemMesh.castShadow = true;
      root.add(itemMesh);
      crates.push(itemMesh);
    }

    return { crates };
  },

  autovac: (cache, protos, mats, root) => {
    const base = new THREE.Mesh(cache.autovacBase, mats.slate);
    base.position.y = 0.23;
    base.castShadow = true;
    base.receiveShadow = true;
    root.add(base);

    const chute = new THREE.Mesh(cache.autovacChute, mats.portOutput);
    chute.position.set(0, 0.34, 0.7);
    chute.castShadow = true;
    root.add(chute);

    const arrow = attachFrontOutputChevron(protos, mats, root);

    const turret = new THREE.Group();
    turret.position.y = 0.88;

    const dome = new THREE.Mesh(cache.autovacDome, mats.teal);
    dome.castShadow = true;
    turret.add(dome);

    const barrel = new THREE.Mesh(cache.autovacBarrel, mats.copper);
    barrel.rotation.x = Math.PI * 0.5;
    barrel.position.z = 0.52;
    barrel.castShadow = true;
    turret.add(barrel);

    const miniRing = new THREE.Mesh(cache.autovacRing, mats.vortex);
    miniRing.position.z = 0.96;
    miniRing.visible = false;
    turret.add(miniRing);

    root.add(turret);
    return { turret, miniRing, arrow };
  },
};

/**
 * Фабрика 3D-визуалов станков и полупрозрачных силуэтов предпросмотра (Ghost).
 */
export class BuildingMeshFactory {
  private readonly geoCache = new BuildingGeometryCache();

  constructor(
    private readonly protos: GeometryPrototypes,
    private readonly mats: MaterialLibrary,
  ) {}

  createBuilding(type: BuildableType): BuildingVisualRig {
    const root = new THREE.Group();
    const ownedMaterials: THREE.Material[] = [];
    const animParts = BUILDING_ASSEMBLERS[type](
      this.geoCache,
      this.protos,
      this.mats,
      root,
      ownedMaterials,
    );

    if (BUILDINGS_CATALOG[type].rotatable && !animParts.arrow) {
      const arrow = new THREE.Mesh(this.protos.portChevron, this.mats.portOutput);
      arrow.position.set(0, 0.08, 1.05);
      root.add(arrow);
      animParts.arrow = arrow;
    }

    return { root, animParts, ownedMaterials };
  }

  createGhostPreview(tool: ToolId): GhostPreviewRig | null {
    if (tool === 'vac') return null;

    const group = new THREE.Group();
    const tintMaterials: THREE.MeshStandardMaterial[] = [];
    const extraDisposableMaterials: THREE.Material[] = [];

    if (tool === 'demolish') {
      const mat = createClayMaterial(0xd9534f, {
        transparent: true,
        opacity: 0.45,
        depthWrite: false,
      });
      const ring = new THREE.Mesh(this.protos.demolishFrame, mat);
      ring.position.y = 0.14;
      tintMaterials.push(mat);
      group.add(ring);
    } else {
      const built = this.createBuilding(tool);
      extraDisposableMaterials.push(...built.ownedMaterials);

      built.root.traverse((obj) => {
        if (obj instanceof THREE.Mesh && obj.material instanceof THREE.MeshStandardMaterial) {
          const cloned = obj.material.clone();
          cloned.transparent = true;
          cloned.opacity = 0.62;
          cloned.depthWrite = false;
          obj.material = cloned;
          obj.castShadow = false;
          obj.receiveShadow = false;
          tintMaterials.push(cloned);
        }
      });
      group.add(built.root);
    }

    group.visible = false;

    return {
      group,
      tintMaterials,
      dispose: () => {
        for (const m of tintMaterials) m.dispose();
        for (const m of extraDisposableMaterials) m.dispose();
      },
    };
  }

  dispose(): void {
    this.geoCache.dispose();
  }
}
