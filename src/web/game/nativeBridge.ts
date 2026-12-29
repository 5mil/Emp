// Hashed Native Function Registry (FNV-1a 32-bit hashes)
// Isolates the sandboxed gameplay script VM from the Three.js scene and cannon-es physics:
// scripts invoke engine capabilities strictly through deterministic 32-bit native hashes.

export type NativeArg = number | string | boolean;
export type NativeFn = (...args: NativeArg[]) => NativeArg | void;

/** Deterministic 32-bit FNV-1a hash matching native-bridge dispatch tables. */
export function hashNative(name: string): number {
  let h = 0x811c9dc5;
  for (let i = 0; i < name.length; i++) {
    h ^= name.charCodeAt(i);
    h = Math.imul(h, 0x01000193);
  }
  return h >>> 0;
}

export const NATIVES = {
  PLAYER_GET_X: hashNative('PLAYER_GET_X'),
  PLAYER_GET_Z: hashNative('PLAYER_GET_Z'),
  PLAYER_GET_HP: hashNative('PLAYER_GET_HP'),
  PLAYER_GET_SPEED_KMH: hashNative('PLAYER_GET_SPEED_KMH'),
  PLAYER_IS_IN_VEHICLE: hashNative('PLAYER_IS_IN_VEHICLE'),
  PLAYER_ADD_CASH: hashNative('PLAYER_ADD_CASH'),
  PLAYER_HEAL: hashNative('PLAYER_HEAL'),
  PLAYER_ADD_RESPECT: hashNative('PLAYER_ADD_RESPECT'),
  WORLD_GET_CLOCK: hashNative('WORLD_GET_CLOCK'),
  WORLD_GET_WEATHER: hashNative('WORLD_GET_WEATHER'),
  WORLD_GET_WETNESS: hashNative('WORLD_GET_WETNESS'),
  WORLD_GET_HEAT: hashNative('WORLD_GET_HEAT'),
  WORLD_RAISE_HEAT: hashNative('WORLD_RAISE_HEAT'),
  WORLD_GET_WANTED: hashNative('WORLD_GET_WANTED'),
  WORLD_SET_WANTED: hashNative('WORLD_SET_WANTED'),
  WORLD_SPAWN_RIVAL: hashNative('WORLD_SPAWN_RIVAL'),
  WORLD_GET_CONTROL: hashNative('WORLD_GET_CONTROL'),
  HUD_SHOW_TOAST: hashNative('HUD_SHOW_TOAST'),
  HUD_PUSH_FEED: hashNative('HUD_PUSH_FEED'),
  AUDIO_PLAY_THUNDER: hashNative('AUDIO_PLAY_THUNDER'),
  CROWD_ALERT_GUNFIRE: hashNative('CROWD_ALERT_GUNFIRE'),
} as const;

export class NativeBridge {
  private readonly table = new Map<number, NativeFn>();
  private readonly names = new Map<number, string>();
  callsThisFrame = 0;
  totalCalls = 0;

  register(name: string, fn: NativeFn): number {
    const hash = hashNative(name);
    this.table.set(hash, fn);
    this.names.set(hash, name);
    return hash;
  }

  invoke(hash: number, ...args: NativeArg[]): NativeArg | void {
    const fn = this.table.get(hash);
    if (!fn) return undefined;
    this.callsThisFrame++;
    this.totalCalls++;
    return fn(...args);
  }

  beginFrame(): void {
    this.callsThisFrame = 0;
  }

  count(): number {
    return this.table.size;
  }

  getName(hash: number): string {
    return this.names.get(hash) ?? `0x${hash.toString(16)}`;
  }

  clear(): void {
    this.table.clear();
    this.names.clear();
  }
}
