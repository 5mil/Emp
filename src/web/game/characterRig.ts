// MPFB2 GLB Rig Loader, Dual-Skeleton Bone Matcher, Animation State Machine & Fallback Adapter
// Supports both Mixamo (mixamorig:RightHand / Head) and MPFB2 Game Engine (hand_r / head) rigs
// with SkeletonUtils per-instance cloning, auto-normalization to 1.78m grounded at y=0,
// right-hand Weapon Wheel sockets, optional fedora accessory, and upgraded procedural fallbacks.

import * as THREE from 'three';
import { DRACOLoader } from 'three/examples/jsm/loaders/DRACOLoader.js';
import { GLTFLoader } from 'three/examples/jsm/loaders/GLTFLoader.js';
import { clone as cloneSkinnedScene } from 'three/examples/jsm/utils/SkeletonUtils.js';
import {
  ANIM_STATES,
  AnimState,
  CharacterAssetSummary,
  CharacterRole,
  deleteStoredAsset,
  isValidGlbBuffer,
  listStoredAssets,
  putStoredAsset,
  RigKind,
  ROLE_META,
  StoredCharacterAsset,
  toAssetSummary,
} from './characterStore';
import {
  CharacterParts,
  createCharacterModel,
  createFedoraAccessory,
  createWeaponProp,
} from './proceduralAssets';
import { WeaponId } from './weapons';

const TARGET_HEIGHT_METERS = 1.78;

const RIGHT_HAND_CANDIDATES = [
  'mixamorigrighthand',
  'mixamorig:righthand',
  'hand_r',
  'righthand',
  'hand.r',
  'r_hand',
  'wrist_r',
  'wrist.r',
  'bip01rhand',
  'def-hand.r',
];

const LEFT_HAND_CANDIDATES = [
  'mixamoriglefthand',
  'mixamorig:lefthand',
  'hand_l',
  'lefthand',
  'hand.l',
  'l_hand',
  'wrist_l',
  'wrist.l',
  'bip01lhand',
  'def-hand.l',
];

const HEAD_CANDIDATES = [
  'mixamorighead',
  'mixamorig:head',
  'head',
  'head_01',
  'def-head',
  'bip01head',
];

const CLIP_MATCHERS: Record<AnimState, RegExp[]> = {
  idle: [/idle/, /breath/, /stand/, /wait/],
  walk: [/walk/, /stroll/, /march/, /strut/],
  run: [/run/, /sprint/, /jog/, /dash/],
  aim: [/aim/, /shoot/, /pistol/, /rifle/, /fire/, /gun/],
  crouch: [/crouch/, /cover/, /duck/, /kneel/, /sneak/],
  hit: [/hit/, /stagger/, /hurt/, /damage/, /react/, /flinch/],
  down: [/down/, /death/, /die/, /fall/, /knock/, /ragdoll/],
};

function normalizeBoneName(name: string): string {
  return name.trim().toLowerCase();
}

function findBone(root: THREE.Object3D, candidates: string[]): THREE.Object3D | null {
  let exact: THREE.Object3D | null = null;
  let partial: THREE.Object3D | null = null;
  root.traverse((obj) => {
    if (exact) return;
    if (!(obj as THREE.Bone).isBone && obj.type !== 'Object3D' && obj.type !== 'Group') return;
    const low = normalizeBoneName(obj.name);
    if (!low) return;
    for (const c of candidates) {
      if (low === c) {
        exact = obj;
        return;
      }
      if (!partial && (low.endsWith(c) || low.includes(`:${c}`) || low.includes(`_${c}`))) {
        partial = obj;
      }
    }
  });
  return exact ?? partial;
}

function detectRigInfo(root: THREE.Object3D): { rigKind: RigKind; boneCount: number } {
  let boneCount = 0;
  let hasMixamo = false;
  let hasGameEngine = false;
  root.traverse((obj) => {
    if ((obj as THREE.Bone).isBone) {
      boneCount++;
      const low = normalizeBoneName(obj.name);
      if (low.includes('mixamorig')) hasMixamo = true;
      if (low === 'hand_r' || low === 'pelvis' || low === 'upperarm_r' || low === 'thigh_r') {
        hasGameEngine = true;
      }
    }
  });
  const rigKind: RigKind = hasMixamo ? 'mixamo' : hasGameEngine ? 'game_engine' : 'custom';
  return { rigKind, boneCount };
}

