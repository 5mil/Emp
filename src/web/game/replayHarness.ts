// Deterministic Input Replay Recorder & Chaos Stress-Test Harness
// Leverages the 60Hz fixed-timestep accumulator and zero-GC SoA kernel to record/replay
// seeded input frames and stress-test 500+ Tier 1/2 actors + rapid sector transitions.

export const enum ReplayInputBits {
  W = 1 << 0,
  S = 1 << 1,
  A = 1 << 2,
  D = 1 << 3,
  SHIFT = 1 << 4,
  AIM = 1 << 5,
  FIRE = 1 << 6,
}

export type ReplayMode = 'idle' | 'recording' | 'replaying';

export interface ReplaySnapshot {
  seed: number;
  x: number;
  z: number;
  yaw: number;
  hp: number;
  clockHours: number;
  inVehicle: boolean;
}

export interface ReplayFrameSample {
  mask: number;
  camYaw: number;
  camPitch: number;
}

export interface ReplayStats {
  mode: ReplayMode;
  frameCount: number;
  replayCursor: number;
  durationSec: number;
  seed: number;
  checksum: number;
}

export interface StressStats {
  active: boolean;
  elapsedSec: number;
  peakFrameMs: number;
  sectorSwaps: number;
  baselineHeapMb: number | null;
  leakDeltaMb: number;
  extraActors: number;
}

/** Deterministic Mulberry32 PRNG — identical sequence across replay runs. */
export class SeededRng {
  private state: number;

  constructor(seed = 19290415) {
    this.state = seed >>> 0;
  }

  setSeed(seed: number): void {
    this.state = seed >>> 0;
  }

  getSeed(): number {
    return this.state >>> 0;
  }

  next(): number {
    let t = (this.state += 0x6d2b79f5);
    t = Math.imul(t ^ (t >>> 15), t | 1);
    t ^= t + Math.imul(t ^ (t >>> 7), t | 61);
    return ((t ^ (t >>> 14)) >>> 0) / 4294967296;
  }
}

const MAX_REPLAY_FRAMES = 3600; // 60 seconds @ 60Hz

export class ReplayHarness {
  readonly rng = new SeededRng(19290415);
  mode: ReplayMode = 'idle';

  private readonly masks = new Uint32Array(MAX_REPLAY_FRAMES);
  private readonly yaws = new Float32Array(MAX_REPLAY_FRAMES);
  private readonly pitches = new Float32Array(MAX_REPLAY_FRAMES);
  private frameCount = 0;
  private cursor = 0;
  private seed = 19290415;
  private startSnapshot: ReplaySnapshot | null = null;
  private checksum = 0;

  startRecord(snapshot: ReplaySnapshot): void {
    this.seed = snapshot.seed >>> 0;
    this.rng.setSeed(this.seed);
    this.startSnapshot = { ...snapshot };
    this.frameCount = 0;
    this.cursor = 0;
    this.checksum = 2166136261 >>> 0;
    this.mode = 'recording';
  }

  stopRecord(): void {
    if (this.mode === 'recording') this.mode = 'idle';
  }

  startReplay(): ReplaySnapshot | null {
    if (this.frameCount === 0 || !this.startSnapshot) return null;
    this.rng.setSeed(this.seed);
    this.cursor = 0;
    this.checksum = 2166136261 >>> 0;
    this.mode = 'replaying';
    return { ...this.startSnapshot };
  }

  stopReplay(): void {
    if (this.mode === 'replaying') this.mode = 'idle';
  }

  recordFrame(mask: number, camYaw: number, camPitch: number, px: number, pz: number): void {
    if (this.mode !== 'recording') return;
    if (this.frameCount >= MAX_REPLAY_FRAMES) {
      this.mode = 'idle';
      return;
    }
    const i = this.frameCount++;
    this.masks[i] = mask >>> 0;
    this.yaws[i] = camYaw;
    this.pitches[i] = camPitch;
    this.foldChecksum(mask, px, pz);
  }

  readReplayFrame(px: number, pz: number): ReplayFrameSample | null {
    if (this.mode !== 'replaying') return null;
    if (this.cursor >= this.frameCount) {
      this.mode = 'idle';
      return null;
    }
    const i = this.cursor++;
    const mask = this.masks[i];
    this.foldChecksum(mask, px, pz);
    return {
      mask,
      camYaw: this.yaws[i],
      camPitch: this.pitches[i],
    };
  }

  private foldChecksum(mask: number, px: number, pz: number): void {
    let h = this.checksum;
    h ^= mask & 0xff;
    h = Math.imul(h, 16777619) >>> 0;
    h ^= (Math.round(px * 10) + 32768) & 0xffff;
    h = Math.imul(h, 16777619) >>> 0;
    h ^= (Math.round(pz * 10) + 32768) & 0xffff;
    this.checksum = Math.imul(h, 16777619) >>> 0;
  }

  getStats(): ReplayStats {
    return {
      mode: this.mode,
      frameCount: this.frameCount,
      replayCursor: this.cursor,
      durationSec: Math.round((this.frameCount / 60) * 10) / 10,
      seed: this.seed,
      checksum: this.checksum >>> 0,
    };
  }
}

export class ChaosStressHarness {
  active = false;
  elapsedSec = 0;
  peakFrameMs = 0;
  sectorSwaps = 0;
  baselineHeapMb: number | null = null;
  leakDeltaMb = 0;
  extraActors = 0;
  private swapAccum = 0;
  private sweepIdx = 0;

  // Deterministic perimeter sweep waypoints forcing real Web Worker sector load/unload churn
  private readonly sweepCoords: [number, number][] = [
    [220, 0],
    [220, 220],
    [0, 220],
    [-220, 220],
    [-220, 0],
    [-220, -220],
    [0, -220],
    [220, -220],
  ];

  start(currentHeapMb: number | null): void {
    this.active = true;
    this.elapsedSec = 0;
    this.peakFrameMs = 0;
    this.sectorSwaps = 0;
    this.swapAccum = 0;
    this.sweepIdx = 0;
    this.baselineHeapMb = currentHeapMb;
    this.leakDeltaMb = 0;
    this.extraActors = 496; // 144 base + 496 stress = 640 total Tier 1/2 crowd actors
  }

  stop(): void {
    this.active = false;
    this.extraActors = 0;
  }

  step(dt: number, frameMs: number, currentHeapMb: number | null): [number, number] | null {
    if (!this.active) return null;
    this.elapsedSec += dt;
    if (frameMs > this.peakFrameMs) this.peakFrameMs = Math.round(frameMs * 10) / 10;
    if (this.baselineHeapMb !== null && currentHeapMb !== null) {
      this.leakDeltaMb = Math.round((currentHeapMb - this.baselineHeapMb) * 10) / 10;
    }

    this.swapAccum += dt;
    if (this.swapAccum >= 1.15) {
      this.swapAccum = 0;
      this.sectorSwaps++;
      const pt = this.sweepCoords[this.sweepIdx % this.sweepCoords.length];
      this.sweepIdx++;
      return pt;
    }
    return null;
  }

  getStats(): StressStats {
    return {
      active: this.active,
      elapsedSec: Math.round(this.elapsedSec * 10) / 10,
      peakFrameMs: this.peakFrameMs,
      sectorSwaps: this.sectorSwaps,
      baselineHeapMb: this.baselineHeapMb,
      leakDeltaMb: this.leakDeltaMb,
      extraActors: this.extraActors,
    };
  }
}
