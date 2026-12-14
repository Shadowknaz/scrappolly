import * as THREE from 'three';
import { sculptClay } from '../claySculptor';
import type { GeometryPrototypes } from '../geometryPrototypes';
import type { MaterialLibrary } from '../materialLibrary';

export interface PlayerVisualRig {
  readonly root: THREE.Group;
  readonly bodyGroup: THREE.Group;
  readonly leftFoot: THREE.Mesh;
  readonly rightFoot: THREE.Mesh;
  readonly nozzleTip: THREE.Object3D;
  readonly tankBalls: readonly THREE.Mesh[];
  readonly vortexGroup: THREE.Group;
  readonly vortexRings: readonly THREE.Mesh[];
  dispose(): void;
}

/**
 * Лепит многосоставную пластилиновую фигурку работника свалки (10+ деталей):
 * комбинезон, голова, каска, глазки-бусинки, прозрачный рюкзак-колба с индикаторными шариками,
 * медный грави-пылесос с вихревыми кольцами, ботинки и мягкая контактная тень.
 */
export function createPlayerVisualRig(
  mats: MaterialLibrary,
  protos: GeometryPrototypes,
): PlayerVisualRig {
  const ownedGeometries: THREE.BufferGeometry[] = [];
  const root = new THREE.Group();
  const bodyGroup = new THREE.Group();
  root.add(bodyGroup);

  // Мягкая контактная тень под персонажем для чёткой привязки к земле
  const contactShadow = new THREE.Mesh(protos.contactShadowDisc, mats.contactShadow);
  contactShadow.position.y = 0.025;
  contactShadow.renderOrder = 1;
  root.add(contactShadow);

  // Туловище в комбинезоне
  const torsoGeo = sculptClay(new THREE.CylinderGeometry(0.38, 0.46, 0.92, 9, 2), 0.03, 71);
  ownedGeometries.push(torsoGeo);
  const torso = new THREE.Mesh(torsoGeo, mats.playerSuit);
  torso.position.y = 0.72;
  torso.castShadow = true;
  bodyGroup.add(torso);

  // Голова и пластилиновая каска
  const headGeo = sculptClay(new THREE.IcosahedronGeometry(0.34, 1), 0.02, 72);
  const helmetGeo = sculptClay(new THREE.CylinderGeometry(0.32, 0.39, 0.25, 9, 1), 0.02, 73);
  ownedGeometries.push(headGeo, helmetGeo);

  const head = new THREE.Mesh(headGeo, mats.playerSkin);
  head.position.y = 1.42;
  head.castShadow = true;
  bodyGroup.add(head);

  const helmet = new THREE.Mesh(helmetGeo, mats.ochre);
  helmet.position.y = 1.62;
  helmet.castShadow = true;
  bodyGroup.add(helmet);

  // Глазки-бусинки
  const eyeGeo = new THREE.IcosahedronGeometry(0.055, 0);
  ownedGeometries.push(eyeGeo);
  for (const ex of [-0.12, 0.12]) {
    const eye = new THREE.Mesh(eyeGeo, mats.darkClay);
    eye.position.set(ex, 1.43, 0.3);
    bodyGroup.add(eye);
  }

  // Прозрачный рюкзак-колба за спиной
  const packBaseGeo = sculptClay(new THREE.CylinderGeometry(0.28, 0.3, 0.16, 8, 1), 0.015, 74);
  const packGlassGeo = new THREE.CylinderGeometry(0.25, 0.25, 0.72, 9, 1);
  ownedGeometries.push(packBaseGeo, packGlassGeo);

  const packBase = new THREE.Mesh(packBaseGeo, mats.slate);
  packBase.position.set(0, 0.56, -0.45);
  bodyGroup.add(packBase);

  const packGlass = new THREE.Mesh(packGlassGeo, mats.glassClay);
  packGlass.position.set(0, 0.96, -0.45);
  packGlass.renderOrder = 3;
  bodyGroup.add(packGlass);

  const packCap = new THREE.Mesh(packBaseGeo, mats.copper);
  packCap.position.set(0, 1.34, -0.45);
  bodyGroup.add(packCap);

  // Цветные шарики внутри рюкзака (отражают заполненность бака)
  const ballGeo = sculptClay(new THREE.IcosahedronGeometry(0.09, 0), 0.015, 75);
  ownedGeometries.push(ballGeo);

  const tankBalls: THREE.Mesh[] = [];
  for (let b = 0; b < 12; b++) {
    const ball = new THREE.Mesh(
      ballGeo,
      mats.backpackBallVariants[b % mats.backpackBallVariants.length],
    );
    const layer = Math.floor(b / 3);
    const ang = (b % 3) * ((Math.PI * 2) / 3) + layer * 0.7;
    ball.position.set(
      Math.cos(ang) * 0.1,
      0.68 + layer * 0.15,
      -0.45 + Math.sin(ang) * 0.1,
    );
    ball.visible = false;
    bodyGroup.add(ball);
    tankBalls.push(ball);
  }

  // Грави-пылесос в руках
  const gunGroup = new THREE.Group();
  gunGroup.position.set(0.36, 0.85, 0.25);

  const gunBodyGeo = sculptClay(new THREE.CylinderGeometry(0.14, 0.17, 0.72, 8, 1), 0.018, 76);
  const nozzleGeo = sculptClay(new THREE.CylinderGeometry(0.27, 0.13, 0.34, 9, 1), 0.02, 77);
  ownedGeometries.push(gunBodyGeo, nozzleGeo);

  const gunBody = new THREE.Mesh(gunBodyGeo, mats.copper);
  gunBody.rotation.x = Math.PI * 0.5;
  gunBody.castShadow = true;
  gunGroup.add(gunBody);

  const nozzle = new THREE.Mesh(nozzleGeo, mats.slate);
  nozzle.rotation.x = Math.PI * 0.5;
  nozzle.position.z = 0.46;
  nozzle.castShadow = true;
  gunGroup.add(nozzle);

  const nozzleTip = new THREE.Object3D();
  nozzleTip.position.set(0, 0, 0.66);
  gunGroup.add(nozzleTip);

  // Вихревые кольца грави-луча
  const vortexGroup = new THREE.Group();
  vortexGroup.position.set(0, 0, 0.68);
  vortexGroup.visible = false;

  const vortexRings: THREE.Mesh[] = [];
  for (let r = 0; r < 4; r++) {
    const radius = 0.24 + r * 0.24;
    const ringGeo = sculptClay(new THREE.TorusGeometry(radius, 0.045, 5, 10), 0.015, 80 + r);
    ownedGeometries.push(ringGeo);

    const ring = new THREE.Mesh(ringGeo, mats.vortex);
    ring.position.z = r * 1.35 + 0.4;
    ring.renderOrder = 4;
    vortexGroup.add(ring);
    vortexRings.push(ring);
  }
  gunGroup.add(vortexGroup);
  bodyGroup.add(gunGroup);

  // Пластилиновые ботинки
  const footGeo = sculptClay(new THREE.BoxGeometry(0.22, 0.24, 0.34, 2, 1, 2), 0.02, 78);
  ownedGeometries.push(footGeo);

  const leftFoot = new THREE.Mesh(footGeo, mats.darkClay);
  leftFoot.position.set(-0.18, 0.12, 0);
  leftFoot.castShadow = true;

  const rightFoot = new THREE.Mesh(footGeo, mats.darkClay);
  rightFoot.position.set(0.18, 0.12, 0);
  rightFoot.castShadow = true;

  root.add(leftFoot, rightFoot);

  return {
    root,
    bodyGroup,
    leftFoot,
    rightFoot,
    nozzleTip,
    tankBalls,
    vortexGroup,
    vortexRings,
    dispose: () => {
      for (const geo of ownedGeometries) {
        geo.dispose();
      }
    },
  };
}