function matchClips(clips: THREE.AnimationClip[]): {
  map: Partial<Record<AnimState, THREE.AnimationClip>>;
  names: Partial<Record<AnimState, string>>;
} {
  const map: Partial<Record<AnimState, THREE.AnimationClip>> = {};
  const names: Partial<Record<AnimState, string>> = {};
  for (const state of ANIM_STATES) {
    const patterns = CLIP_MATCHERS[state];
    for (const pat of patterns) {
      const hit = clips.find((c) => pat.test(c.name.toLowerCase()));
      if (hit) {
        map[state] = hit;
        names[state] = hit.name;
        break;
      }
    }
  }
  // If idle is missing but at least one clip exists, fall back to the first clip for idle
  if (!map.idle && clips.length > 0) {
    map.idle = clips[0];
    names.idle = clips[0].name;
  }
  return { map, names };
}

interface ParsedCharacterTemplate {
  asset: StoredCharacterAsset;
  baseScene: THREE.Group;
  animations: THREE.AnimationClip[];
  clipObjects: Partial<Record<AnimState, THREE.AnimationClip>>;
  normScale: number;
  normOffsetY: number;
}

export interface BoundActorOptions {
  coatColor?: number;
  hatColor?: number;
  hasFedora?: boolean;
  isPolice?: boolean;
  hasGun?: boolean;
  scale?: number;
}

export class BoundCharacter {
  readonly root = new THREE.Group();
  readonly isGlb: boolean;
  readonly assetId: string | null;

  private readonly inner: THREE.Object3D;
  private readonly mixer: THREE.AnimationMixer | null = null;
  private readonly actions = new Map<AnimState, THREE.AnimationAction>();
  private readonly fallback: CharacterParts | null = null;
  private readonly weaponSocket: THREE.Object3D | null = null;
  private readonly weaponMeshes = new Map<WeaponId, THREE.Group>();
  private readonly fedoraNode: THREE.Group | null = null;

  private activeState: AnimState = 'idle';
  private walkPhase = 0;
  private idleTime = Math.random() * 10;
  private currentWeapon: WeaponId = 'pistol';
  private weaponVisible = false;
  private disposed = false;

  // Procedural skeleton relaxation fallback for static A/T-pose GLBs without clips
  private readonly armL: THREE.Object3D | null = null;
  private readonly armR: THREE.Object3D | null = null;
  private readonly legL: THREE.Object3D | null = null;
  private readonly legR: THREE.Object3D | null = null;
  private readonly restArmL = new THREE.Euler();
  private readonly restArmR = new THREE.Euler();
  private readonly restLegL = new THREE.Euler();
  private readonly restLegR = new THREE.Euler();

  // Active ragdoll stumble & spring-damper recovery state
  private ragdollPitch = 0;
  private ragdollRoll = 0;
  private ragdollPitchVel = 0;
  private ragdollRollVel = 0;
  public ragdollRecovery = 9.0;

