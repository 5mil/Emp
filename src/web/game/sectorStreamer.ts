// Main-Thread O(1) Spatial-Hash Sector Streamer
// Dispatches sector requests to sectorWorker.ts and mounts returned zero-copy ArrayBuffers
// without stalling the 33ms render budget.

import * as THREE from 'three';

interface SectorWorkerMsg {
  type: 'sector_ready';
  key: string;
  sx: number;
  sz: number;
  positions: Float32Array;
  normals: Float32Array;
  colors: Float32Array;
  aabbs: Float32Array;
  buildingCount: number;
}

export interface StreamedBlockAABB {
  minX: number;
  maxX: number;
  minZ: number;
  maxZ: number;
}

export interface SectorStreamerStats {
  loadedSectors: number;
  pendingSectors: number;
  transferredKb: number;
  workerActive: boolean;
  blockAabbs: number;
}

export class SectorStreamer {
  private readonly scene: THREE.Scene;
  private readonly sectorSize = 68;
  private readonly loadRadius = 3;
  private readonly unloadRadius = 4;

  private worker: Worker | null = null;
  private readonly loaded = new Map<string, THREE.Mesh | null>();
  private readonly sectorAabbs = new Map<string, StreamedBlockAABB[]>();
  private readonly flatAabbs: StreamedBlockAABB[] = [];
  private readonly pending = new Set<string>();
  private readonly mat: THREE.MeshStandardMaterial;

  private lastSx = 9999;
  private lastSz = 9999;
  private transferredBytes = 0;
  obstacleVersion = 0;

  constructor(scene: THREE.Scene) {
    this.scene = scene;
    this.mat = new THREE.MeshStandardMaterial({
      vertexColors: true,
      roughness: 0.92,
      metalness: 0.06,
      envMapIntensity: 0.72,
    });

    try {
      this.worker = new Worker(new URL('./sectorWorker.ts', import.meta.url), { type: 'module' });
      this.worker.onmessage = (evt: MessageEvent<SectorWorkerMsg>) => {
        const msg = evt.data;
        if (!msg || msg.type !== 'sector_ready') return;
        this.pending.delete(msg.key);
        if (this.loaded.has(msg.key)) return;

        this.transferredBytes +=
          msg.positions.byteLength +
          msg.normals.byteLength +
          msg.colors.byteLength +
          (msg.aabbs ? msg.aabbs.byteLength : 0);

        if (msg.buildingCount === 0 || msg.positions.length === 0) {
          this.loaded.set(msg.key, null);
          return;
        }

        const geo = new THREE.BufferGeometry();
        geo.setAttribute('position', new THREE.BufferAttribute(msg.positions, 3));
        geo.setAttribute('normal', new THREE.BufferAttribute(msg.normals, 3));
        geo.setAttribute('color', new THREE.BufferAttribute(msg.colors, 3));
        geo.computeBoundingSphere();

        const mesh = new THREE.Mesh(geo, this.mat);
        mesh.castShadow = false;
        mesh.receiveShadow = false;
        this.scene.add(mesh);
        this.loaded.set(msg.key, mesh);

        if (msg.aabbs && msg.aabbs.length >= 4) {
          const list: StreamedBlockAABB[] = [];
          for (let i = 0; i < msg.aabbs.length; i += 4) {
            list.push({
              minX: msg.aabbs[i],
              maxX: msg.aabbs[i + 1],
              minZ: msg.aabbs[i + 2],
              maxZ: msg.aabbs[i + 3],
            });
          }
          this.sectorAabbs.set(msg.key, list);
          this.rebuildFlatAabbs();
        }
      };
    } catch {
      this.worker = null;
    }
  }

  private keyOf(sx: number, sz: number): string {
    return `${sx},${sz}`;
  }

  update(playerX: number, playerZ: number): void {
    if (!this.worker) return;
    const sx = Math.round(playerX / this.sectorSize);
    const sz = Math.round(playerZ / this.sectorSize);
    if (sx === this.lastSx && sz === this.lastSz) return;
    this.lastSx = sx;
    this.lastSz = sz;

    // 1. Request missing perimeter sectors inside O(1) spatial hash window
    for (let dx = -this.loadRadius; dx <= this.loadRadius; dx++) {
      for (let dz = -this.loadRadius; dz <= this.loadRadius; dz++) {
        const nx = sx + dx;
        const nz = sz + dz;
        const key = this.keyOf(nx, nz);
        if (this.loaded.has(key) || this.pending.has(key)) continue;
        this.pending.add(key);
        this.worker.postMessage({
          type: 'generate',
          key,
          sx: nx,
          sz: nz,
          sectorSize: this.sectorSize,
        });
      }
    }

    // 2. Unload & free VRAM buffers for sectors beyond hysteresis ring
    let unloadedAny = false;
    this.loaded.forEach((mesh, key) => {
      const [kx, kz] = key.split(',').map(Number);
      if (Math.abs(kx - sx) > this.unloadRadius || Math.abs(kz - sz) > this.unloadRadius) {
        if (mesh) {
          this.scene.remove(mesh);
          mesh.geometry.dispose();
        }
        this.loaded.delete(key);
        if (this.sectorAabbs.delete(key)) unloadedAny = true;
      }
    });
    if (unloadedAny) this.rebuildFlatAabbs();
  }

  private rebuildFlatAabbs(): void {
    this.flatAabbs.length = 0;
    this.sectorAabbs.forEach((arr) => {
      for (let i = 0; i < arr.length; i++) this.flatAabbs.push(arr[i]);
    });
    this.obstacleVersion++;
  }

  getStreamedAabbs(): StreamedBlockAABB[] {
    return this.flatAabbs;
  }

  getStats(): SectorStreamerStats {
    let activeMeshes = 0;
    this.loaded.forEach((m) => { if (m) activeMeshes++; });
    return {
      loadedSectors: activeMeshes,
      pendingSectors: this.pending.size,
      transferredKb: Math.round(this.transferredBytes / 1024),
      workerActive: this.worker !== null,
      blockAabbs: this.flatAabbs.length,
    };
  }

  dispose(): void {
    this.worker?.terminate();
    this.worker = null;
    this.loaded.forEach((mesh) => {
      if (mesh) {
        this.scene.remove(mesh);
        mesh.geometry.dispose();
      }
    });
    this.loaded.clear();
    this.sectorAabbs.clear();
    this.flatAabbs.length = 0;
    this.pending.clear();
    this.mat.dispose();
  }
}
