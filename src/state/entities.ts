import * as THREE from 'three';
import type {
  BuildableType,
  DirectionIndex,
  GridKey,
  ItemType,
} from '../domain/types';
import type { BuildingAnimParts } from '../rendering/factories/buildingMeshFactory';

export interface BeltItemEntity {
  type: ItemType;
  readonly mesh: THREE.Group;
  progress: number;
  sideOffset: number;
  movedTick: boolean;
}

export interface ObstacleCellEntity {
  readonly kind: 'obstacle';
  readonly gx: number;
  readonly gz: number;
}

export interface PlacedBuildingEntity {
  readonly kind: 'building';
  readonly type: BuildableType;
  readonly gx: number;
  readonly gz: number;
  dir: DirectionIndex;
  readonly root: THREE.Group;
  readonly animParts: BuildingAnimParts;
  readonly ownedMaterials: readonly THREE.Material[];
  squash: number;
  readonly beltItems: BeltItemEntity[];
  readonly queue: ItemType[];
  processing: ItemType | null;
  timer: number;
  readonly outputBuffer: ItemType[];
  readonly storedItems: ItemType[];
  smokeTimer: number;
  visitedTick: boolean;
}

export type GridCellEntity = ObstacleCellEntity | PlacedBuildingEntity;

export interface FreeItemEntity {
  readonly type: ItemType;
  readonly mesh: THREE.Group;
  readonly pos: THREE.Vector3;
  readonly vel: THREE.Vector3;
  readonly rotVel: THREE.Vector3;
  beingSucked: boolean;
  suckCooldown: number;
}

export interface ArcProjectileEntity {
  readonly type: ItemType;
  readonly mesh: THREE.Group;
  readonly start: THREE.Vector3;
  readonly end: THREE.Vector3;
  readonly targetKey: GridKey;
  t: number;
  readonly duration: number;
}

export interface ParticleEntity {
  readonly kind: 'smoke' | 'spark';
  readonly mesh: THREE.Mesh;
  readonly vel: THREE.Vector3;
  age: number;
  readonly life: number;
}

export interface PlayerRuntimeState {
  readonly pos: THREE.Vector3;
  readonly vel: THREE.Vector3;
  yaw: number;
  walkPhase: number;
}

export interface CameraOrbitState {
  yaw: number;
  pitch: number;
  dist: number;
  readonly target: THREE.Vector3;
}
