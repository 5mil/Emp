// 100% Procedural Web Audio Synthesizer for Empire & Kin
// Zero external .mp3 dependencies: engine RPM harmonics, filtered rain ambience,
// tire screech, layered gunfire, reload clacks, sirens, crash impacts, footsteps.

import { WeaponId } from './weapons';
import { SpatialAcousticsEngine, SpatialAudioMetrics } from './spatialAudio';

export class ProceduralAudioEngine {
  private ctx: AudioContext | null = null;
  private master: GainNode | null = null;
  private noiseBuffer: AudioBuffer | null = null;

  // Continuous beds
  private rainGain: GainNode | null = null;
  private rainFilter: BiquadFilterNode | null = null;
  private windGain: GainNode | null = null;
  private windFilter: BiquadFilterNode | null = null;
  private engineOsc1: OscillatorNode | null = null;
  private engineOsc2: OscillatorNode | null = null;
  private engineSubOsc: OscillatorNode | null = null;
  private turboOsc: OscillatorNode | null = null;
  private turboGain: GainNode | null = null;
  private engineFilter: BiquadFilterNode | null = null;
  private engineGain: GainNode | null = null;

  private skidGain: GainNode | null = null;
  private skidFilter: BiquadFilterNode | null = null;

  private nitroGain: GainNode | null = null;
  private nitroFilter: BiquadFilterNode | null = null;

  private sirenOsc: OscillatorNode | null = null;
  private sirenGain: GainNode | null = null;

  private unlocked = false;
  muted = false;
  private sirenPhase = 0;
  readonly acoustics = new SpatialAcousticsEngine();

  unlock(): void {
    if (this.unlocked) {
      if (this.ctx?.state === 'suspended') {
        void this.ctx.resume();
      }
      return;
    }
    try {
      const AC = window.AudioContext || (window as unknown as { webkitAudioContext: typeof AudioContext }).webkitAudioContext;
      if (!AC) return;
      const ctx = new AC();
      this.ctx = ctx;

      const master = ctx.createGain();
      master.gain.value = this.muted ? 0 : 0.45;
      master.connect(ctx.destination);
      this.master = master;

      // Pre-build 2s pink-ish noise buffer
      const buf = ctx.createBuffer(1, ctx.sampleRate * 2, ctx.sampleRate);
      const data = buf.getChannelData(0);
      let b0 = 0;
      let b1 = 0;
      for (let i = 0; i < data.length; i++) {
        const white = Math.random() * 2 - 1;
        b0 = 0.997 * b0 + white * 0.04;
        b1 = 0.985 * b1 + white * 0.06;
        data[i] = Math.max(-1, Math.min(1, (b0 + b1 + white * 0.25) * 0.8));
      }
      this.noiseBuffer = buf;

      // Continuous rain bed
      const rainSrc = ctx.createBufferSource();
      rainSrc.buffer = buf;
      rainSrc.loop = true;
      const rainFilter = ctx.createBiquadFilter();
      rainFilter.type = 'bandpass';
      rainFilter.frequency.value = 1450;
      rainFilter.Q.value = 0.5;
      const rainGain = ctx.createGain();
      rainGain.gain.value = 0.16;
      rainSrc.connect(rainFilter);
      rainFilter.connect(rainGain);
      rainGain.connect(master);
      rainSrc.start();
      this.rainFilter = rainFilter;
      this.rainGain = rainGain;

      // Continuous low-pass wind swell bed modulated by weather & storm intensity
      const windSrc = ctx.createBufferSource();
      windSrc.buffer = buf;
      windSrc.loop = true;
      const windFilter = ctx.createBiquadFilter();
      windFilter.type = 'lowpass';
      windFilter.frequency.value = 320;
      windFilter.Q.value = 2.4;
      const windGain = ctx.createGain();
      windGain.gain.value = 0.04;
      windSrc.connect(windFilter);
      windFilter.connect(windGain);
      windGain.connect(master);
      windSrc.start();
      this.windFilter = windFilter;
      this.windGain = windGain;

      // Multi-harmonic engine synth (fundamental growl + octave + sub-bass V8 thump)
      const osc1 = ctx.createOscillator();
      osc1.type = 'sawtooth';
      osc1.frequency.value = 55;
      const osc2 = ctx.createOscillator();
      osc2.type = 'triangle';
      osc2.frequency.value = 110;
      const subOsc = ctx.createOscillator();
      subOsc.type = 'sine';
      subOsc.frequency.value = 34;
      const engFilter = ctx.createBiquadFilter();
      engFilter.type = 'lowpass';
      engFilter.frequency.value = 260;
      engFilter.Q.value = 2.2;
      const engGain = ctx.createGain();
      engGain.gain.value = 0.0;
      osc1.connect(engFilter);
      osc2.connect(engFilter);
      subOsc.connect(engFilter);
      engFilter.connect(engGain);
      engGain.connect(master);
      osc1.start();
      osc2.start();
      subOsc.start();
      this.engineOsc1 = osc1;
      this.engineOsc2 = osc2;
      this.engineSubOsc = subOsc;
      this.engineFilter = engFilter;
      this.engineGain = engGain;

      // Turbo / supercharger spool whine
      const turboOsc = ctx.createOscillator();
      turboOsc.type = 'sine';
      turboOsc.frequency.value = 900;
      const turboGain = ctx.createGain();
      turboGain.gain.value = 0;
      turboOsc.connect(turboGain);
      turboGain.connect(master);
      turboOsc.start();
      this.turboOsc = turboOsc;
      this.turboGain = turboGain;

      // Tire screech bed
      const skidSrc = ctx.createBufferSource();
      skidSrc.buffer = buf;
      skidSrc.loop = true;
      const skidFilter = ctx.createBiquadFilter();
      skidFilter.type = 'bandpass';
      skidFilter.frequency.value = 1850;
      skidFilter.Q.value = 7.5;
      const skidGain = ctx.createGain();
      skidGain.gain.value = 0;
      skidSrc.connect(skidFilter);
      skidFilter.connect(skidGain);
      skidGain.connect(master);
      skidSrc.start();
      this.skidFilter = skidFilter;
      this.skidGain = skidGain;

      // Nitrous boost jet-roar bed
      const nitroSrc = ctx.createBufferSource();
      nitroSrc.buffer = buf;
      nitroSrc.loop = true;
      const nitroFilter = ctx.createBiquadFilter();
      nitroFilter.type = 'bandpass';
      nitroFilter.frequency.value = 620;
      nitroFilter.Q.value = 1.6;
      const nitroGain = ctx.createGain();
      nitroGain.gain.value = 0;
      nitroSrc.connect(nitroFilter);
      nitroFilter.connect(nitroGain);
      nitroGain.connect(master);
      nitroSrc.start();
      this.nitroFilter = nitroFilter;
      this.nitroGain = nitroGain;

      // Distant police siren
      const sirenOsc = ctx.createOscillator();
      sirenOsc.type = 'triangle';
      sirenOsc.frequency.value = 620;
      const sirenGain = ctx.createGain();
      sirenGain.gain.value = 0;
      sirenOsc.connect(sirenGain);
      sirenGain.connect(master);
      sirenOsc.start();
      this.sirenOsc = sirenOsc;
      this.sirenGain = sirenGain;

      // Initialize 3D spatial acoustics (convolution reverb, building occlusion, traffic Doppler)
      this.acoustics.attach(ctx, master, buf);

      this.unlocked = true;
    } catch {
      // Silently ignore environments without Web Audio
    }
  }

