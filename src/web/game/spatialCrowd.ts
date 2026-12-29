// Spatial Hashing, Modular Behavior Trees & Instanced Crowd Simulation
// Renders 144 living pedestrians (5 InstancedMesh draw calls with blended walk/hurry/flee/chat/shelter poses)
// plus 28 ambient cross-street & outer-avenue vehicles obeying signals, traffic separation, and weather.

import * as THREE from 'three';

type BtStatus = 'success' | 'failure';

export type CrowdBehaviorState = 'wander' | 'chat' | 'wait_light' | 'shelter' | 'flee';

interface CrowdAgent {
  id: number;
  x: number;
  z: number;
  vx: number;
  vz: number;
  yaw: number;
  axis: 'ns' | 'ew';
  laneCoord: number; // fixed X for ns, fixed Z for ew
  dir: number; // +1 or -1
  walkSpeed: number;
  state: CrowdBehaviorState;
  stateBlend: number; // smooth animation blend 0..1
  stridePhase: number;
  panicTimer: number;
  chatTimer: number;
  scale: number;
  coatColor: THREE.Color;
  hatColor: THREE.Color;
}

interface AmbientVehicle {
  axis: 'ns' | 'ew';
  laneCoord: number;
  pos: number;
  dir: number;
  speed: number;
  maxSpeed: number;
  limitHalf: number;
  color: THREE.Color;
}

export interface ObstacleAABB {
  minX: number;
  maxX: number;
  minZ: number;
  maxZ: number;
}

// Pre-allocated math helpers — zero GC inside the render loop
const _mat4 = new THREE.Matrix4();
const _childMat = new THREE.Matrix4();
const _pos = new THREE.Vector3();
const _quat = new THREE.Quaternion();
const _euler = new THREE.Euler();
const _scale = new THREE.Vector3();
const _localPos = new THREE.Vector3();
const _localQuat = new THREE.Quaternion();
const _localEuler = new THREE.Euler();
const _localScale = new THREE.Vector3();
const _neighborsBuf: number[] = [];

const COAT_PALETTE = [
  0x4a3d33, 0x5c2f2c, 0x2f3b48, 0x5d523e, 0x33353b, 0x69452e,
  0x3d4838, 0x543a3e, 0x45403b, 0x6e5a44, 0x2a333e, 0x4d372b,
];
const CAR_PALETTE = [
  0x22262e, 0x3f1b18, 0x1e3326, 0x2c3645, 0x5a4c32, 0xc7a334, 0x34312d, 0x4a2730,
];

// Zero-allocation flat Int32Array spatial hash grid (prime bucket table + linked indices)
class ZeroGcSpatialHash {
  private readonly invCell: number;
  private readonly bucketMask = 2047; // 2048 power-of-two table
  private readonly head: Int32Array;
  private readonly next: Int32Array;

  constructor(maxItems: number, cellSize = 8.0) {
    this.invCell = 1 / cellSize;
    this.head = new Int32Array(this.bucketMask + 1);
    this.next = new Int32Array(maxItems);
    this.head.fill(-1);
  }

  private hash(cx: number, cz: number): number {
    return ((cx * 73856093) ^ (cz * 19349663)) & this.bucketMask;
  }

  clear(): void {
    this.head.fill(-1);
  }

  insert(id: number, x: number, z: number): void {
    const h = this.hash(Math.floor(x * this.invCell), Math.floor(z * this.invCell));
    this.next[id] = this.head[h];
    this.head[h] = id;
  }

  /** Visits all candidate agent IDs in the 3x3 cell neighborhood without allocating. */
  query(x: number, z: number, out: number[]): number {
    let count = 0;
    const cx = Math.floor(x * this.invCell);
    const cz = Math.floor(z * this.invCell);
    for (let dx = -1; dx <= 1; dx++) {
      for (let dz = -1; dz <= 1; dz++) {
        let id = this.head[this.hash(cx + dx, cz + dz)];
        while (id !== -1) {
          out[count++] = id;
          if (count >= 64) return count;
          id = this.next[id];
        }
      }
    }
    return count;
  }
}

