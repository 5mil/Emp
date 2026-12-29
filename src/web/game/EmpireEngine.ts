// Elevated 3D Hell's Kitchen Engine in Three.js
// Wet-asphalt PBR rain & neon reflections, 10 satirical parody ad campaigns,
// fixed-step Sim-Cade 4-wheel vehicle physics, 4-vehicle garage, intersection-aware
// traffic AI, over-the-shoulder shooting, cover snapping, drive-by fire, weapon wheel,
// pooled VFX, GPU-gated Bloom, and procedural Web Audio.

import * as THREE from 'three';
import * as CANNON from 'cannon-es';
import { EffectComposer } from 'three/examples/jsm/postprocessing/EffectComposer.js';
import { RenderPass } from 'three/examples/jsm/postprocessing/RenderPass.js';
import { UnrealBloomPass } from 'three/examples/jsm/postprocessing/UnrealBloomPass.js';
import { ProceduralAudioEngine } from './audio';
import { BALANCE } from './balance';
import { Cc0AssetLoader, LoadedVehicleTemplate } from './cc0Assets';
import { DistrictId } from './districts';
import { GamePhysicsWorld } from './physicsWorld';
import {
  HELLS_KITCHEN_FOOTPRINT,
  JOB_SPECS,
  SAFEHOUSE_SPEC,
  STREET_PROPS,
  TRAVEL_GATES,
} from './footprint';
import { INTERACT_CATALOG } from './interactCatalog';
import { createCinemaGradePass } from './cinematicPass';
import { applyDynamicWetnessShader, createProbeBounceGrid, WetnessUniforms } from './surfaceShaders';
import { createVolumetricCloudSky, VolumetricSkyHandle } from './volumetricSky';
import { CrowdSimulation } from './spatialCrowd';
import { DestructibleProp, DestructiblePropSystem } from './destructibles';
import { CoreActorKind, CoreEngineKernel } from './coreKernel';
import { NativeBridge } from './nativeBridge';
import {
  scriptAmbientHeatWatch,
  scriptAmbientRacketPulse,
  scriptAmbientWeatherChatter,
  scriptMissionBootlegRun,
  ScriptVM,
} from './scriptVm';
import { ShaderProgramCache } from './shaderRegistry';
import { SectorStreamer } from './sectorStreamer';
import { SoABatchRenderer } from './soABatchRenderer';
import { DynamicWetnessGrid } from './wetnessGrid';
import {
  ChaosStressHarness,
  ReplayFrameSample,
  ReplayHarness,
  ReplayInputBits,
} from './replayHarness';
import { WeatherController, WeatherState } from './weatherSystem';
import { WorldStreamingManager } from './worldStreaming';
import { EngineDebugStats } from '../components/DebugOverlay';
import {
  AnimatedFireRef,
  createAmbientDustMotes,
  createArchedArcadeFacade,
  createBurningBrazier,
  createCafeBistroSet,
  createGunsmithWorkshop,
  createHandCartWithBarrel,
  createHangingLantern,
  createOakBarrel,
  createShippingCrateCluster,
  FlickerLightRef,
} from './oldWorldArchitecture';
import { createParodyAdTexture, PARODY_ADS } from './parodyAds';
import {
  createBuildingFacadePbr,
  createCobblestonePbr,
  createNeonNightEnvironment,
  createWetSidewalkPbr,
} from './pbrTextures';
import { BoundCharacter, RiggedCharacterManager } from './characterRig';
import { AnimState, CharacterAssetSummary, CharacterRole } from './characterStore';
import {
  CarModelResult,
  createBenchModel,
  createBillboardTruss,
  createCarModel,
  createContactShadowPlane,
  createFireEscape,
  createManholeCoverModel,
  createNeonBladeSign,
  createPhoneBoothModel,
  createPropModel,
  createRooftopDetails,
  createStorefrontStoop,
  createStreetLampModel,
  createTrafficSignalGantry,
  createTrashBinModel,
} from './proceduralAssets';
import { WorldAssetManager, WorldAssetSlot, WorldAssetSummary } from './worldAssetStore';
import { GameSimulation, HudSnapshot } from './simulation';
import {
  SimCadeVehiclePhysics,
  VEHICLE_SPECS,
  VehicleId,
  VehicleTelemetry,
} from './vehiclePhysics';
import { VfxSystem } from './vfx';
import {
  CombatSnapshot,
  WEAPON_ORDER,
  WeaponAmmoState,
  WeaponId,
  WEAPONS,
} from './weapons';

interface AABB {
  minX: number;
  maxX: number;
  minZ: number;
  maxZ: number;
}

interface PedEntity {
  actor: BoundCharacter;
  variantIdx: number;
  coatColor: number;
  hasFedora: boolean;
  scale: number;
  originX: number;
  originZ: number;
  dir: number;
  speed: number;
  hp: number;
  hitTimer: number;
  downTimer: number;
}

interface TrafficEntity {
  car: CarModelResult;
  slot: WorldAssetSlot;
  bodyColor: number;
  body: CANNON.Body;
  x: number;
  z: number;
  aveX: number;
  dir: number; // +1 moves toward -Z, -1 moves toward +Z
  speed: number;
  maxSpeed: number;
  pathHalf: number;
}

interface CopEntity {
  car: CarModelResult;
  body: CANNON.Body;
  x: number;
  z: number;
  yaw: number;
  hp: number;
}

interface OfficerEntity {
  actor: BoundCharacter;
  body: CANNON.Body;
  variantIdx: number;
  x: number;
  z: number;
  homeX: number;
  homeZ: number;
  patrolDir: number;
  yaw: number;
  hp: number;
  hitTimer: number;
  downTimer: number;
  fireCd: number;
}

interface RivalEntity {
  actor: BoundCharacter;
  body: CANNON.Body;
  variantIdx: number;
  x: number;
  z: number;
  life: number;
  hp: number;
  staggerTimer: number;
}

interface JobEntity {
  id: string;
  label: string;
  kind: number;
  payout: number;
  x: number;
  z: number;
  mesh: THREE.Mesh;
  active: boolean;
  timeLeft: number;
}

interface SignalGantryRef {
  nsRed: THREE.MeshBasicMaterial;
  nsYellow: THREE.MeshBasicMaterial;
  nsGreen: THREE.MeshBasicMaterial;
  ewRed: THREE.MeshBasicMaterial;
  ewYellow: THREE.MeshBasicMaterial;
  ewGreen: THREE.MeshBasicMaterial;
}

export interface MinimapEntity {
  x: number;
  z: number;
}

export interface MinimapState {
  playerX: number;
  playerZ: number;
  playerYaw: number;
  carX: number;
  carZ: number;
  cops: MinimapEntity[];
  rivals: MinimapEntity[];
  jobs: { x: number; z: number; color: string; active: boolean }[];
}

export interface TouchInputState {
  moveX: number;
  moveY: number;
  lookDeltaX: number;
  lookDeltaY: number;
  sprint: boolean;
}

export interface EngineCallbacks {
  mount: HTMLElement;
  onHud: (snap: HudSnapshot) => void;
  onMinimap: (mm: MinimapState) => void;
  onTelemetry: (t: VehicleTelemetry | null, activeVehicleId: VehicleId) => void;
  onCombat: (c: CombatSnapshot) => void;
  onCharactersChange: (summaries: Record<CharacterRole, CharacterAssetSummary[]>) => void;
  onWorldAssetsChange: (summaries: Partial<Record<WorldAssetSlot, WorldAssetSummary>>) => void;
  onToggleEmpire: () => void;
  onToggleGarage: () => void;
  onToggleCasting: () => void;
  onWeaponWheelChange: (open: boolean) => void;
  onContextLost: () => void;
}

const _camTarget = new THREE.Vector3();
const _camPos = new THREE.Vector3();
const _aimOrigin = new THREE.Vector3();
const _aimDir = new THREE.Vector3();
const _hitPoint = new THREE.Vector3();
const _centerNdc = new THREE.Vector2(0, 0);
const _skyDay = new THREE.Color(0x9fb2c2);
const _skyDusk = new THREE.Color(0xc97b49);
const _skyNight = new THREE.Color(0x2d3247);
const _skyColor = new THREE.Color();

export class EmpireEngine {
  readonly sim: GameSimulation;
  readonly audio: ProceduralAudioEngine;
  private readonly mount: HTMLElement;
  private readonly cb: EngineCallbacks;
  private readonly physics: GamePhysicsWorld;
  private readonly cc0 = new Cc0AssetLoader();
  private readonly defaultVehicles = new Map<string, LoadedVehicleTemplate>();
  private readonly raycaster = new THREE.Raycaster();
  private pointerDownX = 0;
  private pointerDownY = 0;
  private roadMatNS: THREE.MeshStandardMaterial | null = null;
  private roadMatEW: THREE.MeshStandardMaterial | null = null;
  private walkMatRef: THREE.MeshStandardMaterial | null = null;
  private workshopFloorMat: THREE.MeshStandardMaterial | null = null;
  private barrelPlaceholders: THREE.Object3D[] = [];
  private cratePlaceholders: THREE.Object3D[] = [];
  private brazierPlaceholders: THREE.Object3D[] = [];
  private bistroPlaceholders: THREE.Object3D[] = [];
  private volumetricSky: VolumetricSkyHandle | null = null;
  private readonly wetnessGrid = new DynamicWetnessGrid(0.62);
  private wetnessUniforms: WetnessUniforms = {
    uWetness: { value: 0.62 },
    uTime: { value: 0 },
    uWetGrid: { value: this.wetnessGrid.texture },
    uWetGridBounds: { value: this.wetnessGrid.boundsVec },
  };
  private readonly streaming = new WorldStreamingManager();
  private readonly weather = new WeatherController();
  private readonly kernel = new CoreEngineKernel();
  private readonly nativeBridge = new NativeBridge();
  private readonly scriptVm = new ScriptVM(this.nativeBridge, 1.2);
  private readonly shaderCache = new ShaderProgramCache();
  private readonly replay = new ReplayHarness();
  private readonly stress = new ChaosStressHarness();
  private activeReplayInput: ReplayFrameSample | null = null;
  private lastObstacleVersion = -1;
  private sectorStreamer: SectorStreamer | null = null;
  private soaBatch: SoABatchRenderer | null = null;
  private simAccumulator = 0;
  private lastSubSteps = 1;
  private crowd: CrowdSimulation | null = null;
  private destructibles!: DestructiblePropSystem;
  private barrelDestructibles: DestructibleProp[] = [];
  private crateDestructibles: DestructibleProp[] = [];
  private wetnessOverride: number | null = null;
  private ragdollRecovery = 9.0;
  private vehicleDeform = 0; // 0..1 visual chassis dent state
  private prevTrafficDist = 999;
  private debugOpen = false;
  private lastWeather: WeatherState = {
    regime: 'overcast',
    label: 'Overcast',
    cloudCoverage: 0.46,
    stormFactor: 0.12,
    rainIntensity: 0.18,
    windStrength: 0.35,
    wetness: 0.62,
    fogScale: 1.0,
    sunScale: 1.0,
    lightningFlash: 0,
    thunderTriggered: false,
    thunderIntensity: 0,
  };
  private workshopGroupPos = new THREE.Vector3(-23.5, 0.02, -16.6);

  private renderer: THREE.WebGLRenderer;
  private composer: EffectComposer | null = null;
  private bloomPass: UnrealBloomPass | null = null;
  private gradePass: ReturnType<typeof createCinemaGradePass> | null = null;
  private scene: THREE.Scene;
  private camera: THREE.PerspectiveCamera;
  private sun: THREE.DirectionalLight;
  private hemi: THREE.HemisphereLight;
  private fog: THREE.FogExp2;
  private lampBulbMats: THREE.MeshStandardMaterial[] = [];
  private buildingMats: THREE.MeshStandardMaterial[] = [];
  private adMats: THREE.MeshStandardMaterial[] = [];
  private signalGantries: SignalGantryRef[] = [];
  private fireRefs: AnimatedFireRef[] = [];
  private flickerLights: FlickerLightRef[] = [];
  private dustMotes: THREE.Points | null = null;
  private salWorldPos = new THREE.Vector3(-23.5, 0.2, -16.6);
  private salActor: BoundCharacter | null = null;
  private vfx: VfxSystem;

  private isSoftwareGl: boolean;
  private frameId = 0;
  private disposed = false;
  private paused = false;
  private castingOpen = false;
  private previewStates: Partial<Record<CharacterRole, AnimState>> = {};
  private previewTimers: Partial<Record<CharacterRole, number>> = {};
  private wheelOpen = false;
  private lastTime = 0;
  private hudAccum = 0;
  private physAccum = 0;
  private skidAccum = 0;
  private stepSoundAccum = 0;
  private clockElapsed = 0;

  // Traffic light phase controller (0..18s cycle)
  private signalTimer = 0;
  private nsSignal: 'green' | 'yellow' | 'red' = 'green';

  private colliders: AABB[] = [];

  // Rigged MPFB2 character manager & custom world GLB manager
  private rigs: RiggedCharacterManager;
  private worldAssets: WorldAssetManager;
  private lampSlots: {
    container: THREE.Group;
    rotY: number;
    bulbMat: THREE.MeshStandardMaterial | null;
  }[] = [];
  private propSlots: {
    container: THREE.Group;
    slot: WorldAssetSlot;
    id: 'dumpster' | 'hydrant' | 'newsstand' | 'crate';
    size: [number, number, number];
    color: number;
  }[] = [];
  private parkedCars: {
    container: THREE.Group;
    slot: WorldAssetSlot;
    bodyColor: number;
    isTaxi: boolean;
  }[] = [];
  private heroBuilding: { container: THREE.Group; procedural: THREE.Group } | null = null;

  // Player state
  private player: BoundCharacter;
  private playerX = 0;
  private playerZ = 8;
  private playerYaw = Math.PI; // face north up 9th Ave toward Noka-Kola neon!
  private playerMoving = false;
  private playerSprinting = false;
  private camYaw = 0;
  private camPitch = -0.14;
  private camShake = 0;
  private camShakeYaw = 0;
  private inVehicle = false;
  private inCover = false;
  private coverNormalX = 0;
  private coverNormalZ = 1;

  // Vehicle & Garage state
  private activeVehicleId: VehicleId = 'coupe';
  private vehiclePhys: SimCadeVehiclePhysics;
  private playerCar: CarModelResult;
  private crashCd = 0;
  private backfireTimer = 0;
  private nearMissCd = 0;
  private sprayAccum = 0;

  // Combat & Weapons state
  private activeWeaponId: WeaponId = 'pistol';
  private ammo: Record<WeaponId, WeaponAmmoState> = {
    pistol: { mag: WEAPONS.pistol.magSize, reserve: WEAPONS.pistol.reserveMax },
    shotgun: { mag: WEAPONS.shotgun.magSize, reserve: WEAPONS.shotgun.reserveMax },
    thompson: { mag: WEAPONS.thompson.magSize, reserve: WEAPONS.thompson.reserveMax },
  };
  private aiming = false;
  private firing = false;
  private fireCd = 0;
  private reloading = false;
  private reloadTimer = 0;
  private spreadBloom = 0;
  private hitMarkerTimer = 0;

  // World actors
  private peds: PedEntity[] = [];
  private traffic: TrafficEntity[] = [];
  private cops: CopEntity[] = [];
  private officers: OfficerEntity[] = [];
  private rivals: RivalEntity[] = [];
  private rivalCounter = 0;
  private jobs: JobEntity[] = [];
  private spotMeshes: { id: string; prompt: string; x: number; z: number; diamond: THREE.Mesh }[] = [];

  // Input state
  private keys = new Set<string>();
  private dragging = false;
  private lastPointerX = 0;
  private lastPointerY = 0;
  private touch: TouchInputState = { moveX: 0, moveY: 0, lookDeltaX: 0, lookDeltaY: 0, sprint: false };

  private activePromptAction: { label: string; run: () => void } | null = null;
  private copDamageCd = 0;
  private rivalDamageCd = 0;
  private insideSafehouse = false;

  constructor(cb: EngineCallbacks) {
    this.mount = cb.mount;
    this.cb = cb;
    this.sim = new GameSimulation();
    this.audio = new ProceduralAudioEngine();

    this.sim.onSpawnRivalEnforcer = () => this.spawnRivalEnforcer();
    this.sim.onTaxiHome = () => {
      if (this.inVehicle) this.exitVehicle();
      this.playerX = -18;
      this.playerZ = -12;
      this.inCover = false;
    };
    this.sim.onTuneVehicle = () => {
      this.vehiclePhys.health = 100;
      this.vehiclePhys.powerMult = 1.18;
      this.sim.vehicleHealth = 100;
      this.vehicleDeform = 0;
      this.playerCar.chassisGroup.scale.set(1, 1, 1);
      this.playerCar.chassisGroup.position.set(0, 0, 0);
    };

    // Detect software WebGL strictly for rendering cost
    this.isSoftwareGl = (() => {
      try {
        const probe = document.createElement('canvas').getContext('webgl2');
        if (!probe) return true;
        const ext = probe.getExtension('WEBGL_debug_renderer_info');
        const param = ext ? ext.UNMASKED_RENDERER_WEBGL : probe.RENDERER;
        const gpu = String(probe.getParameter(param));
        probe.getExtension('WEBGL_lose_context')?.loseContext();
        return /SwiftShader|llvmpipe|softpipe|Software|Basic Render/i.test(gpu);
      } catch {
        return true;
      }
    })();

    this.renderer = new THREE.WebGLRenderer({
      antialias: !this.isSoftwareGl,
      powerPreference: 'high-performance',
    });
    this.renderer.outputColorSpace = THREE.SRGBColorSpace;
    // Native AgX cinema-camera tone mapping (preserves sunset highlight roll-off without oversaturating lamps)
    this.renderer.toneMapping = THREE.AgXToneMapping;
    this.renderer.toneMappingExposure = 1.08;
    this.renderer.setPixelRatio(this.isSoftwareGl ? 1 : Math.min(window.devicePixelRatio || 1, 2));
    this.renderer.shadowMap.enabled = !this.isSoftwareGl;
    this.renderer.shadowMap.type = THREE.PCFSoftShadowMap;
    const w = this.mount.clientWidth || window.innerWidth;
    const h = Math.max(1, this.mount.clientHeight || window.innerHeight);
    this.renderer.setSize(w, h);
    this.mount.appendChild(this.renderer.domElement);

    this.scene = new THREE.Scene();
    this.scene.background = _skyDusk.clone();
    this.fog = new THREE.FogExp2(0x7c5740, 0.0052);
    this.scene.fog = this.fog;

    // Ray-marched volumetric clouds & atmospheric scattering sky dome
    this.volumetricSky = createVolumetricCloudSky();
    this.scene.add(this.volumetricSky.mesh);

    this.scene.environment = createNeonNightEnvironment(this.renderer);
    this.physics = new GamePhysicsWorld();

    // Lightweight DDGI-style indirect bounce probe grid (warm brick + cool sky bounce, zero shadow-map cost)
    createProbeBounceGrid(this.scene);

    // Spatial-hash + modular behavior tree crowd simulation (144 instanced pedestrians + 28 vehicles)
    this.crowd = new CrowdSimulation(this.scene);

    // Destructible cannon-es physics prop system (knockable barrels & crates with splinters)
    this.destructibles = new DestructiblePropSystem(this.scene, this.physics);

    // Zero-copy Web Worker spatial-hash perimeter sector streamer
    this.sectorStreamer = new SectorStreamer(this.scene);

    // SoA-driven InstancedBufferGeometry batch renderer (96 iron bollards in 1 draw call)
    this.soaBatch = new SoABatchRenderer(this.scene);

    this.camera = new THREE.PerspectiveCamera(58, w / h, 0.2, 340);

    // GPU-gated selective Bloom + AgX cinema grading / CAS micro-sharpen / vignette / subtle 35mm grain
    if (!this.isSoftwareGl) {
      this.composer = new EffectComposer(this.renderer);
      this.composer.addPass(new RenderPass(this.scene, this.camera));
      this.bloomPass = new UnrealBloomPass(new THREE.Vector2(w, h), 0.26, 0.4, 0.88);
      this.composer.addPass(this.bloomPass);
      this.gradePass = createCinemaGradePass(w, h);
      this.composer.addPass(this.gradePass);
    }

    // Warm golden-dusk sunlit key light + luminous sky hemisphere fill (keeps interiors & arches readable!)
    this.hemi = new THREE.HemisphereLight(0xb8c8de, 0x5c412e, 0.96);
    this.hemi.position.set(0, 60, 0);
    this.scene.add(this.hemi);

    this.sun = new THREE.DirectionalLight(0xffcb8c, 2.25);
    this.sun.position.set(58, 34, -26);
    this.sun.castShadow = !this.isSoftwareGl;
    if (this.sun.castShadow) {
      this.sun.shadow.mapSize.set(2048, 2048);
      this.sun.shadow.camera.near = 1;
      this.sun.shadow.camera.far = 220;
      const d = 80;
      this.sun.shadow.camera.left = -d;
      this.sun.shadow.camera.right = d;
      this.sun.shadow.camera.top = d;
      this.sun.shadow.camera.bottom = -d;
      this.sun.shadow.bias = -0.0005;
      this.sun.shadow.normalBias = 0.02;
    }
    this.scene.add(this.sun);

    this.vfx = new VfxSystem(this.scene, this.isSoftwareGl);

    // Custom World Asset GLB manager (instant high-detail procedural fallback + async IndexedDB hydration)
    this.worldAssets = new WorldAssetManager(this.isSoftwareGl, (slot, message) => {
      if (this.disposed) return;
      this.rebuildWorldSlot(slot);
      if (message) this.sim.showToast(message, 2.4);
      this.cb.onWorldAssetsChange(this.worldAssets.getSummaries());
    });

    this.buildWorld();

    // MPFB2 character rig manager (instant procedural fallback + async IndexedDB hydration)
    this.rigs = new RiggedCharacterManager(this.isSoftwareGl, (role, message) => {
      if (this.disposed) return;
      this.rebuildRoleActors(role);
      if (message) this.sim.showToast(message, 2.4);
      this.cb.onCharactersChange(this.rigs.getSummaries());
    });

    // Player bound character with gun socket & fedora fallback
    this.player = this.rigs.createActor('player', 0, {
      coatColor: 0x2a2724,
      hatColor: 0x171514,
      hasFedora: true,
      hasGun: true,
      scale: 1.0,
    });
    this.player.setTransform(this.playerX, 0.06, this.playerZ, this.playerYaw);
    this.scene.add(this.player.root);

    // Sal — dedicated gunsmith contact standing behind the oak workbench inside the workshop
    this.salActor = this.rigs.createActor('pedestrian', 99, {
      coatColor: 0x3e2d20,
      hasFedora: false,
      hasGun: false,
      scale: 1.02,
    });
    this.salActor.setTransform(this.salWorldPos.x, this.salWorldPos.y, this.salWorldPos.z, -Math.PI * 0.5);
    this.scene.add(this.salActor.root);

    // Player vehicle initialized with Sim-Cade 4-wheel physics
    this.vehiclePhys = new SimCadeVehiclePhysics(VEHICLE_SPECS.sedan, 3.2, 3.5, -Math.PI * 0.5);
    this.playerCar = this.buildPlayerCarMesh('sedan');
    this.scene.add(this.playerCar.group);

    this.spawnStreetLife();
    this.spawnBeatOfficers();
    this.spawnJobs();
    this.spawnInteractSpots();
    this.bindEvents();

    // Hydrate any persisted MPFB2 .glb characters & world assets asynchronously without blocking boot
    void this.rigs.hydrateFromStorage().then(() => {
      if (!this.disposed) {
        this.cb.onCharactersChange(this.rigs.getSummaries());
      }
    });
    void this.worldAssets.hydrateFromStorage().then(() => {
      if (!this.disposed) {
        this.cb.onWorldAssetsChange(this.worldAssets.getSummaries());
      }
    });
    // Hydrate locally cached Poly Haven CC0 HDRI, 1K PBR scans, and 3D props asynchronously
    void this.hydrateCc0Assets();

    // Register hashed native bridge endpoints isolating scripts from Three.js & cannon-es
    this.registerEngineNatives();
    this.scriptVm.spawn('ambient_heat_watch', scriptAmbientHeatWatch);
    this.scriptVm.spawn('ambient_weather_chatter', scriptAmbientWeatherChatter);
    this.scriptVm.spawn('ambient_racket_pulse', scriptAmbientRacketPulse);

    // Pre-warm all GLSL shader programs once via ShaderProgramCache (skipped on software WebGL)
    this.shaderCache.prewarm(this.renderer, this.scene, this.camera, this.isSoftwareGl);

    this.updateCamera(1);
    this.cb.onHud(this.sim.snapshot());
    this.cb.onCombat(this.combatSnapshot());
    this.cb.onTelemetry(null, this.activeVehicleId);
    this.cb.onCharactersChange(this.rigs.getSummaries());
    this.cb.onWorldAssetsChange(this.worldAssets.getSummaries());
    this.emitMinimap();

    this.lastTime = performance.now();
    this.scheduleNextFrame();
  }

