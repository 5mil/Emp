// Deterministic 60 Hz Production Sim-Cade 4-Wheel Vehicle Physics (NFS x GTA Blend)
// Models sculpted weight transfer, Pacejka-inspired slip curve, brake-to-drift initiation,
// subtle counter-steer drift assist, Nitrous (NOS) boost with drift recharge,
// close-ratio automatic gearbox with upshift backfire pops, and spring-damper pitch/roll/heave.

export type VehicleId = 'sedan' | 'taxi' | 'truck' | 'coupe';
export type VehicleCameraMode = 'chase' | 'low' | 'hood';

export interface VehicleSpec {
  id: VehicleId;
  name: string;
  tagline: string;
  bodyColor: number;
  accentColor: number;
  caliperColor: number;
  mass: number; // kg
  maxSpeed: number; // m/s (before NOS)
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
  driftControlAssist: number; // 0..1 NFS counter-steer stability
  nitroPowerMult: number; // acceleration surge while boosting
  nitroSpeedMult: number; // top-speed multiplier while boosting
  nitroDrainRate: number; // % per second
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
    name: '1934 Hord Tudor V8',
    tagline: 'Heavy getaway muscle · planted drifts',
    bodyColor: 0x16202e,
    accentColor: 0xcbd5e1,
    caliperColor: 0xc2410c,
    mass: 1380,
    maxSpeed: 41.5, // ~149 km/h (185 w/ NOS)
    peakTorqueForce: 13400,
    brakeForce: 19500,
    dragCoeff: 0.36,
    wheelbase: 2.74,
    trackWidth: 1.58,
    maxSteerAngle: 0.56,
    gearRatios: [3.4, 2.32, 1.72, 1.32, 1.02],
    redlineRpm: 6200,
    idleRpm: 820,
    cornerStiffness: 7.4,
    peakGripDry: 1.12,
    wetGripMult: 0.8,
    handbrakeGripMult: 0.3,
    driftControlAssist: 0.62,
    nitroPowerMult: 1.62,
    nitroSpeedMult: 1.24,
    nitroDrainRate: 28,
    pitchStiffness: 0.0068,
    rollStiffness: 0.009,
    suspensionDamp: 9.2,
    engineToneHz: 60,
    length: 4.42,
    width: 1.92,
  },
  taxi: {
    id: 'taxi',
    name: 'Checker Street Cab',
    tagline: 'Instant launch · nimble city apex',
    bodyColor: 0xe3ad1e,
    accentColor: 0x16171a,
    caliperColor: 0xd97706,
    mass: 1420,
    maxSpeed: 39.5, // ~142 km/h
    peakTorqueForce: 14200,
    brakeForce: 20500,
    dragCoeff: 0.39,
    wheelbase: 2.8,
    trackWidth: 1.62,
    maxSteerAngle: 0.6,
    gearRatios: [3.55, 2.38, 1.75, 1.32, 1.04],
    redlineRpm: 6000,
    idleRpm: 850,
    cornerStiffness: 7.8,
    peakGripDry: 1.1,
    wetGripMult: 0.82,
    handbrakeGripMult: 0.32,
    driftControlAssist: 0.68,
    nitroPowerMult: 1.56,
    nitroSpeedMult: 1.22,
    nitroDrainRate: 26,
    pitchStiffness: 0.0062,
    rollStiffness: 0.0082,
    suspensionDamp: 10.0,
    engineToneHz: 66,
    isTaxi: true,
    length: 4.46,
    width: 1.94,
  },
  truck: {
    id: 'truck',
    name: 'Bowery Armored Hauler',
    tagline: 'Unstoppable ram mass · diesel torque',
    bodyColor: 0x2f3c35,
    accentColor: 0x8f8a7d,
    caliperColor: 0x991b1b,
    mass: 2950,
    maxSpeed: 33.0, // ~119 km/h
    peakTorqueForce: 23200,
    brakeForce: 28000,
    dragCoeff: 0.56,
    wheelbase: 3.35,
    trackWidth: 1.84,
    maxSteerAngle: 0.48,
    gearRatios: [4.1, 2.75, 1.95, 1.44, 1.08],
    redlineRpm: 4800,
    idleRpm: 640,
    cornerStiffness: 6.1,
    peakGripDry: 0.96,
    wetGripMult: 0.78,
    handbrakeGripMult: 0.38,
    driftControlAssist: 0.48,
    nitroPowerMult: 1.5,
    nitroSpeedMult: 1.2,
    nitroDrainRate: 24,
    pitchStiffness: 0.009,
    rollStiffness: 0.0125,
    suspensionDamp: 7.4,
    engineToneHz: 42,
    isTruck: true,
    length: 5.32,
    width: 2.16,
  },
  coupe: {
    id: 'coupe',
    name: 'Mercer GT Super Coupe',
    tagline: 'Razor turn-in · wild NFS drift tail',
    bodyColor: 0x941b24,
    accentColor: 0xe6dac7,
    caliperColor: 0xfacc15,
    mass: 1120,
    maxSpeed: 51.5, // ~185 km/h (235+ w/ NOS!)
    peakTorqueForce: 15800,
    brakeForce: 22400,
    dragCoeff: 0.28,
    wheelbase: 2.6,
    trackWidth: 1.66,
    maxSteerAngle: 0.55,
    gearRatios: [3.35, 2.42, 1.82, 1.42, 1.14, 0.92],
    redlineRpm: 7600,
    idleRpm: 980,
    cornerStiffness: 8.6,
    peakGripDry: 1.2,
    wetGripMult: 0.76,
    handbrakeGripMult: 0.25,
    driftControlAssist: 0.74,
    nitroPowerMult: 1.78,
    nitroSpeedMult: 1.28,
    nitroDrainRate: 30,
    pitchStiffness: 0.0052,
    rollStiffness: 0.0064,
    suspensionDamp: 12.2,
    engineToneHz: 86,
    isCoupe: true,
    length: 4.26,
    width: 1.94,
  },
};

