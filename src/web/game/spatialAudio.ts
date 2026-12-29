// Web Audio 3D Spatial Acoustics Engine
// Models real-time interior convolution reverb (Gunsmith Workshop / colonnades),
// building line-of-sight occlusion low-pass filtering, and passing-traffic Doppler shifts.

export interface SpatialAudioMetrics {
  reverbWet: number;
  occluded: boolean;
  dopplerHz: number;
}

export class SpatialAcousticsEngine {
  private ctx: AudioContext | null = null;
  private master: GainNode | null = null;
  private convolver: ConvolverNode | null = null;
  private reverbGain: GainNode | null = null;
  private occlusionFilter: BiquadFilterNode | null = null;

  // Passing-traffic Doppler whoosh oscillator/noise channel
  private dopplerSrc: AudioBufferSourceNode | null = null;
  private dopplerFilter: BiquadFilterNode | null = null;
  private dopplerGain: GainNode | null = null;

  private initialized = false;
  private lastMetrics: SpatialAudioMetrics = { reverbWet: 0, occluded: false, dopplerHz: 0 };

  attach(ctx: AudioContext, masterOut: GainNode, noiseBuffer: AudioBuffer): void {
    if (this.initialized) return;
    this.ctx = ctx;
    this.master = masterOut;

    // 1. Synthesize warm brick/timber room impulse response for Gunsmith Workshop reverb
    const len = Math.floor(ctx.sampleRate * 1.45);
    const ir = ctx.createBuffer(2, len, ctx.sampleRate);
    for (let ch = 0; ch < 2; ch++) {
      const data = ir.getChannelData(ch);
      for (let i = 0; i < len; i++) {
        const decay = Math.pow(1 - i / len, 2.35);
        // Subtle early reflections give cozy timber-room slapback
        const early = i < 4200 && i % 680 < 20 ? 1.4 : 1.0;
        data[i] = (Math.random() * 2 - 1) * decay * early * 0.42;
      }
    }
    const convolver = ctx.createConvolver();
    convolver.buffer = ir;

    const reverbGain = ctx.createGain();
    reverbGain.gain.value = 0.0;

    // 2. Occlusion low-pass stage for subtle street-to-interior muffling
    const occlusionFilter = ctx.createBiquadFilter();
    occlusionFilter.type = 'lowpass';
    occlusionFilter.frequency.value = 18000;
    occlusionFilter.Q.value = 0.7;

    // Route reverb tail gently alongside dry output
    const wetTap = ctx.createGain();
    wetTap.gain.value = 0.25;
    wetTap.connect(convolver);
    convolver.connect(reverbGain);
    reverbGain.connect(masterOut);

    // 3. Continuous passing-traffic Doppler bed (pitch/filter sweeps as vehicles fly by!)
    const dopplerSrc = ctx.createBufferSource();
    dopplerSrc.buffer = noiseBuffer;
    dopplerSrc.loop = true;

    const dopplerFilter = ctx.createBiquadFilter();
    dopplerFilter.type = 'bandpass';
    dopplerFilter.frequency.value = 240;
    dopplerFilter.Q.value = 1.65;

    const dopplerGain = ctx.createGain();
    dopplerGain.gain.value = 0;

    dopplerSrc.connect(dopplerFilter);
    dopplerFilter.connect(dopplerGain);
    dopplerGain.connect(occlusionFilter);
    occlusionFilter.connect(masterOut);
    dopplerSrc.start();

    this.convolver = convolver;
    this.reverbGain = reverbGain;
    this.occlusionFilter = occlusionFilter;
    this.dopplerSrc = dopplerSrc;
    this.dopplerFilter = dopplerFilter;
    this.dopplerGain = dopplerGain;
    this.initialized = true;
  }