  private registerEngineNatives(): void {
    const b = this.nativeBridge;
    const weatherCode = (r: WeatherState['regime']) => (r === 'clear' ? 0 : r === 'overcast' ? 1 : r === 'rain' ? 2 : 3);
    b.register('PLAYER_GET_X', () => this.kernel.posX[0]);
    b.register('PLAYER_GET_Z', () => this.kernel.posZ[0]);
    b.register('PLAYER_GET_HP', () => this.kernel.hp[0]);
    b.register('PLAYER_GET_SPEED_KMH', () => this.kernel.vehicleSpeedKmh);
    b.register('PLAYER_IS_IN_VEHICLE', () => this.kernel.inVehicle);
    b.register('PLAYER_ADD_CASH', (amt) => this.sim.addCash(Number(amt ?? 0)));
    b.register('PLAYER_HEAL', (amt) => this.sim.heal(Number(amt ?? 0)));
    b.register('PLAYER_ADD_RESPECT', (amt) => this.sim.earnStreetRespect(Number(amt ?? 0)));
    b.register('WORLD_GET_CLOCK', () => this.kernel.clockHours);
    b.register('WORLD_GET_WEATHER', () => weatherCode(this.lastWeather.regime));
    b.register('WORLD_GET_WETNESS', () => this.kernel.wetness);
    b.register('WORLD_GET_HEAT', () => this.kernel.heat);
    b.register('WORLD_RAISE_HEAT', (amt) => this.sim.raiseDistrictHeat(this.sim.currentDistrictId, Number(amt ?? 0)));
    b.register('WORLD_GET_WANTED', () => this.kernel.wantedLevel);
    b.register('WORLD_SET_WANTED', (lvl) => this.sim.setWanted(Number(lvl ?? 0)));
    b.register('WORLD_SPAWN_RIVAL', () => this.spawnRivalEnforcer());
    b.register('WORLD_GET_CONTROL', () => this.kernel.control);
    b.register('HUD_SHOW_TOAST', (msg, dur) => this.sim.showToast(String(msg ?? ''), Number(dur ?? 2.0)));
    b.register('HUD_PUSH_FEED', (msg) => this.sim.pushFeed(String(msg ?? '')));
    b.register('AUDIO_PLAY_THUNDER', (vol) => this.audio.playThunder(Number(vol ?? 0.65)));
    b.register('CROWD_ALERT_GUNFIRE', (x, z, r) => this.crowd?.alertGunfire(Number(x ?? 0), Number(z ?? 0), Number(r ?? 32)));
  }

  startBootlegScript(): void {
    this.scriptVm.spawn('mission_bootleg_run', scriptMissionBootlegRun);
  }

  private getCurrentHeapMb(): number | null {
    const perfMem = (performance as unknown as { memory?: { usedJSHeapSize: number } }).memory;
    return perfMem ? Math.round(perfMem.usedJSHeapSize / (1024 * 1024)) : null;
  }

  private sampleInputMask(): number {
    let m = 0;
    if (this.keys.has('KeyW') || this.keys.has('ArrowUp')) m |= ReplayInputBits.W;
    if (this.keys.has('KeyS') || this.keys.has('ArrowDown')) m |= ReplayInputBits.S;
    if (this.keys.has('KeyA') || this.keys.has('ArrowLeft')) m |= ReplayInputBits.A;
    if (this.keys.has('KeyD') || this.keys.has('ArrowRight')) m |= ReplayInputBits.D;
    if (this.keys.has('ShiftLeft') || this.keys.has('ShiftRight') || this.touch.sprint) m |= ReplayInputBits.SHIFT;
    if (this.aiming) m |= ReplayInputBits.AIM;
    if (this.firing) m |= ReplayInputBits.FIRE;
    return m;
  }

  toggleReplayRecord(): void {
    if (this.replay.mode === 'recording') {
      this.replay.stopRecord();
      this.sim.showToast('Replay saved', 1.6);
      return;
    }
    this.activeReplayInput = null;
    this.replay.startRecord({
      seed: 19290415 + (this.kernel.frameIndex & 0xffff),
      x: this.playerX,
      z: this.playerZ,
      yaw: this.playerYaw,
      hp: this.sim.health,
      clockHours: this.sim.clockHours,
      inVehicle: this.inVehicle,
    });
    this.sim.showToast('Recording 60Hz input frames', 1.6);
  }

  toggleReplayPlay(): void {
    if (this.replay.mode === 'replaying') {
      this.replay.stopReplay();
      this.activeReplayInput = null;
      return;
    }
    const snap = this.replay.startReplay();
    if (!snap) {
      this.sim.showToast('Record a run first', 1.6);
      return;
    }
    if (snap.inVehicle && this.inVehicle) {
      this.vehiclePhys.x = snap.x;
      this.vehiclePhys.z = snap.z;
      this.vehiclePhys.vx = 0;
      this.vehiclePhys.vz = 0;
      this.vehiclePhys.yaw = snap.yaw;
    } else {
      this.physics.playerBody.position.set(snap.x, 1.0, snap.z);
      this.physics.playerBody.velocity.set(0, 0, 0);
      this.playerX = snap.x;
      this.playerZ = snap.z;
      this.playerYaw = snap.yaw;
    }
    this.sim.health = snap.hp;
    this.sim.clockHours = snap.clockHours;
    this.sim.showToast('Replaying deterministic run', 1.6);
  }

  toggleStressTest(): void {
    if (this.stress.active) {
      this.stress.stop();
      this.crowd?.setStressMode(false);
      this.sectorStreamer?.update(this.playerX, this.playerZ);
      this.sim.showToast('Chaos stress test stopped', 1.6);
    } else {
      this.stress.start(this.getCurrentHeapMb());
      this.crowd?.setStressMode(true);
      this.sim.showToast('Chaos stress: 640 actors + sector sweep', 2.0);
    }
  }

  // ---------- Public Engine Debug & Feel Tuning API ----------
  setDebugOpen(open: boolean): void {
    this.debugOpen = open;
  }

  getWetnessOverride(): number | null {
    return this.wetnessOverride;
  }

  applyDebugTune(patch: {
    clockHours?: number;
    gripScale?: number;
    wetnessOverride?: number | null;
    ragdollRecovery?: number;
  }): void {
    if (patch.clockHours !== undefined) {
      this.sim.clockHours = Math.max(0, Math.min(23.95, patch.clockHours));
    }
    if (patch.gripScale !== undefined) {
      this.vehiclePhys.gripScale = Math.max(0.5, Math.min(1.6, patch.gripScale));
    }
    if (patch.wetnessOverride !== undefined) {
      this.wetnessOverride = patch.wetnessOverride;
      if (patch.wetnessOverride !== null) {
        this.wetnessGrid.applyOverride(patch.wetnessOverride);
      }
    }
    if (patch.ragdollRecovery !== undefined) {
      this.ragdollRecovery = Math.max(3, Math.min(18, patch.ragdollRecovery));
      this.player.ragdollRecovery = this.ragdollRecovery;
      for (const r of this.rivals) r.actor.ragdollRecovery = this.ragdollRecovery;
      for (const o of this.officers) o.actor.ragdollRecovery = this.ragdollRecovery;
      for (const p of this.peds) p.actor.ragdollRecovery = this.ragdollRecovery;
    }
  }

  getDebugStats(): EngineDebugStats {
    const b = this.streaming.getStats();
    const info = this.renderer.info;
    const c = this.crowd?.getActiveCounts() ?? { pedestrians: 0, vehicles: 0 };
    const ac = this.audio.acoustics.getMetrics();
    const heapMb = this.getCurrentHeapMb();
    const intact = this.destructibles.items.filter((i) => !i.broken).length;
    const vm = this.scriptVm.getStats();
    const sec = this.sectorStreamer?.getStats() ?? {
      loadedSectors: 0,
      pendingSectors: 0,
      transferredKb: 0,
      workerActive: false,
      blockAabbs: 0,
    };
    const crowdTiers = this.crowd?.getTierCounts() ?? { t0: 0, t1: 0, t2: 0 };
    const rp = this.replay.getStats();
    const st = this.stress.getStats();
    return {
      fps: Math.max(1, Math.round(1000 / Math.max(1, b.frameMsEma))),
      frameMsEma: b.frameMsEma,
      qualityScale: b.qualityScale,
      cloudSteps: b.cloudSteps,
      drawCalls: info.render.calls,
      triangles: info.render.triangles,
      geometries: info.memory.geometries,
      textures: info.memory.textures,
      heapMb,
      detailCells: b.detailCells,
      hlodCells: b.hlodCells,
      culledCells: b.culledCells,
      crowdPeds: c.pedestrians,
      crowdVehicles: c.vehicles,
      destructiblesIntact: intact,
      reverbWet: ac.reverbWet,
      occluded: ac.occluded,
      dopplerHz: ac.dopplerHz,
      clockHours: this.sim.clockHours,
      wetness: this.wetnessOverride ?? this.wetnessGrid.getMeanWetness(),
      puddleDepth: this.wetnessGrid.getMeanPuddle(),
      gripScale: this.vehiclePhys.gripScale,
      ragdollRecovery: this.ragdollRecovery,
      kernelBytes: this.kernel.totalBytes,
      kernelActors: this.kernel.activeActorCount,
      scriptFibers: vm.activeFibers,
      scriptMs: vm.scriptTimeMs,
      nativeCalls: vm.nativeCallsThisFrame,
      registeredNatives: vm.registeredNatives,
      activeMission: vm.activeMission,
      shaderCount: this.shaderCache.count(),
      shaderCompileMs: this.shaderCache.compiledMs,
      streamedSectors: sec.loadedSectors,
      streamedKb: sec.transferredKb,
      streamedAabbs: sec.blockAabbs,
      soaT0: this.kernel.tier0Count + crowdTiers.t0,
      soaT1: this.kernel.tier1Count + crowdTiers.t1,
      soaT2: this.kernel.tier2Count + crowdTiers.t2,
      batchInstances: this.soaBatch?.instanceCount ?? 0,
      fixedSubSteps: this.lastSubSteps,
      replayMode: rp.mode,
      replayFrames: rp.frameCount,
      replayChecksum: rp.checksum.toString(16).slice(0, 6),
      stressActive: st.active,
      stressPeakMs: st.peakFrameMs,
      stressSwaps: st.sectorSwaps,
      stressLeakMb: st.leakDeltaMb,
    };
  }

  // ---------- Public MPFB2 Casting API ----------
  async uploadCharacterGlb(role: CharacterRole, file: File): Promise<CharacterAssetSummary> {
    const summary = await this.rigs.uploadGlb(role, file);
    this.cb.onCharactersChange(this.rigs.getSummaries());
    return summary;
  }

  async updateCharacterTweaks(
    id: string,
    patch: Partial<{ scaleMult: number; yOffset: number; attachFedora: boolean }>
  ): Promise<void> {
    await this.rigs.updateTweaks(id, patch);
    this.cb.onCharactersChange(this.rigs.getSummaries());
  }

  async deleteCharacterAsset(id: string): Promise<void> {
    await this.rigs.removeAsset(id);
    this.cb.onCharactersChange(this.rigs.getSummaries());
  }

  async resetCharacterRole(role: CharacterRole): Promise<void> {
    await this.rigs.resetRole(role);
    this.cb.onCharactersChange(this.rigs.getSummaries());
  }

  getCharacterSummaries(): Record<CharacterRole, CharacterAssetSummary[]> {
    return this.rigs.getSummaries();
  }

  previewCharacterAnim(role: CharacterRole, state: AnimState): void {
    this.previewStates[role] = state;
    this.previewTimers[role] = 2.6;
  }

  setCastingMode(open: boolean): void {
    this.castingOpen = open;
    if (open) {
      this.keys.clear();
      this.firing = false;
      this.aiming = false;
    }
  }

  // ---------- Public World Asset GLB API ----------
  async uploadWorldGlb(slot: WorldAssetSlot, file: File): Promise<WorldAssetSummary> {
    const summary = await this.worldAssets.uploadGlb(slot, file);
    this.cb.onWorldAssetsChange(this.worldAssets.getSummaries());
    return summary;
  }

  async updateWorldTweaks(
    slot: WorldAssetSlot,
    patch: Partial<{ scaleMult: number; yOffset: number; rotYDeg: number }>
  ): Promise<void> {
    await this.worldAssets.updateTweaks(slot, patch);
    this.cb.onWorldAssetsChange(this.worldAssets.getSummaries());
  }

  async resetWorldSlot(slot: WorldAssetSlot): Promise<void> {
    await this.worldAssets.resetSlot(slot);
    this.cb.onWorldAssetsChange(this.worldAssets.getSummaries());
  }

  getWorldSummaries(): Partial<Record<WorldAssetSlot, WorldAssetSummary>> {
    return this.worldAssets.getSummaries();
  }

  private buildCarMeshWithOverride(
    slot: WorldAssetSlot,
    opts: Parameters<typeof createCarModel>[0]
  ): CarModelResult {
    const custom = this.worldAssets.instantiate(slot);
    if (custom) {
      const group = new THREE.Group();
      const chassisGroup = new THREE.Group();
      chassisGroup.add(custom.group);
      group.add(chassisGroup);
      group.add(createContactShadowPlane(opts.isTruck ? 2.9 : 2.6, opts.isTruck ? 6.4 : 5.3, 0.62));
      const brakeLightMat = new THREE.MeshStandardMaterial({
        color: 0x991818,
        emissive: 0xff1a1a,
        emissiveIntensity: 1.0,
      });
      return {
        group,
        chassisGroup,
        wheels: custom.wheels as THREE.Mesh[],
        frontWheelPivots: [],
        brakeLightMat,
      };
    }

    const ingested = this.defaultVehicles.get(slot);
    if (ingested) {
      const spec = slot in VEHICLE_SPECS ? VEHICLE_SPECS[slot as VehicleId] : null;
      const targetLen = spec ? spec.length : opts.isTruck ? 5.28 : opts.isCoupe ? 4.26 : 4.44;
      const rig = this.cc0.buildVehicleFromTemplate(ingested, {
        bodyColor: opts.bodyColor,
        targetLength: targetLen,
        wetGrid: opts.wetGrid ?? this.wetnessGrid.texture,
        wetGridBounds: opts.wetGridBounds ?? this.wetnessGrid.boundsVec,
        uWetness: opts.uWetness ?? this.wetnessUniforms.uWetness,
        uTime: opts.uTime ?? this.wetnessUniforms.uTime,
        shadowPlane: createContactShadowPlane(opts.isTruck ? 2.9 : 2.6, opts.isTruck ? 6.4 : 5.3, 0.65),
      });
      return {
        group: rig.group,
        chassisGroup: rig.chassisGroup,
        wheels: rig.wheels as THREE.Mesh[],
        frontWheelPivots: rig.frontWheelPivots,
        brakeLightMat: rig.brakeLightMat,
        exhaustFlames: rig.exhaustFlames,
        exhaustGlow: rig.exhaustGlow,
        paintUniforms: rig.paintUniforms,
      };
    }

    return createCarModel(opts);
  }

  private rebuildLampContainer(entry: {
    container: THREE.Group;
    rotY: number;
    bulbMat: THREE.MeshStandardMaterial | null;
  }): void {
    if (entry.bulbMat) {
      const idx = this.lampBulbMats.indexOf(entry.bulbMat);
      if (idx >= 0) this.lampBulbMats.splice(idx, 1);
      entry.bulbMat = null;
    }
    entry.container.clear();
    const custom = this.worldAssets.instantiate('streetlamp');
    if (custom) {
      entry.container.add(custom.group);
      return;
    }
    const lamp = createStreetLampModel();
    lamp.group.rotation.y = entry.rotY;
    entry.container.add(lamp.group);
    entry.bulbMat = lamp.bulbMat;
    this.lampBulbMats.push(lamp.bulbMat);
  }

  private rebuildWorldSlot(slot: WorldAssetSlot): void {
    // Player car
    if (slot === this.activeVehicleId) {
      this.scene.remove(this.playerCar.group);
      this.playerCar = this.buildPlayerCarMesh(this.activeVehicleId);
      this.scene.add(this.playerCar.group);
    }
    // Parked cars
    for (const pc of this.parkedCars) {
      if (pc.slot !== slot) continue;
      pc.container.clear();
      const mesh = this.buildCarMeshWithOverride(pc.slot, {
        bodyColor: pc.bodyColor,
        isTaxi: pc.isTaxi,
      });
      pc.container.add(mesh.group);
    }
    // Traffic cars
    for (const t of this.traffic) {
      if (t.slot !== slot) continue;
      this.scene.remove(t.car.group);
      t.car = this.buildCarMeshWithOverride(t.slot, {
        bodyColor: t.bodyColor,
        isTaxi: t.slot === 'taxi',
        isTruck: t.slot === 'truck',
      });
      t.car.group.position.set(t.x, 0.06, t.z);
      t.car.group.rotation.y = t.dir > 0 ? 0 : Math.PI;
      this.scene.add(t.car.group);
    }
    // Police cruisers
    if (slot === 'police_cruiser') {
      for (const c of this.cops) {
        this.scene.remove(c.car.group);
        c.car = this.buildCarMeshWithOverride('police_cruiser', {
          bodyColor: 0x0b1a44,
          isPolice: true,
          withHeadlightCones: true,
        });
        c.car.group.position.set(c.x, 0.06, c.z);
        c.car.group.rotation.y = c.yaw;
        this.scene.add(c.car.group);
      }
    }
    // Streetlamps
    if (slot === 'streetlamp') {
      for (const l of this.lampSlots) this.rebuildLampContainer(l);
    }
    // Street props
    if (slot === 'hydrant' || slot === 'dumpster' || slot === 'newsstand' || slot === 'crate') {
      for (const p of this.propSlots) {
        if (p.slot !== slot) continue;
        p.container.clear();
        const custom = this.worldAssets.instantiate(slot);
        p.container.add(custom ? custom.group : createPropModel(p.id, p.size, p.color));
      }
    }
    // Hero tenement building
    if (slot === 'hero_building' && this.heroBuilding) {
      this.heroBuilding.container.clear();
      const custom = this.worldAssets.instantiate('hero_building');
      this.heroBuilding.container.add(custom ? custom.group : this.heroBuilding.procedural);
    }
  }

