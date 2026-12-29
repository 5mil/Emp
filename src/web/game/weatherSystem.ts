// Unified Time-of-Day & Dynamic Weather Controller
// Smoothly interpolates sun angle, volumetric storm clouds, surface wetness/puddles,
// fog density, rain intensity, wind sway, lightning sheet flashes, and thunder events.

import * as THREE from 'three';

export type WeatherRegime = 'clear' | 'overcast' | 'rain' | 'storm';

export interface WeatherState {
  regime: WeatherRegime;
  label: string;
  cloudCoverage: number;
  stormFactor: number;
  rainIntensity: number;
  windStrength: number;
  wetness: number;
  fogScale: number;
  sunScale: number;
  lightningFlash: number; // 0..1 transient flash
  thunderTriggered: boolean;
  thunderIntensity: number;
}

interface RegimeTarget {
  label: string;
  cloudCoverage: number;
  stormFactor: number;
  rainIntensity: number;
  windStrength: number;
  wetness: number;
  fogScale: number;
  sunScale: number;
  durationSec: number;
}

const REGIME_SEQUENCE: WeatherRegime[] = ['clear', 'overcast', 'rain', 'storm', 'rain', 'overcast'];

const REGIME_TARGETS: Record<WeatherRegime, RegimeTarget> = {
  clear: {
    label: 'Clear',
    cloudCoverage: 0.36,
    stormFactor: 0.0,
    rainIntensity: 0.0,
    windStrength: 0.2,
    wetness: 0.28, // lingering damp sheen in Hell's Kitchen alleys
    fogScale: 0.9,
    sunScale: 1.12,
    durationSec: 65,
  },
  overcast: {
    label: 'Overcast',
    cloudCoverage: 0.62,
    stormFactor: 0.32,
    rainIntensity: 0.08,
    windStrength: 0.45,
    wetness: 0.48,
    fogScale: 1.12,
    sunScale: 0.86,
    durationSec: 50,
  },
  rain: {
    label: 'Rain',
    cloudCoverage: 0.78,
    stormFactor: 0.68,
    rainIntensity: 0.65,
    windStrength: 0.72,
    wetness: 0.84,
    fogScale: 1.32,
    sunScale: 0.64,
    durationSec: 58,
  },
  storm: {
    label: 'Storm',
    cloudCoverage: 0.92,
    stormFactor: 1.0,
    rainIntensity: 1.0,
    windStrength: 1.0,
    wetness: 0.98,
    fogScale: 1.56,
    sunScale: 0.44,
    durationSec: 46,
  },
};

export class WeatherController {
  private seqIdx = 1; // start in moody golden-dusk overcast-to-clear feel with light drizzle ramping naturally
  private regimeTimer = REGIME_TARGETS.overcast.durationSec;

  // Current smoothed state values
  private cloudCoverage = 0.46;
  private stormFactor = 0.12;
  private rainIntensity = 0.18;
  private windStrength = 0.35;
  private wetness = 0.62;
  private fogScale = 1.0;
  private sunScale = 1.0;

  private lightningFlash = 0;
  private nextLightningCd = 9.0;
  private thunderDelay = -1;
  private pendingThunderIntensity = 0;

  currentRegime(): WeatherRegime {
    return REGIME_SEQUENCE[this.seqIdx];
  }

  step(dt: number): WeatherState {
    this.regimeTimer -= dt;
    if (this.regimeTimer <= 0) {
      this.seqIdx = (this.seqIdx + 1) % REGIME_SEQUENCE.length;
      const nextRegime = REGIME_SEQUENCE[this.seqIdx];
      this.regimeTimer = REGIME_TARGETS[nextRegime].durationSec;
    }

    const r = REGIME_SEQUENCE[this.seqIdx];
    const t = REGIME_TARGETS[r];

    // Smooth exponential interpolation (puddles dry slower than rain builds!)
    this.cloudCoverage = THREE.MathUtils.damp(this.cloudCoverage, t.cloudCoverage, 0.25, dt);
    this.stormFactor = THREE.MathUtils.damp(this.stormFactor, t.stormFactor, 0.28, dt);
    this.rainIntensity = THREE.MathUtils.damp(this.rainIntensity, t.rainIntensity, 0.4, dt);
    this.windStrength = THREE.MathUtils.damp(this.windStrength, t.windStrength, 0.35, dt);
    const wetRate = t.wetness > this.wetness ? 0.18 : 0.055;
    this.wetness = THREE.MathUtils.damp(this.wetness, t.wetness, wetRate, dt);
    this.fogScale = THREE.MathUtils.damp(this.fogScale, t.fogScale, 0.28, dt);
    this.sunScale = THREE.MathUtils.damp(this.sunScale, t.sunScale, 0.28, dt);

    // Storm lightning & delayed rolling thunder
    if (this.lightningFlash > 0) {
      this.lightningFlash = Math.max(0, this.lightningFlash - dt * 4.2);
    }
    let thunderTriggered = false;
    let thunderIntensity = 0;
    if (this.thunderDelay > 0) {
      this.thunderDelay -= dt;
      if (this.thunderDelay <= 0) {
        thunderTriggered = true;
        thunderIntensity = this.pendingThunderIntensity;
      }
    }
    if (this.stormFactor > 0.72) {
      this.nextLightningCd -= dt;
      if (this.nextLightningCd <= 0) {
        this.lightningFlash = 0.85 + Math.random() * 0.15;
        this.thunderDelay = 0.45 + Math.random() * 1.4;
        this.pendingThunderIntensity = 0.55 + Math.random() * 0.45;
        this.nextLightningCd = 7.5 + Math.random() * 11.0;
      }
    }

    return {
      regime: r,
      label: t.label,
      cloudCoverage: this.cloudCoverage,
      stormFactor: this.stormFactor,
      rainIntensity: this.rainIntensity,
      windStrength: this.windStrength,
      wetness: this.wetness,
      fogScale: this.fogScale,
      sunScale: this.sunScale,
      lightningFlash: this.lightningFlash,
      thunderTriggered,
      thunderIntensity,
    };
  }
}
