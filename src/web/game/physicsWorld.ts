// Real 3D Rigid-Body Gaming Physics Engine (cannon-es)
// Provides solid collisions, sliding walls, vehicle-to-vehicle bumper physics,
// solid enemy/officer/player separation (eliminating entities attaching to the player),
// and impulse-based knockback on gunfire & vehicle impacts.

import * as CANNON from 'cannon-es';

const GROUP_GROUND = 1;
const GROUP_WALL = 2;
const GROUP_ACTOR = 4;
const GROUP_VEHICLE = 8;

export interface PhysicsColliderRect {
  minX: number;
  maxX: number;
  minZ: number;
  maxZ: number;
}

export class GamePhysicsWorld {
  readonly world: CANNON.World;
  private readonly matGround: CANNON.Material;
  private readonly matWall: CANNON.Material;
  private readonly matActor: CANNON.Material;
  private readonly matVehicle: CANNON.Material;
  private accumulator = 0;
  private readonly fixedDt = 1 / 60;

  readonly playerBody: CANNON.Body;
  readonly playerCarBody: CANNON.Body;

  constructor() {
    this.world = new CANNON.World({
      gravity: new CANNON.Vec3(0, -18, 0),
    });
    this.world.broadphase = new CANNON.SAPBroadphase(this.world);
    this.world.allowSleep = false;

    this.matGround = new CANNON.Material('ground');
    this.matWall = new CANNON.Material('wall');
    this.matActor = new CANNON.Material('actor');
    this.matVehicle = new CANNON.Material('vehicle');

    this.world.addContactMaterial(new CANNON.ContactMaterial(this.matActor, this.matGround, {
      friction: 0.25,
      restitution: 0.0,
    }));
    this.world.addContactMaterial(new CANNON.ContactMaterial(this.matActor, this.matWall, {
      friction: 0.02,
      restitution: 0.0,
    }));
    this.world.addContactMaterial(new CANNON.ContactMaterial(this.matActor, this.matActor, {
      friction: 0.05,
      restitution: 0.12,
    }));
    this.world.addContactMaterial(new CANNON.ContactMaterial(this.matActor, this.matVehicle, {
      friction: 0.08,
      restitution: 0.28,
    }));
    this.world.addContactMaterial(new CANNON.ContactMaterial(this.matVehicle, this.matGround, {
      friction: 0.35,
      restitution: 0.0,
    }));
    this.world.addContactMaterial(new CANNON.ContactMaterial(this.matVehicle, this.matWall, {
      friction: 0.18,
      restitution: 0.24,
    }));
    this.world.addContactMaterial(new CANNON.ContactMaterial(this.matVehicle, this.matVehicle, {
      friction: 0.2,
      restitution: 0.32,
    }));

    // Ground plane
    const ground = new CANNON.Body({
      mass: 0,
      material: this.matGround,
      collisionFilterGroup: GROUP_GROUND,
      collisionFilterMask: GROUP_ACTOR | GROUP_VEHICLE,
    });
    ground.addShape(new CANNON.Plane());
    ground.quaternion.setFromEuler(-Math.PI / 2, 0, 0);
    this.world.addBody(ground);

    // Player solid upright capsule-cylinder
    this.playerBody = this.createActorBody(0, 8, 0.46, 82);
    // Player vehicle solid chassis box
    this.playerCarBody = this.createVehicleBody(3.2, 3.5, 1.95, 4.4, 1450);
  }

  addBuildingBox(rect: PhysicsColliderRect, height = 16): CANNON.Body {
    const hw = Math.max(0.25, (rect.maxX - rect.minX) * 0.5);
    const hd = Math.max(0.25, (rect.maxZ - rect.minZ) * 0.5);
    const cx = (rect.minX + rect.maxX) * 0.5;
    const cz = (rect.minZ + rect.maxZ) * 0.5;
    const body = new CANNON.Body({
      mass: 0,
      material: this.matWall,
      collisionFilterGroup: GROUP_WALL,
      collisionFilterMask: GROUP_ACTOR | GROUP_VEHICLE,
      position: new CANNON.Vec3(cx, height * 0.5, cz),
    });
    body.addShape(new CANNON.Box(new CANNON.Vec3(hw, height * 0.5, hd)));
    this.world.addBody(body);
    return body;
  }

  addPropCylinder(x: number, z: number, radius: number, height = 1.4): CANNON.Body {
    const body = new CANNON.Body({
      mass: 0,
      material: this.matWall,
      collisionFilterGroup: GROUP_WALL,
      collisionFilterMask: GROUP_ACTOR | GROUP_VEHICLE,
      position: new CANNON.Vec3(x, height * 0.5, z),
    });
    body.addShape(new CANNON.Cylinder(radius, radius, height, 8));
    this.world.addBody(body);
    return body;
  }