  private rebuildRoleActors(role: CharacterRole): void {
    if (role === 'player') {
      const wasVisible = this.player.root.visible;
      this.player.dispose();
      this.player = this.rigs.createActor('player', 0, {
        coatColor: 0x2a2724,
        hatColor: 0x171514,
        hasFedora: true,
        hasGun: true,
        scale: 1.0,
      });
      this.player.setTransform(this.playerX, 0.06, this.playerZ, this.playerYaw);
      this.player.setVisible(wasVisible);
      this.player.setWeapon(this.activeWeaponId, this.aiming);
      this.scene.add(this.player.root);
    } else if (role === 'pedestrian') {
      for (const p of this.peds) {
        p.actor.dispose();
        p.actor = this.rigs.createActor('pedestrian', p.variantIdx, {
          coatColor: p.coatColor,
          hasFedora: p.hasFedora,
          hatColor: 0x221d1a,
          scale: p.scale,
        });
        p.actor.setTransform(p.originX, 0.14, p.originZ, p.dir > 0 ? Math.PI : 0);
        this.scene.add(p.actor.root);
      }
    } else if (role === 'rival') {
      for (const r of this.rivals) {
        r.actor.dispose();
        r.actor = this.rigs.createActor('rival', r.variantIdx, {
          coatColor: 0x991f1a,
          hasFedora: true,
          hatColor: 0x1a0d0d,
          hasGun: true,
          scale: 1.04,
        });
        r.actor.setTransform(r.x, 0.06, r.z, 0);
        r.actor.setWeapon('pistol', true);
        this.scene.add(r.actor.root);
      }
    } else if (role === 'police') {
      for (const o of this.officers) {
        o.actor.dispose();
        o.actor = this.rigs.createActor('police', o.variantIdx, {
          isPolice: true,
          hasGun: true,
          scale: 1.02,
        });
        o.actor.setTransform(o.x, 0.14, o.z, o.yaw);
        o.actor.setWeapon('pistol', this.sim.wantedLevel >= 1);
        this.scene.add(o.actor.root);
      }
    }
  }

  private buildPlayerCarMesh(id: VehicleId): CarModelResult {
    const sp = VEHICLE_SPECS[id];
    const car = this.buildCarMeshWithOverride(id, {
      bodyColor: sp.bodyColor,
      accentColor: sp.accentColor,
      isTaxi: sp.isTaxi,
      isTruck: sp.isTruck,
      isCoupe: sp.isCoupe,
      caliperColor: sp.caliperColor,
      withHeadlightCones: true,
      wetGrid: this.wetnessGrid.texture,
      wetGridBounds: this.wetnessGrid.boundsVec,
      uWetness: this.wetnessUniforms.uWetness,
      uTime: this.wetnessUniforms.uTime,
    });
    car.group.position.set(this.vehiclePhys.x, 0.06, this.vehiclePhys.z);
    car.group.rotation.y = this.vehiclePhys.yaw;
    return car;
  }

  selectGarageVehicle(id: VehicleId): void {
    if (this.activeVehicleId === id) return;
    this.activeVehicleId = id;
    const oldX = this.vehiclePhys.x;
    const oldZ = this.vehiclePhys.z;
    const oldYaw = this.vehiclePhys.yaw;
    this.scene.remove(this.playerCar.group);
    this.vehiclePhys.setSpec(VEHICLE_SPECS[id]);
    this.vehiclePhys.x = oldX;
    this.vehiclePhys.z = oldZ;
    this.vehiclePhys.yaw = oldYaw;
    this.vehiclePhys.vx = 0;
    this.vehiclePhys.vz = 0;
    this.playerCar = this.buildPlayerCarMesh(id);
    this.scene.add(this.playerCar.group);
    this.sim.vehicleHealth = 100;
    this.sim.showToast(`Garage: ${VEHICLE_SPECS[id].name}`, 2.0);
    this.sim.pushFeed(`Pulled out ${VEHICLE_SPECS[id].name}`);
    this.cb.onTelemetry(this.inVehicle ? this.vehiclePhys.telemetry() : null, this.activeVehicleId);
  }

  private buildWorld(): void {
    const maxAniso = this.renderer.capabilities.getMaxAnisotropy();
    const cobbleNS = createCobblestonePbr(maxAniso, 6, 48);
    const cobbleEW = createCobblestonePbr(maxAniso, 48, 6);
    const sidewalk = createWetSidewalkPbr(maxAniso, 2, 32);

    // Warm sunlit earth ground stretching into horizon golden-dusk haze
    const ground = new THREE.Mesh(
      new THREE.PlaneGeometry(520, 520),
      new THREE.MeshStandardMaterial({ color: 0x3a2e25, roughness: 0.94, metalness: 0.04, envMapIntensity: 0.65 })
    );
    ground.rotation.x = -Math.PI * 0.5;
    ground.receiveShadow = true;
    this.scene.add(ground);

    // Matte sculpted cobblestone materials (physical roughness=1.0 modulated by real roughnessMap — never mirror tiles!)
    const roadMatNS = new THREE.MeshStandardMaterial({
      map: cobbleNS.map,
      normalMap: cobbleNS.normalMap,
      normalScale: new THREE.Vector2(1.0, 1.0),
      roughnessMap: cobbleNS.roughnessMap,
      color: 0xd0c2b0,
      roughness: 1.0,
      metalness: 0.04,
      envMapIntensity: 0.68,
    });
    const roadMatEW = new THREE.MeshStandardMaterial({
      map: cobbleEW.map,
      normalMap: cobbleEW.normalMap,
      normalScale: new THREE.Vector2(1.0, 1.0),
      roughnessMap: cobbleEW.roughnessMap,
      color: 0xd0c2b0,
      roughness: 1.0,
      metalness: 0.04,
      envMapIntensity: 0.68,
    });
    const walkMat = new THREE.MeshStandardMaterial({
      map: sidewalk.map,
      normalMap: sidewalk.normalMap,
      normalScale: new THREE.Vector2(0.85, 0.85),
      roughnessMap: sidewalk.roughnessMap,
      color: 0xcab8a2,
      roughness: 0.94,
      metalness: 0.04,
      envMapIntensity: 0.72,
    });
    applyDynamicWetnessShader(roadMatNS, this.wetnessUniforms);
    applyDynamicWetnessShader(roadMatEW, this.wetnessUniforms);
    applyDynamicWetnessShader(walkMat, this.wetnessUniforms);
    this.roadMatNS = roadMatNS;
    this.roadMatEW = roadMatEW;
    this.walkMatRef = walkMat;
    const curbMat = new THREE.MeshStandardMaterial({ color: 0x7a6b5c, roughness: 0.86, metalness: 0.04 });
    const lineMat = new THREE.MeshStandardMaterial({
      color: 0xd4c279,
      roughness: 0.42,
      polygonOffset: true,
      polygonOffsetFactor: -1,
      polygonOffsetUnits: -1,
    });
    const xwalkMat = new THREE.MeshStandardMaterial({
      color: 0xd8dce2,
      roughness: 0.48,
      polygonOffset: true,
      polygonOffsetFactor: -1,
      polygonOffsetUnits: -1,
    });

    const aveCount = 3;
    const stCount = 4;
    const aveSpacing = 55;
    const stSpacing = 45;
    const roadW = 12;
    const walkW = 3.5;
    const originX = -((aveCount - 1) * aveSpacing) * 0.5;
    const originZ = -((stCount - 1) * stSpacing) * 0.5;

    // Avenues (N-S) with beveled curbstones, streetlamps, and sidewalk furniture
    for (let ai = 0; ai < aveCount; ai++) {
      const x = originX + ai * aveSpacing;
      const len = (stCount - 1) * stSpacing + roadW + 90;
      const road = new THREE.Mesh(new THREE.BoxGeometry(roadW, 0.06, len), roadMatNS);
      road.position.set(x, 0.03, 0);
      road.receiveShadow = true;
      this.scene.add(road);

      const line = new THREE.Mesh(new THREE.BoxGeometry(0.24, 0.02, len * 0.94), lineMat);
      line.position.set(x, 0.07, 0);
      this.scene.add(line);

      for (const side of [-1, 1]) {
        const sx = x + side * (roadW * 0.5 + walkW * 0.5);
        const sw = new THREE.Mesh(new THREE.BoxGeometry(walkW, 0.14, len), walkMat);
        sw.position.set(sx, 0.07, 0);
        sw.receiveShadow = true;
        this.scene.add(sw);

        // Raised granite curbstone edge separating road and sidewalk
        const curb = new THREE.Mesh(new THREE.BoxGeometry(0.26, 0.16, len), curbMat);
        curb.position.set(x + side * (roadW * 0.5 + 0.13), 0.08, 0);
        curb.receiveShadow = true;
        this.scene.add(curb);

        for (let li = 0; li < stCount; li++) {
          const lz = originZ + li * stSpacing;
          const lampContainer = new THREE.Group();
          lampContainer.position.set(sx, 0.14, lz + 5.2);
          this.scene.add(lampContainer);
          const lampEntry = {
            container: lampContainer,
            rotY: side > 0 ? Math.PI : 0,
            bulbMat: null as THREE.MeshStandardMaterial | null,
          };
          this.lampSlots.push(lampEntry);
          this.rebuildLampContainer(lampEntry);

          // Cohesive street furniture: benches, trash bins, phone booths clear of lanes
          if (li < stCount - 1) {
            const furnitureX = sx + side * 0.95;
            if ((ai + li) % 2 === 0 && side > 0) {
              const bench = createBenchModel();
              bench.position.set(furnitureX, 0.14, lz + 15.5);
              bench.rotation.y = side > 0 ? -Math.PI * 0.5 : Math.PI * 0.5;
              this.scene.add(bench);
            }
            if ((ai + li) % 2 === 1) {
              const bin = createTrashBinModel();
              bin.position.set(sx - side * 1.15, 0.14, lz + 8.6);
              this.scene.add(bin);
            }
            if (ai === 1 && li === 1 && side < 0) {
              const booth = createPhoneBoothModel();
              booth.position.set(furnitureX - 0.1, 0.14, lz + 18.0);
              this.scene.add(booth);
            } else if (ai === 0 && li === 2 && side > 0) {
              const booth = createPhoneBoothModel();
              booth.position.set(furnitureX, 0.14, lz + 14.0);
              this.scene.add(booth);
            }
          }

          // Parked classic cars along 9th Ave for cover & realism
          if (li % 2 === 0 && ai === 1) {
            const bodyColor = side > 0 ? 0x262e3d : 0x4f1916;
            const isTaxi = li === 2 && side > 0;
            const slot: WorldAssetSlot = isTaxi ? 'taxi' : 'sedan';
            const pcContainer = new THREE.Group();
            pcContainer.position.set(x + side * (roadW * 0.34), 0.06, lz + 11.2);
            const pCar = this.buildCarMeshWithOverride(slot, { bodyColor, isTaxi });
            pcContainer.add(pCar.group);
            this.scene.add(pcContainer);
            this.parkedCars.push({ container: pcContainer, slot, bodyColor, isTaxi });
            this.colliders.push({
              minX: x + side * (roadW * 0.34) - 1.0,
              maxX: x + side * (roadW * 0.34) + 1.0,
              minZ: lz + 11.2 - 2.2,
              maxZ: lz + 11.2 + 2.2,
            });
          }
        }
      }
    }

    // Cross streets (E-W)
    for (let si = 0; si < stCount; si++) {
      const z = originZ + si * stSpacing;
      const len = (aveCount - 1) * aveSpacing + roadW + 90;
      const road = new THREE.Mesh(new THREE.BoxGeometry(len, 0.06, roadW), roadMatEW);
      road.position.set(0, 0.032, z);
      road.receiveShadow = true;
      this.scene.add(road);

      const line = new THREE.Mesh(new THREE.BoxGeometry(len * 0.94, 0.02, 0.24), lineMat);
      line.position.set(0, 0.072, z);
      this.scene.add(line);
    }

    // Crosswalks, manhole covers & live Traffic Signal Gantries at intersections
    for (let ai = 0; ai < aveCount; ai++) {
      for (let si = 0; si < stCount; si++) {
        const ix = originX + ai * aveSpacing;
        const iz = originZ + si * stSpacing;
        for (let s = -2; s <= 2; s++) {
          const o = s * 1.15;
          const sz = new THREE.Mesh(new THREE.BoxGeometry(0.58, 0.02, roadW * 0.7), xwalkMat);
          sz.position.set(ix + o, 0.078, iz);
          this.scene.add(sz);
        }
        const manhole = createManholeCoverModel();
        manhole.position.set(ix + 1.8, 0.07, iz - 2.4);
        this.scene.add(manhole);

        const gantry = createTrafficSignalGantry();
        gantry.group.position.set(ix + 7.2, 0.14, iz + 7.2);
        this.scene.add(gantry.group);
        this.signalGantries.push(gantry);
      }
    }

    // Warm lantern glow pools & golden dusk ambient dust motes near spawn
    const amberPool = new THREE.PointLight(0xffa64a, 34, 42, 1.4);
    amberPool.position.set(-7, 5.8, -6);
    this.scene.add(amberPool);
    const coolPool = new THREE.PointLight(0x648fc9, 18, 34, 1.6);
    coolPool.position.set(10, 6.5, 14);
    this.scene.add(coolPool);
    const crimsonPool = new THREE.PointLight(0xff6b38, 28, 36, 1.45);
    crimsonPool.position.set(-1, 6.8, -18);
    this.scene.add(crimsonPool);

    this.dustMotes = createAmbientDustMotes(280);
    this.scene.add(this.dustMotes);

    // Rich Old-World Foreground Props framing spawn sightline (barrels, crates, hand-cart, bistro tables, burning braziers)
    const handCart = createHandCartWithBarrel();
    handCart.position.set(-6.8, 0.14, -2.5);
    handCart.rotation.y = 0.58;
    this.scene.add(handCart);

    const crateClusterA = createShippingCrateCluster();
    crateClusterA.position.set(6.8, 0.14, 1.8);
    crateClusterA.rotation.y = -0.35;
    this.scene.add(crateClusterA);
    this.cratePlaceholders.push(crateClusterA);
    this.crateDestructibles.push(this.destructibles.register('crate', crateClusterA, 6.8, 0.14, 1.8, -0.35));

    const crateClusterB = createShippingCrateCluster();
    crateClusterB.position.set(-8.2, 0.14, 6.2);
    crateClusterB.rotation.y = 0.42;
    this.scene.add(crateClusterB);
    this.cratePlaceholders.push(crateClusterB);
    this.crateDestructibles.push(this.destructibles.register('crate', crateClusterB, -8.2, 0.14, 6.2, 0.42));

    const barrelSpots: [number, number, number][] = [
      [8.2, 0.14, -3.5], [8.9, 0.14, -2.7], [7.6, 0.14, -2.6],
      [-7.4, 0.14, -8.5], [-8.2, 0.14, -7.8],
      [-13.5, 0.14, -14.2], [-14.2, 0.14, -13.5],
      [9.2, 0.14, 10.5], [8.4, 0.14, 11.2],
    ];
    for (const [bx, by, bz] of barrelSpots) {
      const barrel = createOakBarrel(0.95 + (Math.abs(bx + bz) % 0.16));
      barrel.position.set(bx, by, bz);
      this.scene.add(barrel);
      this.barrelPlaceholders.push(barrel);
      this.barrelDestructibles.push(this.destructibles.register('barrel', barrel, bx, by, bz, 0));
    }

    const bistroSpots: [number, number, number, number][] = [
      [8.2, 0.14, 4.8, 0.25],
      [-8.3, 0.14, 1.8, -0.2],
      [8.2, 0.14, -12.5, 0.1],
    ];
    for (const [tx, ty, tz, rot] of bistroSpots) {
      const bistro = createCafeBistroSet();
      bistro.position.set(tx, ty, tz);
      bistro.rotation.y = rot;
      this.scene.add(bistro);
      this.bistroPlaceholders.push(bistro);
      this.physics.addPropCylinder(tx, tz, 0.65, 1.0);
    }

    const brazierSpots: [number, number, number][] = [
      [-6.8, 0.14, 3.2],
      [6.8, 0.14, -7.5],
      [-13.8, 0.14, -9.8],
      [7.4, 0.14, 18.0],
    ];
    for (const [fx, fy, fz] of brazierSpots) {
      const br = createBurningBrazier();
      br.group.position.set(fx, fy, fz);
      this.scene.add(br.group);
      this.brazierPlaceholders.push(br.group);
      this.physics.addPropCylinder(fx, fz, 0.44, 1.0);
      this.fireRefs.push(...br.flames);
      this.flickerLights.push(br.flicker);
    }

    // Warm ochre, terracotta, brownstone & weathered limestone buildings with 3D arched colonnades
    const brickPalette = ['#744732', '#6b533e', '#5c372a', '#4c4844', '#7d563c', '#4d3e38'];
    const archStonePalette = [0x826a52, 0x6e5b47, 0x7b634b, 0x615549];
    const awningColors = [0x7d231f, 0x264a35, 0x5c3e1e, 0x2c3645];
    const bladeSigns: { text: string; color: string; border: string }[] = [
      { text: 'DINER', color: '#ffb84d', border: '#ffd584' },
      { text: 'BAR', color: '#ff6b4a', border: '#ff9d82' },
      { text: 'HOTEL', color: '#ffd166', border: '#f4a261' },
      { text: 'JAZZ', color: '#fb7185', border: '#fda4af' },
      { text: 'PAWN', color: '#e9c46a', border: '#f4a261' },
      { text: 'CLUB', color: '#ffa94d', border: '#ffd8a8' },
    ];
    HELLS_KITCHEN_FOOTPRINT.buildings.forEach((b, i) => {
      const floors = Math.max(3, Math.min(10, Math.round(b.h / 3.2)));
      const bays = Math.max(3, Math.min(7, Math.round(b.w / 3.2)));
      const tex = createBuildingFacadePbr(brickPalette[i % brickPalette.length], floors, bays, i + 17, maxAniso);
      const wallMat = new THREE.MeshStandardMaterial({
        map: tex.map,
        normalMap: tex.normalMap,
        normalScale: new THREE.Vector2(1.25, 1.25),
        roughnessMap: tex.roughnessMap,
        emissive: new THREE.Color(0xffbd63),
        emissiveMap: tex.emissiveMap,
        emissiveIntensity: 0.72,
        roughness: 0.92,
        metalness: 0.08,
        envMapIntensity: 1.15,
      });
      this.buildingMats.push(wallMat);
      const roofMat = new THREE.MeshStandardMaterial({ color: 0x241d17, roughness: 0.88, metalness: 0.08 });

      const procedural = new THREE.Group();
      const body = new THREE.Mesh(new THREE.BoxGeometry(b.w, b.h, b.d), [wallMat, wallMat, roofMat, roofMat, wallMat, wallMat]);
      body.position.y = b.h * 0.5;
      body.castShadow = true;
      body.receiveShadow = true;
      procedural.add(body);

      const cornice = new THREE.Mesh(new THREE.BoxGeometry(b.w + 0.65, 0.55, b.d + 0.65), roofMat);
      cornice.position.y = b.h + 0.1;
      procedural.add(cornice);

      // Meshlet detail subgroup (culled seamlessly by HLOD distance/frustum streaming)
      const detailGroup = new THREE.Group();
      const roofDetails = createRooftopDetails(b.w, b.d, i + 5);
      roofDetails.position.y = b.h + 0.12;
      detailGroup.add(roofDetails);

      // 3D Roman arched stone colonnades, climbing ivy, hanging wrought-iron lanterns, fire escapes & awnings
      if (i < 8) {
        const arcade = createArchedArcadeFacade(b.w * 0.92, archStonePalette[i % archStonePalette.length]);
        arcade.position.set(0, 0.12, b.d * 0.5 - 0.12);
        detailGroup.add(arcade);

        // Warm hanging carriage lanterns flanking the arched storefront
        for (const side of [-1, 1]) {
          const lantern = createHangingLantern(i < 3 && side === 1);
          lantern.group.position.set(side * (b.w * 0.34), 3.3, b.d * 0.5 + 0.78);
          detailGroup.add(lantern.group);
          this.lampBulbMats.push(lantern.bulbMat);
          if (lantern.light) {
            this.flickerLights.push({ light: lantern.light, baseIntensity: 16, phase: i * 1.7 + side });
          }
        }

        const fe = createFireEscape(Math.min(5.2, b.w * 0.38), b.h);
        fe.position.set(0, 0, b.d * 0.5 + 0.3);
        detailGroup.add(fe);

        const awning = new THREE.Mesh(
          new THREE.BoxGeometry(b.w * 0.64, 0.24, 1.85),
          new THREE.MeshStandardMaterial({ color: awningColors[i % awningColors.length], roughness: 0.76 })
        );
        awning.position.set(0, 4.65, b.d * 0.5 + 0.85);
        awning.rotation.x = 0.22;
        detailGroup.add(awning);

        const stoop = createStorefrontStoop(b.w);
        stoop.position.set(b.w * 0.24, 0.14, b.d * 0.5 + 0.85);
        detailGroup.add(stoop);

        const signSpec = bladeSigns[i % bladeSigns.length];
        const blade = createNeonBladeSign(signSpec.text, signSpec.color, signSpec.border);
        const sideDir = b.x < 0 ? 1 : -1;
        blade.position.set(sideDir * (b.w * 0.5), 6.8, b.d * 0.28);
        blade.rotation.y = sideDir > 0 ? Math.PI * 0.5 : -Math.PI * 0.5;
        detailGroup.add(blade);
      }
      procedural.add(detailGroup);

      if (i === 0) {
        const container = new THREE.Group();
        container.position.set(b.x, 0, b.z);
        container.add(procedural);
        this.scene.add(container);
        this.heroBuilding = { container, procedural };
      } else {
        procedural.position.set(b.x, 0, b.z);
        this.scene.add(procedural);
      }

      this.streaming.registerBuildingBlock({
        id: `bld_${i}`,
        x: b.x,
        z: b.z,
        w: b.w,
        d: b.d,
        h: b.h,
        coreGroup: i === 0 ? this.heroBuilding!.container : procedural,
        detailGroup,
        proxyColor: new THREE.Color(brickPalette[i % brickPalette.length]).getHex(),
        scene: this.scene,
        heroPinned: i === 0,
      });

      const rect = {
        minX: b.x - b.w * 0.5,
        maxX: b.x + b.w * 0.5,
        minZ: b.z - b.d * 0.5,
        maxZ: b.z + b.d * 0.5,
      };
      this.colliders.push(rect);
      this.physics.addBuildingBox(rect, b.h);
    });
    // Seed 2D wetness canopy shelter & crowd broadphase obstacle AABBs
    this.wetnessGrid.seedCanopy(this.colliders);
    this.crowd?.setObstacles(this.colliders, []);

    // Place all 10 premium satirical parody ad campaigns cleanly clear of fire escapes & anchored flush to roofs
    const adPlacements: {
      adIdx: number;
      pos: [number, number, number];
      size: [number, number];
      rotY: number;
      rooftop?: boolean;
    }[] = [
      { adIdx: 0, pos: [-28, 22.8, -39], size: [15, 7.5], rotY: 0, rooftop: true }, // Noka-Kola giant rooftop
      { adIdx: 1, pos: [28, 20.6, -39], size: [14, 7], rotY: 0, rooftop: true }, // Coughman anchored cleanly on roof
      { adIdx: 2, pos: [18.4, 11.2, -5], size: [9.5, 4.75], rotY: -Math.PI * 0.5 }, // Scandal No. 9 Hotel E side
      { adIdx: 3, pos: [-20, 15.0, -5], size: [9.5, 4.75], rotY: Math.PI * 0.5 }, // Hord Motor Co. Walk-up B
      { adIdx: 4, pos: [-28, 25.5, 33], size: [14, 7], rotY: Math.PI, rooftop: true }, // Grimez 57 Warehouse C
      { adIdx: 5, pos: [-12, 13.8, -28.0], size: [7.5, 3.75], rotY: 0 }, // Jitterbucks elevated clear of fire escape
      { adIdx: 6, pos: [28, 12.2, 34.4], size: [11, 5.5], rotY: Math.PI }, // McGreasy Shop row F
      { adIdx: 7, pos: [-7.6, 2.35, -4], size: [4.0, 2.0], rotY: Math.PI * 0.5 }, // Yikes avenue kiosk
      { adIdx: 8, pos: [28, 24.4, 1.5], size: [13, 6.5], rotY: -Math.PI * 0.5, rooftop: true }, // FauxLex Hotel E crown
      { adIdx: 9, pos: [7.6, 2.35, 15], size: [4.0, 2.0], rotY: -Math.PI * 0.5 }, // Brick-O-Matic street lightbox
    ];

    const frameMat = new THREE.MeshStandardMaterial({ color: 0x181a1e, roughness: 0.45, metalness: 0.8 });
    for (const pl of adPlacements) {
      const spec = PARODY_ADS[pl.adIdx];
      const tex = createParodyAdTexture(spec, maxAniso);
      const adMat = new THREE.MeshStandardMaterial({
        map: tex.map,
        emissive: new THREE.Color(0xffffff),
        emissiveMap: tex.emissiveMap,
        emissiveIntensity: 0.85,
        roughness: 0.28,
        metalness: 0.08,
      });
      this.adMats.push(adMat);

      const adGroup = new THREE.Group();
      const board = new THREE.Mesh(new THREE.BoxGeometry(pl.size[0] + 0.45, pl.size[1] + 0.45, 0.35), frameMat);
      adGroup.add(board);
      const face = new THREE.Mesh(new THREE.PlaneGeometry(pl.size[0], pl.size[1]), adMat);
      face.position.z = 0.2;
      adGroup.add(face);

      // Steel catwalk bar + gooseneck floodlights on billboards
      adGroup.add(createBillboardTruss(pl.size[0], pl.size[1]));

      if (pl.rooftop) {
        const legGeo = new THREE.BoxGeometry(0.35, 3.8, 0.35);
        for (const lx of [-pl.size[0] * 0.36, pl.size[0] * 0.36]) {
          const leg = new THREE.Mesh(legGeo, frameMat);
          leg.position.set(lx, -pl.size[1] * 0.5 - 1.5, -0.1);
          adGroup.add(leg);
        }
      } else if (pl.pos[1] < 4) {
        const post = new THREE.Mesh(new THREE.BoxGeometry(0.28, 1.8, 0.28), frameMat);
        post.position.set(0, -pl.size[1] * 0.5 - 0.8, 0);
        adGroup.add(post);
      }

      adGroup.position.set(pl.pos[0], pl.pos[1], pl.pos[2]);
      adGroup.rotation.y = pl.rotY;
      this.scene.add(adGroup);
    }

    // Street props (tracked for live GLB hot-swap on hydrant/dumpster/newsstand/crate)
    for (const p of STREET_PROPS) {
      const container = new THREE.Group();
      container.position.set(p.pos[0], p.pos[1], p.pos[2]);
      const prop = createPropModel(p.id, p.size, p.color);
      container.add(prop);
      this.scene.add(container);
      if (p.id !== 'watertower') {
        this.propSlots.push({
          container,
          slot: p.id,
          id: p.id,
          size: p.size,
          color: p.color,
        });
      }
    }

    // Subway kiosk near 9th & W 47th
    const kiosk = new THREE.Group();
    const kRail = new THREE.Mesh(
      new THREE.BoxGeometry(2.6, 0.9, 4.2),
      new THREE.MeshStandardMaterial({ color: 0x16382b, roughness: 0.5, metalness: 0.6 })
    );
    kRail.position.y = 0.45;
    kiosk.add(kRail);
    const globe = new THREE.Mesh(
      new THREE.SphereGeometry(0.28, 12, 10),
      new THREE.MeshStandardMaterial({ color: 0x4ade80, emissive: 0x22c55e, emissiveIntensity: 2.0 })
    );
    globe.position.set(0, 2.35, -1.9);
    const kPole = new THREE.Mesh(new THREE.CylinderGeometry(0.06, 0.08, 1.6, 8), frameMat);
    kPole.position.set(0, 1.5, -1.9);
    kiosk.add(kPole, globe);
    kiosk.position.set(-9.5, 0.14, -18.5);
    this.scene.add(kiosk);

    // Enterable warm wood-paneled Safehouse & Gunsmith Workshop (fireplace, oak workbench, books, gun rack)
    const [sx, , sz] = SAFEHOUSE_SPEC.pos;
    const padMat = new THREE.MeshStandardMaterial({
      color: 0xc9963a,
      emissive: 0xd99b26,
      emissiveIntensity: 0.45,
      roughness: 0.55,
      polygonOffset: true,
      polygonOffsetFactor: -2,
      polygonOffsetUnits: -2,
    });
    const pad = new THREE.Mesh(new THREE.BoxGeometry(SAFEHOUSE_SPEC.size[0], 0.12, SAFEHOUSE_SPEC.size[2]), padMat);
    pad.position.set(sx, 0.06, sz);
    this.scene.add(pad);

    const workshop = createGunsmithWorkshop(maxAniso);
    workshop.group.position.set(sx - 5.2, 0.02, sz - 2.6);
    this.scene.add(workshop.group);
    this.streaming.registerInteriorCell({
      id: 'gunsmith_interior',
      x: sx - 5.2,
      y: 2.0,
      z: sz - 2.6,
      radius: 12.0,
      group: workshop.group,
    });
    this.fireRefs.push(...workshop.flames);
    this.flickerLights.push(...workshop.flickerLights);
    this.salWorldPos.copy(workshop.salPos).add(workshop.group.position);

    // Travel gates
    const gateMat = new THREE.MeshStandardMaterial({
      color: 0xdca722,
      emissive: 0xb37f14,
      emissiveIntensity: 0.8,
      roughness: 0.35,
      metalness: 0.65,
    });
    for (const g of TRAVEL_GATES) {
      const arch = new THREE.Group();
      const l = new THREE.Mesh(new THREE.BoxGeometry(0.5, 3.8, 0.5), gateMat);
      l.position.set(-1.35, 1.9, 0);
      const r = new THREE.Mesh(new THREE.BoxGeometry(0.5, 3.8, 0.5), gateMat);
      r.position.set(1.35, 1.9, 0);
      const t = new THREE.Mesh(new THREE.BoxGeometry(3.3, 0.52, 0.65), gateMat);
      t.position.set(0, 3.8, 0);
      arch.add(l, r, t);
      arch.position.set(g.pos[0], 0, g.pos[2]);
      if (g.pos[0] !== 0) arch.rotation.y = Math.PI * 0.5;
      this.scene.add(arch);
    }
  }