  updateAcoustics(params: {
    listenerX: number;
    listenerY: number;
    listenerZ: number;
    fwdX: number;
    fwdY: number;
    fwdZ: number;
    insideWorkshop: boolean;
    occludedStreet: boolean;
    closestCarDist: number;
    closestCarClosingVel: number;
    paused: boolean;
  }): SpatialAudioMetrics {
    return this.acoustics.update(params);
  }

  setMuted(muted: boolean): void {
    this.muted = muted;
    if (this.master && this.ctx) {
      this.master.gain.setTargetAtTime(muted ? 0 : 0.45, this.ctx.currentTime, 0.04);
    }
  }

  updateContinuous(params: {
    dt: number;
    inVehicle: boolean;
    baseToneHz: number;
    rpm: number;
    redlineRpm: number;
    slipIntensity: number;
    boosting?: boolean;
    throttleLoad?: number;
    wantedLevel: number;
    closestCopDist: number;
    rainIntensity?: number;
    windStrength?: number;
    paused: boolean;
  }): void {
    if (!this.unlocked || !this.ctx) return;
    const t = this.ctx.currentTime;
    const rainAmt = params.rainIntensity ?? 0.5;
    const windAmt = params.windStrength ?? 0.3;
    const boosting = params.boosting ?? false;
    const load = params.throttleLoad ?? 0.4;

    if (this.rainGain && this.rainFilter) {
      const targetRain = params.paused ? rainAmt * 0.04 : (params.inVehicle ? rainAmt * 0.14 : rainAmt * 0.28);
      this.rainGain.gain.setTargetAtTime(targetRain, t, 0.2);
      this.rainFilter.frequency.setTargetAtTime(950 + rainAmt * 1100, t, 0.25);
    }
    if (this.windGain && this.windFilter) {
      const targetWind = params.paused ? 0.015 : 0.02 + windAmt * 0.095;
      this.windGain.gain.setTargetAtTime(targetWind, t, 0.3);
      this.windFilter.frequency.setTargetAtTime(220 + windAmt * 280, t, 0.35);
    }

    if (this.engineOsc1 && this.engineOsc2 && this.engineFilter && this.engineGain) {
      if (params.inVehicle && !params.paused) {
        const norm = Math.max(0, Math.min(1, params.rpm / Math.max(1000, params.redlineRpm)));
        const boostPitch = boosting ? 1.12 : 1.0;
        const freq = params.baseToneHz * (0.68 + norm * 2.38) * boostPitch;
        this.engineOsc1.frequency.setTargetAtTime(freq, t, 0.032);
        this.engineOsc2.frequency.setTargetAtTime(freq * 1.498, t, 0.032); // throaty fifth harmonic
        this.engineSubOsc?.frequency.setTargetAtTime(freq * 0.5, t, 0.035);
        this.engineFilter.frequency.setTargetAtTime(195 + norm * 780 + load * 340 + (boosting ? 420 : 0), t, 0.045);
        this.engineGain.gain.setTargetAtTime(0.085 + norm * 0.085 + load * 0.045 + (boosting ? 0.04 : 0), t, 0.04);
        if (this.turboOsc && this.turboGain) {
          this.turboOsc.frequency.setTargetAtTime(1100 + norm * 2100 + (boosting ? 650 : 0), t, 0.06);
          const tVol = boosting ? 0.042 : Math.max(0, norm - 0.52) * load * 0.028;
          this.turboGain.gain.setTargetAtTime(tVol, t, 0.06);
        }
      } else {
        this.engineGain.gain.setTargetAtTime(0, t, 0.08);
        this.turboGain?.gain.setTargetAtTime(0, t, 0.08);
      }
    }

    if (this.nitroGain && this.nitroFilter) {
      const nv = params.inVehicle && !params.paused && boosting ? 0.28 : 0;
      this.nitroGain.gain.setTargetAtTime(nv, t, 0.05);
      this.nitroFilter.frequency.setTargetAtTime(boosting ? 920 : 480, t, 0.08);
    }

    if (this.skidGain && this.skidFilter) {
      const vol = params.inVehicle && !params.paused && params.slipIntensity > 0.16
        ? Math.min(0.28, (params.slipIntensity - 0.16) * 0.36)
        : 0;
      this.skidGain.gain.setTargetAtTime(vol, t, 0.035);
      // Lower hiss on wet cobblestones, sharper rubber squeal on dry
      const baseFreq = 1950 - rainAmt * 680;
      this.skidFilter.frequency.setTargetAtTime(baseFreq + params.slipIntensity * 720, t, 0.04);
      this.skidFilter.Q.setTargetAtTime(Math.max(2.0, 8.2 - rainAmt * 4.8), t, 0.06);
    }

    if (this.sirenOsc && this.sirenGain) {
      if (params.wantedLevel > 0 && !params.paused) {
        this.sirenPhase += params.dt * 2.4;
        const wail = 660 + Math.sin(this.sirenPhase) * 210;
        const prox = Math.max(0, Math.min(1, 1 - params.closestCopDist / 75));
        this.sirenOsc.frequency.setTargetAtTime(wail, t, 0.05);
        this.sirenGain.gain.setTargetAtTime(0.015 + prox * 0.065, t, 0.08);
      } else {
        this.sirenGain.gain.setTargetAtTime(0, t, 0.15);
      }
    }
  }