  /**
   * Checks if any building AABB intersects the XZ segment from listener to a sound source.
   */
  isOccludedXZ(
    lx: number,
    lz: number,
    sx: number,
    sz: number,
    aabbs: { minX: number; maxX: number; minZ: number; maxZ: number }[]
  ): boolean {
    const dx = sx - lx;
    const dz = sz - lz;
    const steps = 6;
    for (let i = 1; i < steps; i++) {
      const t = i / steps;
      const px = lx + dx * t;
      const pz = lz + dz * t;
      for (let b = 0; b < aabbs.length; b++) {
        const r = aabbs[b];
        if (px > r.minX && px < r.maxX && pz > r.minZ && pz < r.maxZ) return true;
      }
    }
    return false;
  }

  update(params: {
    listenerX: number;
    listenerY: number;
    listenerZ: number;
    fwdX: number;
    fwdY: number;
    fwdZ: number;
    insideWorkshop: boolean;
    occludedStreet: boolean;
    closestCarDist: number;
    closestCarClosingVel: number; // positive = approaching, negative = receding
    paused: boolean;
  }): SpatialAudioMetrics {
    if (!this.initialized || !this.ctx) return this.lastMetrics;
    const t = this.ctx.currentTime;

    // Sync Web Audio 3D AudioListener
    const l = this.ctx.listener;
    if (l.positionX) {
      l.positionX.setTargetAtTime(params.listenerX, t, 0.04);
      l.positionY.setTargetAtTime(params.listenerY, t, 0.04);
      l.positionZ.setTargetAtTime(params.listenerZ, t, 0.04);
      l.forwardX.setTargetAtTime(params.fwdX, t, 0.04);
      l.forwardY.setTargetAtTime(params.fwdY, t, 0.04);
      l.forwardZ.setTargetAtTime(params.fwdZ, t, 0.04);
      l.upX.setTargetAtTime(0, t, 0.04);
      l.upY.setTargetAtTime(1, t, 0.04);
      l.upZ.setTargetAtTime(0, t, 0.04);
    }

    // Interior acoustic reverb swell inside the timber/brick Gunsmith Workshop
    const targetReverb = params.insideWorkshop ? 0.58 : params.occludedStreet ? 0.24 : 0.06;
    if (this.reverbGain) {
      this.reverbGain.gain.setTargetAtTime(params.paused ? 0 : targetReverb, t, 0.22);
    }

    // Real-time low-pass occlusion filtering when buildings block street acoustics
    if (this.occlusionFilter) {
      const cutoff = params.insideWorkshop ? 2400 : params.occludedStreet ? 1450 : 16000;
      this.occlusionFilter.frequency.setTargetAtTime(cutoff, t, 0.14);
    }

    // Passing-traffic Doppler shift (c = 343 m/s)
    let dopplerHz = 0;
    if (this.dopplerFilter && this.dopplerGain) {
      if (!params.paused && params.closestCarDist < 28) {
        const prox = Math.max(0, 1 - params.closestCarDist / 28);
        const speedRatio = Math.max(-0.22, Math.min(0.22, params.closestCarClosingVel / 343));
        dopplerHz = Math.round(230 * (1 + speedRatio * 2.4) * (0.85 + prox * 0.45));
        this.dopplerFilter.frequency.setTargetAtTime(dopplerHz, t, 0.06);
        this.dopplerGain.gain.setTargetAtTime(prox * prox * 0.16, t, 0.08);
      } else {
        this.dopplerGain.gain.setTargetAtTime(0, t, 0.12);
      }
    }

    this.lastMetrics = {
      reverbWet: targetReverb,
      occluded: params.occludedStreet || params.insideWorkshop,
      dopplerHz,
    };
    return this.lastMetrics;
  }

  getReverbNode(): ConvolverNode | null {
    return this.convolver;
  }

  getMetrics(): SpatialAudioMetrics {
    return this.lastMetrics;
  }

  dispose(): void {
    try { this.dopplerSrc?.stop(); } catch { /* noop */ }
    this.convolver?.disconnect();
    this.reverbGain?.disconnect();
    this.occlusionFilter?.disconnect();
    this.dopplerGain?.disconnect();
    this.master = null;
    this.ctx = null;
    this.initialized = false;
  }
}