  private spawnStreetLife(): void {
    const avenues = [-55, 0, 55];
    const coatColors = [0x4c4036, 0x5c2f2c, 0x35404d, 0x615644, 0x38383d, 0x6b4730];
    for (let i = 0; i < 12; i++) {
      const ax = avenues[i % 3];
      const side = i % 2 === 0 ? 7.6 : -7.6;
      const z = -54 + ((i * 9.5) % 108);
      const coatColor = coatColors[i % coatColors.length];
      const hasFedora = i % 3 === 0;
      const scale = 0.96 + (i % 3) * 0.03;
      const actor = this.rigs.createActor('pedestrian', i, {
        coatColor,
        hasFedora,
        hatColor: 0x221d1a,
        scale,
      });
      actor.setTransform(ax + side, 0.14, z, i % 2 === 0 ? Math.PI : 0);
      this.scene.add(actor.root);
      this.peds.push({
        actor,
        variantIdx: i,
        coatColor,
        hasFedora,
        scale,
        originX: ax + side,
        originZ: z,
        dir: i % 2 === 0 ? 1 : -1,
        speed: 1.5 + (i % 3) * 0.25,
        hp: 60,
        hitTimer: 0,
        downTimer: 0,
      });
    }

    const carColors = [0x2a333f, 0x5c1f1a, 0x233b2e, 0xd4a428, 0x3b3532, 0x1e222b];
    for (let i = 0; i < 6; i++) {
      const ax = avenues[i % 3];
      const laneOffset = i % 2 === 0 ? 2.6 : -2.6;
      const z = -42 + i * 16;
      const slot: WorldAssetSlot = i === 3 ? 'taxi' : i === 4 ? 'truck' : 'sedan';
      const bodyColor = carColors[i % carColors.length];
      const car = this.buildCarMeshWithOverride(slot, {
        bodyColor,
        isTaxi: i === 3,
        isTruck: i === 4,
      });
      car.group.position.set(ax + laneOffset, 0.06, z);
      car.group.rotation.y = i % 2 === 0 ? 0 : Math.PI;
      this.scene.add(car.group);
      this.traffic.push({
        car,
        slot,
        bodyColor,
        body: this.physics.createKinematicBox(ax + laneOffset, z, 1.92, 4.35),
        x: ax + laneOffset,
        z,
        aveX: ax + laneOffset,
        dir: i % 2 === 0 ? 1 : -1,
        speed: 10,
        maxSpeed: 10.5 + (i % 3) * 1.6,
        pathHalf: 74,
      });
    }
  }

  private spawnJobs(): void {
    // Grounded subtle brass marker rings & tiny low beacon discs (replaces giant floating arcade diamonds!)
    for (const j of JOB_SPECS) {
      const mesh = new THREE.Mesh(
        new THREE.CylinderGeometry(0.18, 0.24, 0.08, 12),
        new THREE.MeshStandardMaterial({
          color: 0xe6b963,
          emissive: 0xc98a2e,
          emissiveIntensity: 0.75,
          roughness: 0.35,
          metalness: 0.7,
        })
      );
      mesh.position.set(j.pos[0], 0.18, j.pos[2]);
      this.scene.add(mesh);

      const ring = new THREE.Mesh(
        new THREE.RingGeometry(0.92, 1.06, 28),
        new THREE.MeshBasicMaterial({ color: 0xe2b45d, side: THREE.DoubleSide, transparent: true, opacity: 0.42 })
      );
      ring.rotation.x = -Math.PI * 0.5;
      ring.position.set(j.pos[0], 0.15, j.pos[2]);
      this.scene.add(ring);

      this.jobs.push({
        id: j.id,
        label: j.label,
        kind: j.kind,
        payout: j.payout,
        x: j.pos[0],
        z: j.pos[2],
        mesh,
        active: false,
        timeLeft: 0,
      });
    }
  }

  private spawnInteractSpots(): void {
    // Subtle grounded brass floor plaques instead of floating colored octahedron diamonds
    const discGeo = new THREE.CylinderGeometry(0.32, 0.36, 0.04, 16);
    const pinGeo = new THREE.CylinderGeometry(0.04, 0.04, 0.12, 8);
    for (const spot of INTERACT_CATALOG) {
      const mat = new THREE.MeshStandardMaterial({
        color: 0xc9a05c,
        emissive: 0x8f6224,
        emissiveIntensity: 0.35,
        roughness: 0.42,
        metalness: 0.75,
      });
      const disc = new THREE.Mesh(discGeo, mat);
      disc.position.set(spot.pos[0], 0.08, spot.pos[2]);
      this.scene.add(disc);

      const diamond = new THREE.Mesh(pinGeo, mat);
      diamond.position.set(spot.pos[0], 0.14, spot.pos[2]);
      this.scene.add(diamond);

      this.spotMeshes.push({ id: spot.id, prompt: spot.prompt, x: spot.pos[0], z: spot.pos[2], diamond });
    }
  }

  private spawnBeatOfficers(): void {
    const spots: { x: number; z: number; dir: number }[] = [
      { x: 7.4, z: -26, dir: 1 },
      { x: -7.4, z: 22, dir: -1 },
      { x: 47.4, z: -8, dir: 1 },
      { x: -47.4, z: 12, dir: -1 },
    ];
    spots.forEach((sp, i) => {
      const actor = this.rigs.createActor('police', i, {
        isPolice: true,
        hasGun: true,
        scale: 1.02,
      });
      actor.setTransform(sp.x, 0.14, sp.z, sp.dir > 0 ? Math.PI : 0);
      this.scene.add(actor.root);
      this.officers.push({
        actor,
        body: this.physics.createActorBody(sp.x, sp.z, 0.46, 78),
        variantIdx: i,
        x: sp.x,
        z: sp.z,
        homeX: sp.x,
        homeZ: sp.z,
        patrolDir: sp.dir,
        yaw: sp.dir > 0 ? Math.PI : 0,
        hp: 110,
        hitTimer: 0,
        downTimer: 0,
        fireCd: 1.2 + i * 0.2,
      });
    });
  }

  private spawnRivalEnforcer(): void {
    if (this.rivals.length >= 4) return;
    const variantIdx = this.rivalCounter++;
    const actor = this.rigs.createActor('rival', variantIdx, {
      coatColor: 0x991f1a,
      hasFedora: true,
      hatColor: 0x1a0d0d,
      hasGun: true,
      scale: 1.04,
    });
    const ang = Math.random() * Math.PI * 2;
    const dist = 14 + Math.random() * 6;
    const rx = this.playerX + Math.cos(ang) * dist;
    const rz = this.playerZ + Math.sin(ang) * dist;
    actor.setTransform(rx, 0.06, rz, 0);
    actor.setWeapon('pistol', true);
    this.scene.add(actor.root);
    this.rivals.push({
      actor,
      body: this.physics.createActorBody(rx, rz, 0.46, 75),
      variantIdx,
      x: rx,
      z: rz,
      life: 32,
      hp: 100,
      staggerTimer: 0,
    });
  }

  private syncCops(): void {
    const want = Math.min(this.sim.wantedLevel, 3);
    while (this.cops.length > want) {
      const c = this.cops.pop()!;
      this.scene.remove(c.car.group);
      this.physics.removeBody(c.body);
    }
    const px = this.inVehicle ? this.vehiclePhys.x : this.playerX;
    const pz = this.inVehicle ? this.vehiclePhys.z : this.playerZ;
    while (this.cops.length < want) {
      const idx = this.cops.length;
      const ang = idx * 2.1;
      const cx = px + Math.cos(ang) * (24 + idx * 8);
      const cz = pz + Math.sin(ang) * (24 + idx * 8);
      const car = this.buildCarMeshWithOverride('police_cruiser', {
        bodyColor: 0x0b1a44,
        isPolice: true,
        withHeadlightCones: true,
      });
      car.group.position.set(cx, 0.06, cz);
      this.scene.add(car.group);
      this.cops.push({
        car,
        body: this.physics.createVehicleBody(cx, cz, 2.0, 4.45, 1520),
        x: cx,
        z: cz,
        yaw: 0,
        hp: 180,
      });
    }
  }

  private resolveCircleAABB(x: number, z: number, radius: number): {
    x: number;
    z: number;
    hit: boolean;
    nx: number;
    nz: number;
  } {
    let rx = Math.max(-96, Math.min(96, x));
    let rz = Math.max(-96, Math.min(96, z));
    let hit = false;
    let nx = 0;
    let nz = 0;
    if (rx !== x) { hit = true; nx = x > rx ? -1 : 1; }
    if (rz !== z) { hit = true; nz = z > rz ? -1 : 1; }
    for (const c of this.colliders) {
      const cx = Math.max(c.minX, Math.min(c.maxX, rx));
      const cz = Math.max(c.minZ, Math.min(c.maxZ, rz));
      const dx = rx - cx;
      const dz = rz - cz;
      const dSq = dx * dx + dz * dz;
      if (dSq < radius * radius) {
        const d = Math.sqrt(dSq);
        hit = true;
        if (d > 0.0001) {
          nx = dx / d;
          nz = dz / d;
          rx = cx + nx * radius;
          rz = cz + nz * radius;
        } else {
          nx = 1;
          nz = 0;
          rx += radius;
        }
      }
    }
    return { x: rx, z: rz, hit, nx, nz };
  }

  selectWeapon(id: WeaponId): void {
    if (this.activeWeaponId === id) return;
    this.activeWeaponId = id;
    this.reloading = false;
    this.reloadTimer = 0;
    this.spreadBloom = 0;
    this.cb.onCombat(this.combatSnapshot());
  }

  startReload(): void {
    const def = WEAPONS[this.activeWeaponId];
    const st = this.ammo[this.activeWeaponId];
    if (this.reloading || st.mag >= def.magSize || st.reserve <= 0) return;
    this.reloading = true;
    this.reloadTimer = def.reloadTime;
    this.audio.playReload();
  }

  private trySnapCover(): void {
    if (this.inVehicle) return;
    if (this.inCover) {
      this.inCover = false;
      this.sim.showToast('Left cover', 0.9);
      return;
    }
    // Check player car side first
    const dCar = Math.hypot(this.playerX - this.vehiclePhys.x, this.playerZ - this.vehiclePhys.z);
    if (dCar < 3.6) {
      this.inCover = true;
      const dx = this.playerX - this.vehiclePhys.x;
      const dz = this.playerZ - this.vehiclePhys.z;
      const l = Math.max(0.01, Math.hypot(dx, dz));
      this.coverNormalX = dx / l;
      this.coverNormalZ = dz / l;
      this.sim.showToast('In cover (car)', 1.1);
      return;
    }
    // Check building walls
    for (const c of this.colliders) {
      const cx = Math.max(c.minX, Math.min(c.maxX, this.playerX));
      const cz = Math.max(c.minZ, Math.min(c.maxZ, this.playerZ));
      const d = Math.hypot(this.playerX - cx, this.playerZ - cz);
      if (d < 2.1) {
        this.inCover = true;
        const l = Math.max(0.01, d);
        this.coverNormalX = (this.playerX - cx) / l;
        this.coverNormalZ = (this.playerZ - cz) / l;
        this.playerX = cx + this.coverNormalX * 0.72;
        this.playerZ = cz + this.coverNormalZ * 0.72;
        this.sim.showToast('In cover', 1.1);
        return;
      }
    }
    this.sim.showToast('Move closer to car or wall for cover', 1.2);
  }