export const VEHICLE_ORDER: VehicleId[] = ['coupe', 'sedan', 'taxi', 'truck'];

export interface VehicleTelemetry {
  speedKmh: number;
  maxSpeedKmh: number;
  rpm: number;
  redlineRpm: number;
  gear: number; // 0 = N, -1 = R, 1..N = forward
  gearLabel: string;
  slipIntensity: number; // 0..1 for audio/smoke/skidmarks
  braking: boolean;
  reversing: boolean;
  handbrake: boolean;
  boosting: boolean;
  nitro: number; // 0..100
  drifting: boolean;
  driftAngleDeg: number;
  driftCombo: number;
  shiftedFlash: boolean;
  cameraMode: VehicleCameraMode;
  pitch: number;
  roll: number;
  heave: number;
  steerAngle: number;
  throttleLoad: number; // 0..1
}

export interface VehicleStepOutput {
  impactSpeed: number;
  skidRearLeft: boolean;
  skidRearRight: boolean;
  shiftedUp: boolean;
  backfirePop: boolean;
  boosting: boolean;
  driftScoreBanked: number;
  wetSpray: number;
}

export class SimCadeVehiclePhysics {
  spec: VehicleSpec;
  x = 3;
  z = 5;
  yaw = -Math.PI * 0.5;
  vx = 0;
  vz = 0;
  angVel = 0;

  // Suspension visual state (pitch, roll, vertical heave)
  pitch = 0;
  roll = 0;
  heave = 0;
  pitchVel = 0;
  rollVel = 0;
  heaveVel = 0;
  steerAngle = 0;
  wheelSpin = 0;

