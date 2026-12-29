// Local CC0 / Open-Source Asset Manifest Loader & Cache
// Loads verified Poly Haven 1K PBR texture sets, golden-dusk HDRI,
// normalized glTF props, and Draco-compressed ingested vehicle .glb models
// (with .physics.json sidecars) served locally from /assets/cc0/ & /assets/draco/.

import * as THREE from 'three';
import { DRACOLoader } from 'three/examples/jsm/loaders/DRACOLoader.js';
import { GLTFLoader } from 'three/examples/jsm/loaders/GLTFLoader.js';
import { RGBELoader } from 'three/examples/jsm/loaders/RGBELoader.js';
import { applyVehicleClearcoatDamageShader, VehicleShaderUniforms } from './surfaceShaders';

export interface Cc0TextureEntry {
  slug: string;
  source: string;
  license: string;
  resolution: string;
  diffuse: string;
  normal: string | null;
  roughness: string | null;
}

export interface Cc0HdriEntry {
  slug: string;
  source: string;
  license: string;
  resolution: string;
  url: string;
}

export interface Cc0ModelEntry {
  slug?: string;
  source: string;
  license: string;
  resolution?: string;
  role?: string;
  archetype?: string;
  url: string;
  physicsSidecar?: string;
  dracoCompressed?: boolean;
  bytes?: number;
}

export interface Cc0Manifest {
  generatedAt: string;
  textures: Record<string, Cc0TextureEntry>;
  hdri: Record<string, Cc0HdriEntry>;
  models: Record<string, Cc0ModelEntry>;
}

export interface LoadedPbrSet {
  map: THREE.Texture;
  normalMap: THREE.Texture | null;
  roughnessMap: THREE.Texture | null;
}

export interface LoadedPropTemplate {
  group: THREE.Group;
  size: THREE.Vector3;
}

export interface VehiclePhysicsSidecar {
  name: string;
  archetype: string;
  license: string;
  dracoCompressed?: boolean;
  width: number;
  height: number;
  length: number;
  wheelbase: number;
  trackWidth: number;
  wheelRadius: number;
  centerOfMass?: [number, number, number];
  rollCenterY?: number;
  nodesFound?: string[];
}

export interface IngestedVehicleIndexEntry {
  id: string;
  archetype: string;
  license: string;
  source: string;
  url: string;
  physicsSidecar?: string;
  dracoCompressed?: boolean;
  bytes?: number;
}

export interface LoadedVehicleTemplate {
  id: string;
  archetype: string;
  license: string;
  group: THREE.Group;
  size: THREE.Vector3;
  sidecar: VehiclePhysicsSidecar | null;
}

export interface BuiltVehicleRig {
  group: THREE.Group;
  chassisGroup: THREE.Group;
  wheels: THREE.Object3D[];
  frontWheelPivots: THREE.Group[];
  brakeLightMat: THREE.MeshStandardMaterial;
  exhaustFlames: THREE.Mesh[];
  exhaustGlow: THREE.PointLight;
  paintUniforms?: VehicleShaderUniforms;
}

export class Cc0AssetLoader {
  private manifest: Cc0Manifest | null = null;
  private manifestPromise: Promise<Cc0Manifest | null> | null = null;
  private readonly texLoader = new THREE.TextureLoader();
  private readonly dracoLoader = new DRACOLoader();
  private readonly gltfLoader = new GLTFLoader();
  private readonly rgbeLoader = new RGBELoader();
  private readonly modelCache = new Map<string, LoadedPropTemplate>();
  private readonly vehicleCache = new Map<string, LoadedVehicleTemplate>();
  private readonly texCache = new Map<string, LoadedPbrSet>();

  constructor() {
    this.dracoLoader.setDecoderPath('/assets/draco/');
    this.gltfLoader.setDRACOLoader(this.dracoLoader);
  }

  async loadManifest(): Promise<Cc0Manifest | null> {
    if (this.manifest) return this.manifest;
    if (!this.manifestPromise) {
      this.manifestPromise = fetch('/assets/cc0/manifest.json')
        .then((res) => (res.ok ? (res.json() as Promise<Cc0Manifest>) : null))
        .catch(() => null)
        .then((m) => {
          this.manifest = m;
          return m;
        });
    }
    return this.manifestPromise;
  }

  getManifest(): Cc0Manifest | null {
    return this.manifest;
  }