  private fireWeapon(): void {
    const def = WEAPONS[this.activeWeaponId];
    const st = this.ammo[this.activeWeaponId];
    if (this.reloading || this.fireCd > 0) return;
    if (st.mag <= 0) {
      this.startReload();
      return;
    }
    this.audio.unlock();
    st.mag -= 1;
    this.fireCd = 1 / def.fireRate;
    this.audio.playShot(def.id);
    // Ripple gunfire panic wave across nearby behavior-tree pedestrians
    const gx = this.inVehicle ? this.vehiclePhys.x : this.playerX;
    const gz = this.inVehicle ? this.vehiclePhys.z : this.playerZ;
    this.crowd?.alertGunfire(gx, gz, def.id === 'shotgun' ? 42 : 34);

    // Crosshair-accurate ray origin & direction: trace through camera screen center (0, 0)
    // so over-the-shoulder shots hit the exact target under the reticle!
    this.raycaster.setFromCamera(_centerNdc, this.camera);
    const camRay = this.raycaster.ray;
    const targetPtX = camRay.origin.x + camRay.direction.x * def.range;
    const targetPtY = camRay.origin.y + camRay.direction.y * def.range;
    const targetPtZ = camRay.origin.z + camRay.direction.z * def.range;

    // Muzzle position
    const muzzleX = this.inVehicle ? this.vehiclePhys.x : this.playerX;
    const muzzleY = this.inVehicle ? 1.38 : this.inCover && !this.aiming ? 1.24 : 1.5;
    const muzzleZ = this.inVehicle ? this.vehiclePhys.z : this.playerZ;
    _aimOrigin.set(muzzleX, muzzleY, muzzleZ);

    // Direction from muzzle toward exact crosshair point
    _aimDir.set(targetPtX - muzzleX, targetPtY - muzzleY, targetPtZ - muzzleZ).normalize();

    let hitSomething = false;
    for (let p = 0; p < def.pellets; p++) {
      const spread = def.spreadBase + this.spreadBloom;
      const dx = _aimDir.x + (Math.random() - 0.5) * spread * 2;
      const dy = _aimDir.y + (Math.random() - 0.5) * spread * 1.4;
      const dz = _aimDir.z + (Math.random() - 0.5) * spread * 2;
      const rLen = Math.hypot(dx, dy, dz);
      const ndx = dx / rLen;
      const ndy = dy / rLen;
      const ndz = dz / rLen;

      let bestT = def.range;
      let hitTarget: { kind: 'rival' | 'cop' | 'officer' | 'ped' | 'wall'; idx: number } | null = null;

      // Test against rivals (generous center-mass capsule/sphere radius)
      for (let i = 0; i < this.rivals.length; i++) {
        const r = this.rivals[i];
        const t = this.raySphereDist(muzzleX, muzzleY, muzzleZ, ndx, ndy, ndz, r.x, 1.05, r.z, 1.05);
        if (t > 0 && t < bestT) { bestT = t; hitTarget = { kind: 'rival', idx: i }; }
      }
      // Test against on-foot police officers
      for (let i = 0; i < this.officers.length; i++) {
        const o = this.officers[i];
        if (o.downTimer > 0) continue;
        const t = this.raySphereDist(muzzleX, muzzleY, muzzleZ, ndx, ndy, ndz, o.x, 1.05, o.z, 0.98);
        if (t > 0 && t < bestT) { bestT = t; hitTarget = { kind: 'officer', idx: i }; }
      }
      // Test against police cruisers
      for (let i = 0; i < this.cops.length; i++) {
        const c = this.cops[i];
        const t = this.raySphereDist(muzzleX, muzzleY, muzzleZ, ndx, ndy, ndz, c.x, 0.95, c.z, 2.2);
        if (t > 0 && t < bestT) { bestT = t; hitTarget = { kind: 'cop', idx: i }; }
      }
      // Test against peds
      for (let i = 0; i < this.peds.length; i++) {
        const ped = this.peds[i];
        if (ped.downTimer > 0) continue;
        const t = this.raySphereDist(muzzleX, muzzleY, muzzleZ, ndx, ndy, ndz, ped.originX, 1.0, ped.originZ, 0.78);
        if (t > 0 && t < bestT) { bestT = t; hitTarget = { kind: 'ped', idx: i }; }
      }

      _hitPoint.set(muzzleX + ndx * bestT, Math.max(0.1, muzzleY + ndy * bestT), muzzleZ + ndz * bestT);
      this.vfx.spawnTracer(_aimOrigin, _hitPoint);

      // Blast destructible crates/barrels along shot trajectory with wood splinters
      this.destructibles.hitPoint(_hitPoint.x, _hitPoint.z, ndx, ndz, def.damage, def.knockback * 210);

      if (hitTarget) {
        hitSomething = true;
        this.vfx.spawnSparks(_hitPoint.x, _hitPoint.y, _hitPoint.z, hitTarget.kind === 'cop' ? 7 : 5, hitTarget.kind === 'cop' ? 0xffca57 : 0xd92626);
        if (hitTarget.kind === 'rival') {
          const r = this.rivals[hitTarget.idx];
          if (r) {
            r.hp -= def.damage;
            r.staggerTimer = 0.28;
            r.actor.triggerImpulse(ndx, ndz, 1.15);
            this.physics.applyKnockback(r.body, ndx, ndz, def.knockback * 260);
            if (r.hp <= 0) {
              this.physics.removeBody(r.body);
              r.actor.dispose();
              this.rivals.splice(hitTarget.idx, 1);
              this.sim.addCash(125);
              this.sim.earnStreetRespect(4);
              this.sim.showToast('Rival down +$125', 1.8);
            }
          }
        } else if (hitTarget.kind === 'officer') {
          const o = this.officers[hitTarget.idx];
          if (o) {
            o.hp -= def.damage;
            o.hitTimer = 0.28;
            o.actor.triggerImpulse(ndx, ndz, 1.1);
            this.physics.applyKnockback(o.body, ndx, ndz, def.knockback * 220);
            if (o.hp <= 0) {
              o.downTimer = 20;
              this.sim.raiseDistrictHeat(this.sim.currentDistrictId, 14);
              if (this.sim.wantedLevel < 5) this.sim.setWanted(this.sim.wantedLevel + 1);
              this.sim.showToast('Officer down — heat spiked!', 2.0);
            } else if (this.sim.wantedLevel < 1) {
              this.sim.setWanted(1);
            }
          }
        } else if (hitTarget.kind === 'cop') {
          const c = this.cops[hitTarget.idx];
          if (c) {
            c.hp -= def.damage;
            this.physics.applyKnockback(c.body, ndx, ndz, def.knockback * 450);
            if (c.hp <= 0) {
              this.vfx.spawnSmoke(c.x, 1.0, c.z, 6, 0x2c2c2c);
              this.vfx.spawnSparks(c.x, 1.1, c.z, 14, 0xffaa33);
              this.audio.playCrash(0.95);
              this.scene.remove(c.car.group);
              this.physics.removeBody(c.body);
              this.cops.splice(hitTarget.idx, 1);
              this.sim.raiseDistrictHeat(this.sim.currentDistrictId, 12);
              this.sim.showToast('Cruiser disabled!', 2.0);
            }
          }
        } else if (hitTarget.kind === 'ped') {
          const ped = this.peds[hitTarget.idx];
          ped.hp -= def.damage;
          ped.hitTimer = 0.25;
          if (ped.hp <= 0) {
            ped.downTimer = 14;
            this.sim.raiseDistrictHeat(this.sim.currentDistrictId, 8);
            if (this.sim.wantedLevel < 5) this.sim.setWanted(this.sim.wantedLevel + 1);
          }
        }
      } else {
        this.vfx.spawnSmoke(_hitPoint.x, _hitPoint.y, _hitPoint.z, 1, 0x9aa2ab);
      }
    }

    if (hitSomething) this.hitMarkerTimer = 0.14;

    // Shell casing ejection + recoil kick + heat
    const rx = Math.cos(this.camYaw);
    const rz = -Math.sin(this.camYaw);
    this.vfx.spawnCasing(muzzleX + rx * 0.35, muzzleY, muzzleZ + rz * 0.35, rx, rz);
    this.camPitch = Math.min(0.45, this.camPitch + def.recoilPitch * (this.aiming ? 0.65 : 1.0));
    this.camShake = Math.min(0.28, this.camShake + def.recoilPitch * 2.1);
    this.camShakeYaw += (Math.random() - 0.5) * 0.015;
    this.spreadBloom = Math.min(def.spreadMax, this.spreadBloom + def.spreadBloom);

    this.sim.raiseDistrictHeat(this.sim.currentDistrictId, def.heatPerShot);
    if (this.sim.currentHeat() > 48 && this.sim.wantedLevel < 1) {
      this.sim.setWanted(1);
    }
    if (st.mag === 0 && st.reserve > 0) this.startReload();
  }

  private raySphereDist(
    ox: number, oy: number, oz: number,
    dx: number, dy: number, dz: number,
    cx: number, cy: number, cz: number,
    r: number
  ): number {
    const lx = cx - ox;
    const ly = cy - oy;
    const lz = cz - oz;
    const tca = lx * dx + ly * dy + lz * dz;
    if (tca < 0) return -1;
    const d2 = lx * lx + ly * ly + lz * lz - tca * tca;
    if (d2 > r * r) return -1;
    return tca - Math.sqrt(r * r - d2);
  }

  private enterVehicle(): void {
    this.inVehicle = true;
    this.inCover = false;
    this.sim.inVehicle = true;
    this.player.setVisible(false);
    this.physics.setPlayerActive(false, this.vehiclePhys.x, this.vehiclePhys.z);
    this.sim.showToast(`Driving ${VEHICLE_SPECS[this.activeVehicleId].name}`, 1.5);
  }

  private exitVehicle(): void {
    this.inVehicle = false;
    this.sim.inVehicle = false;
    this.sim.vehicleSpeedKmh = 0;
    this.vehiclePhys.vx = 0;
    this.vehiclePhys.vz = 0;
    this.vehiclePhys.angVel = 0;
    const exitX = this.vehiclePhys.x + Math.cos(this.vehiclePhys.yaw) * -2.3;
    const exitZ = this.vehiclePhys.z - Math.sin(this.vehiclePhys.yaw) * -2.3;
    const res = this.resolveCircleAABB(exitX, exitZ, 0.55);
    this.playerX = res.x;
    this.playerZ = res.z;
    this.physics.playerBody.position.set(res.x, 0.9, res.z);
    this.physics.playerBody.velocity.set(0, 0, 0);
    this.physics.setPlayerActive(true, res.x, res.z);
    this.player.setVisible(true);
    this.cb.onTelemetry(null, this.activeVehicleId);
    this.sim.showToast('Left vehicle', 1.1);
  }

  triggerInteract(): void {
    this.audio.unlock();
    if (this.inVehicle) { this.exitVehicle(); return; }
    if (this.activePromptAction) { this.activePromptAction.run(); return; }
    if (Math.hypot(this.playerX - this.vehiclePhys.x, this.playerZ - this.vehiclePhys.z) < 4.5) {
      this.enterVehicle();
    }
  }

  setPaused(paused: boolean): void {
    this.paused = paused;
    if (paused) {
      this.keys.clear();
      this.firing = false;
      this.aiming = false;
    }
  }

  setTouchInput(next: Partial<TouchInputState>): void {
    Object.assign(this.touch, next);
  }

  respawn(): void {
    this.sim.reset();
    if (this.inVehicle) this.exitVehicle();
    this.playerX = 0;
    this.playerZ = 8;
    this.physics.playerBody.position.set(0, 0.9, 8);
    this.physics.playerBody.velocity.set(0, 0, 0);
    this.physics.setPlayerActive(true, 0, 8);
    this.vehiclePhys.x = 3.2;
    this.vehiclePhys.z = 3.5;
    this.vehiclePhys.yaw = -Math.PI * 0.5;
    this.vehiclePhys.health = 100;
    this.physics.playerCarBody.position.set(3.2, 0.72, 3.5);
    this.physics.playerCarBody.velocity.set(0, 0, 0);
    this.inCover = false;
    this.ammo = {
      pistol: { mag: WEAPONS.pistol.magSize, reserve: WEAPONS.pistol.reserveMax },
      shotgun: { mag: WEAPONS.shotgun.magSize, reserve: WEAPONS.shotgun.reserveMax },
      thompson: { mag: WEAPONS.thompson.magSize, reserve: WEAPONS.thompson.reserveMax },
    };
    for (const r of this.rivals) {
      this.physics.removeBody(r.body);
      r.actor.dispose();
    }
    this.rivals = [];
    for (const o of this.officers) {
      o.hp = 110;
      o.downTimer = 0;
      o.hitTimer = 0;
      o.x = o.homeX;
      o.z = o.homeZ;
    }
    this.destructibles.resetAll();
    this.vehicleDeform = 0;
    this.playerCar.chassisGroup.scale.set(1, 1, 1);
    this.playerCar.chassisGroup.position.set(0, 0, 0);
    if (this.playerCar.paintUniforms) {
      this.playerCar.paintUniforms.uDentAmount.value = 0;
    }
    this.syncCops();
  }

  private bindEvents(): void {
    window.addEventListener('resize', this.onResize);
    window.addEventListener('keydown', this.onKeyDown);
    window.addEventListener('keyup', this.onKeyUp);
    const canvas = this.renderer.domElement;
    canvas.addEventListener('pointerdown', this.onPointerDown);
    canvas.addEventListener('contextmenu', this.onContextMenu);
    canvas.addEventListener('webglcontextlost', this.onContextLost);
    window.addEventListener('pointermove', this.onPointerMove);
    window.addEventListener('pointerup', this.onPointerUp);
  }

  private onContextLost = (e: Event): void => {
    e.preventDefault();
    this.cb.onContextLost();
  };

  private onContextMenu = (e: MouseEvent): void => {
    e.preventDefault();
  };

  private onResize = (): void => {
    const w = this.mount.clientWidth || window.innerWidth;
    const h = Math.max(1, this.mount.clientHeight || window.innerHeight);
    this.camera.aspect = w / h;
    this.camera.updateProjectionMatrix();
    this.renderer.setSize(w, h);
    this.composer?.setSize(w, h);
    this.bloomPass?.resolution.set(w, h);
    if (this.gradePass) this.gradePass.uniforms.uResolution.value = [w, h];
  };

  private onKeyDown = (e: KeyboardEvent): void => {
    this.audio.unlock();
    if (['ArrowUp', 'ArrowDown', 'ArrowLeft', 'ArrowRight', 'Space', 'Tab'].includes(e.code)) {
      e.preventDefault();
    }
    if (e.code === 'Escape') { this.cb.onToggleEmpire(); return; }
    if (e.code === 'KeyG' && !e.repeat) { this.cb.onToggleGarage(); return; }
    if (e.code === 'KeyK' && !e.repeat) { this.cb.onToggleCasting(); return; }
    if (e.code === 'Tab' && !e.repeat && !this.paused && !this.castingOpen) {
      this.wheelOpen = true;
      this.cb.onWeaponWheelChange(true);
      return;
    }
    if (e.code === 'F5') { e.preventDefault(); this.sim.save(); return; }
    if (e.code === 'F9') { e.preventDefault(); this.sim.load(); return; }
    if (!this.paused && !this.castingOpen && !this.sim.dead) {
      if (e.code === 'KeyE' && !e.repeat) this.triggerInteract();
      if (e.code === 'KeyC' && !e.repeat) {
        if (this.inVehicle) {
          const mode = this.vehiclePhys.cycleCameraMode();
          this.sim.showToast(`Camera: ${mode.toUpperCase()}`, 1.1);
        } else {
          this.trySnapCover();
        }
      }
      if (e.code === 'KeyR' && !e.repeat) this.startReload();
      if (e.code === 'KeyQ' && !e.repeat) this.aiming = !this.aiming;
      if (e.code === 'KeyF') { this.firing = true; if (!e.repeat) this.fireWeapon(); }
      if (e.code === 'Digit1') this.selectWeapon('pistol');
      if (e.code === 'Digit2') this.selectWeapon('shotgun');
      if (e.code === 'Digit3') this.selectWeapon('thompson');
    }
    this.keys.add(e.code);
  };

  private onKeyUp = (e: KeyboardEvent): void => {
    if (e.code === 'Tab') {
      this.wheelOpen = false;
      this.cb.onWeaponWheelChange(false);
    }
    if (e.code === 'KeyF') this.firing = false;
    this.keys.delete(e.code);
  };

  private onPointerDown = (e: PointerEvent): void => {
    this.audio.unlock();
    if (this.paused || this.castingOpen || this.wheelOpen || this.sim.dead) return;
    if (e.button === 2) {
      this.aiming = true;
    } else if (e.button === 0) {
      this.pointerDownX = e.clientX;
      this.pointerDownY = e.clientY;
      this.lastPointerX = e.clientX;
      this.lastPointerY = e.clientY;
      if (this.aiming) {
        this.firing = true;
        this.fireWeapon();
      } else {
        this.dragging = true;
      }
    }
  };

  private onPointerMove = (e: PointerEvent): void => {
    if (this.paused || this.wheelOpen) return;
    if (this.dragging || this.aiming) {
      const dx = this.dragging ? e.clientX - this.lastPointerX : e.movementX || 0;
      const dy = this.dragging ? e.clientY - this.lastPointerY : e.movementY || 0;
      this.lastPointerX = e.clientX;
      this.lastPointerY = e.clientY;
      const sens = this.aiming ? 0.0038 : 0.0052;
      this.camYaw -= dx * sens;
      this.camPitch = Math.max(-0.55, Math.min(0.4, this.camPitch - dy * sens * 0.85));
    }
  };

  private onPointerUp = (e: PointerEvent): void => {
    if (e.button === 2) this.aiming = false;
    if (e.button === 0) {
      const moved = Math.hypot(e.clientX - this.pointerDownX, e.clientY - this.pointerDownY);
      if (this.dragging && !this.aiming && moved < 7 && !this.paused && !this.castingOpen && !this.wheelOpen && !this.sim.dead) {
        this.fireWeapon();
      }
      this.dragging = false;
      this.firing = false;
    }
  };

  private updateDayNightAndSignals(dt: number): void {
    const ws = this.weather.step(dt);
    this.lastWeather = ws;
    this.sim.weatherLabel = ws.label;
    if (ws.thunderTriggered) {
      this.audio.playThunder(ws.thunderIntensity);
    }

    const h = this.sim.clockHours;
    const elev = Math.sin(((h - 6) / 24) * Math.PI * 2);
    const night = elev < -0.15;
    const az = (h / 24) * Math.PI * 2;
    this.sun.position.set(Math.cos(az) * 65, Math.max(22, elev * 75 + 28), Math.sin(az) * 65);

    const flashBoost = ws.lightningFlash * 2.15;
    if (night) {
      this.sun.color.setRGB(0.75 + ws.lightningFlash * 0.25, 0.78 + ws.lightningFlash * 0.22, 1.0);
      this.sun.intensity = 1.05 * ws.sunScale + flashBoost;
      _skyColor.copy(_skyNight);
      this.hemi.intensity = 0.75 + ws.lightningFlash * 0.55;
      this.fog.density = 0.0068 * ws.fogScale;
    } else if (h < 8.8 || h > 16.0) {
      this.sun.color.setRGB(1.0, 0.78 + ws.lightningFlash * 0.2, 0.52 + ws.lightningFlash * 0.48);
      this.sun.intensity = 2.25 * ws.sunScale + flashBoost;
      _skyColor.copy(_skyDusk);
      this.hemi.intensity = 0.96 - ws.stormFactor * 0.16 + ws.lightningFlash * 0.5;
      this.fog.density = 0.0056 * ws.fogScale;
    } else {
      this.sun.color.setRGB(1.0, 0.93, 0.8 + ws.lightningFlash * 0.2);
      this.sun.intensity = 2.35 * ws.sunScale + flashBoost;
      _skyColor.copy(_skyDay);
      this.hemi.intensity = 1.05 - ws.stormFactor * 0.18 + ws.lightningFlash * 0.48;
      this.fog.density = 0.0048 * ws.fogScale;
    }
    if ((this.scene.background as THREE.Color)?.isColor) {
      (this.scene.background as THREE.Color).lerp(_skyColor, 0.06);
      this.fog.color.copy(this.scene.background as THREE.Color);
    } else {
      this.fog.color.lerp(_skyColor, 0.06);
    }

    // Drive unified volumetric sky, surface wetness/puddles, and rain streak VFX
    const effectiveWetness = this.wetnessOverride ?? ws.wetness;
    this.wetnessUniforms.uWetness.value = effectiveWetness;
    this.vfx.setWeather(ws.rainIntensity, ws.windStrength);
    if (this.volumetricSky) {
      this.volumetricSky.uniforms.uCloudCoverage.value = ws.cloudCoverage;
      this.volumetricSky.uniforms.uStormFactor.value = ws.stormFactor;
      this.volumetricSky.uniforms.uLightning.value = ws.lightningFlash;
    }
    this.soaBatch?.syncLighting(this.sun.position, this.sun.color, this.fog.color, this.fog.density);

    const lampEm = (night ? 2.8 : 1.4) + ws.stormFactor * 0.85;
    for (const m of this.lampBulbMats) m.emissiveIntensity = lampEm;
    const winEm = (night ? 0.65 : 0.25) + ws.stormFactor * 0.22;
    for (const m of this.buildingMats) m.emissiveIntensity = winEm;
    const adEm = (night ? 0.85 : 0.36) + ws.stormFactor * 0.2;
    for (const m of this.adMats) m.emissiveIntensity = adEm;

    // Intersection traffic light cycle (18s)
    this.signalTimer = (this.signalTimer + dt) % 18;
    if (this.signalTimer < 7.5) this.nsSignal = 'green';
    else if (this.signalTimer < 9.5) this.nsSignal = 'yellow';
    else this.nsSignal = 'red';

    const ewGreen = this.signalTimer >= 9.5 && this.signalTimer < 16.0;
    const ewYellow = this.signalTimer >= 16.0;
    for (const g of this.signalGantries) {
      g.nsRed.color.setHex(this.nsSignal === 'red' ? 0xef4444 : 0x2b1111);
      g.nsYellow.color.setHex(this.nsSignal === 'yellow' ? 0xf59e0b : 0x2b230d);
      g.nsGreen.color.setHex(this.nsSignal === 'green' ? 0x10b981 : 0x0b291e);
      g.ewRed.color.setHex(!ewGreen && !ewYellow ? 0xef4444 : 0x2b1111);
      g.ewYellow.color.setHex(ewYellow ? 0xf59e0b : 0x2b230d);
      g.ewGreen.color.setHex(ewGreen ? 0x10b981 : 0x0b291e);
    }
  }