  constructor(template: ParsedCharacterTemplate | null, opts: BoundActorOptions, castShadow: boolean) {
    const actorScale = opts.scale ?? 1.0;

    if (template) {
      this.isGlb = true;
      this.assetId = template.asset.id;

      const cloned = cloneSkinnedScene(template.baseScene) as THREE.Group;
      cloned.traverse((obj) => {
        if ((obj as THREE.Mesh).isMesh) {
          const mesh = obj as THREE.Mesh;
          mesh.castShadow = castShadow;
          mesh.receiveShadow = true;
          mesh.frustumCulled = false;
        }
      });

      const finalScale = template.normScale * template.asset.scaleMult * actorScale;
      cloned.scale.setScalar(finalScale);
      cloned.position.y = template.normOffsetY * template.asset.scaleMult * actorScale + template.asset.yOffset;
      this.root.add(cloned);
      this.inner = cloned;

      if (template.animations.length > 0) {
        this.mixer = new THREE.AnimationMixer(cloned);
        for (const state of ANIM_STATES) {
          const clip = template.clipObjects[state];
          if (!clip) continue;
          const action = this.mixer.clipAction(clip);
          if (state === 'hit' || state === 'down') {
            action.loop = THREE.LoopOnce;
            action.clampWhenFinished = true;
          } else {
            action.loop = THREE.LoopRepeat;
          }
          this.actions.set(state, action);
        }
        const initial = this.actions.get('idle') ?? this.actions.values().next().value;
        if (initial) initial.play();
      } else {
        // Static GLB (e.g. MPFB2 export without Mixamo clips): capture arm & leg bones to relax T/A-pose
        this.armL = findBone(cloned, ['mixamorigleftarm', 'mixamorig:leftarm', 'upperarm_l', 'upperarm.l', 'leftarm', 'arm_l', 'l_upperarm', 'def-upper_arm.l']);
        this.armR = findBone(cloned, ['mixamorigrightarm', 'mixamorig:rightarm', 'upperarm_r', 'upperarm.r', 'rightarm', 'arm_r', 'r_upperarm', 'def-upper_arm.r']);
        this.legL = findBone(cloned, ['mixamorigleftupleg', 'mixamorig:leftupleg', 'thigh_l', 'thigh.l', 'leftupleg', 'l_thigh', 'def-thigh.l']);
        this.legR = findBone(cloned, ['mixamorigrightupleg', 'mixamorig:rightupleg', 'thigh_r', 'thigh.r', 'rightupleg', 'r_thigh', 'def-thigh.r']);
        if (this.armL) {
          this.restArmL.copy(this.armL.rotation);
          this.armL.rotation.z += 0.92;
        }
        if (this.armR) {
          this.restArmR.copy(this.armR.rotation);
          this.armR.rotation.z -= 0.92;
        }
        if (this.legL) this.restLegL.copy(this.legL.rotation);
        if (this.legR) this.restLegR.copy(this.legR.rotation);
      }

      // Attach weapon socket to right-hand bone (supports Mixamo & Game Engine rigs)
      const handBone = findBone(cloned, RIGHT_HAND_CANDIDATES);
      if (handBone) {
        const socket = new THREE.Group();
        socket.name = 'ek_weapon_socket';
        // Counter-scale so weapon stays real-world size inside normalized bone hierarchy
        const inv = 1 / Math.max(0.05, finalScale);
        socket.scale.setScalar(inv);
        socket.rotation.set(Math.PI * 0.5, 0, 0);
        handBone.add(socket);
        this.weaponSocket = socket;
      } else {
        const socket = new THREE.Group();
        socket.position.set(0.28, 1.08, -0.24);
        this.root.add(socket);
        this.weaponSocket = socket;
      }

      // Optional procedural fedora attached to head bone
      if (template.asset.attachFedora) {
        const headBone = findBone(cloned, HEAD_CANDIDATES);
        const hat = createFedoraAccessory(opts.hatColor ?? 0x1a1715);
        if (headBone) {
          const inv = 1 / Math.max(0.05, finalScale);
          hat.scale.setScalar(inv * 0.98);
          hat.position.set(0, 0.14 * inv, 0);
          headBone.add(hat);
        } else {
          hat.position.set(0, 1.66 * actorScale, 0);
          this.root.add(hat);
        }
        this.fedoraNode = hat;
      }
    } else {
      this.isGlb = false;
      this.assetId = null;

      const parts = createCharacterModel({
        coatColor: opts.coatColor ?? 0x3b3532,
        hatColor: opts.hatColor,
        hasFedora: opts.hasFedora,
        isPolice: opts.isPolice,
        hasGun: false,
        scale: actorScale,
      });
      parts.group.traverse((obj) => {
        if ((obj as THREE.Mesh).isMesh) {
          obj.castShadow = castShadow;
          obj.receiveShadow = true;
        }
      });
      this.root.add(parts.group);
      this.inner = parts.group;
      this.fallback = parts;

      const socket = new THREE.Group();
      socket.position.set(0, -0.27, -0.05);
      socket.rotation.x = -Math.PI * 0.5;
      parts.rightArm.add(socket);
      this.weaponSocket = socket;
    }

    if (opts.hasGun && this.weaponSocket) {
      for (const wid of ['pistol', 'shotgun', 'thompson'] as WeaponId[]) {
        const mesh = createWeaponProp(wid);
        mesh.visible = false;
        this.weaponSocket.add(mesh);
        this.weaponMeshes.set(wid, mesh);
      }
    }
  }

