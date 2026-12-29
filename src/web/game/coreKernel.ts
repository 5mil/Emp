// Deterministic Struct-of-Arrays (SoA) Core Engine Kernel
// Browser/TypeScript analogue of a native C++ contiguous memory layout:
// packs all actor transforms, velocities, vitals, and flags into flat TypedArrays
// for cache locality, deterministic fixed-step updates, and zero heap GC in the loop.

export const CORE_MAX_ACTORS = 256;

export const enum CoreActorKind {
  NONE = 0,
  PLAYER = 1,
  PED = 2,
  OFFICER = 3,
  RIVAL = 4,
  VEHICLE = 5,
}

export class CoreEngineKernel {
  // Contiguous flat linear memory buffers (zero per-frame heap allocation)
  readonly kind = new Uint8Array(CORE_MAX_ACTORS);
  readonly flags = new Uint8Array(CORE_MAX_ACTORS); // bit 0: active, bit 1: inVehicle, bit 2: down
  readonly tier = new Uint8Array(CORE_MAX_ACTORS); // 0=close (<36m), 1=mid (<74m), 2=far (>=74m)
  readonly posX = new Float32Array(CORE_MAX_ACTORS);
  readonly posY = new Float32Array(CORE_MAX_ACTORS);
  readonly posZ = new Float32Array(CORE_MAX_ACTORS);
  readonly velX = new Float32Array(CORE_MAX_ACTORS);
  readonly velZ = new Float32Array(CORE_MAX_ACTORS);
  readonly yaw = new Float32Array(CORE_MAX_ACTORS);
  readonly hp = new Float32Array(CORE_MAX_ACTORS);
  readonly scratch = new Float64Array(16); // reusable numeric registers

  // Monotonic deterministic counters
  frameIndex = 0;
  simTimeSec = 0;
  activeActorCount = 0;
  tier0Count = 0;
  tier1Count = 0;
  tier2Count = 0;

  // World-level scalar registers (zero-GC read surface for scripts/natives)
  clockHours = 17.25;
  weatherCode = 1; // 0=clear, 1=overcast, 2=rain, 3=storm
  wetness = 0.62;
  wantedLevel = 0;
  heat = 0;
  treasury = 0;
  control = 0;
  respect = 0;
  inVehicle = false;
  vehicleSpeedKmh = 0;

  readonly totalBytes: number;

  constructor() {
    this.totalBytes =
      this.kind.byteLength +
      this.flags.byteLength +
      this.tier.byteLength +
      this.posX.byteLength +
      this.posY.byteLength +
      this.posZ.byteLength +
      this.velX.byteLength +
      this.velZ.byteLength +
      this.yaw.byteLength +
      this.hp.byteLength +
      this.scratch.byteLength;
    this.resetFrameCursor();
  }

  resetFrameCursor(): void {
    this.activeActorCount = 0;
  }

  /** Writes player snapshot into slot 0 for cache-local reads from hashed natives. */
  setPlayerState(params: {
    x: number;
    y: number;
    z: number;
    vx: number;
    vz: number;
    yaw: number;
    hp: number;
    inVehicle: boolean;
    speedKmh: number;
    clockHours: number;
    weatherCode: number;
    wetness: number;
    wantedLevel: number;
    heat: number;
    treasury: number;
    control: number;
    respect: number;
  }): void {
    this.kind[0] = CoreActorKind.PLAYER;
    this.flags[0] = 1 | (params.inVehicle ? 2 : 0) | (params.hp <= 0 ? 4 : 0);
    this.posX[0] = params.x;
    this.posY[0] = params.y;
    this.posZ[0] = params.z;
    this.velX[0] = params.vx;
    this.velZ[0] = params.vz;
    this.yaw[0] = params.yaw;
    this.hp[0] = params.hp;

    this.inVehicle = params.inVehicle;
    this.vehicleSpeedKmh = params.speedKmh;
    this.clockHours = params.clockHours;
    this.weatherCode = params.weatherCode;
    this.wetness = params.wetness;
    this.wantedLevel = params.wantedLevel;
    this.heat = params.heat;
    this.treasury = params.treasury;
    this.control = params.control;
    this.respect = params.respect;
    this.activeActorCount = 1;
  }

  pushActor(kind: CoreActorKind, x: number, y: number, z: number, yaw: number, hp: number, down = false): number {
    const idx = this.activeActorCount;
    if (idx >= CORE_MAX_ACTORS) return -1;
    this.kind[idx] = kind;
    this.flags[idx] = 1 | (down ? 4 : 0);
    this.posX[idx] = x;
    this.posY[idx] = y;
    this.posZ[idx] = z;
    this.velX[idx] = 0;
    this.velZ[idx] = 0;
    this.yaw[idx] = yaw;
    this.hp[idx] = hp;
    this.activeActorCount = idx + 1;
    return idx;
  }

  /** Classifies active SoA actor slots into distance-based simulation tiers. */
  computeTiers(camX: number, camZ: number): void {
    let t0 = 0;
    let t1 = 0;
    let t2 = 0;
    const t0Sq = 36 * 36;
    const t1Sq = 74 * 74;
    for (let i = 0; i < this.activeActorCount; i++) {
      const dx = this.posX[i] - camX;
      const dz = this.posZ[i] - camZ;
      const dSq = dx * dx + dz * dz;
      if (dSq < t0Sq) {
        this.tier[i] = 0;
        t0++;
      } else if (dSq < t1Sq) {
        this.tier[i] = 1;
        t1++;
      } else {
        this.tier[i] = 2;
        t2++;
      }
    }
    this.tier0Count = t0;
    this.tier1Count = t1;
    this.tier2Count = t2;
  }

  stepClock(dt: number): void {
    this.frameIndex++;
    this.simTimeSec += dt;
  }
}
