// Open-World Streaming, Frustum Culling, Meshlet Detail Tiers, HLOD Proxy Switching,
// Interior Streaming, VRAM Tracker & 33ms Frame Budget Governor for WebGL.

import * as THREE from 'three';

export type LodTier = 'culled' | 'hlod' | 'core' | 'detail';

export interface StreamedCell {
  id: string;
  center: THREE.Vector3;
  radius: number;
  sphere: THREE.Sphere;
  coreGroup: THREE.Object3D;
  detailGroup: THREE.Object3D | null;
  hlodProxy: THREE.Object3D | null;
  isInterior?: boolean;
  heroPinned?: boolean;
  tier: LodTier;
}

export interface BudgetRecommendation {
  frameMsEma: number;
  qualityScale: number; // 0.65 .. 1.0
  cloudSteps: number; // 3 .. 6
  bloomEnabled: boolean;
  culledCells: number;
  hlodCells: number;
  detailCells: number;
  geometries: number;
  textures: number;
}

const _projScreenMatrix = new THREE.Matrix4();
const _frustum = new THREE.Frustum();

export class WorldStreamingManager {
  private readonly cells: StreamedCell[] = [];
  private readonly hlodProxies: THREE.Object3D[] = [];
  private readonly proxyGeo = new THREE.BoxGeometry(1, 1, 1);

  private frameIdx = 0;
  private lastCamPos = new THREE.Vector3(9999, 9999, 9999);
  private lastCamDir = new THREE.Vector3();
  private camDir = new THREE.Vector3();

  // Rolling EMA frame budget governor targeting 33.3ms (30fps floor / 60fps headroom)
  private frameMsEma = 16.6;
  private qualityScale = 1.0;
  private lastRec: BudgetRecommendation = {
    frameMsEma: 16.6,
    qualityScale: 1.0,
    cloudSteps: 6,
    bloomEnabled: true,
    culledCells: 0,
    hlodCells: 0,
    detailCells: 0,
    geometries: 0,
    textures: 0,
  };

  // Hysteresis distance thresholds (meters) prevent popping near boundaries
  private readonly detailEnterSq = 76 * 76;
  private readonly detailExitSq = 86 * 86;
  private readonly coreEnterSq = 132 * 132;
  private readonly coreExitSq = 148 * 148;
  private readonly interiorEnterSq = 40 * 40;
  private readonly interiorExitSq = 48 * 48;

  registerBuildingBlock(params: {
    id: string;
    x: number;
    z: number;
    w: number;
    d: number;
    h: number;
    coreGroup: THREE.Object3D;
    detailGroup: THREE.Object3D | null;
    proxyColor: number;
    scene: THREE.Scene;
    heroPinned?: boolean;
  }): void {
    const center = new THREE.Vector3(params.x, params.h * 0.5, params.z);
    const radius = Math.hypot(params.w * 0.5, params.h * 0.5, params.d * 0.5) + 4.5;

    // Single lightweight HLOD proxy mesh per distant city block (zero detail meshlets)
    const proxyMat = new THREE.MeshStandardMaterial({
      color: params.proxyColor,
      roughness: 0.92,
      metalness: 0.04,
      emissive: new THREE.Color(0x523920),
      emissiveIntensity: 0.14,
    });
    const proxy = new THREE.Mesh(this.proxyGeo, proxyMat);
    proxy.scale.set(params.w, params.h, params.d);
    proxy.position.set(params.x, params.h * 0.5, params.z);
    proxy.visible = false;
    proxy.castShadow = false;
    proxy.receiveShadow = false;
    params.scene.add(proxy);
    this.hlodProxies.push(proxy);

    this.cells.push({
      id: params.id,
      center,
      radius,
      sphere: new THREE.Sphere(center, radius),
      coreGroup: params.coreGroup,
      detailGroup: params.detailGroup,
      hlodProxy: proxy,
      heroPinned: params.heroPinned,
      tier: 'detail',
    });
  }

  registerInteriorCell(params: {
    id: string;
    x: number;
    y: number;
    z: number;
    radius: number;
    group: THREE.Object3D;
  }): void {
    const center = new THREE.Vector3(params.x, params.y, params.z);
    this.cells.push({
      id: params.id,
      center,
      radius: params.radius,
      sphere: new THREE.Sphere(center, params.radius),
      coreGroup: params.group,
      detailGroup: null,
      hlodProxy: null,
      isInterior: true,
      tier: 'detail',
    });
  }

