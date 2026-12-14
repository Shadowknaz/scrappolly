import * as THREE from 'three';
import { WORLD_CONFIG } from '../domain/config';
import type { ItemType, ToolId } from '../domain/types';
import { BuildingMeshFactory } from '../rendering/factories/buildingMeshFactory';
import { ItemMeshFactory } from '../rendering/factories/itemMeshFactory';
import {
  createPlayerVisualRig,
  type PlayerVisualRig,
} from '../rendering/factories/playerMeshFactory';
import {
  buildStaticWorld,
  type StaticWorldBuildResult,
} from '../rendering/factories/worldBuilder';
import { GeometryPrototypes } from '../rendering/geometryPrototypes';
import { LoopScheduler } from '../rendering/glCapabilities';
import { MaterialLibrary } from '../rendering/materialLibrary';
import { SceneRig } from '../rendering/sceneRig';
import { HudStateStore } from '../state/HudStateStore';
import { WorldRegistry } from '../state/WorldRegistry';
import type { CameraOrbitState, PlayerRuntimeState } from '../state/entities';
import { FactorySystem } from '../systems/FactorySystem';
import { InputSystem } from '../systems/InputSystem';
import { PhysicsSystem } from '../systems/PhysicsSystem';
import { PlacementSystem } from '../systems/PlacementSystem';
import { PlayerCameraSystem } from '../systems/PlayerCameraSystem';
import { SpawnSystem } from '../systems/SpawnSystem';
import { VacuumSystem } from '../systems/VacuumSystem';

/**
 * Узкий контракт взаимодействия React-интерфейса с симуляцией (Bridge / Facade).
 * UI никогда не обращается напрямую к Three.js-объектам или внутренним системам.
 */
export interface GameController {
  readonly hudStore: HudStateStore;
  selectTool(tool: ToolId): void;
  rotateBuildDir(): void;
  ejectItem(): void;
  selectInventoryItem(type: ItemType): void;
  cycleInventoryItem(step: 1 | -1): void;
  setJoystick(x: number, y: number): void;
  setTouchEjecting(active: boolean): void;
  dispose(): void;
}

/**
 * Тонкий координатор жизненного цикла симуляции (Composition Root).
 * Не содержит бизнес-правил или состояния — только связывает независимые хранилища и системы
 * и запускает детерминированный конвейер обновления кадров.
 */
export class SimulationCoordinator implements GameController {
  readonly hudStore = new HudStateStore();

  private readonly sceneRig: SceneRig;
  private readonly mats: MaterialLibrary;
  private readonly protos: GeometryPrototypes;
  private readonly buildingFactory: BuildingMeshFactory;
  private readonly staticWorld: StaticWorldBuildResult;
  private readonly playerRig: PlayerVisualRig;
  private readonly world: WorldRegistry;

  private readonly inputSystem: InputSystem;
  private readonly placementSystem: PlacementSystem;
  private readonly factorySystem: FactorySystem;
  private readonly vacuumSystem: VacuumSystem;
  private readonly physicsSystem: PhysicsSystem;
  private readonly spawnSystem: SpawnSystem;
  private readonly playerCameraSystem: PlayerCameraSystem;
  private readonly loopScheduler: LoopScheduler;

  private prevTimeMs = performance.now();