  async loadGoldenDuskHdri(
    renderer: THREE.WebGLRenderer
  ): Promise<{ envMap: THREE.Texture; background: THREE.Texture } | null> {
    const manifest = await this.loadManifest();
    const entry = manifest?.hdri?.goldenDusk;
    if (!entry?.url) return null;
    return new Promise((resolve) => {
      this.rgbeLoader.load(
        entry.url,
        (hdrTex) => {
          hdrTex.mapping = THREE.EquirectangularReflectionMapping;
          const pmrem = new THREE.PMREMGenerator(renderer);
          pmrem.compileEquirectangularShader();
          const rt = pmrem.fromEquirectangular(hdrTex);
          pmrem.dispose();
          resolve({ envMap: rt.texture, background: hdrTex });
        },
        undefined,
        () => resolve(null)
      );
    });
  }

  async loadPbrTexture(
    key: string,
    maxAnisotropy: number,
    repeatX: number,
    repeatY: number
  ): Promise<LoadedPbrSet | null> {
    const manifest = await this.loadManifest();
    const entry = manifest?.textures?.[key];
    if (!entry?.diffuse) return null;

    let base = this.texCache.get(key);
    if (!base) {
      const loadTex = (url: string, isColor: boolean): Promise<THREE.Texture | null> =>
        new Promise((resolve) => {
          this.texLoader.load(
            url,
            (t) => {
              t.wrapS = THREE.RepeatWrapping;
              t.wrapT = THREE.RepeatWrapping;
              t.anisotropy = maxAnisotropy;
              if (isColor) t.colorSpace = THREE.SRGBColorSpace;
              resolve(t);
            },
            undefined,
            () => resolve(null)
          );
        });

      const [map, normalMap, roughnessMap] = await Promise.all([
        loadTex(entry.diffuse, true),
        entry.normal ? loadTex(entry.normal, false) : Promise.resolve(null),
        entry.roughness ? loadTex(entry.roughness, false) : Promise.resolve(null),
      ]);
      if (!map) return null;
      base = { map, normalMap, roughnessMap };
      this.texCache.set(key, base);
    }

    const cloneSet = (t: THREE.Texture | null): THREE.Texture | null => {
      if (!t) return null;
      const c = t.clone();
      c.wrapS = THREE.RepeatWrapping;
      c.wrapT = THREE.RepeatWrapping;
      c.repeat.set(repeatX, repeatY);
      c.anisotropy = maxAnisotropy;
      c.colorSpace = t.colorSpace;
      c.needsUpdate = true;
      return c;
    };

    return {
      map: cloneSet(base.map)!,
      normalMap: cloneSet(base.normalMap),
      roughnessMap: cloneSet(base.roughnessMap),
    };
  }

  async loadModelTemplate(key: string, targetHeightMeters: number): Promise<LoadedPropTemplate | null> {
    const cacheKey = `${key}:${targetHeightMeters.toFixed(2)}`;
    if (this.modelCache.has(cacheKey)) return this.modelCache.get(cacheKey)!;

    const manifest = await this.loadManifest();
    const entry = manifest?.models?.[key];
    if (!entry?.url) return null;

    return new Promise((resolve) => {
      this.gltfLoader.load(
        entry.url,
        (gltf) => {
          const root = gltf.scene;
          const wrapper = new THREE.Group();
          const box = new THREE.Box3().setFromObject(root);
          const size = new THREE.Vector3();
          const center = new THREE.Vector3();
          box.getSize(size);
          box.getCenter(center);

          const scale = size.y > 0.001 ? targetHeightMeters / size.y : 1;
          root.scale.setScalar(scale);
          root.position.set(-center.x * scale, -box.min.y * scale, -center.z * scale);
          root.traverse((obj) => {
            if ((obj as THREE.Mesh).isMesh) {
              const m = obj as THREE.Mesh;
              m.castShadow = true;
              m.receiveShadow = true;
              const mats = Array.isArray(m.material) ? m.material : [m.material];
              for (const mat of mats) {
                if ((mat as THREE.MeshStandardMaterial).isMeshStandardMaterial) {
                  const sm = mat as THREE.MeshStandardMaterial;
                  sm.envMapIntensity = 0.85;
                }
              }
            }
          });
          wrapper.add(root);

          const finalBox = new THREE.Box3().setFromObject(wrapper);
          const finalSize = new THREE.Vector3();
          finalBox.getSize(finalSize);
          const tpl = { group: wrapper, size: finalSize };
          this.modelCache.set(cacheKey, tpl);
          resolve(tpl);
        },
        undefined,
        () => resolve(null)
      );
    });
  }