  update(camera: THREE.PerspectiveCamera, rawDt: number, renderer: THREE.WebGLRenderer): BudgetRecommendation {
    this.frameIdx++;

    // Smooth rolling frame time EMA (clamped to ignore tab-background spikes)
    const frameMs = Math.min(85, Math.max(4, rawDt * 1000));
    this.frameMsEma = this.frameMsEma * 0.92 + frameMs * 0.08;

    // Gentle quality governor keeps frame budget locked near <= 33ms
    if (this.frameMsEma > 34.5) {
      this.qualityScale = Math.max(0.65, this.qualityScale - rawDt * 0.18);
    } else if (this.frameMsEma < 23.0) {
      this.qualityScale = Math.min(1.0, this.qualityScale + rawDt * 0.12);
    }

    camera.getWorldDirection(this.camDir);
    const camMovedSq = camera.position.distanceToSquared(this.lastCamPos);
    const dirDot = this.camDir.dot(this.lastCamDir);

    // Throttle frustum + HLOD evaluation when camera is nearly stationary
    const shouldEval = this.frameIdx <= 2 || this.frameIdx % 2 === 0 || camMovedSq > 0.35 || dirDot < 0.9992;
    if (shouldEval) {
      this.lastCamPos.copy(camera.position);
      this.lastCamDir.copy(this.camDir);

      camera.updateMatrixWorld();
      _projScreenMatrix.multiplyMatrices(camera.projectionMatrix, camera.matrixWorldInverse);
      _frustum.setFromProjectionMatrix(_projScreenMatrix);

      let culledCells = 0;
      let hlodCells = 0;
      let detailCells = 0;
      const distBias = this.qualityScale < 0.8 ? 0.78 : 1.0;

      for (let i = 0; i < this.cells.length; i++) {
        const c = this.cells[i];
        const dx = c.center.x - camera.position.x;
        const dz = c.center.z - camera.position.z;
        const distSq = dx * dx + dz * dz;

        if (c.isInterior) {
          const visible = c.tier === 'culled'
            ? distSq < this.interiorEnterSq
            : distSq < this.interiorExitSq;
          c.tier = visible ? 'detail' : 'culled';
          c.coreGroup.visible = visible;
          if (visible) detailCells++;
          else culledCells++;
          continue;
        }

        // Camera frustum test (keep hero pinned block visible right next to camera)
        const inFrustum = c.heroPinned || distSq < 420 || _frustum.intersectsSphere(c.sphere);
        if (!inFrustum) {
          if (c.tier !== 'culled') {
            c.tier = 'culled';
            c.coreGroup.visible = false;
            if (c.detailGroup) c.detailGroup.visible = false;
            if (c.hlodProxy) c.hlodProxy.visible = false;
          }
          culledCells++;
          continue;
        }

        // Distance hysteresis HLOD switching
        const dEnter = this.detailEnterSq * distBias;
        const dExit = this.detailExitSq * distBias;
        const cEnter = this.coreEnterSq * distBias;
        const cExit = this.coreExitSq * distBias;

        let nextTier: LodTier;
        if (c.tier === 'detail') {
          nextTier = distSq > dExit ? 'core' : 'detail';
        } else if (c.tier === 'core') {
          if (distSq < dEnter) nextTier = 'detail';
          else if (distSq > cExit) nextTier = 'hlod';
          else nextTier = 'core';
        } else {
          if (distSq < dEnter) nextTier = 'detail';
          else if (distSq < cEnter) nextTier = 'core';
          else nextTier = 'hlod';
        }

        if (nextTier !== c.tier) {
          c.tier = nextTier;
          if (nextTier === 'detail') {
            c.coreGroup.visible = true;
            if (c.detailGroup) c.detailGroup.visible = true;
            if (c.hlodProxy) c.hlodProxy.visible = false;
          } else if (nextTier === 'core') {
            c.coreGroup.visible = true;
            if (c.detailGroup) c.detailGroup.visible = false;
            if (c.hlodProxy) c.hlodProxy.visible = false;
          } else {
            c.coreGroup.visible = false;
            if (c.detailGroup) c.detailGroup.visible = false;
            if (c.hlodProxy) c.hlodProxy.visible = true;
          }
        }

        if (c.tier === 'detail') detailCells++;
        else if (c.tier === 'hlod') hlodCells++;
      }

      const info = renderer.info;
      this.lastRec = {
        frameMsEma: this.frameMsEma,
        qualityScale: this.qualityScale,
        cloudSteps: this.qualityScale < 0.78 ? 4 : this.qualityScale < 0.9 ? 5 : 6,
        bloomEnabled: this.qualityScale >= 0.72,
        culledCells,
        hlodCells,
        detailCells,
        geometries: info.memory.geometries,
        textures: info.memory.textures,
      };
    }

    return this.lastRec;
  }

  getStats(): BudgetRecommendation {
    return this.lastRec;
  }

  dispose(): void {
    this.proxyGeo.dispose();
    for (const p of this.hlodProxies) {
      const m = (p as THREE.Mesh).material;
      if (m && !Array.isArray(m)) m.dispose();
    }
    this.hlodProxies.length = 0;
    this.cells.length = 0;
  }
}