export class CrowdSimulation {
  private readonly scene: THREE.Scene;
  private readonly basePedCount = 144;
  private readonly maxPedCount = 640; // pre-allocated capacity for chaos stress tests (0 extra draw calls)
  private activePedCount = 144;
  private readonly grid: ZeroGcSpatialHash;
  private readonly agents: CrowdAgent[] = [];
  private readonly vehicles: AmbientVehicle[] = [];
  private readonly stopLines = [-67.5, -22.5, 22.5, 67.5];
  private readonly aveStopLines = [-55, 0, 55];
  private coreObstacles: ObstacleAABB[] = [];
  private streamedObstacles: ObstacleAABB[] = [];

  // Instanced pedestrian rig (6 draw calls total even at 640 stress actors!)
  private readonly pedCount = 144;
  private torsoMesh: THREE.InstancedMesh;
  private headMesh: THREE.InstancedMesh;
  private leftArmMesh: THREE.InstancedMesh;
  private rightArmMesh: THREE.InstancedMesh;
  private legLMesh: THREE.InstancedMesh;
  private legRMesh: THREE.InstancedMesh;

  // Instanced ambient traffic (2 draw calls total for 28 vehicles!)
  private readonly vehCount = 28;
  private carBodyMesh: THREE.InstancedMesh;
  private carCabinMesh: THREE.InstancedMesh;
  private carLampMesh: THREE.InstancedMesh;

  private threatX = 0;
  private threatZ = 0;
  private threatTimer = 0;
  private frameIdx = 0;
  private tierCounts = { t0: 0, t1: 0, t2: 0 };

  private geos: THREE.BufferGeometry[] = [];
  private mats: THREE.Material[] = [];

  constructor(scene: THREE.Scene) {
    this.scene = scene;
    this.grid = new ZeroGcSpatialHash(this.maxPedCount, 8.0);

    // Build shared pedestrian geometries & materials
    const torsoGeo = new THREE.BoxGeometry(0.42, 0.68, 0.24);
    const headGeo = new THREE.SphereGeometry(0.145, 7, 6);
    const armGeo = new THREE.BoxGeometry(0.11, 0.52, 0.11);
    const legGeo = new THREE.BoxGeometry(0.14, 0.68, 0.14);
    this.geos.push(torsoGeo, headGeo, armGeo, legGeo);

    const coatMat = new THREE.MeshStandardMaterial({ color: 0xffffff, roughness: 0.86, metalness: 0.04 });
    const skinMat = new THREE.MeshStandardMaterial({ color: 0xc99c7c, roughness: 0.72, metalness: 0.02 });
    const pantsMat = new THREE.MeshStandardMaterial({ color: 0x262425, roughness: 0.9, metalness: 0.04 });
    this.mats.push(coatMat, skinMat, pantsMat);

    this.torsoMesh = new THREE.InstancedMesh(torsoGeo, coatMat, this.maxPedCount);
    this.headMesh = new THREE.InstancedMesh(headGeo, skinMat, this.maxPedCount);
    this.leftArmMesh = new THREE.InstancedMesh(armGeo, coatMat, this.maxPedCount);
    this.rightArmMesh = new THREE.InstancedMesh(armGeo, coatMat, this.maxPedCount);
    this.legLMesh = new THREE.InstancedMesh(legGeo, pantsMat, this.maxPedCount);
    this.legRMesh = new THREE.InstancedMesh(legGeo, pantsMat, this.maxPedCount);

    for (const im of [
      this.torsoMesh, this.headMesh, this.leftArmMesh,
      this.rightArmMesh, this.legLMesh, this.legRMesh,
    ]) {
      im.count = this.activePedCount;
      im.frustumCulled = false;
      im.castShadow = false;
      im.receiveShadow = true;
      this.scene.add(im);
    }

    // Build shared ambient vehicle geometries
    const carBodyGeo = new THREE.BoxGeometry(1.92, 0.78, 4.15);
    const carCabinGeo = new THREE.BoxGeometry(1.66, 0.62, 2.1);
    const carLampGeo = new THREE.BoxGeometry(1.55, 0.16, 0.1);
    this.geos.push(carBodyGeo, carCabinGeo, carLampGeo);

    const bodyMat = new THREE.MeshStandardMaterial({ color: 0xffffff, roughness: 0.34, metalness: 0.58 });
    const cabinMat = new THREE.MeshStandardMaterial({ color: 0x1c2026, roughness: 0.25, metalness: 0.65 });
    const lampMat = new THREE.MeshBasicMaterial({ color: 0xffe4a3 });
    this.mats.push(bodyMat, cabinMat, lampMat);

    this.carBodyMesh = new THREE.InstancedMesh(carBodyGeo, bodyMat, this.vehCount);
    this.carCabinMesh = new THREE.InstancedMesh(carCabinGeo, cabinMat, this.vehCount);
    this.carLampMesh = new THREE.InstancedMesh(carLampGeo, lampMat, this.vehCount);
    for (const im of [this.carBodyMesh, this.carCabinMesh, this.carLampMesh]) {
      im.frustumCulled = false;
      im.receiveShadow = true;
      this.scene.add(im);
    }

    this.seedAgents();
    this.seedVehicles();
  }

