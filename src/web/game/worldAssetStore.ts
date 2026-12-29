// IndexedDB Persistence & GLB Loader for Custom World Assets (Vehicles, Props, Hero Building)
// Separate IndexedDB database from character store so clearing either never affects the other.

import * as THREE from 'three';
import { GLTFLoader } from 'three/examples/jsm/loaders/GLTFLoader.js';
import { isValidGlbBuffer } from './characterStore';

export type WorldAssetCategory = 'vehicle' | 'prop' | 'building';

export type WorldAssetSlot =
  | 'sedan'
  | 'taxi'
  | 'truck'
  | 'coupe'
  | 'police_cruiser'
  | 'hydrant'
  | 'dumpster'
  | 'newsstand'
  | 'streetlamp'
  | 'crate'
  | 'hero_building';

export const WORLD_ASSET_SLOTS: WorldAssetSlot[] = [
  'sedan',
  'taxi',
  'truck',
  'coupe',
  'police_cruiser',
  'streetlamp',
  'hydrant',
  'dumpster',
  'newsstand',
  'crate',
  'hero_building',
];

export interface WorldSlotMeta {
  label: string;
  category: WorldAssetCategory;
  targetDim: number; // target length (vehicles), height (props/building)
  matchAxis: 'length' | 'height';
  hint: string;
}

export const WORLD_SLOT_META: Record<WorldAssetSlot, WorldSlotMeta> = {
  sedan: { label: '1930s Sedan', category: 'vehicle', targetDim: 4.4, matchAxis: 'length', hint: 'Player garage & parked street sedan.' },
  taxi: { label: 'Yellow Cab', category: 'vehicle', targetDim: 4.4, matchAxis: 'length', hint: 'Garage taxi & avenue traffic cabs.' },
  truck: { label: 'Delivery Truck', category: 'vehicle', targetDim: 5.3, matchAxis: 'length', hint: 'Heavy garage truck & hauling traffic.' },
  coupe: { label: 'Sport Coupe', category: 'vehicle', targetDim: 4.2, matchAxis: 'length', hint: 'Fast getaway coupe in garage.' },
  police_cruiser: { label: 'Police Cruiser', category: 'vehicle', targetDim: 4.45, matchAxis: 'length', hint: 'Wanted pursuit squad cars.' },
  streetlamp: { label: 'Cast-Iron Lamp', category: 'prop', targetDim: 5.8, matchAxis: 'height', hint: 'Avenue streetlamps lining sidewalks.' },
  hydrant: { label: 'Fire Hydrant', category: 'prop', targetDim: 0.78, matchAxis: 'height', hint: 'Curbside cast-iron hydrants.' },
  dumpster: { label: 'Alley Dumpster', category: 'prop', targetDim: 1.35, matchAxis: 'height', hint: 'Corrugated steel dumpsters.' },
  newsstand: { label: 'Newsstand', category: 'prop', targetDim: 2.35, matchAxis: 'height', hint: 'Sidewalk paper kiosks.' },
  crate: { label: 'Cargo Crate', category: 'prop', targetDim: 1.0, matchAxis: 'height', hint: 'Stacked delivery crates.' },
  hero_building: { label: 'Hero Tenement', category: 'building', targetDim: 24, matchAxis: 'height', hint: 'Optional landmark replacement block on 9th Ave.' },
};

export interface StoredWorldAsset {
  slot: WorldAssetSlot;
  filename: string;
  buffer: ArrayBuffer;
  byteSize: number;
  meshCount: number;
  triCount: number;
  wheelCount: number;
  scaleMult: number;
  yOffset: number;
  rotYDeg: number; // 0, 90, 180, 270
  uploadedAt: number;
}

export interface WorldAssetSummary {
  slot: WorldAssetSlot;
  filename: string;
  byteSize: number;
  meshCount: number;
  triCount: number;
  wheelCount: number;
  scaleMult: number;
  yOffset: number;
  rotYDeg: number;
  uploadedAt: number;
}

const DB_NAME = 'empire_and_kin_world_v1';
const DB_VERSION = 1;
const STORE_NAME = 'world_assets';

function openDb(): Promise<IDBDatabase | null> {
  if (typeof indexedDB === 'undefined') return Promise.resolve(null);
  return new Promise((resolve) => {
    try {
      const req = indexedDB.open(DB_NAME, DB_VERSION);
      req.onupgradeneeded = () => {
        const db = req.result;
        if (!db.objectStoreNames.contains(STORE_NAME)) {
          db.createObjectStore(STORE_NAME, { keyPath: 'slot' });
        }
      };
      req.onsuccess = () => resolve(req.result);
      req.onerror = () => resolve(null);
    } catch {
      resolve(null);
    }
  });
}