  private updatePlayer(dt: number): void {
    if (this.inVehicle) return;

    let ix = 0;
    let iz = 0;
    const rf = this.activeReplayInput;
    if (rf) {
      if (rf.mask & ReplayInputBits.A) ix -= 1;
      if (rf.mask & ReplayInputBits.D) ix += 1;
      if (rf.mask & ReplayInputBits.W) iz -= 1;
      if (rf.mask & ReplayInputBits.S) iz += 1;
      this.camYaw = rf.camYaw;
      this.camPitch = rf.camPitch;
    } else {
      if (this.keys.has('KeyA') || this.keys.has('ArrowLeft')) ix -= 1;
      if (this.keys.has('KeyD') || this.keys.has('ArrowRight')) ix += 1;
      if (this.keys.has('KeyW') || this.keys.has('ArrowUp')) iz -= 1;
      if (this.keys.has('KeyS') || this.keys.has('ArrowDown')) iz += 1;
      if (Math.abs(this.touch.moveX) > 0.05 || Math.abs(this.touch.moveY) > 0.05) {
        ix = this.touch.moveX;
        iz = this.touch.moveY;
      }
    }

    const len = Math.hypot(ix, iz);
    this.playerMoving = len > 0.001;
    this.playerSprinting = false;
    let moveSpeedRatio = 0;

    if (len > 0.001) {
      ix /= Math.max(1, len);
      iz /= Math.max(1, len);
      const sin = Math.sin(this.camYaw);
      const cos = Math.cos(this.camYaw);
      let wx = ix * cos + iz * sin;
      let wz = -ix * sin + iz * cos;
      if (this.inCover) {
        // Project movement parallel to cover wall
        const dot = wx * this.coverNormalX + wz * this.coverNormalZ;
        if (dot > 0.55) this.inCover = false;
        else { wx -= this.coverNormalX * dot; wz -= this.coverNormalZ * dot; }
      }
      const shiftHeld = rf ? (rf.mask & ReplayInputBits.SHIFT) !== 0 : (this.keys.has('ShiftLeft') || this.keys.has('ShiftRight') || this.touch.sprint);
      const sprint = !this.aiming && !this.inCover && shiftHeld;
      this.playerSprinting = sprint;
      const speed = this.aiming ? 3.2 : this.inCover ? 2.6 : sprint ? 8.2 : 5.0;
      moveSpeedRatio = sprint ? 1.15 : 1.0;
      this.physics.steerBodyVelocity(this.physics.playerBody, wx * speed, wz * speed, 0.35);

      this.stepSoundAccum += dt * (sprint ? 2.8 : 1.9);
      if (this.stepSoundAccum >= 1) {
        this.stepSoundAccum = 0;
        this.audio.playFootstep();
      }

      if (!this.aiming) {
        const targetYaw = Math.atan2(-wx, -wz);
        let diff = targetYaw - this.playerYaw;
        while (diff > Math.PI) diff -= Math.PI * 2;
        while (diff < -Math.PI) diff += Math.PI * 2;
        this.playerYaw += diff * (1 - Math.exp(-12 * dt));
      }
    } else {
      this.physics.steerBodyVelocity(this.physics.playerBody, 0, 0, 0.4);
    }
    this.playerX = this.physics.playerBody.position.x;
    this.playerZ = this.physics.playerBody.position.z;

    if (this.aiming) {
      this.playerYaw = this.camYaw;
    }

    const animState: AnimState = this.previewStates.player
      ? this.previewStates.player
      : this.inCover && !this.aiming
      ? 'crouch'
      : this.aiming
      ? 'aim'
      : this.playerMoving
      ? this.playerSprinting
        ? 'run'
        : 'walk'
      : 'idle';

    this.player.setWeapon(this.activeWeaponId, this.aiming || animState === 'aim');
    this.player.setTransform(this.playerX, 0.06, this.playerZ, this.playerYaw);
    this.player.update(animState, moveSpeedRatio || (animState === 'run' ? 1.1 : 1.0), dt, this.camPitch);
  }

  private updateVehiclePhysics(dt: number): void {
    if (this.crashCd > 0) this.crashCd -= dt;
    if (this.backfireTimer > 0) this.backfireTimer -= dt;
    if (this.nearMissCd > 0) this.nearMissCd -= dt;
    if (!this.inVehicle) {
      if (this.playerCar.exhaustFlames) {
        for (const f of this.playerCar.exhaustFlames) f.visible = false;
      }
      if (this.playerCar.exhaustGlow) this.playerCar.exhaustGlow.intensity = 0;
      return;
    }

    let throttle = 0;
    let steer = 0;
    const rf = this.activeReplayInput;
    if (rf) {
      if (rf.mask & ReplayInputBits.W) throttle += 1;
      if (rf.mask & ReplayInputBits.S) throttle -= 1;
      if (rf.mask & ReplayInputBits.A) steer += 1;
      if (rf.mask & ReplayInputBits.D) steer -= 1;
    } else {
      if (this.keys.has('KeyW') || this.keys.has('ArrowUp')) throttle += 1;
      if (this.keys.has('KeyS') || this.keys.has('ArrowDown')) throttle -= 1;
      if (this.keys.has('KeyA') || this.keys.has('ArrowLeft')) steer += 1;
      if (this.keys.has('KeyD') || this.keys.has('ArrowRight')) steer -= 1;
      if (Math.abs(this.touch.moveY) > 0.05) throttle = -this.touch.moveY;
      if (Math.abs(this.touch.moveX) > 0.05) steer = -this.touch.moveX;
    }
    const handbrake = !rf && this.keys.has('Space');
    const nitroInput = rf
      ? (rf.mask & ReplayInputBits.SHIFT) !== 0
      : (this.keys.has('ShiftLeft') || this.keys.has('ShiftRight') || this.touch.sprint);

    // Deterministic 60 Hz fixed-step physics accumulator
    const fixedStep = 1 / 60;
    this.physAccum = Math.min(0.1, this.physAccum + dt);
    let maxImpact = 0;
    let skid = false;
    let shiftedUp = false;
    let backfire = false;
    let boosting = false;
    let bankedDrift = 0;
    let wetSpray = 0;
    // Sample exact 32x32 wetnessGrid cell beneath vehicle contact patch
    const cellWet = this.wetnessGrid.sampleAt(this.vehiclePhys.x, this.vehiclePhys.z);
    const liveWetness =
      this.wetnessOverride ?? Math.min(1, Math.max(this.lastWeather.wetness * 0.4, cellWet.wetness + cellWet.puddle * 0.25));
    while (this.physAccum >= fixedStep) {
      this.physAccum -= fixedStep;
      const out = this.vehiclePhys.step(
        fixedStep,
        throttle,
        steer,
        handbrake,
        nitroInput,
        liveWetness,
        (cx, cz, r) => this.resolveCircleAABB(cx, cz, r)
      );
      if (out.impactSpeed > maxImpact) maxImpact = out.impactSpeed;
      if (out.skidRearLeft || out.skidRearRight) skid = true;
      if (out.shiftedUp) shiftedUp = true;
      if (out.backfirePop) backfire = true;
      if (out.boosting) boosting = true;
      if (out.driftScoreBanked > 0) bankedDrift += out.driftScoreBanked;
      if (out.wetSpray > wetSpray) wetSpray = out.wetSpray;
    }

    if (shiftedUp || backfire) {
      this.audio.playShiftPop(shiftedUp ? 0.8 : 0.55);
      this.backfireTimer = shiftedUp ? 0.14 : 0.12;
      if (shiftedUp) this.camShake = Math.min(0.12, this.camShake + 0.032);
    }

    if (bankedDrift > 0) {
      const bonusRespect = Math.min(18, Math.max(1, Math.round(bankedDrift / 80)));
      this.sim.earnStreetRespect(bonusRespect);
      this.sim.showToast(`Drift +${bankedDrift}`, 1.3);
    }

    // Near-miss NOS refill against civilian traffic at high speed
    const spdMps = Math.hypot(this.vehiclePhys.vx, this.vehiclePhys.vz);
    if (this.nearMissCd <= 0 && spdMps > 18) {
      for (const t of this.traffic) {
        const d = Math.hypot(this.vehiclePhys.x - t.x, this.vehiclePhys.z - t.z);
        if (d > 2.35 && d < 4.55) {
          this.nearMissCd = 1.65;
          this.vehiclePhys.addNitro(16);
          this.sim.showToast('Near Miss +NOS', 0.95);
          this.camShake = Math.min(0.18, this.camShake + 0.035);
          break;
        }
      }
    }

    if (boosting) {
      this.camShake = Math.min(0.1, Math.max(this.camShake, 0.022));
    }

    if (maxImpact > 5 && this.crashCd <= 0) {
      this.crashCd = 0.65;
      this.audio.playCrash(Math.min(1, maxImpact / 20));
      this.vfx.spawnSparks(this.vehiclePhys.x, 0.7, this.vehiclePhys.z, 10);
      this.camShake = Math.min(0.32, this.camShake + maxImpact * 0.014);
      // Procedural chassis crash deformation + localized vertex-shader impact denting
      this.vehicleDeform = Math.min(1.0, this.vehicleDeform + Math.min(0.28, maxImpact * 0.018));
      const d = this.vehicleDeform;
      this.playerCar.chassisGroup.scale.set(1 + d * 0.045, 1 - d * 0.035, 1 - d * 0.09);
      this.playerCar.chassisGroup.position.set(0, -d * 0.04, d * 0.08);
      if (this.playerCar.paintUniforms) {
        const halfL = VEHICLE_SPECS[this.activeVehicleId].length * 0.5;
        const fwdDot = -Math.sin(this.vehiclePhys.yaw) * this.vehiclePhys.vx - Math.cos(this.vehiclePhys.yaw) * this.vehiclePhys.vz;
        const frontHit = fwdDot >= 0;
        this.playerCar.paintUniforms.uDentAmount.value = d;
        this.playerCar.paintUniforms.uImpactLocalPos.value.set(
          (Math.random() - 0.5) * 0.7,
          0.56,
          frontHit ? -halfL * 0.88 : halfL * 0.88
        );
        this.playerCar.paintUniforms.uImpactDir.value.set(0, 0.14, frontHit ? 1 : -1).normalize();
      }
      this.sim.vehicleHealth = this.vehiclePhys.health;
      this.sim.raiseDistrictHeat(this.sim.currentDistrictId, 3);
      if (maxImpact > 11) {
        this.sim.showToast('Crashed', 1.4);
        if (this.sim.wantedLevel < 5) this.sim.setWanted(this.sim.wantedLevel + 1);
      }
    }
    // Engine damage steam puff when heavily crumpled
    if (this.vehiclePhys.health < 45 && Math.random() < dt * 4.5) {
      this.vfx.spawnSmoke(
        this.vehiclePhys.x - Math.sin(this.vehiclePhys.yaw) * 1.4,
        1.15,
        this.vehiclePhys.z - Math.cos(this.vehiclePhys.yaw) * 1.4,
        1,
        0xd8dde3
      );
    }

    const rx = Math.cos(this.vehiclePhys.yaw) * 0.85;
    const rz = -Math.sin(this.vehiclePhys.yaw) * 0.85;
    const bx = Math.sin(this.vehiclePhys.yaw) * 1.3;
    const bz = Math.cos(this.vehiclePhys.yaw) * 1.3;

    // Skidmarks & thicker billowy drift smoke
    if (skid) {
      this.skidAccum += dt;
      if (this.skidAccum > 0.032) {
        this.skidAccum = 0;
        this.vfx.addSkidmark(this.vehiclePhys.x + rx + bx, this.vehiclePhys.z + rz + bz, this.vehiclePhys.yaw);
        this.vfx.addSkidmark(this.vehiclePhys.x - rx + bx, this.vehiclePhys.z - rz + bz, this.vehiclePhys.yaw);
        const smokeCount = this.vehiclePhys.drifting ? 2 : 1;
        this.vfx.spawnSmoke(this.vehiclePhys.x + rx + bx, 0.22, this.vehiclePhys.z + rz + bz, smokeCount, 0xd8dde6);
        this.vfx.spawnSmoke(this.vehiclePhys.x - rx + bx, 0.22, this.vehiclePhys.z - rz + bz, smokeCount, 0xd8dde6);
      }
    }

    // Wet-road tire mist spray
    if (wetSpray > 0.25) {
      this.sprayAccum += dt;
      if (this.sprayAccum > 0.055) {
        this.sprayAccum = 0;
        this.vfx.spawnSmoke(this.vehiclePhys.x + rx + bx, 0.28, this.vehiclePhys.z + rz + bz, 1, 0xc8d8ea);
        this.vfx.spawnSmoke(this.vehiclePhys.x - rx + bx, 0.28, this.vehiclePhys.z - rz + bz, 1, 0xc8d8ea);
      }
    }

    this.physics.steerBodyVelocity(this.physics.playerCarBody, this.vehiclePhys.vx, this.vehiclePhys.vz, 0.65);
    this.vehiclePhys.x = this.physics.playerCarBody.position.x;
    this.vehiclePhys.z = this.physics.playerCarBody.position.z;
    this.playerX = this.vehiclePhys.x;
    this.playerZ = this.vehiclePhys.z;
    this.sim.vehicleSpeedKmh = Math.round(Math.hypot(this.vehiclePhys.vx, this.vehiclePhys.vz) * 3.6);

    // Sync mesh + dynamic suspension pitch/roll/heave + front steering pivots + lights + exhaust flames
    this.playerCar.group.position.set(this.vehiclePhys.x, 0.06, this.vehiclePhys.z);
    this.playerCar.group.rotation.y = this.vehiclePhys.yaw;
    this.playerCar.chassisGroup.position.y = -this.vehicleDeform * 0.04 + this.vehiclePhys.heave;
    this.playerCar.chassisGroup.rotation.x = this.vehiclePhys.pitch;
    this.playerCar.chassisGroup.rotation.z = this.vehiclePhys.roll;
    for (const w of this.playerCar.wheels) w.rotation.x = -this.vehiclePhys.wheelSpin;
    for (const p of this.playerCar.frontWheelPivots) p.rotation.y = this.vehiclePhys.steerAngle;
    this.playerCar.brakeLightMat.emissiveIntensity = this.vehiclePhys.braking ? 3.8 : 1.0;
    if (this.playerCar.reverseLightMat) {
      this.playerCar.reverseLightMat.emissiveIntensity = this.vehiclePhys.reversing ? 2.6 : 0;
    }

    // Exhaust flames & dynamic point light (cyan jet on NOS, warm amber pop on shift/backfire)
    const showFlames = boosting || this.backfireTimer > 0;
    if (this.playerCar.exhaustFlames) {
      const flick = 0.8 + Math.random() * 0.55;
      const flameHex = boosting ? 0x38bdf8 : 0xff9d2e;
      for (const f of this.playerCar.exhaustFlames) {
        f.visible = showFlames;
        if (showFlames) {
          const mat = f.material as THREE.MeshBasicMaterial;
          mat.color.setHex(flameHex);
          mat.opacity = boosting ? 0.92 : 0.78;
          const len = boosting ? 1.55 * flick : 0.9 * flick;
          const wid = boosting ? 0.95 : 0.85;
          f.scale.set(wid, len, wid);
        }
      }
    }
    if (this.playerCar.exhaustGlow) {
      if (showFlames) {
        this.playerCar.exhaustGlow.color.setHex(boosting ? 0x38bdf8 : 0xff9d2e);
        this.playerCar.exhaustGlow.intensity = boosting ? 4.2 + Math.random() * 1.4 : 2.6;
      } else {
        this.playerCar.exhaustGlow.intensity = 0;
      }
    }
  }

  private updateCombat(dt: number): void {
    if (this.fireCd > 0) this.fireCd -= dt;
    if (this.hitMarkerTimer > 0) this.hitMarkerTimer -= dt;
    if (this.spreadBloom > 0) this.spreadBloom = Math.max(0, this.spreadBloom - dt * 0.14);

    if (this.reloading) {
      const def = WEAPONS[this.activeWeaponId];
      this.reloadTimer -= dt;
      if (this.reloadTimer <= 0) {
        this.reloading = false;
        const st = this.ammo[this.activeWeaponId];
        const needed = Math.min(def.magSize - st.mag, st.reserve);
        st.mag += needed;
        st.reserve -= needed;
      }
    }

    const def = WEAPONS[this.activeWeaponId];
    if (this.firing && def.auto && !this.reloading && this.fireCd <= 0 && !this.wheelOpen) {
      this.fireWeapon();
    }
  }

