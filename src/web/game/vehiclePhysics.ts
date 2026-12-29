// Deterministic 60 Hz Sim-Cade 4-Wheel Vehicle Physics
// Models suspension pitch/roll/heave, Pacejka-inspired tire slip curve,
// wet-asphalt friction modifier, weight transfer, torque curve & automatic gearbox.

export type VehicleId = 'sedan' | 'taxi' | 'truck' | 'coupe';

export interface VehicleSpec {
  id: VehicleId;
  name: string;
  tagline: string;
  bodyColor: number;
  accentColor: number;
  mass: number; // kg
  maxSpeed: number; // m/s
  peakTorqueForce: number; // N
  brakeForce: number; // N
  dragCoeff: number;
  wheelbase: number; // m
  trackWidth: number; // m
  maxSteerAngle: number; // rad
  gearRatios: number[]; // forward ratios
  redlineRpm: number;
  idleRpm: number;
  cornerStiffness: number; // Pacejka slope
  peakGripDry: number;
  wetGripMult: number;
  handbrakeGripMult: number;
  pitchStiffness: number; // rad per (m/s^2)
  rollStiffness: number; // rad per (m/s^2)
  suspensionDamp: number;
  engineToneHz: number;
  isTaxi?: boolean;
  isTruck?: boolean;
  isCoupe?: boolean;
  isPolice?: boolean;
  length: number;
  width: number;
}

export const VEHICLE_SPECS: Record<VehicleId, VehicleSpec> = {
  sedan: {
    id: 'sedan',
    name: '1934 Hord Tudor',
    tagline: 'Balanced street cruiser',
    bodyColor: 0x1a2029,
    accentColor: 0xc8cdd4,
    mass: 1320,
    maxSpeed: 31, // ~112 km/h
    peakTorqueForce: 9200,
    brakeForce: 14500,
    dragCoeff: 0.42,
    wheelbase: 2.72,
    trackWidth: 1.56,
    maxSteerAngle: 0.54,
    gearRatios: [3.2, 2.05, 1.42, 1.0],
    redlineRpm: 5200,
    idleRpm: 780,
    cornerStiffness: 6.8,
    peakGripDry: 1.05,
    wetGripMult: 0.78,
    handbrakeGripMult: 0.34,
    pitchStiffness: 0.0085,
    rollStiffness: 0.011,
    suspensionDamp: 8.2,
    engineToneHz: 62,
    length: 4.35,
    width: 1.9,
  },
  taxi: {
    id: 'taxi',
    name: 'Checker Avenue Cab',
    tagline: 'Quick low-end torque',
    bodyColor: 0xdca722,
    accentColor: 0x1c1c1e,
    mass: 1380,
    maxSpeed: 29.5,
    peakTorqueForce: 10200,
    brakeForce: 15000,
    dragCoeff: 0.45,
    wheelbase: 2.78,
    trackWidth: 1.6,
    maxSteerAngle: 0.58,
    gearRatios: [3.4, 2.1, 1.45, 1.02],
    redlineRpm: 5400,
    idleRpm: 820,
    cornerStiffness: 7.2,
    peakGripDry: 1.02,
    wetGripMult: 0.8,
    handbrakeGripMult: 0.36,
    pitchStiffness: 0.0078,
    rollStiffness: 0.0098,
    suspensionDamp: 9.0,
    engineToneHz: 68,
    isTaxi: true,
    length: 4.4,
    width: 1.92,
  },
  truck: {
    id: 'truck',
    name: 'Bowery Delivery Hauler',
    tagline: 'Heavy ram momentum',
    bodyColor: 0x3b483f,
    accentColor: 0x8d877a,
    mass: 3100,
    maxSpeed: 22.5,
    peakTorqueForce: 14800,
    brakeForce: 18500,
    dragCoeff: 0.68,
    wheelbase: 3.35,
    trackWidth: 1.82,
    maxSteerAngle: 0.44,
    gearRatios: [3.9, 2.45, 1.62, 1.12],
    redlineRpm: 4100,
    idleRpm: 620,
    cornerStiffness: 5.5,
    peakGripDry: 0.9,
    wetGripMult: 0.74,
    handbrakeGripMult: 0.42,
    pitchStiffness: 0.0115,
    rollStiffness: 0.016,
    suspensionDamp: 6.2,
    engineToneHz: 44,
    isTruck: true,
    length: 5.3,
    width: 2.16,
  },
  coupe: {
    id: 'coupe',
    name: 'Mercer V8 Coupe',
    tagline: 'Sharp turn-in, wild tail',
    bodyColor: 0x7b1d22,
    accentColor: 0xe3d5c1,
    mass: 1080,
    maxSpeed: 39, // ~140 km/h
    peakTorqueForce: 11200,
    brakeForce: 16200,
    dragCoeff: 0.34,
    wheelbase: 2.58,
    trackWidth: 1.62,
    maxSteerAngle: 0.52,
    gearRatios: [3.1, 2.15, 1.56, 1.2, 0.94],
    redlineRpm: 6800,
    idleRpm: 940,
    cornerStiffness: 8.1,
    peakGripDry: 1.12,
    wetGripMult: 0.74,
    handbrakeGripMult: 0.28,
    pitchStiffness: 0.0062,
    rollStiffness: 0.0078,
    suspensionDamp: 11.2,
    engineToneHz: 84,
    isCoupe: true,
    length: 4.2,
    width: 1.88,
  },
};

