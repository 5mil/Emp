// IndexedDB Persistence Layer for Uploaded MPFB2 .glb Character Models
// Keeps raw GLB binaries separate from localStorage campaign saves so large
// textured humanoid rigs persist cleanly across reloads.

export type CharacterRole = 'player' | 'pedestrian' | 'rival' | 'police';

export const CHARACTER_ROLES: CharacterRole[] = ['player', 'pedestrian', 'rival', 'police'];

export const ROLE_META: Record<
  CharacterRole,
  { label: string; shortLabel: string; multiVariant: boolean; hint: string; defaultFedora: boolean }
> = {
  player: {
    label: 'Player Mobster Hero',
    shortLabel: 'Player',
    multiVariant: false,
    hint: 'Overcoat & fedora hero. Supports Mixamo or Game Engine rig + right-hand weapon socket.',
    defaultFedora: true,
  },
  pedestrian: {
    label: 'Sidewalk Pedestrians',
    shortLabel: 'Pedestrians',
    multiVariant: true,
    hint: 'Add 1–6 varied citizens to diversify Hell’s Kitchen crowds across avenues.',
    defaultFedora: false,
  },
  rival: {
    label: 'Rival Enforcers',
    shortLabel: 'Rivals',
    multiVariant: true,
    hint: 'Hostile gang enforcers with aim, hit-stagger, and right-hand weapon attachment.',
    defaultFedora: false,
  },
  police: {
    label: 'Police Officers',
    shortLabel: 'Police',
    multiVariant: true,
    hint: 'On-foot beat patrols & pursuit responders working alongside police cruisers.',
    defaultFedora: false,
  },
};

export type RigKind = 'mixamo' | 'game_engine' | 'custom';

export type AnimState = 'idle' | 'walk' | 'run' | 'aim' | 'crouch' | 'hit' | 'down';

export const ANIM_STATES: AnimState[] = ['idle', 'walk', 'run', 'aim', 'crouch', 'hit', 'down'];

export interface StoredCharacterAsset {
  id: string;
  role: CharacterRole;
  filename: string;
  buffer: ArrayBuffer;
  byteSize: number;
  rigKind: RigKind;
  boneCount: number;
  clipMap: Partial<Record<AnimState, string>>;
  availableClips: string[];
  hasWeaponSocket: boolean;
  hasHeadSocket: boolean;
  scaleMult: number;
  yOffset: number;
  attachFedora: boolean;
  uploadedAt: number;
}

export interface CharacterAssetSummary {
  id: string;
  role: CharacterRole;
  filename: string;
  byteSize: number;
  rigKind: RigKind;
  boneCount: number;
  clipMap: Partial<Record<AnimState, string>>;
  availableClips: string[];
  hasWeaponSocket: boolean;
  hasHeadSocket: boolean;
  scaleMult: number;
  yOffset: number;
  attachFedora: boolean;
  uploadedAt: number;
}

export function isValidGlbBuffer(buffer: ArrayBuffer): boolean {
  if (buffer.byteLength < 12) return false;
  const view = new DataView(buffer);
  // Magic bytes "glTF" = 0x46546C67 (little-endian)
  return view.getUint32(0, true) === 0x46546c67;
}

const DB_NAME = 'empire_and_kin_mpfb2_v1';
const DB_VERSION = 1;
const STORE_NAME = 'character_assets';

function openDb(): Promise<IDBDatabase | null> {
  if (typeof indexedDB === 'undefined') return Promise.resolve(null);
  return new Promise((resolve) => {
    try {
      const req = indexedDB.open(DB_NAME, DB_VERSION);
      req.onupgradeneeded = () => {
        const db = req.result;
        if (!db.objectStoreNames.contains(STORE_NAME)) {
          const store = db.createObjectStore(STORE_NAME, { keyPath: 'id' });
          store.createIndex('role', 'role', { unique: false });
        }
      };
      req.onsuccess = () => resolve(req.result);
      req.onerror = () => resolve(null);
    } catch {
      resolve(null);
    }
  });
}

export async function listStoredAssets(): Promise<StoredCharacterAsset[]> {
  const db = await openDb();
  if (!db) return [];
  return new Promise((resolve) => {
    try {
      const tx = db.transaction(STORE_NAME, 'readonly');
      const req = tx.objectStore(STORE_NAME).getAll();
      req.onsuccess = () => {
        const list = (req.result as StoredCharacterAsset[]) || [];
        list.sort((a, b) => a.uploadedAt - b.uploadedAt);
        resolve(list);
      };
      req.onerror = () => resolve([]);
    } catch {
      resolve([]);
    }
  });
}

export async function putStoredAsset(asset: StoredCharacterAsset): Promise<boolean> {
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

export async function deleteStoredAsset(id: string): Promise<boolean> {
  const db = await openDb();
  if (!db) return false;
  return new Promise((resolve) => {
    try {
      const tx = db.transaction(STORE_NAME, 'readwrite');
      tx.objectStore(STORE_NAME).delete(id);
      tx.oncomplete = () => resolve(true);
      tx.onerror = () => resolve(false);
    } catch {
      resolve(false);
    }
  });
}

export function toAssetSummary(asset: StoredCharacterAsset): CharacterAssetSummary {
  return {
    id: asset.id,
    role: asset.role,
    filename: asset.filename,
    byteSize: asset.byteSize,
    rigKind: asset.rigKind,
    boneCount: asset.boneCount,
    clipMap: { ...asset.clipMap },
    availableClips: [...asset.availableClips],
    hasWeaponSocket: asset.hasWeaponSocket,
    hasHeadSocket: asset.hasHeadSocket,
    scaleMult: asset.scaleMult,
    yOffset: asset.yOffset,
    attachFedora: asset.attachFedora,
    uploadedAt: asset.uploadedAt,
  };
}