  private updateActors(dt: number): void {
    // Pedestrians
    for (const p of this.peds) {
      if (p.downTimer > 0) {
        p.downTimer -= dt;
        p.actor.update('down', 0, dt);
        if (p.downTimer <= 0) p.hp = 60;
        continue;
      }
      if (p.hitTimer > 0) {
        p.hitTimer -= dt;
        p.actor.update('hit', 0, dt);
        continue;
      }
      p.originZ += p.dir * p.speed * dt;
      if (Math.abs(p.originZ) > 58) p.dir *= -1;
      const pState: AnimState = this.previewStates.pedestrian ?? 'walk';
      p.actor.setTransform(p.originX, 0.14, p.originZ, p.dir > 0 ? Math.PI : 0);
      p.actor.update(pState, p.speed / 1.6, dt);
    }

    // On-foot Police Officers (beat patrols & wanted responders)
    const px = this.inVehicle ? this.vehiclePhys.x : this.playerX;
    const pz = this.inVehicle ? this.vehiclePhys.z : this.playerZ;
    for (const o of this.officers) {
      if (o.downTimer > 0) {
        o.downTimer -= dt;
        o.actor.setWeapon('pistol', false);
        o.actor.update('down', 0, dt);
        if (o.downTimer <= 0) {
          o.hp = 110;
          o.x = o.homeX;
          o.z = o.homeZ;
        }
        continue;
      }
      if (o.hitTimer > 0) {
        o.hitTimer -= dt;
        o.actor.update('hit', 0, dt);
        continue;
      }

      const dxP = px - o.x;
      const dzP = pz - o.z;
      const distP = Math.hypot(dxP, dzP);
      let state: AnimState = this.previewStates.police ?? 'walk';
      let speedRatio = 1;

      if (this.sim.wantedLevel >= 1 && distP < 28 && !this.castingOpen) {
        o.yaw = Math.atan2(-dxP, -dzP);
        o.actor.setWeapon('pistol', true);
        if (distP > 9.5) {
          this.physics.steerBodyVelocity(o.body, (dxP / distP) * 3.8, (dzP / distP) * 3.8, 0.2);
          state = 'run';
          speedRatio = 1.05;
        } else {
          this.physics.steerBodyVelocity(o.body, 0, 0, 0.3);
          state = 'aim';
        }
        o.fireCd -= dt;
        if (o.fireCd <= 0 && distP < 24) {
          o.fireCd = 1.7 + Math.random() * 0.8;
          _aimOrigin.set(o.x, 1.4, o.z);
          _hitPoint.set(px + (Math.random() - 0.5) * 1.4, 1.2, pz + (Math.random() - 0.5) * 1.4);
          this.vfx.spawnTracer(_aimOrigin, _hitPoint);
          if (Math.random() < (this.inCover ? 0.2 : 0.45)) {
            this.sim.damage(this.inCover ? 1 : 4);
          }
        }
      } else {
        o.actor.setWeapon('pistol', state === 'aim');
        this.physics.steerBodyVelocity(o.body, 0, o.patrolDir * 1.65, 0.22);
        if (Math.abs(o.body.position.z - o.homeZ) > 18) o.patrolDir *= -1;
        o.yaw = o.patrolDir > 0 ? Math.PI : 0;
      }
      o.x = o.body.position.x;
      o.z = o.body.position.z;

      o.actor.setTransform(o.x, 0.14, o.z, o.yaw);
      o.actor.update(state, speedRatio, dt);
    }

    // Intersection-aware Traffic AI (stops for red/yellow lights & player/obstacles)
    const stopLinesZ = [-67.5, -22.5, 22.5, 67.5];
    for (const t of this.traffic) {
      let shouldStop = false;
      const moveSign = -t.dir; // dir=+1 moves toward -Z
      // Red/yellow stop line check
      if (this.nsSignal !== 'green') {
        for (const sz of stopLinesZ) {
          const distToLine = (sz - t.z) * moveSign;
          if (distToLine > 7.5 && distToLine < 13.5) {
            shouldStop = true;
            break;
          }
        }
      }
      // Check player or player car ahead in lane
      const dxP = this.playerX - t.x;
      const dzP = (this.playerZ - t.z) * moveSign;
      if (Math.abs(dxP) < 3.0 && dzP > 1.5 && dzP < 10.5) shouldStop = true;

      // Check other traffic ahead
      for (const other of this.traffic) {
        if (other === t || other.dir !== t.dir || Math.abs(other.aveX - t.aveX) > 2) continue;
        const gap = (other.z - t.z) * moveSign;
        if (gap > 0 && gap < 9.5) { shouldStop = true; break; }
      }

      const targetSpd = shouldStop ? 0 : t.maxSpeed;
      t.speed = THREE.MathUtils.damp(t.speed, targetSpd, shouldStop ? 7.5 : 3.2, dt);
      t.z += moveSign * t.speed * dt;
      if (Math.abs(t.z) > t.pathHalf) {
        t.z = Math.sign(t.z) * t.pathHalf;
        t.dir *= -1;
      }
      t.body.position.set(t.x, 0.72, t.z);
      t.car.group.position.set(t.x, 0.06, t.z);
      t.car.group.rotation.y = t.dir > 0 ? 0 : Math.PI;
      t.car.brakeLightMat.emissiveIntensity = shouldStop || t.speed < 2 ? 3.5 : 0.9;
      for (const w of t.car.wheels) w.rotation.x -= t.speed * dt * 1.8;
    }

    // Police pursuit cruisers driven via real cannon-es rigid bodies with standoff distance (NEVER attach to player!)
    this.syncCops();
    const blink = (this.clockElapsed % 0.52) < 0.26;
    let closestCopDist = 999;
    if (this.copDamageCd > 0) this.copDamageCd -= dt;
    for (let i = 0; i < this.cops.length; i++) {
      const c = this.cops[i];
      if (c.car.lightBarRed && c.car.lightBarBlue && c.car.lightBarGlow) {
        (c.car.lightBarRed.material as THREE.MeshStandardMaterial).emissiveIntensity = blink ? 3.8 : 0.25;
        (c.car.lightBarBlue.material as THREE.MeshStandardMaterial).emissiveIntensity = blink ? 0.25 : 3.8;
        c.car.lightBarGlow.color.setHex(blink ? 0xff2222 : 0x2266ff);
      }
      const dx = px - c.body.position.x;
      const dz = pz - c.body.position.z;
      const dist = Math.hypot(dx, dz);
      if (dist < closestCopDist) closestCopDist = dist;
      const standoff = this.inVehicle ? 8.2 : 7.0;
      if (dist > standoff) {
        const speed = 11.5 + this.sim.wantedLevel * 1.8 + i * 0.4;
        this.physics.steerBodyVelocity(c.body, (dx / dist) * speed, (dz / dist) * speed, 0.14);
        c.yaw = Math.atan2(-dx, -dz);
      } else {
        // Hold perimeter & brake instead of driving on top of the player!
        this.physics.steerBodyVelocity(c.body, 0, 0, 0.22);
        c.yaw = Math.atan2(-dx, -dz);
      }
      c.x = c.body.position.x;
      c.z = c.body.position.z;
      c.car.group.position.set(c.x, 0.06, c.z);
      c.car.group.rotation.y = c.yaw;
      if (dist < standoff + 2.0 && this.copDamageCd <= 0) {
        this.copDamageCd = 1.15;
        this.sim.damage(this.inCover ? 1 : 4);
        this.sim.raiseDistrictHeat(this.sim.currentDistrictId, 2);
      } else if (dist > 60 && this.sim.wantedLevel > 0 && Math.random() < dt * 0.12) {
        this.sim.setWanted(this.sim.wantedLevel - 1);
      }
    }

    // Rival enforcers driven via real cannon-es rigid bodies with solid separation & standoff
    if (this.rivalDamageCd > 0) this.rivalDamageCd -= dt;
    for (let i = this.rivals.length - 1; i >= 0; i--) {
      const r = this.rivals[i];
      r.life -= dt;
      if (r.life <= 0) {
        this.physics.removeBody(r.body);
        r.actor.dispose();
        this.rivals.splice(i, 1);
        continue;
      }
      if (r.staggerTimer > 0) {
        r.staggerTimer -= dt;
        r.x = r.body.position.x;
        r.z = r.body.position.z;
        r.actor.setTransform(r.x, 0.06, r.z, Math.atan2(-(px - r.x), -(pz - r.z)));
        r.actor.update('hit', 0, dt);
        continue;
      }
      const dx = px - r.body.position.x;
      const dz = pz - r.body.position.z;
      const dist = Math.hypot(dx, dz);
      const rState: AnimState = this.previewStates.rival ?? (dist < 6.5 ? 'aim' : 'run');
      if (dist > 4.2) {
        this.physics.steerBodyVelocity(r.body, (dx / dist) * 4.8, (dz / dist) * 4.8, 0.18);
      } else {
        this.physics.steerBodyVelocity(r.body, 0, 0, 0.28);
      }
      r.x = r.body.position.x;
      r.z = r.body.position.z;
      r.actor.setTransform(r.x, 0.06, r.z, Math.atan2(-dx, -dz));
      r.actor.update(rState, 1.0, dt);
      if (dist < 6.8 && this.rivalDamageCd <= 0) {
        this.rivalDamageCd = 1.25;
        this.sim.damage(this.inCover ? 1 : 3);
        _aimOrigin.set(r.x, 1.4, r.z);
        _hitPoint.set(px + (Math.random() - 0.5) * 1.1, 1.2, pz + (Math.random() - 0.5) * 1.1);
        this.vfx.spawnTracer(_aimOrigin, _hitPoint);
        this.sim.showToast('Rival fire — take cover [C]', 1.2);
      }
    }

    // Step real cannon-es physics world AFTER steering velocities
    this.physics.step(dt);
    // Sync traffic & car positions post-step
    if (!this.inVehicle) {
      this.playerX = this.physics.playerBody.position.x;
      this.playerZ = this.physics.playerBody.position.z;
    } else {
      this.vehiclePhys.x = this.physics.playerCarBody.position.x;
      this.vehiclePhys.z = this.physics.playerCarBody.position.z;
      this.playerX = this.vehiclePhys.x;
      this.playerZ = this.vehiclePhys.z;
    }

    // Tick destructible rigid-body barrels & crates (vehicle ram impulses + shatter debris)
    const destOut = this.destructibles.update(
      dt,
      this.vehiclePhys.x,
      this.vehiclePhys.z,
      this.vehiclePhys.vx,
      this.vehiclePhys.vz,
      this.inVehicle
    );
    if (destOut.shattered > 0) this.audio.playCrash(0.55);

    // Update 3D spatial acoustics (interior reverb, building occlusion, passing-traffic Doppler shift)
    this.camera.getWorldDirection(_aimDir);
    let closestCarDist = 999;
    for (let i = 0; i < this.traffic.length; i++) {
      const d = Math.hypot(this.traffic[i].x - this.playerX, this.traffic[i].z - this.playerZ);
      if (d < closestCarDist) closestCarDist = d;
    }
    const closingVel = (this.prevTrafficDist - closestCarDist) / Math.max(0.001, dt);
    this.prevTrafficDist = closestCarDist;
    const insideWorkshop = Math.hypot(this.playerX - this.workshopGroupPos.x, this.playerZ - this.workshopGroupPos.z) < 8.5;
    const occludedStreet = !insideWorkshop && this.audio.acoustics.isOccludedXZ(this.playerX, this.playerZ, 0, 0, this.colliders);
    this.audio.updateAcoustics({
      listenerX: this.camera.position.x,
      listenerY: this.camera.position.y,
      listenerZ: this.camera.position.z,
      fwdX: _aimDir.x,
      fwdY: _aimDir.y,
      fwdZ: _aimDir.z,
      insideWorkshop,
      occludedStreet,
      closestCarDist,
      closestCarClosingVel: Math.max(-45, Math.min(45, closingVel)),
      paused: this.paused,
    });

    // Step spatial-hash + behavior-tree instanced crowd (144 pedestrians + 28 ambient vehicles)
    const ewGreenNow = this.signalTimer >= 9.5 && this.signalTimer < 16.0;
    this.crowd?.update({
      dt,
      playerX: this.playerX,
      playerZ: this.playerZ,
      camX: this.camera.position.x,
      camZ: this.camera.position.z,
      wantedLevel: this.sim.wantedLevel,
      nsSignal: this.nsSignal,
      ewGreen: ewGreenNow,
      rainIntensity: this.lastWeather.rainIntensity,
    });

    const vTel = this.vehiclePhys.telemetry();
    this.audio.updateContinuous({
      dt,
      inVehicle: this.inVehicle,
      baseToneHz: this.vehiclePhys.spec.engineToneHz,
      rpm: vTel.rpm,
      redlineRpm: vTel.redlineRpm,
      slipIntensity: vTel.slipIntensity,
      wantedLevel: this.sim.wantedLevel,
      closestCopDist,
      rainIntensity: this.lastWeather.rainIntensity,
      windStrength: this.lastWeather.windStrength,
      boosting: vTel.boosting,
      throttleLoad: vTel.throttleLoad,
      paused: this.paused,
    });
  }

  private updateJobsAndProximity(dt: number): void {
    for (const j of this.jobs) {
      j.mesh.rotation.y += dt * 1.4;
      j.mesh.position.y = 1.6 + Math.sin(this.clockElapsed * 2.5 + j.x) * 0.2;
      if (j.active) {
        j.timeLeft -= dt;
        if (j.timeLeft <= 0) {
          j.active = false;
          this.sim.addCash(j.payout);
          this.sim.raiseDistrictHeat(this.sim.currentDistrictId, BALANCE.HEAT_JOB_MULT * 3);
          this.sim.earnStreetRespect(1);
          this.sim.showToast(`Job finished +$${j.payout}`, BALANCE.TOAST_JOB_SEC);
          this.sim.pushFeed('Job finished');
          if (this.sim.wantedLevel < 5 && this.sim.currentHeat() > 40) {
            this.sim.setWanted(Math.min(5, this.sim.wantedLevel + 1));
          }
        }
      }
    }
    for (const s of this.spotMeshes) {
      s.diamond.rotation.y += dt * 1.8;
      s.diamond.position.y = 1.2 + Math.sin(this.clockElapsed * 2.8 + s.x * 0.5) * 0.14;
    }

    const dSafe = Math.hypot(this.playerX - SAFEHOUSE_SPEC.pos[0], this.playerZ - SAFEHOUSE_SPEC.pos[2]);
    if (dSafe < 4.5) {
      if (!this.insideSafehouse) {
        this.insideSafehouse = true;
        this.sim.showToast('Safehouse — cooling off & ammo topped', 1.8);
        this.sim.pushFeed('Safehouse — cooling off');
        // Restock reserve ammo at safehouse
        for (const wid of WEAPON_ORDER) {
          this.ammo[wid].reserve = WEAPONS[wid].reserveMax;
        }
      }
      if (Math.random() < dt * 0.8 && this.sim.currentHeat() > 0) this.sim.raiseDistrictHeat(this.sim.currentDistrictId, -2);
      if (this.sim.wantedLevel > 0 && Math.random() < dt * 0.25) this.sim.setWanted(this.sim.wantedLevel - 1);
      if (this.sim.health < 100 && Math.random() < dt * 0.5) this.sim.heal(2);
    } else {
      this.insideSafehouse = false;
    }

    if (this.inVehicle) {
      this.activePromptAction = { label: '[E] Exit vehicle · [Right-Click/Q] Drive-by', run: () => this.exitVehicle() };
      this.sim.promptText = this.activePromptAction.label;
      return;
    }

    let bestLabel = '';
    let bestRun: (() => void) | null = null;
    let bestDist = 4.4;

    if (Math.hypot(this.playerX - this.vehiclePhys.x, this.playerZ - this.vehiclePhys.z) < bestDist) {
      bestDist = Math.hypot(this.playerX - this.vehiclePhys.x, this.playerZ - this.vehiclePhys.z);
      bestLabel = `[E] Drive ${VEHICLE_SPECS[this.activeVehicleId].name}`;
      bestRun = () => this.enterVehicle();
    }

    const dSal = Math.hypot(this.playerX - this.salWorldPos.x, this.playerZ - this.salWorldPos.z);
    if (dSal < 3.6 && dSal < bestDist) {
      bestDist = dSal;
      bestLabel = '[E] Speak to Sal (Arms & Repairs)';
      bestRun = () => {
        for (const wid of WEAPON_ORDER) {
          this.ammo[wid].mag = WEAPONS[wid].magSize;
          this.ammo[wid].reserve = WEAPONS[wid].reserveMax;
        }
        this.sim.heal(100);
        this.vehiclePhys.health = 100;
        this.sim.vehicleHealth = 100;
        this.sim.showToast('Sal: "Clean iron, fresh shells. Watch the corners."', 3.0);
        this.sim.pushFeed('Sal resupplied weapons & tuned your ride');
        this.cb.onCombat(this.combatSnapshot());
      };
    }

    for (const j of this.jobs) {
      const d = Math.hypot(this.playerX - j.x, this.playerZ - j.z);
      if (d < 4.0) {
        if (j.active) {
          this.activePromptAction = null;
          this.sim.promptText = `${j.label}… ${Math.ceil(j.timeLeft)}s`;
          return;
        }
        if (d < bestDist) {
          bestDist = d;
          bestLabel = `[E] ${j.label} (+$${j.payout})`;
          bestRun = () => {
            j.active = true;
            j.timeLeft = j.kind === 0 ? BALANCE.BOOTLEG_DURATION : j.kind === 1 ? BALANCE.PROTECTION_DURATION : BALANCE.SMUGGLING_DURATION;
            this.sim.showToast('Job started', 1.5);
            this.sim.pushFeed('Job started');
          };
        }
      }
    }

    for (const g of TRAVEL_GATES) {
      const d = Math.hypot(this.playerX - g.pos[0], this.playerZ - g.pos[2]);
      if (d < 4.5 && d < bestDist) {
        bestDist = d;
        bestLabel = g.prompt;
        bestRun = () => this.sim.travelTo(g.dest as DistrictId);
      }
    }

    for (const s of this.spotMeshes) {
      const d = Math.hypot(this.playerX - s.x, this.playerZ - s.z);
      if (d < 2.8 && d < bestDist) {
        bestDist = d;
        bestLabel = s.prompt;
        bestRun = () => this.sim.activateSpot(s.id);
      }
    }

    this.activePromptAction = bestRun ? { label: bestLabel, run: bestRun } : null;
    this.sim.promptText = bestLabel;
  }

  private updateCamera(dt: number): void {
    const mode = this.vehiclePhys.cameraMode;
    const spdMps = this.inVehicle ? Math.hypot(this.vehiclePhys.vx, this.vehiclePhys.vz) : 0;
    const spdKmh = this.inVehicle ? this.sim.vehicleSpeedKmh : 0;

    if (this.inVehicle && !this.dragging && !this.aiming) {
      // Drift-angle look-ahead: blend chassis yaw with velocity vector yaw on wide sideways drifts
      let desiredYaw = this.vehiclePhys.yaw;
      if (spdMps > 5.5 && mode !== 'hood') {
        const velYaw = Math.atan2(-this.vehiclePhys.vx, -this.vehiclePhys.vz);
        let slipDiff = velYaw - desiredYaw;
        while (slipDiff > Math.PI) slipDiff -= Math.PI * 2;
        while (slipDiff < -Math.PI) slipDiff += Math.PI * 2;
        const blend = mode === 'low' ? 0.5 : 0.42;
        desiredYaw += THREE.MathUtils.clamp(slipDiff * blend, -0.58, 0.58);
      }
      let diff = desiredYaw - this.camYaw;
      while (diff > Math.PI) diff -= Math.PI * 2;
      while (diff < -Math.PI) diff += Math.PI * 2;
      const followRate = mode === 'hood' ? 12.0 : mode === 'low' ? 6.2 : 4.8;
      this.camYaw += diff * (1 - Math.exp(-followRate * dt));
    }

    // Dynamic FOV rush (base speed widening + extra kick under NOS)
    const boostFov = this.inVehicle && this.vehiclePhys.boosting ? 6.5 : 0;
    const targetFov = this.aiming
      ? 46
      : !this.inVehicle
        ? 63
        : mode === 'hood'
          ? Math.min(92, 72 + spdKmh * 0.11 + boostFov)
          : mode === 'low'
            ? Math.min(88, 65 + spdKmh * 0.12 + boostFov)
            : Math.min(84, 62 + spdKmh * 0.11 + boostFov);
    if (Math.abs(this.camera.fov - targetFov) > 0.05) {
      this.camera.fov = THREE.MathUtils.damp(this.camera.fov, targetFov, 9, dt);
      this.camera.updateProjectionMatrix();
    }

    // Subtle micro-shake decay for gunfire, shifts & impacts
    this.camShake *= Math.exp(-14 * dt);
    this.camShakeYaw *= Math.exp(-12 * dt);

    if (this.inVehicle && !this.aiming && mode === 'hood') {
      const fwdX = -Math.sin(this.vehiclePhys.yaw);
      const fwdZ = -Math.cos(this.vehiclePhys.yaw);
      _camPos.set(
        this.vehiclePhys.x + fwdX * 0.95,
        1.48 + this.vehiclePhys.heave * 0.6,
        this.vehiclePhys.z + fwdZ * 0.95
      );
      _camTarget.set(
        this.vehiclePhys.x + fwdX * 26,
        1.32 - this.camPitch * 12,
        this.vehiclePhys.z + fwdZ * 26
      );
      if (this.camShake > 0.002) {
        _camPos.x += (Math.random() - 0.5) * this.camShake;
        _camPos.y += (Math.random() - 0.5) * this.camShake * 0.6;
      }
      this.camera.position.lerp(_camPos, dt >= 0.99 ? 1 : 1 - Math.exp(-24 * dt));
      this.camera.lookAt(_camTarget);
      this.camera.rotation.z += -this.vehiclePhys.roll * 0.45;
      return;
    }

    const focusX = this.inVehicle ? this.vehiclePhys.x : this.playerX;
    const focusZ = this.inVehicle ? this.vehiclePhys.z : this.playerZ;
    const focusY = this.inVehicle
      ? mode === 'low'
        ? 1.15
        : 1.55
      : this.aiming
        ? 1.55
        : this.inCover
          ? 1.25
          : 1.75;
    const speedPull = this.inVehicle ? Math.min(1.4, spdKmh / 145) : 0;
    const boostPull = this.inVehicle && this.vehiclePhys.boosting ? 0.55 : 0;
    const dist = this.aiming
      ? this.inVehicle
        ? 4.4
        : 2.35
      : this.inVehicle
        ? (mode === 'low' ? 6.2 : 7.4) + speedPull + boostPull
        : 5.4;
    const sideOffset = this.aiming ? 0.72 : 0.0;

    const pitchAdj = this.inVehicle && !this.aiming && mode === 'low' ? this.camPitch * 0.55 - 0.04 : this.camPitch;
    const cp = Math.cos(pitchAdj);
    const sp = Math.sin(pitchAdj);
    const rx = Math.cos(this.camYaw) * sideOffset;
    const rz = -Math.sin(this.camYaw) * sideOffset;

    _camTarget.set(focusX + rx, focusY, focusZ + rz);
    _camPos.set(
      focusX + rx + Math.sin(this.camYaw) * cp * dist,
      Math.max(1.05, focusY - sp * dist + (this.aiming ? 0.25 : mode === 'low' ? 0.48 : 0.85)),
      focusZ + rz + Math.cos(this.camYaw) * cp * dist
    );

    if (this.camShake > 0.002) {
      _camPos.x += (Math.random() - 0.5) * this.camShake;
      _camPos.y += (Math.random() - 0.5) * this.camShake * 0.7;
    }

    const k = 1 - Math.exp(-(this.aiming ? 18 : this.inVehicle ? 12 : 10) * dt);
    this.camera.position.lerp(_camPos, dt >= 0.99 ? 1 : k);
    this.camera.lookAt(_camTarget);
    if (this.inVehicle && !this.aiming) {
      this.camera.rotation.z += -this.vehiclePhys.roll * (mode === 'low' ? 0.55 : 0.35);
    }
  }

  private combatSnapshot(): CombatSnapshot {
    const def = WEAPONS[this.activeWeaponId];
    const st = this.ammo[this.activeWeaponId];
    return {
      weaponId: this.activeWeaponId,
      weaponName: def.name,
      mag: st.mag,
      magSize: def.magSize,
      reserve: st.reserve,
      reloading: this.reloading,
      reloadProgress: this.reloading ? 1 - this.reloadTimer / def.reloadTime : 0,
      aiming: this.aiming,
      inCover: this.inCover,
      spreadPx: Math.round((def.spreadBase + this.spreadBloom) * 280),
      hitMarker: this.hitMarkerTimer > 0,
      ammoByWeapon: {
        pistol: { ...this.ammo.pistol },
        shotgun: { ...this.ammo.shotgun },
        thompson: { ...this.ammo.thompson },
      },
    };
  }