export const VEHICLE_ORDER: VehicleId[] = ['sedan', 'taxi', 'truck', 'coupe'];

export interface VehicleTelemetry {
  speedKmh: number;
  rpm: number;
  redlineRpm: number;
  gear: number; // 0 = N, -1 = R, 1..N = forward
  gearLabel: string;
  slipIntensity: number; // 0..1 for audio/smoke/skidmarks
  braking: boolean;
  reversing: boolean;
  handbrake: boolean;
  pitch: number;
  roll: number;
  steerAngle: number;
}

export class SimCadeVehiclePhysics {
  spec: VehicleSpec;
  x = 3;
  z = 5;
  yaw = -Math.PI * 0.5;
  vx = 0;
  vz = 0;
  angVel = 0;

  // Suspension visual state
  pitch = 0;
  roll = 0;
  pitchVel = 0;
  rollVel = 0;
  steerAngle = 0;
  wheelSpin = 0;

  // Drivetrain state
  gear = 1;
  rpm = 800;
  shiftCooldown = 0;
  slipIntensity = 0;
  braking = false;
  reversing = false;
  handbrake = false;

  // Tuned health / upgrades
  health = 100;
  powerMult = 1.0;
  gripScale = 1.0;

  constructor(spec: VehicleSpec, x = 3, z = 5, yaw = -Math.PI * 0.5) {
    this.spec = spec;
    this.x = x;
    this.z = z;
    this.yaw = yaw;
    this.rpm = spec.idleRpm;
  }

  setSpec(spec: VehicleSpec): void {
    this.spec = spec;
    this.gear = 1;
    this.rpm = spec.idleRpm;
    this.health = 100;
  }

  // Smooth Pacejka-inspired lateral grip curve
  private lateralFriction(slipAngle: number, gripLimit: number, stiffness: number): number {
    const absS = Math.abs(slipAngle);
    const sign = slipAngle >= 0 ? 1 : -1;
    // Rapid rise to peak around ~0.22 rad, smooth gentle tailoff for controllable drifts
    const normalized = Math.sin(1.45 * Math.atan(stiffness * absS));
    return sign * normalized * gripLimit;
  }

  // Torque curve peaking ~62% of redline
  private torqueMultiplier(rpmNorm: number): number {
    const peak = 0.62;
    const d = rpmNorm - peak;
    return Math.max(0.42, 1.08 - d * d * 1.45);
  }