  setWeapon(weaponId: WeaponId, visible: boolean): void {
    this.currentWeapon = weaponId;
    this.weaponVisible = visible;
    for (const [id, mesh] of this.weaponMeshes) {
      mesh.visible = visible && id === weaponId;
    }
  }

  setTransform(x: number, y: number, z: number, yaw: number): void {
    this.root.position.set(x, y, z);
    this.root.rotation.y = yaw;
  }

  setVisible(visible: boolean): void {
    this.root.visible = visible;
  }

  /**
   * Triggers an active-ragdoll physical impulse snap (gunfire hit or vehicle graze)
   * that smoothly springs back into balanced stance via PD torque recovery.
   */
  triggerImpulse(dirX: number, dirZ: number, strength = 1.0): void {
    const yaw = this.root.rotation.y;
    const sin = Math.sin(yaw);
    const cos = Math.cos(yaw);
    // Project world hit vector into actor local pitch/roll axes
    const localFwd = -dirX * sin - dirZ * cos;
    const localSide = dirX * cos - dirZ * sin;
    this.ragdollPitchVel += localFwd * 7.5 * strength;
    this.ragdollRollVel += localSide * 6.2 * strength;
  }

  update(state: AnimState, speedRatio: number, dt: number, aimPitch = 0): void {
    if (this.disposed) return;

    // Active ragdoll PD spring-damper recovery (blends seamlessly over clips & procedural rigs)
    const k = this.ragdollRecovery * 6.2;
    const d = this.ragdollRecovery * 1.45;
    this.ragdollPitchVel += (-this.ragdollPitch * k - this.ragdollPitchVel * d) * dt;
    this.ragdollRollVel += (-this.ragdollRoll * k - this.ragdollRollVel * d) * dt;
    this.ragdollPitch = THREE.MathUtils.clamp(this.ragdollPitch + this.ragdollPitchVel * dt, -0.75, 0.75);
    this.ragdollRoll = THREE.MathUtils.clamp(this.ragdollRoll + this.ragdollRollVel * dt, -0.65, 0.65);

    // Subtle upper-body IK lean toward aim/sprint pitch
    const ikLean = state === 'aim' ? aimPitch * 0.22 : state === 'run' ? 0.08 * Math.min(1.2, speedRatio) : 0;

    if (this.mixer && this.actions.size > 0) {
      const targetAction =
        this.actions.get(state) ??
        (state === 'run' ? this.actions.get('walk') : undefined) ??
        (state === 'crouch' || state === 'aim' ? this.actions.get('idle') : undefined) ??
        this.actions.get('idle');

      if (state !== this.activeState) {
        const prevAction = this.actions.get(this.activeState);
        if (targetAction && targetAction !== prevAction) {
          targetAction.reset();
          if (state === 'walk' || state === 'run') {
            targetAction.setEffectiveTimeScale(Math.max(0.65, Math.min(1.6, speedRatio || 1)));
          } else {
            targetAction.setEffectiveTimeScale(1);
          }
          targetAction.fadeIn(state === 'hit' ? 0.08 : 0.18).play();
          if (prevAction) prevAction.fadeOut(state === 'hit' ? 0.08 : 0.18);
        }
        this.activeState = state;
      } else if (targetAction && (state === 'walk' || state === 'run')) {
        targetAction.setEffectiveTimeScale(Math.max(0.5, Math.min(1.65, speedRatio || 1)));
      }

      // If rig lacks dedicated down/crouch clip, supplement gently on root inner mesh
      if (state === 'down' && !this.actions.has('down')) {
        this.inner.rotation.x = THREE.MathUtils.damp(this.inner.rotation.x, Math.PI * 0.48, 8, dt);
        this.inner.rotation.z = THREE.MathUtils.damp(this.inner.rotation.z, this.ragdollRoll, 10, dt);
      } else {
        this.inner.rotation.x = THREE.MathUtils.damp(this.inner.rotation.x, ikLean + this.ragdollPitch, 10, dt);
        this.inner.rotation.z = THREE.MathUtils.damp(this.inner.rotation.z, this.ragdollRoll, 10, dt);
      }

      this.mixer.update(dt);
      return;
    }

    // Static GLB procedural pose relaxation & walk/aim/breathe animation (eliminates rigid T/A-pose!)
    this.activeState = state;
    this.idleTime += dt;
    if (!this.fallback) {
      const isMoving = state === 'walk' || state === 'run';
      const swing = isMoving ? Math.sin((this.walkPhase += dt * (state === 'run' ? 12 : 7.5))) * (state === 'run' ? 0.5 : 0.34) : 0;
      const breath = Math.sin(this.idleTime * 2.1) * 0.03;
      if (state === 'down') {
        this.inner.rotation.x = THREE.MathUtils.damp(this.inner.rotation.x, Math.PI * 0.48, 8, dt);
        return;
      }
      this.inner.rotation.x = THREE.MathUtils.damp(this.inner.rotation.x, ikLean + this.ragdollPitch, 10, dt);
      this.inner.rotation.z = THREE.MathUtils.damp(this.inner.rotation.z, this.ragdollRoll, 10, dt);
      if (this.armL) {
        const dropL = this.restArmL.z + 0.92 + breath;
        this.armL.rotation.z = THREE.MathUtils.damp(this.armL.rotation.z, dropL, 8, dt);
        this.armL.rotation.x = this.restArmL.x + (state === 'aim' ? -0.6 : -swing * 0.65);
      }
      if (this.armR) {
        const dropR = this.restArmR.z - 0.92 - breath;
        this.armR.rotation.z = THREE.MathUtils.damp(this.armR.rotation.z, dropR, 8, dt);
        const aimLift = state === 'aim' || this.weaponVisible ? -1.15 - aimPitch * 0.4 : swing * 0.65;
        this.armR.rotation.x = this.restArmR.x + aimLift;
      }
      if (this.legL) this.legL.rotation.x = this.restLegL.x + swing;
      if (this.legR) this.legR.rotation.x = this.restLegR.x - swing;
      return;
    }

    const fb = this.fallback;
    if (state === 'down') {
      fb.group.rotation.x = THREE.MathUtils.damp(fb.group.rotation.x, Math.PI * 0.48, 9, dt);
      fb.leftLeg.rotation.x *= 0.8;
      fb.rightLeg.rotation.x *= 0.8;
      return;
    }
    fb.group.rotation.x = THREE.MathUtils.damp(fb.group.rotation.x, 0, 10, dt);

    if (state === 'hit') {
      fb.bodyGroup.rotation.x = THREE.MathUtils.damp(fb.bodyGroup.rotation.x, -0.25 + this.ragdollPitch, 16, dt);
      fb.bodyGroup.rotation.z = THREE.MathUtils.damp(fb.bodyGroup.rotation.z, this.ragdollRoll, 14, dt);
      return;
    }
    fb.bodyGroup.rotation.x = THREE.MathUtils.damp(fb.bodyGroup.rotation.x, ikLean + this.ragdollPitch, 10, dt);
    fb.bodyGroup.rotation.z = THREE.MathUtils.damp(fb.bodyGroup.rotation.z, this.ragdollRoll, 10, dt);

    const isMoving = state === 'walk' || state === 'run' || (state === 'aim' && speedRatio > 0.1) || (state === 'crouch' && speedRatio > 0.1);
    if (isMoving) {
      const rate = state === 'run' ? 14 : 8.5;
      this.walkPhase += dt * rate * Math.max(0.5, speedRatio || 1);
      const swing = Math.sin(this.walkPhase) * (state === 'run' ? 0.56 : 0.42);
      fb.leftLeg.rotation.x = swing;
      fb.rightLeg.rotation.x = -swing;
      fb.leftArm.rotation.x = state === 'aim' ? -1.05 : -swing * 0.65;
    } else {
      fb.leftLeg.rotation.x *= 0.8;
      fb.rightLeg.rotation.x *= 0.8;
      fb.leftArm.rotation.x *= 0.8;
    }

    if (state === 'aim' || this.weaponVisible) {
      fb.rightArm.rotation.x = 1.48 - aimPitch * 0.6;
      if (this.currentWeapon !== 'pistol') {
        fb.leftArm.rotation.x = 1.25 - aimPitch * 0.5;
      }
    } else {
      fb.rightArm.rotation.x *= 0.78;
    }

    const targetY = state === 'crouch' ? -0.34 : 0;
    fb.bodyGroup.position.y = THREE.MathUtils.damp(fb.bodyGroup.position.y, targetY, 12, dt);
  }

