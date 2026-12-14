import * as THREE from 'three';
import { ITEMS_CATALOG, PALETTE } from '../domain/config';
import type { ItemType } from '../domain/types';

export interface ClayMaterialOptions {
  readonly roughness?: number;
  readonly metalness?: number;
  readonly emissive?: number;
  readonly emissiveIntensity?: number;
  readonly transparent?: boolean;
  readonly opacity?: number;
  readonly depthWrite?: boolean;
}

export function createClayMaterial(
  hex: number,
  opts: ClayMaterialOptions = {},
): THREE.MeshStandardMaterial {
  return new THREE.MeshStandardMaterial({
    color: hex,
    roughness: opts.roughness ?? 0.78,
    metalness: opts.metalness ?? 0.04,
    flatShading: true,
    emissive: opts.emissive ?? 0x000000,
    emissiveIntensity: opts.emissiveIntensity ?? 0,
    transparent: Boolean(opts.transparent),
    opacity: opts.opacity ?? 1.0,
    depthWrite: opts.depthWrite ?? true,
  });
}

/**
 * Управляемый реестр пластилиновых материалов без глобального мутабельного синглтона.
 * Также кэширует материалы частиц искр и предоставляет материалы предпросмотра слитков/брикетов.
 */
export class MaterialLibrary {
  readonly ground = createClayMaterial(PALETTE.ground, { roughness: 0.88 });
  readonly groundYard = createClayMaterial(PALETTE.groundYard, { roughness: 0.85 });
  readonly gridDot = createClayMaterial(PALETTE.gridDot, {
    transparent: true,
    opacity: 0.42,
    depthWrite: false,
  });
  readonly rust = createClayMaterial(PALETTE.rust);
  readonly iron = createClayMaterial(PALETTE.iron, { roughness: 0.64, metalness: 0.14 });
  readonly silver = createClayMaterial(PALETTE.silver, { roughness: 0.46, metalness: 0.24 });
  readonly darkClay = createClayMaterial(PALETTE.darkClay, { roughness: 0.84 });
  readonly slate = createClayMaterial(PALETTE.slate);
  readonly teal = createClayMaterial(PALETTE.teal);
  readonly portInput = createClayMaterial(PALETTE.portInput, {
    roughness: 0.62,
    emissive: PALETTE.portInputGlow,
    emissiveIntensity: 0.22,
  });
  readonly portOutput = createClayMaterial(PALETTE.portOutput, {
    roughness: 0.62,
    emissive: PALETTE.portOutputGlow,
    emissiveIntensity: 0.22,
  });
  readonly ochre = createClayMaterial(PALETTE.ochre);
  readonly amberCrystal = createClayMaterial(PALETTE.amberCrystal, {
    roughness: 0.38,
    metalness: 0.12,
    emissive: PALETTE.amberCrystal,
    emissiveIntensity: 0.38,
  });
  readonly coral = createClayMaterial(PALETTE.coral);
  readonly sage = createClayMaterial(PALETTE.sage);
  readonly sand = createClayMaterial(PALETTE.sand);
  readonly woodDark = createClayMaterial(PALETTE.woodDark);
  readonly cream = createClayMaterial(PALETTE.cream);
  readonly copper = createClayMaterial(PALETTE.copper, { roughness: 0.52, metalness: 0.2 });
  readonly gold = createClayMaterial(PALETTE.gold, {
    roughness: 0.42,
    metalness: 0.25,
    emissive: 0x6b4708,
    emissiveIntensity: 0.16,
  });
  readonly ember = createClayMaterial(PALETTE.ember, {
    emissive: PALETTE.emberGlow,
    emissiveIntensity: 0.85,
    roughness: 0.6,
  });
  readonly playerSuit = createClayMaterial(PALETTE.playerSuit);
  readonly playerSkin = createClayMaterial(PALETTE.playerSkin);
  readonly smoke = createClayMaterial(PALETTE.smoke, { roughness: 0.9 });
  readonly glassClay = createClayMaterial(PALETTE.glassClay, {
    transparent: true,
    opacity: 0.42,
    roughness: 0.35,
    depthWrite: false,
  });
  readonly vortex = createClayMaterial(PALETTE.vortex, {
    emissive: PALETTE.vortexGlow,
    emissiveIntensity: 0.45,
    transparent: true,
    opacity: 0.5,
    roughness: 0.5,
    depthWrite: false,
  });
  readonly contactShadow = new THREE.MeshBasicMaterial({
    color: 0x3b2f25,
    transparent: true,
    opacity: 0.28,
    depthWrite: false,
  });

  readonly plasticVariants: readonly THREE.MeshStandardMaterial[];
  readonly backpackBallVariants: readonly THREE.MeshStandardMaterial[];

  private readonly sparkleCache = new Map<number, THREE.MeshStandardMaterial>();
  private readonly ownedMaterials: THREE.Material[];

  constructor() {
    this.plasticVariants = [this.teal, this.coral, this.ochre];
    this.backpackBallVariants = [this.rust, this.teal, this.ochre, this.coral, this.sage];
    this.ownedMaterials = [
      this.ground,
      this.groundYard,
      this.gridDot,
      this.rust,
      this.iron,
      this.silver,
      this.darkClay,
      this.slate,
      this.teal,
      this.portInput,
      this.portOutput,
      this.ochre,
      this.amberCrystal,
      this.coral,
      this.sage,
      this.sand,
      this.woodDark,
      this.cream,
      this.copper,
      this.gold,
      this.ember,
      this.playerSuit,
      this.playerSkin,
      this.smoke,
      this.glassClay,
      this.vortex,
      this.contactShadow,
    ];
  }

  private readonly itemPreviewCache = new Map<ItemType, THREE.MeshStandardMaterial>();

  getItemPreviewMaterial(type: ItemType): THREE.MeshStandardMaterial {
    let mat = this.itemPreviewCache.get(type);
    if (!mat) {
      const spec = ITEMS_CATALOG[type];
      mat = createClayMaterial(spec.colorHex, {
        roughness: spec.isIngot ? 0.46 : 0.72,
        metalness: spec.isIngot ? 0.22 : 0.08,
      });
      this.itemPreviewCache.set(type, mat);
    }
    return mat;
  }

  getSparkleMaterial(colorHex: number): THREE.MeshStandardMaterial {
    let mat = this.sparkleCache.get(colorHex);
    if (!mat) {
      mat = createClayMaterial(colorHex, {
        emissive: colorHex,
        emissiveIntensity: 0.28,
        roughness: 0.52,
      });
      this.sparkleCache.set(colorHex, mat);
    }
    return mat;
  }

  dispose(): void {
    for (const mat of this.ownedMaterials) {
      mat.dispose();
    }
    for (const mat of this.itemPreviewCache.values()) {
      mat.dispose();
    }
    this.itemPreviewCache.clear();
    for (const mat of this.sparkleCache.values()) {
      mat.dispose();
    }
    this.sparkleCache.clear();
  }
}