  private emitMinimap(): void {
    this.cb.onMinimap({
      playerX: this.playerX,
      playerZ: this.playerZ,
      playerYaw: this.inVehicle ? this.vehiclePhys.yaw : this.playerYaw,
      carX: this.vehiclePhys.x,
      carZ: this.vehiclePhys.z,
      cops: [
        ...this.cops.map((c) => ({ x: c.x, z: c.z })),
        ...this.officers.filter((o) => o.downTimer <= 0).map((o) => ({ x: o.x, z: o.z })),
      ],
      rivals: this.rivals.map((r) => ({ x: r.x, z: r.z })),
      jobs: this.jobs.map((j) => ({
        x: j.x,
        z: j.z,
        color: j.kind === 0 ? '#33e666' : j.kind === 1 ? '#4d80ff' : '#ffb333',
        active: j.active,
      })),
    });
  }

  private tick = (): void => {
    if (this.disposed) return;
    const now = performance.now();
    const rawDt = Math.min(0.05, Math.max(0.001, (now - this.lastTime) / 1000));
    this.lastTime = now;
    // Subtle time dilation when weapon wheel is held open
    const dt = this.wheelOpen ? rawDt * 0.25 : rawDt;
    this.clockElapsed += dt;

    // Decay animation preview timers triggered from Character Casting panel
    for (const role of ['player', 'pedestrian', 'rival', 'police'] as CharacterRole[]) {
      const rem = this.previewTimers[role];
      if (rem !== undefined && rem > 0) {
        const next = rem - rawDt;
        if (next <= 0) {
          delete this.previewTimers[role];
          delete this.previewStates[role];
        } else {
          this.previewTimers[role] = next;
        }
      }
    }

    // Fixed-timestep accumulator (60Hz) decouples physics, SoA kernel & Script VM from display Hz jitter
    const fixedStep = 1 / 60;
    this.simAccumulator = Math.min(0.06, this.simAccumulator + dt);
    let subSteps = 0;
    while (this.simAccumulator >= fixedStep && subSteps < 3) {
      this.simAccumulator -= fixedStep;
      subSteps++;

      this.sim.step(fixedStep, this.paused || this.castingOpen);
      // Step 2D wetness & puddle propagation grid on fixed 60Hz ticks
      if (this.wetnessOverride === null) {
        this.wetnessGrid.step(
          fixedStep,
          this.lastWeather.rainIntensity,
          this.lastWeather.windStrength,
          this.clockElapsed
        );
      }

      if (!this.paused && !this.sim.dead) {
        if (!this.castingOpen) {
          if (this.replay.mode === 'replaying') {
            this.activeReplayInput = this.replay.readReplayFrame(this.playerX, this.playerZ);
          } else {
            this.activeReplayInput = null;
            if (this.replay.mode === 'recording') {
              this.replay.recordFrame(this.sampleInputMask(), this.camYaw, this.camPitch, this.playerX, this.playerZ);
            }
          }
          this.updatePlayer(fixedStep);
          this.updateVehiclePhysics(fixedStep);
          this.updateCombat(fixedStep);
          this.updateJobsAndProximity(fixedStep);
        }
        this.updateActors(fixedStep);
      }

      // Populate deterministic SoA Core Kernel, classify LOD tiers & tick budgeted cooperative Script VM
      this.kernel.stepClock(fixedStep);
      const wCode = this.lastWeather.regime === 'clear' ? 0 : this.lastWeather.regime === 'overcast' ? 1 : this.lastWeather.regime === 'rain' ? 2 : 3;
      this.kernel.setPlayerState({
        x: this.playerX,
        y: this.inVehicle ? 0.6 : 0.06,
        z: this.playerZ,
        vx: this.inVehicle ? this.vehiclePhys.vx : this.physics.playerBody.velocity.x,
        vz: this.inVehicle ? this.vehiclePhys.vz : this.physics.playerBody.velocity.z,
        yaw: this.inVehicle ? this.vehiclePhys.yaw : this.playerYaw,
        hp: this.sim.health,
        inVehicle: this.inVehicle,
        speedKmh: this.sim.vehicleSpeedKmh,
        clockHours: this.sim.clockHours,
        weatherCode: wCode,
        wetness: this.wetnessOverride ?? this.wetnessGrid.getMeanWetness(),
        wantedLevel: this.sim.wantedLevel,
        heat: this.sim.currentHeat(),
        treasury: this.sim.treasury,
        control: this.sim.currentControl(),
        respect: this.sim.streetRespect,
      });
      for (let i = 0; i < this.officers.length; i++) {
        const o = this.officers[i];
        this.kernel.pushActor(CoreActorKind.OFFICER, o.x, 0.14, o.z, o.yaw, o.hp, o.downTimer > 0);
      }
      for (let i = 0; i < this.rivals.length; i++) {
        const r = this.rivals[i];
        this.kernel.pushActor(CoreActorKind.RIVAL, r.x, 0.06, r.z, 0, r.hp, false);
      }
      for (let i = 0; i < this.peds.length; i++) {
        const p = this.peds[i];
        this.kernel.pushActor(CoreActorKind.PED, p.originX, 0.14, p.originZ, p.dir > 0 ? Math.PI : 0, p.hp, p.downTimer > 0);
      }
      this.kernel.computeTiers(this.camera.position.x, this.camera.position.z);
      this.scriptVm.tick(fixedStep, this.paused || this.castingOpen || this.sim.dead);
    }
    if (subSteps > 0) this.lastSubSteps = subSteps;

    // Keep player rig animating smoothly every display frame while inspecting in Character Casting drawer
    if (!this.paused && !this.sim.dead && this.castingOpen) {
      const preview = this.previewStates.player ?? 'idle';
      this.player.setWeapon(this.activeWeaponId, preview === 'aim');
      this.player.update(preview, 1.0, rawDt, 0);
    }

    // Chaos Stress Test: sweep sector streamer through outer perimeter coordinates & track heap delta
    const stressCoord = this.stress.step(rawDt, rawDt * 1000, this.getCurrentHeapMb());
    if (stressCoord) {
      this.sectorStreamer?.update(stressCoord[0], stressCoord[1]);
    } else if (!this.stress.active) {
      this.sectorStreamer?.update(this.playerX, this.playerZ);
    }
    if (this.sectorStreamer && this.sectorStreamer.obstacleVersion !== this.lastObstacleVersion) {
      this.lastObstacleVersion = this.sectorStreamer.obstacleVersion;
      this.crowd?.setObstacles(this.colliders, this.sectorStreamer.getStreamedAabbs());
    }

    this.updateDayNightAndSignals(dt);
    // Animate crackling additive sprite flames, flickering warm lights, and drifting golden dust motes
    for (const f of this.fireRefs) {
      const wave = Math.sin(this.clockElapsed * 11.5 + f.phase) * 0.14 + Math.cos(this.clockElapsed * 17.3 + f.phase * 1.4) * 0.08;
      if ((f.mesh as THREE.Sprite).isSprite) {
        const baseW = f.baseScaleY / 1.48;
        f.mesh.scale.set(baseW * (1 - wave * 0.25), Math.max(0.35, f.baseScaleY * (1 + wave)), 1);
      } else {
        f.mesh.scale.set(1 - wave * 0.25, Math.max(0.65, f.baseScaleY + wave), 1 - wave * 0.25);
      }
      f.mesh.position.y = f.baseY + wave * 0.06;
    }
    for (const fl of this.flickerLights) {
      const pulse = Math.sin(this.clockElapsed * 8.4 + fl.phase) * 0.12 + Math.sin(this.clockElapsed * 15.1 + fl.phase * 2.1) * 0.08;
      fl.light.intensity = fl.baseIntensity * (1 + pulse);
    }
    if (this.dustMotes) {
      this.dustMotes.rotation.y += dt * 0.012;
      this.dustMotes.position.y = Math.sin(this.clockElapsed * 0.28) * 0.35;
    }
    if (this.salActor) {
      this.salActor.update('idle', 1.0, dt);
    }
    if (this.volumetricSky) {
      this.volumetricSky.uniforms.uTime.value = this.clockElapsed;
      this.volumetricSky.uniforms.uSunDir.value.copy(this.sun.position).normalize();
      const elev = Math.sin(((this.sim.clockHours - 6) / 24) * Math.PI * 2);
      this.volumetricSky.uniforms.uNightFactor.value = THREE.MathUtils.clamp((-elev - 0.02) * 3.5, 0, 1);
      this.volumetricSky.uniforms.uWetness.value = this.wetnessOverride ?? this.wetnessGrid.getMeanWetness();
      this.volumetricSky.mesh.position.copy(this.camera.position);
    }
    this.wetnessUniforms.uTime.value = this.clockElapsed;
    this.wetnessUniforms.uWetness.value = this.wetnessOverride ?? this.wetnessGrid.getMeanWetness();
    if (this.gradePass) {
      this.gradePass.uniforms.uTime.value = this.clockElapsed;
    }
    this.updateCamera(rawDt);

    // Run HLOD / frustum streaming & 33ms frame budget governor
    const budget = this.streaming.update(this.camera, rawDt, this.renderer);
    if (this.volumetricSky) {
      this.volumetricSky.uniforms.uCloudSteps.value = budget.cloudSteps;
    }
    if (this.bloomPass) {
      this.bloomPass.enabled = budget.bloomEnabled;
    }

    this.vfx.update(dt, this.inVehicle ? this.vehiclePhys.x : this.playerX, this.inVehicle ? this.vehiclePhys.z : this.playerZ);

    if (this.composer && !this.isSoftwareGl) {
      this.composer.render();
    } else {
      this.renderer.render(this.scene, this.camera);
    }

    this.hudAccum += rawDt;
    if (this.hudAccum >= 0.08) {
      this.hudAccum = 0;
      this.cb.onHud(this.sim.snapshot());
      this.cb.onCombat(this.combatSnapshot());
      this.cb.onTelemetry(this.inVehicle ? this.vehiclePhys.telemetry() : null, this.activeVehicleId);
      this.emitMinimap();
    }

    this.scheduleNextFrame();
  };

  private async hydrateCc0Assets(): Promise<void> {
    const maxAniso = this.renderer.capabilities.getMaxAnisotropy();
    const [
      hdri,
      cobbleNS,
      cobbleEW,
      plaster,
      barrelTpl,
      crateTpl,
      hydrantTpl,
      brazierTpl,
      tableTpl,
      chairTpl,
      wineTpl,
      shelfTpl,
      ammoTpl,
      lanternTpl,
      ingestedVehicles,
    ] = await Promise.all([
      this.cc0.loadGoldenDuskHdri(this.renderer),
      this.cc0.loadPbrTexture('cobblestone', maxAniso, 6, 48),
      this.cc0.loadPbrTexture('cobblestone', maxAniso, 48, 6),
      this.cc0.loadPbrTexture('plaster', maxAniso, 2, 24),
      this.cc0.loadModelTemplate('barrel', 0.94),
      this.cc0.loadModelTemplate('crate', 0.85),
      this.cc0.loadModelTemplate('hydrant', 0.82),
      this.cc0.loadModelTemplate('brazier', 0.96),
      this.cc0.loadModelTemplate('table', 0.78),
      this.cc0.loadModelTemplate('chair', 0.88),
      this.cc0.loadModelTemplate('wineBottles', 0.34),
      this.cc0.loadModelTemplate('bookshelf', 2.2),
      this.cc0.loadModelTemplate('ammoBox', 0.32),
      this.cc0.loadModelTemplate('lantern', 0.42),
      this.cc0.loadIngestedVehicles(),
    ]);
    if (this.disposed) return;

    // Auto-activate every ingested vehicle GLB as default & calibrate physics dims from sidecars
    if (ingestedVehicles.length > 0) {
      for (const tpl of ingestedVehicles) {
        const arch = tpl.archetype as WorldAssetSlot;
        this.defaultVehicles.set(arch, tpl);
        if (tpl.sidecar && arch in VEHICLE_SPECS) {
          const sp = VEHICLE_SPECS[arch as VehicleId];
          sp.length = tpl.sidecar.length;
          sp.width = tpl.sidecar.width;
          sp.wheelbase = tpl.sidecar.wheelbase;
          sp.trackWidth = tpl.sidecar.trackWidth;
          if (this.activeVehicleId === arch) {
            this.vehiclePhys.setSpec(sp);
          }
        }
        this.rebuildWorldSlot(arch);
      }
      // Re-sync telemetry so HUD shows the calibrated default vehicle immediately
      this.cb.onTelemetry(this.inVehicle ? this.vehiclePhys.telemetry() : null, this.activeVehicleId);
    }

    // Auto-load every ingested default rigged character GLB (police/rival/ped/player)
    void this.rigs.loadDefaultCharacters();

    // Use real golden-dusk HDRI for physically accurate specular IBL reflections while keeping ray-marched clouds sky visible!
    if (hdri) {
      this.scene.environment = hdri.envMap;
      if (!this.volumetricSky) {
        this.scene.background = hdri.background;
        this.scene.backgroundBlurriness = 0.06;
        this.scene.backgroundIntensity = 0.92;
      }
    }

    if (cobbleNS && this.roadMatNS) {
      this.roadMatNS.map = cobbleNS.map;
      this.roadMatNS.normalMap = cobbleNS.normalMap;
      this.roadMatNS.roughnessMap = cobbleNS.roughnessMap;
      this.roadMatNS.roughness = 1.0;
      this.roadMatNS.metalness = 0.03;
      this.roadMatNS.envMapIntensity = 0.85;
      this.roadMatNS.needsUpdate = true;
    }
    if (cobbleEW && this.roadMatEW) {
      this.roadMatEW.map = cobbleEW.map;
      this.roadMatEW.normalMap = cobbleEW.normalMap;
      this.roadMatEW.roughnessMap = cobbleEW.roughnessMap;
      this.roadMatEW.roughness = 1.0;
      this.roadMatEW.metalness = 0.03;
      this.roadMatEW.envMapIntensity = 0.85;
      this.roadMatEW.needsUpdate = true;
    }
    if (plaster && this.walkMatRef) {
      this.walkMatRef.map = plaster.map;
      this.walkMatRef.normalMap = plaster.normalMap;
      this.walkMatRef.roughnessMap = plaster.roughnessMap;
      this.walkMatRef.roughness = 0.95;
      this.walkMatRef.needsUpdate = true;
    }

    // Replace procedural barrels & crates with real 1K Poly Haven photoscanned CC0 glTF models (preserving rigid bodies!)
    if (barrelTpl) {
      for (let i = 0; i < this.barrelPlaceholders.length; i++) {
        const clone = this.cc0.cloneProp(barrelTpl);
        const dest = this.barrelDestructibles[i];
        if (dest) {
          this.destructibles.swapMesh(dest, clone);
        } else {
          const old = this.barrelPlaceholders[i];
          clone.position.copy(old.position);
          clone.rotation.copy(old.rotation);
          this.scene.add(clone);
          this.scene.remove(old);
        }
      }
      this.barrelPlaceholders = [];
    }
    if (crateTpl) {
      for (let i = 0; i < this.cratePlaceholders.length; i++) {
        const old = this.cratePlaceholders[i];
        const cluster = new THREE.Group();
        const c1 = this.cc0.cloneProp(crateTpl);
        const c2 = this.cc0.cloneProp(crateTpl);
        c2.position.set(0.92, 0, -0.18);
        c2.rotation.y = 0.25;
        const c3 = this.cc0.cloneProp(crateTpl);
        c3.position.set(0.35, crateTpl.size.y, -0.08);
        c3.rotation.y = -0.15;
        cluster.add(c1, c2, c3);
        const dest = this.crateDestructibles[i];
        if (dest) {
          this.destructibles.swapMesh(dest, cluster);
        } else {
          cluster.position.copy(old.position);
          cluster.rotation.copy(old.rotation);
          this.scene.add(cluster);
          this.scene.remove(old);
        }
      }
      this.cratePlaceholders = [];
    }
    if (tableTpl) {
      for (const old of this.bistroPlaceholders) {
        const set = new THREE.Group();
        set.position.copy(old.position);
        set.rotation.copy(old.rotation);
        const tbl = this.cc0.cloneProp(tableTpl);
        set.add(tbl);
        if (chairTpl) {
          for (const side of [-1, 1]) {
            const ch = this.cc0.cloneProp(chairTpl);
            ch.position.set(side * 0.72, 0, 0);
            ch.rotation.y = side > 0 ? -Math.PI * 0.5 : Math.PI * 0.5;
            set.add(ch);
          }
        }
        if (wineTpl) {
          const wb = this.cc0.cloneProp(wineTpl);
          wb.position.set(0.12, tableTpl.size.y, -0.06);
          set.add(wb);
        }
        this.scene.add(set);
        this.scene.remove(old);
      }
      this.bistroPlaceholders = [];
    }
    if (brazierTpl) {
      for (const old of this.brazierPlaceholders) {
        const drum = this.cc0.cloneProp(brazierTpl);
        const keepChildren = old.children.filter((ch) => (ch as THREE.Sprite).isSprite || (ch as THREE.PointLight).isPointLight);
        old.clear();
        old.add(drum);
        for (const ch of keepChildren) old.add(ch);
      }
      this.brazierPlaceholders = [];
    }
    if (hydrantTpl) {
      for (const sp of STREET_PROPS) {
        if (sp.id !== 'hydrant') continue;
        const h = this.cc0.cloneProp(hydrantTpl);
        h.position.set(sp.pos[0], 0.14, sp.pos[2]);
        this.scene.add(h);
        this.physics.addPropCylinder(sp.pos[0], sp.pos[2], 0.3, 0.9);
      }
    }
    // Dress Gunsmith Workshop interior with real CC0 worn bookshelf, ammo box, and vintage oil lantern
    if (shelfTpl) {
      const sh = this.cc0.cloneProp(shelfTpl);
      sh.position.set(SAFEHOUSE_SPEC.pos[0] - 8.2, 0.12, SAFEHOUSE_SPEC.pos[2] - 4.4);
      sh.rotation.y = Math.PI * 0.5;
      this.scene.add(sh);
    }
    if (ammoTpl) {
      const ab = this.cc0.cloneProp(ammoTpl);
      ab.position.set(SAFEHOUSE_SPEC.pos[0] - 4.2, 1.12, SAFEHOUSE_SPEC.pos[2] - 3.2);
      this.scene.add(ab);
    }
    if (lanternTpl) {
      const lt = this.cc0.cloneProp(lanternTpl);
      lt.position.set(SAFEHOUSE_SPEC.pos[0] - 4.1, 1.12, SAFEHOUSE_SPEC.pos[2] - 2.0);
      this.scene.add(lt);
    }
    void this.workshopFloorMat;
    void this.workshopGroupPos;
  }

  private scheduleNextFrame(): void {
    if (this.disposed) return;
    if (this.isSoftwareGl) {
      const gl = this.renderer.getContext() as WebGL2RenderingContext;
      const sync = gl.fenceSync(gl.SYNC_GPU_COMMANDS_COMPLETE, 0);
      gl.flush();
      const poll = () => {
        if (this.disposed) return;
        const state = sync && gl.getSyncParameter(sync, gl.SYNC_STATUS);
        if (state === gl.UNSIGNALED) {
          this.frameId = window.setTimeout(poll, 5);
        } else {
          if (sync) gl.deleteSync(sync);
          this.frameId = window.setTimeout(this.tick, 80);
        }
      };
      this.frameId = window.setTimeout(poll, 5);
    } else {
      this.frameId = requestAnimationFrame(this.tick);
    }
  }

  dispose(): void {
    this.disposed = true;
    cancelAnimationFrame(this.frameId);
    window.clearTimeout(this.frameId);
    this.player.dispose();
    for (const p of this.peds) p.actor.dispose();
    for (const r of this.rivals) r.actor.dispose();
    for (const o of this.officers) o.actor.dispose();
    this.salActor?.dispose();
    this.volumetricSky?.dispose();
    this.crowd?.dispose();
    this.sectorStreamer?.dispose();
    this.soaBatch?.dispose();
    this.wetnessGrid.dispose();
    this.scriptVm.clear();
    this.nativeBridge.clear();
    this.destructibles?.dispose();
    this.streaming.dispose();
    this.physics.dispose();
    this.rigs.dispose();
    this.worldAssets.dispose();
    this.cc0.dispose();
    this.audio.dispose();
    window.removeEventListener('resize', this.onResize);
    window.removeEventListener('keydown', this.onKeyDown);
    window.removeEventListener('keyup', this.onKeyUp);
    window.removeEventListener('pointermove', this.onPointerMove);
    window.removeEventListener('pointerup', this.onPointerUp);
    const canvas = this.renderer.domElement;
    canvas.removeEventListener('pointerdown', this.onPointerDown);
    canvas.removeEventListener('contextmenu', this.onContextMenu);
    canvas.removeEventListener('webglcontextlost', this.onContextLost);
    this.renderer.dispose();
    if (canvas.parentElement === this.mount) {
      this.mount.removeChild(canvas);
    }
  }
}