  dispose(): void {
    this.disposed = true;
    if (this.mixer) {
      this.mixer.stopAllAction();
      this.mixer.uncacheRoot(this.inner);
    }
    this.weaponMeshes.clear();
    if (this.fedoraNode) {
      this.fedoraNode.removeFromParent();
    }
    this.root.removeFromParent();
  }
}

function disposeTemplateResources(root: THREE.Object3D): void {
  const geometries = new Set<THREE.BufferGeometry>();
  const materials = new Set<THREE.Material>();
  root.traverse((obj) => {
    if ((obj as THREE.Mesh).isMesh) {
      const m = obj as THREE.Mesh;
      if (m.geometry) geometries.add(m.geometry);
      const mats = Array.isArray(m.material) ? m.material : [m.material];
      for (const mat of mats) {
        if (mat) materials.add(mat);
      }
    }
  });
  geometries.forEach((g) => g.dispose());
  materials.forEach((m) => {
    for (const val of Object.values(m)) {
      if (val && (val as THREE.Texture).isTexture) {
        (val as THREE.Texture).dispose();
      }
    }
    m.dispose();
  });
}

export class RiggedCharacterManager {
  private readonly dracoLoader = new DRACOLoader();
  private readonly loader = new GLTFLoader();
  private readonly isSoftwareGl: boolean;
  private readonly templates = new Map<string, ParsedCharacterTemplate>();
  private readonly roleIds: Record<CharacterRole, string[]> = {
    player: [],
    pedestrian: [],
    rival: [],
    police: [],
  };
  private readonly onRoleUpdated: (role: CharacterRole, message?: string) => void;