  private seedAgents(): void {
    const avenues = [-55, 0, 55];
    const streets = [-67.5, -22.5, 22.5, 67.5];
    for (let i = 0; i < this.maxPedCount; i++) {
      const isNs = i % 3 !== 0; // ~67% on N-S avenues, ~33% on E-W cross-streets
      const axis: 'ns' | 'ew' = isNs ? 'ns' : 'ew';
      let laneCoord: number;
      let x: number;
      let z: number;
      const side = i % 2 === 0 ? 1 : -1;
      const dir = ((i * 7) % 2 === 0) ? 1 : -1;
      const isStressRing = i >= this.basePedCount;

      if (isStressRing) {
        // Place chaos-stress actors across outer avenues & Tier 1/2 perimeter ring
        const angle = (i - this.basePedCount) * 0.137;
        const ring = 38 + ((i * 19) % 68);
        x = Math.cos(angle) * ring;
        z = Math.sin(angle) * ring;
        laneCoord = axis === 'ns' ? x : z;
      } else if (axis === 'ns') {
        const ax = avenues[i % avenues.length];
        laneCoord = ax + side * (7.3 + ((i * 13) % 10) * 0.14);
        x = laneCoord;
        z = -92 + ((i * 19.3) % 184);
      } else {
        const sz = streets[i % streets.length];
        laneCoord = sz + side * (7.2 + ((i * 11) % 10) * 0.14);
        z = laneCoord;
        x = -92 + ((i * 23.7) % 184);
      }

      const coatColor = new THREE.Color(COAT_PALETTE[i % COAT_PALETTE.length]);
      const hatColor = new THREE.Color(0x1f1b18);
      this.torsoMesh.setColorAt(i, coatColor);
      this.leftArmMesh.setColorAt(i, coatColor);
      this.rightArmMesh.setColorAt(i, coatColor);

      this.agents.push({
        id: i,
        x,
        z,
        vx: 0,
        vz: 0,
        yaw: axis === 'ns' ? (dir > 0 ? Math.PI : 0) : (dir > 0 ? Math.PI * 0.5 : -Math.PI * 0.5),
        axis,
        laneCoord,
        dir,
        walkSpeed: 1.3 + ((i * 17) % 11) * 0.08,
        state: 'wander',
        stateBlend: 0,
        stridePhase: (i * 0.91) % (Math.PI * 2),
        panicTimer: 0,
        chatTimer: 0,
        scale: 0.92 + ((i * 29) % 10) * 0.017,
        coatColor,
        hatColor,
      });
    }
    if (this.torsoMesh.instanceColor) this.torsoMesh.instanceColor.needsUpdate = true;
    if (this.leftArmMesh.instanceColor) this.leftArmMesh.instanceColor.needsUpdate = true;
    if (this.rightArmMesh.instanceColor) this.rightArmMesh.instanceColor.needsUpdate = true;
  }