async function listStoredWorldAssets(): Promise<StoredWorldAsset[]> {
  const db = await openDb();
  if (!db) return [];
  return new Promise((resolve) => {
    try {
      const tx = db.transaction(STORE_NAME, 'readonly');
      const req = tx.objectStore(STORE_NAME).getAll();
      req.onsuccess = () => resolve((req.result as StoredWorldAsset[]) || []);
      req.onerror = () => resolve([]);
    } catch {
      resolve([]);
    }
  });
}

async function putStoredWorldAsset(asset: StoredWorldAsset): Promise<boolean> {
  const db = await openDb();
  if (!db) return false;
  return new Promise((resolve) => {
    try {
      const tx = db.transaction(STORE_NAME, 'readwrite');
      tx.objectStore(STORE_NAME).put(asset);
      tx.oncomplete = () => resolve(true);
      tx.onerror = () => resolve(false);
    } catch {
      resolve(false);
    }
  });
}

async function deleteStoredWorldAsset(slot: WorldAssetSlot): Promise<boolean> {
  const db = await openDb();
  if (!db) return false;
  return new Promise((resolve) => {
    try {
      const tx = db.transaction(STORE_NAME, 'readwrite');
      tx.objectStore(STORE_NAME).delete(slot);
      tx.oncomplete = () => resolve(true);
      tx.onerror = () => resolve(false);
    } catch {
      resolve(false);
    }
  });
}

function disposeTree(root: THREE.Object3D): void {
  const geos = new Set<THREE.BufferGeometry>();
  const mats = new Set<THREE.Material>();
  root.traverse((obj) => {
    if ((obj as THREE.Mesh).isMesh) {
      const m = obj as THREE.Mesh;
      if (m.geometry) geos.add(m.geometry);
      const arr = Array.isArray(m.material) ? m.material : [m.material];
      for (const mat of arr) if (mat) mats.add(mat);
    }
  });
  geos.forEach((g) => g.dispose());
  mats.forEach((m) => {
    for (const v of Object.values(m)) {
      if (v && (v as THREE.Texture).isTexture) (v as THREE.Texture).dispose();
    }
    m.dispose();
  });
}

interface ParsedWorldTemplate {
  asset: StoredWorldAsset;
  baseScene: THREE.Group;
  normScale: number;
  normOffsetY: number;
}

export class WorldAssetManager {
  private readonly loader = new GLTFLoader();
  private readonly isSoftwareGl: boolean;
  private readonly templates = new Map<WorldAssetSlot, ParsedWorldTemplate>();
  private readonly onSlotUpdated: (slot: WorldAssetSlot, message?: string) => void;

  constructor(isSoftwareGl: boolean, onSlotUpdated: (slot: WorldAssetSlot, message?: string) => void) {
    this.isSoftwareGl = isSoftwareGl;
    this.onSlotUpdated = onSlotUpdated;
  }

  async hydrateFromStorage(): Promise<void> {
    const items = await listStoredWorldAssets();
    for (const item of items) {
      try {
        const tpl = await this.parse(item);
        const old = this.templates.get(item.slot);
        if (old) disposeTree(old.baseScene);
        this.templates.set(item.slot, tpl);
        this.onSlotUpdated(item.slot);
      } catch {
        // Ignore corrupted cache entries safely
      }
    }
  }

  private parse(asset: StoredWorldAsset): Promise<ParsedWorldTemplate> {
    return new Promise((resolve, reject) => {
      const meta = WORLD_SLOT_META[asset.slot];
      const copy = asset.buffer.slice(0);
      this.loader.parse(
        copy,
        '',
        (gltf) => {
          const baseScene = gltf.scene;
          const box = new THREE.Box3().setFromObject(baseScene);
          const size = new THREE.Vector3();
          box.getSize(size);

          let normScale = 1;
          if (meta.matchAxis === 'length') {
            const horiz = Math.max(size.x, size.z, 0.05);
            normScale = meta.targetDim / horiz;
          } else {
            normScale = meta.targetDim / Math.max(size.y, 0.05);
          }
          const normOffsetY = -box.min.y * normScale;

          let meshCount = 0;
          let triCount = 0;
          let wheelCount = 0;
          baseScene.traverse((obj) => {
            if ((obj as THREE.Mesh).isMesh) {
              const m = obj as THREE.Mesh;
              meshCount++;
              const idx = m.geometry.index;
              const pos = m.geometry.attributes.position;
              triCount += idx ? Math.floor(idx.count / 3) : pos ? Math.floor(pos.count / 3) : 0;
              if (m.name.toLowerCase().includes('wheel')) wheelCount++;
            }
          });

          resolve({
            asset: { ...asset, meshCount, triCount, wheelCount },
            baseScene,
            normScale,
            normOffsetY,
          });
        },
        (err) => reject(err)
      );
    });
  }