  constructor(isSoftwareGl: boolean, onRoleUpdated: (role: CharacterRole, message?: string) => void) {
    this.isSoftwareGl = isSoftwareGl;
    this.onRoleUpdated = onRoleUpdated;
    this.dracoLoader.setDecoderPath('/assets/draco/');
    this.loader.setDRACOLoader(this.dracoLoader);
  }

  async hydrateFromStorage(): Promise<void> {
    const stored = await listStoredAssets();
    for (const item of stored) {
      try {
        const tpl = await this.parseAsset(item);
        this.registerTemplate(tpl);
        this.onRoleUpdated(item.role);
      } catch {
        // Leave broken cached entries untouched without crashing boot
      }
    }
  }

  private parseAsset(asset: StoredCharacterAsset): Promise<ParsedCharacterTemplate> {
    return new Promise((resolve, reject) => {
      // Slice copy because GLTFLoader may detach/transfer the buffer
      const copy = asset.buffer.slice(0);
      this.loader.parse(
        copy,
        '',
        (gltf) => {
          const baseScene = gltf.scene;
          const box = new THREE.Box3().setFromObject(baseScene);
          const size = new THREE.Vector3();
          box.getSize(size);
          const height = Math.max(0.05, size.y);
          const normScale = TARGET_HEIGHT_METERS / height;
          const normOffsetY = -box.min.y * normScale;

          const rigInfo = detectRigInfo(baseScene);
          const matched = matchClips(gltf.animations);
          const hasWeaponSocket = findBone(baseScene, RIGHT_HAND_CANDIDATES) !== null;
          const hasHeadSocket = findBone(baseScene, HEAD_CANDIDATES) !== null;
          // Left hand check keeps bone diagnostics clean if inspected
          void findBone(baseScene, LEFT_HAND_CANDIDATES);

          const updated: StoredCharacterAsset = {
            ...asset,
            rigKind: rigInfo.rigKind,
            boneCount: rigInfo.boneCount,
            clipMap: matched.names,
            availableClips: gltf.animations.map((c) => c.name),
            hasWeaponSocket,
            hasHeadSocket,
          };

          resolve({
            asset: updated,
            baseScene,
            animations: gltf.animations,
            clipObjects: matched.map,
            normScale,
            normOffsetY,
          });
        },
        (err) => reject(err)
      );
    });
  }