  private seedVehicles(): void {
    const streets = [-67.5, -22.5, 22.5, 67.5];
    const outerAves = [-55, 55];
    for (let i = 0; i < this.vehCount; i++) {
      const ew = i < 20;
      const dir = i % 2 === 0 ? 1 : -1;
      const axis: 'ns' | 'ew' = ew ? 'ew' : 'ns';
      const baseCoord = ew ? streets[i % streets.length] : outerAves[i % outerAves.length];
      const laneCoord = baseCoord + dir * 2.9;
      const pos = -98 + ((i * 29) % 196);
      const color = new THREE.Color(CAR_PALETTE[i % CAR_PALETTE.length]);
      this.carBodyMesh.setColorAt(i, color);
      this.vehicles.push({
        axis,
        laneCoord,
        pos,
        dir,
        speed: 6.5,
        maxSpeed: ew ? 9.5 + (i % 4) * 1.1 : 10.5 + (i % 3) * 1.2,
        limitHalf: 108,
        color,
      });
    }
    if (this.carBodyMesh.instanceColor) this.carBodyMesh.instanceColor.needsUpdate = true;
  }

  setObstacles(core: ObstacleAABB[], streamed: ObstacleAABB[]): void {
    this.coreObstacles = core;
    this.streamedObstacles = streamed;
  }

  setStressMode(enabled: boolean): void {
    this.activePedCount = enabled ? this.maxPedCount : this.basePedCount;
    this.torsoMesh.count = this.activePedCount;
    this.headMesh.count = this.activePedCount;
    this.leftArmMesh.count = this.activePedCount;
    this.rightArmMesh.count = this.activePedCount;
    this.legLMesh.count = this.activePedCount;
    this.legRMesh.count = this.activePedCount;
  }

  private resolveBroadphaseAabb(a: CrowdAgent): void {
    const r = 0.55;
    for (let k = 0; k < this.coreObstacles.length; k++) {
      const b = this.coreObstacles[k];
      if (a.x + r < b.minX || a.x - r > b.maxX || a.z + r < b.minZ || a.z - r > b.maxZ) continue;
      const dxL = Math.abs(a.x - b.minX);
      const dxR = Math.abs(b.maxX - a.x);
      const dzT = Math.abs(a.z - b.minZ);
      const dzB = Math.abs(b.maxZ - a.z);
      const m = Math.min(dxL, dxR, dzT, dzB);
      if (m === dxL) a.x = b.minX - r;
      else if (m === dxR) a.x = b.maxX + r;
      else if (m === dzT) a.z = b.minZ - r;
      else a.z = b.maxZ + r;
    }
    for (let k = 0; k < this.streamedObstacles.length; k++) {
      const b = this.streamedObstacles[k];
      if (a.x + r < b.minX || a.x - r > b.maxX || a.z + r < b.minZ || a.z - r > b.maxZ) continue;
      const dxL = Math.abs(a.x - b.minX);
      const dxR = Math.abs(b.maxX - a.x);
      const dzT = Math.abs(a.z - b.minZ);
      const dzB = Math.abs(b.maxZ - a.z);
      const m = Math.min(dxL, dxR, dzT, dzB);
      if (m === dxL) a.x = b.minX - r;
      else if (m === dxR) a.x = b.maxX + r;
      else if (m === dzT) a.z = b.minZ - r;
      else a.z = b.maxZ + r;
    }
  }

  alertGunfire(x: number, z: number, radius = 34): void {
    this.threatX = x;
    this.threatZ = z;
    this.threatTimer = 4.5;
    const rSq = radius * radius;
    for (let i = 0; i < this.activePedCount; i++) {
      const a = this.agents[i];
      const dx = a.x - x;
      const dz = a.z - z;
      if (dx * dx + dz * dz < rSq) {
        a.panicTimer = 4.0 + (i % 5) * 0.65;
        a.chatTimer = 0;
      }
    }
  }

  // Modular Behavior Tree node evaluators (Selector -> Priority Subtrees)
  private btCheckThreat(a: CrowdAgent, playerX: number, playerZ: number, wantedLevel: number): BtStatus {
    if (a.panicTimer > 0) {
      a.state = 'flee';
      return 'success';
    }
    if (wantedLevel >= 2) {
      const dx = a.x - playerX;
      const dz = a.z - playerZ;
      if (dx * dx + dz * dz < 22 * 22) {
        this.threatX = playerX;
        this.threatZ = playerZ;
        a.panicTimer = 3.2;
        a.state = 'flee';
        return 'success';
      }
    }
    return 'failure';
  }

