// Local CC0 / Open-Source Asset Manifest Loader & Cache
// Loads verified Poly Haven 1K PBR texture sets, golden-dusk HDRI,
// and normalized glTF props served locally from /assets/cc0/.

import * as THREE from 'three';
import { GLTFLoader } from 'three/examples/jsm/loaders/GLTFLoader.js';
import { RGBELoader } from 'three/examples/jsm/loaders/RGBELoader.js';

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
  url: string;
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

export class Cc0AssetLoader {
  private manifest: Cc0Manifest | null = null;
  private manifestPromise: Promise<Cc0Manifest | null> | null = null;
  private readonly texLoader = new THREE.TextureLoader();
  private readonly gltfLoader = new GLTFLoader();
  private readonly rgbeLoader = new RGBELoader();
  private readonly modelCache = new Map<string, LoadedPropTemplate>();
  private readonly texCache = new Map<string, LoadedPbrSet>();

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

  cloneProp(template: LoadedPropTemplate): THREE.Group {
    return template.group.clone(true);
  }
}