  private registerTemplate(tpl: ParsedCharacterTemplate): void {
    const role = tpl.asset.role;
    if (!ROLE_META[role].multiVariant) {
      // Replace existing single hero slot
      for (const oldId of this.roleIds[role]) {
        const old = this.templates.get(oldId);
        if (old) disposeTemplateResources(old.baseScene);
        this.templates.delete(oldId);
        void deleteStoredAsset(oldId);
      }
      this.roleIds[role] = [];
    }
    this.templates.set(tpl.asset.id, tpl);
    if (!this.roleIds[role].includes(tpl.asset.id)) {
      this.roleIds[role].push(tpl.asset.id);
    }
  }

  async uploadGlb(role: CharacterRole, file: File): Promise<CharacterAssetSummary> {
    if (!file.name.toLowerCase().endsWith('.glb')) {
      throw new Error('Select a binary .glb file exported from Blender / MPFB2.');
    }
    const buffer = await file.arrayBuffer();
    if (!isValidGlbBuffer(buffer)) {
      throw new Error('Invalid .glb header. Re-export using binary glTF (.glb) format.');
    }

    const tempAsset: StoredCharacterAsset = {
      id: `${role}_${Date.now()}_${Math.random().toString(36).slice(2, 7)}`,
      role,
      filename: file.name,
      buffer,
      byteSize: buffer.byteLength,
      rigKind: 'custom',
      boneCount: 0,
      clipMap: {},
      availableClips: [],
      hasWeaponSocket: false,
      hasHeadSocket: false,
      scaleMult: 1.0,
      yOffset: 0,
      attachFedora: ROLE_META[role].defaultFedora,
      uploadedAt: Date.now(),
    };

    const parsed = await this.parseAsset(tempAsset);
    if (parsed.asset.boneCount === 0) {
      disposeTemplateResources(parsed.baseScene);
      throw new Error('No armature bones found. Export with the MPFB2 Game Engine or Mixamo rig.');
    }

    this.registerTemplate(parsed);
    await putStoredAsset(parsed.asset);

    const matchedCount = Object.keys(parsed.asset.clipMap).length;
    const rigLabel =
      parsed.asset.rigKind === 'mixamo'
        ? 'Mixamo'
        : parsed.asset.rigKind === 'game_engine'
        ? 'Game Engine'
        : 'Custom';
    this.onRoleUpdated(
      role,
      `${ROLE_META[role].shortLabel} rig loaded — ${rigLabel} (${parsed.asset.boneCount} bones, ${matchedCount} clips)`
    );
    return toAssetSummary(parsed.asset);
  }

  async updateTweaks(
    id: string,
    patch: Partial<Pick<StoredCharacterAsset, 'scaleMult' | 'yOffset' | 'attachFedora'>>
  ): Promise<void> {
    const tpl = this.templates.get(id);
    if (!tpl) return;
    tpl.asset = { ...tpl.asset, ...patch };
    await putStoredAsset(tpl.asset);
    this.onRoleUpdated(tpl.asset.role);
  }

  async removeAsset(id: string): Promise<void> {
    const tpl = this.templates.get(id);
    if (!tpl) return;
    const role = tpl.asset.role;
    this.roleIds[role] = this.roleIds[role].filter((x) => x !== id);
    disposeTemplateResources(tpl.baseScene);
    this.templates.delete(id);
    await deleteStoredAsset(id);
    this.onRoleUpdated(role, `Removed ${tpl.asset.filename}`);
  }