  private btCheckCrosswalkWait(a: CrowdAgent, nsSignal: 'green' | 'yellow' | 'red', ewGreen: boolean): BtStatus {
    if (a.axis === 'ns' && !ewGreen) {
      for (let s = 0; s < this.stopLines.length; s++) {
        const d = (this.stopLines[s] - a.z) * a.dir;
        if (d > 5.8 && d < 8.4) {
          a.state = 'wait_light';
          return 'success';
        }
      }
    } else if (a.axis === 'ew' && nsSignal !== 'red') {
      for (let s = 0; s < this.aveStopLines.length; s++) {
        const d = (this.aveStopLines[s] - a.x) * a.dir;
        if (d > 5.8 && d < 8.4) {
          a.state = 'wait_light';
          return 'success';
        }
      }
    }
    return 'failure';
  }

  private btCheckRainShelter(a: CrowdAgent, rainIntensity: number): BtStatus {
    if (rainIntensity > 0.48) {
      a.state = 'shelter';
      return 'success';
    }
    return 'failure';
  }

  private btCheckSocialChat(a: CrowdAgent): BtStatus {
    if (a.chatTimer > 0) {
      a.state = 'chat';
      return 'success';
    }
    return 'failure';
  }

  update(params: {
    dt: number;
    playerX: number;
    playerZ: number;
    camX?: number;
    camZ?: number;
    wantedLevel: number;
    nsSignal: 'green' | 'yellow' | 'red';
    ewGreen: boolean;
    rainIntensity: number;
  }): void {
    const { dt, playerX, playerZ, wantedLevel, nsSignal, ewGreen, rainIntensity } = params;
    const camX = params.camX ?? playerX;
    const camZ = params.camZ ?? playerZ;
    this.frameIdx = (this.frameIdx + 1) & 1023;
    if (this.threatTimer > 0) this.threatTimer -= dt;

    // 1. Rebuild zero-allocation flat Int32 spatial hash grid for active pedestrians
    this.grid.clear();
    for (let i = 0; i < this.activePedCount; i++) {
      const a = this.agents[i];
      this.grid.insert(i, a.x, a.z);
    }

    // 2. Tick Modular Behavior Trees & steering across distance-based LOD tiers:
    //    Tier 0 (<36m): full BT + RVO/boids spatial-hash separation + AABB broadphase
    //    Tier 1 (<74m): kinematic lane move + lightweight RVO separation + AABB broadphase
    //    Tier 2 (>=74m): amortized update every 4th frame with 4x dt
    const t0Sq = 36 * 36;
    const t1Sq = 74 * 74;
    let cT0 = 0;
    let cT1 = 0;
    let cT2 = 0;
    let anyPedMatrixDirty = false;
    const weatherSpeedMult = 1.0 + rainIntensity * 0.42;
    for (let i = 0; i < this.activePedCount; i++) {
      const a = this.agents[i];
      const cdx = a.x - camX;
      const cdz = a.z - camZ;
      const camDistSq = cdx * cdx + cdz * cdz;
      const tier = camDistSq < t0Sq ? 0 : camDistSq < t1Sq ? 1 : 2;
      if (tier === 0) cT0++;
      else if (tier === 1) cT1++;
      else cT2++;

      if (tier === 2 && ((i + this.frameIdx) & 3) !== 0) {
        continue;
      }
      const stepDt = tier === 2 ? dt * 4 : dt;
      anyPedMatrixDirty = true;

      if (a.panicTimer > 0) a.panicTimer -= stepDt;
      if (a.chatTimer > 0) a.chatTimer -= stepDt;

      // Priority Selector Tree
      if (this.btCheckThreat(a, playerX, playerZ, wantedLevel) === 'failure') {
        if (this.btCheckCrosswalkWait(a, nsSignal, ewGreen) === 'failure') {
          if (this.btCheckRainShelter(a, rainIntensity) === 'failure') {
            if (this.btCheckSocialChat(a) === 'failure') {
              a.state = 'wander';
            }
          }
        }
      }

      // Compute desired velocity from active behavior leaf
      let tx = 0;
      let tz = 0;
      let strideMult = 1.0;

      if (a.state === 'flee') {
        const fx = a.x - this.threatX;
        const fz = a.z - this.threatZ;
        const fl = Math.hypot(fx, fz) || 1;
        const spd = a.walkSpeed * 2.55;
        tx = (fx / fl) * spd;
        tz = (fz / fl) * spd;
        strideMult = 2.15;
      } else if (a.state === 'wait_light' || a.state === 'chat') {
        tx = 0;
        tz = 0;
        strideMult = 0;
      } else {
        const spd = a.walkSpeed * (a.state === 'shelter' ? weatherSpeedMult * 1.15 : 1.0);
        if (a.axis === 'ns') {
          tz = a.dir * spd;
          tx = (a.laneCoord - a.x) * 1.4;
        } else {
          tx = a.dir * spd;
          tz = (a.laneCoord - a.z) * 1.4;
        }
        strideMult = a.state === 'shelter' ? 1.38 : 1.0;
      }

      // Zero-GC spatial hash RVO/boids separation + predictive velocity-obstacle sidestep (Tier 0 & 1)
      let sepX = 0;
      let sepZ = 0;
      if (tier <= 1) {
        const nCount = this.grid.query(a.x, a.z, _neighborsBuf);
        const maxChecks = tier === 0 ? nCount : Math.min(nCount, 8);
        for (let k = 0; k < maxChecks; k++) {
          const nid = _neighborsBuf[k];
          if (nid === i) continue;
          const o = this.agents[nid];
          const dx = a.x - o.x;
          const dz = a.z - o.z;
          const dSq = dx * dx + dz * dz;
          if (dSq > 0.001 && dSq < 6.25) {
            const d = Math.sqrt(dSq);
            const invD = 1 / d;
            const nx = dx * invD;
            const nz = dz * invD;
            if (d < 1.65) {
              const push = (1.65 - d) * 2.05;
              sepX += nx * push;
              sepZ += nz * push;
            } else {
              // RVO-style predictive sidestep when closing velocity points head-on
              const rvx = a.vx - o.vx;
              const rvz = a.vz - o.vz;
              const closing = -(rvx * nx + rvz * nz);
              if (closing > 0.25) {
                const sidePush = closing * (1.0 - d / 2.5) * 0.85;
                // Perpendicular lateral nudge to pass cleanly right/left
                sepX += -nz * sidePush;
                sepZ += nx * sidePush;
              }
            }
            if (
              tier === 0 &&
              a.state === 'wander' &&
              dSq >= 2.25 &&
              dSq < 5.5 &&
              ((i + nid) % 47 === 0) &&
              rainIntensity < 0.25 &&
              Math.random() < stepDt * 0.08
            ) {
              a.chatTimer = 3.0;
              o.chatTimer = 3.0;
            }
          }
        }
      }

      // Smooth steering & player bubble avoidance
      const pdx = a.x - playerX;
      const pdz = a.z - playerZ;
      const pdSq = pdx * pdx + pdz * pdz;
      if (tier <= 1 && pdSq > 0.001 && pdSq < 5.2) {
        const pd = Math.sqrt(pdSq);
        sepX += (pdx / pd) * (2.28 - pd) * 2.6;
        sepZ += (pdz / pd) * (2.28 - pd) * 2.6;
      }

      a.vx = THREE.MathUtils.damp(a.vx, tx + sepX, 6.0, stepDt);
      a.vz = THREE.MathUtils.damp(a.vz, tz + sepZ, 6.0, stepDt);
      a.x += a.vx * stepDt;
      a.z += a.vz * stepDt;

      // Broadphase AABB resolution against core & streamed perimeter city blocks
      if (tier <= 1) {
        this.resolveBroadphaseAabb(a);
      }

      // Wrap / bounce cleanly at city bounds
      if (Math.abs(a.x) > 102) {
        a.x = Math.sign(a.x) * 102;
        if (a.axis === 'ew') a.dir *= -1;
      }
      if (Math.abs(a.z) > 102) {
        a.z = Math.sign(a.z) * 102;
        if (a.axis === 'ns') a.dir *= -1;
      }

      const speed = Math.hypot(a.vx, a.vz);
      if (speed > 0.22) {
        const targetYaw = Math.atan2(a.vx, a.vz);
        let diff = targetYaw - a.yaw;
        while (diff > Math.PI) diff -= Math.PI * 2;
        while (diff < -Math.PI) diff += Math.PI * 2;
        a.yaw += diff * Math.min(1, stepDt * 8.5);
      }

      // Blend animation weight smoothly for gait/pose transitions
      const targetBlend = a.state === 'flee' ? 1.0 : a.state === 'shelter' ? 0.65 : speed > 0.2 ? 0.35 : 0.0;
      a.stateBlend = THREE.MathUtils.damp(a.stateBlend, targetBlend, 7.0, stepDt);
      a.stridePhase += stepDt * (2.2 + speed * 2.4) * Math.max(0.25, strideMult);

      // Write instanced skeletal/limb matrices
      const s = a.scale;
      const swing = Math.sin(a.stridePhase) * (0.12 + a.stateBlend * 0.62);
      const bob = Math.abs(Math.cos(a.stridePhase)) * (0.01 + a.stateBlend * 0.055);
      const hunch = a.state === 'shelter' ? 0.16 : a.state === 'flee' ? 0.22 : 0.0;

      _pos.set(a.x, 0.14 + bob, a.z);
      _euler.set(0, a.yaw, 0);
      _quat.setFromEuler(_euler);
      _scale.setScalar(s);
      _mat4.compose(_pos, _quat, _scale);

      // Torso
      _localPos.set(0, 1.06, 0);
      _localEuler.set(hunch, 0, 0);
      _localQuat.setFromEuler(_localEuler);
      _localScale.set(1, 1, 1);
      _childMat.compose(_localPos, _localQuat, _localScale).premultiply(_mat4);
      this.torsoMesh.setMatrixAt(i, _childMat);

      // Head
      _localPos.set(0, 1.56, hunch * 0.22);
      _localEuler.set(hunch * 0.5, 0, 0);
      _localQuat.setFromEuler(_localEuler);
      _childMat.compose(_localPos, _localQuat, _localScale).premultiply(_mat4);
      this.headMesh.setMatrixAt(i, _childMat);

      // Left / Right arms (hurry/flee raise slightly; rain shelter tucks inward)
      const armRaise = a.state === 'shelter' ? -0.45 : a.state === 'flee' ? -0.85 : 0;
      _localPos.set(-0.27, 1.12, 0);
      _localEuler.set(swing * 0.9 + armRaise, 0, 0.08);
      _localQuat.setFromEuler(_localEuler);
      _childMat.compose(_localPos, _localQuat, _localScale).premultiply(_mat4);
      this.leftArmMesh.setMatrixAt(i, _childMat);

      _localPos.set(0.27, 1.12, 0);
      _localEuler.set(-swing * 0.9 + armRaise, 0, -0.08);
      _localQuat.setFromEuler(_localEuler);
      _childMat.compose(_localPos, _localQuat, _localScale).premultiply(_mat4);
      this.rightArmMesh.setMatrixAt(i, _childMat);

      // Left / Right legs
      _localPos.set(-0.11, 0.36, 0);
      _localEuler.set(-swing * 0.85, 0, 0);
      _localQuat.setFromEuler(_localEuler);
      _childMat.compose(_localPos, _localQuat, _localScale).premultiply(_mat4);
      this.legLMesh.setMatrixAt(i, _childMat);

      _localPos.set(0.11, 0.36, 0);
      _localEuler.set(swing * 0.85, 0, 0);
      _localQuat.setFromEuler(_localEuler);
      _childMat.compose(_localPos, _localQuat, _localScale).premultiply(_mat4);
      this.legRMesh.setMatrixAt(i, _childMat);
    }

    this.tierCounts.t0 = cT0;
    this.tierCounts.t1 = cT1;
    this.tierCounts.t2 = cT2;

    if (anyPedMatrixDirty) {
      this.torsoMesh.instanceMatrix.needsUpdate = true;
      this.headMesh.instanceMatrix.needsUpdate = true;
      this.leftArmMesh.instanceMatrix.needsUpdate = true;
      this.rightArmMesh.instanceMatrix.needsUpdate = true;
      this.legLMesh.instanceMatrix.needsUpdate = true;
      this.legRMesh.instanceMatrix.needsUpdate = true;
    }

    // 3. Tick 28 instanced ambient cross-street / outer-avenue vehicles
    const stormSlow = 1.0 - rainIntensity * 0.24;
    for (let i = 0; i < this.vehicles.length; i++) {
      const v = this.vehicles[i];
      let stop = false;

      // Traffic signal check
      if (v.axis === 'ew' && !ewGreen) {
        for (let s = 0; s < this.aveStopLines.length; s++) {
          const dist = (this.aveStopLines[s] - v.pos) * v.dir;
          if (dist > 7.5 && dist < 13.5) { stop = true; break; }
        }
      } else if (v.axis === 'ns' && nsSignal !== 'green') {
        for (let s = 0; s < this.stopLines.length; s++) {
          const dist = (this.stopLines[s] - v.pos) * v.dir;
          if (dist > 7.5 && dist < 13.5) { stop = true; break; }
        }
      }

      // Same-lane vehicle spacing check
      for (let j = 0; j < this.vehicles.length; j++) {
        if (i === j) continue;
        const o = this.vehicles[j];
        if (o.axis !== v.axis || o.dir !== v.dir || Math.abs(o.laneCoord - v.laneCoord) > 1.5) continue;
        const gap = (o.pos - v.pos) * v.dir;
        if (gap > 0 && gap < 9.5) { stop = true; break; }
      }

      // Yield to player in lane
      const vx = v.axis === 'ew' ? v.pos : v.laneCoord;
      const vz = v.axis === 'ew' ? v.laneCoord : v.pos;
      const dxP = playerX - vx;
      const dzP = playerZ - vz;
      const fwdDist = v.axis === 'ew' ? dxP * v.dir : dzP * v.dir;
      const latDist = v.axis === 'ew' ? Math.abs(dzP) : Math.abs(dxP);
      if (latDist < 2.8 && fwdDist > 1.5 && fwdDist < 10.5) stop = true;

      v.speed = THREE.MathUtils.damp(v.speed, stop ? 0 : v.maxSpeed * stormSlow, stop ? 6.5 : 2.8, dt);
      v.pos += v.dir * v.speed * dt;
      if (v.pos > v.limitHalf) v.pos = -v.limitHalf;
      if (v.pos < -v.limitHalf) v.pos = v.limitHalf;

      const yaw = v.axis === 'ew'
        ? (v.dir > 0 ? Math.PI * 0.5 : -Math.PI * 0.5)
        : (v.dir > 0 ? 0 : Math.PI);

      _pos.set(v.axis === 'ew' ? v.pos : v.laneCoord, 0.52, v.axis === 'ew' ? v.laneCoord : v.pos);
      _euler.set(0, yaw, 0);
      _quat.setFromEuler(_euler);
      _scale.set(1, 1, 1);
      _mat4.compose(_pos, _quat, _scale);
      this.carBodyMesh.setMatrixAt(i, _mat4);

      _localPos.set(0, 0.62, -0.18);
      _localQuat.identity();
      _localScale.set(1, 1, 1);
      _childMat.compose(_localPos, _localQuat, _localScale).premultiply(_mat4);
      this.carCabinMesh.setMatrixAt(i, _childMat);

      _localPos.set(0, -0.05, 2.08);
      _childMat.compose(_localPos, _localQuat, _localScale).premultiply(_mat4);
      this.carLampMesh.setMatrixAt(i, _childMat);
    }
    this.carBodyMesh.instanceMatrix.needsUpdate = true;
    this.carCabinMesh.instanceMatrix.needsUpdate = true;
    this.carLampMesh.instanceMatrix.needsUpdate = true;
  }

  getActiveCounts(): { pedestrians: number; vehicles: number } {
    return { pedestrians: this.activePedCount, vehicles: this.vehCount };
  }

  getTierCounts(): { t0: number; t1: number; t2: number } {
    return this.tierCounts;
  }

  dispose(): void {
    const meshes = [
      this.torsoMesh, this.headMesh, this.leftArmMesh,
      this.rightArmMesh, this.legLMesh, this.legRMesh,
      this.carBodyMesh, this.carCabinMesh, this.carLampMesh,
    ];
    for (const m of meshes) this.scene.remove(m);
    for (const g of this.geos) g.dispose();
    for (const m of this.mats) m.dispose();
  }
}
