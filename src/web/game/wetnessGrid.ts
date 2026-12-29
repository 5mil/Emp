// Dynamic 2D World-Space Weather & Wetness Propagation Grid
// Updates a lightweight 32x32 DataTexture on fixed 60Hz ticks with localized rain bands,
// building-eave canopy shelter, drainage puddles, and drying. Sampled directly inside
// applyDynamicWetnessShader() with zero extra draw calls.

import * as THREE from 'three';

export interface WetnessObstacleAABB {
  minX: number;
  maxX: number;
  minZ: number;
  maxZ: number;
}

export class DynamicWetnessGrid {
  readonly size = 32;
  readonly worldMin = -120;
  readonly worldSpan = 240;
  readonly invSpan = 1 / 240;
  readonly texture: THREE.DataTexture;
  readonly boundsVec: THREE.Vector4;

  // Packed RGBA Uint8Array backing the DataTexture:
  // R = wetness (0..255), G = puddle depth (0..255), B = canopy/eave shelter (0..255), A = 255
  private readonly pixels: Uint8Array<ArrayBuffer>;
  private readonly wetFloat: Float32Array;
  private readonly puddleFloat: Float32Array;
  private readonly basinFloat: Float32Array;
  private readonly shelterFloat: Float32Array;
  private tickCounter = 0;
  private meanWetness = 0.62;
  private meanPuddle = 0.34;

  constructor(initialWetness = 0.62) {
    const n = this.size * this.size;
    this.pixels = new Uint8Array(n * 4);
    this.wetFloat = new Float32Array(n);
    this.puddleFloat = new Float32Array(n);
    this.basinFloat = new Float32Array(n);
    this.shelterFloat = new Float32Array(n);

    // Deterministic street drainage basins (low areas collect deeper puddles)
    for (let z = 0; z < this.size; z++) {
      for (let x = 0; x < this.size; x++) {
        const i = z * this.size + x;
        const h1 = Math.sin(x * 0.72 + z * 0.41) * 0.5 + 0.5;
        const h2 = Math.cos(x * 1.15 - z * 0.87) * 0.5 + 0.5;
        const basin = Math.min(1, Math.max(0, (h1 * 0.6 + h2 * 0.4) * 1.15 - 0.12));
        this.basinFloat[i] = basin;
        this.wetFloat[i] = initialWetness;
        this.puddleFloat[i] = Math.max(0, (initialWetness - 0.25) * basin * 0.9);
        this.shelterFloat[i] = 0;

        const p = i * 4;
        this.pixels[p] = Math.round(this.wetFloat[i] * 255);
        this.pixels[p + 1] = Math.round(this.puddleFloat[i] * 255);
        this.pixels[p + 2] = 0;
        this.pixels[p + 3] = 255;
      }
    }

    this.texture = new THREE.DataTexture(
      this.pixels,
      this.size,
      this.size,
      THREE.RGBAFormat,
      THREE.UnsignedByteType
    );
    this.texture.minFilter = THREE.LinearFilter;
    this.texture.magFilter = THREE.LinearFilter;
    this.texture.wrapS = THREE.ClampToEdgeWrapping;
    this.texture.wrapT = THREE.ClampToEdgeWrapping;
    this.texture.generateMipmaps = false;
    this.texture.needsUpdate = true;

    this.boundsVec = new THREE.Vector4(this.worldMin, this.worldMin, this.invSpan, this.invSpan);
    this.meanWetness = initialWetness;
  }

  /** Marks building footprints and eave margins so sheltered strips wet more slowly. */
  seedCanopy(aabbs: WetnessObstacleAABB[]): void {
    const cellSize = this.worldSpan / this.size;
    this.shelterFloat.fill(0);
    for (let k = 0; k < aabbs.length; k++) {
      const b = aabbs[k];
      const pad = 2.6;
      const x0 = Math.max(0, Math.floor((b.minX - pad - this.worldMin) / cellSize));
      const x1 = Math.min(this.size - 1, Math.floor((b.maxX + pad - this.worldMin) / cellSize));
      const z0 = Math.max(0, Math.floor((b.minZ - pad - this.worldMin) / cellSize));
      const z1 = Math.min(this.size - 1, Math.floor((b.maxZ + pad - this.worldMin) / cellSize));
      for (let z = z0; z <= z1; z++) {
        for (let x = x0; x <= x1; x++) {
          const wx = this.worldMin + (x + 0.5) * cellSize;
          const wz = this.worldMin + (z + 0.5) * cellSize;
          const inside = wx >= b.minX && wx <= b.maxX && wz >= b.minZ && wz <= b.maxZ;
          const i = z * this.size + x;
          const val = inside ? 0.92 : 0.45;
          if (val > this.shelterFloat[i]) this.shelterFloat[i] = val;
        }
      }
    }
    for (let i = 0; i < this.size * this.size; i++) {
      this.pixels[i * 4 + 2] = Math.round(this.shelterFloat[i] * 255);
    }
    this.texture.needsUpdate = true;
  }