  // Drivetrain & NFS Boost/Drift state
  gear = 1;
  rpm = 820;
  shiftCooldown = 0;
  shiftFlashTimer = 0;
  slipIntensity = 0;
  throttleLoad = 0;
  braking = false;
  reversing = false;
  handbrake = false;
  boosting = false;
  nitro = 100; // starts full for immediate fun!
  drifting = false;
  driftAngleDeg = 0;
  driftCombo = 0;
  driftEndGrace = 0;
  cameraMode: VehicleCameraMode = 'chase';
  private prevThrottle = 0;
  private popCooldown = 0;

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
    this.nitro = 100;
    this.driftCombo = 0;
    this.drifting = false;
    this.boosting = false;
  }

  addNitro(amount: number): void {
    this.nitro = Math.max(0, Math.min(100, this.nitro + amount));
  }

  cycleCameraMode(): VehicleCameraMode {
    this.cameraMode =
      this.cameraMode === 'chase' ? 'low' : this.cameraMode === 'low' ? 'hood' : 'chase';
    return this.cameraMode;
  }

  // Smooth Pacejka-inspired lateral grip curve with forgiving drift plateau
  private lateralFriction(slipAngle: number, gripLimit: number, stiffness: number): number {
    const absS = Math.abs(slipAngle);
    const sign = slipAngle >= 0 ? 1 : -1;
    const normalized = Math.sin(1.42 * Math.atan(stiffness * absS));
    return sign * normalized * gripLimit;
  }

  // Punchy torque curve: strong low-end off the line + howling top-end pull
  private torqueMultiplier(rpmNorm: number): number {
    const peak = 0.66;
    const d = rpmNorm - peak;
    return Math.max(0.56, 1.16 - d * d * 1.15);
  }

  step(
    dt: number,
    throttleInput: number, // -1..1
    steerInput: number, // -1 (right) .. 1 (left)
    handbrake: boolean,
    nitroInput: boolean,
    wetness: number, // 0..1
    resolveCollision: (cx: number, cz: number, radius: number) => { x: number; z: number; hit: boolean; nx: number; nz: number }
  ): VehicleStepOutput {
    const sp = this.spec;
    this.handbrake = handbrake;
    if (this.shiftCooldown > 0) this.shiftCooldown = Math.max(0, this.shiftCooldown - dt);
    if (this.shiftFlashTimer > 0) this.shiftFlashTimer = Math.max(0, this.shiftFlashTimer - dt);
    if (this.popCooldown > 0) this.popCooldown = Math.max(0, this.popCooldown - dt);

    const fx = -Math.sin(this.yaw);
    const fz = -Math.cos(this.yaw);
    const rx = Math.cos(this.yaw);
    const rz = -Math.sin(this.yaw);

    const vFwd = this.vx * fx + this.vz * fz;
    const vLat = this.vx * rx + this.vz * rz;
    const speed = Math.hypot(this.vx, this.vz);

    // Speed-sensitive steering with sharper low-to-mid apex bite
    const speedFactor = 1 / (1 + speed * 0.032);
    const targetSteer = steerInput * sp.maxSteerAngle * Math.max(0.36, speedFactor);
    this.steerAngle += (targetSteer - this.steerAngle) * Math.min(1, 13.5 * dt);

    // Braking / Reversing / Boosting detection
    const isMovingFwd = vFwd > 0.7;
    const isMovingBack = vFwd < -0.7;
    this.braking =
      (throttleInput < -0.05 && isMovingFwd) ||
      (throttleInput > 0.05 && isMovingBack) ||
      (handbrake && speed > 0.9);
    this.reversing = throttleInput < -0.05 && !isMovingFwd;

    const wantsNitro = nitroInput && !this.reversing && this.nitro > 1.5;
    this.boosting = wantsNitro;
    if (this.boosting) {
      this.nitro = Math.max(0, this.nitro - sp.nitroDrainRate * dt);
    } else if (speed > 10 && !this.drifting) {
      // Slow passive cruise recharge like modern NFS heat-boost
      this.nitro = Math.min(100, this.nitro + 3.2 * dt);
    }

    const activeThrottle = this.boosting ? Math.max(1.0, throttleInput) : throttleInput;
    this.throttleLoad += (Math.max(0, activeThrottle) - this.throttleLoad) * Math.min(1, 10 * dt);

    // Close-ratio automatic transmission + crisp upshift pop
    let shiftedUp = false;
    let backfirePop = false;
    const ratioCount = sp.gearRatios.length;
    const effMaxSpeed = sp.maxSpeed * (this.boosting ? sp.nitroSpeedMult : 1.0);
    const speedRatio = Math.max(0, Math.abs(vFwd)) / sp.maxSpeed;

    if (this.reversing) {
      this.gear = -1;
      const targetRpm = sp.idleRpm + Math.min(1, Math.abs(vFwd) / 14) * (sp.redlineRpm * 0.72 - sp.idleRpm);
      this.rpm += (targetRpm - this.rpm) * Math.min(1, 11 * dt);
    } else {
      const curMaxNorm = this.gear / ratioCount;
      const curMinNorm = (this.gear - 1) / ratioCount;
      if (this.shiftCooldown <= 0) {
        if (this.gear < ratioCount && speedRatio > curMaxNorm * 0.9 && activeThrottle > 0.1) {
          this.gear += 1;
          this.shiftCooldown = 0.2;
          this.shiftFlashTimer = 0.28;
          shiftedUp = true;
          backfirePop = true;
          // Crisp RPM drop on upshift gives authentic audio cadence
          this.rpm *= 0.72;
          // Forward shift-kick impulse feel on suspension squat
          this.pitchVel -= 0.18;
        } else if (this.gear > 1 && speedRatio < curMinNorm * 0.82) {
          this.gear -= 1;
          this.shiftCooldown = 0.18;
          if (this.rpm > sp.redlineRpm * 0.45 && this.popCooldown <= 0) {
            backfirePop = true;
            this.popCooldown = 0.55;
          }
        }
      }
      const gearSpan = 1 / ratioCount;
      const inGearNorm = Math.max(0, Math.min(1.06, (speedRatio - (this.gear - 1) * gearSpan * 0.8) / gearSpan));
      const targetRpm = Math.min(
        sp.redlineRpm,
        sp.idleRpm + inGearNorm * (sp.redlineRpm - sp.idleRpm) * (this.boosting ? 1.04 : 1.0)
      );
      this.rpm += (targetRpm - this.rpm) * Math.min(1, (activeThrottle > 0.05 ? 11.5 : 6.2) * dt);
    }

    // Throttle-lift exhaust crackle at high RPM (pure NFS vibes!)
    if (this.prevThrottle > 0.6 && activeThrottle <= 0.15 && this.rpm > sp.redlineRpm * 0.6 && this.popCooldown <= 0) {
      backfirePop = true;
      this.popCooldown = 0.65;
    }
    this.prevThrottle = activeThrottle;

    const rpmNorm = Math.max(0, Math.min(1, (this.rpm - sp.idleRpm) / (sp.redlineRpm - sp.idleRpm)));

    // Wet-asphalt grip modifier + weight transfer + brake-to-drift feel
    const gripEnv = sp.peakGripDry * this.gripScale * (1 - wetness * (1 - sp.wetGripMult));
    let longForce = 0;

    if (this.braking && !handbrake && !this.boosting) {
      longForce = (vFwd > 0 ? -1 : 1) * sp.brakeForce * Math.max(0.25, Math.abs(throttleInput));
      const maxBrake = sp.mass * 9.81 * gripEnv * 1.18;
      longForce = Math.max(-maxBrake, Math.min(maxBrake, longForce));
    } else if (this.reversing) {
      longForce = throttleInput * sp.peakTorqueForce * 0.62 * this.powerMult;
    } else if (activeThrottle > 0.05) {
      const shiftCut = this.shiftCooldown > 0.12 ? 0.55 : 1.0;
      const gearMult = this.gear > 0 ? sp.gearRatios[this.gear - 1] / 2.05 : 1.0;
      const nitroMult = this.boosting ? sp.nitroPowerMult : 1.0;
      longForce =
        activeThrottle *
        sp.peakTorqueForce *
        gearMult *
        this.torqueMultiplier(rpmNorm) *
        shiftCut *
        nitroMult *
        this.powerMult;
    }

    if (handbrake && speed > 0.3) {
      longForce += (vFwd >= 0 ? -1 : 1) * sp.brakeForce * (this.boosting ? 0.22 : 0.42);
    }

    // Aerodynamic + rolling drag
    const drag = sp.dragCoeff * vFwd * Math.abs(vFwd) + vFwd * 135;
    longForce -= drag;

    const aLong = longForce / sp.mass;
    const weightTransfer = Math.max(-0.3, Math.min(0.3, aLong * 0.022));
    const frontLoad = 0.5 - weightTransfer;
    const rearLoad = 0.5 + weightTransfer;

    // Front & rear slip angles + NFS brake-to-drift tail kick
    const halfWb = sp.wheelbase * 0.5;
    const vLatFront = vLat + this.angVel * halfWb;
    const vLatRear = vLat - this.angVel * halfWb;
    const safeFwd = Math.max(2.6, Math.abs(vFwd));
    const fwdSign = vFwd >= -0.1 ? 1 : -1;

    const slipFront = Math.atan2(vLatFront, safeFwd) - this.steerAngle * fwdSign;
    const slipRear = Math.atan2(vLatRear, safeFwd);

    const brakeDriftKick = this.braking && Math.abs(steerInput) > 0.2 && speed > 10;
    const rearDriftFactor = handbrake ? sp.handbrakeGripMult : brakeDriftKick ? 0.56 : 1.0;

    const fGrip = gripEnv * (0.9 + frontLoad * 0.65);
    const rGrip = gripEnv * (0.88 + rearLoad * 0.65) * rearDriftFactor;

    const latForceFront = -this.lateralFriction(slipFront, fGrip * sp.mass * 6.0, sp.cornerStiffness);
    const latForceRear = -this.lateralFriction(slipRear, rGrip * sp.mass * 5.8, sp.cornerStiffness * (handbrake ? 0.5 : 1.0));

    const totalLatForce = (latForceFront + latForceRear) * (speed < 0.8 ? speed / 0.8 : 1);
    const aLat = totalLatForce / sp.mass;

    // Yaw torque + NFS counter-steer stability assist (prevents annoying spinouts!)
    const yawTorque = (latForceFront * halfWb - latForceRear * halfWb) * 1.06;
    const inertia = (sp.mass * (sp.length * sp.length + sp.width * sp.width)) / 9.8;
    const angAccel = yawTorque / Math.max(380, inertia);

    if (speed > 0.35 && speed < 8.5) {
      const turnRate = (vFwd / sp.wheelbase) * Math.tan(this.steerAngle) * 1.15;
      this.angVel += (turnRate - this.angVel) * Math.min(1, 6.2 * dt);
    } else {
      this.angVel += angAccel * dt;
    }

    // Subtle counter-steer assist when tail steps past ~32°
    const velAngle = speed > 4 ? Math.atan2(-vLat, Math.max(1, Math.abs(vFwd))) : 0;
    const absVelDeg = Math.abs((velAngle * 180) / Math.PI);
    if (absVelDeg > 30 && speed > 6) {
      const overSign = Math.sign(this.angVel);
      this.angVel -= overSign * (absVelDeg - 30) * 0.048 * sp.driftControlAssist * dt;
    }

    // Soft angular velocity clamp for cinematic sweeping powerslides
    const maxYawRate = handbrake ? 2.85 : 2.35;
    if (Math.abs(this.angVel) > maxYawRate) {
      this.angVel += (Math.sign(this.angVel) * maxYawRate - this.angVel) * Math.min(1, 10 * dt);
    }

    const angDamp = handbrake ? 2.1 : 3.9;
    this.angVel *= Math.exp(-angDamp * dt);
    if (speed < 0.25 && Math.abs(throttleInput) < 0.05) {
      this.angVel = 0;
    }

    // Drift-assist forward thrust so cars keep hero momentum while sliding sideways
    let driftAssistFwd = 0;
    if (this.drifting && activeThrottle > 0.15 && speed > 8) {
      driftAssistFwd = sp.peakTorqueForce * 0.16 * sp.driftControlAssist / sp.mass;
    }

    // Integrate world velocity
    const ax = fx * (aLong + driftAssistFwd) + rx * aLat;
    const az = fz * (aLong + driftAssistFwd) + rz * aLat;
    this.vx += ax * dt;
    this.vz += az * dt;

    // Speed clamp (expands smoothly under NOS boost!)
    const newSpeed = Math.hypot(this.vx, this.vz);
    if (newSpeed < 0.14 && Math.abs(throttleInput) < 0.05) {
      this.vx = 0;
      this.vz = 0;
    } else if (newSpeed > effMaxSpeed) {
      const k = effMaxSpeed / newSpeed;
      this.vx *= k;
      this.vz *= k;
    }

    this.yaw += this.angVel * dt;

    // Position integration + weighted collision bounce
    const candX = this.x + this.vx * dt;
    const candZ = this.z + this.vz * dt;
    const res = resolveCollision(candX, candZ, sp.width * 0.68);
    let impactSpeed = 0;
    if (res.hit) {
      const vn = this.vx * res.nx + this.vz * res.nz;
      if (vn < -1.5) {
        impactSpeed = -vn;
        this.vx -= 1.28 * vn * res.nx;
        this.vz -= 1.28 * vn * res.nz;
        this.vx *= 0.68;
        this.vz *= 0.68;
        this.angVel *= 0.42;
        if (impactSpeed > 6) {
          this.health = Math.max(0, this.health - Math.round(impactSpeed * 0.52));
          this.pitchVel += Math.min(0.65, impactSpeed * 0.036);
          this.heaveVel -= Math.min(0.9, impactSpeed * 0.045);
          // Heavy crash cancels active drift combo
          this.driftCombo = 0;
        }
      }
    }
    this.x = res.x;
    this.z = res.z;

    // Spring-damper suspension: pitch (squat/dive), roll (corner lean), heave (road feel)
    const boostSquat = this.boosting ? 0.028 : 0;
    const targetPitch = Math.max(-0.095, Math.min(0.095, -aLong * sp.pitchStiffness + boostSquat));
    const targetRoll = Math.max(-0.125, Math.min(0.125, -aLat * sp.rollStiffness));
    const roadRipple = speed > 5 ? Math.sin(this.wheelSpin * 0.42) * 0.008 * Math.min(1, speed / 26) : 0;
    const kSpring = 72;
    this.pitchVel += ((targetPitch - this.pitch) * kSpring - this.pitchVel * sp.suspensionDamp) * dt;
    this.rollVel += ((targetRoll - this.roll) * kSpring - this.rollVel * sp.suspensionDamp) * dt;
    this.heaveVel += ((roadRipple - this.heave) * 90 - this.heaveVel * 11) * dt;
    this.pitch += this.pitchVel * dt;
    this.roll += this.rollVel * dt;
    this.heave += this.heaveVel * dt;

    // Wheel spin
    this.wheelSpin += vFwd * dt * 2.55;

    // Tire slip, drift detection, combo score & NOS recharge!
    const absLatSlip = Math.abs(slipRear) + (handbrake && speed > 2 ? 0.48 : 0);
    const rawSlip = speed > 2.6 ? Math.max(0, Math.min(1, (absLatSlip - 0.14) * 2.35)) : 0;
    this.slipIntensity += (rawSlip - this.slipIntensity) * Math.min(1, 15 * dt);

    this.driftAngleDeg = speed > 4.5 ? Math.min(72, Math.round(absVelDeg)) : 0;
    const isNowDrifting = speed > 8.2 && (this.driftAngleDeg >= 10 || (handbrake && speed > 7 && Math.abs(steerInput) > 0.1));
    let driftScoreBanked = 0;
    if (isNowDrifting) {
      this.drifting = true;
      this.driftEndGrace = 0.75;
      const pts = (this.driftAngleDeg * 0.55 + speed * 0.9) * dt * 9;
      this.driftCombo += pts;
      // Drifting rapidly refills NOS boost!
      this.nitro = Math.min(100, this.nitro + (11.5 + this.driftAngleDeg * 0.25) * dt);
    } else if (this.driftEndGrace > 0) {
      this.driftEndGrace -= dt;
      if (this.driftEndGrace <= 0) {
        this.drifting = false;
        if (this.driftCombo >= 80) {
          driftScoreBanked = Math.round(this.driftCombo);
        }
        this.driftCombo = 0;
      }
    } else {
      this.drifting = false;
    }

    const skidding = this.slipIntensity > 0.22 || (handbrake && speed > 3.2) || isNowDrifting;
    const wetSpray = wetness > 0.15 && speed > 7 ? Math.min(1, wetness * (speed / 28)) : 0;
    return {
      impactSpeed,
      skidRearLeft: skidding,
      skidRearRight: skidding,
      shiftedUp,
      backfirePop,
      boosting: this.boosting,
      driftScoreBanked,
      wetSpray,
    };
  }

  telemetry(): VehicleTelemetry {
    const speedKmh = Math.round(Math.hypot(this.vx, this.vz) * 3.6);
    const gearLabel =
      this.gear === -1
        ? 'R'
        : speedKmh < 1 && Math.abs(this.rpm - this.spec.idleRpm) < 150
        ? 'N'
        : String(this.gear);
    return {
      speedKmh,
      maxSpeedKmh: Math.round(this.spec.maxSpeed * this.spec.nitroSpeedMult * 3.6),
      rpm: Math.round(this.rpm),
      redlineRpm: this.spec.redlineRpm,
      gear: this.gear,
      gearLabel,
      slipIntensity: this.slipIntensity,
      braking: this.braking,
      reversing: this.reversing,
      handbrake: this.handbrake,
      boosting: this.boosting,
      nitro: Math.round(this.nitro),
      drifting: this.drifting,
      driftAngleDeg: this.driftAngleDeg,
      driftCombo: Math.round(this.driftCombo),
      shiftedFlash: this.shiftFlashTimer > 0,
      cameraMode: this.cameraMode,
      pitch: this.pitch,
      roll: this.roll,
      heave: this.heave,
      steerAngle: this.steerAngle,
      throttleLoad: this.throttleLoad,
    };
  }
}