  playShot(weaponId: WeaponId): void {
    if (!this.unlocked || !this.ctx || !this.master || !this.noiseBuffer || this.muted) return;
    const t = this.ctx.currentTime;

    // Noise crack layer
    const src = this.ctx.createBufferSource();
    src.buffer = this.noiseBuffer;
    const filter = this.ctx.createBiquadFilter();
    filter.type = weaponId === 'shotgun' ? 'lowpass' : 'bandpass';
    filter.frequency.value = weaponId === 'shotgun' ? 880 : weaponId === 'thompson' ? 1280 : 1650;
    const g = this.ctx.createGain();
    const dur = weaponId === 'shotgun' ? 0.28 : weaponId === 'thompson' ? 0.1 : 0.14;
    const peak = weaponId === 'shotgun' ? 0.72 : weaponId === 'thompson' ? 0.42 : 0.5;
    g.gain.setValueAtTime(peak, t);
    g.gain.exponentialRampToValueAtTime(0.001, t + dur);
    src.connect(filter);
    filter.connect(g);
    g.connect(this.master);
    src.start(t);
    src.stop(t + dur);

    // Low punch oscillator
    const punch = this.ctx.createOscillator();
    punch.type = 'sine';
    const fStart = weaponId === 'shotgun' ? 155 : weaponId === 'thompson' ? 210 : 250;
    punch.frequency.setValueAtTime(fStart, t);
    punch.frequency.exponentialRampToValueAtTime(38, t + dur * 0.75);
    const pg = this.ctx.createGain();
    pg.gain.setValueAtTime(weaponId === 'shotgun' ? 0.65 : 0.35, t);
    pg.gain.exponentialRampToValueAtTime(0.001, t + dur * 0.75);
    punch.connect(pg);
    pg.connect(this.master);
    punch.start(t);
    punch.stop(t + dur * 0.75);
  }