  /**
   * Automatically discovers and loads every vehicle registered in
   * /assets/cc0/models/vehicles_index.json (generated by npm run ingest:vehicles)
   * along with its .physics.json sidecar using our local Draco decoder.
   */
  async loadIngestedVehicles(): Promise<LoadedVehicleTemplate[]> {
    let entries: IngestedVehicleIndexEntry[] = [];
    try {
      const res = await fetch('/assets/cc0/models/vehicles_index.json');
      if (res.ok) {
        const data = (await res.json()) as { vehicles?: IngestedVehicleIndexEntry[] };
        entries = data.vehicles ?? [];
      }
    } catch {
      entries = [];
    }

    // Fallback: pull any role === 'vehicle' models from manifest.json
    if (entries.length === 0) {
      const manifest = await this.loadManifest();
      for (const [key, m] of Object.entries(manifest?.models ?? {})) {
        if (m.role === 'vehicle' && m.url) {
          entries.push({
            id: key,
            archetype: m.archetype ?? 'coupe',
            license: m.license,
            source: m.source,
            url: m.url,
            physicsSidecar: m.physicsSidecar,
            dracoCompressed: m.dracoCompressed,
          });
        }
      }
    }

    const results = await Promise.all(entries.map((e) => this.loadVehicleEntry(e)));
    return results.filter((v): v is LoadedVehicleTemplate => v !== null);
  }

  private async loadVehicleEntry(entry: IngestedVehicleIndexEntry): Promise<LoadedVehicleTemplate | null> {
    if (this.vehicleCache.has(entry.id)) return this.vehicleCache.get(entry.id)!;

    const sidecarPromise: Promise<VehiclePhysicsSidecar | null> = entry.physicsSidecar
      ? fetch(entry.physicsSidecar)
          .then((r) => (r.ok ? (r.json() as Promise<VehiclePhysicsSidecar>) : null))
          .catch(() => null)
      : Promise.resolve(null);

    const [gltf, sidecar] = await Promise.all([
      new Promise<{ scene: THREE.Group } | null>((resolve) => {
        this.gltfLoader.load(
          entry.url,
          (g) => resolve(g),
          undefined,
          () => resolve(null)
        );
      }),
      sidecarPromise,
    ]);
    if (!gltf) return null;

    const root = gltf.scene;
    const wrapper = new THREE.Group();
    const box = new THREE.Box3().setFromObject(root);
    const size = new THREE.Vector3();
    const center = new THREE.Vector3();
    box.getSize(size);
    box.getCenter(center);

    // Orient longest horizontal axis along Z (matching Empire & Kin forward -Z)
    if (size.x > size.z * 1.15) {
      root.rotation.y = Math.PI * 0.5;
      root.updateMatrixWorld(true);
      box.setFromObject(root);
      box.getSize(size);
      box.getCenter(center);
    }

    // Center X/Z and ground tires precisely at Y = 0
    root.position.set(-center.x, -box.min.y, -center.z);
    root.traverse((obj) => {
      if ((obj as THREE.Mesh).isMesh) {
        const m = obj as THREE.Mesh;
        m.castShadow = true;
        m.receiveShadow = true;
      }
    });
    wrapper.add(root);

    const finalBox = new THREE.Box3().setFromObject(wrapper);
    const finalSize = new THREE.Vector3();
    finalBox.getSize(finalSize);

    const tpl: LoadedVehicleTemplate = {
      id: entry.id,
      archetype: entry.archetype || sidecar?.archetype || 'coupe',
      license: entry.license,
      group: wrapper,
      size: finalSize,
      sidecar,
    };
    this.vehicleCache.set(entry.id, tpl);
    return tpl;
  }