  async resetRole(role: CharacterRole): Promise<void> {
    const ids = [...this.roleIds[role]];
    for (const id of ids) {
      const tpl = this.templates.get(id);
      if (tpl) disposeTemplateResources(tpl.baseScene);
      this.templates.delete(id);
      await deleteStoredAsset(id);
    }
    this.roleIds[role] = [];
    this.onRoleUpdated(role, `${ROLE_META[role].shortLabel} reset to procedural fallback`);
  }

  getSummaries(): Record<CharacterRole, CharacterAssetSummary[]> {
    const out: Record<CharacterRole, CharacterAssetSummary[]> = {
      player: [],
      pedestrian: [],
      rival: [],
      police: [],
    };
    for (const role of ['player', 'pedestrian', 'rival', 'police'] as CharacterRole[]) {
      for (const id of this.roleIds[role]) {
        const tpl = this.templates.get(id);
        if (tpl) out[role].push(toAssetSummary(tpl.asset));
      }
    }
    return out;
  }

  createActor(role: CharacterRole, variantIndex: number, opts: BoundActorOptions): BoundCharacter {
    const ids = this.roleIds[role];
    const tpl = ids.length > 0 ? this.templates.get(ids[variantIndex % ids.length]) ?? null : null;
    return new BoundCharacter(tpl, opts, !this.isSoftwareGl);
  }

  /**
   * Automatically fetches & binds every default character listed in
   * /assets/cc0/models/characters_index.json (generated by npm run ingest:characters)
   * into any role that does not already have a custom user-uploaded GLB override.
   */
  async loadDefaultCharacters(): Promise<number> {
    let entries: {
      id: string;
      filename: string;
      roles: CharacterRole[];
      attachFedora?: boolean;
      url: string;
    }[] = [];
    try {
      const res = await fetch('/assets/cc0/models/characters_index.json');
      if (!res.ok) return 0;
      const data = (await res.json()) as { characters?: typeof entries };
      entries = data.characters ?? [];
    } catch {
      return 0;
    }

    const bufferCache = new Map<string, ArrayBuffer>();
    let loadedCount = 0;

    for (const entry of entries) {
      let buffer = bufferCache.get(entry.url);
      if (!buffer) {
        try {
          const res = await fetch(entry.url);
          if (!res.ok) continue;
          buffer = await res.arrayBuffer();
          if (!isValidGlbBuffer(buffer)) continue;
          bufferCache.set(entry.url, buffer);
        } catch {
          continue;
        }
      }

      for (const role of entry.roles) {
        if (!(role in this.roleIds)) continue;
        // Preserve custom Asset Studio [K] overrides if the user already uploaded one
        if (this.roleIds[role].some((id) => !id.startsWith('default_'))) continue;
        const tplId = `default_${entry.id}_${role}`;
        if (this.templates.has(tplId)) continue;

        try {
          const tempAsset: StoredCharacterAsset = {
            id: tplId,
            role,
            filename: entry.filename,
            buffer: buffer.slice(0),
            byteSize: buffer.byteLength,
            rigKind: 'custom',
            boneCount: 0,
            clipMap: {},
            availableClips: [],
            hasWeaponSocket: false,
            hasHeadSocket: false,
            scaleMult: 1.0,
            yOffset: 0,
            attachFedora: entry.attachFedora ?? false,
            uploadedAt: 0,
          };
          const parsed = await this.parseAsset(tempAsset);
          if (parsed.asset.boneCount === 0) {
            disposeTemplateResources(parsed.baseScene);
            continue;
          }
          this.templates.set(tplId, parsed);
          if (!this.roleIds[role].includes(tplId)) {
            this.roleIds[role].push(tplId);
          }
          loadedCount++;
          this.onRoleUpdated(role);
        } catch {
          // Skip faulty asset cleanly without crashing game boot
        }
      }
    }
    return loadedCount;
  }

  dispose(): void {
    for (const tpl of this.templates.values()) {
      disposeTemplateResources(tpl.baseScene);
    }
    this.templates.clear();
    this.dracoLoader.dispose();
  }
}