  /** Advances wetness accumulation and localized rain bands on fixed 60Hz ticks. */
  step(fixedDt: number, rainIntensity: number, windStrength: number, elapsedSec: number): void {
    this.tickCounter++;
    const stepMul = 1.0;
    const isRain = rainIntensity > 0.04;
    const windOffX = elapsedSec * (0.35 + windStrength * 0.9);
    const windOffZ = elapsedSec * (0.2 + windStrength * 0.45);
    const dryRate = (0.012 + windStrength * 0.018) * fixedDt * stepMul;

    let wetSum = 0;
    let pudSum = 0;
    let exposedCount = 0;
    const n = this.size;

    for (let z = 0; z < n; z++) {
      const fz = z * 0.34 - windOffZ;
      for (let x = 0; x < n; x++) {
        const i = z * n + x;
        const sh = this.shelterFloat[i];
        const exposure = 1.0 - sh * 0.72;

        // Moving localized rain squall wave (0.65..1.25 modulation)
        const squall = 0.92 + 0.32 * Math.sin(x * 0.31 + windOffX + Math.cos(fz) * 1.4);
        const cellRain = isRain ? rainIntensity * squall * exposure : 0;

        let w = this.wetFloat[i];
        if (cellRain > 0.01) {
          w += cellRain * 0.075 * fixedDt;
        } else {
          w -= dryRate * (0.55 + exposure * 0.65);
        }
        w = Math.max(0.05, Math.min(1.0, w));
        this.wetFloat[i] = w;

        // Puddles fill in low drainage basins where wetness exceeds 0.32
        const basin = this.basinFloat[i];
        const targetPuddle = Math.max(0, (w - 0.30) * 1.35 * basin * exposure);
        let p = this.puddleFloat[i];
        const pRate = targetPuddle > p ? 0.065 : 0.018;
        p += (targetPuddle - p) * Math.min(1, pRate * fixedDt * 4);
        p = Math.max(0, Math.min(1, p));
        this.puddleFloat[i] = p;

        if (sh < 0.6) {
          wetSum += w;
          pudSum += p;
          exposedCount++;
        }

        // Pack into RGBA texture buffer (zero allocations)
        const o = i * 4;
        this.pixels[o] = (w * 255) | 0;
        this.pixels[o + 1] = (p * 255) | 0;
      }
    }

    if (exposedCount > 0) {
      this.meanWetness = wetSum / exposedCount;
      this.meanPuddle = pudSum / exposedCount;
    }

    // Upload DataTexture at ~10Hz (every 6th 60Hz tick) to minimize GPU driver churn
    if (this.tickCounter % 6 === 0) {
      this.texture.needsUpdate = true;
    }
  }

  /** Forces grid toward a manual slider override while preserving basin & shelter patterns. */
  applyOverride(wetness: number): void {
    const clamped = Math.max(0, Math.min(1, wetness));
    for (let i = 0; i < this.size * this.size; i++) {
      const exposure = 1.0 - this.shelterFloat[i] * 0.55;
      const w = Math.max(0, Math.min(1, clamped * (0.6 + 0.4 * exposure)));
      const p = Math.max(0, Math.min(1, (w - 0.25) * 1.3 * this.basinFloat[i] * exposure));
      this.wetFloat[i] = w;
      this.puddleFloat[i] = p;
      const o = i * 4;
      this.pixels[o] = (w * 255) | 0;
      this.pixels[o + 1] = (p * 255) | 0;
    }
    this.meanWetness = clamped;
    this.texture.needsUpdate = true;
  }

  /** Zero-allocation point query used at vehicle wheel contact patches. */
  sampleAt(wx: number, wz: number): { wetness: number; puddle: number; shelter: number } {
    const u = Math.max(0, Math.min(1, (wx - this.worldMin) * this.invSpan));
    const v = Math.max(0, Math.min(1, (wz - this.worldMin) * this.invSpan));
    const gx = Math.min(this.size - 1, Math.floor(u * this.size));
    const gz = Math.min(this.size - 1, Math.floor(v * this.size));
    const i = gz * this.size + gx;
    return {
      wetness: this.wetFloat[i],
      puddle: this.puddleFloat[i],
      shelter: this.shelterFloat[i],
    };
  }

  getMeanWetness(): number {
    return this.meanWetness;
  }

  getMeanPuddle(): number {
    return this.meanPuddle;
  }

  dispose(): void {
    this.texture.dispose();
  }
}
