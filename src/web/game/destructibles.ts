// Destructible Physics Props Manager (cannon-es dynamic rigid bodies)
// Lets barrels & crates tumble across cobblestones when struck by gunfire or vehicles,
// shatter into wood/debris bursts on hard impact, and reset cleanly on respawn.

import * as THREE from 'three';
import * as CANNON from 'cannon-es';
import { GamePhysicsWorld } from './physicsWorld';

export interface DestructibleProp {
  id: string;
  mesh: THREE.Object3D;
  body: CANNON.Body;
  homePos: THREE.Vector3;
  homeRotY: number;
  kind: 'barrel' | 'crate';
  hp: number;
  broken: boolean;
  respawnTimer: number;
}

export class DestructiblePropSystem {
  readonly items: DestructibleProp[] = [];
  private readonly scene: THREE.Scene;
  private readonly physics: GamePhysicsWorld;
  private debrisPool: { mesh: THREE.Mesh; vx: number; vy: number; vz: number; rx: number; rz: number; life: number }[] = [];
  private debrisGeo = new THREE.BoxGeometry(0.18, 0.08, 0.34);
  private woodMat = new THREE.MeshStandardMaterial({ color: 0x6b472a, roughness: 0.88, metalness: 0.05 });

  constructor(scene: THREE.Scene, physics: GamePhysicsWorld) {
    this.scene = scene;
    this.physics = physics;

    for (let i = 0; i < 36; i++) {
      const m = new THREE.Mesh(this.debrisGeo, this.woodMat);
      m.visible = false;
      this.scene.add(m);
      this.debrisPool.push({ mesh: m, vx: 0, vy: 0, vz: 0, rx: 0, rz: 0, life: 0 });
    }
  }

  register(kind: 'barrel' | 'crate', mesh: THREE.Object3D, x: number, y: number, z: number, rotY: number): DestructibleProp {
    const body = this.physics.createDynamicProp(x, z, kind === 'barrel' ? 0.42 : 0.72, kind === 'barrel' ? 28 : 44, kind === 'barrel' ? 0.94 : 1.05);
    const prop: DestructibleProp = {
      id: `${kind}_${this.items.length}`,
      mesh,
      body,
      homePos: new THREE.Vector3(x, y, z),
      homeRotY: rotY,
      kind,
      hp: kind === 'barrel' ? 36 : 48,
      broken: false,
      respawnTimer: 0,
    };
    this.items.push(prop);
    return prop;
  }

  swapMesh(prop: DestructibleProp, nextMesh: THREE.Object3D): void {
    nextMesh.position.copy(prop.mesh.position);
    nextMesh.rotation.copy(prop.mesh.rotation);
    this.scene.add(nextMesh);
    this.scene.remove(prop.mesh);
    prop.mesh = nextMesh;
  }

  private spawnSplinters(x: number, y: number, z: number, count: number): void {
    let spawned = 0;
    for (let i = 0; i < this.debrisPool.length && spawned < count; i++) {
      const d = this.debrisPool[i];
      if (d.life > 0) continue;
      d.life = 1.6 + Math.random() * 0.9;
      d.mesh.position.set(x + (Math.random() - 0.5) * 0.4, y + 0.3, z + (Math.random() - 0.5) * 0.4);
      d.vx = (Math.random() - 0.5) * 7.5;
      d.vy = 2.8 + Math.random() * 4.5;
      d.vz = (Math.random() - 0.5) * 7.5;
      d.rx = (Math.random() - 0.5) * 14;
      d.rz = (Math.random() - 0.5) * 14;
      d.mesh.visible = true;
      spawned++;
    }
  }

  hitPoint(x: number, z: number, dirX: number, dirZ: number, damage: number, impulse: number): boolean {
    let hit = false;
    for (let i = 0; i < this.items.length; i++) {
      const p = this.items[i];
      if (p.broken) continue;
      const dx = p.body.position.x - x;
      const dz = p.body.position.z - z;
      const r = p.kind === 'barrel' ? 0.78 : 1.15;
      if (dx * dx + dz * dz < r * r) {
        hit = true;
        p.hp -= damage;
        p.body.applyImpulse(new CANNON.Vec3(dirX * impulse, impulse * 0.35, dirZ * impulse));
        this.spawnSplinters(p.body.position.x, p.body.position.y, p.body.position.z, 4);
        if (p.hp <= 0) {
          p.broken = true;
          p.respawnTimer = 45;
          p.mesh.visible = false;
          p.body.collisionFilterMask = 0;
          this.spawnSplinters(p.body.position.x, p.body.position.y, p.body.position.z, 10);
        }
      }
    }
    return hit;
  }