  async uploadGlb(slot: WorldAssetSlot, file: File): Promise<WorldAssetSummary> {
    if (!file.name.toLowerCase().endsWith('.glb')) {
      throw new Error('Select a binary .glb file exported from Blender.');
    }
    const buffer = await file.arrayBuffer();
    if (!isValidGlbBuffer(buffer)) {
      throw new Error('Invalid .glb header. Re-export using binary glTF (.glb) format.');
    }

    const temp: StoredWorldAsset = {
      slot,
      filename: file.name,
      buffer,
      byteSize: buffer.byteLength,
      meshCount: 0,
      triCount: 0,
      wheelCount: 0,
      scaleMult: 1.0,
      yOffset: 0,
      rotYDeg: 0,
      uploadedAt: Date.now(),
    };

    const parsed = await this.parse(temp);
    if (parsed.asset.meshCount === 0) {
      disposeTree(parsed.baseScene);
      throw new Error('No meshes found inside .glb file.');
    }

    const old = this.templates.get(slot);
    if (old) disposeTree(old.baseScene);
    this.templates.set(slot, parsed);
    await putStoredWorldAsset(parsed.asset);

    this.onSlotUpdated(
      slot,
      `${WORLD_SLOT_META[slot].label} mesh loaded — ${(parsed.asset.triCount / 1000).toFixed(1)}k tris`
    );
    return this.toSummary(parsed.asset);
  }

  async updateTweaks(
    slot: WorldAssetSlot,
    patch: Partial<Pick<StoredWorldAsset, 'scaleMult' | 'yOffset' | 'rotYDeg'>>
  ): Promise<void> {
    const tpl = this.templates.get(slot);
    if (!tpl) return;
    tpl.asset = { ...tpl.asset, ...patch };
    await putStoredWorldAsset(tpl.asset);
    this.onSlotUpdated(slot);
  }

  async resetSlot(slot: WorldAssetSlot): Promise<void> {
    const old = this.templates.get(slot);
    if (old) {
      disposeTree(old.baseScene);
      this.templates.delete(slot);
    }
    await deleteStoredWorldAsset(slot);
    this.onSlotUpdated(slot, `${WORLD_SLOT_META[slot].label} reset to high-detail procedural`);
  }

  hasCustom(slot: WorldAssetSlot): boolean {
    return this.templates.has(slot);
  }

  instantiate(slot: WorldAssetSlot): { group: THREE.Group; wheels: THREE.Object3D[] } | null {
    const tpl = this.templates.get(slot);
    if (!tpl) return null;
    const wrapper = new THREE.Group();
    const cloned = tpl.baseScene.clone(true);
    const wheels: THREE.Object3D[] = [];
    cloned.traverse((obj) => {
      if ((obj as THREE.Mesh).isMesh) {
        const m = obj as THREE.Mesh;
        m.castShadow = !this.isSoftwareGl;
        m.receiveShadow = true;
        if (m.name.toLowerCase().includes('wheel')) wheels.push(m);
      }
    });
    const finalScale = tpl.normScale * tpl.asset.scaleMult;
    cloned.scale.setScalar(finalScale);
    cloned.position.y = tpl.normOffsetY * tpl.asset.scaleMult + tpl.asset.yOffset;
    cloned.rotation.y = (tpl.asset.rotYDeg * Math.PI) / 180;
    wrapper.add(cloned);
    return { group: wrapper, wheels };
  }

  private toSummary(a: StoredWorldAsset): WorldAssetSummary {
    return {
      slot: a.slot,
      filename: a.filename,
      byteSize: a.byteSize,
      meshCount: a.meshCount,
      triCount: a.triCount,
      wheelCount: a.wheelCount,
      scaleMult: a.scaleMult,
      yOffset: a.yOffset,
      rotYDeg: a.rotYDeg,
      uploadedAt: a.uploadedAt,
    };
  }

  getSummaries(): Partial<Record<WorldAssetSlot, WorldAssetSummary>> {
    const out: Partial<Record<WorldAssetSlot, WorldAssetSummary>> = {};
    for (const [slot, tpl] of this.templates) {
      out[slot] = this.toSummary(tpl.asset);
    }
    return out;
  }

  dispose(): void {
    for (const tpl of this.templates.values()) disposeTree(tpl.baseScene);
    this.templates.clear();
  }
}