  playReload(): void {
    if (!this.unlocked || !this.ctx || !this.master || this.muted) return;
    const t = this.ctx.currentTime;
    const click = (offset: number, freq: number) => {
      const o = this.ctx!.createOscillator();
      o.type = 'square';
      o.frequency.setValueAtTime(freq, t + offset);
      const g = this.ctx!.createGain();
      g.gain.setValueAtTime(0.09, t + offset);
      g.gain.exponentialRampToValueAtTime(0.001, t + offset + 0.05);
      o.connect(g);
      g.connect(this.master!);
      o.start(t + offset);
      o.stop(t + offset + 0.06);
    };
    click(0.0, 420);
    click(0.28, 680);
  }

  playShiftPop(intensity = 0.65): void {
    if (!this.unlocked || !this.ctx || !this.master || !this.noiseBuffer || this.muted) return;
    const t = this.ctx.currentTime;
    const src = this.ctx.createBufferSource();
    src.buffer = this.noiseBuffer;
    const f = this.ctx.createBiquadFilter();
    f.type = 'bandpass';
    f.frequency.setValueAtTime(340 + Math.random() * 180, t);
    f.Q.value = 1.8;
    const g = this.ctx.createGain();
    g.gain.setValueAtTime(0.26 * intensity, t);
    g.gain.exponentialRampToValueAtTime(0.001, t + 0.12);
    src.connect(f);
    f.connect(g);
    g.connect(this.master);
    src.start(t);
    src.stop(t + 0.14);
  }

  playCrash(intensity = 0.6): void {
    if (!this.unlocked || !this.ctx || !this.master || !this.noiseBuffer || this.muted) return;
    const t = this.ctx.currentTime;
    const src = this.ctx.createBufferSource();
    src.buffer = this.noiseBuffer;
    const f = this.ctx.createBiquadFilter();
    f.type = 'lowpass';
    f.frequency.value = 520 + intensity * 900;
    const g = this.ctx.createGain();
    g.gain.setValueAtTime(Math.min(0.6, 0.2 + intensity * 0.4), t);
    g.gain.exponentialRampToValueAtTime(0.001, t + 0.26);
    src.connect(f);
    f.connect(g);
    g.connect(this.master);
    src.start(t);
    src.stop(t + 0.28);
  }

  playFootstep(): void {
    if (!this.unlocked || !this.ctx || !this.master || !this.noiseBuffer || this.muted) return;
    const t = this.ctx.currentTime;
    const src = this.ctx.createBufferSource();
    src.buffer = this.noiseBuffer;
    const f = this.ctx.createBiquadFilter();
    f.type = 'bandpass';
    f.frequency.value = 580 + Math.random() * 240;
    const g = this.ctx.createGain();
    g.gain.setValueAtTime(0.045, t);
    g.gain.exponentialRampToValueAtTime(0.001, t + 0.055);
    src.connect(f);
    f.connect(g);
    g.connect(this.master);
    src.start(t);
    src.stop(t + 0.06);
  }

  playThunder(intensity = 0.7): void {
    if (!this.unlocked || !this.ctx || !this.master || !this.noiseBuffer || this.muted) return;
    const t = this.ctx.currentTime;
    const src = this.ctx.createBufferSource();
    src.buffer = this.noiseBuffer;
    src.loop = true;
    const filter = this.ctx.createBiquadFilter();
    filter.type = 'lowpass';
    filter.frequency.setValueAtTime(190 + intensity * 120, t);
    filter.frequency.exponentialRampToValueAtTime(62, t + 2.8);
    const g = this.ctx.createGain();
    g.gain.setValueAtTime(0.001, t);
    g.gain.linearRampToValueAtTime(Math.min(0.55, 0.22 + intensity * 0.32), t + 0.14);
    g.gain.exponentialRampToValueAtTime(0.001, t + 3.1);
    src.connect(filter);
    filter.connect(g);
    g.connect(this.master);
    src.start(t);
    src.stop(t + 3.2);
  }

  dispose(): void {
    this.acoustics.dispose();
    if (this.ctx) {
      void this.ctx.close();
      this.ctx = null;
    }
    this.unlocked = false;
  }
}