  /**
   * Builds a live playable/traffic vehicle rig from a loaded Draco .glb template:
   * - Scales cleanly to targetLength
   * - Wires spinning wheels & front steering pivot groups
   * - Injects applyVehicleClearcoatDamageShader() onto paint material
   * - Adds brake light glow material + twin NOS/backfire exhaust flames
   */
  buildVehicleFromTemplate(
    tpl: LoadedVehicleTemplate,
    opts: {
      bodyColor: number;
      targetLength: number;
      wetGrid?: THREE.DataTexture | null;
      wetGridBounds?: THREE.Vector4;
      uWetness?: { value: number };
      uTime?: { value: number };
      shadowPlane: THREE.Mesh;
    }
  ): BuiltVehicleRig {
    const group = new THREE.Group();
    const chassisGroup = new THREE.Group();
    const cloned = tpl.group.clone(true);

    const baseLen = Math.max(0.5, Math.max(tpl.size.x, tpl.size.z));
    const scale = opts.targetLength / baseLen;
    cloned.scale.setScalar(scale);
    chassisGroup.add(cloned);
    group.add(chassisGroup);
    group.add(opts.shadowPlane);

    const brakeLightMat = new THREE.MeshStandardMaterial({
      color: 0x991818,
      emissive: 0xff1a1a,
      emissiveIntensity: 1.0,
      roughness: 0.18,
    });

    let paintUniforms: VehicleShaderUniforms | undefined;
    if (opts.uWetness && opts.uTime) {
      paintUniforms = {
        uWetness: opts.uWetness,
        uTime: opts.uTime,
        uWetGrid: opts.wetGrid ? { value: opts.wetGrid } : undefined,
        uWetGridBounds: opts.wetGridBounds ? { value: opts.wetGridBounds } : undefined,
        uPaintColor: { value: new THREE.Color(opts.bodyColor) },
        uFlakeIntensity: { value: 0.92 },
        uDentAmount: { value: 0.0 },
        uImpactLocalPos: { value: new THREE.Vector3(0, 0.55, -opts.targetLength * 0.42) },
        uImpactDir: { value: new THREE.Vector3(0, 0, 1) },
        uUseInstancedPaint: { value: 0.0 },
      };
    }

    const wheels: THREE.Object3D[] = [];
    const frontWheels: THREE.Object3D[] = [];

    cloned.traverse((obj) => {
      const low = obj.name.toLowerCase();
      if (low === 'wheel_fl' || low === 'wheel_fr' || low === 'wheel_rl' || low === 'wheel_rr') {
        wheels.push(obj);
        if (low === 'wheel_fl' || low === 'wheel_fr') frontWheels.push(obj);
      }

      if ((obj as THREE.Mesh).isMesh) {
        const mesh = obj as THREE.Mesh;
        const origMat = mesh.material;
        const checkMat = (mat: THREE.Material): THREE.Material => {
          const mLow = (mat.name || '').toLowerCase();
          const meshLow = low;
          if (mLow.includes('lights_red') || mLow.includes('tail') || meshLow.includes('lights_red')) {
            return brakeLightMat;
          }
          if (
            paintUniforms &&
            (meshLow === 'body' || mLow === 'body' || mLow.includes('car_paint') || mLow.includes('paint')) &&
            (mat as THREE.MeshStandardMaterial).isMeshStandardMaterial
          ) {
            const pm = new THREE.MeshPhysicalMaterial({
              color: opts.bodyColor,
              roughness: 0.14,
              metalness: 0.78,
              clearcoat: 1.0,
              clearcoatRoughness: 0.05,
              envMapIntensity: 1.45,
            });
            applyVehicleClearcoatDamageShader(pm, paintUniforms);
            return pm;
          }
          if ((mat as THREE.MeshStandardMaterial).isMeshStandardMaterial) {
            const sm = mat as THREE.MeshStandardMaterial;
            sm.envMapIntensity = 1.25;
          }
          return mat;
        };
        mesh.material = Array.isArray(origMat) ? origMat.map(checkMat) : checkMat(origMat);
      }
    });

    // Wrap front wheels inside steering pivot groups so they turn cleanly on steerInput
    const frontWheelPivots: THREE.Group[] = [];
    for (const fw of frontWheels) {
      if (!fw.parent) continue;
      const pivot = new THREE.Group();
      pivot.position.copy(fw.position);
      fw.position.set(0, 0, 0);
      fw.parent.add(pivot);
      pivot.add(fw);
      frontWheelPivots.push(pivot);
    }

    // Twin additive exhaust flames + glow light for NOS & shift pops
    const halfL = opts.targetLength * 0.5;
    const exhaustFlames: THREE.Mesh[] = [];
    const flameGeo = new THREE.ConeGeometry(0.085, 0.56, 8);
    flameGeo.rotateX(Math.PI * 0.5);
    flameGeo.translate(0, 0, 0.28);
    for (const side of [-1, 1]) {
      const fMat = new THREE.MeshBasicMaterial({
        color: 0x38bdf8,
        transparent: true,
        opacity: 0.9,
        blending: THREE.AdditiveBlending,
        depthWrite: false,
      });
      const flame = new THREE.Mesh(flameGeo, fMat);
      flame.position.set(side * 0.34, 0.28, halfL * 0.92);
      flame.visible = false;
      chassisGroup.add(flame);
      exhaustFlames.push(flame);
    }
    const exhaustGlow = new THREE.PointLight(0x38bdf8, 0, 10, 1.8);
    exhaustGlow.position.set(0, 0.32, halfL + 0.45);
    chassisGroup.add(exhaustGlow);

    return {
      group,
      chassisGroup,
      wheels,
      frontWheelPivots,
      brakeLightMat,
      exhaustFlames,
      exhaustGlow,
      paintUniforms,
    };
  }

  cloneProp(template: LoadedPropTemplate): THREE.Group {
    return template.group.clone(true);
  }

  dispose(): void {
    this.dracoLoader.dispose();
  }
}