  update(dt: number, carX: number, carZ: number, carVx: number, carVz: number, inVehicle: boolean): { shattered: number; intact: number } {
    let shattered = 0;
    let intact = 0;
    const carSpeed = inVehicle ? Math.hypot(carVx, carVz) : 0;

    for (let i = 0; i < this.items.length; i++) {
      const p = this.items[i];
      if (p.broken) {
        p.respawnTimer -= dt;
        if (p.respawnTimer <= 0) {
          p.broken = false;
          p.hp = p.kind === 'barrel' ? 36 : 48;
          p.body.position.set(p.homePos.x, 0.55, p.homePos.z);
          p.body.velocity.set(0, 0, 0);
          p.body.angularVelocity.set(0, 0, 0);
          p.body.quaternion.setFromEuler(0, p.homeRotY, 0);
          p.body.collisionFilterMask = 1 | 2 | 4 | 8;
          p.mesh.visible = true;
        }
        continue;
      }
      intact++;

      // Vehicle ram smash impulse
      if (inVehicle && carSpeed > 4.0) {
        const dx = p.body.position.x - carX;
        const dz = p.body.position.z - carZ;
        if (dx * dx + dz * dz < 2.2 * 2.2) {
          const l = Math.hypot(dx, dz) || 1;
          p.body.applyImpulse(new CANNON.Vec3((dx / l) * carSpeed * 32, carSpeed * 9, (dz / l) * carSpeed * 32));
          p.hp -= carSpeed * 3.2;
          this.spawnSplinters(p.body.position.x, p.body.position.y, p.body.position.z, 6);
          if (p.hp <= 0) {
            p.broken = true;
            p.respawnTimer = 45;
            p.mesh.visible = false;
            p.body.collisionFilterMask = 0;
            shattered++;
            this.spawnSplinters(p.body.position.x, p.body.position.y, p.body.position.z, 10);
            continue;
          }
        }
      }

      // Sync visual mesh transform from cannon-es rigid body
      p.mesh.position.set(p.body.position.x, Math.max(0.14, p.body.position.y - 0.45), p.body.position.z);
      p.mesh.quaternion.set(p.body.quaternion.x, p.body.quaternion.y, p.body.quaternion.z, p.body.quaternion.w);
    }

    // Update shattered wood splinters
    for (let i = 0; i < this.debrisPool.length; i++) {
      const d = this.debrisPool[i];
      if (d.life <= 0) continue;
      d.life -= dt;
      if (d.life <= 0) {
        d.mesh.visible = false;
        continue;
      }
      d.vy -= 18 * dt;
      d.mesh.position.x += d.vx * dt;
      d.mesh.position.y += d.vy * dt;
      d.mesh.position.z += d.vz * dt;
      if (d.mesh.position.y < 0.08) {
        d.mesh.position.y = 0.08;
        d.vy *= -0.35;
        d.vx *= 0.65;
        d.vz *= 0.65;
      }
      d.mesh.rotation.x += d.rx * dt;
      d.mesh.rotation.z += d.rz * dt;
    }

    return { shattered, intact };
  }

  resetAll(): void {
    for (const p of this.items) {
      p.broken = false;
      p.hp = p.kind === 'barrel' ? 36 : 48;
      p.respawnTimer = 0;
      p.body.position.set(p.homePos.x, 0.55, p.homePos.z);
      p.body.velocity.set(0, 0, 0);
      p.body.angularVelocity.set(0, 0, 0);
      p.body.quaternion.setFromEuler(0, p.homeRotY, 0);
      p.body.collisionFilterMask = 1 | 2 | 4 | 8;
      p.mesh.visible = true;
    }
  }

  dispose(): void {
    for (const d of this.debrisPool) this.scene.remove(d.mesh);
    this.debrisGeo.dispose();
    this.woodMat.dispose();
    this.items.length = 0;
  }
}