  constructor(mountContainer: HTMLElement) {
    this.sceneRig = new SceneRig(mountContainer);
    this.mats = new MaterialLibrary();
    this.protos = new GeometryPrototypes();

    const itemFactory = new ItemMeshFactory(this.protos, this.mats);
    this.buildingFactory = new BuildingMeshFactory(this.protos, this.mats);

    this.staticWorld = buildStaticWorld(this.sceneRig.scene, this.mats, this.protos);
    this.playerRig = createPlayerVisualRig(this.mats, this.protos);

    const playerState: PlayerRuntimeState = {
      pos: new THREE.Vector3(WORLD_CONFIG.playerSpawn.x, 0, WORLD_CONFIG.playerSpawn.z),
      vel: new THREE.Vector3(0, 0, 0),
      yaw: 0,
      walkPhase: 0,
    };
    this.playerRig.root.position.copy(playerState.pos);
    this.sceneRig.scene.add(this.playerRig.root);

    const cameraState: CameraOrbitState = {
      yaw: Math.PI * 0.25,
      pitch: 0.78,
      dist: 19.5,
      target: new THREE.Vector3(playerState.pos.x, 0.7, playerState.pos.z),
    };

    this.world = new WorldRegistry(
      this.sceneRig.scene,
      itemFactory,
      this.protos,
      this.mats,
    );
    this.world.registerMoundsAndObstacles(
      this.staticWorld.mounds,
      this.staticWorld.blockedCells,
    );

    this.placementSystem = new PlacementSystem(
      this.sceneRig.scene,
      this.staticWorld.gridDotsGroup,
      this.buildingFactory,
      this.world,
      this.hudStore,
      playerState,
    );

    this.inputSystem = new InputSystem(this.sceneRig.domElement, cameraState, {
      onSelectTool: (tool) => this.selectTool(tool),
      onRotateBuild: () => this.rotateBuildDir(),
      onCycleInventory: (step) => this.cycleInventoryItem(step),
      onPrimaryCellClick: (gx, gz) => {
        this.placementSystem.resetDragPaint();
        if (this.hudStore.getActiveTool() !== 'vac' && this.inputSystem.inGrid) {
          this.placementSystem.applyCellAction(gx, gz);
        }
      },
      onRightClickAction: () => {
        if (this.hudStore.getActiveTool() === 'vac') {
          this.vacuumSystem.ejectOne();
        } else {
          this.selectTool('vac');
        }
      },
      onTouchActivated: () => this.hudStore.enableTouchControls(),
      onPointerAimUpdated: () => this.playerCameraSystem.updateCursorWorldAim(),
    });

    this.playerCameraSystem = new PlayerCameraSystem(
      this.sceneRig.camera,
      this.playerRig,
      playerState,
      cameraState,
      this.world,
      this.inputSystem,
    );

    this.factorySystem = new FactorySystem(
      this.sceneRig.scene,
      itemFactory,
      this.mats,
      this.world,
    );

    this.vacuumSystem = new VacuumSystem(
      this.sceneRig.scene,
      this.mats,
      this.playerRig,
      playerState,
      this.world,
      this.hudStore,
      this.inputSystem,
    );

    this.physicsSystem = new PhysicsSystem(this.world, this.factorySystem);
    this.spawnSystem = new SpawnSystem(this.world);
    this.spawnSystem.seedInitialTrash();

    // Начальный прогрев камеры и шейдеров
    this.playerCameraSystem.update(0.016);
    this.sceneRig.precompile();

    document.body.dataset.state = 'playing';

    this.prevTimeMs = performance.now();
    this.loopScheduler = new LoopScheduler(this.sceneRig.renderer, this.sceneRig.isSoftwareGl);
    this.loopScheduler.start((nowMs) => this.tick(nowMs));
  }

  selectTool = (tool: ToolId): void => {
    this.hudStore.setActiveTool(tool);
    this.placementSystem.syncToolAndDirection(tool, this.hudStore.getBuildDir());
  };

  rotateBuildDir = (): void => {
    const nextDir = this.hudStore.rotateBuildDirection();
    this.placementSystem.rotateGhost(this.hudStore.getActiveTool(), nextDir);
  };

  ejectItem = (): void => {
    this.vacuumSystem.ejectOne();
  };

  selectInventoryItem = (type: ItemType): void => {
    this.hudStore.selectItem(type);
  };

  cycleInventoryItem = (step: 1 | -1): void => {
    this.hudStore.cycleSelectedItem(step);
  };

  setJoystick = (x: number, y: number): void => {
    this.inputSystem.setJoystick(x, y);
  };

  setTouchEjecting = (active: boolean): void => {
    this.inputSystem.setTouchEjecting(active);
  };

  private tick(nowMs: number): void {
    const dt = Math.min(0.05, Math.max(0.0001, (nowMs - this.prevTimeMs) * 0.001));
    this.prevTimeMs = nowMs;
    const elapsedSec = nowMs * 0.001;

    this.spawnSystem.update(dt);
    this.playerCameraSystem.update(dt);
    this.placementSystem.updateGhostAndDragPaint(
      this.inputSystem.hoverGX,
      this.inputSystem.hoverGZ,
      this.inputSystem.inGrid,
      this.inputSystem.lmbDown,
    );
    this.vacuumSystem.update(dt, elapsedSec);
    this.factorySystem.update(dt, elapsedSec);
    this.physicsSystem.update(dt);

    this.sceneRig.render();
  }

  dispose(): void {
    this.loopScheduler.stop();
    this.inputSystem.dispose();
    this.placementSystem.dispose();
    this.world.disposeAll();
    this.playerRig.dispose();
    this.staticWorld.dispose();
    this.buildingFactory.dispose();
    this.protos.dispose();
    this.mats.dispose();
    this.sceneRig.dispose();
  }
}