  step(
    dt: number,
    throttleInput: number, // -1..1
    steerInput: number, // -1 (right) .. 1 (left)
    handbrake: boolean,
    wetness: number, // 0..1
    resolveCollision: (cx: number, cz: number, radius: number) => { x: number; z: number; hit: boolean; nx: number; nz: number }
  ): { impactSpeed: number; skidRearLeft: boolean; skidRearRight: boolean } {
    const sp = this.spec;
    this.handbrake = handbrake;
    if (this.shiftCooldown > 0) this.shiftCooldown = Math.max(0, this.shiftCooldown - dt);

    const fx = -Math.sin(this.yaw);
    const fz = -Math.cos(this.yaw);
    const rx = Math.cos(this.yaw);
    const rz = -Math.sin(this.yaw);

    const vFwd = this.vx * fx + this.vz * fz;
    const vLat = this.vx * rx + this.vz * rz;
    const speed = Math.hypot(this.vx, this.vz);

    // Speed-sensitive steering (full lock slow, precision high speed)
    const speedFactor = 1 / (1 + speed * 0.042);
    const targetSteer = steerInput * sp.maxSteerAngle * Math.max(0.32, speedFactor);
    this.steerAngle += (targetSteer - this.steerAngle) * Math.min(1, 11.5 * dt);

    // Determine braking vs reversing vs accelerating
    const isMovingFwd = vFwd > 0.6;
    const isMovingBack = vFwd < -0.6;
    this.braking = (throttleInput < -0.05 && isMovingFwd) || (throttleInput > 0.05 && isMovingBack) || (handbrake && speed > 0.8);
    this.reversing = throttleInput < -0.05 && !isMovingFwd;

    // Automatic transmission ratio & RPM calculation
    const ratioCount = sp.gearRatios.length;
    const speedRatio = Math.max(0, Math.abs(vFwd)) / sp.maxSpeed;
    if (this.reversing) {
      this.gear = -1;
      const targetRpm = sp.idleRpm + Math.min(1, Math.abs(vFwd) / 10) * (sp.redlineRpm * 0.72 - sp.idleRpm);
      this.rpm += (targetRpm - this.rpm) * Math.min(1, 10 * dt);
    } else {
      const curMaxNorm = this.gear / ratioCount;
      const curMinNorm = (this.gear - 1) / ratioCount;
      if (this.shiftCooldown <= 0) {
        if (this.gear < ratioCount && speedRatio > curMaxNorm * 0.88 && throttleInput > 0.1) {
          this.gear += 1;
          this.shiftCooldown = 0.28;
        } else if (this.gear > 1 && speedRatio < curMinNorm * 0.85) {
          this.gear -= 1;
          this.shiftCooldown = 0.22;
        }
      }
      const gearSpan = 1 / ratioCount;
      const inGearNorm = Math.max(0, Math.min(1.04, (speedRatio - (this.gear - 1) * gearSpan * 0.82) / gearSpan));
      const targetRpm = sp.idleRpm + inGearNorm * (sp.redlineRpm - sp.idleRpm);
      this.rpm += (targetRpm - this.rpm) * Math.min(1, (throttleInput > 0.05 ? 9 : 5.5) * dt);
    }
    const rpmNorm = Math.max(0, Math.min(1, (this.rpm - sp.idleRpm) / (sp.redlineRpm - sp.idleRpm)));

    // Wet-asphalt grip, custom F3 tire-friction scale & weight transfer
    const gripEnv = sp.peakGripDry * this.gripScale * (1 - wetness * (1 - sp.wetGripMult));
    let longForce = 0;

    if (this.braking && !handbrake) {
      longForce = (vFwd > 0 ? -1 : 1) * sp.brakeForce * Math.abs(throttleInput);
      // Soft ABS limit
      const maxBrake = sp.mass * 9.81 * gripEnv * 1.05;
      longForce = Math.max(-maxBrake, Math.min(maxBrake, longForce));
    } else if (this.reversing) {
      longForce = throttleInput * sp.peakTorqueForce * 0.58 * this.powerMult;
    } else if (throttleInput > 0.05) {
      const shiftCut = this.shiftCooldown > 0.14 ? 0.35 : 1.0;
      const gearMult = this.gear > 0 ? sp.gearRatios[this.gear - 1] / 2.2 : 1.0;
      longForce = throttleInput * sp.peakTorqueForce * gearMult * this.torqueMultiplier(rpmNorm) * shiftCut * this.powerMult;
    }

    if (handbrake && speed > 0.2) {
      longForce += (vFwd >= 0 ? -1 : 1) * sp.brakeForce * 0.48;
    }

    // Aerodynamic + rolling drag
    const drag = sp.dragCoeff * vFwd * Math.abs(vFwd) + vFwd * 165;
    longForce -= drag;

    const aLong = longForce / sp.mass;
    const weightTransfer = Math.max(-0.28, Math.min(0.28, aLong * 0.025));
    const frontLoad = 0.5 - weightTransfer;
    const rearLoad = 0.5 + weightTransfer;

    // Front & rear tire slip angles
    const halfWb = sp.wheelbase * 0.5;
    const vLatFront = vLat + this.angVel * halfWb;
    const vLatRear = vLat - this.angVel * halfWb;
    const safeFwd = Math.max(2.2, Math.abs(vFwd));
    const fwdSign = vFwd >= -0.1 ? 1 : -1;

    const slipFront = Math.atan2(vLatFront, safeFwd) - this.steerAngle * fwdSign;
    const slipRear = Math.atan2(vLatRear, safeFwd);

    const fGrip = gripEnv * (0.85 + frontLoad * 0.65);
    const rGrip = gripEnv * (0.85 + rearLoad * 0.65) * (handbrake ? sp.handbrakeGripMult : 1.0);

    const latForceFront = -this.lateralFriction(slipFront, fGrip * sp.mass * 5.4, sp.cornerStiffness);
    const latForceRear = -this.lateralFriction(slipRear, rGrip * sp.mass * 5.4, sp.cornerStiffness * (handbrake ? 0.55 : 1.0));

    const totalLatForce = (latForceFront + latForceRear) * (speed < 0.8 ? speed / 0.8 : 1);
    const aLat = totalLatForce / sp.mass;

    // Yaw torque from front/rear lateral imbalance + subtle arcade stability assist
    const yawTorque = (latForceFront * halfWb - latForceRear * halfWb) * 0.95;
    const inertia = sp.mass * (sp.length * sp.length + sp.width * sp.width) / 10.5;
    let angAccel = yawTorque / Math.max(400, inertia);

    // Ensure intuitive low-speed steering response
    if (speed > 0.35 && speed < 8) {
      const turnRate = (vFwd / sp.wheelbase) * Math.tan(this.steerAngle);
      this.angVel += (turnRate - this.angVel) * Math.min(1, 5.0 * dt);
    } else {
      this.angVel += angAccel * dt;
    }

    // Angular damping keeps drift snaps recoverable & buttery
    const angDamp = handbrake ? 2.4 : 4.2;
    this.angVel *= Math.exp(-angDamp * dt);
    if (speed < 0.25 && Math.abs(throttleInput) < 0.05) {
      this.angVel = 0;
    }

    // Integrate world velocity
    const ax = fx * aLong + rx * aLat;
    const az = fz * aLong + rz * aLat;
    this.vx += ax * dt;
    this.vz += az * dt;

    // Gentle low-speed stop clamping
    const newSpeed = Math.hypot(this.vx, this.vz);
    if (newSpeed < 0.14 && Math.abs(throttleInput) < 0.05) {
      this.vx = 0;
      this.vz = 0;
    } else if (newSpeed > sp.maxSpeed) {
      const k = sp.maxSpeed / newSpeed;
      this.vx *= k;
      this.vz *= k;
    }

    this.yaw += this.angVel * dt;

    // Position integration + collision bounce
    const candX = this.x + this.vx * dt;
    const candZ = this.z + this.vz * dt;
    const res = resolveCollision(candX, candZ, sp.width * 0.68);
    let impactSpeed = 0;
    if (res.hit) {
      const vn = this.vx * res.nx + this.vz * res.nz;
      if (vn < -1.5) {
        impactSpeed = -vn;
        this.vx -= 1.32 * vn * res.nx;
        this.vz -= 1.32 * vn * res.nz;
        this.vx *= 0.65;
        this.vz *= 0.65;
        this.angVel *= 0.45;
        if (impactSpeed > 6) {
          this.health = Math.max(0, this.health - Math.round(impactSpeed * 0.55));
          // Slight impact nose pitch punch
          this.pitchVel += Math.min(0.6, impactSpeed * 0.035);
        }
      }
    }
    this.x = res.x;
    this.z = res.z;

    // Suspension pitch (squat/dive) and lateral roll (second-order spring-damper)
    const targetPitch = Math.max(-0.085, Math.min(0.085, -aLong * sp.pitchStiffness));
    const targetRoll = Math.max(-0.11, Math.min(0.11, -aLat * sp.rollStiffness));
    const kSpring = 64;
    this.pitchVel += ((targetPitch - this.pitch) * kSpring - this.pitchVel * sp.suspensionDamp) * dt;
    this.rollVel += ((targetRoll - this.roll) * kSpring - this.rollVel * sp.suspensionDamp) * dt;
    this.pitch += this.pitchVel * dt;
    this.roll += this.rollVel * dt;

    // Wheel spin
    this.wheelSpin += vFwd * dt * 2.5;

    // Tire slip readout for VFX skidmarks, smoke & audio squeal
    const absLatSlip = Math.abs(slipRear) + (handbrake && speed > 2 ? 0.45 : 0);
    const rawSlip = speed > 2.8 ? Math.max(0, Math.min(1, (absLatSlip - 0.16) * 2.2)) : 0;
    this.slipIntensity += (rawSlip - this.slipIntensity) * Math.min(1, 14 * dt);

    const skidding = this.slipIntensity > 0.24 || (handbrake && speed > 3.2);
    return { impactSpeed, skidRearLeft: skidding, skidRearRight: skidding };
  }

  telemetry(): VehicleTelemetry {
    const speedKmh = Math.round(Math.hypot(this.vx, this.vz) * 3.6);
    const gearLabel = this.gear === -1 ? 'R' : speedKmh < 1 && Math.abs(this.rpm - this.spec.idleRpm) < 120 ? 'N' : String(this.gear);
    return {
      speedKmh,
      rpm: Math.round(this.rpm),
      redlineRpm: this.spec.redlineRpm,
      gear: this.gear,
      gearLabel,
      slipIntensity: this.slipIntensity,
      braking: this.braking,
      reversing: this.reversing,
      handbrake: this.handbrake,
      pitch: this.pitch,
      roll: this.roll,
      steerAngle: this.steerAngle,
    };
  }
}