  createDynamicProp(x: number, z: number, radius = 0.44, mass = 32, height = 0.96): CANNON.Body {
    const body = new CANNON.Body({
      mass,
      material: this.matActor,
      linearDamping: 0.45,
      angularDamping: 0.55,
      collisionFilterGroup: GROUP_ACTOR,
      collisionFilterMask: GROUP_GROUND | GROUP_WALL | GROUP_ACTOR | GROUP_VEHICLE,
      position: new CANNON.Vec3(x, height * 0.55, z),
    });
    body.addShape(new CANNON.Cylinder(radius, radius, height, 8));
    this.world.addBody(body);
    return body;
  }

  createActorBody(x: number, z: number, radius = 0.44, mass = 75): CANNON.Body {
    const height = 1.72;
    const body = new CANNON.Body({
      mass,
      material: this.matActor,
      fixedRotation: true,
      linearDamping: 0.9,
      collisionFilterGroup: GROUP_ACTOR,
      collisionFilterMask: GROUP_GROUND | GROUP_WALL | GROUP_ACTOR | GROUP_VEHICLE,
      position: new CANNON.Vec3(x, height * 0.5, z),
    });
    body.addShape(new CANNON.Cylinder(radius, radius, height, 10));
    this.world.addBody(body);
    return body;
  }

  createVehicleBody(x: number, z: number, width = 1.92, length = 4.35, mass = 1480): CANNON.Body {
    const height = 1.35;
    const body = new CANNON.Body({
      mass,
      material: this.matVehicle,
      fixedRotation: true,
      linearDamping: 0.72,
      collisionFilterGroup: GROUP_VEHICLE,
      collisionFilterMask: GROUP_GROUND | GROUP_WALL | GROUP_ACTOR | GROUP_VEHICLE,
      position: new CANNON.Vec3(x, height * 0.5, z),
    });
    body.addShape(new CANNON.Box(new CANNON.Vec3(width * 0.5, height * 0.5, length * 0.5)));
    this.world.addBody(body);
    return body;
  }

  createKinematicBox(x: number, z: number, width = 1.9, length = 4.2): CANNON.Body {
    const height = 1.35;
    const body = new CANNON.Body({
      mass: 0,
      type: CANNON.Body.KINEMATIC,
      material: this.matVehicle,
      collisionFilterGroup: GROUP_VEHICLE,
      collisionFilterMask: GROUP_GROUND | GROUP_ACTOR | GROUP_VEHICLE,
      position: new CANNON.Vec3(x, height * 0.5, z),
    });
    body.addShape(new CANNON.Box(new CANNON.Vec3(width * 0.5, height * 0.5, length * 0.5)));
    this.world.addBody(body);
    return body;
  }

  applyKnockback(body: CANNON.Body, dirX: number, dirZ: number, impulseStrength: number): void {
    body.applyImpulse(new CANNON.Vec3(dirX * impulseStrength, impulseStrength * 0.14, dirZ * impulseStrength));
  }

  setPlayerActive(onFoot: boolean, x: number, z: number): void {
    if (onFoot) {
      this.playerBody.collisionFilterMask = GROUP_GROUND | GROUP_WALL | GROUP_ACTOR | GROUP_VEHICLE;
    } else {
      // Park player body safely away from car so it never collides with own vehicle
      this.playerBody.collisionFilterMask = GROUP_GROUND;
      this.playerBody.position.set(x, -20, z);
      this.playerBody.velocity.set(0, 0, 0);
    }
  }

  /**
   * Steer a solid rigid body smoothly toward a desired XZ velocity while preserving
   * real cannon-es collision separation, wall sliding, and knockback momentum.
   */
  steerBodyVelocity(body: CANNON.Body, targetVx: number, targetVz: number, blend = 0.22): void {
    body.velocity.x += (targetVx - body.velocity.x) * blend;
    body.velocity.z += (targetVz - body.velocity.z) * blend;
  }

  removeBody(body: CANNON.Body): void {
    this.world.removeBody(body);
  }

  step(dt: number): void {
    const clamped = Math.min(0.05, Math.max(0, dt));
    this.accumulator += clamped;
    let steps = 0;
    while (this.accumulator >= this.fixedDt && steps < 4) {
      this.world.step(this.fixedDt);
      this.accumulator -= this.fixedDt;
      steps++;
    }
    // Clamp world perimeter cleanly so nobody flies off the map
    const clampXZ = (b: CANNON.Body) => {
      if (b.position.y < -5) return;
      b.position.x = Math.max(-90, Math.min(90, b.position.x));
      b.position.z = Math.max(-90, Math.min(90, b.position.z));
      if (b.position.y < 0.65) b.position.y = 0.65;
    };
    clampXZ(this.playerBody);
    clampXZ(this.playerCarBody);
  }

  dispose(): void {
    const all = [...this.world.bodies];
    for (const b of all) this.world.removeBody(b);
  }
}
